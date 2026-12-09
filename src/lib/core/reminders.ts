import type { UserStats } from '@/types/vocab';
import { addDays } from '@/lib/core/dates';
import { fadingWordIds, rescueMinutes } from '@/lib/learning/memory';

/** Nhắc ôn từ sắp quên bằng thông báo (logic thuần, dễ kiểm thử). Hồ sơ trẻ em không nhận thông báo */

export interface ReminderPrefs {
  enabled: boolean;
  /** Giờ nhắc mỗi ngày, dạng "HH:MM" */
  time: string;
  /** Chủ nhật 19:00 nhắc xem báo cáo tuần (Pro) */
  weekly: boolean;
}

export const DEFAULT_REMINDER: ReminderPrefs = { enabled: false, time: '19:30', weekly: true };
export const REMINDER_TIMES = ['07:30', '12:30', '17:30', '19:30', '21:00'] as const;
const WEEKLY_TIME = '19:00';

const isTime = (v: unknown): v is string => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);

/** Làm sạch cài đặt nhắc đọc từ file sao lưu / đám mây */
export function sanitizeReminder(v: unknown): ReminderPrefs | undefined {
  const r = v as Partial<ReminderPrefs> | null;
  if (!r || typeof r !== 'object') return undefined;
  return {
    enabled: r.enabled === true,
    time: isTime(r.time) ? r.time : DEFAULT_REMINDER.time,
    weekly: r.weekly !== false,
  };
}

export const reminderPrefs = (stats: UserStats): ReminderPrefs => stats.reminder ?? DEFAULT_REMINDER;

/** Thời điểm nhắc của ngày `ymd` */
export function atTime(ymd: string, hhmm: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  const [h, mi] = hhmm.split(':').map(Number);
  return new Date(y, m - 1, d, h, mi, 0, 0);
}

const ymdOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export type ReminderKind = 'daily' | 'weekly';

export interface ReminderMessage {
  kind: ReminderKind;
  /** Khoá văn bản và biến (để giao diện dịch theo ngôn ngữ) */
  key: string;
  vars: Record<string, number>;
}

export interface ReminderState {
  /** Ngày đã nhắc hằng ngày gần nhất (YYYY-MM-DD) */
  lastDaily?: string;
  /** Ngày đã nhắc tuần gần nhất */
  lastWeekly?: string;
}

/**
 * Có nên nhắc ngay lúc `now` không? Trả về nội dung cần nhắc hoặc null.
 * - Nhắc hằng ngày: đã tới giờ, hôm nay chưa nhắc. Có từ sắp quên thì nói rõ số từ và số phút; chưa có thì nhắc giữ chuỗi.
 *   Hôm nay đã học đủ (không còn từ sắp quên) thì không nhắc.
 * - Nhắc tuần (Pro): Chủ nhật từ 19:00, chưa nhắc trong ngày.
 */
export function dueReminder(now: Date, stats: UserStats, isPro: boolean, state: ReminderState): ReminderMessage | null {
  const prefs = reminderPrefs(stats);
  if (!prefs.enabled) return null;
  const today = ymdOf(now);

  if (isPro && prefs.weekly && now.getDay() === 0 && now >= atTime(today, WEEKLY_TIME) && state.lastWeekly !== today) {
    return { kind: 'weekly', key: 'Báo cáo trí nhớ tuần của bạn đã sẵn sàng', vars: {} };
  }
  if (now < atTime(today, prefs.time) || state.lastDaily === today) return null;

  const fading = fadingWordIds(stats.srs, today, 15).length;
  const studiedToday = (stats.history?.[today]?.words ?? 0) > 0;
  if (fading > 0) return { kind: 'daily', key: '{n} từ sắp quên, ôn {m} phút', vars: { n: fading, m: rescueMinutes(fading) } };
  if (!studiedToday) return { kind: 'daily', key: 'Giữ chuỗi {n} ngày: học vài từ hôm nay nhé', vars: { n: Math.max(1, stats.streak) } };
  return null;
}

/** Lần nhắc kế tiếp (để hiển thị "Lần nhắc tiếp theo") */
export function nextReminderAt(now: Date, prefs: ReminderPrefs, state: ReminderState): Date {
  const today = ymdOf(now);
  const todayAt = atTime(today, prefs.time);
  if (now < todayAt && state.lastDaily !== today) return todayAt;
  return atTime(addDays(today, now >= todayAt || state.lastDaily === today ? 1 : 0), prefs.time);
}
