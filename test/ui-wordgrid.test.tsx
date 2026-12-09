// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import { StorageService } from '@/services/storageService';
import WordGridGame from '@/components/games/wordgrid/WordGridGame';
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

/** Bộ sinh số ngẫu nhiên xác định với hạt giống cố định */
function mulberry32(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-03-10T12:00:00'));
  vi.spyOn(Math, 'random').mockImplementation(mulberry32(12345));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const wrap = (ui: React.ReactElement) => render(<LocaleProvider>{ui}</LocaleProvider>);
const advance = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const press = (key: string) => act(() => void fireEvent.keyDown(window, { key }));

const NAMES = [
  'river',
  'stone',
  'cloud',
  'bridge',
  'garden',
  'window',
  'planet',
  'forest',
  'castle',
  'island',
  'market',
  'silver',
];

describe('Giao diện Nối chữ trong lưới (WordGridGame UI)', () => {
  const words: VocabWord[] = NAMES.map((w, i) =>
    makeWord(`wg_${i}`, w, { vietnamese: `nghĩa_${w}` })
  );

  /** Harness giữ useState<UserStats> thật */
  const Harness: React.FC<{
    words?: VocabWord[];
    paused?: boolean;
    onFinishRound?: (result: RoundResult) => void;
    onExit?: () => void;
  }> = ({ words: wList = words, paused = false, onFinishRound = vi.fn(), onExit = vi.fn() }) => {
    const [stats, setStats] = useState<UserStats>(() => emptyStats());
    return (
      <WordGridGame
        words={wList}
        stats={stats}
        paused={paused}
        onStatsUpdate={setStats}
        onFinishRound={onFinishRound}
        onExit={onExit}
      />
    );
  };

  /** Harness mô phỏng cha re-render liên tục và tạo callback mới mỗi lần */
  const FlappingHarness: React.FC<{
    words?: VocabWord[];
    paused?: boolean;
    onFinishRound?: (result: RoundResult) => void;
  }> = ({ words: wList = words, paused = false, onFinishRound = vi.fn() }) => {
    const [stats, setStats] = useState<UserStats>(() => emptyStats());
    return (
      <WordGridGame
        words={wList}
        stats={stats}
        paused={paused}
        onStatsUpdate={(s) => setStats(s)}
        onFinishRound={(r) => onFinishRound(r)}
        onExit={vi.fn()}
      />
    );
  };

  /** Đọc ma trận chữ cái đang hiển thị trong lưới */
  const cellsOf = () => {
    const g: string[][] = [];
    document.querySelectorAll<HTMLElement>('[data-cell]').forEach((el) => {
      const [r, c] = el.dataset.cell!.split(',').map(Number);
      (g[r] ??= [])[c] = el.getAttribute('aria-label')!;
    });
    return g;
  };

  /** Tìm đường thẳng 8 hướng cho một từ trong lưới */
  const findStraightPath = (grid: string[][], word: string): [number, number][] | null => {
    const size = grid.length;
    const DIRS = [
      [0, 1],
      [0, -1],
      [1, 0],
      [-1, 0],
      [1, 1],
      [-1, -1],
      [1, -1],
      [-1, 1],
    ];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        for (const [dr, dc] of DIRS) {
          let match = true;
          const p: [number, number][] = [];
          for (let i = 0; i < word.length; i++) {
            const nr = r + i * dr;
            const nc = c + i * dc;
            if (nr < 0 || nr >= size || nc < 0 || nc >= size || grid[nr]?.[nc] !== word[i]) {
              match = false;
              break;
            }
            p.push([nr, nc]);
          }
          if (match) return p;
        }
      }
    }
    return null;
  };

  const clickCell = ([r, c]: [number, number]) =>
    act(() => void fireEvent.click(document.querySelector(`[data-cell="${r},${c}"]`)!));

  const clues = () => [...document.querySelectorAll('[data-testid="clue"]')];
  const foundCount = () => clues().filter((c) => c.getAttribute('data-found') === 'true').length;

  it('khởi tạo: hiện lưới 7x7, đảo wg-island thu gọn, 6 widget bento wg-stat-*, 1 progressbar duy nhất', () => {
    wrap(<Harness />);

    // Kiểm tra đảo Dynamic Island
    const island = screen.getByTestId('wg-island');
    expect(island).toBeTruthy();
    expect(island.getAttribute('data-state')).toBe('collapsed');
    expect(screen.getByTestId('wg-score').textContent).toBe('0');
    expect(island.querySelectorAll('button')).toHaveLength(0);

    // Đồng hồ bấm giờ tăng dần bắt đầu từ 00:00
    expect(island.textContent).toContain('00:00');

    // DUY NHẤT 1 phần tử mang role="progressbar"
    const bars = screen.getAllByRole('progressbar');
    expect(bars).toHaveLength(1);
    expect(bars[0].getAttribute('aria-label')).toBe('Tiến độ tìm từ');

    // 6 widget thông số bento
    expect(screen.getByTestId('wg-stat-found')).toBeTruthy();
    expect(screen.getByTestId('wg-stat-time')).toBeTruthy();
    expect(screen.getByTestId('wg-stat-accuracy')).toBeTruthy();
    expect(screen.getByTestId('wg-stat-streak')).toBeTruthy();
    expect(screen.getByTestId('wg-stat-xp')).toBeTruthy();
    expect(screen.getByTestId('wg-stat-hints')).toBeTruthy();

    // 49 ô chữ cái
    expect(document.querySelectorAll('[data-cell]')).toHaveLength(49);
    // Danh sách clues
    expect(clues().length).toBeGreaterThanOrEqual(4);
    expect(foundCount()).toBe(0);
  });

  it('nối đúng một từ: đảo báo good kèm delta điểm, danh sách clue cập nhật, widget Đã tìm tăng', () => {
    wrap(<Harness />);
    const grid = cellsOf();

    const availableWords = [...document.querySelectorAll<HTMLElement>('[data-testid="clue"]')]
      .map((el) => el.getAttribute('data-word')!)
      .filter(Boolean);

    let foundWord = '';
    let foundP: [number, number][] | null = null;
    for (const w of availableWords) {
      const p = findStraightPath(grid, w);
      if (p) {
        foundWord = w;
        foundP = p;
        break;
      }
    }

    expect(foundP).not.toBeNull();
    foundP!.forEach(clickCell);

    // Kiểm tra hiển thị chữ đang chọn
    expect(screen.getByText(new RegExp(`^${foundWord}$`, 'i'))).toBeTruthy();

    // Bấm Enter để chốt từ
    press('Enter');

    // Đảo nở ra sự kiện good
    const island = screen.getByTestId('wg-island');
    expect(island.getAttribute('data-state')).toBe('event');
    const ev = screen.getByTestId('wg-island-event');
    expect(ev.getAttribute('data-kind')).toBe('good');
    expect(ev.textContent).toContain(foundWord.toUpperCase());
    expect(screen.getByTestId('wg-delta')).toBeTruthy();

    // Widget Đã tìm tăng lên 1
    expect(screen.getByTestId('wg-stat-found').textContent).toContain('1 /');
    expect(foundCount()).toBe(1);

    // Khẳng định đúng mục "đã tìm" của từ đó (gạch ngang, data-found="true")
    const foundClue = document.querySelector(`[data-testid="clue"][data-word="${foundWord}"]`);
    expect(foundClue).toBeTruthy();
    expect(foundClue?.getAttribute('data-found')).toBe('true');
    expect(foundClue?.querySelector('.line-through')).toBeTruthy();
    expect(foundClue?.textContent).toMatch(new RegExp(foundWord, 'i'));

    // Điểm và XP tăng
    expect(StorageService.getStats().completedWordIds).toHaveLength(1);
  });

  it('chọn từ bằng 2 lần chạm (ô đầu, ô cuối) trên điện thoại / bàn phím', () => {
    wrap(<Harness />);
    const grid = cellsOf();

    const availableWords = [...document.querySelectorAll<HTMLElement>('[data-testid="clue"]')]
      .map((el) => el.getAttribute('data-word')!)
      .filter(Boolean);

    let foundWord = '';
    let foundP: [number, number][] | null = null;
    for (const w of availableWords) {
      const p = findStraightPath(grid, w);
      if (p) {
        foundWord = w;
        foundP = p;
        break;
      }
    }

    expect(foundP).not.toBeNull();

    // Lần chạm 1: ô đầu
    clickCell(foundP![0]);
    expect(document.querySelectorAll('[aria-pressed="true"]')).toHaveLength(1);

    // Lần chạm 2: ô cuối -> tự động phủ viên thuốc qua toàn bộ các ô trên đường thẳng
    clickCell(foundP![foundP!.length - 1]);
    expect(document.querySelectorAll('[aria-pressed="true"]')).toHaveLength(foundP!.length);

    // Chốt từ bằng Enter
    press('Enter');

    expect(foundCount()).toBe(1);
    const ev = screen.getByTestId('wg-island-event');
    expect(ev.getAttribute('data-kind')).toBe('good');
    expect(ev.textContent).toContain(foundWord.toUpperCase());
  });

  it('chọn từ theo hướng NGƯỢC (chạm ô cuối rồi chạm ô đầu) vẫn khớp từ thành công', () => {
    wrap(<Harness />);
    const grid = cellsOf();

    const availableWords = [...document.querySelectorAll<HTMLElement>('[data-testid="clue"]')]
      .map((el) => el.getAttribute('data-word')!)
      .filter(Boolean);

    let foundWord = '';
    let foundP: [number, number][] | null = null;
    for (const w of availableWords) {
      const p = findStraightPath(grid, w);
      if (p) {
        foundWord = w;
        foundP = p;
        break;
      }
    }

    expect(foundP).not.toBeNull();

    // Chọn ngược: chạm ô cuối trước, rồi chạm ô đầu
    const lastCell = foundP![foundP!.length - 1];
    const firstCell = foundP![0];

    clickCell(lastCell);
    clickCell(firstCell);
    expect(document.querySelectorAll('[aria-pressed="true"]')).toHaveLength(foundP!.length);

    press('Enter');

    expect(foundCount()).toBe(1);
    const ev = screen.getByTestId('wg-island-event');
    expect(ev.getAttribute('data-kind')).toBe('good');
    expect(ev.textContent).toContain(foundWord.toUpperCase());
  });

  it('kéo pointer events: hít snapLine về đường thẳng và tự chốt từ khi nhả pointer', () => {
    wrap(<Harness />);
    const grid = cellsOf();
    const board = screen.getByTestId('word-grid');

    const availableWords = [...document.querySelectorAll<HTMLElement>('[data-testid="clue"]')]
      .map((el) => el.getAttribute('data-word')!)
      .filter(Boolean);

    let foundWord = '';
    let foundP: [number, number][] | null = null;
    for (const w of availableWords) {
      const p = findStraightPath(grid, w);
      if (p) {
        foundWord = w;
        foundP = p;
        break;
      }
    }

    expect(foundP).not.toBeNull();
    const first = foundP![0];
    const last = foundP![foundP!.length - 1];

    const firstEl = document.querySelector(`[data-cell="${first[0]},${first[1]}"]`)!;
    const lastEl = document.querySelector(`[data-cell="${last[0]},${last[1]}"]`)!;

    // Giả lập document.elementFromPoint trả về đúng element
    const originalElementFromPoint = document.elementFromPoint;
    document.elementFromPoint = (x: number, y: number) => {
      if (x === 10 && y === 10) return firstEl;
      if (x === 100 && y === 100) return lastEl;
      return null;
    };

    // PointerDown tại ô đầu
    act(() => {
      fireEvent.pointerDown(board, { clientX: 10, clientY: 10, pointerId: 1 });
    });
    expect(document.querySelectorAll('[aria-pressed="true"]')).toHaveLength(1);

    // PointerMove tới ô cuối
    act(() => {
      fireEvent.pointerMove(board, { clientX: 100, clientY: 100, pointerId: 1 });
    });
    expect(document.querySelectorAll('[aria-pressed="true"]')).toHaveLength(foundP!.length);

    // PointerUp kết thúc kéo -> tự động submit từ
    act(() => {
      fireEvent.pointerUp(board, { clientX: 100, clientY: 100, pointerId: 1 });
    });

    expect(foundCount()).toBe(1);
    expect(screen.getByTestId('wg-island-event').textContent).toContain(foundWord.toUpperCase());

    document.elementFromPoint = originalElementFromPoint;
  });

  it('nối sai: đảo báo info "Chưa phải từ nào", widget độ chính xác giảm', () => {
    wrap(<Harness />);

    // Click 2 ô không phải từ nào
    clickCell([0, 0]);
    clickCell([0, 1]);
    press('Enter');

    // Đảo báo info nhẹ
    const ev = screen.getByTestId('wg-island-event');
    expect(ev.getAttribute('data-kind')).toBe('info');
    expect(ev.textContent).toContain('Chưa phải từ nào');

    // Độ chính xác giảm xuống 0% (0 đúng / 1 lần thử)
    expect(screen.getByTestId('wg-stat-accuracy').textContent).toContain('0%');
    expect(foundCount()).toBe(0);
  });

  it('gợi ý (H): giảm lượt (3 -> 2), ô đầu nhấp nháy, hết 3 lượt thì khoá, phím H không làm gì', () => {
    wrap(<Harness />);

    const hintWidget = screen.getByTestId('wg-stat-hints');
    expect(hintWidget.textContent).toContain('3 / 3');

    // Bấm phím 'h'
    press('h');

    // Đảo báo info gợi ý
    const ev = screen.getByTestId('wg-island-event');
    expect(ev.getAttribute('data-kind')).toBe('info');
    expect(ev.textContent).toContain('Gợi ý ô đầu tiên');

    // Lượt còn 2
    expect(hintWidget.textContent).toContain('2 / 3');

    // Có một ô nhấp nháy mang class wg-hint-pulse
    const pulsingCell = document.querySelector('.wg-hint-pulse');
    expect(pulsingCell).toBeTruthy();

    // Dùng nốt 2 lượt còn lại bằng phím H
    advance(1500);
    press('H');
    expect(hintWidget.textContent).toContain('1 / 3');

    advance(1500);
    press('h');
    expect(hintWidget.textContent).toContain('0 / 3');

    // Khi đã hết 3 lần, nút Gợi ý bị disabled
    const hintBtn = screen.getByRole('button', { name: /Gợi ý \(H\)/ });
    expect((hintBtn as HTMLButtonElement).disabled).toBe(true);

    // Bấm tiếp phím H không bị giảm âm hay sinh lỗi
    press('h');
    expect(hintWidget.textContent).toContain('0 / 3');
  });

  it('từ tìm được sau gợi ý bị trừ 50 điểm của từ đó (gridWordScoreWithHints)', () => {
    wrap(<Harness />);

    // Dùng gợi ý
    press('h');
    const pulsingCell = document.querySelector('.wg-hint-pulse');
    expect(pulsingCell).toBeTruthy();
    const cellCoords = pulsingCell!.getAttribute('data-cell')!;
    const [hintR, hintC] = cellCoords.split(',').map(Number);

    // Tìm từ nào có ô đầu là [hintR, hintC]
    const grid = cellsOf();
    let targetWord = '';
    let targetPath: [number, number][] | null = null;

    for (const w of NAMES) {
      const p = findStraightPath(grid, w);
      if (
        p &&
        p[0][0] === hintR &&
        p[0][1] === hintC &&
        document.querySelector(`[data-testid="clue"][data-word="${w}"]`)
      ) {
        targetWord = w;
        targetPath = p;
        break;
      }
    }

    expect(targetPath).not.toBeNull();
    targetPath!.forEach(clickCell);
    press('Enter');

    // Điểm chuẩn của từ length L, combo 1: 50 + 20*L + 10. Trừ 50 điểm gợi ý:
    const expectedScore = 50 + 20 * targetWord.length + 10 - 50;
    const deltaText = screen.getByTestId('wg-delta').textContent!;
    expect(deltaText).toBe(`+${expectedScore}`);
  });

  it('streak (Liền tay): nối 2 từ liên tiếp trong 10 giây thì đảo báo streak "Liền tay ×2!"', () => {
    wrap(<Harness />);
    const grid = cellsOf();

    const clueElements = [...document.querySelectorAll<HTMLElement>('[data-testid="clue"]')];
    const availableWords = clueElements
      .filter((el) => el.getAttribute('data-found') !== 'true')
      .map((el) => el.getAttribute('data-word')!)
      .filter(Boolean);

    const paths: { word: string; path: [number, number][] }[] = [];
    for (const w of availableWords) {
      const p = findStraightPath(grid, w);
      if (p) {
        paths.push({ word: w, path: p });
        if (paths.length === 2) break;
      }
    }

    expect(paths).toHaveLength(2);

    // Nối từ 1
    paths[0].path.forEach(clickCell);
    press('Enter');

    // Chờ 2 giây (trong giới hạn 10 giây)
    advance(2000);

    // Nối từ 2
    paths[1].path.forEach(clickCell);
    press('Enter');

    // Đảo báo streak Liền tay ×2!
    const ev = screen.getByTestId('wg-island-event');
    expect(ev.getAttribute('data-kind')).toBe('streak');
    expect(ev.textContent).toContain('Liền tay ×2!');

    // Widget Liền tay hiển thị 2
    expect(screen.getByTestId('wg-stat-streak').textContent).toContain('2');
  });

  it.each([1, 2, 3, 7, 42])(
    'streak (Liền tay) với hạt giống %i: 2 lần nối đúng trong 10 giây luôn phát streak',
    (seed) => {
      vi.spyOn(Math, 'random').mockImplementation(mulberry32(seed));
      wrap(<Harness />);
      const grid = cellsOf();

      const clueElements = [...document.querySelectorAll<HTMLElement>('[data-testid="clue"]')];
      const availableWords = clueElements
        .filter((el) => el.getAttribute('data-found') !== 'true')
        .map((el) => el.getAttribute('data-word')!)
        .filter(Boolean);

      const paths: { word: string; path: [number, number][] }[] = [];
      for (const w of availableWords) {
        const p = findStraightPath(grid, w);
        if (p) {
          paths.push({ word: w, path: p });
          if (paths.length === 2) break;
        }
      }

      expect(paths).toHaveLength(2);

      // Nối từ 1
      paths[0].path.forEach(clickCell);
      press('Enter');

      // Chờ 2 giây (trong giới hạn 10 giây)
      advance(2000);

      // Nối từ 2
      paths[1].path.forEach(clickCell);
      press('Enter');

      // Đảo báo streak Liền tay ×2!
      const ev = screen.getByTestId('wg-island-event');
      expect(ev.getAttribute('data-kind')).toBe('streak');
      expect(ev.textContent).toContain('Liền tay ×2!');
      expect(screen.getByTestId('wg-stat-streak').textContent).toContain('2');
    }
  );

  it('bỏ cuộc và xem kết quả: đảo báo bad, từ chưa tìm vào từ khó, onFinishRound gọi đúng một lần', () => {
    const onFinish = vi.fn();
    wrap(<Harness onFinishRound={onFinish} />);
    const total = clues().length;

    // Bấm nút Bỏ cuộc và xem kết quả
    act(() => void fireEvent.click(screen.getByText('Bỏ cuộc và xem kết quả')));

    expect(onFinish).toHaveBeenCalledTimes(1);
    const r = onFinish.mock.calls[0][0];
    expect(r.wordsLearned).toBe(0);
    expect(r.accuracy).toBe(0);
    expect(StorageService.getStats().mistypedWordIds).toHaveLength(total);

    // Đảo báo bad
    const ev = screen.getByTestId('wg-island-event');
    expect(ev.getAttribute('data-kind')).toBe('bad');
    expect(ev.textContent).toContain('Bỏ cuộc');
  });

  it('tìm hết tất cả các từ: đảo báo finish và onFinishRound được gọi đúng một lần', () => {
    const onFinish = vi.fn();
    wrap(<Harness onFinishRound={onFinish} />);
    const total = clues().length;

    const wordsToFind = [...document.querySelectorAll<HTMLElement>('[data-testid="clue"]')]
      .map((el) => el.getAttribute('data-word')!)
      .filter(Boolean);

    // Lần lượt tìm các từ cho đến khi đủ
    for (const w of wordsToFind) {
      if (onFinish.mock.calls.length) break;
      const p = findStraightPath(cellsOf(), w);
      if (!p) continue;
      const before = foundCount();
      p.forEach(clickCell);
      press('Enter');
      advance(100);
      if (foundCount() > before && foundCount() === total) break;
    }

    expect(onFinish).toHaveBeenCalledTimes(1);
    const r = onFinish.mock.calls[0][0];
    expect(r.wordsLearned).toBe(total);
    expect(StorageService.getStats().completedWordIds).toHaveLength(total);

    const ev = screen.getByTestId('wg-island-event');
    expect(ev.getAttribute('data-kind')).toBe('finish');
    expect(ev.textContent).toContain(`Tìm đủ ${total} từ!`);
  });

  it('Harness state thật: cha re-render liên tục không làm lưới sinh lại, đồng hồ tăng đúng', () => {
    wrap(<FlappingHarness />);

    // Đọc trạng thái lưới ban đầu
    const initialGrid = cellsOf()
      .map((row) => row.join(''))
      .join('|');

    // Cho thời gian trôi qua 5 giây thật (10 nhịp 500ms)
    for (let i = 0; i < 10; i++) {
      advance(500);
    }

    // Lưới vẫn nguyên vẹn, không bị sinh lại
    const currentGrid = cellsOf()
      .map((row) => row.join(''))
      .join('|');
    expect(currentGrid).toBe(initialGrid);

    // Đồng hồ tăng đúng 5 giây (00:05)
    expect(screen.getByTestId('wg-stat-time').textContent).toContain('00:05');
  });

  it('paused: khi paused=true thì đồng hồ đứng và phím tắt/click bị bỏ qua', () => {
    const { rerender } = wrap(<Harness paused={true} />);

    // Cho trôi 5 giây
    advance(5000);

    // Đồng hồ vẫn đứng ở 00:00
    expect(screen.getByTestId('wg-stat-time').textContent).toContain('00:00');

    // Click ô không có tác dụng
    clickCell([0, 0]);
    expect(document.querySelectorAll('[aria-pressed="true"]')).toHaveLength(0);

    // Bỏ paused
    rerender(
      <LocaleProvider>
        <Harness paused={false} />
      </LocaleProvider>
    );

    advance(2000);
    expect(screen.getByTestId('wg-stat-time').textContent).toContain('00:02');
  });

  it('không đủ từ (< 4 từ): hiện thông báo rõ ràng', () => {
    wrap(<Harness words={words.slice(0, 2)} />);
    expect(screen.getByText('Không có đủ từ phù hợp để tạo lưới chữ.')).toBeTruthy();
    expect(screen.queryByTestId('word-grid')).toBeNull();
  });
});
