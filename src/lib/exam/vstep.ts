/** Quy tắc riêng của VSTEP cho giao diện (hàm thuần) */
import { VSTEP_BAND_SCORE } from '@/lib/exam/progress';
import { vstepBand, vstepScale } from '@/lib/exam/scoring';

export const VSTEP_BANDS = [3, 4, 5] as const;

export interface NextBand {
  band: 3 | 4 | 5;
  /** Số câu đúng cần thêm trong kỹ năng này */
  more: number;
}

/** Bậc kế tiếp của một kỹ năng và số câu còn thiếu; null khi đã ở bậc 5 */
export function nextBand(correct: number, total: number): NextBand | null {
  if (total <= 0) return null;
  const now = vstepBand(vstepScale(correct, total)) ?? 0;
  const band = VSTEP_BANDS.find((b) => b > now);
  if (!band) return null;
  for (let c = correct + 1; c <= total; c++) if (vstepScale(c, total) >= VSTEP_BAND_SCORE[band]) return { band, more: c - correct };
  return null;
}
