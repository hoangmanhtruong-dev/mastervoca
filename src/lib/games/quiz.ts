import type { QType } from '@/lib/learning/questions';
import { Rng, shuffle } from '@/lib/core/rng';

export const QUESTION_SECONDS: Record<QType, number> = {
  meaning: 15,
  word: 15,
  listen: 25,
};

export function questionSeconds(type: QType): number {
  return QUESTION_SECONDS[type] ?? 15;
}

export const WARN_SECONDS = 5;

/** Thưởng tốc độ: dùng ≤ 25% thời gian → 50; ≤ 50% → 25; còn lại 0 */
export function speedBonus(secondsUsed: number, limit: number): number {
  if (limit <= 0) return 0;
  if (secondsUsed <= limit * 0.25) return 50;
  if (secondsUsed <= limit * 0.5) return 25;
  return 0;
}

/** Điểm mỗi câu: 100 + 10 * min(combo, 10) + speedBonus - 25 * hintsUsed, tối thiểu 25 */
export function answerPoints(combo: number, secondsUsed: number, limit: number, hintsUsed: number): number {
  const base = 100 + 10 * Math.min(Math.max(0, combo), 10);
  const bonus = speedBonus(secondsUsed, limit);
  const penalty = 25 * Math.max(0, hintsUsed);
  return Math.max(25, base + bonus - penalty);
}

export const LIFELINES = {
  fifty: 2,
  hint: 3,
} as const;

/**
 * 50:50 - Loại 2 đáp án sai; nếu có ít hơn 3 lựa chọn thì loại ít đi
 * sao cho luôn còn ít nhất 2 lựa chọn (gồm đáp án đúng). Trả về mảng id các đáp án bị loại.
 */
export function eliminateOptions(
  options: readonly { id: string }[],
  answerId: string,
  rng: Rng = Math.random
): string[] {
  const wrong = options.filter((o) => o.id !== answerId);
  const maxToEliminate = Math.min(2, Math.max(0, options.length - 2));
  if (maxToEliminate <= 0 || wrong.length === 0) return [];
  const count = Math.min(maxToEliminate, wrong.length);
  return shuffle(wrong, rng)
    .slice(0, count)
    .map((o) => o.id);
}

/**
 * Mặt nạ chữ: hiện `revealed` chữ cái đầu, phần còn lại là `_`,
 * giữ nguyên khoảng trắng và dấu câu. Các ký tự cách nhau 1 khoảng trắng.
 * `revealed` bị kẹp trong [0, số chữ cái].
 */
export function maskWord(word: string, revealed: number): string {
  if (!word) return '';
  const isLetter = (c: string) => /^[a-zA-Z]$/.test(c);
  let totalLetters = 0;
  for (const c of word) {
    if (isLetter(c)) totalLetters += 1;
  }
  const clamped = Math.max(0, Math.min(revealed, totalLetters));

  let lettersSeen = 0;
  const tokens: string[] = [];
  for (const c of word) {
    if (isLetter(c)) {
      lettersSeen += 1;
      tokens.push(lettersSeen <= clamped ? c : '_');
    } else {
      tokens.push(c);
    }
  }
  return tokens.join(' ');
}

export type StreakLevel = 'none' | 'warm' | 'hot' | 'blaze';

export function streakLevel(combo: number): StreakLevel {
  if (combo >= 8) return 'blaze';
  if (combo >= 5) return 'hot';
  if (combo >= 3) return 'warm';
  return 'none';
}

export const STREAK_MILESTONES = [3, 5, 8, 10] as const;

export interface AnswerRecord {
  ok: boolean;
  seconds: number;
  points: number;
}

export interface QuizSummary {
  answered: number;
  correct: number;
  wrong: number;
  accuracy: number;
  bestStreak: number;
  avgSeconds: number;
  fastest: number | null;
  points: number;
}

export function summarize(answers: readonly AnswerRecord[]): QuizSummary {
  const answered = answers.length;
  let correct = 0;
  let wrong = 0;
  let points = 0;
  let bestStreak = 0;
  let currentStreak = 0;
  let totalSeconds = 0;
  let fastest: number | null = null;

  for (const a of answers) {
    totalSeconds += a.seconds;
    points += a.points;
    if (a.ok) {
      correct += 1;
      currentStreak += 1;
      if (currentStreak > bestStreak) bestStreak = currentStreak;
      if (fastest === null || a.seconds < fastest) {
        fastest = a.seconds;
      }
    } else {
      wrong += 1;
      currentStreak = 0;
    }
  }

  const accuracy = answered > 0 ? Math.round((correct / answered) * 100) : 0;
  const avgSeconds = answered > 0 ? Math.round((totalSeconds / answered) * 10) / 10 : 0;
  const roundedFastest = fastest !== null ? Math.round(fastest * 10) / 10 : null;

  return {
    answered,
    correct,
    wrong,
    accuracy,
    bestStreak,
    avgSeconds,
    fastest: roundedFastest,
    points,
  };
}
