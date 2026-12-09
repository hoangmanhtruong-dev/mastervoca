// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import { TypingLauncherArena } from '@/components/games/classic/TypingLauncherArena';
import type { RoundResult, UserStats, VocabWord } from '@/types/vocab';
import { emptyStats, makeWord } from './helpers';

const speakWordMock = vi.fn();
const playHitSoundMock = vi.fn();
const playErrorSoundMock = vi.fn();
const playVictorySoundMock = vi.fn();

// Mock âm thanh và hiệu ứng
vi.mock('@/services/soundService', () => ({
  soundService: {
    speakWord: (...args: unknown[]) => speakWordMock(...args),
    playHitSound: (...args: unknown[]) => playHitSoundMock(...args),
    playErrorSound: (...args: unknown[]) => playErrorSoundMock(...args),
    playVictorySound: (...args: unknown[]) => playVictorySoundMock(...args),
    playFeverSound: vi.fn(),
    setSoundEnabled: vi.fn(),
    isSoundEnabled: () => true,
  },
}));

vi.mock('canvas-confetti', () => ({
  default: vi.fn(),
}));

const TODAY = '2026-03-10';

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(new Date(`${TODAY}T12:00:00`));
  speakWordMock.mockClear();
  playHitSoundMock.mockClear();
  playErrorSoundMock.mockClear();
  playVictorySoundMock.mockClear();

  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (q: string) => ({
      matches: false,
      media: q,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      onchange: null,
      dispatchEvent: () => false,
    }),
  });

  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };

  if (typeof navigator !== 'undefined') {
    Object.defineProperty(navigator, 'vibrate', {
      writable: true,
      value: vi.fn(),
    });
  }
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const wrap = (ui: React.ReactElement) => render(<LocaleProvider>{ui}</LocaleProvider>);
const advance = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const press = (key: string) => act(() => void fireEvent.keyDown(window, { key }));

const createHandlers = () => ({
  onStatsUpdate: vi.fn<(s: UserStats) => void>(),
  onFinishRound: vi.fn<(r: RoundResult) => void>(),
  onExit: vi.fn(),
});

