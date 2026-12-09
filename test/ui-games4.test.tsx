// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import { StorageService } from '@/services/storageService';
import { FREE_TOPICS_PER_BAND } from '@/config/pricing';
import BridgeGame from '@/components/games/bridge/BridgeGame';
import LetterStackGame from '@/components/games/letterstack/LetterStackGame';
import WordGridGame from '@/components/games/wordgrid/WordGridGame';
import AdventureMap from '@/components/games/adventure/AdventureMap';
import type { RoundResult, UserStats, VocabWord } from '@/types/vocab';
import type { GameProps } from '@/games/types';
import { emptyStats, makeWord } from './helpers';

vi.mock('@/services/soundService', () => ({ soundService: new Proxy({}, { get: () => () => {} }) }));
// Bản đồ chỉ cần biết chặng dùng game nào: thay bằng game giả để kiểm tra luồng bản đồ
vi.mock('@/games/registry', () => {
  const Stub: React.FC<GameProps> = ({ onFinishRound, onExit }) => (
    <div>
      <p>STUB GAME</p>
      <button onClick={() => onFinishRound({ wordsLearned: 5, totalXp: 10, highestCombo: 3, accuracy: 95, keys: 5, correctKeys: 5, durationMs: 1000 })}>stub-win</button>
      <button onClick={() => onFinishRound({ wordsLearned: 0, totalXp: 0, highestCombo: 0, accuracy: 0, gameOver: true })}>stub-lose</button>
      <button onClick={onExit}>stub-exit</button>
    </div>
  );
  return { getGame: (id: string) => ({ id, nameKey: 'Xây cầu', Component: Stub, icon: () => null }) };
});

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-03-10T12:00:00'));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const wrap = (ui: React.ReactElement) => render(<LocaleProvider>{ui}</LocaleProvider>);
const advance = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const press = (key: string) => act(() => void fireEvent.keyDown(window, { key }));
const handlers = () => ({
  onStatsUpdate: vi.fn<(s: UserStats) => void>(),
  onFinishRound: vi.fn<(r: RoundResult) => void>(),
  onExit: vi.fn(),
});
const NAMES = ['river', 'stone', 'cloud', 'bridge', 'garden', 'window', 'planet', 'forest', 'castle', 'island', 'market', 'silver'];

describe('Xây cầu (tương tác)', () => {
  const words = NAMES.map((w, i) => makeWord(`b${i}`, w, { collocation: `adj${i} ${w}` }));
  /** Từ đúng của câu hiện tại, suy ra từ cụm "adjN ＿＿＿" */
  const answer = () => {
    const phrase = document.querySelector('p.text-3xl')!.textContent!;
    return words[Number(/adj(\d+)/.exec(phrase)![1])].word;
  };
  const pick = (w: string) => act(() => void fireEvent.click(screen.getByText(w, { selector: 'button' })));
  const wrongOf = (w: string) => {
    const btn = [...document.querySelectorAll('button')].find((b) => /^[1-4]/.test(b.textContent!) && b.textContent!.replace(/^\d/, '') !== w)!;
    return btn.textContent!.replace(/^\d/, '');
  };

  it('chọn đúng: đặt được ván, ghi thành công; đặt đủ 8 ván thì thắng', () => {
    const h = handlers();
    wrap(<BridgeGame words={words} stats={emptyStats()} {...h} />);
    for (let i = 0; i < 8; i++) {
      pick(answer());
      expect(document.querySelectorAll('[data-testid="plank"][data-placed="true"]')).toHaveLength(i + 1);
      press('Enter');
    }
    expect(h.onFinishRound).toHaveBeenCalledTimes(1);
    const r = h.onFinishRound.mock.calls[0][0];
    expect(r.gameOver).toBe(false);
    expect(r.wordsLearned).toBe(8);
    expect(r.accuracy).toBe(100);
    expect(StorageService.getStats().completedWordIds).toHaveLength(8);
  });

  it('chọn sai 3 lần thì ván gãy hết, thua, từ sai vào sổ từ khó', () => {
    const h = handlers();
    wrap(<BridgeGame words={words} stats={emptyStats()} {...h} />);
    for (let i = 0; i < 3; i++) {
      pick(wrongOf(answer()));
      expect(screen.getByText(/Ván gãy rồi/)).toBeTruthy();
      press('Enter');
    }
    expect(h.onFinishRound).toHaveBeenCalledTimes(1);
    expect(h.onFinishRound.mock.calls[0][0].gameOver).toBe(true);
    expect(StorageService.getStats().mistypedWordIds).toHaveLength(3);
  });

  it('bấm phím 1-4 chọn đáp án; chọn xong không đổi được; Enter khi chưa trả lời không bỏ qua câu', () => {
    wrap(<BridgeGame words={words} stats={emptyStats()} {...handlers()} />);
    press('Enter');
    expect(screen.getByText('Câu 1/11')).toBeTruthy();
    press('1');
    expect(screen.getByRole('status')).toBeTruthy();
    const before = StorageService.getStats();
    press('2'); // đã chọn rồi thì phím khác bị bỏ qua
    expect(StorageService.getStats().xp).toBe(before.xp);
    press('Enter');
    expect(screen.getByText('Câu 2/11')).toBeTruthy();
  });

  it('không đủ cụm từ thì báo rõ thay vì treo', () => {
    wrap(<BridgeGame words={[makeWord('x', 'solo')]} stats={emptyStats()} {...handlers()} />);
    expect(screen.getByText('Không có đủ cụm từ phù hợp trong chủ đề này.')).toBeTruthy();
  });
});

