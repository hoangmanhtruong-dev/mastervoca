// Cấu hình gói Free/Pro. Giá chỉ để hiển thị; giá thật do Partner Center quyết định.
import type { LevelBand } from '@/types/vocab';

// Gói Free cho phụ huynh & bé 0–10 tuổi: Miễn phí Mẫu giáo (Bé học) + 3 chủ đề đầu mỗi cấp độ; Trả phí 1 lần mở trọn bộ Lớp 1–5.
/** Các cấp độ miễn phí toàn bộ chủ đề (tab Bé học cho Mẫu giáo 0–5t luôn miễn phí riêng) */
export const FREE_OPEN_BANDS: readonly LevelBand[] = [];
/** Số chủ đề miễn phí đầu tiên của mỗi cấp độ (Lớp 1–2 Band 0–3.0 & Lớp 3–5 Band 3.5–4.5) */
export const FREE_TOPICS_PER_BAND = 3;
/** Số từ được hạ mỗi ngày: hơn 2 lần mục tiêu ngày (20) để người học có thể vượt mục tiêu */
export const FREE_DAILY_WORDS = 50;
/** Số phiên "Ôn 3 phút" (cứu từ sắp quên) mỗi ngày của gói Free; Pro không giới hạn */
export const FREE_RESCUE_PER_DAY = 1;
/** Số chủ đề miễn phí đầu tiên của mỗi bộ luyện thi (TOEIC / IELTS / VSTEP); còn lại thuộc gói Pro */
export const FREE_EXAM_TOPICS_PER_EXAM = 2;
/** Phòng thi: số lượt luyện từng phần mỗi ngày của gói Free (đề đầy đủ là Pro) */
export const FREE_EXAM_PART_ROUNDS_PER_DAY = 2;
/** Khiên giữ chuỗi: giá bằng XP, số khiên tối đa được giữ, và khiên tặng mỗi tháng cho Pro */
export const SHIELD_COST_XP = 300;
export const FREE_MAX_SHIELDS = 1;
export const PRO_MAX_SHIELDS = 3;
export const PRO_MONTHLY_SHIELDS = 2;

/** Gói Gia đình: một thuê bao năm dùng cho tối đa 5 hồ sơ trên máy; Free tối đa 2 hồ sơ, Pro 3 hồ sơ */
export const FREE_MAX_PROFILES = 2;
export const PRO_MAX_PROFILES = 3;
export const FAMILY_MAX_PROFILES = 5;

export type PaidPlan = 'monthly' | 'yearly' | 'lifetime' | 'family';

/** Giá hiển thị (VND), khớp mức giá đã chọn ở Partner Center (2026-11-17). Lifetime ~ 1,75 năm thuê bao năm. Hãy chỉnh theo giá bạn đặt ở Store. */
export const PRICES_VND: Record<PaidPlan, number> = {
  monthly: 47900,
  yearly: 399900,
  lifetime: 699900,
  family: 599900,
};
