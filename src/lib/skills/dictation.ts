/** Chấm nghe chép (hàm thuần): so từng từ, bỏ qua hoa thường và dấu câu */
import type { VocabWord } from '@/types/vocab';
import { seededRng, shuffle } from '@/lib/rng';

export const tokens = (s: string): string[] =>
  s
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[^a-z0-9' ]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

export interface DiffToken {
  word: string;
  /** ok: đúng; missing: thiếu hoặc sai; extra: gõ thừa */
  state: 'ok' | 'missing' | 'extra';
}

/** So hai câu theo dãy con chung dài nhất trên từng từ */
export function diffWords(target: string, typed: string): { tokens: DiffToken[]; correct: number; total: number } {
  const a = tokens(target);
  const b = tokens(typed);
  const dp = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const out: DiffToken[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      out.push({ word: a[i], state: 'ok' });
      i++;
      j++;
    } else if (j < b.length && (i >= a.length || dp[i][j + 1] >= dp[i + 1][j])) {
      out.push({ word: b[j], state: 'extra' });
      j++;
    } else {
      out.push({ word: a[i], state: 'missing' });
      i++;
    }
  }
  return { tokens: out, correct: dp[0][0], total: a.length };
}

export interface DictationItem {
  word: VocabWord;
  sentence: string;
}

/** Chọn câu ví dụ vừa độ dài để nghe chép; cố định theo `seed` */
export function pickSentences(words: readonly VocabWord[], n: number, seed: string, band?: VocabWord['band']): DictationItem[] {
  const pool = words.filter((w) => (!band || w.band === band) && w.example && tokens(w.example).length >= 5 && tokens(w.example).length <= 14);
  const seen = new Set<string>();
  const out: DictationItem[] = [];
  for (const w of shuffle(pool, seededRng(seed))) {
    if (seen.has(w.example)) continue;
    seen.add(w.example);
    out.push({ word: w, sentence: w.example });
    if (out.length >= n) break;
  }
  return out;
}

/** Câu có chỗ trống ở từ mục tiêu; null nếu từ không xuất hiện nguyên dạng */
export function gapOf(item: DictationItem): { before: string; answer: string; after: string } | null {
  const re = new RegExp(`\\b(${item.word.word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})\\b`, 'i');
  const m = re.exec(item.sentence);
  if (!m) return null;
  return { before: item.sentence.slice(0, m.index), answer: m[1], after: item.sentence.slice(m.index + m[1].length) };
}