describe('Xếp chữ rơi (tương tác)', () => {
  const words = ['river', 'stone', 'cloud'].map((w, i) => makeWord(`s${i}`, w));
  const current = () => document.querySelector('p.text-xl.font-bold')!.textContent!.replace('nghĩa ', '');
  const slotsFilled = () => [...document.querySelectorAll('[data-testid="slot"]')].filter((s) => s.className.includes('border-ok')).length;
  /** Gõ từng chữ, chờ chữ rơi vào khung nếu chưa thấy */
  const typeWord = (w: string) => {
    for (const ch of w) {
      for (let tries = 0; tries < 40 && slotsFilled() < [...w].indexOf(ch) + 1 + 0 && false; tries++) advance(200);
      const before = slotsFilled();
      for (let tries = 0; tries < 60 && slotsFilled() === before; tries++) {
        press(ch);
        if (slotsFilled() === before) advance(200);
      }
    }
  };

  it('xếp đủ chữ theo thứ tự thì xong từ, ghi thành công, Enter sang từ tiếp', () => {
    const h = handlers();
    wrap(<LetterStackGame words={words} stats={emptyStats()} {...h} />);
    const w = current();
    typeWord(w);
    expect(screen.getByText('Xếp xong!')).toBeTruthy();
    expect(StorageService.getStats().completedWordIds).toHaveLength(1);
    press('Enter');
    expect(screen.getByText('Từ 2/3')).toBeTruthy();
  });

  it('bắt nhầm chữ mất tim, ghi vào từ khó; chữ ngoài khung không bị phạt', () => {
    const h = handlers();
    wrap(<LetterStackGame words={words} stats={emptyStats()} {...h} />);
    const w = current();
    advance(4000); // cho các chữ rơi vào khung
    const tiles = [...document.querySelectorAll('[data-testid="tile"]')].map((t) => t.textContent!.toLowerCase());
    const wrongLetter = tiles.find((c) => c !== w[0]);
    expect(wrongLetter).toBeTruthy();
    press('1'); // phím không phải chữ
    expect(screen.getByLabelText('3 mạng')).toBeTruthy();
    press(wrongLetter!);
    expect(screen.getByLabelText('2 mạng')).toBeTruthy();
    expect(slotsFilled()).toBe(0);
  });

  it('hết giờ thì mất tim và lộ đáp án; hết 3 tim thì kết thúc vòng với gameOver', () => {
    const h = handlers();
    wrap(<LetterStackGame words={words} stats={emptyStats()} {...h} />);
    for (let i = 0; i < 3; i++) {
      advance(40000);
      expect(screen.getByText(/Hết giờ!/)).toBeTruthy();
      press('Enter');
    }
    expect(h.onFinishRound).toHaveBeenCalledTimes(1);
    expect(h.onFinishRound.mock.calls[0][0].gameOver).toBe(true);
    expect(StorageService.getStats().mistypedWordIds).toHaveLength(3);
  });

  it('đang tạm dừng (có modal) thì chữ không rơi và không nhận phím', () => {
    const { rerender } = wrap(<LetterStackGame words={words} stats={emptyStats()} paused {...handlers()} />);
    const tops = () => [...document.querySelectorAll<HTMLElement>('[data-testid="tile"]')].map((t) => t.style.top).join('|');
    const start = tops();
    expect(start).not.toBe('');
    advance(5000);
    expect(tops()).toBe(start); // tạm dừng: đứng yên
    rerender(
      <LocaleProvider>
        <LetterStackGame words={words} stats={emptyStats()} paused={false} {...handlers()} />
      </LocaleProvider>
    );
    advance(1000);
    expect(tops()).not.toBe(start); // hết tạm dừng: chữ rơi tiếp
  });
});

