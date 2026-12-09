// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import { StatsModal } from '@/components/modals/StatsModal';
import { emptyStats, makeTopic, makeWord } from './helpers';

const TODAY = '2026-03-10';
beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${TODAY}T12:00:00`));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const topics = [makeTopic('t', '0-3.0', [makeWord('b0-001', 'river'), makeWord('b0-002', 'stone')])];
const open = (extra = {}) => {
  const onClose = vi.fn();
  render(
    <LocaleProvider>
      <StatsModal stats={emptyStats(extra)} topics={topics} onClose={onClose} />
    </LocaleProvider>
  );
  return onClose;
};
const h = (words: number, keys = 0, correct = 0, ms = 0) => ({ words, keys, correct, xp: 0, ms });

describe('Thống kê (hộp thoại)', () => {
  it('6 chỉ số lớn; "Từ đã thuộc" cùng nguồn với Tổng quan (bỏ id không phải từ hệ thống)', () => {
    open({ xp: 1569, highestCombo: 22, streak: 3, completedWordIds: ['b0-001', 'b0-002', 'custom-1-0', 'ghost'], history: { [TODAY]: h(5, 40, 30, 120000) } });
    const cards = screen.getAllByTestId('stat-card');
    expect(cards).toHaveLength(6);
    const val = (label: string) => cards.find((c) => c.textContent!.includes(label))!.querySelector('p')!.textContent;
    expect(val('Từ đã thuộc')).toBe('2');
    expect(val('Combo cao nhất')).toBe('x22');
    expect(val('Chuỗi ngày')).toBe('3');
    expect(val('Chính xác (7 ngày)')).toBe('75%');
    expect(val('Tốc độ gõ (WPM)')).toBe('3'); // 30 chữ đúng / 5 / 2 phút
    expect(val('Tổng XP')).toMatch(/1[.,]?569/);
  });

  it('biểu đồ 14 ngày ghi ngày thật (dd), hôm nay là cột cuối, kèm đường mục tiêu', () => {
    open({ history: { [TODAY]: h(8), '2026-03-03': h(4), '2026-02-20': h(99) }, daily: { date: TODAY, kills: 0, goal: 20, claimed: false } });
    const bars = screen.getAllByTestId('day-bar');
    expect(bars).toHaveLength(14);
    expect(bars[13].getAttribute('data-words')).toBe('8'); // hôm nay
    expect(bars[6].getAttribute('data-words')).toBe('4'); // 03-03
    expect(bars.map((b) => b.getAttribute('data-words')).includes('99')).toBe(false); // ngoài 14 ngày
    const chart = screen.getByRole('img', { name: 'Biểu đồ số từ mỗi ngày' });
    expect(within(chart).getByText('10')).toBeTruthy();
    expect(within(chart).getByText('25')).toBeTruthy(); // 2026-02-25 là ngày đầu của 14 ngày
    expect(screen.getByTestId('stats-goal-line')).toBeTruthy();
    expect(screen.getByText('Mục tiêu 20')).toBeTruthy();
  });

  it('phân bố hộp ôn tập và từ hay sai nhất (chỉ từ còn tồn tại)', () => {
    open({ srs: { 'b0-001': { box: 2, due: '', wrong: 5, seen: 6 }, 'b0-002': { box: 1, due: '', wrong: 1, seen: 2 }, gone: { box: 5, due: '', wrong: 9, seen: 9 } } });
    expect(screen.getByText('×5')).toBeTruthy();
    expect(screen.queryByText('×9')).toBeNull();
    expect(screen.getByText('river')).toBeTruthy();
  });

  it('chưa có dữ liệu thì báo rõ; Esc và nút Đóng đóng hộp thoại', () => {
    const onClose = open();
    expect(screen.getByText('Chưa có dữ liệu. Chơi vài vòng nhé!')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Đóng' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
