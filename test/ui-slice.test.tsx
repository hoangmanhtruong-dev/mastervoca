// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import SliceGame from '@/components/games/slice/SliceGame';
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

const TODAY = '2026-03-10';

let mockContext: {
  font: string;
  textBaseline: string;
  textAlign: string;
  globalAlpha: number;
  fillStyle: string | object;
  strokeStyle: string | object;
  lineWidth: number;
  lineCap: string;
  shadowColor: string;
  shadowBlur: number;
  measureText: ReturnType<typeof vi.fn>;
  setTransform: ReturnType<typeof vi.fn>;
  clearRect: ReturnType<typeof vi.fn>;
  createRadialGradient: ReturnType<typeof vi.fn>;
  createLinearGradient: ReturnType<typeof vi.fn>;
  save: ReturnType<typeof vi.fn>;
  restore: ReturnType<typeof vi.fn>;
  beginPath: ReturnType<typeof vi.fn>;
  arc: ReturnType<typeof vi.fn>;
  fill: ReturnType<typeof vi.fn>;
  stroke: ReturnType<typeof vi.fn>;
  ellipse: ReturnType<typeof vi.fn>;
  setLineDash: ReturnType<typeof vi.fn>;
  moveTo: ReturnType<typeof vi.fn>;
  lineTo: ReturnType<typeof vi.fn>;
  roundRect: ReturnType<typeof vi.fn>;
  fillText: ReturnType<typeof vi.fn>;
  fillRect: ReturnType<typeof vi.fn>;
  strokeText: ReturnType<typeof vi.fn>;
  translate: ReturnType<typeof vi.fn>;
  rotate: ReturnType<typeof vi.fn>;
  closePath: ReturnType<typeof vi.fn>;
  clip: ReturnType<typeof vi.fn>;
  rect: ReturnType<typeof vi.fn>;
};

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

  // Mock dimensions on HTML elements so useGameLoop has non-zero size
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, value: 800 });
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, value: 600 });

  // Mock requestAnimationFrame using setTimeout để fake timers điều khiển được
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
    return setTimeout(() => cb(performance.now()), 16) as unknown as number;
  });
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
    clearTimeout(id as unknown as ReturnType<typeof setTimeout>);
  });

  // Mock Canvas 2D context
  mockContext = {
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
    clip: vi.fn(),
    rect: vi.fn(),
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

/**
 * Harness chuẩn: có state thật (useState<UserStats> + onStatsUpdate={setStats}),
 * và MỖI LẦN render tạo hàm callback mới để bắt lỗi phụ thuộc định danh callback từ cha.
 */
const Harness: React.FC<{
  words: VocabWord[];
  paused?: boolean;
  onFinishRound?: (result: RoundResult) => void;
  onExit?: () => void;
}> = ({ words: wList, paused = false, onFinishRound = vi.fn(), onExit = vi.fn() }) => {
  const [stats, setStats] = useState<UserStats>(() => emptyStats());
  return (
    <SliceGame
      words={wList}
      stats={stats}
      paused={paused}
      onStatsUpdate={(s) => setStats(s)}
      onFinishRound={(r) => onFinishRound(r)}
      onExit={() => onExit()}
    />
  );
};

describe('Giao diện Chém chữ (SliceGame UI)', () => {
  const testWords: VocabWord[] = [
    makeWord('w1', 'apple', { vietnamese: 'quả táo' }),
    makeWord('w2', 'banana', { vietnamese: 'quả chuối' }),
    makeWord('w3', 'cat', { vietnamese: 'con mèo' }),
    makeWord('w4', 'dog', { vietnamese: 'con chó' }),
  ];

  it('render khởi đầu: Dynamic Island thu gọn đúng (3 tim, chip câu 1/n, điểm 0, không có button bên trong đảo)', () => {
    wrap(<Harness words={testWords} />);

    const island = screen.getByTestId('sl-island');
    expect(island.getAttribute('data-state')).toBe('collapsed');
    expect(island.getAttribute('data-level')).toBe('ok');

    // Không có thẻ button bên trong đảo
    expect(island.querySelectorAll('button')).toHaveLength(0);

    // Điểm khởi đầu 0
    expect(screen.getByTestId('sl-score').textContent).toBe('0');

    // 3 tim đầy đủ
    const livesContainer = screen.getByTestId('island-lives');
    const aliveHearts = livesContainer.querySelectorAll('[data-alive="true"]');
    expect(aliveHearts).toHaveLength(3);

    // Chip câu hỏi
    expect(island.textContent).toContain('Câu 1/4');

    // Toàn trang chỉ có TỐI ĐA 1 phần tử role="progressbar" (Tiến độ câu hỏi)
    const progressBars = screen.getAllByRole('progressbar');
    expect(progressBars).toHaveLength(1);
    expect(progressBars[0].getAttribute('aria-label')).toBe('Tiến độ câu hỏi');
  });

  it('hiển thị đầy đủ 6 widget thông số bento khởi đầu với tiền tố sl-stat-*', () => {
    wrap(<Harness words={testWords} />);

    // 1. sl-stat-sliced ("Đã chém đúng" 0 / 4)
    const sliced = screen.getByTestId('sl-stat-sliced');
    expect(sliced.textContent).toContain('Đã chém đúng');
    expect(sliced.textContent).toContain('0 / 4');

    // 2. sl-stat-lives (số + tim)
    const livesWidget = screen.getByTestId('sl-stat-lives');
    expect(livesWidget.textContent).toContain('Số tim');
    expect(livesWidget.textContent).toContain('3');

    // 3. sl-stat-accuracy (vòng tròn %: 100%)
    const accuracy = screen.getByTestId('sl-stat-accuracy');
    expect(accuracy.textContent).toContain('Chính xác');
    expect(accuracy.textContent).toContain('100%');

    // 4. sl-stat-streak (chuỗi 0 + Tốt nhất ×0)
    const streak = screen.getByTestId('sl-stat-streak');
    expect(streak.textContent).toContain('Chuỗi');
    expect(streak.textContent).toContain('0');
    expect(streak.textContent).toContain('Tốt nhất ×0');

    // 5. sl-stat-xp (+0 XP)
    const xp = screen.getByTestId('sl-stat-xp');
    expect(xp.textContent).toContain('XP');
    expect(xp.textContent).toContain('+0');

    // 6. sl-stat-slow (Làm chậm: Còn 2/2)
    const slow = screen.getByTestId('sl-stat-slow');
    expect(slow.textContent).toContain('Làm chậm');
    expect(slow.textContent).toContain('Còn 2/2');
  });

  it('bấm Bắt đầu (hoặc Enter) khởi động màn chơi và hiển thị thẻ bento câu hỏi', () => {
    wrap(<Harness words={testWords} />);

    // Màn giới thiệu trước khi bắt đầu
    expect(screen.getByText('Chém chữ')).toBeTruthy();
    const startBtn = screen.getByRole('button', { name: /bắt đầu/i });
    fireEvent.click(startBtn);

    // Màn bắt đầu ẩn đi, thẻ câu hỏi nổi xuất hiện
    expect(screen.queryByText('Các từ bay lên như trái cây.')).toBeNull();
    const questionCard = document.querySelector('[aria-live="polite"]');
    expect(questionCard).toBeTruthy();
    expect(questionCard?.textContent).toContain('Câu 1/4');
  });

  it('tính năng Làm chậm (nút pill, phím S, 2 -> 1 -> 0, khoá khi hết lượt, timeScale 0.5 trong 4s)', () => {
    wrap(<Harness words={testWords} />);
    press('Enter'); // Bắt đầu game

    const slowWidget = screen.getByTestId('sl-stat-slow');
    const slowBtn = screen.getByRole('button', { name: /làm chậm/i });

    // Lần 1: click nút Làm chậm
    fireEvent.click(slowBtn);
    expect(slowWidget.textContent).toContain('Còn 1/2');

    // Đảo thông báo sự kiện info
    const event = screen.getByTestId('sl-island-event');
    expect(event.getAttribute('data-kind')).toBe('info');
    expect(event.textContent).toContain('Làm chậm thời gian!');

    // Khung có viền xanh sl-slow-active
    const stage = document.querySelector('.sl-slow-active');
    expect(stage).toBeTruthy();

    // Để sự kiện đảo thu về
    advance(1500);

    // Lần 2: bấm phím S
    press('s');
    expect(slowWidget.textContent).toContain('Còn 0/2');

    // Nút làm chậm bị vô hiệu hoá khi hết lượt
    expect((slowBtn as HTMLButtonElement).disabled).toBe(true);

    // Bấm tiếp phím S hoặc click nút không trừ tiếp (chặn trần)
    press('s');
    fireEvent.click(slowBtn);
    expect(slowWidget.textContent).toContain('Còn 0/2');

    // Sau 4 giây, hiệu ứng làm chậm kết thúc, viền xanh mất đi
    advance(4100);
    expect(document.querySelector('.sl-slow-active')).toBeNull();
  });

  it('khi paused=true hiển thị màn tạm dừng và phím tắt bị chặn', () => {
    wrap(<Harness words={testWords} paused={true} />);

    expect(screen.getAllByText('Tạm dừng').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Trò chơi đang tạm dừng')).toBeTruthy();

    // Bấm Enter không bắt đầu game khi đang paused
    press('Enter');
    expect(screen.getByText('Chém chữ')).toBeTruthy();
  });

  it('bấm nút Thoát gọi onExit', () => {
    const onExitSpy = vi.fn();
    wrap(<Harness words={testWords} onExit={onExitSpy} />);

    const exitBtn = screen.getByRole('button', { name: /thoát/i });
    fireEvent.click(exitBtn);
    expect(onExitSpy).toHaveBeenCalledTimes(1);
  });

  it('mô phỏng chém đúng bằng phím 1-4: đảo báo good, điểm tăng, widget cập nhật', () => {
    wrap(<Harness words={testWords} />);
    press('Enter');

    // Xác định từ đang hỏi từ thẻ câu hỏi hiển thị trên giao diện
    const questionCard = document.querySelector('[aria-live="polite"]');
    const cardText = questionCard?.textContent ?? '';
    const currentWord = testWords.find((w) => cardText.includes(w.vietnamese ?? '')) ?? testWords[0];

    // Chờ quả mang từ đúng xuất hiện trên canvas và lấy phím 1-4 tương ứng
    let correctKey = '';
    for (let step = 0; step < 10; step++) {
      advance(200);
      const calls = mockContext.fillText.mock.calls;
      for (let i = calls.length - 2; i >= 0; i--) {
        if (calls[i][0] === currentWord.word && /^[1-4]$/.test(String(calls[i + 1]?.[0]))) {
          correctKey = String(calls[i + 1][0]);
          break;
        }
      }
      if (correctKey) break;
    }

    expect(correctKey).toMatch(/^[1-4]$/);

    press(correctKey);
    const ev = screen.getByTestId('sl-island-event');
    expect(ev.getAttribute('data-kind')).toBe('good');
    expect(ev.textContent).toContain(currentWord.word);
    expect(screen.getByTestId('sl-delta')).toBeTruthy();
    expect(screen.getByTestId('sl-stat-sliced').textContent).toContain('1 / 4');
    expect(screen.getByTestId('sl-stat-accuracy').textContent).toContain('100%');
  });

  it('mô phỏng chém nhầm bằng phím 1-4: đảo báo life, tim giảm, cảnh báo warn khi còn 1 tim, hết tim thì thua', () => {
    const onFinishSpy = vi.fn();
    wrap(<Harness words={testWords} onFinishRound={onFinishSpy} />);
    press('Enter');

    // Xác định từ đang hỏi từ thẻ câu hỏi hiển thị trên giao diện
    const questionCard = document.querySelector('[aria-live="polite"]');
    const cardText = questionCard?.textContent ?? '';
    const currentWord = testWords.find((w) => cardText.includes(w.vietnamese ?? '')) ?? testWords[0];

    // Chờ các quả bay lên và thu thập các phím sai (phím của từ khác currentWord.word)
    const wrongKeys: string[] = [];
    for (let step = 0; step < 10; step++) {
      advance(200);
      const calls = mockContext.fillText.mock.calls;
      for (let i = 0; i < calls.length - 1; i++) {
        const text = String(calls[i][0]);
        const next = String(calls[i + 1]?.[0]);
        if (text !== currentWord.word && testWords.some((w) => w.word === text) && /^[1-4]$/.test(next)) {
          if (!wrongKeys.includes(next)) wrongKeys.push(next);
        }
      }
      if (wrongKeys.length >= 3) break;
    }

    expect(wrongKeys.length).toBeGreaterThanOrEqual(3);

    // Nhát chém nhầm 1: mất 1 tim (còn 2 tim)
    press(wrongKeys[0]);
    const ev1 = screen.getByTestId('sl-island-event');
    expect(ev1.getAttribute('data-kind')).toBe('life');
    expect(ev1.textContent).toContain('Chém nhầm!');
    expect(ev1.textContent).toContain(`Đáp án: ${currentWord.word}`);
    expect(screen.getByTestId('sl-stat-lives').textContent).toContain('2');

    // Nhát chém nhầm 2: mất thêm 1 tim (còn 1 tim)
    press(wrongKeys[1]);
    expect(screen.getByTestId('sl-stat-lives').textContent).toContain('1');
    expect(screen.getByTestId('sl-island').getAttribute('data-level')).toBe('warn');
    expect(document.querySelector('.sl-vignette-warn')).toBeTruthy();

    // Nhát chém nhầm 3: mất nốt tim cuối (còn 0 tim -> thua)
    press(wrongKeys[2]);
    const ev3 = screen.getByTestId('sl-island-event');
    expect(ev3.getAttribute('data-kind')).toBe('bad');
    expect(ev3.textContent).toContain('Hết tim!');

    // Kết thúc vòng chơi (chờ 0.9s pause kết quả + 0.5s finishTimer)
    advance(1600);
    expect(onFinishSpy).toHaveBeenCalledTimes(1);
    expect(onFinishSpy.mock.calls[0][0].gameOver).toBe(true);
  });

  it('Harness chịu tải: trang cha re-render với callback mới liên tục không làm lỗi trò chơi', () => {
    const { rerender } = wrap(<Harness words={testWords} />);
    press('Enter');

    // Giả lập 5 lần re-render liên tục từ trang cha với callback mới
    for (let i = 0; i < 5; i++) {
      advance(200);
      rerender(
        <LocaleProvider>
          <Harness words={testWords} />
        </LocaleProvider>
      );
    }

    // Trò chơi vẫn hoạt động bình thường, không bị văng hay mất trạng thái
    expect(screen.getByTestId('sl-island')).toBeTruthy();
    expect(screen.getByTestId('sl-stat-sliced')).toBeTruthy();
  });
});
