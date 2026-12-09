/** Hàm thuần cho các trang của đảo */
import { localDateString } from '@/lib/core/dates';
import type { VocabWord } from '@/types/vocab';

/** Các ô của lịch tháng, tuần bắt đầu từ thứ Hai; ô trống đầu tháng là null */
export function monthGrid(year: number, month: number): (string | null)[] {
  const lead = (new Date(year, month, 1).getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  return [...Array<null>(lead).fill(null), ...Array.from({ length: days }, (_, i) => localDateString(new Date(year, month, i + 1)))];
}

/** Từ trong ngày: cùng một ngày luôn ra cùng một từ */
export function wordOfDay(words: VocabWord[], date: string): VocabWord | null {
  if (words.length === 0) return null;
  let h = 2166136261;
  for (let i = 0; i < date.length; i++) h = Math.imul(h ^ date.charCodeAt(i), 16777619);
  return words[(h >>> 0) % words.length];
}
