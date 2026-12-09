import type { LevelBand, RootTreeEntry, WordEnrichment } from '@/types/vocab';

export type BandEnrichmentMap = Record<string, WordEnrichment>;

export const CUSTOM_MNEMONICS_STORAGE_KEY = 'mv_custom_mnemonics_v1';

const bandCache = new Map<LevelBand, BandEnrichmentMap>();
const bandPending = new Map<LevelBand, Promise<BandEnrichmentMap>>();

let rootsCache: RootTreeEntry[] | null = null;
let rootsPending: Promise<RootTreeEntry[]> | null = null;

function enrichmentUrlForBand(band: LevelBand): string {
  return band === '0-3.0' ? '/data/enrichment-band-0.json' : '/data/enrichment-band-35.json';
}

function readCustomMnemonicMap(): Record<string, string> {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(CUSTOM_MNEMONICS_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const result: Record<string, string> = {};
    for (const [key, val] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof val === 'string' && val.trim().length > 0) {
        result[key] = val;
      }
    }
    return result;
  } catch {
    return {};
  }
}

function writeCustomMnemonicMap(map: Record<string, string>): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(CUSTOM_MNEMONICS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Bỏ qua lỗi quota / private mode
  }
}

/**
 * Lazy-load file JSON làm giàu theo Band (`0-3.0` hoặc `3.5-5.0`).
 * Có in-memory cache và deduplicate promise khi nhiều component gọi song song.
 */
export function loadBandEnrichment(band: LevelBand): Promise<BandEnrichmentMap> {
  const cached = bandCache.get(band);
  if (cached) return Promise.resolve(cached);

  const inflight = bandPending.get(band);
  if (inflight) return inflight;

  const promise = fetch(enrichmentUrlForBand(band))
    .then(async (res) => {
      if (!res.ok) {
        throw new Error(`Không thể tải dữ liệu làm giàu cho band ${band} (HTTP ${res.status})`);
      }
      const data = (await res.json()) as BandEnrichmentMap;
      bandCache.set(band, data);
      bandPending.delete(band);
      return data;
    })
    .catch((err) => {
      bandPending.delete(band);
      throw err;
    });

  bandPending.set(band, promise);
  return promise;
}

/**
 * Lazy-load danh mục cây gốc từ (`public/data/roots-index.json`) kèm cache & deduplicate promise.
 */
export function loadRootsIndex(): Promise<RootTreeEntry[]> {
  if (rootsCache) return Promise.resolve(rootsCache);
  if (rootsPending) return rootsPending;

  rootsPending = fetch('/data/roots-index.json')
    .then(async (res) => {
      if (!res.ok) {
        throw new Error(`Không thể tải danh mục gốc từ (HTTP ${res.status})`);
      }
      const data = (await res.json()) as RootTreeEntry[];
      rootsCache = data;
      rootsPending = null;
      return data;
    })
    .catch((err) => {
      rootsPending = null;
      throw err;
    });

  return rootsPending;
}

/**
 * Lấy mẹo nhớ cá nhân người học tự viết cho một `wordId` từ `localStorage`.
 */
export function getCustomMnemonic(wordId: string): string | undefined {
  if (!wordId) return undefined;
  const map = readCustomMnemonicMap();
  return map[wordId];
}

/**
 * Lưu (hoặc xóa nếu rỗng) mẹo nhớ cá nhân cho `wordId` vào `localStorage` (`mv_custom_mnemonics_v1`).
 */
export function saveCustomMnemonic(wordId: string, note: string): void {
  if (!wordId) return;
  const map = readCustomMnemonicMap();
  const trimmed = note.trim();
  if (trimmed) {
    map[wordId] = trimmed;
  } else {
    delete map[wordId];
  }
  writeCustomMnemonicMap(map);
}

/**
 * Đọc đồng bộ bản ghi enrichment từ in-memory cache nếu Band tương ứng đã được tải.
 * Tự động gộp `customNote` người học đã lưu (nếu có).
 */
export function getWordEnrichmentSync(wordId: string): WordEnrichment | undefined {
  if (!wordId) return undefined;
  let found: WordEnrichment | undefined;
  for (const map of bandCache.values()) {
    if (Object.prototype.hasOwnProperty.call(map, wordId)) {
      found = map[wordId];
      break;
    }
  }
  if (!found) return undefined;

  const customNote = getCustomMnemonic(wordId);
  if (!customNote) return found;

  return {
    ...found,
    mnemonic: {
      ...found.mnemonic,
      customNote,
    },
  };
}

/**
 * Xóa in-memory cache (dùng cho unit test).
 */
export function clearVocabLoaderCache(): void {
  bandCache.clear();
  bandPending.clear();
  rootsCache = null;
  rootsPending = null;
}
