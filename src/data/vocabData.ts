import { LevelBand, Topic } from '@/types/vocab';
import { BAND_35_TOPICS } from './vocabBand35';
import { BAND_55_TOPICS } from './vocabBand55';
import { BAND_70_TOPICS } from './vocabBand70';
import { BAND_0_TOPICS } from './vocabBand0';
import { BAND_0_BASIC_TOPICS } from './vocabBand0_Basics';
import { BAND_35_VERB_TOPICS } from './vocabBand35_Verbs';
import { BAND_55_VERB_TOPICS } from './vocabBand55_Verbs';
import { BAND_70_VERB_TOPICS } from './vocabBand70_Verbs';
import { DEFINITIONS_EN } from './definitionsEn';
import { extraWordsFor } from './extraWords';

const LEVEL_BANDS_BASE: { id: LevelBand; title: string; subtitle: string; description: string; color: string; badge: string }[] = [
  {
    id: '0-3.0',
    title: 'Band 0 - 3.0',
    subtitle: 'Nền tảng khởi động (Beginner / A1-A2)',
    description: 'Từ vựng nhập môn: màu sắc, con vật, số đếm, gia đình, đồ ăn, cùng các động từ, tính từ và trạng từ dùng hằng ngày.',
    color: 'from-emerald-500 to-teal-600',
    badge: 'Khởi đầu (400 từ)',
  },
  {
    id: '3.5-5.0',
    title: 'Band 3.5 - 5.0',
    subtitle: 'Giao tiếp thực tế (Intermediate / B1)',
    description: 'Từ vựng đa dạng cho du lịch, nhà ở, kinh doanh, truyền thông, giao thông, thể thao, ẩm thực và đời sống.',
    color: 'from-blue-500 to-indigo-600',
    badge: 'Trung cấp (380 từ)',
  },
  {
    id: '5.5-6.5',
    title: 'Band 5.5 - 6.5',
    subtitle: 'Bứt phá học thuật (Upper-Inter / B2)',
    description: '50 chủ đề học thuật cho Writing & Speaking: Môi trường, AI, Kinh tế, Ngoại giao, Kiến trúc & Đạo đức AI.',
    color: 'from-purple-500 to-pink-600',
    badge: 'Học thuật (590 từ)',
  },
  {
    id: '7.0-8.0',
    title: 'Band 7.0 - 8.0+',
    subtitle: 'Cao cấp chuyên sâu (Advanced / C1-C2)',
    description: '50 chủ đề học thuật C1-C2: Phương pháp luận, Kinh tế vĩ mô, Thần kinh học, Sinh thái, Pháp quyền & Siêu trí tuệ AI.',
    color: 'from-amber-500 to-rose-600',
    badge: 'Chuyên sâu (590 từ)',
  },
];

const BASE_TOPICS: Topic[] = [
  // ========================== BAND 0 - 3.0 (A1 - A2: 10 CHỦ ĐỀ CỐT LÕI) ======================
  // Chủ đề nhập môn (màu sắc, con vật, số đếm, động từ cơ bản...) đứng trước; 3 chủ đề đầu là phần miễn phí
  ...BAND_0_BASIC_TOPICS,
  ...BAND_0_TOPICS,

  // ========================== BAND 3.5 - 5.0 (B1 INTERMEDIATE: 10 CHỦ ĐỀ CỐT LÕI) ======================
  ...BAND_35_TOPICS,
  ...BAND_35_VERB_TOPICS,

  // =========================================================================
  // ==================== BAND 5.5 - 6.5 (B2 UPPER-INTERMEDIATE: 50 CHỦ ĐỀ HỌC THUẬT) =============
  ...BAND_55_TOPICS,
  ...BAND_55_VERB_TOPICS,

  // =========================================================================
  // ================= BAND 7.0 - 8.0+ (C1 - C2 ADVANCED ACADEMIC) ===========
  // =========================================================================
  ...BAND_70_TOPICS,
  ...BAND_70_VERB_TOPICS,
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
