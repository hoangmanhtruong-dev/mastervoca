import { useEffect, useRef } from 'react';
import type { UserStats } from '@/types/vocab';
import { dueReminder, type ReminderState } from '@/lib/core/reminders';
import { activeStatsKey } from '@/lib/core/profiles';
import { sendNotification } from '@/services/notifyService';

const CHECK_MS = 30_000;

const stateKey = () => `${activeStatsKey()}__reminder`;
const readState = (): ReminderState => {
  try {
    return JSON.parse(localStorage.getItem(stateKey()) ?? '{}') as ReminderState;
  } catch {
    return {};
  }
};
const writeState = (s: ReminderState) => {
  try {
    localStorage.setItem(stateKey(), JSON.stringify(s));
  } catch {
    // bỏ qua
  }
};

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/**
 * Nhắc ôn từ sắp quên khi app đang chạy: kiểm tra mỗi 30 giây, đến giờ thì gửi thông báo hệ thống (mỗi loại tối đa một lần mỗi ngày).
 * `enabled` = false (ví dụ hồ sơ trẻ em) thì không bao giờ nhắc. `text` dịch khoá nội dung theo ngôn ngữ giao diện.
 */
export function useReminders(stats: UserStats, isPro: boolean, enabled: boolean, text: (key: string, vars: Record<string, number>) => string) {
  const latest = useRef({ stats, isPro, enabled, text });
  useEffect(() => {
    latest.current = { stats, isPro, enabled, text };
  });

  useEffect(() => {
    const tick = async () => {
      const { stats: s, isPro: pro, enabled: on, text: tx } = latest.current;
      if (!on) return;
      const now = new Date();
      const state = readState();
      const msg = dueReminder(now, s, pro, state);
      if (!msg) return;
      // Ghi trước để không nhắc lặp nếu gửi chậm; gửi thất bại (chưa cấp quyền) thì ngày mai thử lại
      writeState(msg.kind === 'weekly' ? { ...state, lastWeekly: ymd(now) } : { ...state, lastDaily: ymd(now) });
      await sendNotification('MasterVoca', tx(msg.key, msg.vars));
    };
    const id = setInterval(() => void tick(), CHECK_MS);
    const first = setTimeout(() => void tick(), 5000);
    return () => {
      clearInterval(id);
      clearTimeout(first);
    };
  }, []);
}
