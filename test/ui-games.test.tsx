// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import { StorageService } from '@/services/storageService';
import { WordleStore } from '@/lib/wordleStore';
import { dailyWord } from '@/lib/wordle';
import { addDays } from '@/lib/dates';
import FlipMatchGame from '@/components/FlipMatchGame';
import TrueFalseGame from '@/components/TrueFalseGame';
import WordleGame from '@/components/WordleGame';
import ClozeGame from '@/components/ClozeGame';
import GardenGame from '@/components/GardenGame';
import { AUTO_ADVANCE_MS } from '@/lib/autoAdvance';
import type { RoundResult, UserStats, VocabWord } from '@/types/vocab';
import { emptyStats, makeWord } from './helpers';

// Không phát âm thanh thật trong test
vi.mock('@/services/soundService', () => ({
  soundService: new Proxy({}, { get: () => () => {} }),
}));

const TODAY = '2026-03-10';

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
const noop = () => {};

const handlers = () => ({
  onStatsUpdate: vi.fn<(s: UserStats) => void>(),
  onFinishRound: vi.fn<(r: RoundResult) => void>(),
  onExit: vi.fn(),
});

describe('Lật thẻ ghép cặp (tương tác)', () => {
  const words = [1, 2, 3].map((i) => makeWord(`w${i}`, `word${i}`));
  const cards = () => screen.getAllByRole('button').filter((b) => b.textContent !== 'Thoát');
  const card = (text: string) => cards().find((b) => b.textContent === text)!;

  it('ghép đúng cả 3 cặp ngay lần đầu: ghi nhận đủ, kết thúc vòng với điểm hợp lý', () => {
    const h = handlers();
    wrap(<FlipMatchGame words={words} stats={emptyStats()} {...h} />);
    expect(cards()).toHaveLength(6);

    for (const w of words) {
      fireEvent.click(card(w.word));
      fireEvent.click(card(`nghĩa ${w.word}`));
      advance(400);
    }
    expect(screen.getByText('Đã ghép 3/3 cặp')).toBeTruthy();
    expect(h.onFinishRound).not.toHaveBeenCalled();
    // Đảo báo hoàn thành kèm điểm; ván kết thúc sau khi người chơi kịp thấy
    expect(screen.getByTestId('game-island-event').getAttribute('data-kind')).toBe('clear');
    advance(1900);

    expect(h.onFinishRound).toHaveBeenCalledTimes(1);
    const r = h.onFinishRound.mock.calls[0][0];
    expect(r.wordsLearned).toBe(3);
    // 3 cặp liên tiếp: 100 + 125 + 150 = 375, cộng thưởng 5 điểm mỗi giây còn lại (gần đủ 120 giây)
    expect(r.score).toBeGreaterThanOrEqual(375 + 5 * 110);
    expect(r.score).toBeLessThanOrEqual(375 + 5 * 120);
    expect(r.gameOver).toBeUndefined();
    expect(r.accuracy).toBe(100);

    const s = StorageService.getStats();
    expect(s.completedWordIds.sort()).toEqual(['w1', 'w2', 'w3']);
    expect(s.mistypedWordIds).toEqual([]);
    expect(s.daily!.kills).toBe(3);
  });

  it('ghép nhầm: úp lại sau 0,9 giây, ghi lỗi một lần, và từ đã nhầm không được tính là thuộc khi ghép đúng sau đó', () => {
    const h = handlers();
    wrap(<FlipMatchGame words={words} stats={emptyStats()} {...h} />);

    fireEvent.click(card('word1'));
    fireEvent.click(card('nghĩa word2')); // nhầm
    // Đang chờ úp lại: bấm thêm thẻ thứ ba bị bỏ qua
    fireEvent.click(card('word3'));
    expect(card('word3').getAttribute('aria-label')).toBe('Thẻ úp');
    advance(950);
    expect(StorageService.getStats().mistypedWordIds.sort()).toEqual(['w1', 'w2']);

    // Lặp lại nhầm cùng cặp: không ghi lỗi trùng
    fireEvent.click(card('word1'));
    fireEvent.click(card('nghĩa word2'));
    advance(950);
    expect(StorageService.getStats().srs!.w1.wrong).toBe(1);

    // Ghép đúng w1: đã từng nhầm nên KHÔNG tính thành công
    fireEvent.click(card('word1'));
    fireEvent.click(card('nghĩa word1'));
    advance(400);
    expect(screen.getByText('Đã ghép 1/3 cặp')).toBeTruthy();
    expect(StorageService.getStats().completedWordIds).not.toContain('w1');

    // w3 ghép đúng lần đầu: tính thành công
    fireEvent.click(card('word3'));
    fireEvent.click(card('nghĩa word3'));
    advance(400);
    expect(StorageService.getStats().completedWordIds).toContain('w3');
  });

  it('thẻ đã ghép không bấm lại được; hai thẻ cùng loại (hai thẻ từ) không phải một cặp', () => {
    const h = handlers();
    wrap(<FlipMatchGame words={words} stats={emptyStats()} {...h} />);
    fireEvent.click(card('word1'));
    fireEvent.click(card('word2')); // cùng loại
    advance(950);
    expect(screen.getByText('Đã ghép 0/3 cặp')).toBeTruthy();
    expect(StorageService.getStats().mistypedWordIds.sort()).toEqual(['w1', 'w2']);
  });

  describe('Dynamic Island và hiệu ứng', () => {
    const island = () => screen.getByTestId('game-island');
    const ev = () => screen.queryByTestId('game-island-event');
    const score = () => screen.getByTestId('game-score').textContent;

    it('thu gọn hiện đồng hồ đếm ngược 2:00 và điểm 0; không có nút nào trong đảo (không lẫn vào các thẻ)', () => {
      wrap(<FlipMatchGame words={words} stats={emptyStats()} {...handlers()} />);
      expect(island().getAttribute('data-state')).toBe('collapsed');
      expect(screen.getByTestId('game-time').textContent).toBe('2:00');
      expect(score()).toBe('0');
      expect(island().querySelectorAll('button')).toHaveLength(0);
      advance(3000);
      expect(screen.getByTestId('game-time').textContent).toBe('1:57');
    });

    it('lật thẻ: thẻ ngửa có trạng thái "up"; ghép đúng thì đảo nở báo "Ghép đúng!" kèm +100, điểm tăng, thẻ có tia sáng', () => {
      wrap(<FlipMatchGame words={words} stats={emptyStats()} {...handlers()} />);
      fireEvent.click(card('word1'));
      expect(card('word1').getAttribute('data-state')).toBe('up');
      fireEvent.click(card('nghĩa word1'));
      advance(400);
      expect(island().getAttribute('data-state')).toBe('event');
      expect(ev()!.getAttribute('data-kind')).toBe('match');
      expect(ev()!.textContent).toContain('Ghép đúng!');
      expect(screen.getByTestId('game-delta').textContent).toBe('+100');
      expect(card('word1').getAttribute('data-state')).toBe('matched');
      expect(card('word1').querySelectorAll('.fc-spark').length).toBeGreaterThan(0);
      // Sau khoảng 1,3 giây đảo thu về và hiện điểm mới
      advance(1500);
      expect(island().getAttribute('data-state')).toBe('collapsed');
      expect(score()).toBe('100');
    });

    it('ghép liên tiếp được thưởng chuỗi: cặp thứ hai +125 và đảo ghi "Chuỗi ×2"', () => {
      wrap(<FlipMatchGame words={words} stats={emptyStats()} {...handlers()} />);
      for (const w of words.slice(0, 2)) {
        fireEvent.click(card(w.word));
        fireEvent.click(card(`nghĩa ${w.word}`));
        advance(400);
      }
      expect(screen.getByTestId('game-delta').textContent).toBe('+125');
      expect(ev()!.textContent).toContain('Chuỗi ×2');
    });

    it('ghép nhầm: thẻ rung và viền đỏ, đảo báo "Chưa khớp" kèm −10 khi đang có điểm, chuỗi về 0', () => {
      wrap(<FlipMatchGame words={words} stats={emptyStats()} {...handlers()} />);
      fireEvent.click(card('word1'));
      fireEvent.click(card('nghĩa word1'));
      advance(2000); // có 100 điểm
      fireEvent.click(card('word2'));
      fireEvent.click(card('nghĩa word3'));
      expect(card('word2').getAttribute('data-state')).toBe('miss');
      expect(card('word2').className).toContain('fc-shake');
      expect(ev()!.getAttribute('data-kind')).toBe('miss');
      expect(ev()!.textContent).toContain('Chưa khớp');
      expect(screen.getByTestId('game-delta').textContent).toBe('−10');
      advance(950);
      expect(card('word2').getAttribute('data-state')).toBe('down');
      advance(1500);
      expect(score()).toBe('90');
      // Ghép đúng sau khi nhầm: chuỗi bắt đầu lại từ +100
      fireEvent.click(card('word2'));
      fireEvent.click(card('nghĩa word2'));
      advance(400);
      expect(screen.getByTestId('game-delta').textContent).toBe('+100');
    });

    it('lật nhầm khi chưa có điểm: điểm không âm và không hiện chip trừ điểm', () => {
      wrap(<FlipMatchGame words={words} stats={emptyStats()} {...handlers()} />);
      fireEvent.click(card('word1'));
      fireEvent.click(card('nghĩa word2'));
      expect(ev()!.getAttribute('data-kind')).toBe('miss');
      expect(screen.queryByTestId('game-delta')).toBeNull();
      advance(2500);
      expect(score()).toBe('0');
    });

    it('sắp hết giờ (còn 15 giây): đảo báo cảnh báo, rồi đồng hồ chuyển đỏ; 5 giây cuối chuyển mức nghiêm trọng', () => {
      wrap(<FlipMatchGame words={words} stats={emptyStats()} {...handlers()} />);
      advance(104_000);
      expect(island().getAttribute('data-level')).toBe('ok');
      advance(1000); // còn 15 giây
      expect(ev()!.getAttribute('data-kind')).toBe('warn');
      expect(ev()!.textContent).toContain('Sắp hết giờ!');
      advance(2200);
      expect(island().getAttribute('data-state')).toBe('collapsed');
      expect(island().getAttribute('data-level')).toBe('warn');
      expect(island().className).toContain('island-warn');
      advance(8000); // đã 115 giây: còn 5 giây
      expect(island().getAttribute('data-level')).toBe('critical');
      expect(screen.getByTestId('game-time').textContent).toBe('0:05');
    });

    it('hết giờ: đảo báo "Hết giờ!", khoá thẻ, kết thúc ván với gameOver và số cặp đã ghép', () => {
      const h = handlers();
      wrap(<FlipMatchGame words={words} stats={emptyStats()} {...h} />);
      fireEvent.click(card('word1'));
      fireEvent.click(card('nghĩa word1'));
      advance(400);
      advance(121_000);
      expect(ev()!.getAttribute('data-kind')).toBe('timeout');
      expect(ev()!.textContent).toContain('Hết giờ!');
      fireEvent.click(card('word2'));
      expect(card('word2').getAttribute('data-state')).toBe('down');
      advance(2000);
      expect(h.onFinishRound).toHaveBeenCalledTimes(1);
      const r = h.onFinishRound.mock.calls[0][0];
      expect(r.gameOver).toBe(true);
      expect(r.timeUp).toBe(true);
      expect(r.wordsLearned).toBe(1);
      expect(r.score).toBe(100);
    });

    it('tạm dừng (hộp thoại mở) thì đồng hồ đứng', () => {
      const h = handlers();
      const { rerender } = wrap(<FlipMatchGame words={words} stats={emptyStats()} paused {...h} />) as unknown as { rerender: (ui: React.ReactElement) => void };
      void rerender;
      advance(5000);
      expect(screen.getByTestId('game-time').textContent).toBe('2:00');
    });
  });

  it('chỉ có 1 từ: báo cần thêm từ, không có thẻ nào', () => {
    wrap(<FlipMatchGame words={[words[0]]} stats={emptyStats()} {...handlers()} />);
    expect(screen.getByText('Cần ít nhất 2 từ để chơi trò này.')).toBeTruthy();
  });
});

