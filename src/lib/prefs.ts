import type { UserStats } from '@/types/vocab';

/** Các lựa chọn hợp lệ trong Cài đặt (dùng chung cho giao diện, đồng bộ và test) */
export const DAILY_GOAL_OPTIONS = [10, 20, 30, 50] as const;
export const SPEECH_RATE_OPTIONS = [0.75, 0.9, 1.1] as const;
export const DEFAULT_SPEECH_RATE = 0.9;

export const isDailyGoal = (n: number): boolean => (DAILY_GOAL_OPTIONS as readonly number[]).includes(n);
export const isSpeechRate = (n: number): boolean => (SPEECH_RATE_OPTIONS as readonly number[]).includes(n);

/** Đổi mục tiêu ngày: lưu lựa chọn và áp luôn cho hôm nay (không làm mất số từ đã học, giữ trạng thái đã nhận thưởng) */
export function withDailyGoal(stats: UserStats, goal: number): UserStats {
  if (!isDailyGoal(goal)) return stats;
  const daily = stats.daily ? { ...stats.daily, goal } : stats.daily;
  return { ...stats, dailyGoal: goal, daily };
}
