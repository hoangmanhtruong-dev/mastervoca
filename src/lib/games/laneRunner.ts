import type { UserStats, VocabWord } from '@/types/vocab';
import { buildOptions, prioritizeWords } from '@/lib/learning/questions';
import type { Rng } from '@/lib/core/rng';
import { shuffle } from '@/lib/core/rng';

/** Chạy đường đua: 3 làn, mỗi làn một đáp án, chọn làn có từ đúng với nghĩa trước khi cổng chạm tới. */
export const LANES = 3;
export const LIVES = 3;
export const MAX_SLOWS = 2;
export const MAX_PEEKS = 1;
export const PEEK_DURATION_MS = 1500;

export const clampLane = (lane: number): number => Math.max(0, Math.min(LANES - 1, lane));
export const moveLane = (lane: number, dir: -1 | 1): number => clampLane(lane + dir);

/** Thời gian (ms) để một hàng cổng chạy từ xa tới chỗ nhân vật: càng về sau càng nhanh, có mức sàn */
export const travelMs = (level: number): number => Math.max(2400, 6500 - 350 * Math.max(0, level));

/** Kéo dài thời gian đến của cổng hiện tại thêm 40% mỗi lần dùng làm chậm (tối đa 2 lần mỗi ván) */
export function slowedTravelMs(baseTravelMs: number, usedSlow: number | boolean = 1): number {
  if (baseTravelMs <= 0) return 0;
  if (typeof usedSlow === 'boolean') {
    return usedSlow ? Math.round(baseTravelMs * 1.4) : Math.round(baseTravelMs);
  }
  if (usedSlow <= 0) return Math.round(baseTravelMs);
  return Math.round(baseTravelMs * (1 + 0.4 * usedSlow));
}

/** Điểm qua cổng: nếu đã hé lộ thì chỉ nhận 50% điểm, tối thiểu 20 */
export function gateScoreWithPeek(baseScore: number, peeked: boolean = true): number {
  if (!peeked) return Math.max(0, Math.round(baseScore));
  return Math.max(20, Math.round(baseScore * 0.5));
}

/** Điểm cơ bản qua cổng khi không phạt hé lộ: tăng dần theo combo */
export const normalGateScore = (combo: number): number => 100 + 10 * Math.min(Math.max(0, combo) + 1, 10);

/** Tỉ lệ chính xác (%) làm tròn nguyên */
export function accuracyPct(correct: number, total: number): number {
  if (total <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((correct / total) * 100)));
}

/** Tốc độ hiện tại tính bằng giây/cổng (1 chữ số thập phân) */
export function speedSeconds(travelMsVal: number): string {
  const s = Math.max(0, travelMsVal) / 1000;
  return s.toFixed(1);
}

/** Mức cảnh báo mạng: còn 1 tim là 'warn', còn lại 'ok' */
export function levelForLives(lives: number): 'ok' | 'warn' {
  return lives <= 1 ? 'warn' : 'ok';
}

export interface Gate {
  word: VocabWord;
  /** Đúng LANES lựa chọn, đáp án nằm ở làn `correctLane` */
  options: VocabWord[];
  correctLane: number;
}

export function buildGates(words: readonly VocabWord[], stats: UserStats, opts: { max?: number; rng?: Rng } = {}): Gate[] {
  const { max = 15, rng = Math.random } = opts;
  const out: Gate[] = [];
  for (const word of prioritizeWords(words, stats, rng).slice(0, max)) {
    const options = buildOptions(word, words, LANES, rng);
    if (options.length < 2) continue; // cần ít nhất 2 làn để có lựa chọn
    // đưa đáp án ra làn ngẫu nhiên nhưng giữ đủ số làn
    const shuffled = shuffle(options, rng);
    out.push({ word, options: shuffled, correctLane: shuffled.findIndex((o) => o.id === word.id) });
  }
  return out;
}

/** Cổng chạm tới nhân vật: đúng nếu nhân vật đang ở làn đáp án */
export const resolveGate = (playerLane: number, gate: Pick<Gate, 'correctLane'>): boolean => playerLane === gate.correctLane;

export interface LaneRunnerSummary {
  passed: number;
  total: number;
  correct: number;
  lives: number;
  accuracy: number;
  streak: number;
  bestStreak: number;
  xp: number;
  speed: string;
}

export function summarizeRunner(input: {
  passed: number;
  total: number;
  correct: number;
  lives: number;
  streak: number;
  bestStreak: number;
  xp: number;
  travelMs: number;
}): LaneRunnerSummary {
  return {
    passed: Math.max(0, input.passed),
    total: Math.max(0, input.total),
    correct: Math.max(0, input.correct),
    lives: Math.max(0, input.lives),
    accuracy: accuracyPct(input.correct, input.passed),
    streak: Math.max(0, input.streak),
    bestStreak: Math.max(0, input.bestStreak),
    xp: Math.max(0, input.xp),
    speed: speedSeconds(input.travelMs),
  };
}
