import { LevelBand, Topic } from '@/types/vocab';
import { BAND_35_TOPICS } from './vocabBand35';
import { BAND_0_TOPICS } from './vocabBand0';
import { BAND_0_BASIC_TOPICS } from './vocabBand0_Basics';
import { BAND_35_VERB_TOPICS } from './vocabBand35_Verbs';
import { VOCAB_BAND0_SGK12 } from './vocabBand0_SGK12';
import { VOCAB_BAND35_SGK35 } from './vocabBand35_SGK35';
import { VOCAB_BAND35_YLE } from './vocabBand35_YLE';
import { DEFINITIONS_EN } from './definitionsEn';
import { extraWordsFor } from './extraWords';

const LEVEL_BANDS_BASE: { id: LevelBand; title: string; subtitle: string; description: string; color: string; badge: string }[] = [
  {
    id: '0-3.0',
    title: 'Band 0 – 3.0',
    subtitle: 'Mẫu giáo & Lớp 1–2 (Pre-A1 / A1)',
    description: 'Từ vựng gần gũi cho bé 0–7 tuổi: màu sắc, con vật, số đếm, gia đình, đồ ăn, trường học và động từ hằng ngày.',
    color: 'from-emerald-500 to-teal-600',
    badge: 'Mẫu giáo & Lớp 1–2',
  },
  {
    id: '3.5-5.0',
    title: 'Band 3.5 – 4.5',
    subtitle: 'Tiểu học Lớp 3–5 (A1 – A2)',
    description: 'Từ vựng tiểu học mở rộng cho bé 8–10 tuổi: thiên nhiên, thể thao, du lịch, sở thích, sức khỏe và giao tiếp hằng ngày.',
    color: 'from-blue-500 to-indigo-600',
    badge: 'Tiểu học Lớp 3–5',
  },
];

const BASE_TOPICS: Topic[] = [
  // ========================== BAND 0 - 3.0 (MẪU GIÁO & LỚP 1–2) ======================
  ...BAND_0_BASIC_TOPICS,
  ...BAND_0_TOPICS,
  ...VOCAB_BAND0_SGK12,

  // ========================== BAND 3.5 - 4.5 (TIỂU HỌC LỚP 3–5) ======================
  ...BAND_35_TOPICS,
  ...BAND_35_VERB_TOPICS,
  ...VOCAB_BAND35_SGK35,
  ...VOCAB_BAND35_YLE,
];

/** Toàn bộ chủ đề hệ thống (kèm từ bổ sung theo band), mỗi từ đã gắn định nghĩa tiếng Anh (`meanings.en`) */
export const VOCABULARY_TOPICS: Topic[] = BASE_TOPICS.map((topic) => {
  const extras = extraWordsFor(topic);
  return {
    ...topic,
    words: [
      ...topic.words.map((w) => ({
        ...w,
        meanings: { vi: w.vietnamese, ...(DEFINITIONS_EN[w.id] ? { en: DEFINITIONS_EN[w.id] } : {}) },
      })),
      ...extras.map(({ word, definitionEn }) => ({
        ...word,
        meanings: { vi: word.vietnamese, ...(definitionEn ? { en: definitionEn } : {}) },
      })),
    ],
  };
});

/** Các cấp độ; số từ trong nhãn được đếm từ dữ liệu thật */
export const LEVEL_BANDS = LEVEL_BANDS_BASE.map((b) => ({
  ...b,
  badge: `${b.badge.replace(/\s*\(.*\)/, '')} (${VOCABULARY_TOPICS.filter((t) => t.band === b.id).reduce((n, t) => n + t.words.length, 0)} từ)`,
}));
