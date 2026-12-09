// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import TrueFalseGame from '@/components/games/truefalse/TrueFalseGame';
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

describe('Giao diện Đúng sai tốc độ (TrueFalseGame)', () => {
  const words: VocabWord[] = [
    makeWord('w1', 'apple', { vietnamese: 'quả táo' }),
    makeWord('w2', 'banana', { vietnamese: 'quả chuối' }),
    makeWord('w3', 'cat', { vietnamese: 'con mèo' }),
    makeWord('w4', 'dog', { vietnamese: 'con chó' }),
    makeWord('w5', 'elephant', { vietnamese: 'con voi' }),
    makeWord('w6', 'flower', { vietnamese: 'bông hoa' }),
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
      <TrueFalseGame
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
      <TrueFalseGame
        words={wList}
        stats={stats}
        onStatsUpdate={(s) => setStats(s)}
        onFinishRound={(r) => onFinishRound(r)}
        onExit={vi.fn()}
      />
    );
  };

  const wordMapCache = new WeakMap<VocabWord[], Map<string, string>>();
  const getWordMap = (wList: VocabWord[]) => {
    let map = wordMapCache.get(wList);
    if (!map) {
      map = new Map(wList.map((w) => [w.word, w.vietnamese]));
      wordMapCache.set(wList, map);
    }
    return map;
  };

  /** Đọc câu hỏi đang hiển thị và xác định có khớp nghĩa không */
  const currentTruth = (wList: VocabWord[] = words) => {
    const activeCard = document.querySelector('.tf-enter') ?? document.querySelector('[aria-live="polite"]');
    const word = activeCard?.querySelector('h2')?.textContent?.trim() ?? '';
    const shown = activeCard?.querySelector('p.min-h-14')?.textContent?.trim() ?? '';
    const targetMeaning = getWordMap(wList).get(word);
    return {
      word,
      isTrue: targetMeaning !== undefined ? shown === targetMeaning : false,
    };
  };

  const answerCorrectly = (wList: VocabWord[] = words) => {
    const { isTrue } = currentTruth(wList);
    press(isTrue ? 'ArrowRight' : 'ArrowLeft');
  };

  const answerWrongly = (wList: VocabWord[] = words) => {
    const { isTrue } = currentTruth(wList);
    press(isTrue ? 'ArrowLeft' : 'ArrowRight');
  };

  it('màn bắt đầu: Enter bắt đầu, đảo thu gọn hiện 60s, điểm 0, không có button bên trong đảo', () => {
    wrap(<Harness words={words} />);
    expect(screen.getByText('Đúng sai tốc độ')).toBeTruthy();
    expect(screen.queryByRole('progressbar')).toBeNull();

    press('Enter');

    expect(screen.getByRole('progressbar')).toBeTruthy();
    const island = screen.getByTestId('tf-island');
    expect(island.getAttribute('data-state')).toBe('collapsed');
    expect(screen.getByTestId('island-timer').textContent).toBe('60s');
    expect(screen.getByTestId('tf-score').textContent).toBe('0');
    expect(island.querySelectorAll('button')).toHaveLength(0);
  });

  it('trước khi bắt đầu không có progressbar; sau Enter chỉ có duy nhất một progressbar là Thời gian còn lại', () => {
    wrap(<Harness words={words} />);
    expect(screen.queryAllByRole('progressbar')).toHaveLength(0);

    press('Enter');

    const bars = screen.getAllByRole('progressbar');
    expect(bars).toHaveLength(1);
    expect(bars[0].getAttribute('aria-label')).toBe('Thời gian còn lại');
    expect(bars[0].getAttribute('aria-valuenow')).toBe('60');
    expect(bars[0].getAttribute('aria-valuemin')).toBe('0');
    expect(bars[0].getAttribute('aria-valuemax')).toBe('60');
  });

  it('trả lời đúng: đảo data-kind="good" kèm chip +N, thẻ có lớp bay ra/vào, thông số Chính xác 100%', () => {
    wrap(<Harness words={words} />);
    press('Enter');

    answerCorrectly();

    const island = screen.getByTestId('tf-island');
    expect(island.getAttribute('data-state')).toBe('event');
    const ev = screen.getByTestId('tf-island-event');
    expect(ev.getAttribute('data-kind')).toBe('good');
    expect(screen.getByTestId('tf-delta').textContent).toBe('+125'); // 100 base + 25 speed bonus
    expect(screen.getByTestId('tf-stat-accuracy').textContent).toContain('100%');

    // Thẻ có hiệu ứng
    expect(document.querySelector('.tf-enter')).toBeTruthy();
  });

  it('trả lời sai: đảo data-kind="bad", chuỗi về 0', () => {
    wrap(<Harness words={words} />);
    press('Enter');

    answerCorrectly(); // streak 1
    advance(100);
    answerWrongly(); // trả lời sai

    const island = screen.getByTestId('tf-island');
    expect(island.getAttribute('data-state')).toBe('event');
    const ev = screen.getByTestId('tf-island-event');
    expect(ev.getAttribute('data-kind')).toBe('bad');
    expect(screen.getByTestId('tf-stat-streak').textContent).toContain('0');
  });

  it('chuỗi 5 đúng liên tiếp: sự kiện streak, đồng hồ cộng thêm 3 giây, widget nhân ×2', () => {
    wrap(<Harness words={words} />);
    press('Enter');

    for (let i = 0; i < 4; i++) {
      answerCorrectly();
      advance(100);
    }
    advance(2000); // hết sự kiện đảo cũ

    // Câu thứ 5 đúng (đạt streak 5)
    answerCorrectly();

    const ev = screen.getByTestId('tf-island-event');
    expect(ev.getAttribute('data-kind')).toBe('streak');
    expect(ev.textContent).toContain('Nhân ×2!');
    expect(screen.getByTestId('tf-stat-mult').textContent).toContain('×2');
    expect(screen.getByTestId('tf-stat-time').textContent).toContain('+3s');
  });

  it('trả lời nhanh: có chip điểm thưởng tốc độ và chi tiết Nhanh! +25', () => {
    wrap(<Harness words={words} />);
    press('Enter');

    // Trả lời ngay lập tức (thời gian <= 1.5s)
    answerCorrectly();

    const ev = screen.getByTestId('tf-island-event');
    expect(ev.textContent).toContain('Nhanh! +25');
    expect(screen.getByTestId('tf-delta').textContent).toBe('+125');
  });

  it('bỏ qua câu: phím S giảm lượt, không phạt điểm, không làm đứt chuỗi và không đổi đúng/sai', () => {
    wrap(<Harness words={words} />);
    press('Enter');

    answerCorrectly(); // 1 câu đúng, streak 1
    advance(1500);

    const skipBtn = screen.getByTestId('tf-btn-skip');
    expect(skipBtn.textContent).toContain('3');

    // Bấm phím S để bỏ qua
    press('s');

    const ev = screen.getByTestId('tf-island-event');
    expect(ev.getAttribute('data-kind')).toBe('info');
    expect(ev.textContent).toContain('Bỏ qua câu');

    // Lượt còn 2
    expect(skipBtn.textContent).toContain('2');
    // Chuỗi vẫn là 1
    expect(screen.getByTestId('tf-stat-streak').textContent).toContain('1');
    // Số câu đúng / sai vẫn 1 / 0
    expect(screen.getByTestId('tf-stat-correct').textContent).toContain('1');
  });

  it('còn 10 giây: sự kiện warn, data-level="warn"', () => {
    wrap(<Harness words={words} />);
    press('Enter');

    // Chạy tới mốc 10 giây còn lại (50 giây trôi qua)
    advance(50_000);

    const island = screen.getByTestId('tf-island');
    expect(island.getAttribute('data-level')).toBe('warn');
    const ev = screen.getByTestId('tf-island-event');
    expect(ev.getAttribute('data-kind')).toBe('warn');
    expect(ev.textContent).toContain('Sắp hết giờ!');
  });

  it('hết giờ: sự kiện timeout, onFinishRound được gọi đúng một lần với kết quả hợp lý', () => {
    const onFinish = vi.fn();
    wrap(<Harness words={words} onFinishRound={onFinish} />);
    press('Enter');

    answerCorrectly();
    advance(100);
    answerCorrectly();

    advance(61_000);

    expect(onFinish).toHaveBeenCalledTimes(1);
    const r = onFinish.mock.calls[0][0];
    expect(r.score).toBe(250);
    expect(r.wordsLearned).toBeGreaterThanOrEqual(1);

    advance(5000);
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('paused: đồng hồ đứng và phím bị bỏ qua', () => {
    const onFinish = vi.fn();
    const { rerender } = wrap(<Harness words={words} paused={false} onFinishRound={onFinish} />);
    press('Enter');

    rerender(
      <LocaleProvider>
        <Harness words={words} paused={true} onFinishRound={onFinish} />
      </LocaleProvider>
    );

    advance(20_000);
    expect(onFinish).not.toHaveBeenCalled();
    answerCorrectly();
    expect(screen.getByTestId('tf-score').textContent).toBe('0');
  });

  it('phím tắt: hỗ trợ mũi tên trái/phải, A/D, phím S và Mũi tên lên', () => {
    wrap(<Harness words={words} />);
    press('Enter');

    // Bấm 'a' hoặc 'd'
    const { isTrue } = currentTruth();
    press(isTrue ? 'd' : 'a');

    advance(2000);
    expect(screen.getByTestId('tf-score').textContent).toBe('125');

    // Mũi tên lên để bỏ qua câu
    press('ArrowUp');
    expect(screen.getByTestId('tf-btn-skip').textContent).toContain('2');
  });

  it('bộ từ ít hơn 2: thông báo Cần ít nhất 2 từ để chơi trò này.', () => {
    wrap(<Harness words={[words[0]]} />);
    expect(screen.getByText('Cần ít nhất 2 từ để chơi trò này.')).toBeTruthy();
  });

  it('Harness state thật: stats cập nhật không làm xáo trộn thứ tự order của ván', () => {
    wrap(<Harness words={words} />);
    press('Enter');

    // Câu 1
    const firstWord = currentTruth().word;
    answerCorrectly();
    advance(100);

    // Câu 2: từ mới xuất hiện
    const secondWord = currentTruth().word;
    expect(secondWord).toBeDefined();

    // Stats đã cập nhật trong harness mà không làm crash hay reset ván
    expect(screen.getByTestId('tf-stat-correct').textContent).toContain('1');
    expect(firstWord).not.toBe('');
  });

  it(
    'hồi quy: bấm nhanh liên tục 10 giây thật thì đồng hồ giảm đúng khoảng 10 giây (~50s), không bị chậm',
    () => {
      const finishSpy = vi.fn();
      const manyWords: VocabWord[] = Array.from({ length: 150 }, (_, i) =>
        makeWord(`mw_${i}`, `word_${i}`, { vietnamese: `nghĩa_${i}` })
      );

      wrap(<FlappingHarness words={manyWords} onFinishRound={finishSpy} />);
      press('Enter');

      // Lặp 40 lần: tiến 250ms rồi bấm trả lời (tổng 10s thật: 40 x 250ms = 10,000ms).
      // Luôn trả lời sai để không có bonus thời gian (+3s mỗi tierUp).
      for (let i = 0; i < 40; i++) {
        advance(250);
        answerWrongly(manyWords);
      }

      const bar = screen.getByRole('progressbar');
      const timeLeftVal = Number(bar.getAttribute('aria-valuenow'));
      // Giảm đúng khoảng 10 giây (từ 60s còn ~50s, cho phép sai số ±1s), không phải 57s
      expect(timeLeftVal).toBeGreaterThanOrEqual(49);
      expect(timeLeftVal).toBeLessThanOrEqual(51);
      expect(timeLeftVal).not.toBe(57);
      expect(finishSpy).not.toHaveBeenCalled();
    },
    30_000
  );

  it(
    'hồi quy: tiếp tục bấm nhanh đến hết 60 giây thật thì onFinishRound được gọi đúng một lần và đảo báo timeout',
    () => {
      const finishSpy = vi.fn();
      const manyWords: VocabWord[] = Array.from({ length: 150 }, (_, i) =>
        makeWord(`mw600_${i}`, `word600_${i}`, { vietnamese: `nghĩa600_${i}` })
      );

      wrap(<FlappingHarness words={manyWords} onFinishRound={finishSpy} />);
      press('Enter');

      // Bấm nhanh liên tục trong 60 giây thật (120 lần x 500ms = 60s)
      for (let i = 0; i < 120; i++) {
        advance(500);
        answerWrongly(manyWords);
      }

      // Đã hết 60 giây thật: onFinishRound phải được gọi đúng MỘT lần và đảo báo timeout
      expect(finishSpy).toHaveBeenCalledTimes(1);
      const ev = screen.getByTestId('tf-island-event');
      expect(ev.getAttribute('data-kind')).toBe('timeout');
      expect(ev.textContent).toContain('Hết giờ!');

      // Tiếp tục bấm thêm vài nhịp sau khi đã hết giờ, onFinishRound vẫn không bị gọi lại
      for (let i = 0; i < 6; i++) {
        advance(500);
        answerWrongly(manyWords);
      }
      expect(finishSpy).toHaveBeenCalledTimes(1);
    },
    30_000
  );

  it(
    'widget tf-stat-time hiển thị đúng tiến trình {đã dùng}/4 lần và chuyển thành Đã hết lượt cộng giờ khi đạt 4 lần',
    () => {
      wrap(<Harness words={words} />);
      press('Enter');

      const timeWidget = screen.getByTestId('tf-stat-time');
      // Ban đầu: +0s, 0/4 lần
      expect(timeWidget.textContent).toContain('+0s');
      expect(timeWidget.textContent).toContain('0/4 lần');

      // 5 câu đúng: lên bậc 1 (+3s, 1/4 lần)
      for (let i = 0; i < 5; i++) {
        advance(100);
        answerCorrectly();
      }
      expect(timeWidget.textContent).toContain('+3s');
      expect(timeWidget.textContent).toContain('1/4 lần');

      // 5 câu đúng tiếp (streak 10): lên bậc 2 (+6s, 2/4 lần)
      for (let i = 0; i < 5; i++) {
        advance(100);
        answerCorrectly();
      }
      expect(timeWidget.textContent).toContain('+6s');
      expect(timeWidget.textContent).toContain('2/4 lần');

      // 5 câu đúng tiếp (streak 15): lên bậc 3 (+9s, 3/4 lần)
      for (let i = 0; i < 5; i++) {
        advance(100);
        answerCorrectly();
      }
      expect(timeWidget.textContent).toContain('+9s');
      expect(timeWidget.textContent).toContain('3/4 lần');

      // 5 câu đúng tiếp (streak 20): lên bậc 4 (+12s, Đã hết lượt cộng giờ)
      for (let i = 0; i < 5; i++) {
        advance(100);
        answerCorrectly();
      }
      expect(timeWidget.textContent).toContain('+12s');
      expect(timeWidget.textContent).toContain('Đã hết lượt cộng giờ');
    },
    30_000
  );

  it(
    'giới hạn tổng giờ thưởng tối đa 12s (đồng hồ tối đa 72s) dù dựng lại chuỗi nhiều lần, hết giờ sau > 72s',
    () => {
      const finishSpy = vi.fn();
      // Danh sách 100 từ để câu hỏi xoay vòng mượt mà
      const manyWords: VocabWord[] = Array.from({ length: 100 }, (_, i) =>
        makeWord(`mw_limit_${i}`, `word_limit_${i}`, { vietnamese: `nghĩa_limit_${i}` })
      );

      wrap(<FlappingHarness words={manyWords} onFinishRound={finishSpy} />);
      press('Enter');

      const timeWidget = screen.getByTestId('tf-stat-time');
      const progressBar = screen.getByRole('progressbar');

      // Vòng 1: Trả lời đúng 20 câu liên tiếp (vượt qua các mốc 5, 10, 15, 20 -> đã dùng hết 4 lần cộng giờ)
      for (let i = 0; i < 20; i++) {
        advance(250);
        answerCorrectly(manyWords);
      }

      // Sau 20 câu đúng đầu tiên: đã đạt trần 4 lần thưởng (+12s), aria-valuemax đạt 72s
      expect(timeWidget.textContent).toContain('+12s');
      expect(timeWidget.textContent).toContain('Đã hết lượt cộng giờ');
      expect(Number(progressBar.getAttribute('aria-valuemax'))).toBe(72);

      // Trả lời SAI 1 lần để làm đứt chuỗi (streak về 0)
      advance(250);
      answerWrongly(manyWords);
      expect(screen.getByTestId('tf-stat-streak').textContent).toContain('0');

      // Vòng 2: Trả lời đúng tiếp (dựng lại chuỗi qua các mốc 5, 10, 15, 20)
      // Tại mốc chuỗi 5 (bậc nhân ×2), sự kiện lên bậc xuất hiện nhưng KHÔNG được cộng +3 giây
      for (let i = 0; i < 4; i++) {
        advance(250);
        answerCorrectly(manyWords);
      }
      advance(1500); // hết sự kiện đảo cũ
      advance(250);
      answerCorrectly(manyWords); // đạt streak 5

      const evTier2 = screen.getByTestId('tf-island-event');
      expect(evTier2.getAttribute('data-kind')).toBe('streak');
      expect(evTier2.textContent).toContain('Nhân ×2!');
      expect(evTier2.textContent).not.toContain('+3 giây');

      // Hoàn thành nốt 15 câu đúng của vòng 2 (đạt streak 20)
      for (let i = 0; i < 15; i++) {
        advance(250);
        answerCorrectly(manyWords);
      }

      // Vẫn không bị cộng thêm giờ: giữ nguyên +12s và aria-valuemax = 72s
      expect(timeWidget.textContent).toContain('+12s');
      expect(Number(progressBar.getAttribute('aria-valuemax'))).toBe(72);

      // Vòng 3: Tiếp tục SAI 1 lần rồi ĐÚNG 20 câu nữa để lặp lại việc dựng chuỗi lần 3 qua cả 4 mốc
      advance(250);
      answerWrongly(manyWords);
      for (let i = 0; i < 20; i++) {
        advance(250);
        answerCorrectly(manyWords);
      }

      // Khẳng định các điều kiện cốt lõi:
      // 1. Tổng giờ cộng thêm KHÔNG vượt 12s
      expect(timeWidget.textContent).toContain('+12s');
      expect(timeWidget.textContent).not.toContain('+15s');
      expect(timeWidget.textContent).not.toContain('+24s');
      expect(timeWidget.textContent).not.toContain('+36s');
      // 2. aria-valuemax của thanh thời gian KHÔNG vượt 72s
      expect(Number(progressBar.getAttribute('aria-valuemax'))).toBeLessThanOrEqual(72);
      expect(Number(progressBar.getAttribute('aria-valuemax'))).toBe(72);
      // 3. Số lần lên bậc được cộng giờ ≤ 4 (thể hiện bằng nhãn hết lượt)
      expect(timeWidget.textContent).toContain('Đã hết lượt cộng giờ');

      // Tính đến lúc này, tổng thời gian trôi qua:
      // 20 * 250ms + 250ms + 4 * 250ms + 1500ms + 250ms + 15 * 250ms + 250ms + 20 * 250ms
      // = 5s + 0.25s + 1s + 1.5s + 0.25s + 3.75s + 0.25s + 5s = 17 giây.
      // Vì timeLimit tối đa là 72s, trận đấu vẫn chưa kết thúc tại 17 giây:
      expect(finishSpy).not.toHaveBeenCalled();

      // Để đồng hồ trôi hết thời gian (thêm 60 giây -> tổng ~77s > 72s tối đa)
      advance(60_000);

      // onFinishRound được gọi đúng MỘT lần và đảo báo timeout
      expect(finishSpy).toHaveBeenCalledTimes(1);
      const timeoutEv = screen.getByTestId('tf-island-event');
      expect(timeoutEv.getAttribute('data-kind')).toBe('timeout');
      expect(timeoutEv.textContent).toContain('Hết giờ!');

      // Advance thêm thời gian, onFinishRound vẫn không bị gọi lại
      advance(5_000);
      expect(finishSpy).toHaveBeenCalledTimes(1);
    },
    30_000
  );
});
