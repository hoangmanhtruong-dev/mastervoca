// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import { clozeScore, speedBonus } from '@/lib/games/cloze';
import ClozeGame from '@/components/games/cloze/ClozeGame';
import { AUTO_ADVANCE_MS } from '@/lib/core/autoAdvance';
import type { RoundResult, UserStats, VocabWord } from '@/types/vocab';
import { emptyStats, makeWord } from './helpers';
import { soundService } from '@/services/soundService';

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

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(new Date(`${TODAY}T12:00:00`));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const wrap = (ui: React.ReactElement) => render(<LocaleProvider>{ui}</LocaleProvider>);
const advance = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const press = (key: string) => act(() => void fireEvent.keyDown(window, { key }));

describe('Giao diện Điền chỗ trống (ClozeGame)', () => {
  const words: VocabWord[] = ['alpha', 'bravo', 'candy', 'delta', 'eagle', 'fairy'].map((w, i) =>
    makeWord(`c${i}`, w, {
      example: `The ${w} item number ${i} is here.`,
      partOfSpeech: 'noun',
      vietnamese: `nghĩa ${w}`,
    })
  );

  /** Xác định từ vựng mục tiêu từ câu hỏi hiện tại trên giao diện */
  const currentTarget = (wordsList: VocabWord[] = words): VocabWord => {
    const p = document.querySelector('p.text-xl');
    if (!p) throw new Error('Không tìm thấy thẻ p.text-xl');
    const text = p.textContent ?? '';
    const match = /number (\d)/.exec(text);
    if (!match) throw new Error(`Không parse được số câu từ "${text}"`);
    const n = Number(match[1]);
    const target = wordsList.find((w) => w.id === `c${n}`);
    if (!target) throw new Error(`Không tìm thấy từ cho id c${n}`);
    return target;
  };

  const optionButtons = (): HTMLButtonElement[] =>
    screen
      .getAllByRole('button')
      .filter((b) => /^[1-4]/.test(b.textContent?.trim() ?? '')) as HTMLButtonElement[];

  const correctOption = (wordsList: VocabWord[] = words): HTMLButtonElement => {
    const target = currentTarget(wordsList);
    const btn = optionButtons().find((b) => b.textContent?.endsWith(target.word));
    if (!btn) throw new Error(`Không tìm thấy option cho từ đúng: ${target.word}`);
    return btn;
  };

  const wrongOption = (wordsList: VocabWord[] = words): HTMLButtonElement => {
    const target = currentTarget(wordsList);
    const btn = optionButtons().find((b) => !b.textContent?.endsWith(target.word) && !b.disabled);
    if (!btn) throw new Error('Không tìm thấy option sai còn khả dụng');
    return btn;
  };

  /** Harness chuẩn với state thật */
  const Harness: React.FC<{
    words: VocabWord[];
    paused?: boolean;
    onFinishRound?: (result: RoundResult) => void;
    onExit?: () => void;
  }> = ({ words: wList, paused = false, onFinishRound = vi.fn(), onExit = vi.fn() }) => {
    const [stats, setStats] = useState<UserStats>(() => emptyStats());
    return (
      <ClozeGame
        words={wList}
        stats={stats}
        paused={paused}
        onStatsUpdate={setStats}
        onFinishRound={onFinishRound}
        onExit={onExit}
      />
    );
  };

  /** Flapping harness: tạo callback mới mỗi lần render để bắt lỗi reset state */
  const FlappingHarness: React.FC<{
    words: VocabWord[];
    onFinishRound?: (result: RoundResult) => void;
  }> = ({ words: wList, onFinishRound = vi.fn() }) => {
    const [stats, setStats] = useState<UserStats>(() => emptyStats());
    return (
      <ClozeGame
        words={wList}
        stats={stats}
        onStatsUpdate={(s) => setStats(s)}
        onFinishRound={(r) => onFinishRound(r)}
        onExit={vi.fn()}
      />
    );
  };

  it('khởi tạo: Dynamic Island thu gọn hiện điểm 0, chip câu 1/6, chỉ có duy nhất 1 progressbar', () => {
    wrap(<Harness words={words} />);
    const island = screen.getByTestId('cz-island');
    expect(island.getAttribute('data-state')).toBe('collapsed');
    expect(screen.getByTestId('cz-score').textContent).toBe('0');
    expect(island.querySelectorAll('button')).toHaveLength(0);

    // Toàn bộ trang chỉ có DUY NHẤT một phần tử role="progressbar"
    const bars = screen.getAllByRole('progressbar');
    expect(bars).toHaveLength(1);
    expect(bars[0].getAttribute('aria-valuenow')).toBe('1');
    expect(bars[0].getAttribute('aria-valuemax')).toBe('6');

    // Đúng 6 widget bento
    expect(screen.getByTestId('cz-stat-accuracy')).toBeTruthy();
    expect(screen.getByTestId('cz-stat-streak')).toBeTruthy();
    expect(screen.getByTestId('cz-stat-speed')).toBeTruthy();
    expect(screen.getByTestId('cz-stat-xp')).toBeTruthy();
    expect(screen.getByTestId('cz-stat-correct')).toBeTruthy();
    expect(screen.getByTestId('cz-stat-hints')).toBeTruthy();

    expect(screen.getByTestId('cz-stat-hints').textContent).toContain('3/3');
  });

  it('chọn đúng: đảo nở data-kind="good", delta đúng công thức, widget cập nhật, phím Enter qua câu 2', () => {
    wrap(<Harness words={words} />);
    fireEvent.click(correctOption());

    const expectedDelta = clozeScore(1, speedBonus(0), 0);
    const island = screen.getByTestId('cz-island');
    expect(island.getAttribute('data-state')).toBe('event');
    const ev = screen.getByTestId('cz-island-event');
    expect(ev.getAttribute('data-kind')).toBe('good');
    expect(screen.getByTestId('cz-delta').textContent).toBe(`+${expectedDelta}`);

    expect(screen.getByTestId('cz-stat-accuracy').textContent).toContain('100%');
    expect(screen.getByRole('status').textContent).toContain('Chính xác!');

    // Đảo thu về sau 1.5s và hiện điểm
    advance(1500);
    expect(island.getAttribute('data-state')).toBe('collapsed');
    expect(screen.getByTestId('cz-score').textContent).toBe(String(expectedDelta));

    // Phím Enter qua câu 2
    press('Enter');
    expect(screen.getByText('Câu 2/6')).toBeTruthy();
  });

  it('chọn sai: đảo nở data-kind="bad", chuỗi về 0, bong bóng sai vỡ và đáp án đúng hiện nổi bật', () => {
    wrap(<Harness words={words} />);
    const target = currentTarget();
    fireEvent.click(wrongOption());

    const island = screen.getByTestId('cz-island');
    expect(island.getAttribute('data-state')).toBe('event');
    const ev = screen.getByTestId('cz-island-event');
    expect(ev.getAttribute('data-kind')).toBe('bad');
    expect(ev.textContent).toContain(`Đáp án: ${target.word}`);

    // Chuỗi combo về 0
    expect(screen.getByTestId('cz-stat-streak').textContent).toContain('0');

    // Hộp status hiển thị giải thích
    expect(screen.getByRole('status').textContent).toContain(`Chưa đúng. Đáp án là "${target.word}".`);

    // Có bong bóng vỡ và đáp án đúng có class highlight + data-state
    expect(document.querySelector('.cz-bubble-pop')).toBeTruthy();
    expect(document.querySelector('.cz-bubble-highlight-correct')).toBeTruthy();
    expect(document.querySelector('[data-state="wrong"]')).toBeTruthy();
    expect(document.querySelector('[data-state="correct"]')).toBeTruthy();
  });

  it('gợi ý (phím H): loại 2 bong bóng sai, trừ lượt, trừ 25 điểm của câu đó', () => {
    wrap(<Harness words={words} />);
    expect(optionButtons().filter((b) => !b.disabled)).toHaveLength(4);

    // Nhấn phím H dùng gợi ý
    press('h');

    // 2 bong bóng sai bị loại
    expect(document.querySelectorAll('.cz-bubble-eliminated')).toHaveLength(2);
    expect(optionButtons().filter((b) => !b.disabled)).toHaveLength(2);

    // Widget gợi ý cập nhật 2/3
    expect(screen.getByTestId('cz-stat-hints').textContent).toContain('2/3');

    // Trả lời đúng: tính theo clozeScore(1, speedBonus(0), 1) = 100 + 10 + 30 - 25 = 115
    const expectedDelta = clozeScore(1, speedBonus(0), 1);
    fireEvent.click(correctOption());
    expect(screen.getByTestId('cz-delta').textContent).toBe(`+${expectedDelta}`);
  });

  it('hết 3 lượt gợi ý thì nút bị khoá và không nhận phím H nữa', () => {
    wrap(<Harness words={words} />);

    // Câu 1: dùng gợi ý
    press('h');
    fireEvent.click(correctOption());
    press('Enter');

    // Câu 2: dùng gợi ý
    press('h');
    fireEvent.click(correctOption());
    press('Enter');

    // Câu 3: dùng gợi ý
    press('h');
    fireEvent.click(correctOption());
    press('Enter');

    // Câu 4: đã hết gợi ý (0/3)
    expect(screen.getByTestId('cz-stat-hints').textContent).toContain('0/3');
    const hintBtn = screen.getByRole('button', { name: /Gợi ý/ });
    expect(hintBtn.getAttribute('disabled')).not.toBeNull();

    // Bấm H không loại thêm bong bóng nào
    press('h');
    expect(document.querySelectorAll('.cz-bubble-eliminated')).toHaveLength(0);
  });

  it('chuỗi 3 câu đúng liên tiếp: sự kiện streak và widget chuỗi chuyển vàng', () => {
    wrap(<Harness words={words} />);

    // Câu 1
    fireEvent.click(correctOption());
    press('Enter');

    // Câu 2
    fireEvent.click(correctOption());
    press('Enter');

    // Câu 3: đạt streak 3
    fireEvent.click(correctOption());
    const ev = screen.getByTestId('cz-island-event');
    expect(ev.getAttribute('data-kind')).toBe('streak');
    expect(ev.textContent).toContain('Chuỗi ×3!');

    // Widget streak có class màu vàng
    const streakWidget = screen.getByTestId('cz-stat-streak');
    expect(streakWidget.className).toContain('widget--yellow');
  });

  it('nghe câu (phím L hoặc nút Volume): gọi soundService.speakWord với câu hoàn chỉnh', () => {
    wrap(<Harness words={words} />);
    const target = currentTarget();

    press('l');
    expect(soundService.speakWord).toHaveBeenCalledWith(target.example);

    const listenBtn = screen.getByRole('button', { name: /Nghe câu/ });
    fireEvent.click(listenBtn);
    expect(soundService.speakWord).toHaveBeenCalledTimes(2);
  });

  it('kéo thả: dragOver viền sáng, drop đúng nhận câu trả lời', () => {
    wrap(<Harness words={words} />);
    const slot = screen.getByLabelText('Chỗ trống');
    const target = currentTarget();

    // Kéo tới gần: slot có class cz-slot-over
    fireEvent.dragOver(slot);
    expect(slot.className).toContain('cz-slot-over');

    fireEvent.dragLeave(slot);
    expect(slot.className).not.toContain('cz-slot-over');

    // Drop đáp án đúng
    fireEvent.drop(slot, {
      dataTransfer: {
        getData: () => target.id,
      },
    });

    expect(screen.getByRole('status').textContent).toContain('Chính xác!');
  });

  it('câu cuối cùng: hoàn thành ván, onFinishRound gọi đúng MỘT lần kèm RoundResult', () => {
    const onFinish = vi.fn();
    wrap(<Harness words={words} onFinishRound={onFinish} />);

    for (let i = 0; i < words.length; i++) {
      fireEvent.click(correctOption());
      advance(AUTO_ADVANCE_MS + 50);
    }

    expect(onFinish).toHaveBeenCalledTimes(1);
    const r = onFinish.mock.calls[0][0];
    expect(r.wordsLearned).toBe(words.length);
    expect(r.accuracy).toBe(100);
    expect(r.score).toBeGreaterThan(0);

    // Nhấn Enter sau khi xong không gọi lại onFinishRound
    press('Enter');
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('đúng → không có nút tiếp và sau timer sang câu kế; sai → có nút tiếp và KHÔNG tự chuyển', () => {
    wrap(<Harness words={words} />);
    expect(screen.getByText('Câu 1/6')).toBeTruthy();

    // Câu 1: đúng
    fireEvent.click(correctOption());
    expect(screen.getByRole('status').textContent).toContain('Chính xác!');
    expect(screen.queryByRole('button', { name: /Câu tiếp \(Enter\)/ })).toBeNull();

    advance(AUTO_ADVANCE_MS - 200);
    expect(screen.getByText('Câu 1/6')).toBeTruthy();

    advance(250);
    expect(screen.getByText('Câu 2/6')).toBeTruthy();

    // Câu 2: sai
    const target2 = currentTarget();
    fireEvent.click(wrongOption());
    expect(screen.getByRole('status').textContent).toContain(`Chưa đúng. Đáp án là "${target2.word}".`);

    const nextBtn = screen.getByRole('button', { name: /Câu tiếp \(Enter\)/ });
    expect(nextBtn).toBeTruthy();

    advance(AUTO_ADVANCE_MS + 200);
    expect(screen.getByText('Câu 2/6')).toBeTruthy();

    fireEvent.click(nextBtn);
    expect(screen.getByText('Câu 3/6')).toBeTruthy();
  });

  it('Harness Flapping: state câu hỏi và thứ tự không bị reset khi stats cập nhật liên tục', () => {
    const onFinish = vi.fn();
    wrap(<FlappingHarness words={words} onFinishRound={onFinish} />);

    // Trả lời câu 1
    fireEvent.click(correctOption());
    press('Enter');

    // Đang ở câu 2/6, không bị nhảy ngược về câu 1
    expect(screen.getByText('Câu 2/6')).toBeTruthy();

    // Trả lời câu 2
    fireEvent.click(correctOption());
    press('Enter');

    // Đang ở câu 3/6
    expect(screen.getByText('Câu 3/6')).toBeTruthy();
  });
});
