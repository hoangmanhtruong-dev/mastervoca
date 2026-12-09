import type { VocabWord } from '@/types/vocab';
import { buildCloze, type ClozeParts } from '@/lib/games/cloze';
import { buildOptions } from '@/lib/learning/questions';
import type { Rng } from '@/lib/core/rng';
import { shuffle } from '@/lib/core/rng';

/** Xây cầu: mỗi tấm ván là một cụm từ hay đi cùng (collocation) bị che mất một từ. Chọn đúng thì ván chắc, sai thì ván gãy. */

export const PLANKS = 8; // số ván cần đặt để sang bờ
export const LIVES = 3; // số ván gãy tối đa
export const FIFTY_HINTS_MAX = 2; // tối đa 2 lần trợ giúp 50:50 mỗi ván

export type IslandLevel = 'ok' | 'warn' | 'critical';

export interface BridgeQuestion {
  word: VocabWord;
  /** Cụm từ đã che từ cần học, ví dụ "close ＿＿" */
  parts: ClozeParts;
  options: VocabWord[];
}

export function buildBridgeQuestions(
  words: readonly VocabWord[],
  opts: { max?: number; rng?: Rng; ordered?: readonly VocabWord[] } = {}
): BridgeQuestion[] {
  const { max = PLANKS + LIVES, rng = Math.random } = opts;
  const candidates = opts.ordered ?? shuffle(words, rng);
  const out: BridgeQuestion[] = [];
  for (const word of candidates) {
    if (!word.collocation) continue;
    const parts = buildCloze(word.word, word.collocation);
    // Phải còn lại ít nhất một chữ để người chơi suy ra cụm
    if (!parts || !(parts.before + parts.after).trim()) continue;
    const samePos = words.filter((w) => w.partOfSpeech === word.partOfSpeech);
    const pool = samePos.length >= 4 ? samePos : words;
    out.push({ word, parts, options: buildOptions(word, pool, 4, rng) });
    if (out.length >= max) break;
  }
  return out;
}

/** Có đủ cụm từ để chơi không (dùng cho bản đồ chọn game) */
export const canPlayBridge = (words: readonly VocabWord[]): boolean =>
  buildBridgeQuestions(words, { max: 4 }).length >= 4 && words.length >= 4;

/**
 * 50:50: loại 2 lựa chọn sai; luôn còn ít nhất 2 lựa chọn gồm đáp án đúng.
 * Trả về mảng id các lựa chọn bị loại.
 */
export function pickEliminations(
  options: readonly ({ id: string } | string)[],
  answerId: string,
  rng: Rng = Math.random
): string[] {
  const ids = options.map((o) => (typeof o === 'string' ? o : o.id));
  const wrong = ids.filter((id) => id !== answerId);
  const maxToEliminate = Math.min(2, Math.max(0, ids.length - 2));
  if (maxToEliminate <= 0 || wrong.length === 0) return [];
  const count = Math.min(maxToEliminate, wrong.length);
  return shuffle(wrong, rng).slice(0, count);
}

/**
 * Điểm khi trả lời đúng một ván:
 * - Bình thường: 100 + 10 * min(combo, 10)
 * - Nếu dùng 50:50 ở ván này: chỉ 100 điểm cơ bản (không cộng thưởng chuỗi)
 */
export function planScore(combo: number, usedFifty = false): number {
  if (usedFifty) return 100;
  return 100 + 10 * Math.min(Math.max(0, combo), 10);
}

/**
 * Mức khẩn cấp đảo: 'warn' khi chỉ còn 1 mạng hoặc hết mạng; ngược lại 'ok'.
 */
export function levelForLives(livesRemaining: number): IslandLevel {
  return livesRemaining <= 1 ? 'warn' : 'ok';
}

/**
 * Độ chính xác tính bằng % (0..100).
 */
export function calcAccuracy(correct: number, total: number): number {
  if (total <= 0) return 100;
  return Math.round((Math.max(0, correct) / total) * 100);
}

export interface BridgeSummary {
  placed: number;
  broken: number;
  total: number;
  accuracy: number;
}

/**
 * Tính các chỉ số tổng hợp của ván chơi.
 */
export function summarizeBridge(answers: readonly { correct: boolean }[]): BridgeSummary {
  const placed = answers.filter((a) => a.correct).length;
  const broken = answers.filter((a) => !a.correct).length;
  const total = answers.length;
  const accuracy = calcAccuracy(placed, total);
  return { placed, broken, total, accuracy };
}
