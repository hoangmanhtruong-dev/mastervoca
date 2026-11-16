// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import LaneRunnerGame from '@/components/LaneRunnerGame';
import type { RoundResult, UserStats, VocabWord } from '@/types/vocab';
import { emptyStats, makeWord } from './helpers';

vi.mock('@/services/soundService', () => ({
  soundService: {
    speakWord: vi.fn(),
    playVictorySound: vi.fn(),
    playErrorSound: vi.fn(),
    playShootSound: vi.fn(),
    playHitSound: vi.fn(),
  },
}));

const TODAY = '2026-03-10';

let rafCallback: FrameRequestCallback | null = null;
let rafId = 0;

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(new Date(`${TODAY}T12:00:00`));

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

  // Mock rAF có thể điều khiển theo bước
  rafCallback = null;
  rafId = 0;
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
    rafCallback = cb;
    return ++rafId;
  });
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {
    rafCallback = null;
  });

  // Mock Canvas 2D Context
  const mockContext = {
    font: '',
    textBaseline: '',
    textAlign: '',
    globalAlpha: 1,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    shadowColor: '',
    shadowBlur: 0,
    measureText: vi.fn(() => ({ width: 60 })),
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    createRadialGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    ellipse: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    roundRect: vi.fn(),
    fillText: vi.fn(),
    fillRect: vi.fn(),
    translate: vi.fn(),
    closePath: vi.fn(),
  };

  HTMLCanvasElement.prototype.getContext = vi.fn().mockReturnValue(mockContext);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const wrap = (ui: React.ReactElement) => render(<LocaleProvider>{ui}</LocaleProvider>);
const advance = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const press = (key: string) => act(() => void fireEvent.keyDown(window, { key }));

const stepFrame = (now = performance.now()) => {
  if (rafCallback) {
    const cb = rafCallback;
    rafCallback = null;
    act(() => {
      cb(now);
    });
  }
};

