import type { VocabWord } from '@/types/vocab';
import type { Rng } from '@/lib/core/rng';

export interface MiniQuestion {
  word: VocabWord;
  /** 4 đáp án là từ tiếng Anh, đã trộn */
  options: string[];
  correctIndex: number;
}

const shuffle = <T,>(arr: T[], rng: Rng): T[] => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/**
 * Câu hỏi nhanh cho widget nổi: nghĩa -> chọn từ tiếng Anh. Ưu tiên từ sắp quên, rồi từ đến hạn ôn,
 * rồi từ đã học. Đáp án nhiễu cùng loại từ khi có thể. Null nếu chưa có từ nào để hỏi hoặc kho quá nhỏ.
 */
export function buildMiniQuestion(words: VocabWord[], priorityIds: string[], learnedIds: string[], rng: Rng, avoidId?: string): MiniQuestion | null {
  const byId = new Map(words.map((w) => [w.id, w]));
  const pick = (ids: string[]) => {
    const pool = ids.map((id) => byId.get(id)).filter((w): w is VocabWord => !!w && w.id !== avoidId);
    return pool.length ? pool[Math.floor(rng() * pool.length)] : null;
  };
  const word = pick(priorityIds) ?? pick(learnedIds);
  if (!word) return null;
  const others = words.filter((w) => w.id !== word.id && w.word.toLowerCase() !== word.word.toLowerCase());
  const same = shuffle(others.filter((w) => w.partOfSpeech === word.partOfSpeech), rng);
  const rest = shuffle(others.filter((w) => w.partOfSpeech !== word.partOfSpeech), rng);
  const distractors: string[] = [];
  for (const w of [...same, ...rest]) {
    if (!distractors.includes(w.word) && distractors.length < 3) distractors.push(w.word);
  }
  if (distractors.length < 3) return null;
  const options = shuffle([word.word, ...distractors], rng);
  return { word, options, correctIndex: options.indexOf(word.word) };
}

/** Lấy từ cần tra từ nội dung clipboard: bỏ khoảng trắng/dấu ở hai đầu, chỉ lấy tối đa 3 từ đầu và 40 ký tự */
export function clipboardQuery(text: string): string {
  const cleaned = text.replace(/[\r\n\t]+/g, ' ').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').trim();
  return cleaned.split(/\s+/).slice(0, 3).join(' ').slice(0, 40);
}
