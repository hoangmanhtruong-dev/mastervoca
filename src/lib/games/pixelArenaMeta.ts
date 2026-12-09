import { isoWeekKey, localDateString } from '@/lib/core/dates';
import { getActiveProfileId, getProfiles, OWNER_ID } from '@/lib/core/profiles';
import { seededRng } from '@/lib/core/rng';
import { readJson, writeJson } from '@/lib/core/store';

export type PixelArenaId = 'weekly-boss' | 'endless' | 'lane-runner' | 'wordle';
export type PixelArenaAgeGroup = 0 | 1 | 2;

export const PIXEL_ARENA_IDS: readonly PixelArenaId[] = [
  'weekly-boss',
  'endless',
  'lane-runner',
  'wordle',
] as const;

export const PIXEL_ARENA_META_KEY = 'mv_pixel_arena_meta_v1';
export const PIXEL_ARENA_FAMILY_KEY = 'mv_pixel_arena_family_v1';

export const AGE_GROUP_LABELS: Record<PixelArenaAgeGroup, string> = {
  0: '0–3 tuổi',
  1: '4–6 tuổi',
  2: '7–10 tuổi',
};

export interface PixelArenaMeta {
  bestScore: number;
  bestMetric: number;
  plays: number;
  unlockedBadges: string[];
  ageGroup: PixelArenaAgeGroup;
}

export interface PixelArenaFamilyRecord {
  profileId: string;
  profileName: string;
  avatar: string;
  bestScore: number;
  bestMetric: number;
  plays: number;
  updatedAt: string;
}

export interface PixelArenaFamilyEntry extends PixelArenaFamilyRecord {
  rank: number;
  isCurrentProfile: boolean;
}

export interface PixelArenaSampleEntry {
  rank: number;
  name: string;
  score: number;
  metricValue: number;
  isUser: boolean;
}

export interface RecordArenaRunInput {
  arenaId: PixelArenaId;
  weekKey?: string;
  score: number;
  metricValue?: number;
  badgeIdsUnlocked?: readonly string[];
  profileId?: string;
  profileName?: string;
  avatar?: string;
  updatedAt?: string;
}

export interface RecordArenaRunResult {
  meta: PixelArenaMeta;
  familyEntry: PixelArenaFamilyRecord;
  newlyUnlockedBadges: string[];
  isNewBest: boolean;
}

interface PixelArenaMetaStore {
  byArena: Partial<Record<PixelArenaId, PixelArenaMeta>>;
}

interface PixelArenaFamilyStore {
  byArenaWeek: Partial<Record<PixelArenaId, Record<string, Record<string, PixelArenaFamilyRecord>>>>;
}

const VALID_ARENA_IDS = new Set<string>(PIXEL_ARENA_IDS);

export function isPixelArenaId(value: unknown): value is PixelArenaId {
  return typeof value === 'string' && VALID_ARENA_IDS.has(value);
}