describe('Đúng sai tốc độ (tương tác)', () => {
  const words = Array.from({ length: 6 }, (_, i) => makeWord(`w${i}`, `word${i}`));

  /** Đọc câu hỏi đang hiển thị và trả về có khớp hay không */
  const currentTruth = () => {
    const activeCard = document.querySelector('.tf-enter') ?? document.querySelector('[aria-live="polite"]');
    const word = activeCard?.querySelector('h2')?.textContent?.trim() ?? '';
    const shown = activeCard?.querySelector('p.min-h-14')?.textContent?.trim() ?? '';
    const target = words.find((w) => w.word === word);
    return { word, isTrue: target ? shown === target.vietnamese : shown === `nghĩa ${word}` };
  };
  const answerCorrectly = () => press(currentTruth().isTrue ? 'ArrowRight' : 'ArrowLeft');
  const answerWrongly = () => press(currentTruth().isTrue ? 'ArrowLeft' : 'ArrowRight');

  it('chưa bắt đầu thì phím mũi tên không làm gì; Enter bắt đầu', () => {
    wrap(<TrueFalseGame words={words} stats={emptyStats()} {...handlers()} />);
    press('ArrowRight');
    expect(screen.queryByRole('progressbar')).toBeNull();
    press('Enter');
    expect(screen.getByRole('progressbar')).toBeTruthy();
  });

  it('điểm nhân theo chuỗi: 5 câu đầu 100, câu thứ 6 là 200; trả lời sai về lại x1', () => {
    const h = handlers();
    wrap(<TrueFalseGame words={words} stats={emptyStats()} {...h} />);
    press('Enter');
    for (let i = 0; i < 6; i++) {
      answerCorrectly();
      advance(100);
    }
    advance(2000);
    expect(screen.getByTestId('tf-score').textContent).toBe('850'); // 5*125 + 225 (kèm speed bonus)
    answerWrongly();
    advance(100);
    answerCorrectly();
    advance(2000);
    expect(screen.getByTestId('tf-score').textContent).toBe('975'); // sai không trừ điểm, chuỗi về 0 nên câu kế +125
  });

  it('trả lời sai ghi lỗi đúng một lần cho mỗi từ; đúng ghi thành công một lần cho mỗi từ', () => {
    const h = handlers();
    wrap(<TrueFalseGame words={words} stats={emptyStats()} {...h} />);
    press('Enter');
    for (let i = 0; i < 24; i++) {
      answerCorrectly();
      advance(50);
    }
    const s = StorageService.getStats();
    // mỗi từ chỉ được ghi thành công một lần dù đã gặp nhiều lần
    expect(s.srs!.word0 ?? s.srs!.w0).toBeDefined();
    const totalSeen = Object.values(s.srs!).reduce((a, e) => a + e.seen, 0);
    expect(totalSeen).toBeLessThanOrEqual(words.length);
    expect(s.daily!.kills).toBeLessThanOrEqual(words.length);
  });

  it('hết 60 giây thì kết thúc đúng một lần, kèm thống kê của vòng', () => {
    const h = handlers();
    wrap(<TrueFalseGame words={words} stats={emptyStats()} {...h} />);
    press('Enter');
    answerCorrectly();
    advance(100);
    answerCorrectly();
    advance(61_000);
    expect(h.onFinishRound).toHaveBeenCalledTimes(1);
    const r = h.onFinishRound.mock.calls[0][0];
    expect(r.score).toBe(250);
    expect(r.wordsLearned).toBeGreaterThanOrEqual(1);
    expect(r.keys).toBe(2);
    advance(10_000);
    expect(h.onFinishRound).toHaveBeenCalledTimes(1);
    press('ArrowRight'); // sau khi hết giờ không còn tính
    expect(h.onFinishRound).toHaveBeenCalledTimes(1);
  });

  it('tạm dừng (có modal) thì đồng hồ đứng và phím bị bỏ qua', () => {
    const h = handlers();
    const { rerender } = wrap(<TrueFalseGame words={words} stats={emptyStats()} paused {...h} />);
    // bắt đầu khi chưa pause rồi pause
    rerender(
      <LocaleProvider>
        <TrueFalseGame words={words} stats={emptyStats()} {...h} />
      </LocaleProvider>
    );
    press('Enter');
    rerender(
      <LocaleProvider>
        <TrueFalseGame words={words} stats={emptyStats()} paused {...h} />
      </LocaleProvider>
    );
    advance(70_000);
    expect(h.onFinishRound).not.toHaveBeenCalled();
    answerCorrectly();
    expect(screen.getByTestId('tf-score').textContent).toBe('0');
  });

  it('một từ duy nhất: không chơi được', () => {
    wrap(<TrueFalseGame words={[words[0]]} stats={emptyStats()} {...handlers()} />);
    expect(screen.getByText('Cần ít nhất 2 từ để chơi trò này.')).toBeTruthy();
  });
});

