// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import { DynamicIsland } from '@/components/island/DynamicIsland';
import { detectIslandEvents } from '@/lib/islandEvents';
import { buildDashboardModel, dashboardHeadline, learnedWordCount } from '@/lib/dashboardModel';
import { emptyStats, makeTopic, makeWord } from './helpers';
import type { UserStats } from '@/types/vocab';

const TODAY = '2026-03-10';
beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(new Date(`${TODAY}T12:00:00`));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const base = (extra: Partial<UserStats> = {}) => emptyStats({ streak: 4, daily: { date: TODAY, kills: 17, goal: 20, claimed: false }, ...extra });
const island = (stats: UserStats, epoch = 0, onContinue = vi.fn()) => (
  <LocaleProvider>
    <DynamicIsland stats={stats} epoch={epoch} onContinue={onContinue} />
  </LocaleProvider>
);
const state = () => screen.getByTestId('island').getAttribute('data-state');
const advance = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

describe('detectIslandEvents (thuần)', () => {
  it('hoàn thành mục tiêu: cờ nhận thưởng chuyển false -> true trong cùng một ngày', () => {
    const prev = base();
    const next = base({ xp: 70, daily: { date: TODAY, kills: 20, goal: 20, claimed: true } });
    expect(detectIslandEvents(prev, next)).toEqual([{ kind: 'goal', xp: 50 }]);
    // đã nhận từ trước, hoặc sang ngày mới: không báo
    expect(detectIslandEvents(next, { ...next, xp: 80 })).toEqual([]);
    expect(detectIslandEvents(prev, base({ daily: { date: '2026-03-11', kills: 0, goal: 20, claimed: true } }))).toEqual([]);
  });

  it('lên cấp khi XP vượt ngưỡng; thêm từ vào Sổ tay đếm đúng số id mới', () => {
    const lv = detectIslandEvents(base({ xp: 90 }), base({ xp: 110 }));
    expect(lv).toEqual([{ kind: 'levelup', level: 2, title: 'Tập sự Khởi động' }]);
    expect(detectIslandEvents(base({ xp: 110 }), base({ xp: 140 }))).toEqual([]);
    const nb = detectIslandEvents(base({ mistypedWordIds: ['a'] }), base({ mistypedWordIds: ['a', 'b', 'c'] }));
    expect(nb).toEqual([{ kind: 'notebook', added: 2 }]);
    expect(detectIslandEvents(base({ mistypedWordIds: ['a', 'b'] }), base({ mistypedWordIds: ['a'] }))).toEqual([]); // bớt từ thì không báo
  });
});

