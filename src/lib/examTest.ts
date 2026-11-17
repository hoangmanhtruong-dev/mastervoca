import type { Topic, VocabWord } from '@/types/vocab';
import { buildCloze } from '@/lib/cloze';
import { seededRng, shuffle, type Rng } from '@/lib/rng';

/** Luyện đề từ vựng theo kỳ thi: đề trắc nghiệm có giờ, tự sinh từ dữ liệu từ vựng của chính app (không dùng đề thật) */

export type ExamQuestionType = 'cloze' | 'definition' | 'meaning';

export interface ExamQuestion {
  id: string;
  type: ExamQuestionType;
  word: VocabWord;
  /** Phần đề: câu có chỗ trống (cloze), định nghĩa tiếng Anh, hoặc nghĩa tiếng Việt */
  prompt: string;
  /** Các từ lựa chọn (đã xáo), gồm đáp án đúng */
  options: string[];
  answer: number;
}

export const DEFAULT_TEST_SIZE = 20;
/** Số giây cho mỗi câu (đề 20 câu = 12 phút) */
export const SECONDS_PER_QUESTION = 36;

const BLANK = '_____';

/** Câu cloze chỉ dùng khi từ xuất hiện đúng nguyên dạng trong câu (tránh lộ đáp án qua biến tố) */
function clozePrompt(w: VocabWord): string | null {
  const c = buildCloze(w.word, w.example);
  if (!c || c.token.toLowerCase() !== w.word.toLowerCase()) return null;
  return `${c.before}${BLANK}${c.after}`;
}

/**
 * Từ gây nhiễu: cùng loại từ nếu được, ưu tiên KHÁC chủ đề (từ cùng chủ đề dễ cùng hợp nghĩa với chỗ trống,
 * làm câu có nhiều đáp án hợp lý); không trùng đáp án.
 */
function distractors(correct: VocabWord, pool: readonly VocabWord[], rng: Rng): VocabWord[] {
  const others = pool.filter((w) => w.id !== correct.id && w.word.toLowerCase() !== correct.word.toLowerCase());
  const samePos = others.filter((w) => w.partOfSpeech === correct.partOfSpeech);
  const otherPos = others.filter((w) => w.partOfSpeech !== correct.partOfSpeech);
  const away = (list: VocabWord[]) => [...shuffle(list.filter((w) => w.topicId !== correct.topicId), rng), ...shuffle(list.filter((w) => w.topicId === correct.topicId), rng)];
  return [...away(samePos), ...away(otherPos)].slice(0, 3);
}

/**
 * Tạo đề từ các chủ đề của một kỳ thi. Loại câu xoay vòng: cloze → định nghĩa → nghĩa tiếng Việt;
 * từ không có câu cloze phù hợp thì chuyển sang định nghĩa. Cố định theo `seed` để dễ kiểm thử.
 * Trả về ít hơn `size` câu nếu bộ từ quá nhỏ (cần tối thiểu 4 từ để có đủ đáp án).
 */
export function buildExamTest(topics: readonly Topic[], seed: string, size = DEFAULT_TEST_SIZE): ExamQuestion[] {
  const rng = seededRng(seed);
  const pool = topics.flatMap((t) => t.words);
  if (pool.length < 4) return [];
  // Rải đều các chủ đề: xáo chủ đề, mỗi vòng lấy một từ ngẫu nhiên của từng chủ đề
  const queues = shuffle(topics.filter((t) => t.words.length > 0), rng).map((t) => shuffle(t.words, rng));
  const picked: VocabWord[] = [];
  while (picked.length < Math.min(size, pool.length) && queues.some((q) => q.length)) {
    for (const q of queues) {
      const w = q.pop();
      if (w) picked.push(w);
      if (picked.length >= size) break;
    }
  }
  const order: ExamQuestionType[] = ['cloze', 'definition', 'meaning'];
  return picked.map((w, i) => {
    let type = order[i % order.length];
    let prompt = '';
    if (type === 'cloze') {
      const c = clozePrompt(w);
      if (c) prompt = c;
      else type = 'definition';
    }
    if (type === 'definition') {
      const d = w.meanings?.en;
      if (d && !d.toLowerCase().includes(w.word.toLowerCase())) prompt = d;
      else type = 'meaning';
    }
    if (type === 'meaning') prompt = w.vietnamese;
    const options = shuffle([w, ...distractors(w, pool, rng)], rng);
    return { id: w.id, type, word: w, prompt, options: options.map((o) => o.word), answer: options.findIndex((o) => o.id === w.id) };
  });
}

export interface TopicScore {
  topicId: string;
  topicName: string;
  correct: number;
  total: number;
  pct: number;
}

export interface ExamResult {
  correct: number;
  total: number;
  pct: number;
  answered: number;
  /** Điểm theo chủ đề, yếu nhất trước */
  byTopic: TopicScore[];
  /** Chủ đề dưới 60% (cần ôn) */
  weak: TopicScore[];
  wrongIds: string[];
  rightIds: string[];
}

/** Chấm đề: `answers[i]` là lựa chọn của câu i (undefined hoặc -1 = bỏ trống, tính là sai) */
export function scoreExamTest(questions: readonly ExamQuestion[], answers: readonly (number | undefined)[]): ExamResult {
  const rightIds: string[] = [];
  const wrongIds: string[] = [];
  const topics = new Map<string, TopicScore>();
  let answered = 0;
  questions.forEach((q, i) => {
    const a = answers[i];
    if (a !== undefined && a >= 0) answered++;
    const ok = a === q.answer;
    (ok ? rightIds : wrongIds).push(q.id);
    const t = topics.get(q.word.topicId) ?? { topicId: q.word.topicId, topicName: q.word.topicName, correct: 0, total: 0, pct: 0 };
    t.total++;
    if (ok) t.correct++;
    topics.set(q.word.topicId, t);
  });
  const byTopic = [...topics.values()].map((t) => ({ ...t, pct: Math.round((t.correct / t.total) * 100) })).sort((a, b) => a.pct - b.pct || b.total - a.total);
  return {
    correct: rightIds.length,
    total: questions.length,
    pct: questions.length ? Math.round((rightIds.length / questions.length) * 100) : 0,
    answered,
    byTopic,
    weak: byTopic.filter((t) => t.pct < 60),
    wrongIds,
    rightIds,
  };
}