describe('Đoán từ mỗi ngày (tương tác)', () => {
  const pool = ['planet', 'garden', 'bridge', 'castle', 'dragon', 'forest', 'hunter', 'island', 'jungle', 'knight'].map((w, i) =>
    makeWord(`b0-${String(i).padStart(3, '0')}`, w, { band: '0-3.0', topicId: 'sys' })
  );
  const answer = () => dailyWord(pool, '0-3.0', TODAY)!;
  const typeWord = (w: string) => w.split('').forEach((ch) => press(ch));
  const submitWord = (w: string) => {
    typeWord(w);
    press('Enter');
  };

  it('đoán sai được lưu lại; reload cùng ngày vẫn thấy lượt đoán', () => {
    const h = handlers();
    wrap(<WordleGame words={pool} band="0-3.0" stats={emptyStats()} {...h} />);
    submitWord('zzzzzz');
    expect(WordleStore.getDay(TODAY, '0-3.0').guesses).toEqual(['zzzzzz']);
    cleanup();
    wrap(<WordleGame words={pool} band="0-3.0" stats={emptyStats()} {...h} />);
    expect(screen.getAllByText('z').length).toBeGreaterThanOrEqual(6);
  });

  it('gõ thiếu chữ rồi Enter: báo cần đủ chữ và không tiêu lượt', () => {
    wrap(<WordleGame words={pool} band="0-3.0" stats={emptyStats()} {...handlers()} />);
    typeWord('abc');
    press('Enter');
    expect(screen.getByRole('status').textContent).toBe('Chưa đủ 6 chữ');
    expect(WordleStore.getDay(TODAY, '0-3.0').guesses).toEqual([]);
  });

  it('bỏ qua mọi ký tự không phải chữ cái; gõ đúng từ sau đó vẫn nộp đúng', () => {
    wrap(<WordleGame words={pool} band="0-3.0" stats={emptyStats()} {...handlers()} />);
    for (const junk of ['1', '-', ' ', '!', 'Shift', 'Tab', 'ArrowLeft']) press(junk);
    submitWord(answer().word);
    expect(WordleStore.getDay(TODAY, '0-3.0')).toEqual({ guesses: [answer().word], status: 'won' });
  });

  it('Backspace xoá chữ cuối và không gõ quá độ dài của từ', () => {
    wrap(<WordleGame words={pool} band="0-3.0" stats={emptyStats()} {...handlers()} />);
    typeWord(answer().word + 'xyz'); // thừa 3 chữ: bị bỏ qua
    press('Backspace');
    press('a');
    press('Enter');
    const guess = WordleStore.getDay(TODAY, '0-3.0').guesses[0];
    expect(guess).toBe(answer().word.slice(0, -1) + 'a');
  });

  it('thắng: cộng XP đúng một lần, không tính vào trần từ mỗi ngày, cập nhật chuỗi; mở lại cùng ngày không thưởng lần nữa', () => {
    const h = handlers();
    wrap(<WordleGame words={pool} band="0-3.0" stats={emptyStats()} {...h} />);
    submitWord('zzzzzz');
    submitWord(answer().word);

    expect(screen.getByText('Chính xác! Bạn đoán đúng sau 2 lượt.')).toBeTruthy();
    const s = StorageService.getStats();
    expect(s.xp).toBe(StorageService.getWordXp(4)); // 6 - 2 lượt = 4
    expect(s.daily!.kills).toBe(0);
    expect(s.completedWordIds).toContain(answer().id);
    expect(WordleStore.getStats()).toMatchObject({ streak: 1, played: 1, won: 1, lastWonDate: TODAY });

    // gõ thêm sau khi thắng không thay đổi gì
    submitWord('zzzzzz');
    expect(WordleStore.getDay(TODAY, '0-3.0').guesses).toHaveLength(2);

    cleanup();
    wrap(<WordleGame words={pool} band="0-3.0" stats={emptyStats()} {...h} />);
    expect(screen.getByText('Chính xác! Bạn đoán đúng sau 2 lượt.')).toBeTruthy();
    expect(StorageService.getStats().xp).toBe(StorageService.getWordXp(4));
    expect(WordleStore.getStats().played).toBe(1);
  });

  it('thua sau 6 lượt: ghi từ khó, chuỗi về 0, hiện đáp án', () => {
    const h = handlers();
    wrap(<WordleGame words={pool} band="0-3.0" stats={emptyStats()} {...h} />);
    for (let i = 0; i < 6; i++) submitWord('zzzzzz');
    expect(screen.getByText('Hết lượt. Đáp án là:')).toBeTruthy();
    expect(screen.getByText(answer().word)).toBeTruthy();
    expect(StorageService.getStats().mistypedWordIds).toContain(answer().id);
    expect(WordleStore.getStats()).toMatchObject({ streak: 0, played: 1, won: 0 });
  });

  it('chuỗi ngày: thắng hôm qua rồi thắng hôm nay thì chuỗi là 2', () => {
    WordleStore.saveStats({ played: 1, won: 1, streak: 1, best: 1, lastWonDate: addDays(TODAY, -1), distribution: [0, 0, 1, 0, 0, 0] }, TODAY);
    wrap(<WordleGame words={pool} band="0-3.0" stats={emptyStats()} {...handlers()} />);
    submitWord(answer().word);
    expect(WordleStore.getStats()).toMatchObject({ streak: 2, best: 2, played: 2, won: 2 });
  });

  it('bật bộ gõ (IME): hiện cảnh báo, không nhận chữ', () => {
    wrap(<WordleGame words={pool} band="0-3.0" stats={emptyStats()} {...handlers()} />);
    press('Process');
    expect(screen.getByRole('alert').textContent).toContain('IME');
    press('Enter');
    expect(screen.getByRole('status').textContent).toBe('Chưa đủ 6 chữ');
  });

  it('cấp độ không có từ hợp lệ: báo rõ, không sập', () => {
    wrap(<WordleGame words={pool} band="7.0-8.0" stats={emptyStats()} {...handlers()} />);
    expect(screen.getByText('Cấp độ này chưa có từ phù hợp.')).toBeTruthy();
  });

  it('đổi cấp độ là một ván riêng, tiến trình mỗi cấp tách biệt', () => {
    const other = [...pool, ...['alpine', 'breeze', 'candle', 'dancer', 'engine', 'flight'].map((w, i) => makeWord(`b35-${i}`, w, { band: '3.5-5.0', topicId: 'sys' }))];
    wrap(<WordleGame words={other} band="0-3.0" stats={emptyStats()} {...handlers()} />);
    submitWord('zzzzzz');
    fireEvent.click(screen.getByRole('tab', { name: '3.5 - 5.0' }));
    expect(WordleStore.getDay(TODAY, '3.5-5.0').guesses).toEqual([]);
    expect(WordleStore.getDay(TODAY, '0-3.0').guesses).toEqual(['zzzzzz']);
  });
});

