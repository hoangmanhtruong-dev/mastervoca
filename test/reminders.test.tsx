// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import { MemoryReportModal } from '@/components/modals/MemoryReportModal';
import { dueReminder, nextReminderAt, sanitizeReminder, DEFAULT_REMINDER } from '@/lib/core/reminders';
import { addDays } from '@/lib/core/dates';
import { emptyStats, makeWord } from './helpers';
import type { UserStats } from '@/types/vocab';

const WED = '2026-03-18'; // thứ Tư
const SUN = '2026-03-22'; // Chủ nhật
const at = (ymd: string, hhmm: string) => new Date(`${ymd}T${hhmm}:00`);
const on = (over: Partial<UserStats> = {}) => emptyStats({ reminder: { enabled: true, time: '19:30', weekly: true }, ...over });
const fadingSrs = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`w${i}`, { box: 1, due: addDays(WED, -30), wrong: 0, seen: 2, last: addDays(WED, -31) }]));

describe('nhắc ôn (logic)', () => {
  it('tắt thì không nhắc; chưa tới giờ thì không nhắc', () => {
    expect(dueReminder(at(WED, '20:00'), emptyStats({ srs: fadingSrs(5) }), false, {})).toBeNull();
    expect(dueReminder(at(WED, '19:00'), on({ srs: fadingSrs(5) }), false, {})).toBeNull();
  });

  it('tới giờ và có từ sắp quên: nói rõ số từ và số phút, nhắc đúng một lần mỗi ngày', () => {
    const s = on({ srs: fadingSrs(12) });
    const m = dueReminder(at(WED, '19:31'), s, false, {});
    expect(m).toEqual({ kind: 'daily', key: '{n} từ sắp quên, ôn {m} phút', vars: { n: 12, m: 2 } });
    expect(dueReminder(at(WED, '20:30'), s, false, { lastDaily: WED })).toBeNull();
    expect(dueReminder(at(addDays(WED, 1), '19:31'), s, false, { lastDaily: WED })).not.toBeNull();
  });

  it('không có từ sắp quên: nhắc giữ chuỗi nếu hôm nay chưa học; đã học rồi thì im lặng', () => {
    const idle = on({ streak: 7 });
    expect(dueReminder(at(WED, '20:00'), idle, false, {})).toEqual({ kind: 'daily', key: 'Giữ chuỗi {n} ngày: học vài từ hôm nay nhé', vars: { n: 7 } });
    const done = on({ streak: 7, history: { [WED]: { words: 10, keys: 0, correct: 0, xp: 0, ms: 0 } } });
    expect(dueReminder(at(WED, '20:00'), done, false, {})).toBeNull();
  });

  it('có từ sắp quên thì vẫn nhắc dù hôm nay đã học một ít', () => {
    const s = on({ srs: fadingSrs(3), history: { [WED]: { words: 5, keys: 0, correct: 0, xp: 0, ms: 0 } } });
    expect(dueReminder(at(WED, '20:00'), s, false, {})?.vars).toMatchObject({ n: 3 });
  });

  it('tối đa 15 từ trong một lần nhắc', () => {
    expect(dueReminder(at(WED, '20:00'), on({ srs: fadingSrs(40) }), false, {})?.vars.n).toBe(15);
  });

  it('báo cáo tuần: chỉ Pro, chỉ Chủ nhật sau 19:00, tắt được, một lần mỗi ngày', () => {
    const s = on();
    expect(dueReminder(at(SUN, '19:10'), s, true, {})?.kind).toBe('weekly');
    expect(dueReminder(at(SUN, '18:50'), s, true, {})?.kind).not.toBe('weekly');
    expect(dueReminder(at(SUN, '19:10'), s, false, {})?.kind).not.toBe('weekly'); // Free
    expect(dueReminder(at(SUN, '19:10'), on({ reminder: { enabled: true, time: '19:30', weekly: false } }), true, {})?.kind).not.toBe('weekly');
    expect(dueReminder(at(SUN, '19:40'), s, true, { lastWeekly: SUN })?.kind).not.toBe('weekly');
    expect(dueReminder(at(WED, '19:10'), s, true, {})?.kind).not.toBe('weekly');
  });

  it('lần nhắc kế tiếp: hôm nay nếu chưa tới giờ, ngày mai nếu đã qua hoặc đã nhắc', () => {
    const p = { enabled: true, time: '19:30', weekly: true };
    expect(nextReminderAt(at(WED, '10:00'), p, {})).toEqual(at(WED, '19:30'));
    expect(nextReminderAt(at(WED, '21:00'), p, {})).toEqual(at(addDays(WED, 1), '19:30'));
    expect(nextReminderAt(at(WED, '10:00'), p, { lastDaily: WED })).toEqual(at(addDays(WED, 1), '19:30'));
  });

  it('làm sạch cài đặt nhắc từ file sao lưu', () => {
    expect(sanitizeReminder({ enabled: true, time: '25:99', weekly: 'x' })).toEqual({ enabled: true, time: DEFAULT_REMINDER.time, weekly: true });
    expect(sanitizeReminder({ enabled: 'yes' })?.enabled).toBe(false);
    expect(sanitizeReminder(null)).toBeUndefined();
  });
});

