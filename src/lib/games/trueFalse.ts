import type { VocabWord } from '@/types/vocab';
import type { Rng } from '@/lib/core/rng';

export const ROUND_SECONDS = 60;
export const WARN_AT = 10;
export const CRITICAL_AT = 5;
export const SKIPS = 3;
export const TIME_BONUS_PER_TIER = 3;
export const MAX_BONUS_TIERS = 4;

export function canAwardTimeBonus(awardedCount: number): boolean {
  return awardedCount < MAX_BONUS_TIERS;
}

/** Hệ số điểm tăng mỗi 5 câu đúng liên tiếp, tối đa x5 */
export const multiplierFor = (streak: number): number => {
  if (streak < 0) return 1;
  return Math.min(5, 1 + Math.floor(streak / 5));
};

export const pointsFor = (streak: number): number => 100 * multiplierFor(streak);

/** Đúng khi hệ số nhân tăng bậc: đạt chuỗi 5, 10, 15, 20 */
export function tierUp(prevStreak: number, nextStreak: number): boolean {
  return multiplierFor(nextStreak) > multiplierFor(prevStreak);
}

/** Điểm thưởng tốc độ: ≤ 1.5s → +25, ≤ 3s → +10, còn lại 0 */
export function speedBonus(answerSeconds: number): number {
  if (answerSeconds <= 1.5) return 25;
  if (answerSeconds <= 3) return 10;
  return 0;
}

export type TFLevel = 'ok' | 'warn' | 'critical';

export function levelFor(timeLeft: number): TFLevel {
  if (timeLeft <= CRITICAL_AT) return 'critical';
  if (timeLeft <= WARN_AT) return 'warn';
  return 'ok';
}

export interface TFAnswerRecord {
  ok: boolean;
  seconds: number;
}

export interface TFSummary {
  answered: number;
  correct: number;
  wrong: number;
  accuracy: number;
  bestStreak: number;
  avgSeconds: number;
  perMinute: number;
}

export function summarize(answers: readonly TFAnswerRecord[]): TFSummary {
  const answered = answers.length;
  let correct = 0;
  let wrong = 0;
  let bestStreak = 0;
  let currentStreak = 0;
  let totalSeconds = 0;

  for (const a of answers) {
    totalSeconds += a.seconds;
    if (a.ok) {
      correct += 1;
      currentStreak += 1;
      if (currentStreak > bestStreak) bestStreak = currentStreak;
    } else {
      wrong += 1;
      currentStreak = 0;
    }
  }

  const accuracy = answered > 0 ? Math.round((correct / answered) * 100) : 0;
  const avgSeconds = answered > 0 ? Math.round((totalSeconds / answered) * 10) / 10 : 0;
  const perMinute = totalSeconds > 0 ? Math.round((answered / totalSeconds) * 60) : 0;

  return {
    answered,
    correct,
    wrong,
    accuracy,
    bestStreak,
    avgSeconds,
    perMinute,
  };
}

export interface TFQuestion {
  word: VocabWord;
  /** Từ có nghĩa đang hiển thị: chính từ (đúng) hoặc từ khác (sai) */
  shown: VocabWord;
  isTrue: boolean;
}

/**
 * Câu hỏi tiếp theo: lần lượt qua danh sách từ đã trộn; một nửa số câu ghép đúng nghĩa, nửa còn lại ghép nghĩa của từ khác.
 * Cần ít nhất 2 từ. `forceTrue` cho phép kiểm thử xác định.
 */
export function nextQuestion(order: readonly VocabWord[], index: number, rng: Rng = Math.random, forceTrue?: boolean): TFQuestion {
  const word = order[index % order.length];
  const isTrue = forceTrue ?? rng() < 0.5;
  if (isTrue || order.length < 2) return { word, shown: word, isTrue: true };
  let other = order[Math.floor(rng() * order.length)];
  for (let guard = 0; guard < 8 && (other.id === word.id || other.word === word.word); guard++) {
    other = order[Math.floor(rng() * order.length)];
  }
  if (other.id === word.id || other.word === word.word) return { word, shown: word, isTrue: true };
  return { word, shown: other, isTrue: false };
}