function nonNegInt(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

function normalizeAgeGroup(value: unknown): PixelArenaAgeGroup {
  if (value === 0 || value === 1 || value === 2) return value;
  return 2;
}

export function createDefaultArenaMeta(): PixelArenaMeta {
  return {
    bestScore: 0,
    bestMetric: 0,
    plays: 0,
    unlockedBadges: [],
    ageGroup: 2,
  };
}

function sanitizeArenaMeta(raw: unknown): PixelArenaMeta {
  const base = createDefaultArenaMeta();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Partial<PixelArenaMeta>;
  const unlockedBadges = Array.isArray(obj.unlockedBadges)
    ? Array.from(
        new Set(
          obj.unlockedBadges.filter((b): b is string => typeof b === 'string' && b.trim().length > 0)
        )
      )
    : [];
  return {
    bestScore: nonNegInt(obj.bestScore),
    bestMetric: nonNegInt(obj.bestMetric),
    plays: nonNegInt(obj.plays),
    unlockedBadges,
    ageGroup: normalizeAgeGroup(obj.ageGroup),
  };
}

function loadMetaStore(): PixelArenaMetaStore {
  const raw = readJson(PIXEL_ARENA_META_KEY);
  if (!raw || typeof raw !== 'object') return { byArena: {} };
  const obj = raw as Partial<PixelArenaMetaStore>;
  const byArena: Partial<Record<PixelArenaId, PixelArenaMeta>> = {};
  if (obj.byArena && typeof obj.byArena === 'object') {
    for (const [k, v] of Object.entries(obj.byArena)) {
      if (isPixelArenaId(k)) {
        byArena[k] = sanitizeArenaMeta(v);
      }
    }
  }
  return { byArena };
}

function saveMetaStore(store: PixelArenaMetaStore): void {
  writeJson(PIXEL_ARENA_META_KEY, store);
}

function loadFamilyStore(): PixelArenaFamilyStore {
  const raw = readJson(PIXEL_ARENA_FAMILY_KEY);
  if (!raw || typeof raw !== 'object') return { byArenaWeek: {} };
  const obj = raw as Partial<PixelArenaFamilyStore>;
  const byArenaWeek: Partial<
    Record<PixelArenaId, Record<string, Record<string, PixelArenaFamilyRecord>>>
  > = {};

  if (obj.byArenaWeek && typeof obj.byArenaWeek === 'object') {
    for (const [arenaId, weekObj] of Object.entries(obj.byArenaWeek)) {
      if (!isPixelArenaId(arenaId) || !weekObj || typeof weekObj !== 'object') continue;
      const cleanWeeks: Record<string, Record<string, PixelArenaFamilyRecord>> = {};
      for (const [weekKey, profileMap] of Object.entries(weekObj)) {
        if (!weekKey || !profileMap || typeof profileMap !== 'object') continue;
        const cleanProfiles: Record<string, PixelArenaFamilyRecord> = {};
        for (const [pid, rec] of Object.entries(profileMap)) {
          if (!pid || !rec || typeof rec !== 'object') continue;
          const r = rec as Partial<PixelArenaFamilyRecord>;
          cleanProfiles[pid] = {
            profileId: typeof r.profileId === 'string' && r.profileId ? r.profileId : pid,
            profileName:
              typeof r.profileName === 'string' && r.profileName.trim()
                ? r.profileName.trim()
                : 'Người chơi',
            avatar: typeof r.avatar === 'string' && r.avatar ? r.avatar : '🦊',
            bestScore: nonNegInt(r.bestScore),
            bestMetric: nonNegInt(r.bestMetric),
            plays: nonNegInt(r.plays),
            updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : '',
          };
        }
        cleanWeeks[weekKey] = cleanProfiles;
      }
      byArenaWeek[arenaId] = cleanWeeks;
    }
  }

  return { byArenaWeek };
}

function saveFamilyStore(store: PixelArenaFamilyStore): void {
  writeJson(PIXEL_ARENA_FAMILY_KEY, store);
}

/** Tải thông số meta của một Flagship Pixel Arena (kỷ lục, lượt chơi, huy hiệu, nhóm tuổi) */
export function loadArenaMeta(arenaId: PixelArenaId): PixelArenaMeta {
  const store = loadMetaStore();
  return store.byArena[arenaId] ? { ...store.byArena[arenaId]! } : createDefaultArenaMeta();
}

/** Lưu nhóm tuổi (0: 0-3t, 1: 4-6t, 2: 7-10t) cho một Flagship Pixel Arena */
export function saveArenaAgeGroup(
  arenaId: PixelArenaId,
  ageGroup: PixelArenaAgeGroup
): PixelArenaMeta {
  const store = loadMetaStore();
  const prev = store.byArena[arenaId] ?? createDefaultArenaMeta();
  const next: PixelArenaMeta = {
    ...prev,
    ageGroup: normalizeAgeGroup(ageGroup),
  };
  saveMetaStore({
    byArena: {
      ...store.byArena,
      [arenaId]: next,
    },
  });
  return next;
}

/**
 * Ghi nhận kết thúc một lượt chơi Flagship Pixel Arena:
 * - Cập nhật kỷ lục cá nhân, số lượt chơi, mở khóa huy hiệu mới (`mv_pixel_arena_meta_v1`)
 * - Cập nhật BXH Gia đình / Máy này theo tuần ISO (`mv_pixel_arena_family_v1`)
 */
export function recordArenaRun(input: RecordArenaRunInput): RecordArenaRunResult {
  const cleanScore = nonNegInt(input.score);
  const cleanMetric = nonNegInt(input.metricValue ?? 0);
  const weekKey = input.weekKey || isoWeekKey(localDateString());
  const now = input.updatedAt ?? new Date().toISOString();

  // 1. Update personal arena meta
  const metaStore = loadMetaStore();
  const prevMeta = metaStore.byArena[input.arenaId] ?? createDefaultArenaMeta();
  const prevBadgeSet = new Set(prevMeta.unlockedBadges);
  const newlyUnlockedBadges: string[] = [];
  for (const badgeId of input.badgeIdsUnlocked ?? []) {
    if (typeof badgeId === 'string' && badgeId.trim() && !prevBadgeSet.has(badgeId)) {
      prevBadgeSet.add(badgeId);
      newlyUnlockedBadges.push(badgeId);
    }
  }
  const isNewBest = cleanScore > prevMeta.bestScore;
  const nextMeta: PixelArenaMeta = {
    bestScore: Math.max(prevMeta.bestScore, cleanScore),
    bestMetric: Math.max(prevMeta.bestMetric, cleanMetric),
    plays: prevMeta.plays + 1,
    unlockedBadges: [...prevBadgeSet],
    ageGroup: prevMeta.ageGroup,
  };
  saveMetaStore({
    byArena: {
      ...metaStore.byArena,
      [input.arenaId]: nextMeta,
    },
  });

  // 2. Update Family / This Device leaderboard
  const profiles = getProfiles();
  const profileId = input.profileId ?? getActiveProfileId() ?? OWNER_ID;
  const matched = profiles.find((p) => p.id === profileId);
  const profileName = input.profileName?.trim() || matched?.name || 'Người chơi chính';
  const avatar = input.avatar || matched?.avatar || '🦊';

  const familyStore = loadFamilyStore();
  const arenaWeeks = familyStore.byArenaWeek[input.arenaId] ?? {};
  const weekMap = arenaWeeks[weekKey] ?? {};
  const prevFamily = weekMap[profileId];

  const familyEntry: PixelArenaFamilyRecord = !prevFamily
    ? {
        profileId,
        profileName,
        avatar,
        bestScore: cleanScore,
        bestMetric: cleanMetric,
        plays: 1,
        updatedAt: now,
      }
    : {
        profileId,
        profileName,
        avatar,
        bestScore: Math.max(prevFamily.bestScore, cleanScore),
        bestMetric: Math.max(prevFamily.bestMetric, cleanMetric),
        plays: prevFamily.plays + 1,
        updatedAt: cleanScore > prevFamily.bestScore ? now : prevFamily.updatedAt,
      };

  saveFamilyStore({
    byArenaWeek: {
      ...familyStore.byArenaWeek,
      [input.arenaId]: {
        ...arenaWeeks,
        [weekKey]: {
          ...weekMap,
          [profileId]: familyEntry,
        },
      },
    },
  });

  return {
    meta: nextMeta,
    familyEntry,
    newlyUnlockedBadges,
    isNewBest,
  };
}

/**
 * Tải BXH Gia đình / Máy này cho một Arena trong tuần ISO:
 * - Xếp hạng giảm dần theo `bestScore` (bằng điểm đồng hạng `rank`, ưu tiên `bestMetric` cao hơn).
 * - Gắn `isCurrentProfile` theo hồ sơ đang hoạt động.
 */
export function loadArenaFamilyLeaderboard(
  arenaId: PixelArenaId,
  weekKey: string = isoWeekKey(localDateString()),
  currentProfileId?: string
): PixelArenaFamilyEntry[] {
  const familyStore = loadFamilyStore();
  const weekMap = familyStore.byArenaWeek[arenaId]?.[weekKey];
  if (!weekMap) return [];

  const activeId = currentProfileId ?? getActiveProfileId();
  const profileById = new Map(getProfiles().map((p) => [p.id, p]));

  const records = Object.values(weekMap).map((rec) => {
    const live = profileById.get(rec.profileId);
    return live ? { ...rec, profileName: live.name, avatar: live.avatar } : rec;
  });

  records.sort((a, b) => {
    if (b.bestScore !== a.bestScore) return b.bestScore - a.bestScore;
    if (b.bestMetric !== a.bestMetric) return b.bestMetric - a.bestMetric;
    return a.profileName.localeCompare(b.profileName, 'vi');
  });

  const entries: PixelArenaFamilyEntry[] = [];
  for (let i = 0; i < records.length; i++) {
    const rec = records[i];
    const prev = entries[i - 1];
    const rank = prev && prev.bestScore === rec.bestScore ? prev.rank : i + 1;
    entries.push({
      ...rec,
      rank,
      isCurrentProfile: rec.profileId === activeId,
    });
  }

  return entries;
}

const SAMPLE_BOT_NAMES = ['Mây', 'Linh Chi', 'Kai', 'Minh Anh', 'Bảo Nam'] as const;

const SAMPLE_SCORE_BASE: Record<PixelArenaId, { min: number; step: number; metricDiv: number }> = {
  'weekly-boss': { min: 480, step: 75, metricDiv: 100 },
  endless: { min: 900, step: 240, metricDiv: 60 },
  'lane-runner': { min: 650, step: 180, metricDiv: 1 },
  wordle: { min: 300, step: 90, metricDiv: 50 },
};

/**
 * Sinh bảng xếp hạng mẫu ổn định theo tuần ISO cho từng Pixel Arena (có xử lý đồng hạng `rank`).
 */
export function buildArenaSampleLeaderboard(
  arenaId: PixelArenaId,
  weekKey: string,
  userScore: number,
  userName = 'Bạn'
): PixelArenaSampleEntry[] {
  const rng = seededRng(`pixel-arena-sample:${arenaId}:${weekKey}`);
  const cfg = SAMPLE_SCORE_BASE[arenaId];
  const cleanUserScore = nonNegInt(userScore);

  const rawRows: Omit<PixelArenaSampleEntry, 'rank'>[] = SAMPLE_BOT_NAMES.map((name, idx) => {
    const jitter = Math.floor(rng() * cfg.step);
    const score = cfg.min + (SAMPLE_BOT_NAMES.length - 1 - idx) * cfg.step + jitter;
    const metricValue = Math.max(1, Math.round(score / cfg.metricDiv));
    return {
      name,
      score,
      metricValue,
      isUser: false,
    };
  });

  rawRows.push({
    name: userName.trim() || 'Bạn',
    score: cleanUserScore,
    metricValue: Math.max(0, Math.round(cleanUserScore / cfg.metricDiv)),
    isUser: true,
  });

  rawRows.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.isUser !== b.isUser) return a.isUser ? -1 : 1;
    return a.name.localeCompare(b.name, 'vi');
  });

  const ranked: PixelArenaSampleEntry[] = [];
  for (let i = 0; i < rawRows.length; i++) {
    const row = rawRows[i];
    const prev = ranked[i - 1];
    const rank = prev && prev.score === row.score ? prev.rank : i + 1;
    ranked.push({ ...row, rank });
  }

  return ranked;
}
