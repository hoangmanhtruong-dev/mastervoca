import type { LevelBand } from '@/types/vocab';
import { seededRng, shuffle } from '@/lib/core/rng';

export type BossReadingSkill = 'main-idea' | 'detail' | 'inference';

export interface BossReadingItem {
  id: string;
  band: Exclude<LevelBand, '0-3.0'>;
  category: string;
  title: string;
  passage: string;
  skill: BossReadingSkill;
  question: string;
  options: readonly [string, string, string, string];
  answer: 0 | 1 | 2 | 3;
  explanationVi: string;
}

/**
 * Ngân hàng truyện ngắn Đọc hiểu (Mini-Reading Phá ấn) dành cho Trùm cuối tuần của bé 6–10 tuổi.
 * 100% offline, mỗi truyện 3–5 câu vui nhộn, tập trung vào Ý chính / Chi tiết / Suy luận.
 */
export const BOSS_READINGS: readonly BossReadingItem[] = [
  // ===================== BAND 3.5 – 5.0 (Truyện ngắn cho bé 6–10 tuổi) =====================
  {
    id: 'br-35-1',
    band: '3.5-5.0',
    category: 'Truyện vườn thú',
    title: 'Zoo Adventure',
    passage:
      'On Saturday, Mia and her class went to the zoo. First, they saw a tall giraffe eating leaves from a tree. Then they watched the monkeys jump and play. At lunch, Mia shared her apple with her best friend Tom, and they both smiled.',
    skill: 'detail',
    question: 'What was the giraffe doing when the children saw it?',
    options: [
      'Eating leaves from a tree',
      'Jumping and playing',
      'Sleeping under a bush',
      'Drinking water from a lake',
    ],
    answer: 0,
    explanationVi: 'Bài đọc nói các bạn nhỏ thấy một chú hươu cao cổ đang ăn lá cây (eating leaves from a tree).',
  },
  {
    id: 'br-35-2',
    band: '3.5-5.0',
    category: 'Truyện thể thao',
    title: 'School Sports Day',
    passage:
      'Today is Sports Day at Lily\'s school. The children run, jump and kick balls on the big green field. Lily comes second in the running race, but she is not sad. She claps for her friend who comes first and says, "Great job! Let\'s try again next year!"',
    skill: 'main-idea',
    question: 'What is the story mainly about?',
    options: [
      'A fun sports day where Lily is kind and cheerful',
      'A girl who is angry because she lost',
      'A teacher who forgets the school bell',
      'A rainy day when all games are cancelled',
    ],
    answer: 0,
    explanationVi: 'Truyện kể về ngày hội thể thao vui vẻ, Lily về nhì nhưng vẫn vỗ tay chúc mừng bạn, thể hiện tinh thần tốt.',
  },
  {
    id: 'br-35-3',
    band: '3.5-5.0',
    category: 'Truyện vũ trụ',
    title: 'Space Explorer',
    passage:
      'Ben dreams of being an astronaut. Every night, he looks at the bright stars through his small telescope. Tonight, he draws a rocket, a red planet and a smiling moon. He puts the picture next to his bed and falls asleep with a big smile.',
    skill: 'inference',
    question: 'What can we guess about Ben?',
    options: [
      'He loves space and wants to travel there one day',
      'He is afraid of the dark and the stars',
      'He wants to become a farmer',
      'He has never seen the night sky',
    ],
    answer: 0,
    explanationVi: 'Ben ngắm sao mỗi tối, vẽ tên lửa và hành tinh, nên ta suy ra bạn ấy yêu vũ trụ và mơ làm phi hành gia.',
  },
  {
    id: 'br-35-4',
    band: '3.5-5.0',
    category: 'Truyện robot',
    title: 'Little Robot Helper',
    passage:
      'Robo is a little robot who lives with Nam\'s family. In the morning, Robo waters the flowers in the garden. After school, it helps Nam carry his heavy bag. Robo cannot eat cake, but it loves to watch Nam blow out the candles on his birthday.',
    skill: 'detail',
    question: 'What does Robo do in the morning?',
    options: ['It waters the flowers', 'It bakes a cake', 'It goes to school', 'It sings in the bath'],
    answer: 0,
    explanationVi: 'Đoạn văn viết rõ buổi sáng Robo tưới hoa trong vườn (waters the flowers in the garden).',
  },
];

/** Chọn danh sách bài Đọc hiểu phù hợp với cấp độ hiện tại (ổn định theo tuần) */
export function pickBossReadings(band: LevelBand, weekKey: string, count = 2): BossReadingItem[] {
  const targetBand: Exclude<LevelBand, '0-3.0'> = band === '0-3.0' ? '3.5-5.0' : band;
  const rng = seededRng(`boss-reading:${weekKey}:${targetBand}`);
  const primary = shuffle(
    BOSS_READINGS.filter((r) => r.band === targetBand),
    rng
  );
  const rest = shuffle(
    BOSS_READINGS.filter((r) => r.band !== targetBand),
    rng
  );
  return [...primary, ...rest].slice(0, count);
}