describe('Giao diện Chạy đường đua (LaneRunnerGame UI)', () => {
  const words: VocabWord[] = [
    makeWord('w1', 'apple', { vietnamese: 'quả táo' }),
    makeWord('w2', 'banana', { vietnamese: 'quả chuối' }),
    makeWord('w3', 'cat', { vietnamese: 'con mèo' }),
    makeWord('w4', 'dog', { vietnamese: 'con chó' }),
  ];

  /** Harness giữ useState<UserStats> thật */
  const Harness: React.FC<{
    words: VocabWord[];
    paused?: boolean;
    onFinishRound?: (result: RoundResult) => void;
    onExit?: () => void;
  }> = ({ words: wList, paused = false, onFinishRound = vi.fn(), onExit = vi.fn() }) => {
    const [stats, setStats] = useState<UserStats>(() => emptyStats());
    return (
      <LaneRunnerGame
        words={wList}
        stats={stats}
        paused={paused}
        onStatsUpdate={setStats}
        onFinishRound={onFinishRound}
        onExit={onExit}
      />
    );
  };

  /** Harness mô phỏng trang cha thật: MỖI LẦN render tạo một onFinishRound và onStatsUpdate MỚI */
  const FlappingHarness: React.FC<{
    words: VocabWord[];
    onFinishRound?: (result: RoundResult) => void;
  }> = ({ words: wList, onFinishRound = vi.fn() }) => {
    const [stats, setStats] = useState<UserStats>(() => emptyStats());
    return (
      <LaneRunnerGame
        words={wList}
        stats={stats}
        onStatsUpdate={(s) => setStats(s)}
        onFinishRound={(r) => onFinishRound(r)}
        onExit={vi.fn()}
      />
    );
  };

  it('render không lỗi và hiển thị Dynamic Island thu gọn đúng với tim, chip cổng, điểm và không có button', () => {
    wrap(<Harness words={words} />);

    const island = screen.getByTestId('lr-island');
    expect(island).toBeDefined();
    expect(island.getAttribute('data-state')).toBe('collapsed');
    expect(island.getAttribute('data-level')).toBe('ok');

    // Không có button nào nằm trong đảo
    expect(island.querySelectorAll('button')).toHaveLength(0);

    // Điểm ban đầu là 0
    expect(screen.getByTestId('lr-score').textContent).toBe('0');

    // Chip cổng hiển thị Cổng 1/4
    expect(island.textContent).toContain('Cổng 1/4');

    // Đủ 3 tim trong đảo
    const hearts = island.querySelectorAll('svg');
    expect(hearts.length).toBeGreaterThanOrEqual(3);
  });

  it('hiển thị đúng 6 widget thông số bento khởi đầu', () => {
    wrap(<Harness words={words} />);

    // 1. Cổng đã qua (0 / 4)
    const gatesStat = screen.getByTestId('lr-stat-gates');
    expect(gatesStat.textContent).toContain('Cổng đã qua');
    expect(gatesStat.textContent).toContain('0 / 4');

    // 2. Mạng (3 tim)
    const livesStat = screen.getByTestId('lr-stat-lives');
    expect(livesStat.textContent).toContain('Mạng');
    expect(livesStat.textContent).toContain('3');

    // 3. Chính xác (0%)
    const accStat = screen.getByTestId('lr-stat-accuracy');
    expect(accStat.textContent).toContain('Chính xác');
    expect(accStat.textContent).toContain('0%');

    // 4. Chuỗi (0, tốt nhất 0)
    const streakStat = screen.getByTestId('lr-stat-streak');
    expect(streakStat.textContent).toContain('Chuỗi');
    expect(streakStat.textContent).toContain('0');
    expect(streakStat.textContent).toContain('Tốt nhất ×0');

    // 5. XP (+0)
    const xpStat = screen.getByTestId('lr-stat-xp');
    expect(xpStat.textContent).toContain('XP');
    expect(xpStat.textContent).toContain('+0');

    // 6. Tốc độ (6.5s)
    const speedStat = screen.getByTestId('lr-stat-speed');
    expect(speedStat.textContent).toContain('Tốc độ');
    expect(speedStat.textContent).toContain('6.5s');
  });

  it('bắt đầu trò chơi khi bấm nút Bắt đầu hoặc phím Enter', () => {
    wrap(<Harness words={words} />);

    const startBtn = screen.getByTestId('lr-btn-start');
    expect(startBtn.textContent).toContain('Bắt đầu');

    // Nhấn Bắt đầu
    fireEvent.click(startBtn);

    // Màn chờ bắt đầu biến mất, các nút điều khiển xuất hiện
    expect(screen.queryByTestId('lr-btn-start')).toBeNull();
    expect(screen.getByTestId('lr-btn-slow')).toBeDefined();
    expect(screen.getByTestId('lr-btn-peek')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Sang trái' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Sang phải' })).toBeDefined();

    // Thanh khoảng cách cổng xuất hiện và có vai trò progressbar duy nhất
    const progressBars = screen.getAllByRole('progressbar');
    expect(progressBars).toHaveLength(1);
    expect(progressBars[0].getAttribute('aria-label')).toBe('Khoảng cách cổng');
  });

  it('nút trợ giúp Làm chậm (S): phím S và nút click giảm lượt 2 → 1 → 0, hết lượt thì khoá', () => {
    wrap(<Harness words={words} />);
    press('Enter'); // Bắt đầu

    const slowBtn = screen.getByTestId('lr-btn-slow');
    expect(slowBtn.textContent).toContain('2');
    expect(slowBtn.hasAttribute('disabled')).toBe(false);

    // Bấm nút làm chậm lần 1
    fireEvent.click(slowBtn);
    expect(slowBtn.textContent).toContain('1');

    // Đảo kích hoạt sự kiện info
    const ev = screen.getByTestId('lr-island-event');
    expect(ev.getAttribute('data-kind')).toBe('info');
    expect(ev.textContent).toContain('Làm chậm cổng!');

    advance(1500); // Chờ đảo thu về

    // Bấm phím 's' lần 2
    press('s');
    expect(slowBtn.textContent).toContain('0');
    expect(slowBtn.hasAttribute('disabled')).toBe(true);

    // Bấm tiếp khi hết lượt: không giảm thêm, vẫn bị khoá
    press('s');
    expect(slowBtn.textContent).toContain('0');
    expect(slowBtn.hasAttribute('disabled')).toBe(true);
  });

  it('nút trợ giúp Hé lộ (H): phím H giảm lượt 1 → 0, làm sáng làn đúng và khoá khi hết lượt', () => {
    wrap(<Harness words={words} />);
    press('Enter'); // Bắt đầu

    const peekBtn = screen.getByTestId('lr-btn-peek');
    expect(peekBtn.textContent).toContain('1');
    expect(peekBtn.hasAttribute('disabled')).toBe(false);

    // Bấm phím 'h'
    press('h');
    expect(peekBtn.textContent).toContain('0');
    expect(peekBtn.hasAttribute('disabled')).toBe(true);

    // Đảo kích hoạt sự kiện info
    const ev = screen.getByTestId('lr-island-event');
    expect(ev.getAttribute('data-kind')).toBe('info');
    expect(ev.textContent).toContain('Hé lộ làn đúng!');

    // Có ít nhất 1 làn nhận class lr-lane-peek
    const peekedLane = document.querySelector('.lr-lane-peek');
    expect(peekedLane).not.toBeNull();

    // Hết lượt, bấm tiếp không có tác dụng
    press('h');
    expect(peekBtn.textContent).toContain('0');
    expect(peekBtn.hasAttribute('disabled')).toBe(true);
  });

  it('chuyển làn bằng phím mũi tên, A/D, nút Sang trái/phải và chạm vào làn', () => {
    wrap(<Harness words={words} />);
    press('Enter'); // Bắt đầu

    // Làn ban đầu là làn 1 (ở giữa)
    expect(screen.getByTestId('lr-lane-1').className).toContain('lr-lane-active');

    // Phím sang trái
    press('ArrowLeft');
    expect(screen.getByTestId('lr-lane-0').className).toContain('lr-lane-active');

    // Phím D sang phải
    press('d');
    expect(screen.getByTestId('lr-lane-1').className).toContain('lr-lane-active');

    // Chạm trực tiếp vào làn 2
    fireEvent.click(screen.getByTestId('lr-lane-2'));
    expect(screen.getByTestId('lr-lane-2').className).toContain('lr-lane-active');

    // Bấm nút "Sang trái"
    fireEvent.click(screen.getByRole('button', { name: 'Sang trái' }));
    expect(screen.getByTestId('lr-lane-1').className).toContain('lr-lane-active');
  });

  it('nút Thoát: gọi onExit khi được bấm', () => {
    const onExit = vi.fn();
    wrap(<Harness words={words} onExit={onExit} />);

    const exitBtn = screen.getByRole('button', { name: 'Thoát' });
    fireEvent.click(exitBtn);
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('trạng thái paused: hiển thị màn tạm dừng và không nhận phím di chuyển hay trợ giúp', () => {
    const { rerender } = wrap(<Harness words={words} paused={false} />);
    press('Enter'); // Bắt đầu

    // Làn đang là 1
    expect(screen.getByTestId('lr-lane-1').className).toContain('lr-lane-active');

    // Chuyển sang paused
    rerender(
      <LocaleProvider>
        <Harness words={words} paused={true} />
      </LocaleProvider>
    );

    // Màn tạm dừng hiển thị
    expect(screen.getByText('Trò chơi đang tạm dừng')).toBeDefined();

    // Nhấn phím bị bỏ qua
    press('ArrowLeft');
    expect(screen.getByTestId('lr-lane-1').className).toContain('lr-lane-active');

    press('s');
    expect(screen.getByTestId('lr-btn-slow').textContent).toContain('2');
  });

  it('hồi quy FlappingHarness: callback đổi định danh mỗi render không làm đứng game', () => {
    const onFinish = vi.fn();
    wrap(<FlappingHarness words={words} onFinishRound={onFinish} />);

    press('Enter'); // Bắt đầu

    // Thực hiện thao tác đổi làn nhiều lần (mỗi lần trigger render lại và đổi định danh hàm)
    press('ArrowLeft');
    press('ArrowRight');
    press('s');

    expect(screen.getByTestId('lr-btn-slow').textContent).toContain('1');
    expect(onFinish).not.toHaveBeenCalled();

    // Game loop vẫn chạy một nhịp bình thường
    stepFrame();
    expect(onFinish).not.toHaveBeenCalled();
  });
});
