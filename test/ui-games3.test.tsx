// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import { StorageService } from '@/services/storageService';
import BalloonRescueGame from '@/components/BalloonRescueGame';
import WhackGame from '@/components/WhackGame';
import WeeklyBossGame from '@/components/WeeklyBossGame';
import { isoWeekKey } from '@/lib/dates';
import { mulberry32 } from '@/lib/rng';
import { BOSS_HP, HEARTS, bossScore, initBattle, answerBattle } from '@/lib/boss';
import { AUTO_ADVANCE_MS } from '@/lib/autoAdvance';
import type { RoundResult, UserStats, VocabWord } from '@/types/vocab';
import { emptyStats, makeWord } from './helpers';

vi.mock('@/services/soundService', () => ({ soundService: new Proxy({}, { get: () => () => {} }) }));

const TODAY = '2026-03-10';
const WEEK = isoWeekKey(TODAY);

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(new Date(`${TODAY}T12:00:00`));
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

describe('Giải cứu bằng chữ (tương tác)', () => {
  const words = ['river', 'stone', 'cloud'].map((w, i) => makeWord(`b${i}`, w));
  /** Từ đang được hỏi, suy ra từ gợi ý nghĩa và tra trong words */
  const currentVocabWord = (): VocabWord => {
    const clue = document.querySelector('p.text-base.font-semibold')?.textContent?.trim() ?? '';
    const found = words.find((w) => w.vietnamese === clue || clue === `nghĩa ${w.word}`);
    if (!found) {
      const foundByWord = words.find((w) => clue.includes(w.word));
      if (foundByWord) return foundByWord;
      throw new Error(`Cannot find word for clue: "${clue}"`);
    }
    return found;
  };
  const currentWord = () => currentVocabWord().word;
  const solveWord = () => {
    const w = currentWord();
    const letters = Array.from(new Set(w.split('').filter((c: string) => /^[a-z]$/.test(c))));
    letters.forEach((c: string) => {
      const btn = screen.queryByRole('button', { name: c });
      if (btn) fireEvent.click(btn);
      else press(c);
    });
  };
  const slotText = () => [...document.querySelectorAll('[aria-label="Từ cần đoán"] > span')].map((s) => s.textContent).join('');

  it('đoán đủ chữ thì thắng, ghi thành công; Enter sang từ tiếp theo', () => {
    const h = handlers();
    wrap(<BalloonRescueGame words={words} stats={emptyStats()} {...h} />);
    solveWord();
    expect(screen.getAllByText('Giải cứu thành công!')[0]).toBeTruthy();
    expect(StorageService.getStats().completedWordIds).toHaveLength(1);
    press('Enter');
    expect(screen.getByText('Từ 2 / 3')).toBeTruthy();
  });

  it('đoán sai 6 lần thì thua, lộ đáp án và ghi vào từ khó; chữ lặp và ký tự lạ không bị phạt', () => {
    const h = handlers();
    wrap(<BalloonRescueGame words={words} stats={emptyStats()} {...h} />);
    const w = currentWord();
    const wrongs = [...'zqxjkvwbyp'].filter((c) => !w.includes(c));
    press(wrongs[0]);
    press(wrongs[0]); // lặp
    press('1');
    press('Shift');
    expect(screen.getAllByText('Còn 5 bóng')[0]).toBeTruthy();
    wrongs.slice(1, 6).forEach(press);
    expect(screen.getAllByText(`Khinh khí cầu đã rơi! Đáp án là "${w}".`)[0]).toBeTruthy();
    expect(StorageService.getStats().mistypedWordIds).toHaveLength(1);
    expect(slotText().toLowerCase()).toBe(w); // đã lộ đáp án
    press('a'); // sau khi thua không nhận thêm
    expect(screen.getAllByText('Còn 0 bóng')[0]).toBeTruthy();
  });

  it('chơi hết các từ thì kết thúc vòng với thống kê đúng', () => {
    const h = handlers();
    wrap(<BalloonRescueGame words={words} stats={emptyStats()} {...h} />);
    for (let i = 0; i < 3; i++) {
      solveWord();
      press('Enter');
    }
    expect(h.onFinishRound).toHaveBeenCalledTimes(1);
    const r = h.onFinishRound.mock.calls[0][0];
    expect(r.wordsLearned).toBe(3);
    expect(r.accuracy).toBe(100);
    expect(StorageService.getStats().completedWordIds.sort()).toEqual(['b0', 'b1', 'b2']);
  });

  it('bật bộ gõ (IME): cảnh báo và không nhận chữ', () => {
    wrap(<BalloonRescueGame words={words} stats={emptyStats()} {...handlers()} />);
    press('Process');
    expect(screen.getByRole('alert').textContent).toContain('IME');
  });

  it('bàn phím ảo bấm được và chữ đã dùng bị khoá', () => {
    wrap(<BalloonRescueGame words={words} stats={emptyStats()} {...handlers()} />);
    const w = currentWord();
    const btn = screen.getByRole('button', { name: w[0] });
    fireEvent.click(btn);
    expect((btn as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('Đập chuột (tương tác)', () => {
  // Trò này sinh lỗ ngẫu nhiên: cố định chuỗi ngẫu nhiên để test không chập chờn khi máy chạy nặng
  beforeEach(() => {
    vi.spyOn(Math, 'random').mockImplementation(mulberry32(7));
  });
  afterEach(() => vi.restoreAllMocks());
  const words = ['alpha', 'bravo', 'candy', 'delta'].map((w, i) => makeWord(`m${i}`, w, { topicId: 'topic-x', topicName: 'Topic X' }));
  const mole = (target: boolean) =>
    screen.queryAllByRole('button').find((b) => {
      const label = b.getAttribute('aria-label') ?? '';
      const isTarget = words.some((w) => w.word === label);
      const isWord = isTarget || (/^[a-z][a-z -]+$/.test(label) && !label.startsWith('lỗ'));
      return isWord && isTarget === target && label !== 'Thoát';
    });
  const waitFor = (target: boolean) => {
    for (let i = 0; i < 60 && !mole(target); i++) advance(120);
    return mole(target)!;
  };
  const start = () => press('Enter');

  it('đập từ đúng chủ đề được điểm và ghi thành công; đập từ khác mất tim', () => {
    const h = handlers();
    wrap(<WhackGame words={words} stats={emptyStats()} {...h} />);
    start();
    fireEvent.click(waitFor(true));
    expect(screen.getByText(/Điểm: 100/)).toBeTruthy();
    expect(StorageService.getStats().completedWordIds.length).toBe(1);

    expect(screen.getByLabelText('3 mạng')).toBeTruthy();
    fireEvent.click(waitFor(false));
    expect(screen.getByLabelText('2 mạng')).toBeTruthy();
    expect(StorageService.getStats().mistypedWordIds).toEqual([]); // từ nhiễu của chủ đề khác không vào sổ tay
  });

  it('mỗi từ đúng chỉ ghi thành công một lần dù đập nhiều lần', () => {
    wrap(<WhackGame words={[words[0], words[1]]} stats={emptyStats()} {...handlers()} />);
    start();
    for (let i = 0; i < 8; i++) {
      const m = mole(true);
      if (m) fireEvent.click(m);
      advance(1500);
    }
    const s = StorageService.getStats();
    expect(s.completedWordIds.length).toBeLessThanOrEqual(2);
    expect(s.daily!.kills).toBeLessThanOrEqual(2);
  });

  it('đập nhầm 3 lần thì kết thúc với gameOver; hết 45 giây thì kết thúc một lần', () => {
    const h = handlers();
    wrap(<WhackGame words={words} stats={emptyStats()} {...h} />);
    start();
    for (let i = 0; i < 3; i++) {
      fireEvent.click(waitFor(false));
      advance(600); // để quả vừa đập chui xuống, tránh đập trúng chính nó lần nữa
    }
    expect(h.onFinishRound).toHaveBeenCalledTimes(1);
    expect(h.onFinishRound.mock.calls[0][0].gameOver).toBe(true);

    cleanup();
    const h2 = handlers();
    wrap(<WhackGame words={words} stats={emptyStats()} {...h2} />);
    start();
    advance(46_000);
    expect(h2.onFinishRound).toHaveBeenCalledTimes(1);
    expect(h2.onFinishRound.mock.calls[0][0].gameOver).toBe(false);
    advance(20_000);
    expect(h2.onFinishRound).toHaveBeenCalledTimes(1);
  });

  it('phím Q W E / A S D / Z X C đập đúng lỗ tương ứng', () => {
    wrap(<WhackGame words={words} stats={emptyStats()} {...handlers()} />);
    start();
    for (let i = 0; i < 60 && !mole(true); i++) advance(120);
    const m = mole(true)!;
    const holeIdx = screen.getAllByRole('button').filter((b) => b.textContent !== 'Thoát').indexOf(m);
    const key = ['q', 'w', 'e', 'a', 's', 'd', 'z', 'x', 'c'][holeIdx];
    press(key);
    expect(screen.getByText(/Điểm: 100/)).toBeTruthy();
  });

  it('thiếu từ (rỗng): báo rõ, không sập', () => {
    wrap(<WhackGame words={[]} stats={emptyStats()} {...handlers()} />);
    expect(screen.getByText('Không đủ từ để chơi trò này.')).toBeTruthy();
  });

  it('tạm dừng (có modal) thì đồng hồ đứng', () => {
    const h = handlers();
    const { rerender } = wrap(<WhackGame words={words} stats={emptyStats()} {...h} />);
    start();
    rerender(
      <LocaleProvider>
        <WhackGame words={words} stats={emptyStats()} paused {...h} />
      </LocaleProvider>
    );
    advance(60_000);
    expect(h.onFinishRound).not.toHaveBeenCalled();
  });
});

describe('Trùm cuối tuần (tương tác)', () => {
  const words = Array.from({ length: 12 }, (_, i) => makeWord(`k${i}`, `monster${String.fromCharCode(97 + i)}`));
  const hungryStats = (n = 6): UserStats =>
    emptyStats({ weeklyMisses: { [WEEK]: Object.fromEntries(words.slice(0, n).map((w, i) => [w.id, n - i])) } });
  const answerQuestion = (correct: boolean) => {
    const heading = screen.getByRole('heading', { level: 3 }).textContent!;
    const buttons = screen.getAllByRole('button').filter((b) => /^\d/.test(b.textContent ?? ''));
    // kiểu 1: tiêu đề là từ, lựa chọn là nghĩa; kiểu 2: tiêu đề là nghĩa, lựa chọn là từ
    const rightText = heading.startsWith('nghĩa ') ? heading.replace('nghĩa ', '') : `nghĩa ${heading}`;
    const right = buttons.find((b) => b.textContent!.replace(/^\d/, '') === rightText)!;
    const wrong = buttons.find((b) => b !== right)!;
    fireEvent.click(correct ? right : wrong);
  };

  it('không đủ từ sai: hiện trùm đang đói và hướng dẫn, không cho chiến đấu', () => {
    wrap(<WeeklyBossGame words={words} stats={emptyStats()} {...handlers()} />);
    expect(screen.getByText(/Trùm tuần này đang đói/)).toBeTruthy();
    expect(screen.queryByText(/Chiến đấu/)).toBeNull();
    press('Enter');
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('có đủ từ sai: hiện danh sách từ mồi và cho chiến đấu', () => {
    wrap(<WeeklyBossGame words={words} stats={hungryStats()} {...handlers()} />);
    expect(screen.getByText(/Trùm hỏi 6 từ/)).toBeTruthy();
    expect(screen.getByText('monstera')).toBeTruthy();
    press('Enter');
    expect(screen.getByText(/Câu 1\//)).toBeTruthy();
  });

  it('trả lời đúng hết thì hạ trùm: ghi kết quả tuần, thưởng XP đúng một lần, báo điểm xếp hạng', () => {
    const h = handlers();
    StorageService.saveStats(hungryStats()); // từ sai của tuần phải nằm trong kho như khi chơi thật
    wrap(<WeeklyBossGame words={words} stats={StorageService.getStats()} {...h} />);
    press('Enter');
    let guard = 0;
    while (screen.getByRole('progressbar').getAttribute('aria-valuenow') !== '0' && guard++ < 30) {
      answerQuestion(true);
      if (screen.getByRole('progressbar').getAttribute('aria-valuenow') === '0') break;
      press('Enter');
    }
    expect(screen.queryByText(/Kết thúc trận đấu/)).toBeNull();
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('0');
    advance(AUTO_ADVANCE_MS + 50);

    expect(h.onFinishRound).toHaveBeenCalledTimes(1);
    const r = h.onFinishRound.mock.calls[0][0];
    expect(r).toMatchObject({ rankedGame: 'weekly-boss', bossDefeated: true, gameOver: false });
    expect(r.score).toBeGreaterThan(BOSS_HP); // sát thương + thưởng
    const s = StorageService.getStats();
    expect(s.boss![WEEK]).toMatchObject({ defeated: true, best: r.score });
    const xpAfterFirst = s.xp;
    expect(xpAfterFirst).toBeGreaterThanOrEqual(50);

    // Bấm Enter thêm sau khi đã kết thúc: không ghi nhận lần hai
    press('Enter');
    expect(h.onFinishRound).toHaveBeenCalledTimes(1);

    // Đánh lại tuần này: không thưởng XP hạ trùm lần nữa
    cleanup();
    const h2 = handlers();
    wrap(<WeeklyBossGame words={words} stats={StorageService.getStats()} {...h2} />);
    expect(screen.getByText('Bạn đã hạ trùm tuần này')).toBeTruthy();
    const xpBefore = StorageService.getStats().xp;
    press('Enter');
    guard = 0;
    while (screen.getByRole('progressbar').getAttribute('aria-valuenow') !== '0' && guard++ < 30) {
      answerQuestion(true);
      if (screen.getByRole('progressbar').getAttribute('aria-valuenow') === '0') break;
      press('Enter');
    }
    advance(AUTO_ADVANCE_MS + 50);
    const gainedSecond = StorageService.getStats().xp - xpBefore;
    expect(gainedSecond).toBe(xpAfterFirst - 50); // cùng chuỗi câu đúng nên XP từng câu y hệt; chỉ thiếu thưởng 50 hạ trùm lần đầu
    expect(StorageService.getStats().boss![WEEK].defeated).toBe(true);
  });

  it('sai 3 lần thì thua, ghi từ sai vào tuần và sổ tay, trùm hồi máu', () => {
    const h = handlers();
    wrap(<WeeklyBossGame words={words} stats={hungryStats()} {...h} />);
    press('Enter');
    for (let i = 0; i < HEARTS; i++) {
      answerQuestion(false);
      if (i < HEARTS - 1) press('Enter');
    }
    expect(screen.getByText(/Kết thúc trận đấu/)).toBeTruthy();
    press('Enter');
    const r = h.onFinishRound.mock.calls[0][0];
    expect(r).toMatchObject({ gameOver: true, bossDefeated: false, rankedGame: 'weekly-boss' });
    expect(r.missedWords!.length).toBeGreaterThan(0);
    const s = StorageService.getStats();
    expect(s.mistypedWordIds.length).toBeGreaterThan(0);
    expect(Object.keys(s.weeklyMisses![WEEK]).length).toBeGreaterThan(0);
    expect(s.boss![WEEK].defeated).toBe(false);
  });

  it('phần giải thích sau khi trả lời luôn ứng với đúng câu vừa trả lời', () => {
    wrap(<WeeklyBossGame words={words} stats={hungryStats()} {...handlers()} />);
    press('Enter');
    const heading = screen.getByRole('heading', { level: 3 }).textContent!;
    const word = heading.startsWith('nghĩa ') ? heading.replace('nghĩa ', '') : heading;
    answerQuestion(true);
    expect(screen.getByRole('status').textContent).toContain(word);
  });

  it('điểm trận: khớp công thức bossScore', () => {
    let s = initBattle();
    while (s.status === 'fighting') s = answerBattle(s, true, 18);
    expect(bossScore(s, 18)).toBe(s.damage + 200 * s.hearts + 20 * (18 - s.index));
  });
});
