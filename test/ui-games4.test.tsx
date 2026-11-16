// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import { StorageService } from '@/services/storageService';
import { FREE_TOPICS_PER_BAND } from '@/config/pricing';
import BridgeGame from '@/components/BridgeGame';
import LetterStackGame from '@/components/LetterStackGame';
import WordGridGame from '@/components/WordGridGame';
import AdventureMap from '@/components/AdventureMap';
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

describe('Bản đồ phiêu lưu (tương tác)', () => {
  const topic = (id: string, band: VocabWord['band'] = '0-3.0') =>
    NAMES.slice(0, 6).map((w, i) => makeWord(`${id}-${i}`, w, { topicId: id, topicName: `Đảo ${id}`, band }));
  const words = [...topic('t1'), ...topic('t2'), ...topic('t3'), ...topic('t4'), ...topic('o1', '3.5-5.0')];

  const Harness: React.FC<{ initial?: Partial<UserStats> }> = ({ initial }) => {
    const [stats, setStats] = useState<UserStats>(() => emptyStats(initial));
    return <AdventureMap words={words} band="0-3.0" stats={stats} onStatsUpdate={setStats} onFinishRound={vi.fn()} onExit={vi.fn()} />;
  };
  const islands = () => [...document.querySelectorAll('[data-testid="island"]')];
  const stageBtns = () => [...document.querySelectorAll<HTMLButtonElement>('[data-testid="stage"]')];
  const stageStars = (b: HTMLElement) => b.querySelectorAll('svg.fill-sun').length;
  const click = (el: Element) => act(() => void fireEvent.click(el));

  it('lúc đầu chỉ đảo 1 mở và chỉ chặng 1 bấm được; chỉ hiện các đảo của cấp đang chọn', () => {
    wrap(<Harness />);
    expect(islands()).toHaveLength(4);
    expect(islands().map((i) => i.getAttribute('data-open'))).toEqual(['true', 'false', 'false', 'false']);
    const stages = stageBtns();
    expect(stages).toHaveLength(5);
    expect(stages.map((s) => !s.disabled)).toEqual([true, false, false, false, false]);
  });

  it('thắng chặng: được sao, mở chặng kế; thua: 0 sao, chặng kế vẫn khoá, có nút thử lại', () => {
    wrap(<Harness />);
    click(stageBtns()[0]);
    expect(screen.getByText('STUB GAME')).toBeTruthy();
    click(screen.getByText('stub-lose'));
    expect(screen.getByText('Chưa qua chặng, thử lại nhé')).toBeTruthy();
    click(screen.getByText('Thử lại chặng này'));
    click(screen.getByText('stub-win'));
    expect(screen.getByText('Qua chặng!')).toBeTruthy();
    expect(StorageService.getStats().adventure!.t1.stars[0]).toBe(3);
    click(screen.getByText('Về bản đồ'));
    expect(stageBtns()[1].disabled).toBe(false);
    expect(stageBtns()[2].disabled).toBe(true);
    expect(stageStars(stageBtns()[0])).toBe(3);
  });

  it('thua sau khi đã có sao không làm mất sao cũ', () => {
    wrap(<Harness initial={{ adventure: { t1: { stars: [2] } } }} />);
    StorageService.recordAdventureStage('t1', 0, 2);
    click(stageBtns()[0]);
    click(screen.getByText('stub-lose'));
    expect(StorageService.getStats().adventure!.t1.stars[0]).toBe(2);
  });

  it('hoàn thành 5 chặng thì báo xong đảo và mở đảo kế tiếp', () => {
    wrap(<Harness />);
    click(stageBtns()[0]);
    for (let s = 0; s < 5; s++) {
      click(screen.getByText('stub-win'));
      if (s < 4) click(screen.getByText('Chặng tiếp theo'));
    }
    expect(screen.getByText(/Hoàn thành đảo "Đảo t1"/)).toBeTruthy();
    click(screen.getByText('Về bản đồ'));
    expect(islands().map((i) => i.getAttribute('data-open'))).toEqual(['true', 'true', 'false', 'false']);
    expect(within(islands()[0] as HTMLElement).getByText('Đã hoàn thành')).toBeTruthy();
  });

  it('cấp nhập môn (0-3.0) miễn phí hết: đảo thứ 4 mở được khi đảo trước đã xong, không báo "Cần Pro"', () => {
    const done = { stars: [1, 1, 1, 1, 1] };
    wrap(<Harness initial={{ adventure: { t1: done, t2: done, t3: done } }} />);
    expect(islands().map((i) => i.getAttribute('data-open'))).toEqual(['true', 'true', 'true', 'true']);
    expect(screen.queryByText('Cần Pro')).toBeNull();
  });

  it('cấp khác: đảo vượt quyền gói Free (từ đảo thứ 9) vẫn khoá dù đảo trước đã xong, hiện "Cần Pro"', () => {
    const many = Array.from({ length: FREE_TOPICS_PER_BAND + 1 }, (_, i) => topic(`n${i + 1}`, '3.5-5.0')).flat();
    const done = { stars: [1, 1, 1, 1, 1] };
    const adventure = Object.fromEntries(Array.from({ length: FREE_TOPICS_PER_BAND }, (_, i) => [`n${i + 1}`, done]));
    const Pro: React.FC = () => {
      const [stats, setStats] = useState<UserStats>(() => emptyStats({ adventure }));
      return <AdventureMap words={many} band="3.5-5.0" stats={stats} onStatsUpdate={setStats} onFinishRound={vi.fn()} onExit={vi.fn()} />;
    };
    wrap(<Pro />);
    const open = islands().map((i) => i.getAttribute('data-open'));
    expect(open).toHaveLength(FREE_TOPICS_PER_BAND + 1);
    expect(open.slice(0, FREE_TOPICS_PER_BAND).every((o) => o === 'true')).toBe(true);
    expect(open[FREE_TOPICS_PER_BAND]).toBe('false');
    expect(within(islands()[FREE_TOPICS_PER_BAND] as HTMLElement).getByText('Cần Pro')).toBeTruthy();
  });

  it('bản đồ đánh dấu "Đang ở đây" ở đảo mở đầu tiên chưa xong, kèm tiến độ và luật chơi; bấm đảo khoá thì giải thích lý do', () => {
    const done = { stars: [1, 1, 1, 1, 1] };
    wrap(<Harness initial={{ adventure: { t1: done } }} />);
    expect(islands().map((i) => i.getAttribute('data-current'))).toEqual(['false', 'true', 'false', 'false']);
    expect(within(islands()[1] as HTMLElement).getByText('Đang ở đây')).toBeTruthy();
    expect(within(screen.getByRole('progressbar')).queryByText('x')).toBeNull();
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('1');
    // Luật chơi gom vào một nút mở hộp thoại (trang gọn trong một màn hình)
    expect(screen.queryByText(/Mỗi đảo có 5 chặng/)).toBeNull();
    click(screen.getByRole('button', { name: 'Luật chơi' }));
    const rules = screen.getByRole('dialog', { name: 'Luật chơi' });
    expect(within(rules).getByText(/Mỗi đảo có 5 chặng/)).toBeTruthy();
    click(within(rules).getByRole('button', { name: 'Đóng' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    // Panel chi tiết mặc định là đảo hiện tại (đảo 2): đủ 5 chặng; chọn đảo 4 (khoá) thì không có chặng nào
    expect(stageBtns()).toHaveLength(5);
    click(within(islands()[3] as HTMLElement).getByRole('button'));
    expect(stageBtns()).toHaveLength(0);
    expect(screen.getByText('Hoàn thành đảo trước để mở')).toBeTruthy();
  });

  it('chia vùng 10 đảo: có tên vùng, bấm tên vùng khác thì hiện đảo của vùng đó (đảo vùng sau vẫn khoá tuần tự)', () => {
    const many = Array.from({ length: 12 }, (_, i) => topic(`z${i + 1}`)).flat();
    const Big: React.FC = () => {
      const [stats, setStats] = useState<UserStats>(() => emptyStats());
      return <AdventureMap words={many} band="0-3.0" stats={stats} onStatsUpdate={setStats} onFinishRound={vi.fn()} onExit={vi.fn()} />;
    };
    wrap(<Big />);
    expect(islands()).toHaveLength(10);
    expect(screen.getByTestId('region-name').textContent).toBe('Làng Khởi Đầu');
    const btns = screen.getAllByTestId('region-btn');
    expect(btns).toHaveLength(2);
    expect(screen.getByText('Vùng 1/2')).toBeTruthy();
    click(btns[1]);
    expect(screen.getByTestId('region-name').textContent).toBe('Đồng Cỏ Xanh');
    expect(islands()).toHaveLength(2);
    expect(islands()[0].textContent).toContain('11. Đảo z11');
    expect(islands()[0].getAttribute('data-open')).toBe('false');
    expect(stageBtns()).toHaveLength(0);
  });

  it('đổi cấp độ hiện các đảo của cấp đó', () => {
    wrap(<Harness />);
    click(screen.getByRole('tab', { name: '3.5-5.0' }));
    expect(islands()).toHaveLength(1);
    expect(islands()[0].textContent).toContain('Đảo o1');
  });
});
