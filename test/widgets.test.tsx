// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { Bar, CountUp, Ring } from '@/components/widgets/primitives';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  delete document.documentElement.dataset.motion;
});

const text = (c: HTMLElement) => c.textContent;

describe('CountUp', () => {
  it('không có chế độ hiệu ứng (kiểm thử, giảm chuyển động): hiện thẳng giá trị', () => {
    const { container } = render(<CountUp value={90} format={(n) => `${n}%`} />);
    expect(text(container)).toBe('90%');
  });

  it('đếm từ 0 lên giá trị rồi dừng đúng ở giá trị (lần hiện đầu)', () => {
    document.documentElement.dataset.motion = 'short';
    const { container } = render(<CountUp value={90} />);
    expect(Number(text(container))).toBeLessThan(90);
    act(() => void vi.advanceTimersByTime(150));
    const mid = Number(text(container));
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(90);
    act(() => void vi.advanceTimersByTime(400));
    expect(text(container)).toBe('90');
  });

  it('chạy trong React StrictMode (dev chạy hiệu ứng hai lần) vẫn kết thúc ở giá trị thật, không kẹt ở 0', () => {
    document.documentElement.dataset.motion = 'full';
    const { container } = render(
      <React.StrictMode>
        <CountUp value={90} format={(n) => `${n}%`} />
      </React.StrictMode>
    );
    act(() => void vi.advanceTimersByTime(1200));
    expect(text(container)).toBe('90%');
  });

  it('đổi giá trị thì đếm từ giá trị cũ sang giá trị mới', () => {
    document.documentElement.dataset.motion = 'short';
    const { container, rerender } = render(<CountUp value={10} />);
    act(() => void vi.advanceTimersByTime(500));
    expect(text(container)).toBe('10');
    rerender(<CountUp value={50} />);
    act(() => void vi.advanceTimersByTime(150));
    const mid = Number(text(container));
    expect(mid).toBeGreaterThan(10);
    expect(mid).toBeLessThan(50);
    act(() => void vi.advanceTimersByTime(400));
    expect(text(container)).toBe('50');
  });

  it('đổi giá trị giữa chừng không để lại số dở dang', () => {
    document.documentElement.dataset.motion = 'short';
    const { container, rerender } = render(<CountUp value={100} />);
    act(() => void vi.advanceTimersByTime(100));
    rerender(<CountUp value={20} />);
    act(() => void vi.advanceTimersByTime(1000));
    expect(text(container)).toBe('20');
  });
});

describe('Ring và Bar', () => {
  it('vòng tròn: độ dài cung theo tỉ lệ, giới hạn 0-1, có nhãn truy cập', () => {
    render(
      <>
        <Ring value={0.25} size={100} stroke={10} label="a" />
        <Ring value={9} size={100} stroke={10} label="b" />
        <Ring value={-1} size={100} stroke={10} label="c" />
      </>
    );
    const arc = (name: string) => screen.getByRole('img', { name }).querySelector('.ring-arc') as SVGCircleElement;
    const c = 2 * Math.PI * 45;
    expect(Number(arc('a').getAttribute('stroke-dashoffset'))).toBeCloseTo(c * 0.75, 3);
    expect(Number(arc('b').getAttribute('stroke-dashoffset'))).toBeCloseTo(0, 3);
    expect(Number(arc('c').getAttribute('stroke-dashoffset'))).toBeCloseTo(c, 3);
  });

  it('thanh ngang: giá trị 0-100, có role progressbar', () => {
    render(
      <>
        <Bar pct={42.4} label="x" />
        <Bar pct={250} label="y" />
      </>
    );
    expect(screen.getByRole('progressbar', { name: 'x' }).getAttribute('aria-valuenow')).toBe('42');
    expect(screen.getByRole('progressbar', { name: 'y' }).getAttribute('aria-valuenow')).toBe('100');
    expect(screen.getByRole('progressbar', { name: 'x' }).className).toContain('h-2'); // 8px
  });
});