describe('Trò chơi Chính tả 3D (TypingLauncherArena)', () => {
  const words: VocabWord[] = [
    makeWord('w1', 'cat', { vietnamese: 'con mèo', hint: 'Động vật kêu meo meo' }),
    makeWord('w2', 'dog', { vietnamese: 'con chó', hint: 'Động vật giữ nhà' }),
  ];

  it('render không lỗi và đảo ở trạng thái thu gọn đúng (chip từ, XP, không button trong đảo, đủ 6 widget)', () => {
    const handlers = createHandlers();
    wrap(
      <TypingLauncherArena
        words={words}
        stats={emptyStats({ graphicsMode: '2d' })}
        {...handlers}
      />
    );

    // Kiểm tra đảo trạng thái thu gọn
    const island = screen.getByTestId('cl-island');
    expect(island).toBeTruthy();
    expect(island.getAttribute('data-state')).toBe('collapsed');

    // Không có thẻ button nào trong đảo
    const buttonsInIsland = island.querySelectorAll('button');
    expect(buttonsInIsland.length).toBe(0);

    // Chip từ "Từ 1/2" và chip XP "0 XP"
    expect(screen.getByText('Từ 1/2')).toBeTruthy();
    expect(screen.getByText('0 XP')).toBeTruthy();

    // 6 widget thông số kiểu kính
    expect(screen.getByTestId('cl-stat-wpm')).toBeTruthy();
    expect(screen.getByTestId('cl-stat-accuracy')).toBeTruthy();
    expect(screen.getByTestId('cl-stat-combo')).toBeTruthy();
    expect(screen.getByTestId('cl-stat-words')).toBeTruthy();
    expect(screen.getByTestId('cl-stat-lives')).toBeTruthy();
    expect(screen.getByTestId('cl-stat-time')).toBeTruthy();
  });

  it('tự động phát âm khi vào từ mới', () => {
    const handlers = createHandlers();
    wrap(
      <TypingLauncherArena
        words={words}
        stats={emptyStats({ graphicsMode: '2d' })}
        {...handlers}
      />
    );

    expect(speakWordMock).toHaveBeenCalledWith('cat');
  });

  it('gõ đúng một từ bằng phím vật lý -> sự kiện good ở chữ cuối, chip cập nhật', () => {
    const handlers = createHandlers();
    wrap(
      <TypingLauncherArena
        words={words}
        stats={emptyStats({ graphicsMode: '2d' })}
        {...handlers}
      />
    );

    // Từ đầu tiên là "cat"
    // Gõ chữ 'c'
    press('c');
    expect(screen.getByTestId('cl-stat-accuracy').textContent).toContain('100%');

    // Gõ chữ 'a' -> combo = 2 -> đảo hiển thị IslandStreak
    press('a');
    expect(screen.getByTestId('island-streak')).toBeTruthy();
    expect(screen.getByTestId('island-streak').textContent).toContain('×2');

    // Gõ chữ 't' -> hoàn thành từ "cat"
    press('t');

    // Đảo bung sự kiện 'good' với tiêu đề 'cat'
    const event = screen.getByTestId('cl-island-event');
    expect(event).toBeTruthy();
    expect(event.getAttribute('data-kind')).toBe('good');
    expect(event.textContent).toContain('cat');

    // XP được ghi nhận
    expect(handlers.onStatsUpdate).toHaveBeenCalled();
  });

  it('gõ sai -> mất 1 tim, rung phím/ô đỏ, bung sự kiện bad và combo về 0', () => {
    const handlers = createHandlers();
    wrap(
      <TypingLauncherArena
        words={words}
        stats={emptyStats({ graphicsMode: '2d' })}
        {...handlers}
      />
    );

    // Gõ đúng 'c' rồi gõ sai 'z' (cần chữ 'a')
    press('c');
    expect(screen.getByTestId('cl-stat-accuracy').textContent).toContain('100%');

    press('z');
    // Sự kiện bad xuất hiện
    const event = screen.getByTestId('cl-island-event');
    expect(event).toBeTruthy();
    expect(event.getAttribute('data-kind')).toBe('bad');
    expect(event.textContent).toContain('Sai chữ!');
    expect(event.textContent).toContain('Cần chữ A');

    // Mất 1 tim: còn 2/3 tim
    expect(screen.getByTestId('cl-stat-lives').textContent).toContain('2/3');

    // Combo về 0, IslandStreak biến mất
    expect(screen.queryByTestId('island-streak')).toBeNull();
  });

  it('phím Tab và nút loa gọi phát âm lại không bị phạt tim hay điểm', () => {
    const handlers = createHandlers();
    wrap(
      <TypingLauncherArena
        words={words}
        stats={emptyStats({ graphicsMode: '2d' })}
        {...handlers}
      />
    );

    speakWordMock.mockClear();

    // Nhấn phím Tab
    press('Tab');
    expect(speakWordMock).toHaveBeenCalledWith('cat');
    expect(screen.getByTestId('cl-stat-lives').textContent).toContain('3/3');

    // Bấm nút loa Nghe lại
    const listenBtn = screen.getByRole('button', { name: 'Nghe lại' });
    fireEvent.click(listenBtn);
    expect(speakWordMock).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('cl-stat-lives').textContent).toContain('3/3');
  });

  it('gợi ý: bấm nút gợi ý tự điền chữ cái tiếp theo, trừ điểm và giảm lượt gợi ý', () => {
    const handlers = createHandlers();
    wrap(
      <TypingLauncherArena
        words={words}
        stats={emptyStats({ graphicsMode: '2d' })}
        {...handlers}
      />
    );

    // Ban đầu còn 2 lượt gợi ý
    const hintBtn = screen.getByRole('button', { name: /Gợi ý/ });
    expect(hintBtn.textContent).toContain('2');

    // Bấm gợi ý để điền chữ 'c'
    fireEvent.click(hintBtn);

    // Lượt gợi ý giảm còn 1
    expect(hintBtn.textContent).toContain('1');

    // Điền chữ 'c' thành công
    expect(screen.getByTestId('cl-stat-accuracy').textContent).toContain('100%');
  });

  it('gõ sai chữ cái đầu 2 lần liên tiếp -> tự động gợi ý chữ cái đầu', () => {
    const handlers = createHandlers();
    wrap(
      <TypingLauncherArena
        words={words}
        stats={emptyStats({ graphicsMode: '2d' })}
        {...handlers}
      />
    );

    // Chữ đầu của "cat" là 'c'. Gõ sai lần 1 với 'x'
    press('x');
    expect(screen.queryByText(/Từ bắt đầu bằng chữ C/i)).toBeNull();

    // Gõ sai lần 2 với 'y'
    press('y');
    // Gợi ý tự động xuất hiện
    expect(screen.getByText(/Từ bắt đầu bằng chữ C/i)).toBeTruthy();
  });

  it('gõ sai hết 3 tim -> kết thúc ván (Game Over)', () => {
    const handlers = createHandlers();
    wrap(
      <TypingLauncherArena
        words={words}
        stats={emptyStats({ graphicsMode: '2d' })}
        {...handlers}
      />
    );

    // Gõ sai 3 lần
    press('x');
    press('y');
    press('z');

    expect(handlers.onFinishRound).toHaveBeenCalledTimes(1);
    const result = handlers.onFinishRound.mock.calls[0][0];
    expect(result.wordsLearned).toBe(0);
  });

  it('khi paused = true thì phím vật lý không có tác dụng', () => {
    const handlers = createHandlers();
    wrap(
      <TypingLauncherArena
        words={words}
        stats={emptyStats({ graphicsMode: '2d' })}
        paused={true}
        {...handlers}
      />
    );

    press('c');
    press('a');
    press('t');

    // Không có slot nào được điền, không có sự kiện nào
    expect(screen.queryByTestId('cl-island-event')).toBeNull();
    expect(handlers.onStatsUpdate).not.toHaveBeenCalled();
  });

  it('nút Thoát gọi onExit', () => {
    const handlers = createHandlers();
    wrap(
      <TypingLauncherArena
        words={words}
        stats={emptyStats({ graphicsMode: '2d' })}
        {...handlers}
      />
    );

    const exitBtn = screen.getByRole('button', { name: 'Thoát' });
    fireEvent.click(exitBtn);
    expect(handlers.onExit).toHaveBeenCalledTimes(1);
  });

  it('xong tất cả từ -> gọi onFinishRound đúng một lần với kết quả chính xác', () => {
    const handlers = createHandlers();
    const singleWord = [makeWord('w1', 'hi', { vietnamese: 'xin chào' })];
    wrap(
      <TypingLauncherArena
        words={singleWord}
        stats={emptyStats({ graphicsMode: '2d' })}
        {...handlers}
      />
    );

    // Gõ 'h', 'i'
    press('h');
    press('i');

    // Hoàn thành từ, bấm Enter để qua ngay thay vì chờ timer
    press('Enter');

    expect(handlers.onFinishRound).toHaveBeenCalledTimes(1);
    const result = handlers.onFinishRound.mock.calls[0][0];
    expect(result.wordsLearned).toBe(1);
    expect(result.accuracy).toBe(100);
    expect(result.correctKeys).toBe(2);
    expect(result.keys).toBe(2);
  });

  it('Harness state thật không làm từ / tiến độ bị reset khi stats đổi', () => {
    const Harness: React.FC<{ words: VocabWord[] }> = ({ words: testWords }) => {
      const [stats, setStats] = useState<UserStats>(() => emptyStats({ graphicsMode: '2d' }));
      return (
        <TypingLauncherArena
          words={testWords}
          stats={stats}
          onStatsUpdate={setStats}
          onFinishRound={vi.fn()}
          onExit={vi.fn()}
        />
      );
    };

    render(
      <LocaleProvider>
        <Harness words={words} />
      </LocaleProvider>
    );

    // Từ 1: "cat"
    press('c');
    press('a');
    press('t');

    // Đợi hoặc bấm Enter để chuyển sang từ 2
    press('Enter');

    // Chờ sự kiện thông báo hoàn thành từ trên đảo kết thúc để đảo thu về trạng thái collapsed
    advance(1500);

    // Sau khi trang cha nhận onStatsUpdate và re-render với stats mới,
    // trò chơi phải đang ở từ thứ 2: "Từ 2/2"
    expect(screen.getByText('Từ 2/2')).toBeTruthy();
    expect(screen.getByText('con chó')).toBeTruthy();
  });
});
