import type { DayHistory, SrsEntry } from '@/types/vocab';
import { addDays, dayNumber } from '@/lib/core/dates';

/** Các phép tính thuần cho trang Tổng quan (dễ kiểm thử, không đụng giao diện hay localStorage) */

export interface WeekDot {
  date: string;
  /** Ngày có học ít nhất một từ */
  active: boolean;
  isToday: boolean;
  /** Ngày chưa tới trong tuần */
  future: boolean;
}

/** 7 ngày của tuần hiện tại, thứ Hai đến Chủ nhật */
export function weekDots(history: Record<string, DayHistory> | undefined, today: string): WeekDot[] {
  const dow = (((dayNumber(today) + 3) % 7) + 7) % 7; // 0 = thứ Hai
  const monday = addDays(today, -dow);
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(monday, i);
    return { date, active: (history?.[date]?.words ?? 0) > 0, isToday: date === today, future: date > today };
  });
}

/** Độ chính xác tổng hợp trong `days` ngày gần nhất; pct = null khi chưa có lượt trả lời nào */
export function recentAccuracy(history: Record<string, DayHistory> | undefined, today: string, days = 7): { keys: number; correct: number; pct: number | null } {
  let keys = 0;
  let correct = 0;
  for (let i = 0; i < days; i++) {
    const h = history?.[addDays(today, -i)];
    if (h) {
      keys += h.keys;
      correct += h.correct;
    }
  }
  return { keys, correct, pct: keys > 0 ? Math.round((Math.min(correct, keys) / keys) * 100) : null };
}

/** Hộp ôn tập 4-5 là thành thạo, hộp 1-3 là đang học */
export function masteryBreakdown(srs: Record<string, SrsEntry> | undefined): { learning: number; mastered: number } {
  let learning = 0;
  let mastered = 0;
  for (const e of Object.values(srs ?? {})) {
    if (e.box >= 4) mastered++;
    else if (e.box >= 1) learning++;
  }
  return { learning, mastered };
}

/**
 * XP còn thiếu để lên cấp kế tiếp. Nhận kết quả của StorageService.getLevelInfo:
 * currentLevelXp là XP đã có trong cấp hiện tại, nextLevelXp là tổng XP cần cho cả cấp này.
 */
export function xpToNextLevel(info: { currentLevelXp: number; nextLevelXp: number }): number | null {
  if (info.nextLevelXp <= 0) return null;
  return Math.max(0, info.nextLevelXp - info.currentLevelXp);
}

export const ACCURACY_TARGET = 80;
export const ACCURACY_MIN_KEYS = 10;

export interface Quest {
  id: 'words' | 'review' | 'accuracy';
  done: boolean;
  /** Phần trăm thanh tiến độ (0-100) */
  pct: number;
  /** Số liệu hiển thị: words = hạ/mục tiêu, review = số từ còn lại, accuracy = % hiện tại (null = chưa đủ lượt) và số lượt đã trả lời */
  value: number | null;
  target: number;
}

/** Tối đa 3 nhiệm vụ mỗi ngày */
export function dailyQuests(input: { kills: number; goal: number; dueCount: number; todayKeys: number; todayCorrect: number }): Quest[] {
  const { kills, goal, dueCount, todayKeys, todayCorrect } = input;
  const accPct = todayKeys > 0 ? Math.round((Math.min(todayCorrect, todayKeys) / todayKeys) * 100) : null;
  const enough = todayKeys >= ACCURACY_MIN_KEYS;
  return [
    { id: 'words', done: kills >= goal, pct: Math.min(100, Math.round((kills / Math.max(1, goal)) * 100)), value: Math.min(kills, goal), target: goal },
    { id: 'review', done: dueCount === 0, pct: dueCount === 0 ? 100 : 0, value: dueCount, target: 0 },
    {
      id: 'accuracy',
      done: enough && (accPct ?? 0) >= ACCURACY_TARGET,
      pct: enough ? Math.min(100, Math.round(((accPct ?? 0) / ACCURACY_TARGET) * 100)) : Math.round((todayKeys / ACCURACY_MIN_KEYS) * 100),
      value: enough ? accPct : null,
      target: ACCURACY_TARGET,
    },
  ];
}

/** Số từ đã được ôn lại trong ngày hôm nay (đã gặp từ trước và được ôn đúng hôm nay) */
export function reviewedTodayCount(srs: Record<string, SrsEntry> | undefined, today: string): number {
  let count = 0;
  for (const e of Object.values(srs ?? {})) {
    if (e.last === today && e.seen >= 2) count++;
  }
  return count;
}

/** Mức độ hay sai của một từ: 'high' (đỏ) khi sai từ 3 lần, 'mid' (cam) còn lại */
export const wrongSeverity = (srs: Record<string, SrsEntry> | undefined, id: string): 'high' | 'mid' => ((srs?.[id]?.wrong ?? 0) >= 3 ? 'high' : 'mid');