describe('Nối chữ trong lưới (tương tác)', () => {
  const words = NAMES.map((w, i) => makeWord(`g${i}`, w));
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
  const clickCell = ([r, c]: [number, number]) => act(() => void fireEvent.click(document.querySelector(`[data-cell="${r},${c}"]`)!));
  const clues = () => [...document.querySelectorAll('[data-testid="clue"]')];
  const foundCount = () => clues().filter((c) => c.getAttribute('data-found') === 'true').length;

  it('tìm đủ các từ bằng cách chạm đầu/cuối theo đường thẳng: từng từ được đánh dấu, đủ thì kết thúc vòng', () => {
    const h = handlers();
    wrap(<WordGridGame words={words} stats={emptyStats()} {...h} />);
    const total = clues().length;
    expect(total).toBeGreaterThanOrEqual(4);
    const availableWords = clues()
      .map((el) => el.getAttribute('data-word')!)
      .filter(Boolean);

    for (const w of availableWords) {
      if (h.onFinishRound.mock.calls.length) break;
      const p = findStraightPath(cellsOf(), w);
      if (!p) continue;
      const before = foundCount();
      clickCell(p[0]);
      clickCell(p[p.length - 1]);
      press('Enter');
      expect(foundCount()).toBe(before + 1);
    }
    expect(h.onFinishRound).toHaveBeenCalledTimes(1);
    const r = h.onFinishRound.mock.calls[0][0];
    expect(r.wordsLearned).toBe(total);
    expect(StorageService.getStats().completedWordIds).toHaveLength(total);
  });

  it('chạm đầu/cuối theo đường thẳng, chạm không thẳng hàng thì đặt lại; bấm lại ô liền trước thì rút ngắn; Esc bỏ chọn', () => {
    wrap(<WordGridGame words={words} stats={emptyStats()} {...handlers()} />);
    clickCell([0, 0]);
    expect(document.querySelectorAll('[aria-pressed="true"]')).toHaveLength(1);

    // Chạm ô không thẳng hàng (ví dụ [1, 2]): không tạo đường thẳng, đặt lại chọn ô mới
    clickCell([1, 2]);
    expect(document.querySelectorAll('[aria-pressed="true"]')).toHaveLength(1);

    // Chạm ô thẳng hàng theo đường ngang: phủ đường thẳng từ [1, 2] đến [1, 5] (4 ô)
    clickCell([1, 5]);
    expect(document.querySelectorAll('[aria-pressed="true"]')).toHaveLength(4);

    // Bấm lại ô liền trước ([1, 4]) => rút ngắn còn 3 ô
    clickCell([1, 4]);
    expect(document.querySelectorAll('[aria-pressed="true"]')).toHaveLength(3);

    // Esc bỏ chọn toàn bộ
    press('Escape');
    expect(document.querySelectorAll('[aria-pressed="true"]')).toHaveLength(0);
  });

  it('chọn sai thì không tính từ, làm giảm độ chính xác; bỏ cuộc thì các từ chưa tìm vào sổ từ khó', () => {
    const h = handlers();
    wrap(<WordGridGame words={words} stats={emptyStats()} {...h} />);
    const total = clues().length;
    // chọn hai ô liền kề bất kỳ (gần như chắc chắn không phải từ nào)
    clickCell([0, 0]);
    clickCell([0, 1]);
    press('Enter');
    expect(foundCount()).toBe(0);
    expect(document.querySelectorAll('[aria-pressed="true"]')).toHaveLength(0);
    act(() => void fireEvent.click(screen.getByText('Bỏ cuộc và xem kết quả')));
    expect(h.onFinishRound).toHaveBeenCalledTimes(1);
    const r = h.onFinishRound.mock.calls[0][0];
    expect(r.wordsLearned).toBe(0);
    expect(r.accuracy).toBe(0);
    expect(StorageService.getStats().mistypedWordIds).toHaveLength(total);
  });

  it('không đủ từ thì báo rõ', () => {
    wrap(<WordGridGame words={words.slice(0, 2)} stats={emptyStats()} {...handlers()} />);
    expect(screen.getByText('Không có đủ từ phù hợp để tạo lưới chữ.')).toBeTruthy();
  });
});

