import type { LevelBand } from '@/types/vocab';

export type ChapterTheme =
  | 'greetings'
  | 'family'
  | 'food'
  | 'home'
  | 'travel'
  | 'nature'
  | 'verbs'
  | 'work'
  | 'society'
  | 'tech'
  | 'academic'
  | 'science'
  | 'policy'
  | 'custom';

export interface ChapterDef {
  id: string;
  band: LevelBand;
  title: string;
  icon: string;
  theme: ChapterTheme;
  topicIds: readonly string[];
}

/**
 * Ánh xạ ổn định toàn bộ 102 chủ đề hệ thống theo ID sang các Chương (Chapters)
 * có ngữ cảnh học tập rõ ràng. Mỗi chủ đề hệ thống chỉ xuất hiện đúng 1 lần.
 */
export const CHAPTERS: readonly ChapterDef[] = [
  // ===================== BAND 0 - 3.0 (49 chủ đề -> 9 chương) =====================
  {
    id: 'b0-ch1-greetings',
    band: '0-3.0',
    title: 'Chào hỏi & Giao tiếp cơ bản',
    icon: 'MessageCircle',
    theme: 'greetings',
    topicIds: [
      'band-0-greetings',
      'band-0-numbers',
      'band-0-quantity',
      'band-0-feelings',
      'band-0-actions',
    ],
  },
  {
    id: 'b0-ch2-family',
    band: '0-3.0',
    title: 'Gia đình & Con người',
    icon: 'Users',
    theme: 'family',
    topicIds: [
      'band-0-family-basic',
      'band-0-family',
      'band-0-body',
      'band-0-health',
      'band-0-basic-clothes',
      'band-0-clothes',
      'band-0-jobs',
    ],
  },
  {
    id: 'b0-ch3-food',
    band: '0-3.0',
    title: 'Ăn uống & Nhà bếp',
    icon: 'Utensils',
    theme: 'food',
    topicIds: ['band-0-fruits', 'band-0-basic-food', 'band-0-food'],
  },
  {
    id: 'b0-ch4-home',
    band: '0-3.0',
    title: 'Nhà cửa & Đời sống hằng ngày',
    icon: 'Home',
    theme: 'home',
    topicIds: ['band-0-home', 'band-0-daily', 'band-0-school-things', 'band-0-school'],
  },
  {
    id: 'b0-ch5-travel',
    band: '0-3.0',
    title: 'Đi lại & Địa điểm trong thành phố',
    icon: 'MapPin',
    theme: 'travel',
    topicIds: ['band-0-transport', 'band-0-basic-places', 'band-0-places'],
  },
  {
    id: 'b0-ch6-nature',
    band: '0-3.0',
    title: 'Thiên nhiên, Màu sắc & Thời gian',
    icon: 'Sun',
    theme: 'nature',
    topicIds: [
      'band-0-colors',
      'band-0-pets',
      'band-0-wild',
      'band-0-weather',
      'band-0-time',
      'band-0-shapes',
    ],
  },
  {
    id: 'b0-ch7-verbs',
    band: '0-3.0',
    title: 'Động từ, Tính từ & Trạng từ nền tảng',
    icon: 'Zap',
    theme: 'verbs',
    topicIds: [
      'band-0-verbs-daily',
      'band-0-verbs-move',
      'band-0-verbs-school',
      'band-0-verbs-social',
      'band-0-verbs-hands',
      'band-0-verbs-state',
      'band-0-adj-opposites',
      'band-0-adj-describe',
      'band-0-adverbs-frequency',
      'band-0-adverbs-place',
      'band-0-prepositions',
    ],
  },
  {
    id: 'b0-ch8-sgk12',
    band: '0-3.0',
    title: 'SGK Tiếng Anh Lớp 1–2',
    icon: 'BookOpen',
    theme: 'academic',
    topicIds: [
      'sgk1-classroom-commands',
      'sgk1-toys-games',
      'sgk1-zoo-farm',
      'sgk2-playground-park',
      'sgk2-birthday-party',
      'sgk2-days-calendar',
    ],
  },
  {
    id: 'b0-ch9-starters',
    band: '0-3.0',
    title: 'Cambridge Pre-A1 Starters',
    icon: 'Star',
    theme: 'greetings',
    topicIds: [
      'starters-body-actions',
      'starters-home-furniture',
      'starters-food-snacks',
      'starters-phonics-cvc',
    ],
  },

  // ===================== BAND 3.5 - 5.0 (53 chủ đề -> 8 chương) =====================
  {
    id: 'b35-ch1-life',
    band: '3.5-5.0',
    title: 'Đời sống, Du lịch & Ẩm thực',
    icon: 'Compass',
    theme: 'travel',
    topicIds: [
      'band-35-travel',
      'band-35-transport-adv',
      'band-35-housing',
      'band-35-culinary',
      'band-35-fashion',
      'band-35-hobbies',
      'band-35-sports',
    ],
  },
  {
    id: 'b35-ch2-health-nature',
    band: '3.5-5.0',
    title: 'Sức khỏe, Tâm lý & Thiên nhiên',
    icon: 'HeartPulse',
    theme: 'nature',
    topicIds: [
      'band-35-health',
      'band-35-health-lifestyle',
      'band-35-emergency',
      'band-35-psychology',
      'band-35-nature',
      'band-35-geography',
      'band-35-weather-climate',
    ],
  },
  {
    id: 'b35-ch3-work',
    band: '3.5-5.0',
    title: 'Học tập, Công việc & Tài chính',
    icon: 'Briefcase',
    theme: 'work',
    topicIds: [
      'band-35-education',
      'band-35-work',
      'band-35-workplace',
      'band-35-business',
      'band-35-shopping',
      'band-35-banking',
    ],
  },
  {
    id: 'b35-ch4-society',
    band: '3.5-5.0',
    title: 'Xã hội, Văn hóa & Công nghệ',
    icon: 'Globe',
    theme: 'society',
    topicIds: [
      'band-35-society',
      'band-35-relationships',
      'band-35-cultures',
      'band-35-arts',
      'band-35-entertainment',
      'band-35-opinion',
      'band-35-law-basic',
      'band-35-tech',
      'band-35-media',
      'band-35-inventions',
    ],
  },
  {
    id: 'b35-ch5-verbs',
    band: '3.5-5.0',
    title: 'Động từ & Trạng từ Tiểu học',
    icon: 'Zap',
    theme: 'verbs',
    topicIds: [
      'band-35-verbs-communication',
      'band-35-verbs-change',
      'band-35-verbs-mind',
      'band-35-verbs-practical',
      'band-35-adverbs',
    ],
  },
  {
    id: 'b35-ch6-sgk34',
    band: '3.5-5.0',
    title: 'SGK Tiếng Anh Lớp 3–4',
    icon: 'BookOpen',
    theme: 'academic',
    topicIds: [
      'sgk3-school-subjects',
      'sgk3-daily-routines',
      'sgk4-seasons-festivals',
      'sgk4-hobbies-outdoor',
      'sgk4-hometown-countryside',
    ],
  },
  {
    id: 'b35-ch7-sgk5',
    band: '3.5-5.0',
    title: 'SGK Tiếng Anh Lớp 5',
    icon: 'GraduationCap',
    theme: 'academic',
    topicIds: [
      'sgk5-health-safety',
      'sgk5-future-jobs',
      'sgk5-folktales-stories',
      'sgk5-travel-directions',
      'sgk5-environment-earth',
    ],
  },
  {
    id: 'b35-ch8-yle',
    band: '3.5-5.0',
    title: 'Cambridge Movers & Flyers',
    icon: 'Award',
    theme: 'science',
    topicIds: [
      'movers-weather-nature',
      'movers-sports-equipment',
      'movers-town-places',
      'flyers-space-planets',
      'flyers-materials-shapes',
      'flyers-camping-adventure',
      'flyers-cooking-kitchen',
      'flyers-art-music-stage',
    ],
  },
];

export const CHAPTER_BY_TOPIC_ID: ReadonlyMap<string, ChapterDef> = new Map(
  CHAPTERS.flatMap((ch) => ch.topicIds.map((id) => [id, ch] as const))
);

export function chaptersForBand(band: LevelBand): ChapterDef[] {
  return CHAPTERS.filter((ch) => ch.band === band);
}

export function fallbackChapter(band: LevelBand, isCustom: boolean): Omit<ChapterDef, 'topicIds'> {
  return isCustom
    ? {
        id: `${band}-ch-custom`,
        band,
        title: 'Bộ từ của bạn',
        icon: 'FolderHeart',
        theme: 'custom',
      }
    : {
        id: `${band}-ch-extra`,
        band,
        title: 'Chủ đề mở rộng',
        icon: 'Layers',
        theme: 'academic',
      };
}

export function chapterMetaForTopic(topicId: string, band: LevelBand): Omit<ChapterDef, 'topicIds'> {
  const found = CHAPTER_BY_TOPIC_ID.get(topicId);
  if (found) return found;
  return fallbackChapter(band, topicId.startsWith('custom-'));
}
