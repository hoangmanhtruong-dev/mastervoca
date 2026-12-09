/**
 * Stateless Challenge Engine (v1) — MasterVoca
 * Mã hoá/giải mã liên kết thách đấu hoàn toàn không cần máy chủ,
 * kèm chữ ký chống sửa đổi FNV-1a32 (6 ký tự Base36).
 */

export type ChallengeGame = 'wb' | 'wd' | 'en' | 'lr';
export type ChallengeAgeGroup = 0 | 1 | 2;

export interface ChallengePayloadV1 {
  /** Phiên bản lược đồ */
  v: 1;
  /** Mã trò chơi: wb (Trùm Cuối Tuần), wd (Wordle), en (Vô Tận), lr (Đường Đua) */
  g: ChallengeGame;
  /** Biệt danh người thách đấu (tối đa 16 ký tự) */
  n: string;
  /** Biểu tượng đại diện (emoji) */
  a: string;
  /** Điểm số / chỉ số chính (0..999999) */
  s: number;
  /** Nhãn chỉ số hiển thị (vd: "điểm", "3/6 lượt", "chuỗi 12") */
  m: string;
  /** Nhóm tuổi: 0 (0-6t), 1 (6-8t), 2 (8-10t) */
  ag: ChallengeAgeGroup;
  /** Mã gói từ / Trùm tuỳ chọn */
  b?: string;
  /** Khoá thử thách / seed / tuần (vd: "2026-W50") */
  k: string;
  /** Lưới emoji Wordle không lộ đáp án (tuỳ chọn) */
  eg?: string;
}

export interface ChallengeGameMeta {
  id: ChallengeGame;
  name: string;
  shortName: string;
  emoji: string;
  accent: string;
  defaultMetric: string;
}

export const CHALLENGE_GAME_META: Record<ChallengeGame, ChallengeGameMeta> = {
  wb: {
    id: 'wb',
    name: 'Trùm Cuối Tuần',
    shortName: 'Trùm Tuần',
    emoji: '👾',
    accent: '#FF4D6D',
    defaultMetric: 'sát thương',
  },
  wd: {
    id: 'wd',
    name: 'Đoán Từ Wordle',
    shortName: 'Wordle',
    emoji: '🟩',
    accent: '#16A34A',
    defaultMetric: 'lượt đoán',
  },
  en: {
    id: 'en',
    name: 'Đấu Trường Vô Tận',
    shortName: 'Vô Tận',
    emoji: '⚡',
    accent: '#2B5CFF',
    defaultMetric: 'điểm',
  },
  lr: {
    id: 'lr',
    name: 'Đường Đua Từ Vựng',
    shortName: 'Đường Đua',
    emoji: '🏎️',
    accent: '#F59E0B',
    defaultMetric: 'điểm',
  },
};

const VALID_GAMES = new Set<string>(['wb', 'wd', 'en', 'lr']);
const MAX_SCORE = 999_999;
const MAX_NAME_LEN = 16;
const MAX_AVATAR_LEN = 8;
const MAX_METRIC_LEN = 24;
const MAX_KEY_LEN = 24;
const MAX_BADGE_LEN = 24;
const MAX_GRID_LEN = 96;
const SIG_PEPPER = 'mv-ch-v1-9nnj9vxmgx2b';
const SIG_LEN = 6;
const DEFAULT_SITE_URL = 'https://mastervoca.vn';

function stripUnsafeText(input: string, allowNewlines = false): string {
  const withoutTags = input.replace(/<[^>]*>/g, '');
  const withoutAngles = withoutTags.replace(/[<>|]/g, '');
  const controlPattern = allowNewlines ? /[\u0000-\u0009\u000B-\u001F\u007F]/g : /[\u0000-\u001F\u007F]/g;
  const cleaned = withoutAngles.replace(controlPattern, '');
  if (allowNewlines) {
    return cleaned
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .join('\n')
      .trim();
  }
  return cleaned.replace(/\s+/g, ' ').trim();
}

export function sanitizeChallengerName(name: string): string {
  const cleaned = stripUnsafeText(String(name ?? ''), false).slice(0, MAX_NAME_LEN).trim();
  return cleaned || 'Bạn nhỏ';
}

function sanitizeField(value: string | undefined, maxLen: number, allowNewlines = false): string {
  if (!value) return '';
  return stripUnsafeText(String(value), allowNewlines).slice(0, maxLen).trim();
}

function isValidGame(g: unknown): g is ChallengeGame {
  return typeof g === 'string' && VALID_GAMES.has(g);
}

function isValidAgeGroup(ag: unknown): ag is ChallengeAgeGroup {
  return ag === 0 || ag === 1 || ag === 2;
}

