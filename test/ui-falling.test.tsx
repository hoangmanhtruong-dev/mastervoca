// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import { FallingWordsArena } from '@/components/games/falling/FallingWordsArena';
import { soundService } from '@/services/soundService';
import { emptyStats, makeWord } from './helpers';
import type { VocabWord } from '@/types/vocab';

interface MockFallingItem {
  uid: number;
  word: VocabWord;
  text: string;
  x: number;
  y: number;
  w: number;
  h: number;
  speed: number;
  typed: number;
  color: string;
  shake: number;
  errored: boolean;
}

interface MockGameArena {
  falling: MockFallingItem[];
}

vi.mock('@/services/soundService', () => ({
  soundService: {
    playErrorSound: vi.fn(),
    playVictorySound: vi.fn(),
    speakWord: vi.fn(),
    playFeverSound: vi.fn(),
    playShootSound: vi.fn(),
    playHitSound: vi.fn(),
    setSoundEnabled: vi.fn(),
  },
}));

vi.mock('@/services/storageService', () => ({
  StorageService: {
    getDueWordIds: vi.fn(() => []),
    getWordXp: vi.fn(() => 10),
    recordWordSuccess: vi.fn(() => emptyStats()),
    recordWordError: vi.fn(() => emptyStats()),
    getStats: vi.fn(() => emptyStats()),
    saveStats: vi.fn(),
  },
}));

beforeEach(() => {
  localStorage.clear();

  // Mock matchMedia
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });

  // Mock ResizeObserver
  global.ResizeObserver = class {
    observe = vi.fn();
    unobserve = vi.fn();
    disconnect = vi.fn();
  } as unknown as typeof ResizeObserver;

  // Mock requestAnimationFrame
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 1);
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});

  // Mock canvas 2D context
  const mockContext = {
    font: '',
    textBaseline: '',
    textAlign: '',
    globalAlpha: 1,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: '',
    shadowColor: '',
    shadowBlur: 0,
    measureText: vi.fn(() => ({ width: 60 })),
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    createRadialGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    ellipse: vi.fn(),
    setLineDash: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    roundRect: vi.fn(),
    fillText: vi.fn(),
    fillRect: vi.fn(),
    strokeText: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    closePath: vi.fn(),
  };

  HTMLCanvasElement.prototype.getContext = vi.fn().mockReturnValue(mockContext);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const defaultWords = [
  makeWord('w1', 'apple'),
  makeWord('w2', 'banana'),
  makeWord('w3', 'cat'),
  makeWord('w4', 'dog'),
  makeWord('w5', 'elephant'),
  makeWord('w6', 'fish'),
  makeWord('w7', 'grape'),
  makeWord('w8', 'horse'),
  makeWord('w9', 'ice'),
  makeWord('w10', 'jungle'),
];

const renderArena = (props: Partial<React.ComponentProps<typeof FallingWordsArena>> = {}) => {
  const onStatsUpdate = vi.fn();
  const onFinishRound = vi.fn();
  const onExit = vi.fn();

  const utils = render(
    <LocaleProvider>
      <FallingWordsArena
        words={defaultWords}
        stats={emptyStats()}
        onStatsUpdate={onStatsUpdate}
        onFinishRound={onFinishRound}
        onExit={onExit}
        {...props}
      />
    </LocaleProvider>
  );

  return {
    ...utils,
    onStatsUpdate,
    onFinishRound,
    onExit,
  };
};

