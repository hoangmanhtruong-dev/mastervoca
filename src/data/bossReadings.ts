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
 * Ngân hàng bài Đọc hiểu ngắn (Mini-Reading Phá ấn) dành cho Trùm cuối tuần Pro (Band ≥ 3.5).
 * 100% offline, mỗi bài 3–5 câu ngắn gọn, tập trung vào Ý chính / Chi tiết / Suy luận.
 */
export const BOSS_READINGS: readonly BossReadingItem[] = [
  // ===================== BAND 3.5 – 5.0 (B1: Giao tiếp & Công sở) =====================
  {
    id: 'br-35-1',
    band: '3.5-5.0',
    category: 'Email nội bộ',
    title: 'Office Maintenance Notice',
    passage:
      'Please note that the elevators in Building B will undergo routine inspection this Friday from 9:00 AM to 11:30 AM. During this period, all staff on floors 2 to 5 are asked to use the east staircase. Employees who require accessibility support may work from the ground-floor lounge or remotely for the morning.',
    skill: 'detail',
    question: 'What should staff on the fourth floor do on Friday morning?',
    options: [
      'Take the east staircase to reach their desks',
      'Move their office permanently to Building A',
      'Arrive at the office after 11:30 AM',
      'Wait in the main lobby until the inspection ends',
    ],
    answer: 0,
    explanationVi: 'Thông báo ghi rõ nhân viên tầng 2–5 sử dụng cầu thang bộ phía đông (east staircase) trong thời gian bảo trì.',
  },
  {
    id: 'br-35-2',
    band: '3.5-5.0',
    category: 'Thông báo du lịch',
    title: 'Express Train Schedule Update',
    passage:
      'Starting next Monday, the 7:15 AM express train from Central Station to Harbor Airport will depart ten minutes earlier at 7:05 AM. Passengers holding pre-booked tickets for the original time do not need to exchange them. Simply board the 7:05 AM service with your existing digital pass.',
    skill: 'main-idea',
    question: 'What is the main purpose of this announcement?',
    options: [
      'To inform travelers of an earlier departure time',
      'To cancel all morning trains to Harbor Airport',
      'To announce a price increase for digital passes',
      'To ask passengers to refund their pre-booked tickets',
    ],
    answer: 0,
    explanationVi: 'Mục đích chính là báo tàu tốc hành khởi hành sớm hơn 10 phút (7:05 thay vì 7:15) và không cần đổi vé.',
  },
  {
    id: 'br-35-3',
    band: '3.5-5.0',
    category: 'Thư khách hàng',
    title: 'Order Replacement Confirmation',
    passage:
      'Thank you for sending photos of the damaged ceramic mug from your recent order. We have already packed a free replacement and handed it to our courier. You do not need to return the broken item, and your new package should arrive within two business days.',
    skill: 'inference',
    question: 'What can be inferred about the customer?',
    options: [
      'They received a broken product and reported it',
      'They requested a full cash refund instead of a new mug',
      'They must pay extra shipping for the replacement',
      'They ordered the wrong color by mistake',
    ],
    answer: 0,
    explanationVi: 'Người gửi cảm ơn vì khách đã gửi ảnh chiếc cốc gốm bị vỡ, suy ra khách đã nhận hàng hỏng và phản hồi.',
  },
  {
    id: 'br-35-4',
    band: '3.5-5.0',
    category: 'Lịch sự kiện',
    title: 'Community Book Swap',
    passage:
      'Riverside Library will host its monthly book swap this Saturday from 10:00 AM to 2:00 PM in the courtyard. Visitors may bring up to five gently used books and exchange them for the same number of titles. Registration is free, though bringing a reusable bag is strongly encouraged.',
    skill: 'detail',
    question: 'How many books can each visitor bring to exchange?',
    options: ['Up to five books', 'Only one book', 'At least ten books', 'Unlimited books'],
    answer: 0,
    explanationVi: 'Đoạn văn nêu rõ "bring up to five gently used books" (tối đa 5 cuốn sách còn tốt).',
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
