import type { LevelBand, VocabWord } from '@/types/vocab';
import { addDays } from '@/lib/core/dates';
import { pickDaily } from '@/lib/core/rng';

export type LetterState = 'correct' | 'present' | 'absent';
export const MAX_GUESSES = 6;
export const MIN_LEN = 5;
export const MAX_LEN = 9;

/** Chấm một lượt đoán (đúng luật Wordle: chữ lặp chỉ được tô vàng tối đa bằng số lần xuất hiện còn lại trong đáp án) */
export function evaluateGuess(guess: string, answer: string): LetterState[] {
  const res: LetterState[] = Array.from({ length: answer.length }, () => 'absent');
  const remaining: Record<string, number> = {};
  for (let i = 0; i < answer.length; i++) {
    if (guess[i] === answer[i]) res[i] = 'correct';
    else remaining[answer[i]] = (remaining[answer[i]] ?? 0) + 1;
  }
  for (let i = 0; i < answer.length; i++) {
    if (res[i] !== 'correct' && (remaining[guess[i]] ?? 0) > 0) {
      res[i] = 'present';
      remaining[guess[i]]--;
    }
  }
  return res;
}

const RANK: Record<LetterState, number> = { absent: 0, present: 1, correct: 2 };

/** Trạng thái tốt nhất đã biết của từng chữ cái (để tô bàn phím) */
export function keyStates(guesses: string[], answer: string): Record<string, LetterState> {
  const out: Record<string, LetterState> = {};
  for (const g of guesses) {
    evaluateGuess(g, answer).forEach((st, i) => {
      const ch = g[i];
      if (!out[ch] || RANK[st] > RANK[out[ch]]) out[ch] = st;
    });
  }
  return out;
}

/** Từ đủ điều kiện: chỉ gồm chữ cái, dài 5-9, thuộc hệ thống (không phải từ người dùng tự nạp) */
export const isWordleCandidate = (w: VocabWord): boolean =>
  new RegExp(`^[a-z]{${MIN_LEN},${MAX_LEN}}$`).test(w.word) && !w.topicId.startsWith('custom-');

/**
 * Từ của ngày theo cấp độ: mọi người chơi cùng cấp, cùng ngày (giờ máy) có cùng từ.
 * Danh sách được sắp theo id để kết quả không phụ thuộc thứ tự dữ liệu.
 */
export function dailyWord(words: readonly VocabWord[], band: LevelBand, ymd: string): VocabWord | undefined {
  const pool = words.filter((w) => w.band === band && isWordleCandidate(w)).sort((a, b) => (a.id < b.id ? -1 : 1));
  return pickDaily(pool, ymd, band);
}

export interface WordleDay {
  guesses: string[];
  status: 'playing' | 'won' | 'lost';
}

export interface WordleStats {
  played: number;
  won: number;
  streak: number;
  best: number;
  lastWonDate: string | null;
  /** distribution[i] = số ván thắng ở lượt đoán thứ i+1 */
  distribution: number[];
}

export const emptyWordleStats = (): WordleStats => ({
  played: 0,
  won: 0,
  streak: 0,
  best: 0,
  lastWonDate: null,
  distribution: Array.from({ length: MAX_GUESSES }, () => 0),
});

/** Tỉ lệ thắng (%) từ 0 đến 100, làm tròn */
export function calcWinRate(won: number, played: number): number {
  if (played <= 0 || won <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((won / played) * 100)));
}

/** Tỉ lệ phần trăm của thanh phân bố lượt đoán (0..100) */
export function distributionBarPct(count: number, maxCount: number): number {
  if (count <= 0 || maxCount <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((count / maxCount) * 100)));
}

/** Kiểm tra chuỗi thắng có đạt mốc 3, 7, 14 ngày hay không */
export function isStreakMilestone(streak: number): boolean {
  return streak === 3 || streak === 7 || streak === 14;
}

/** Tên danh hiệu hoặc nhãn của mốc chuỗi */
export function streakMilestoneName(streak: number): string | null {
  if (streak >= 14) return 'Chuỗi 14 ngày';
  if (streak >= 7) return 'Chuỗi 7 ngày';
  if (streak >= 3) return 'Chuỗi 3 ngày';
  return null;
}

/** Đếm số chữ đúng vị trí (correct) và đúng chữ nhưng sai chỗ (present) */
export function countGuessMatches(guess: string, answer: string): { correct: number; present: number } {
  const states = evaluateGuess(guess, answer);
  let correct = 0;
  let present = 0;
  for (const s of states) {
    if (s === 'correct') correct++;
    else if (s === 'present') present++;
  }
  return { correct, present };
}

export type GuessDotState = 'unused' | 'correct' | 'present' | 'absent';

/** Trạng thái chấm lượt đoán trên đảo trạng thái */
export function guessDotState(guess: string | undefined, answer: string): GuessDotState {
  if (!guess) return 'unused';
  if (guess === answer) return 'correct';
  const { correct, present } = countGuessMatches(guess, answer);
  if (correct > 0 || present > 0) return 'present';
  return 'absent';
}

/**
 * Cập nhật thống kê khi kết thúc một ván. Chuỗi = số ngày liên tiếp có thắng:
 * thắng hôm qua -> +1; hôm nay đã tính rồi -> giữ nguyên; bỏ lỡ ngày hoặc thua -> về 0 (thắng thì thành 1).
 */
export function applyResult(prev: WordleStats, date: string, won: boolean, guessCount: number): WordleStats {
  const next: WordleStats = { ...prev, distribution: [...prev.distribution], played: prev.played + 1 };
  if (!won) {
    next.streak = 0;
    return next;
  }
  next.won += 1;
  if (prev.lastWonDate === date) next.streak = prev.streak;
  else if (prev.lastWonDate === addDays(date, -1)) next.streak = prev.streak + 1;
  else next.streak = 1;
  next.best = Math.max(prev.best, next.streak);
  next.lastWonDate = date;
  const idx = Math.min(Math.max(guessCount, 1), MAX_GUESSES) - 1;
  next.distribution[idx] += 1;
  return next;
}

/** Tạo lưới emoji Wordle (KHÔNG lộ đáp án) */
export function buildWordleEmojiGrid(guesses: string[], answer: string): string {
  const icon: Record<LetterState, string> = { correct: '🟩', present: '🟨', absent: '⬛' };
  return guesses
    .map((g) =>
      evaluateGuess(g, answer)
        .map((s) => icon[s])
        .join('')
    )
    .join('\n');
}

/** Chuỗi chia sẻ kiểu emoji, KHÔNG lộ đáp án */
export function buildShareText(
  date: string,
  guesses: string[],
  answer: string,
  won: boolean,
  challengeUrl?: string
): string {
  const grid = buildWordleEmojiGrid(guesses, answer);
  const base = `MasterVoca Wordle ${date} ${won ? guesses.length : 'X'}/${MAX_GUESSES}\n${grid}`;
  if (challengeUrl && challengeUrl.trim()) {
    return `${base}\n⚔️ Thách đấu: ${challengeUrl.trim()}`;
  }
  return base;
}