describe('DynamicIsland', () => {
  it('thu gọn: chuỗi ngày bên trái, tiến độ hôm nay bên phải; nằm trong khung cao 48px', () => {
    render(island(base()));
    expect(state()).toBe('collapsed');
    const btn = screen.getByRole('button', { name: 'Hôm nay: chuỗi 4 ngày, đã hạ 17/20 từ' });
    expect(btn.textContent).toContain('4');
    expect(btn.textContent).toContain('17/20');
    expect(screen.getByRole('region', { name: 'Tiến độ hôm nay' }).className).toContain('h-12');
    expect(screen.getByTestId('island').style.height).toBe('48px');
  });

  it('bấm thì nở ra: còn N từ, thanh tiến độ, XP thưởng, nút Học nốt ngay; bấm lần nữa hoặc Esc thì co lại', () => {
    render(island(base()));
    fireEvent.click(screen.getByRole('button', { name: /Hôm nay: chuỗi/ }));
    expect(state()).toBe('panel');
    expect(screen.getByTestId('island').style.width).toBe('380px');
    expect(screen.getByText('Còn 3 từ nữa')).toBeTruthy();
    expect(screen.getByText('+50 XP thưởng')).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'Mục tiêu hôm nay' }).getAttribute('aria-valuenow')).toBe('85');
    fireEvent.click(screen.getByRole('button', { name: /Hôm nay/, expanded: true }));
    expect(state()).toBe('collapsed');
    fireEvent.click(screen.getByRole('button', { name: /Hôm nay: chuỗi/ }));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(state()).toBe('collapsed');
  });

  it('Học nốt ngay gọi onContinue và co lại; đủ mục tiêu thì không còn nút', () => {
    const onContinue = vi.fn();
    const { unmount } = render(island(base(), 0, onContinue));
    fireEvent.click(screen.getByRole('button', { name: /Hôm nay: chuỗi/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Học nốt ngay' }));
    expect(onContinue).toHaveBeenCalledTimes(1);
    expect(state()).toBe('collapsed');
    unmount();
    render(island(base({ daily: { date: TODAY, kills: 20, goal: 20, claimed: true } })));
    fireEvent.click(screen.getByRole('button', { name: /Hôm nay: chuỗi/ }));
    expect(screen.getByText('Đã đủ mục tiêu hôm nay')).toBeTruthy();
    expect(screen.getByText('Đã nhận +50 XP')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Học nốt ngay' })).toBeNull();
  });

  it('báo hoàn thành mục tiêu thay cho toast: nở ra rồi tự co sau ~2.8 giây', () => {
    const { rerender } = render(island(base()));
    rerender(island(base({ xp: 50, daily: { date: TODAY, kills: 20, goal: 20, claimed: true } })));
    advance(10);
    expect(state()).toBe('event');
    expect(within(screen.getByRole('status')).getByText('Hoàn thành mục tiêu hôm nay!')).toBeTruthy();
    advance(2700);
    expect(state()).toBe('event');
    advance(200);
    expect(state()).toBe('collapsed');
  });

  it('báo lên cấp và thêm từ vào Sổ tay; nhiều sự kiện xếp hàng lần lượt', () => {
    const { rerender } = render(island(base({ xp: 90 })));
    rerender(island(base({ xp: 120, mistypedWordIds: ['a', 'b'] })));
    advance(10);
    expect(screen.getByText('Lên cấp 2!')).toBeTruthy();
    advance(2800 + 400);
    expect(screen.getByText('Đã thêm 2 từ vào Sổ tay')).toBeTruthy();
    advance(2800 + 10);
    expect(state()).toBe('collapsed');
  });

  it('Esc đóng sự kiện đang hiện', () => {
    const { rerender } = render(island(base()));
    rerender(island(base({ mistypedWordIds: ['x'] })));
    advance(10);
    expect(state()).toBe('event');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(state()).toBe('collapsed');
  });

  it('nạp lại dữ liệu (đổi epoch: khởi động, khôi phục, đồng bộ) không báo sự kiện giả', () => {
    const { rerender } = render(island(emptyStats({ xp: 0 }), 0));
    rerender(island(base({ xp: 1569, mistypedWordIds: ['a', 'b', 'c'], daily: { date: TODAY, kills: 20, goal: 20, claimed: true } }), 1));
    advance(50);
    expect(state()).toBe('collapsed');
    // sau đó thay đổi thật vẫn được báo
    rerender(island(base({ xp: 1569, mistypedWordIds: ['a', 'b', 'c', 'd'], daily: { date: TODAY, kills: 20, goal: 20, claimed: true } }), 1));
    advance(10);
    expect(state()).toBe('event');
  });
});

describe('mô hình số liệu Tổng quan', () => {
  const t1 = makeTopic('t1', '0-3.0', [makeWord('t1-0'), makeWord('t1-1'), makeWord('t1-2')]);
  const t2 = makeTopic('t2', '3.5-5.0', [makeWord('t2-0')]);
  const custom = makeTopic('custom-9', '0-3.0', [makeWord('custom-9-0')]);

  it('learnedWordCount: một nguồn duy nhất, bỏ qua chủ đề tự nạp và id không còn tồn tại', () => {
    expect(learnedWordCount(['t1-0', 't1-1', 't2-0', 'custom-9-0', 'ghost'], [t1, t2, custom])).toEqual({ learned: 3, total: 4 });
    expect(learnedWordCount([], [t1])).toEqual({ learned: 0, total: 3 });
  });

  it('có 14 ngày lịch sử (7 ngày cho biểu đồ ở Tổng quan, 14 ngày cho trang Thống kê), ngày thật tăng dần', () => {
    const m = buildDashboardModel(emptyStats({ history: { '2026-03-10': { words: 5, keys: 10, correct: 9, xp: 0, ms: 0 }, '2026-02-25': { words: 2, keys: 0, correct: 0, xp: 0, ms: 0 } } }), [t1], 0);
    expect(m.week14).toHaveLength(14);
    expect(m.week14[0].date).toBe('2026-02-25');
    expect(m.week14[13].date).toBe(TODAY);
    expect(m.week).toHaveLength(7);
    expect(m.week14[0].words).toBe(2);
    expect(m.weekTotal).toBe(5);
    expect(m.todayAccuracy).toBe(90);
  });

  it('tiêu đề: còn từ -> từ đến hạn -> hoàn thành', () => {
    expect(dashboardHeadline({ remainingToGoal: 3, goal: 20 }, 9)).toEqual({ key: 'Còn {n} từ nữa là xong hôm nay.', vars: { n: 3 } });
    expect(dashboardHeadline({ remainingToGoal: 0, goal: 20 }, 4)).toEqual({ key: '{n} từ đến hạn ôn đang chờ bạn.', vars: { n: 4 } });
    expect(dashboardHeadline({ remainingToGoal: 0, goal: 20 }, 0).key).toBe('Mục tiêu hôm nay đã xong. Giỏi lắm!');
  });
});
