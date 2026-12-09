import type { VocabWord } from '@/types/vocab';
import type { Rng } from '@/lib/core/rng';

/** Đập chuột: từ trồi lên từ 9 lỗ, chỉ đập những từ thuộc đúng chủ đề đang hỏi. */
export const HOLES = 9;
export const ROUND_SECONDS = 45;
export const LIVES = 3;
export const MAX_FREEZES = 2;
export const FREEZE_DURATION_MS = 3000;

// Bố cục phím giống bàn phím số (7 8 9 / 4 5 6 / 1 2 3) và cụm QWE / ASD / ZXC
const KEY_ROWS = [
  ['q', 'w', 'e', '7', '8', '9'],
  ['a', 's', 'd', '4', '5', '6'],
  ['z', 'x', 'c', '1', '2', '3'],
];
const KEY_TO_HOLE: Record<string, number> = {};
KEY_ROWS.forEach((row, r) => row.forEach((k, i) => (KEY_TO_HOLE[k] = r * 3 + (i % 3))));

export const keyToHole = (key: string): number | undefined => KEY_TO_HOLE[key.toLowerCase()];
/** Phím gợi ý hiển thị trên từng lỗ */
export const holeLabel = (hole: number): string => KEY_ROWS[Math.floor(hole / 3)][hole % 3].toUpperCase();

export interface Difficulty {
  /** Khoảng cách giữa hai lần trồi lên (ms) */
  spawnEveryMs: number;
  /** Thời gian một từ ở lại trên mặt đất (ms) */
  lifetimeMs: number;
  /** Tỉ lệ từ đúng chủ đề (0..1) */
  targetRatio: number;
}

/** Độ khó tăng theo thời gian chơi: trồi nhanh hơn, ở lại ngắn hơn, nhiều từ nhiễu hơn */
export function difficulty(elapsedSec: number): Difficulty {
  const t = Math.min(1, Math.max(0, elapsedSec / ROUND_SECONDS));
  return {
    spawnEveryMs: Math.round(1100 - 550 * t),
    lifetimeMs: Math.round(2200 - 900 * t),
    targetRatio: 0.55 - 0.15 * t,
  };
}

export interface Spawn {
  hole: number;
  word: VocabWord;
  isTarget: boolean;
  lifetimeMs: number;
}

/** Chọn lỗ trống và từ cho lần trồi lên kế tiếp; null nếu mọi lỗ đều đang có từ */
export function planSpawn(
  occupied: ReadonlySet<number>,
  targets: readonly VocabWord[],
  distractors: readonly VocabWord[],
  elapsedSec: number,
  rng: Rng = Math.random
): Spawn | null {
  const free = Array.from({ length: HOLES }, (_, i) => i).filter((i) => !occupied.has(i));
  if (free.length === 0) return null;
  const d = difficulty(elapsedSec);
  const wantTarget = targets.length > 0 && (distractors.length === 0 || rng() < d.targetRatio);
  const list = wantTarget ? targets : distractors;
  if (list.length === 0) return null;
  return {
    hole: free[Math.floor(rng() * free.length)],
    word: list[Math.floor(rng() * list.length)],
    isTarget: wantTarget,
    lifetimeMs: d.lifetimeMs,
  };
}

/**
 * Hệ số trôi thời gian cho từ và tần suất trồi lên khi đóng băng.
 * Trong 3 giây thật (now < frozenUntil): trả về 0 (từ không già đi, lỗ mới không trồi).
 * Khi hết đóng băng hoặc không đóng băng (now >= frozenUntil): trả về 1.
 */
export function freezeFactor(now: number, frozenUntil: number): number {
  if (typeof now !== 'number' || typeof frozenUntil !== 'number' || Number.isNaN(now) || Number.isNaN(frozenUntil)) {
    return 1;
  }
  return now < frozenUntil ? 0 : 1;
}

/** Kiểm tra xem có thể kích hoạt đóng băng không */
export function canFreeze(freezesLeft: number, now: number, frozenUntil: number): boolean {
  return freezesLeft > 0 && now >= frozenUntil;
}

/** Mức cảnh báo hiển thị trên Dynamic Island */
export function levelForWhack(timeLeft: number, lives: number): 'ok' | 'warn' | 'critical' {
  if (timeLeft <= 5 && timeLeft > 0) return 'critical';
  if (timeLeft <= 10 || lives <= 1) return 'warn';
  return 'ok';
}

/** Tính tỉ lệ chính xác phần trăm: đập đúng / tổng lần đập */
export function whackAccuracy(hits: number, misses: number): number {
  const safeHits = Math.max(0, hits);
  const safeMisses = Math.max(0, misses);
  const total = safeHits + safeMisses;
  if (total <= 0) return 0;
  return Math.round((safeHits / total) * 100);
}

/** Kiểm tra xem chuỗi có rơi vào các mốc kích hoạt sự kiện streak (3, 5, 8) không */
export function isStreakMilestone(streak: number): boolean {
  return streak === 3 || streak === 5 || streak === 8;
}

export interface WhackSummary {
  hits: number;
  misses: number;
  total: number;
  accuracy: number;
  streak: number;
  bestStreak: number;
  score: number;
  xp: number;
}

/** Tổng hợp các thông số hiển thị của ván chơi */
export function summarizeWhack(
  hits: number,
  misses: number,
  streak: number,
  bestStreak: number,
  score: number,
  xp: number
): WhackSummary {
  const safeHits = Math.max(0, hits);
  const safeMisses = Math.max(0, misses);
  return {
    hits: safeHits,
    misses: safeMisses,
    total: safeHits + safeMisses,
    accuracy: whackAccuracy(safeHits, safeMisses),
    streak: Math.max(0, streak),
    bestStreak: Math.max(0, bestStreak),
    score: Math.max(0, score),
    xp: Math.max(0, xp),
  };
}