describe('FallingWordsArena UI (test/ui-falling.test.tsx)', () => {
  it('render không lỗi và hiển thị Dynamic Island thu gọn', () => {
    renderArena();

    const island = screen.getByTestId('fw-island');
    expect(island).toBeDefined();
    expect(island.getAttribute('data-state')).toBe('collapsed');
    expect(island.getAttribute('data-level')).toBe('ok');

    // Không có nút button bên trong island
    expect(island.querySelectorAll('button')).toHaveLength(0);

    // Điểm khởi đầu là 0
    const score = screen.getByTestId('fw-score');
    expect(score.textContent).toBe('0');

    // 3 tim còn nguyên (data-alive="true")
    const livesContainer = screen.getByTestId('island-lives');
    const aliveHearts = livesContainer.querySelectorAll('[data-alive="true"]');
    expect(aliveHearts).toHaveLength(3);
  });

  it('hiển thị đầy đủ các chip thông số kiểu kính với giá trị khởi đầu', () => {
    renderArena();

    // 1. WPM
    const wpmChip = screen.getByTestId('fw-stat-wpm');
    expect(wpmChip.textContent).toContain('0 WPM');

    // 2. Độ chính xác
    const accChip = screen.getByTestId('fw-stat-accuracy');
    expect(accChip.textContent).toContain('100%');

    // 3. Combo tốt nhất
    const comboChip = screen.getByTestId('fw-stat-combo');
    expect(comboChip.textContent).toContain('×0');

    // 4. Đã hạ
    const killedChip = screen.getByTestId('fw-stat-killed');
    expect(killedChip.textContent).toContain('0');
  });

  it('ở chế độ thông thường hiển thị nhãn mốc dạng "Mốc {n}/{total}"', () => {
    renderArena({ endless: false });

    // 10 từ, mỗi mốc 5 từ -> 2 mốc -> "Mốc 1/2"
    expect(screen.getByText('Mốc 1/2')).toBeDefined();
  });

  it('ở chế độ endless hiển thị nhãn "Mốc {n}" không có "/total"', () => {
    renderArena({ endless: true });

    expect(screen.getByText('Mốc 1')).toBeDefined();
    expect(screen.queryByText(/Mốc 1\//)).toBeNull();
  });

  it('ở chế độ listen có nút "Nghe lại" (Headphones)', () => {
    renderArena({ listen: true });

    const listenBtn = screen.getByLabelText('Nghe lại');
    expect(listenBtn).toBeDefined();
  });

  it('click nút Thoát gọi onExit', () => {
    const { onExit } = renderArena();

    const exitBtn = screen.getByLabelText('Thoát');
    fireEvent.click(exitBtn);
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('khi paused=true hiển thị màn tạm dừng phong cách bento', () => {
    const { onExit } = renderArena({ paused: true });

    // Màn tạm dừng có tiêu đề "Tạm dừng"
    expect(screen.getAllByText('Tạm dừng').length).toBeGreaterThanOrEqual(1);

    // Nút thoát trong màn tạm dừng
    const exitButtons = screen.getAllByRole('button', { name: /thoát/i });
    expect(exitButtons.length).toBeGreaterThanOrEqual(1);

    fireEvent.click(exitButtons[exitButtons.length - 1]);
    expect(onExit).toHaveBeenCalled();
  });

  it('chế độ listen: có 2 từ rơi, từ thấp được đọc lặp lại, từ cao chỉ đọc khi tới lượt', () => {
    vi.useFakeTimers();
    vi.clearAllMocks();

    const { container } = renderArena({ listen: true });
    const canvas = container.querySelector('canvas') as HTMLCanvasElement & { __game?: MockGameArena };
    expect(canvas.__game).toBeDefined();
    const g = canvas.__game!;

    const wordLow = makeWord('w1', 'apple');
    const wordHigh = makeWord('w2', 'banana');

    // Giả lập 2 từ đang rơi: wordLow ở toạ độ y = 350 (thấp hơn), wordHigh ở y = 100 (cao hơn)
    g.falling = [
      {
        uid: 1,
        word: wordLow,
        text: 'apple',
        x: 200,
        y: 350,
        w: 100,
        h: 42,
        speed: 25,
        typed: 0,
        color: '#38bdf8',
        shake: 0,
        errored: false,
      },
      {
        uid: 2,
        word: wordHigh,
        text: 'banana',
        x: 400,
        y: 100,
        w: 100,
        h: 42,
        speed: 25,
        typed: 0,
        color: '#a78bfa',
        shake: 0,
        errored: false,
      },
    ];

    // Tick timer lần đầu (250ms) -> từ thấp nhất ('apple') được đọc ngay lập tức
    vi.advanceTimersByTime(250);
    expect(soundService.speakWord).toHaveBeenCalledTimes(1);
    expect(soundService.speakWord).toHaveBeenCalledWith('apple');
    expect(soundService.speakWord).not.toHaveBeenCalledWith('banana');

    // Sau 2000ms nữa (tổng 2250ms < 3500ms): vẫn chưa lặp lại
    vi.advanceTimersByTime(2000);
    expect(soundService.speakWord).toHaveBeenCalledTimes(1);

    // Sau thêm 1500ms (tổng >= 3500ms): từ thấp nhất ('apple') được lặp lại
    vi.advanceTimersByTime(1500);
    expect(soundService.speakWord).toHaveBeenCalledTimes(2);
    expect(soundService.speakWord).toHaveBeenLastCalledWith('apple');
    expect(soundService.speakWord).not.toHaveBeenCalledWith('banana');

    // Người chơi bắn trúng từ thấp nhất ('apple')
    fireEvent.keyDown(window, { key: 'a' });
    fireEvent.keyDown(window, { key: 'p' });
    fireEvent.keyDown(window, { key: 'p' });
    fireEvent.keyDown(window, { key: 'l' });
    fireEvent.keyDown(window, { key: 'e' });

    // Lúc này 'apple' đã bị bắn trúng, từ 'banana' trở thành từ thấp nhất và được phát âm ngay lập tức
    expect(soundService.speakWord).toHaveBeenCalledWith('banana');
    const bananaCallCount = vi.mocked(soundService.speakWord).mock.calls.filter((c) => c[0] === 'banana').length;
    expect(bananaCallCount).toBe(1);

    // Sau ~3.5s (3500ms): từ 'banana' tiếp tục được lặp lại
    vi.advanceTimersByTime(3500);
    const bananaRepeatCount = vi.mocked(soundService.speakWord).mock.calls.filter((c) => c[0] === 'banana').length;
    expect(bananaRepeatCount).toBe(2);

    vi.useRealTimers();
  });

  it('ở chế độ listen phím Tab phát lại đúng từ mục tiêu âm thanh (từ thấp nhất)', () => {
    vi.clearAllMocks();
    const { container } = renderArena({ listen: true });
    const canvas = container.querySelector('canvas') as HTMLCanvasElement & { __game?: MockGameArena };
    const g = canvas.__game!;

    const wordLow = makeWord('w1', 'cat');
    const wordHigh = makeWord('w2', 'dog');

    g.falling = [
      {
        uid: 10,
        word: wordLow,
        text: 'cat',
        x: 200,
        y: 400,
        w: 100,
        h: 42,
        speed: 25,
        typed: 0,
        color: '#38bdf8',
        shake: 0,
        errored: false,
      },
      {
        uid: 11,
        word: wordHigh,
        text: 'dog',
        x: 400,
        y: 80,
        w: 100,
        h: 42,
        speed: 25,
        typed: 0,
        color: '#a78bfa',
        shake: 0,
        errored: false,
      },
    ];

    // Bấm phím Tab -> phát âm đúng từ thấp nhất 'cat'
    fireEvent.keyDown(window, { key: 'Tab' });
    expect(soundService.speakWord).toHaveBeenCalledWith('cat');
    expect(soundService.speakWord).not.toHaveBeenCalledWith('dog');
  });

  it('ở chế độ listen khi paused=true thì không phát âm lặp lại', () => {
    vi.useFakeTimers();
    vi.clearAllMocks();

    const { container } = renderArena({ listen: true, paused: true });
    const canvas = container.querySelector('canvas') as HTMLCanvasElement & { __game?: MockGameArena };
    const g = canvas.__game!;

    g.falling = [
      {
        uid: 20,
        word: makeWord('w1', 'sun'),
        text: 'sun',
        x: 200,
        y: 300,
        w: 100,
        h: 42,
        speed: 25,
        typed: 0,
        color: '#38bdf8',
        shake: 0,
        errored: false,
      },
    ];

    vi.advanceTimersByTime(5000);
    expect(soundService.speakWord).not.toHaveBeenCalled();

    vi.useRealTimers();
  });
});