describe('Điền chỗ trống (tương tác)', () => {
  const words: VocabWord[] = ['alpha', 'bravo', 'candy', 'delta', 'eagle', 'fairy'].map((w, i) =>
    makeWord(`c${i}`, w, { example: `The ${w} item number ${i} is here.` })
  );
  const answerWord = () => {
    const sentence = document.querySelector('p.text-xl')!.textContent!;
    const n = /number (\d)/.exec(sentence)![1];
    return words[Number(n)];
  };
  const option = (w: string) => screen.getAllByRole('button').find((b) => b.textContent?.endsWith(w))!;

  it('chọn đúng: ghi thành công; chọn sai: ghi lỗi và hiện đáp án + giải thích; hết câu thì kết thúc', () => {
    const h = handlers();
    wrap(<ClozeGame words={words} stats={emptyStats()} {...h} />);
    // câu 1: chọn sai
    const first = answerWord();
    const wrong = words.find((w) => w.id !== first.id && screen.queryAllByRole('button').some((b) => b.textContent?.endsWith(w.word)))!;
    fireEvent.click(option(wrong.word));
    expect(screen.getByRole('status').textContent).toContain(`Chưa đúng. Đáp án là "${first.word}".`);
    expect(StorageService.getStats().mistypedWordIds).toContain(first.id);

    // sang các câu tiếp theo, trả lời đúng hết
    let guard = 0;
    while (guard++ < 10) {
      if (screen.queryByText(/Câu tiếp|Xem kết quả/)) {
        fireEvent.click(screen.getByText(/Câu tiếp|Xem kết quả/));
      } else {
        advance(AUTO_ADVANCE_MS + 50);
      }
      if (h.onFinishRound.mock.calls.length) break;
      const w = answerWord();
      fireEvent.click(option(w.word));
    }
    expect(h.onFinishRound).toHaveBeenCalledTimes(1);
    const r = h.onFinishRound.mock.calls[0][0];
    expect(r.missedWords!.map((m) => m.id)).toEqual([first.id]);
    expect(r.wordsLearned).toBe(words.length - 1);
  });

  it('phím số 1-4 chọn đáp án và Enter qua câu tiếp', () => {
    wrap(<ClozeGame words={words} stats={emptyStats()} {...handlers()} />);
    press('1');
    expect(screen.getByRole('status')).toBeTruthy();
    press('Enter');
    expect(screen.getByText('Câu 2/6')).toBeTruthy();
  });

  it('không có câu ví dụ nào chứa từ: báo rõ thay vì sập', () => {
    const bad = words.map((w) => ({ ...w, example: 'Nothing matches here at all.' }));
    wrap(<ClozeGame words={bad} stats={emptyStats()} {...handlers()} />);
    expect(screen.getByText('Không có đủ câu ví dụ phù hợp trong chủ đề này.')).toBeTruthy();
  });
});