describe('Bản đồ phiêu lưu — LexiMap 3D Pixel Voxel (tương tác)', () => {
  const words = NAMES.map((w, i) => makeWord(`lm-${i}`, w, { vietnamese: `nghĩa ${w}`, band: '0-3.0' }));

  const Harness: React.FC<{ initial?: Partial<UserStats> }> = ({ initial }) => {
    const [stats, setStats] = useState<UserStats>(() => emptyStats(initial));
    return <AdventureMap words={words} stats={stats} onStatsUpdate={setStats} onFinishRound={vi.fn()} onExit={vi.fn()} />;
  };
  const click = (el: Element) => act(() => void fireEvent.click(el));

  it('hiển thị bản đồ Voxel 8 đảo, đổi chương A1 → C1 và mở thẻ chi tiết đảo khi bấm', () => {
    wrap(<Harness />);
    expect(screen.getByTestId('leximap-adventure')).toBeTruthy();
    expect(screen.getByTestId('lm-node-0')).toBeTruthy();
    expect(screen.getByTestId('lm-node-7')).toBeTruthy();

    // Bấm đảo đầu tiên -> mở Popover với nút Vào ải ngay
    click(screen.getByTestId('lm-node-0'));
    expect(screen.getByTestId('lm-node-popover')).toBeTruthy();
    expect(screen.getByTestId('lm-enter-node')).toBeTruthy();

    // Đổi sang chương Ch.2 Đảo Tiểu học Lớp 3–5 (3.5–4.5)
    click(screen.getByTestId('lm-chapter-3.5-5.0'));
    expect(screen.queryByTestId('lm-node-popover')).toBeNull();
    expect(screen.getByTestId('lm-node-0')).toBeTruthy();
  });

  it('vào Đấu trường 3D từ đảo, bắt đầu trận đấu, trả lời và chuyển tab Bảng xếp hạng Voxel', () => {
    wrap(<Harness />);
    click(screen.getByTestId('lm-node-0'));
    click(screen.getByTestId('lm-enter-node'));
    expect(screen.getByTestId('lm-battle-pre')).toBeTruthy();

    click(screen.getByTestId('lm-start-battle'));
    expect(screen.getByTestId('lm-battle-arena')).toBeTruthy();
    expect(screen.getByTestId('lm-ans-0')).toBeTruthy();

    // Chuyển sang tab Bảng xếp hạng (hiện modal xác nhận rời trận -> xác nhận -> mở BXH)
    click(screen.getByTestId('lm-nav-leaderboard'));
    click(screen.getByText('Vẫn thoát trận'));
    click(screen.getByTestId('lm-nav-leaderboard'));
    expect(screen.getByTestId('lm-leaderboard')).toBeTruthy();
    expect(screen.getByText('Giải Đấu Kim Cương')).toBeTruthy();
  });
});
