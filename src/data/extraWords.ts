import type { Topic, VocabWord } from '@/types/vocab';
import { EXTRA_35 } from './extra/band35';
import { EXTRA_55A } from './extra/band55a';
import { EXTRA_55B } from './extra/band55b';
import { EXTRA_55C } from './extra/band55c';
import { EXTRA_70A } from './extra/band70a';
import { EXTRA_70B } from './extra/band70b';
import { EXTRA_70C } from './extra/band70c';
import { EXTRA_70D } from './extra/band70d';

type PartOfSpeech = VocabWord['partOfSpeech'];

/**
 * Từ bổ sung cho các chủ đề có sẵn (band càng cao, mỗi chủ đề càng nhiều từ).
 * Mỗi dòng: `word|ipa|loại từ|nghĩa tiếng Việt|cụm từ|câu ví dụ|dịch câu ví dụ|định nghĩa tiếng Anh`.
 * Chỉ được THÊM vào cuối danh sách của một chủ đề: id sinh theo thứ tự (`<topicId>-x01`...) và đã lưu trong tiến độ người học.
 */
export const EXTRA_WORDS: Record<string, string[]> = {
  ...EXTRA_35,
  ...EXTRA_55A,
  ...EXTRA_55B,
  ...EXTRA_55C,
  ...EXTRA_70A,
  ...EXTRA_70B,
  ...EXTRA_70C,
  ...EXTRA_70D,
};

const POS: readonly PartOfSpeech[] = ['noun', 'verb', 'adjective', 'adverb', 'phrase'];

export interface ExtraWord {
  word: VocabWord;
  definitionEn?: string;
}

/** Đổi một dòng dữ liệu gọn thành từ vựng đầy đủ (ném lỗi nếu dòng sai định dạng để test bắt được) */
export function parseExtraLine(topic: Pick<Topic, 'id' | 'title' | 'band'>, line: string, index: number): ExtraWord {
  const parts = line.split('|').map((p) => p.trim());
  if (parts.length !== 8) throw new Error(`[${topic.id}] dòng ${index + 1} cần 8 phần, có ${parts.length}: ${line.slice(0, 60)}`);
  const [word, ipa, pos, vietnamese, collocation, example, exampleVi, definitionEn] = parts;
  if (!POS.includes(pos as PartOfSpeech)) throw new Error(`[${topic.id}] loại từ lạ "${pos}" ở từ ${word}`);
  return {
    word: {
      id: `${topic.id}-x${String(index + 1).padStart(2, '0')}`,
      word,
      ipa,
      vietnamese,
      partOfSpeech: pos as PartOfSpeech,
      example,
      exampleVi,
      collocation: collocation || undefined,
      band: topic.band,
      topicId: topic.id,
      topicName: topic.title,
      hint: vietnamese,
    },
    definitionEn: definitionEn || undefined,
  };
}

/** Các từ bổ sung của một chủ đề */
export function extraWordsFor(topic: Pick<Topic, 'id' | 'title' | 'band'>): ExtraWord[] {
  return (EXTRA_WORDS[topic.id] ?? []).map((line, i) => parseExtraLine(topic, line, i));
}
