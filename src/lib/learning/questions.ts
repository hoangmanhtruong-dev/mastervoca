import { UserStats, VocabWord } from '@/types/vocab';
import { StorageService } from '@/services/storageService';
import { Rng, shuffle } from '@/lib/core/rng';

export type QType = 'meaning' | 'word' | 'listen';

export interface Question {
  type: QType;
  word: VocabWord;
  /** Lựa chọn (gồm đáp án đúng), rỗng với 'listen' */
  options: VocabWord[];
}

/** Đáp án đúng + (count - 1) từ gây nhiễu khác từ, trộn ngẫu nhiên */
export function buildOptions(word: VocabWord, pool: readonly VocabWord[], count = 4, rng: Rng = Math.random): VocabWord[] {
  const others = shuffle(
    pool.filter((w) => w.id !== word.id && w.word !== word.word),
    rng
  );
  return shuffle([word, ...others.slice(0, Math.max(0, count - 1))], rng);
}

/** Thứ tự ưu tiên: từ đến hạn ôn / từ hay sai trước, các từ còn lại sau */
export function prioritizeWords(words: readonly VocabWord[], stats: UserStats, rng: Rng = Math.random): VocabWord[] {
  const priority = new Set([...stats.mistypedWordIds, ...StorageService.getDueWordIds(stats)]);
  return [...shuffle(words.filter((w) => priority.has(w.id)), rng), ...shuffle(words.filter((w) => !priority.has(w.id)), rng)];
}

export function buildQuizQuestions(
  words: readonly VocabWord[],
  stats: UserStats,
  opts: { max?: number; rng?: Rng } = {}
): Question[] {
  const { max = 20, rng = Math.random } = opts;
  const ordered = prioritizeWords(words, stats, rng).slice(0, max);
  const types: QType[] = ['meaning', 'word', 'listen'];
  const offset = Math.floor(rng() * 3);
  return ordered.map((word, i) => {
    const type = types[(i + offset) % 3];
    return { type, word, options: type === 'listen' ? [] : buildOptions(word, words, 4, rng) };
  });
}