function isValidScore(s: unknown): s is number {
  return typeof s === 'number' && Number.isFinite(s) && Number.isInteger(s) && s >= 0 && s <= MAX_SCORE;
}

/** Keyed FNV-1a 32-bit -> 6 ký tự Base36 */
function computeSignature(body: string): string {
  const input = `${SIG_PEPPER}:${body}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  const unsigned = hash >>> 0;
  return unsigned.toString(36).padStart(SIG_LEN, '0').slice(-SIG_LEN);
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

function bytesToBase64Url(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const has1 = i + 1 < bytes.length;
    const has2 = i + 2 < bytes.length;
    const b1 = has1 ? bytes[i + 1] : 0;
    const b2 = has2 ? bytes[i + 2] : 0;

    out += BASE64_CHARS[(b0 >> 2) & 0x3f];
    out += BASE64_CHARS[((b0 & 0x03) << 4) | ((b1 >> 4) & 0x0f)];
    if (has1) out += BASE64_CHARS[((b1 & 0x0f) << 2) | ((b2 >> 6) & 0x03)];
    if (has2) out += BASE64_CHARS[b2 & 0x3f];
  }
  return out;
}

function base64UrlToBytes(input: string): Uint8Array | null {
  if (!/^[A-Za-z0-9\-_]+$/.test(input)) return null;
  const len = input.length;
  if (len % 4 === 1) return null;

  const outLen = Math.floor((len * 3) / 4);
  const out = new Uint8Array(outLen);
  let outIdx = 0;

  for (let i = 0; i < len; i += 4) {
    const c0 = BASE64_CHARS.indexOf(input[i]);
    const c1 = BASE64_CHARS.indexOf(input[i + 1]);
    const c2 = i + 2 < len ? BASE64_CHARS.indexOf(input[i + 2]) : -1;
    const c3 = i + 3 < len ? BASE64_CHARS.indexOf(input[i + 3]) : -1;
    if (c0 < 0 || c1 < 0) return null;

    out[outIdx++] = (c0 << 2) | (c1 >> 4);
    if (c2 >= 0) {
      out[outIdx++] = ((c1 & 0x0f) << 4) | (c2 >> 2);
      if (c3 >= 0) {
        out[outIdx++] = ((c2 & 0x03) << 6) | c3;
      }
    }
  }
  return out;
}

function encodeUtf8(str: string): Uint8Array {
  return new TextEncoder().encode(str);
}

function decodeUtf8(bytes: Uint8Array): string | null {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

/**
 * Mã hoá payload thách đấu thành token gọn `Base64URL.sig`.
 * Ném lỗi nếu dữ liệu đầu vào vượt ngưỡng hợp lý.
 */
export function encodeChallenge(payload: ChallengePayloadV1): string {
  if (payload.v !== 1) {
    throw new Error('Unsupported challenge version');
  }
  if (!isValidGame(payload.g)) {
    throw new Error(`Invalid challenge game: ${String(payload.g)}`);
  }
  if (!isValidAgeGroup(payload.ag)) {
    throw new Error(`Invalid challenge age group: ${String(payload.ag)}`);
  }
  const score = Math.round(payload.s);
  if (!isValidScore(score)) {
    throw new Error(`Challenge score out of bounds: ${String(payload.s)}`);
  }

  const name = sanitizeChallengerName(payload.n);
  const avatar = sanitizeField(payload.a, MAX_AVATAR_LEN) || '🦊';
  const metric = sanitizeField(payload.m, MAX_METRIC_LEN) || CHALLENGE_GAME_META[payload.g].defaultMetric;
  const badge = sanitizeField(payload.b, MAX_BADGE_LEN);
  const key = sanitizeField(payload.k, MAX_KEY_LEN);
  if (!key) {
    throw new Error('Challenge key (k) is required');
  }
  const grid = sanitizeField(payload.eg, MAX_GRID_LEN, true);

  const raw = [
    '1',
    payload.g,
    name,
    avatar,
    String(score),
    metric,
    String(payload.ag),
    badge,
    key,
    grid,
  ].join('|');

  const body = bytesToBase64Url(encodeUtf8(raw));
  const sig = computeSignature(body);
  return `${body}.${sig}`;
}

/**
 * Giải mã & xác thực chữ ký token thách đấu. Trả về `null` nếu sai chữ ký hoặc dữ liệu không hợp lệ.
 */
export function decodeChallenge(token: string | null | undefined): ChallengePayloadV1 | null {
  if (typeof token !== 'string') return null;
  const trimmed = token.trim();
  if (!trimmed || trimmed.length > 512) return null;

  const dotIdx = trimmed.indexOf('.');
  if (dotIdx <= 0 || dotIdx !== trimmed.lastIndexOf('.')) return null;

  const body = trimmed.slice(0, dotIdx);
  const sig = trimmed.slice(dotIdx + 1);
  if (sig.length !== SIG_LEN || !/^[0-9a-z]+$/.test(sig)) return null;

  const expectedSig = computeSignature(body);
  if (!constantTimeEqual(sig, expectedSig)) return null;

  const bytes = base64UrlToBytes(body);
  if (!bytes) return null;

  const raw = decodeUtf8(bytes);
  if (!raw) return null;

  const parts = raw.split('|');
  if (parts.length !== 10) return null;

  const [vStr, gStr, nRaw, aRaw, sStr, mRaw, agStr, bRaw, kRaw, egRaw] = parts;
  if (vStr !== '1') return null;
  if (!isValidGame(gStr)) return null;

  if (!/^\d+$/.test(sStr)) return null;
  const s = Number(sStr);
  if (!isValidScore(s)) return null;

  if (!/^[012]$/.test(agStr)) return null;
  const ag = Number(agStr) as ChallengeAgeGroup;
  if (!isValidAgeGroup(ag)) return null;

  const n = sanitizeChallengerName(nRaw);
  const a = sanitizeField(aRaw, MAX_AVATAR_LEN) || '🦊';
  const m = sanitizeField(mRaw, MAX_METRIC_LEN) || CHALLENGE_GAME_META[gStr].defaultMetric;
  const b = sanitizeField(bRaw, MAX_BADGE_LEN);
  const k = sanitizeField(kRaw, MAX_KEY_LEN);
  if (!k) return null;
  const eg = sanitizeField(egRaw, MAX_GRID_LEN, true);

  const payload: ChallengePayloadV1 = {
    v: 1,
    g: gStr,
    n,
    a,
    s,
    m,
    ag,
    k,
  };
  if (b) payload.b = b;
  if (eg) payload.eg = eg;
  return payload;
}

function extractParamFromQueryString(query: string, param: string): string | null {
  if (!query) return null;
  const cleaned = query.startsWith('?') ? query.slice(1) : query;
  if (!cleaned) return null;
  const params = new URLSearchParams(cleaned);
  return params.get(param);
}

/**
 * Đọc token `?c=<token>` từ `location.search` hoặc `location.hash` (hỗ trợ `#c=...`, `#?c=...`, `#/route?c=...`).
 */
export function decodeChallengeFromUrl(search?: string, hash?: string): ChallengePayloadV1 | null {
  const fromSearch = extractParamFromQueryString(search ?? '', 'c');
  if (fromSearch) {
    const decoded = decodeChallenge(fromSearch);
    if (decoded) return decoded;
  }

  const rawHash = (hash ?? '').trim();
  if (!rawHash) return null;
  const withoutSharp = rawHash.startsWith('#') ? rawHash.slice(1) : rawHash;
  if (!withoutSharp) return null;

  const qIdx = withoutSharp.indexOf('?');
  const hashQuery = qIdx >= 0 ? withoutSharp.slice(qIdx + 1) : withoutSharp;
  const fromHash = extractParamFromQueryString(hashQuery, 'c');
  if (!fromHash) return null;
  return decodeChallenge(fromHash);
}

/**
 * Tạo URL thách đấu hoàn chỉnh kèm tham số `?c=<token>` và tuỳ chọn `utm_source`.
 */
export function buildChallengeUrl(
  payload: ChallengePayloadV1,
  baseUrl?: string,
  utmSource?: string
): string {
  const envBase =
    typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_SITE_URL
      ? process.env.NEXT_PUBLIC_SITE_URL
      : DEFAULT_SITE_URL;
  const root = (baseUrl || envBase || DEFAULT_SITE_URL).replace(/\/$/, '');
  const token = encodeChallenge(payload);
  const params = new URLSearchParams();
  params.set('c', token);
  if (utmSource && utmSource.trim()) {
    params.set('utm_source', utmSource.trim());
  }
  return `${root}/?${params.toString()}`;
}

/**
 * Tạo nội dung lời mời thách đấu thân thiện để dán lên Zalo / Facebook / Messenger.
 */
export function buildChallengeCaption(payload: ChallengePayloadV1, url: string): string {
  const meta = CHALLENGE_GAME_META[payload.g];
  const scoreFormatted = payload.s.toLocaleString('en-US');
  const lines = [
    `${payload.a} ${sanitizeChallengerName(payload.n)} vừa đạt ${scoreFormatted} ${payload.m} trong ${meta.emoji} ${meta.name} trên MasterVoca!`,
  ];
  if (payload.eg) {
    lines.push(payload.eg);
  }
  lines.push(`⚔️ Bạn có vượt qua được không? Chơi ngay miễn phí (không cần đăng nhập): ${url}`);
  return lines.join('\n');
}