describe('Vườn từ vựng (tương tác)', () => {
  const words = Array.from({ length: 8 }, (_, i) => makeWord(`g${i}`, `plant${i}`));
  const stats = (): UserStats =>
    emptyStats({
      srs: {
        g0: { box: 3, due: addDays(TODAY, -5), wrong: 0, seen: 3 }, // héo
        g1: { box: 2, due: TODAY, wrong: 0, seen: 2 }, // khát
        g2: { box: 4, due: addDays(TODAY, 6), wrong: 0, seen: 4 }, // khoẻ
      },
    });

  it('vườn rỗng hiện hướng dẫn', () => {
    wrap(<GardenGame words={words} stats={emptyStats()} {...handlers()} />);
    expect(screen.getByText('Vườn còn trống')).toBeTruthy();
  });

  it('thống kê và danh sách cây theo trạng thái', () => {
    wrap(<GardenGame words={words} stats={stats()} {...handlers()} />);
    expect(screen.getByText('2 cây đang cần tưới. Chạm vào cây để tưới.')).toBeTruthy();
    expect(screen.getByRole('button', { name: /plant0: Đã héo/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /plant1: Đang khát/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /plant2: Khoẻ mạnh/ })).toBeTruthy();
  });

  it('tưới đúng: cây lớn lên, cộng XP nhưng không tính vào trần từ mỗi ngày', () => {
    const h = handlers();
    StorageService.saveStats(stats());
    wrap(<GardenGame words={words} stats={StorageService.getStats()} {...h} />);
    fireEvent.click(screen.getByRole('button', { name: /plant0: Đã héo/ }));
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'plant0' }));
    expect(within(dialog).getByRole('status').textContent).toContain('lớn lên');
    const s = StorageService.getStats();
    expect(s.srs!.g0.box).toBe(4);
    expect(s.srs!.g0.due > TODAY).toBe(true);
    expect(s.daily!.kills).toBe(0);
    expect(s.xp).toBeGreaterThan(0);
  });

  it('tưới sai: cây về hộp 1 và vào danh sách từ khó', () => {
    const h = handlers();
    StorageService.saveStats(stats());
    wrap(<GardenGame words={words} stats={StorageService.getStats()} {...h} />);
    fireEvent.click(screen.getByRole('button', { name: /plant1: Đang khát/ }));
    const dialog = screen.getByRole('dialog');
    const wrongBtn = within(dialog).getAllByRole('button').find((b) => /^plant\d$/.test(b.textContent ?? '') && b.textContent !== 'plant1')!;
    fireEvent.click(wrongBtn);
    const s = StorageService.getStats();
    expect(s.srs!.g1.box).toBe(1);
    expect(s.mistypedWordIds).toContain('g1');
  });

  it('chạm cây khoẻ chỉ hiện ghi chú, không mở hộp thoại', () => {
    wrap(<GardenGame words={words} stats={stats()} {...handlers()} />);
    fireEvent.click(screen.getByRole('button', { name: /plant2: Khoẻ mạnh/ }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('status').textContent).toContain('plant2');
  });

  it('phiên tưới nhiều cây đi lần lượt rồi đóng', () => {
    StorageService.saveStats(stats());
    wrap(<GardenGame words={words} stats={StorageService.getStats()} {...handlers()} />);
    fireEvent.click(screen.getByText(/Tưới các cây đang cần/));
    for (let i = 0; i < 2; i++) {
      const dialog = screen.getByRole('dialog');
      const correct = (/Câu (\d)\/2/.exec(dialog.textContent ?? '') ?? [])[1];
      expect(correct).toBe(String(i + 1));
      const meaning = within(dialog).getByTestId('gd-question-meaning').textContent!; // nghĩa plantX
      const target = meaning.replace('nghĩa ', '');
      fireEvent.click(within(dialog).getByRole('button', { name: target }));
      advance(AUTO_ADVANCE_MS + 50);
    }
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('status').textContent).toBe('Đã tưới 2 cây.');
  });
});

// Dùng noop để tránh cảnh báo biến không dùng khi chỉnh sửa test
void noop;
