import type { VocabWord } from '@/types/vocab';
import { buildOptions } from '@/lib/learning/questions';
import type { Rng } from '@/lib/core/rng';
import { shuffle } from '@/lib/core/rng';

export interface ClozeParts {
  before: string;
  /** Đoạn chữ gốc trong câu bị che (có thể là dạng biến thể như "recommended") */
  token: string;
  after: string;
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Tìm từ cần học trong câu ví dụ để che đi. Thử khớp nguyên từ trước, rồi khớp theo gốc từ
 * (bỏ tối đa 3 chữ cuối, gốc tối thiểu 4 chữ) để bắt các dạng như recommended / sustainability.
 * Trả về null nếu câu không chứa từ (loại câu đó khỏi trò chơi).
 */
export function buildCloze(word: string, sentence: string): ClozeParts | null {
  const attempts: RegExp[] = [new RegExp(`(^|[^A-Za-z])(${esc(word)})(?![A-Za-z])`, 'i')];
  for (let cut = 1; cut <= 3; cut++) {
    const stem = word.slice(0, word.length - cut);
    if (stem.length < 4) break;
    attempts.push(new RegExp(`(^|[^A-Za-z])(${esc(stem)}[A-Za-z]*)`, 'i'));
  }
  for (const re of attempts) {
    const m = re.exec(sentence);
    if (m) {
      const start = m.index + m[1].length;
      return { before: sentence.slice(0, start), token: m[2], after: sentence.slice(start + m[2].length) };
    }
  }
  return null;
}

export interface ClozeQuestion {
  word: VocabWord;
  parts: ClozeParts;
  /** Gồm đáp án đúng, cùng loại từ khi có thể để ngữ pháp không lộ đáp án */
  options: VocabWord[];
}

export function buildClozeQuestions(
  words: readonly VocabWord[],
  opts: { max?: number; rng?: Rng; ordered?: readonly VocabWord[] } = {}
): ClozeQuestion[] {
  const { max = 15, rng = Math.random } = opts;
  const candidates = opts.ordered ?? shuffle(words, rng);
  const out: ClozeQuestion[] = [];
  for (const word of candidates) {
    const parts = buildCloze(word.word, word.example);
    if (!parts) continue;
    const samePos = words.filter((w) => w.partOfSpeech === word.partOfSpeech);
    const pool = samePos.length >= 4 ? samePos : words;
    out.push({ word, parts, options: buildOptions(word, pool, 4, rng) });
    if (out.length >= max) break;
  }
  return out;
}

/**
 * Điểm thưởng tốc độ:
 * - Trả lời đúng trong <= 4 giây: +30
 * - Trả lời đúng trong <= 8 giây: +15
 * - Ngược lại: 0
 */
export function speedBonus(seconds: number): number {
  if (typeof seconds !== 'number' || Number.isNaN(seconds) || seconds < 0) return 0;
  if (seconds <= 4) return 30;
  if (seconds <= 8) return 15;
  return 0;
}

/**
 * Loại 2 bong bóng sai (luôn còn >= 2 lựa chọn gồm đáp án đúng).
 * Trả về mảng id các lựa chọn bị loại.
 */
export function pickEliminations(
  options: readonly VocabWord[],
  correctWordId: string,
  rng: Rng = Math.random
): string[] {
  const wrong = options.filter((o) => o.id !== correctWordId);
  // Luôn giữ ít nhất 1 đáp án đúng và 1 đáp án sai (tổng >= 2 lựa chọn)
  const maxEliminate = Math.max(0, options.length - 2);
  const count = Math.min(2, maxEliminate);
  if (count <= 0) return [];
  return shuffle(wrong, rng).slice(0, count).map((w) => w.id);
}

/**
 * Tính điểm cho câu điền chỗ trống:
 * Điểm cơ bản: 100 + 10 * min(combo, 10).
 * Gợi ý trừ 25 điểm mỗi lần dùng trong câu.
 * Tối thiểu 25 điểm.
 */
export function clozeScore(combo: number, bonus = 0, hintsUsed = 0): number {
  const safeCombo = typeof combo === 'number' && !Number.isNaN(combo) ? Math.max(0, Math.floor(combo)) : 0;
  const safeBonus = typeof bonus === 'number' && !Number.isNaN(bonus) ? Math.max(0, bonus) : 0;
  const safeHints = typeof hintsUsed === 'number' && !Number.isNaN(hintsUsed) ? Math.max(0, Math.floor(hintsUsed)) : 0;
  const base = 100 + 10 * Math.min(safeCombo, 10);
  const penalty = safeHints * 25;
  const total = base + safeBonus - penalty;
  return Math.max(25, total);
}

export interface ClozeAnswerRecord {
  ok: boolean;
  seconds: number;
  points: number;
  wordId: string;
}

export interface ClozeSummary {
  answered: number;
  correct: number;
  wrong: number;
  accuracy: number;
  currentStreak: number;
  bestStreak: number;
  avgSeconds: number;
  fastest: number | null;
}

export function summarizeCloze(records: readonly ClozeAnswerRecord[]): ClozeSummary {
  const answered = records.length;
  const correct = records.filter((r) => r.ok).length;
  const wrong = answered - correct;
  const accuracy = answered > 0 ? Math.round((correct / answered) * 100) : 100;

  let bestStreak = 0;
  let tempStreak = 0;
  for (const r of records) {
    if (r.ok) {
      tempStreak += 1;
      if (tempStreak > bestStreak) bestStreak = tempStreak;
    } else {
      tempStreak = 0;
    }
  }
  const currentStreak = tempStreak;

  let avgSeconds = 0;
  let fastest: number | null = null;
  if (answered > 0) {
    const totalSec = records.reduce((sum, r) => sum + r.seconds, 0);
    avgSeconds = Math.round((totalSec / answered) * 10) / 10;
    const correctRecords = records.filter((r) => r.ok);
    if (correctRecords.length > 0) {
      fastest = Math.round(Math.min(...correctRecords.map((r) => r.seconds)) * 10) / 10;
    }
  }

  return {
    answered,
    correct,
    wrong,
    accuracy,
    currentStreak,
    bestStreak,
    avgSeconds,
    fastest,
  };
}
