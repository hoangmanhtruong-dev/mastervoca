// Cấu hình gói Free/Pro. Giá chỉ để hiển thị; giá thật do Partner Center quyết định.
import type { LevelBand } from '@/types/vocab';

// Gói Free đủ rộng để người mới học được thật sự (và giữ lại app), Pro mở phần còn lại.
/** Các cấp độ miễn phí toàn bộ chủ đề: cấp nhập môn (400 từ cơ bản nhất) */
export const FREE_OPEN_BANDS: readonly LevelBand[] = ['0-3.0'];
/** Số chủ đề miễn phí đầu tiên của mỗi cấp độ còn lại */
export const FREE_TOPICS_PER_BAND = 8;
/** Số từ được hạ mỗi ngày: hơn 2 lần mục tiêu ngày (20) để người học có thể vượt mục tiêu */
export const FREE_DAILY_WORDS = 50;

export type PaidPlan = 'monthly' | 'yearly' | 'lifetime';

/** Giá hiển thị (VND). Lifetime ~ 1,75 năm thuê bao năm. Hãy chỉnh theo giá bạn đặt ở Store. */
export const PRICES_VND: Record<PaidPlan, number> = {
  monthly: 49000,
  yearly: 399000,
  lifetime: 699000,
};
