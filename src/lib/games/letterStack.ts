import type { VocabWord } from '@/types/vocab';
import type { Rng } from '@/lib/core/rng';
import { shuffle } from '@/lib/core/rng';

/**
 * Xếp chữ rơi: các chữ cái của từ rơi từ trên xuống ở nhiều cột. Người chơi bắt (gõ phím hoặc bấm)
 * đúng chữ kế tiếp để xếp từ theo thứ tự. Chữ rơi chạm đáy sẽ quay lại trên đầu ở cột khác nên luôn bắt được.
 * Bắt nhầm chữ thì mất một tim. Hết giờ cũng mất một tim.
 */

export const COLS = 6;
export const LIVES = 3;
export const DECOYS = 2; // số chữ nhiễu thêm vào
export const FALL_PER_SEC = 0.28; // quãng đường (0..1) mỗi giây

export const SLOW_FACTOR = 0.5;
export const SLOW_SECONDS = 5;
export const MAX_SLOWS = 2;

export const MAX_HINTS = 3;
export const HINT_SECONDS = 2;
export const HINT_SCORE_FACTOR = 0.7;
export const MIN_HINT_SCORE = 20;

export interface Tile {
  id: number;
  ch: string;
  col: number;
  /** 0 = đỉnh khung, 1 = đáy. Âm nghĩa là chưa vào khung (đang chờ) */
  y: number;
}

export interface StackState {
  word: string;
  /** Số chữ đã xếp đúng */
  placed: number;
  tiles: Tile[];
  /** Thời gian còn lại (giây) */
  timeLeft: number;
  status: 'playing' | 'done' | 'timeout';
}

/** Từ chơi được: chỉ gồm chữ cái, dài 3-9 */
export const isStackable = (word: string): boolean => /^[a-z]{3,9}$/i.test(word);

export const timeFor = (word: string): number => 8 + word.length * 3;

/** Hệ số tốc độ rơi: 0.5 khi đang trong thời gian làm chậm, 1 khi bình thường */
export function fallFactor(now: number, slowUntil: number): number {
  return now < slowUntil ? SLOW_FACTOR : 1;
}

/** Tìm tileId của chữ đúng kế tiếp đang hiển thị trong khung rơi (thấp nhất nếu có nhiều tile cùng chữ) */
export function nextLetterTileId(state: StackState): number | null {
  if (state.status !== 'playing') return null;
  const target = nextLetter(state);
  if (!target) return null;
  const hits = state.tiles.filter((t) => t.ch === target && isVisible(t)).sort((a, b) => b.y - a.y);
  return hits.length > 0 ? hits[0].id : null;
}

/** Nhắc lại cột khác với cột trước để các chữ không chồng lên nhau */
const pickCol = (rng: Rng, used: Set<number>): number => {
  const free = Array.from({ length: COLS }, (_, i) => i).filter((c) => !used.has(c));
  const pool = free.length > 0 ? free : Array.from({ length: COLS }, (_, i) => i);
  return pool[Math.floor(rng() * pool.length)];
};

export function initStack(word: string, rng: Rng = Math.random): StackState {
  const w = word.toLowerCase();
  const letters = w.split('');
  const pool = 'abcdefghijklmnopqrstuvwxyz'.split('').filter((c) => !w.includes(c));
  const decoys = shuffle(pool, rng).slice(0, DECOYS);
  const chars = shuffle([...letters, ...decoys], rng);
  const used = new Set<number>();
  const tiles: Tile[] = chars.map((ch, i) => {
    const col = pickCol(rng, used);
    used.add(col);
    if (used.size >= COLS) used.clear();
    // Dàn đều theo chiều dọc để các chữ không rơi cùng lúc
    return { id: i, ch, col, y: -(i / chars.length) * 1.1 + 0.2 };
  });
  return { word: w, placed: 0, tiles, timeLeft: timeFor(w), status: 'playing' };
}

