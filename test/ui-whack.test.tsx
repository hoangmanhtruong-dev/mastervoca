// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import WhackGame from '@/components/games/whack/WhackGame';
import { mulberry32 } from '@/lib/core/rng';
import type { RoundResult, UserStats, VocabWord } from '@/types/vocab';
import { emptyStats, makeWord } from './helpers';

vi.mock('@/services/soundService', () => ({
  soundService: {
    playHitSound: vi.fn(),
    playErrorSound: vi.fn(),
    playShootSound: vi.fn(),
  },
}));

const TODAY = '2026-03-10';

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(new Date(`${TODAY}T12:00:00`));
  vi.spyOn(Math, 'random').mockImplementation(mulberry32(7));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const wrap = (ui: React.ReactElement) => render(<LocaleProvider>{ui}</LocaleProvider>);
const advance = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const press = (key: string) => act(() => void fireEvent.keyDown(window, { key }));

describe('Giao diện Đập chuột (WhackGame)', () => {
  const words: VocabWord[] = ['alpha', 'bravo', 'candy', 'delta'].map((w, i) =>
    makeWord(`m${i}`, w, { topicId: 'topic-x', topicName: 'Topic X' })
  );

  /** Harness chuẩn với state thật */
  const Harness: React.FC<{
    words: VocabWord[];
    paused?: boolean;
    onFinishRound?: (result: RoundResult) => void;
    onExit?: () => void;
  }> = ({ words: wList, paused = false, onFinishRound = vi.fn(), onExit = vi.fn() }) => {
    const [stats, setStats] = useState<UserStats>(() => emptyStats());
    return (
      <WhackGame
        words={wList}
        stats={stats}
        paused={paused}
        onStatsUpdate={setStats}
        onFinishRound={onFinishRound}
        onExit={onExit}
      />
    );
  };

  /** Harness mô phỏng trang cha thật: MỖI LẦN render tạo callback mới */
  const FlappingHarness: React.FC<{
    words: VocabWord[];
    onFinishRound?: (result: RoundResult) => void;
  }> = ({ words: wList, onFinishRound = vi.fn() }) => {
    const [stats, setStats] = useState<UserStats>(() => emptyStats());
    return (
      <WhackGame
        words={wList}
        stats={stats}
        onStatsUpdate={(s) => setStats(s)}
        onFinishRound={(r) => onFinishRound(r)}
        onExit={() => {}}
      />
    );
  };

  const mole = (target: boolean) =>
    screen.queryAllByRole('button').find((b) => {
      const label = b.getAttribute('aria-label') ?? '';
      const isTarget = words.some((w) => w.word === label);
      const isWord =
        isTarget || (/^[a-z][a-z -]+$/.test(label) && !label.startsWith('Lỗ') && !label.startsWith('lỗ'));
      return isWord && isTarget === target && label !== 'Thoát' && !label.startsWith('Đóng băng');
    });

  const waitFor = (target: boolean) => {
    for (let i = 0; i < 60 && !mole(target); i++) advance(120);
    return mole(target)!;
  };

  const start = () => press('Enter');

  it('đập đúng → good, widget cập nhật đầy đủ', () => {
    wrap(<Harness words={words} />);
    start();
    const targetMole = waitFor(true);
    fireEvent.click(targetMole);

    // Dynamic Island nhận sự kiện good
    const islandEvent = screen.getByTestId('wh-island-event');
    expect(islandEvent.getAttribute('data-kind')).toBe('good');

    // Widgets cập nhật
    expect(screen.getByTestId('wh-stat-hits').textContent).toContain('1');
    expect(screen.getByTestId('wh-stat-streak').textContent).toContain('1');
    expect(screen.getByTestId('wh-stat-accuracy').textContent).toContain('100%');
    expect(screen.getByTestId('wh-stat-xp').textContent).toContain('+');
  });

  it('đập nhầm → life, tim giảm', () => {
    wrap(<Harness words={words} />);
    start();
    const wrongMole = waitFor(false);
    fireEvent.click(wrongMole);

    // Dynamic Island nhận sự kiện life
    const islandEvent = screen.getByTestId('wh-island-event');
    expect(islandEvent.getAttribute('data-kind')).toBe('life');

    // Tim giảm từ 3 xuống 2
    expect(screen.getByLabelText('2 mạng')).toBeTruthy();
    expect(screen.getByTestId('wh-stat-lives').textContent).toContain('2/3');
  });

  it('còn 10 giây → sự kiện warn và data-level="warn"', () => {
    wrap(<Harness words={words} />);
    start();
    advance(35_000); // 45 - 35 = 10s

    // Đảo phát sự kiện warn "Sắp hết giờ!"
    const islandEvent = screen.getByTestId('wh-island-event');
    expect(islandEvent.getAttribute('data-kind')).toBe('warn');

    // Sau khi sự kiện tan (1800ms mặc định), đảo thu về collapsed với data-level="warn"
    advance(2000);
    const island = screen.getByTestId('wh-island');
    expect(island.getAttribute('data-level')).toBe('warn');
  });

  it('đóng băng giảm lượt (2 → 1), hết lượt khoá, phím F, trong 3 giây không có từ mới', () => {
    wrap(<Harness words={words} />);
    start();

    // Ban đầu có 2 lượt đóng băng
    const freezeBtn = screen.getByTestId('wh-btn-freeze') as HTMLButtonElement;
    expect(freezeBtn.textContent).toContain('2/2');

    // Nhấn phím F kích hoạt đóng băng
    press('f');

    // Đảo phát sự kiện info
    const islandEvent = screen.getByTestId('wh-island-event');
    expect(islandEvent.getAttribute('data-kind')).toBe('info');

    // Lượt giảm còn 1/2
    expect(freezeBtn.textContent).toContain('1/2');

    // Đếm số từ đang hiện trên màn hình
    const countMoles = () =>
      screen.getAllByRole('button').filter((b) => {
        const lbl = b.getAttribute('aria-label') ?? '';
        return /^[a-z][a-z -]+$/.test(lbl) && !lbl.startsWith('Lỗ') && !lbl.startsWith('lỗ');
      }).length;

    const countBefore = countMoles();

    // Trong 2.5 giây tiếp theo (chưa hết 3 giây đóng băng), không có từ mới nào trồi lên
    advance(2500);
    const countDuring = countMoles();
    expect(countDuring).toBeLessThanOrEqual(countBefore);

    // Chờ hết 3s đóng băng
    advance(1000);

    // Kích hoạt lần 2 bằng click nút
    fireEvent.click(freezeBtn);
    expect(freezeBtn.textContent).toContain('0/2');
    expect(freezeBtn.disabled).toBe(true);

    // Hết lượt, bấm phím F không bị giảm âm
    press('f');
    expect(freezeBtn.textContent).toContain('0/2');
  });

  it('hết giờ → onFinishRound đúng một lần và đảo timeout', () => {
    const onFinish = vi.fn();
    wrap(<Harness words={words} onFinishRound={onFinish} />);
    start();

    advance(46_000);
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish.mock.calls[0][0].gameOver).toBe(false);

    // Sự kiện timeout hiện trên đảo
    expect(screen.getByTestId('wh-island-event').getAttribute('data-kind')).toBe('timeout');

    // Tiến thêm thời gian: không gọi lần hai
    advance(10_000);
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('hết tim → gameOver: true và đảo bad', () => {
    const onFinish = vi.fn();
    wrap(<Harness words={words} onFinishRound={onFinish} />);
    start();

    for (let i = 0; i < 3; i++) {
      fireEvent.click(waitFor(false));
      advance(600);
    }

    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish.mock.calls[0][0].gameOver).toBe(true);
    expect(screen.getByTestId('wh-island-event').getAttribute('data-kind')).toBe('bad');
  });

  it('hồi quy: callback đổi định danh mỗi render và trang cha render lại liên tục, đồng hồ vẫn trừ đúng và ván kết thúc đúng 45s', () => {
    const onFinish = vi.fn();
    wrap(<FlappingHarness words={words} onFinishRound={onFinish} />);
    start();

    // Mỗi giây trôi qua, trigger cập nhật đồng hồ
    for (let i = 0; i < 20; i++) {
      advance(1000);
    }
    expect(onFinish).not.toHaveBeenCalled();

    // Ván kết thúc đúng ở 45s
    advance(26_000);
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('tạm dừng (paused) thì đồng hồ đứng', () => {
    const onFinish = vi.fn();
    const { rerender } = wrap(<WhackGame words={words} stats={emptyStats()} onFinishRound={onFinish} onStatsUpdate={vi.fn()} onExit={vi.fn()} />);
    start();

    rerender(
      <LocaleProvider>
        <WhackGame words={words} stats={emptyStats()} paused onFinishRound={onFinish} onStatsUpdate={vi.fn()} onExit={vi.fn()} />
      </LocaleProvider>
    );

    advance(60_000);
    expect(onFinish).not.toHaveBeenCalled();
  });

  it('chuỗi 3 liên tiếp kích hoạt sự kiện streak', () => {
    wrap(<Harness words={words} />);
    start();

    for (let i = 0; i < 3; i++) {
      fireEvent.click(waitFor(true));
      advance(600);
    }

    const islandEvent = screen.getByTestId('wh-island-event');
    expect(islandEvent.getAttribute('data-kind')).toBe('streak');
  });
});