describe('MemoryReportModal', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${WED}T12:00:00`));
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  const mount = (stats: UserStats, onRescue?: () => void) => {
    const words = [makeWord('hard-1', 'serendipity')];
    const onClose = vi.fn();
    render(
      <LocaleProvider>
        <MemoryReportModal stats={stats} words={words} onRescue={onRescue} onClose={onClose} />
      </LocaleProvider>
    );
    return { onClose };
  };

  it('hiện số từ đang nhớ, chênh lệch so với 7 ngày trước, biểu đồ 7 ngày, các chỉ số và từ hay sai', () => {
    const s = emptyStats({
      history: {
        [addDays(WED, -7)]: { words: 0, keys: 0, correct: 0, xp: 0, ms: 0, remembered: 100 },
        [WED]: { words: 20, keys: 40, correct: 30, xp: 90, ms: 600000, remembered: 130 },
      },
      weeklyMisses: { '2026-W12': { 'hard-1': 4 } },
    });
    const { onClose } = mount(s);
    expect(screen.getByTestId('report-remember').textContent).toContain('130');
    expect(screen.getByTestId('report-delta').textContent).toContain('+30');
    expect(screen.getByTestId('report-series').children).toHaveLength(7);
    const stats = screen.getByTestId('report-stats').textContent!;
    expect(stats).toContain('20'); // từ đã học
    expect(stats).toContain('10'); // phút
    expect(stats).toContain('75%'); // 30/40
    expect(screen.getByTestId('report-hardest').textContent).toContain('serendipity × 4');
    fireEvent.click(screen.getByRole('button', { name: 'Đóng' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('giảm so với tuần trước thì hiện dấu trừ; chưa sai từ nào thì khen', () => {
    const s = emptyStats({ history: { [addDays(WED, -7)]: { words: 0, keys: 0, correct: 0, xp: 0, ms: 0, remembered: 50 }, [WED]: { words: 1, keys: 0, correct: 0, xp: 0, ms: 0, remembered: 40 } } });
    mount(s);
    expect(screen.getByTestId('report-delta').textContent).toContain('−10');
    expect(screen.getByTestId('report-hardest').textContent).toContain('chưa sai từ nào');
  });

  it('nút Ôn ngay chỉ hiện khi có từ cần ôn và gọi onRescue', () => {
    const onRescue = vi.fn();
    mount(emptyStats({ srs: fadingSrs(4) }), onRescue);
    act(() => {
      fireEvent.click(screen.getByTestId('report-rescue'));
    });
    expect(onRescue).toHaveBeenCalledTimes(1);
    cleanup();
    mount(emptyStats(), onRescue);
    expect(screen.queryByTestId('report-rescue')).toBeNull();
  });
});