/** Tiến thời gian dt giây: chữ rơi, chạm đáy thì quay lại đỉnh ở cột khác */
export function stepStack(
  state: StackState,
  dt: number,
  rng: Rng = Math.random,
  speedFactor: number = 1
): StackState {
  if (state.status !== 'playing') return state;
  const timeLeft = Math.max(0, state.timeLeft - dt);
  const occupied = new Set(state.tiles.filter((t) => t.y > -0.1 && t.y < 0.3).map((t) => t.col));
  const tiles = state.tiles.map((t) => {
    const y = t.y + FALL_PER_SEC * dt * speedFactor;
    if (y <= 1) return { ...t, y };
    const col = pickCol(rng, occupied);
    occupied.add(col);
    return { ...t, y: -0.1, col };
  });
  return { ...state, tiles, timeLeft, status: timeLeft <= 0 ? 'timeout' : 'playing' };
}

export type CatchResult = 'correct' | 'wrong' | 'none';

export const nextLetter = (state: StackState): string | undefined => state.word[state.placed];

/** Chữ đang nhìn thấy trong khung (đã vào khung, chưa chạm đáy) */
export const isVisible = (t: Tile): boolean => t.y >= 0 && t.y <= 1;

/**
 * Bắt một chữ theo phím: lấy chữ thấp nhất đang hiện. Đúng chữ kế tiếp thì xếp được;
 * chữ khác thì tính là bắt nhầm. Phím không có chữ nào hiện trong khung thì bỏ qua.
 */
export function catchLetter(state: StackState, raw: string): { state: StackState; result: CatchResult } {
  const ch = raw.toLowerCase();
  if (state.status !== 'playing' || !/^[a-z]$/.test(ch)) return { state, result: 'none' };
  const hit = state.tiles.filter((t) => t.ch === ch && isVisible(t)).sort((a, b) => b.y - a.y)[0];
  if (!hit) return { state, result: 'none' };
  return catchTile(state, hit.id);
}

/** Bắt một chữ cụ thể (bấm chuột / chạm) */
export function catchTile(state: StackState, tileId: number): { state: StackState; result: CatchResult } {
  if (state.status !== 'playing') return { state, result: 'none' };
  const tile = state.tiles.find((t) => t.id === tileId);
  if (!tile || !isVisible(tile)) return { state, result: 'none' };
  const tiles = state.tiles.map((t) => (t.id === tileId ? { ...t, y: -0.1 } : t)); // chữ bị bắt quay lại trên đầu để còn dùng cho chữ lặp
  if (tile.ch === nextLetter(state)) {
    const placed = state.placed + 1;
    return { state: { ...state, tiles, placed, status: placed >= state.word.length ? 'done' : 'playing' }, result: 'correct' };
  }
  return { state: { ...state, tiles }, result: 'wrong' };
}

/** Chọn các từ chơi được, ưu tiên theo thứ tự `ordered` nếu có */
export function pickStackWords(words: readonly VocabWord[], opts: { max?: number; rng?: Rng; ordered?: readonly VocabWord[] } = {}): VocabWord[] {
  const { max = 10, rng = Math.random } = opts;
  const src = opts.ordered ?? shuffle(words, rng);
  return src.filter((w) => isStackable(w.word)).slice(0, max);
}

export const stackScore = (timeLeft: number, combo: number): number => 100 + Math.round(timeLeft) * 5 + 10 * Math.min(combo, 10);

/** Tính điểm có tính tới số lần dùng gợi ý (nếu dùng gợi ý thì chỉ nhận 70% điểm, tối thiểu 20) */
export function stackScoreWithHints(timeLeft: number, combo: number, hintsUsed: number): number {
  const base = stackScore(timeLeft, combo);
  if (hintsUsed <= 0) return base;
  return Math.max(MIN_HINT_SCORE, Math.round(base * HINT_SCORE_FACTOR));
}

/** Tỷ lệ bắt chuẩn (0..100) */
export function calcAccuracy(correct: number, total: number): number {
  if (total <= 0) return 100;
  return Math.max(0, Math.min(100, Math.round((correct / total) * 100)));
}
