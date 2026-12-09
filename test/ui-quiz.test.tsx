// @vitest-environment jsdom
import React from 'react';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import { StorageService } from '@/services/storageService';
import { QuizArena } from '@/components/games/quiz/QuizArena';
import { AUTO_ADVANCE_MS } from '@/lib/core/autoAdvance';
import type { RoundResult, UserStats, VocabWord } from '@/types/vocab';
import { emptyStats, makeWord } from './helpers';

// Mock soundService không phát âm thanh thật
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

const handlers = () => ({
  onStatsUpdate: vi.fn<(s: UserStats) => void>(),
  onFinishRound: vi.fn<(r: RoundResult) => void>(),
  onExit: vi.fn(),
});

describe('Trò Kiểm tra (QuizArena)', () => {
  const words = [
    makeWord('w1', 'apple', { vietnamese: 'quả táo' }),
    makeWord('w2', 'banana', { vietnamese: 'quả chuối' }),
    makeWord('w3', 'cat', { vietnamese: 'con mèo' }),
    makeWord('w4', 'dog', { vietnamese: 'con chó' }),
  ];

  function currentTarget(wordsList: VocabWord[] = words): {
    type: 'meaning' | 'word' | 'listen';
    word: VocabWord;
    expectedAnswer: string;
  } {
    const input = screen.queryByPlaceholderText('Gõ từ bạn nghe được…');
    if (input) {
      const target = wordsList.find((w) => screen.queryAllByText(w.vietnamese).length > 0);
      if (!target) throw new Error('Không tìm thấy từ cho câu listen');
      return { type: 'listen', word: target, expectedAnswer: target.word };
    }

    const h2 = screen.getByRole('heading', { level: 2 });
    const title = h2.textContent?.trim() ?? '';

    const meaningTarget = wordsList.find((w) => w.word === title);
    if (meaningTarget) {
      return { type: 'meaning', word: meaningTarget, expectedAnswer: meaningTarget.vietnamese };
    }

    const wordTarget = wordsList.find((w) => w.vietnamese === title);
    if (wordTarget) {
      return { type: 'word', word: wordTarget, expectedAnswer: wordTarget.word };
    }

    throw new Error(`Không xác định được từ đang hỏi với tiêu đề: "${title}"`);
  }

  function getOptionButtons(): HTMLButtonElement[] {
    return screen
      .getAllByRole('button')
      .filter((b) => /^[1-4]/.test(b.textContent?.trim() ?? '')) as HTMLButtonElement[];
  }

  function correctOption(wordsList: VocabWord[] = words): HTMLButtonElement {
    const target = currentTarget(wordsList);
    const options = getOptionButtons();
    const btn = options.find((b) => b.textContent?.includes(target.expectedAnswer));
    if (!btn) throw new Error(`Không tìm thấy option chứa đáp án đúng: ${target.expectedAnswer}`);
    return btn;
  }

  function wrongOption(wordsList: VocabWord[] = words): HTMLButtonElement {
    const target = currentTarget(wordsList);
    const options = getOptionButtons();
    const btn = options.find((b) => !b.textContent?.includes(target.expectedAnswer));
    if (!btn) throw new Error('Không tìm thấy option sai');
    return btn;
  }

  function answerTyped(value: string) {
    const input = screen.getByPlaceholderText('Gõ từ bạn nghe được…');
    fireEvent.change(input, { target: { value } });
    press('Enter');
  }

  function getQuestionDisplay(wordsList: VocabWord[] = words): string {
    const target = currentTarget(wordsList);
    if (target.type === 'listen') {
      return screen.getByText(target.word.vietnamese).textContent?.trim() ?? '';
    }
    return screen.getByRole('heading', { level: 2 }).textContent?.trim() ?? '';
  }

  const Harness: React.FC<{
    words: VocabWord[];
    onFinishRound?: (result: RoundResult) => void;
    onExit?: () => void;
  }> = ({ words: wList, onFinishRound = vi.fn(), onExit = vi.fn() }) => {
    const [stats, setStats] = React.useState<UserStats>(() => emptyStats());
    return (
      <QuizArena
        words={wList}
        stats={stats}
        onStatsUpdate={setStats}
        onFinishRound={onFinishRound}
        onExit={onExit}
      />
    );
  };

  const harnessWords = [
    makeWord('hw1', 'apple', { vietnamese: 'quả táo' }),
    makeWord('hw2', 'banana', { vietnamese: 'quả chuối' }),
    makeWord('hw3', 'cat', { vietnamese: 'con mèo' }),
    makeWord('hw4', 'dog', { vietnamese: 'con chó' }),
    makeWord('hw5', 'elephant', { vietnamese: 'con voi' }),
    makeWord('hw6', 'flower', { vietnamese: 'bông hoa' }),
  ];

  it('đảo thu gọn hiện đồng hồ và điểm ban đầu; paused thì đồng hồ đứng', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.01);
    const h = handlers();

    const { unmount } = wrap(<QuizArena words={words} stats={emptyStats()} {...h} />);
    const island = screen.getByTestId('quiz-island');
    expect(island.getAttribute('data-state')).toBe('collapsed');
    expect(screen.getByTestId('quiz-score').textContent).toBe('0');
    expect(screen.getByTestId('quiz-time').textContent).toBe('15s');

    // Không có nút bấm nào bên trong Dynamic Island
    expect(island.querySelectorAll('button')).toHaveLength(0);

    // Thời gian trôi 3 giây: đồng hồ giảm còn 12s
    advance(3000);
    expect(screen.getByTestId('quiz-time').textContent).toBe('12s');
    unmount();

    // Thử với paused = true: đồng hồ không giảm
    wrap(<QuizArena words={words} stats={emptyStats()} paused={true} {...h} />);
    expect(screen.getByTestId('quiz-time').textContent).toBe('15s');
    advance(4000);
    expect(screen.getByTestId('quiz-time').textContent).toBe('15s');
  });

  it('trả lời đúng: đáp án đúng chuyển xanh, đảo nở right kèm chip điểm, điểm tăng, chuỗi ≥ 3 phát sự kiện streak', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.01);
    const h = handlers();
    wrap(<QuizArena words={words} stats={emptyStats()} {...h} />);

    // Câu 1: advance đủ lâu (≥ 8s) để không nhận thưởng tốc độ (speedBonus = 0)
    const target1 = currentTarget();
    if (target1.type === 'listen') {
      advance(13000);
      answerTyped(target1.expectedAnswer);
    } else {
      advance(8000);
      fireEvent.click(correctOption());
    }

    // Đảo nở ra sự kiện right thuần
    expect(screen.getByTestId('quiz-island').getAttribute('data-state')).toBe('event');
    const ev = screen.getByTestId('quiz-island-event');
    expect(ev.getAttribute('data-kind')).toBe('right');
    expect(screen.getByTestId('quiz-delta').textContent).toContain('+');

    // Thông số cập nhật
    expect(screen.getByTestId('qz-stat-accuracy').textContent).toContain('100%');
    expect(screen.getByTestId('qz-stat-streak').textContent).toContain('1');

    // Qua câu 2
    press('Enter');

    // Câu 2:
    const target2 = currentTarget();
    if (target2.type === 'listen') {
      answerTyped(target2.expectedAnswer);
    } else {
      fireEvent.click(correctOption());
    }
    expect(screen.getByTestId('qz-stat-streak').textContent).toContain('2');

    // Thu gọn hiện combo ×2
    advance(2000);
    expect(screen.getByTestId('quiz-combo').textContent).toContain('×2');

    // Qua câu 3
    press('Enter');

    // Câu 3: trả lời đúng để đạt streak = 3 (mốc STREAK_MILESTONES đầu tiên)
    const target3 = currentTarget();
    if (target3.type === 'listen') {
      answerTyped(target3.expectedAnswer);
    } else {
      fireEvent.click(correctOption());
    }

    // Đảo nở sự kiện streak khi đạt mốc 3
    const evStreak = screen.getByTestId('quiz-island-event');
    expect(evStreak.getAttribute('data-kind')).toBe('streak');
    expect(evStreak.textContent).toContain('Chuỗi lửa ×3!');
  });

  it('trả lời nhanh (≤ 25% thời gian): đảo nở sự kiện fast kèm thưởng tốc độ +50 và chip điểm +160', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.01);
    const h = handlers();
    wrap(<QuizArena words={words} stats={emptyStats()} {...h} />);

    const target = currentTarget();
    if (target.type === 'listen') {
      answerTyped(target.expectedAnswer);
    } else {
      fireEvent.click(correctOption());
    }

    const ev = screen.getByTestId('quiz-island-event');
    expect(ev.getAttribute('data-kind')).toBe('fast');
    expect(ev.textContent).toContain('Nhanh! +50');
    expect(screen.getByTestId('quiz-delta').textContent).toBe('+160');
  });

  it('trả lời sai: đáp án sai rung và viền đỏ, đáp án đúng nhấp nháy xanh, chuỗi về 0', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.01);
    const h = handlers();
    wrap(<QuizArena words={words} stats={emptyStats()} {...h} />);

    const target = currentTarget();
    if (target.type === 'listen') {
      answerTyped('sai_hoan_toan');
      expect(screen.getByPlaceholderText('Gõ từ bạn nghe được…').className).toContain('fc-shake');
    } else {
      const wrongBtn = wrongOption();
      const correctBtn = correctOption();
      fireEvent.click(wrongBtn);

      // Đáp án sai có class fc-shake
      expect(wrongBtn.className).toContain('fc-shake');

      // Đáp án đúng được tô xanh với nhịp thở
      expect(correctBtn.className).toContain('qz-breathe-ok');
    }

    // Đảo nở ra sự kiện wrong
    expect(screen.getByTestId('quiz-island-event').getAttribute('data-kind')).toBe('wrong');
    expect(screen.getByTestId('qz-stat-streak').textContent).toContain('0');
  });

  it('hết giờ: đếm ngược đến 0 tính là sai, đảo timeout, ghi nhận lỗi từ', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.01);
    const h = handlers();
    wrap(<QuizArena words={words} stats={emptyStats()} {...h} />);

    const target = currentTarget();

    // Đợi hết giờ
    advance(26000);

    // Đảo nở ra sự kiện timeout
    const ev = screen.getByTestId('quiz-island-event');
    expect(ev.getAttribute('data-kind')).toBe('timeout');
    expect(ev.textContent).toContain('Hết giờ!');

    // Có hộp thông báo và nút Câu tiếp
    expect(screen.getByRole('status').textContent).toContain('Hết giờ!');
    expect(StorageService.getStats().mistypedWordIds).toContain(target.word.id);
  });

  it('quyền trợ giúp 50:50: loại 2 đáp án sai, giảm lượt, hết lượt thì khoá nút, hỗ trợ phím H', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.01);
    const h = handlers();
    wrap(<QuizArena words={words} stats={emptyStats()} {...h} />);

    const fiftyBtn = screen.getByLabelText('Trợ giúp 50:50 (phím H)');
    expect(fiftyBtn.textContent).toContain('50:50 (2)');

    // Lấy đáp án đúng trước khi bấm H
    const correctBtn = correctOption();

    // Kích hoạt bằng phím H
    press('h');

    // Đã loại 2 đáp án sai trong 4 options
    const options = getOptionButtons();
    expect(options).toHaveLength(4);
    const disabledOptions = options.filter((b) => b.hasAttribute('disabled'));
    expect(disabledOptions).toHaveLength(2);

    // Đáp án đúng không bị loại
    expect(correctBtn.hasAttribute('disabled')).toBe(false);

    // Lượt còn lại là 1
    expect(screen.getByLabelText('Trợ giúp 50:50 (phím H)').textContent).toContain('50:50 (1)');

    // Đảo nở sự kiện lifeline
    expect(screen.getByTestId('quiz-island-event').getAttribute('data-kind')).toBe('lifeline');
  });

  it('câu nghe-gõ: nút gợi ý chữ lộ thêm chữ cái và trừ điểm, phím H kích hoạt gợi ý', () => {
    // Offset rơi vào câu listen (offset = 2)
    vi.spyOn(Math, 'random').mockReturnValue(0.9);
    const h = handlers();
    wrap(<QuizArena words={words} stats={emptyStats()} {...h} />);

    const target = currentTarget();
    expect(target.type).toBe('listen');

    // Tìm ô gõ câu nghe
    const input = screen.getByPlaceholderText('Gõ từ bạn nghe được…');
    expect(input).toBeTruthy();

    const hintBtn = screen.getByLabelText('Gợi ý chữ (phím H)');
    expect(hintBtn.textContent).toContain('Gợi ý (3)');

    // Bấm phím H để dùng gợi ý
    press('h');

    // Lượt còn 2
    expect(hintBtn.textContent).toContain('Gợi ý (2)');
    expect(screen.getByTestId('quiz-island-event').getAttribute('data-kind')).toBe('lifeline');

    // Advance đủ lâu (≥ 13s) để không có thưởng tốc độ
    advance(13000);

    // Nhập từ đúng và bấm Enter để nộp bài
    answerTyped(target.expectedAnswer);

    // Đúng: đảo nở sự kiện right
    expect(screen.getByTestId('quiz-island-event').getAttribute('data-kind')).toBe('right');
    expect(h.onStatsUpdate).toHaveBeenCalled();
  });

  it('phím tắt 1-4 chọn đáp án', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.01);
    const h = handlers();
    wrap(<QuizArena words={words} stats={emptyStats()} {...h} />);

    // Nhấn phím 1
    press('1');
    // Đã chọn xong, xuất hiện hộp phản hồi
    expect(screen.getByRole('status')).toBeTruthy();
  });

  it('kết thúc ván: hoàn thành các câu và gọi onFinishRound một lần với đầy đủ thông số', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.01);
    const h = handlers();
    const smallWords = [
      makeWord('sw1', 'cat', { vietnamese: 'con mèo' }),
      makeWord('sw2', 'dog', { vietnamese: 'con chó' }),
    ];
    wrap(<QuizArena words={smallWords} stats={emptyStats()} {...h} />);

    // Câu 1:
    const target1 = currentTarget(smallWords);
    if (target1.type === 'listen') {
      answerTyped(target1.expectedAnswer);
    } else {
      press('1');
    }
    press('Enter');

    // Câu 2 (câu cuối):
    const target2 = currentTarget(smallWords);
    if (target2.type === 'listen') {
      answerTyped('sai_hoan_toan');
    } else {
      fireEvent.click(wrongOption(smallWords));
    }

    // Nhấn Enter để xem kết quả khi sai
    expect(screen.getByText('Xem kết quả (Enter)')).toBeTruthy();
    press('Enter');

    expect(h.onFinishRound).toHaveBeenCalledTimes(1);
    const result = h.onFinishRound.mock.calls[0][0];
    expect(result.wordsLearned).toBeDefined();
    expect(result.accuracy).toBeDefined();
    expect(result.highestCombo).toBeDefined();
    expect(result.score).toBeDefined();
  });

  it('Harness: đúng → không có nút tiếp và sau timer sang câu kế; sai → có nút tiếp và KHÔNG tự chuyển', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.01);
    wrap(<Harness words={harnessWords} />);

    const promptBefore = getQuestionDisplay(harnessWords);
    expect(screen.getByText(new RegExp(`Câu 1/${harnessWords.length}`))).toBeTruthy();

    const target = currentTarget(harnessWords);
    if (target.type === 'listen') {
      answerTyped(target.expectedAnswer);
    } else {
      fireEvent.click(correctOption(harnessWords));
    }

    // Câu hỏi chưa đổi ngay lập tức, vẫn Câu 1/6
    expect(getQuestionDisplay(harnessWords)).toBe(promptBefore);
    expect(screen.getByText(new RegExp(`Câu 1/${harnessWords.length}`))).toBeTruthy();

    // Hộp phản hồi (role="status") có chữ "Chính xác!"
    const statusBox = screen.getByRole('status');
    expect(statusBox).toBeTruthy();
    expect(statusBox.textContent).toContain('Chính xác!');

    // Nút "Câu tiếp (Enter)" KHÔNG render khi đúng
    expect(screen.queryByRole('button', { name: /Câu tiếp \(Enter\)/ })).toBeNull();

    // Trước timer: vẫn ở câu 1
    advance(AUTO_ADVANCE_MS - 200);
    expect(screen.getByText(new RegExp(`Câu 1/${harnessWords.length}`))).toBeTruthy();

    // Sau timer: tự chuyển sang câu 2
    advance(250);
    expect(screen.getByText(new RegExp(`Câu 2/${harnessWords.length}`))).toBeTruthy();

    // Bây giờ ở câu 2: trả lời sai
    const target2 = currentTarget(harnessWords);
    if (target2.type === 'listen') {
      answerTyped('sai_hoan_toan');
    } else {
      fireEvent.click(wrongOption(harnessWords));
    }

    // Sai: có nút "Câu tiếp (Enter)"
    const nextBtn = screen.getByRole('button', { name: /Câu tiếp \(Enter\)/ });
    expect(nextBtn).toBeTruthy();

    // Sau timer: KHÔNG tự chuyển, vẫn ở câu 2
    advance(AUTO_ADVANCE_MS + 200);
    expect(screen.getByText(new RegExp(`Câu 2/${harnessWords.length}`))).toBeTruthy();

    // Bấm nút tiếp mới sang câu 3
    fireEvent.click(nextBtn);
    expect(screen.getByText(new RegExp(`Câu 3/${harnessWords.length}`))).toBeTruthy();
  });

  it('Harness: trả lời sai: hiện Chưa đúng, đáp án đúng được tô xanh, câu hỏi không đổi cho tới khi bấm tiếp', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.01);
    wrap(<Harness words={harnessWords} />);

    const promptBefore = getQuestionDisplay(harnessWords);
    expect(screen.getByText(new RegExp(`Câu 1/${harnessWords.length}`))).toBeTruthy();

    const target = currentTarget(harnessWords);
    if (target.type === 'listen') {
      answerTyped('sai_hoan_toan');
    } else {
      const correctBtn = correctOption(harnessWords);
      const wrongBtn = wrongOption(harnessWords);
      fireEvent.click(wrongBtn);

      // Đáp án đúng được tô xanh
      expect(correctBtn.className).toContain('border-ok');
    }

    // Câu hỏi không đổi, vẫn Câu 1/6
    expect(getQuestionDisplay(harnessWords)).toBe(promptBefore);
    expect(screen.getByText(new RegExp(`Câu 1/${harnessWords.length}`))).toBeTruthy();

    // Hộp phản hồi hiện "Chưa đúng"
    const statusBox = screen.getByRole('status');
    expect(statusBox).toBeTruthy();
    expect(statusBox.textContent).toContain('Chưa đúng');

    // Nút "Câu tiếp (Enter)" hiện ra
    expect(screen.getByRole('button', { name: /Câu tiếp \(Enter\)/ })).toBeTruthy();

    // Bấm phím Enter mới sang câu 2
    press('Enter');
    expect(screen.getByText(new RegExp(`Câu 2/${harnessWords.length}`))).toBeTruthy();
  });

  it('Harness: chơi hết cả bộ từ: onFinishRound được gọi đúng một lần, wordsLearned + số câu sai <= tổng câu hợp lý', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.01);
    const onFinish = vi.fn();
    const onExit = vi.fn();
    wrap(<Harness words={harnessWords} onFinishRound={onFinish} onExit={onExit} />);

    for (let i = 0; i < harnessWords.length; i++) {
      expect(screen.getByText(new RegExp(`Câu ${i + 1}/${harnessWords.length}`))).toBeTruthy();
      const target = currentTarget(harnessWords);
      if (target.type === 'listen') {
        answerTyped(i % 2 === 0 ? target.expectedAnswer : 'sai_hoan_toan');
      } else {
        if (i % 2 === 0) {
          fireEvent.click(correctOption(harnessWords));
        } else {
          fireEvent.click(wrongOption(harnessWords));
        }
      }

      // Hộp phản hồi xuất hiện
      expect(screen.getByRole('status')).toBeTruthy();

      // Bấm Enter để sang câu tiếp (hoặc xem kết quả ở câu cuối)
      press('Enter');
    }

    expect(onFinish).toHaveBeenCalledTimes(1);
    const result = onFinish.mock.calls[0][0];
    expect(result.wordsLearned + result.missedWords.length).toBeLessThanOrEqual(harnessWords.length);
    expect(result.wordsLearned).toBeGreaterThan(0);
    expect(result.missedWords.length).toBeGreaterThan(0);
  });

  it('sau khi chọn đúng: ô đáp án đúng có lớp qz-correct-pop, không có fc-match-face, không có phần tử con chứa rotateY, và globals.css không chứa rotateY/rotateX trong @keyframes qz-*', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.01);
    wrap(<Harness words={harnessWords} />);

    const target = currentTarget(harnessWords);
    expect(target.type).not.toBe('listen');

    const correctBtn = correctOption(harnessWords);
    fireEvent.click(correctBtn);

    // Ô đáp án đúng có lớp qz-correct-pop
    expect(correctBtn.className).toContain('qz-correct-pop');
    // KHÔNG có lớp fc-match-face
    expect(correctBtn.className).not.toContain('fc-match-face');
    // Không có style chứa rotateY
    expect(correctBtn.getAttribute('style') || '').not.toContain('rotateY');

    // Không có phần tử con nào có style hay lớp chứa rotateY
    const descendants = correctBtn.querySelectorAll('*');
    expect(descendants.length).toBeGreaterThan(0);
    for (const el of descendants) {
      const cls = el.className;
      const classStr = typeof cls === 'string' ? cls : (cls as SVGAnimatedString)?.baseVal || '';
      const styleStr = el.getAttribute('style') || '';
      expect(classStr).not.toContain('rotateY');
      expect(styleStr).not.toContain('rotateY');
    }

    // Kiểm tra tĩnh đọc nội dung globals.css bằng readFileSync
    const cssPath = path.resolve(__dirname, '../src/app/globals.css');
    const cssContent = readFileSync(cssPath, 'utf-8');

    // Tìm tất cả các @keyframes qz-*
    const qzKeyframeRegex = /@keyframes\s+(qz-[\w-]+)\s*\{/g;
    let match: RegExpExecArray | null;
    const qzKeyframes: { name: string; body: string }[] = [];
    while ((match = qzKeyframeRegex.exec(cssContent)) !== null) {
      const name = match[1];
      const startIndex = match.index + match[0].length;
      let depth = 1;
      let endIndex = startIndex;
      while (depth > 0 && endIndex < cssContent.length) {
        if (cssContent[endIndex] === '{') depth++;
        else if (cssContent[endIndex] === '}') depth--;
        endIndex++;
      }
      const body = cssContent.slice(startIndex, endIndex - 1);
      qzKeyframes.push({ name, body });
    }

    expect(qzKeyframes.length).toBeGreaterThan(0);
    const correctPopKf = qzKeyframes.find((k) => k.name === 'qz-correct-pop');
    expect(correctPopKf).toBeDefined();

    for (const kf of qzKeyframes) {
      expect(kf.body).not.toContain('rotateY');
      expect(kf.body).not.toContain('rotateX');
    }
  });

  it('test hồi quy: đồng hồ không bị đứng khi trang cha render lại liên tục (timer starvation)', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.01);

    let forceParentRender: () => void = () => {};
    const onFinishSpy = vi.fn();

    const StarvationHarness: React.FC = () => {
      const [tick, setTick] = React.useState(0);
      forceParentRender = () => setTick((t) => t + 1);
      const [stats, setStats] = React.useState<UserStats>(() => emptyStats());

      // Tạo hàm mới MỖI LẦN render (trong thân hàm render)
      const handleStatsUpdate = (s: UserStats) => setStats(s);
      const handleFinishRound = (r: RoundResult) => onFinishSpy(r);
      const handleExit = () => {};

      return (
        <div data-testid={`parent-tick-${tick}`}>
          <QuizArena
            words={harnessWords}
            stats={stats}
            onStatsUpdate={handleStatsUpdate}
            onFinishRound={handleFinishRound}
            onExit={handleExit}
          />
        </div>
      );
    };

    wrap(<StarvationHarness />);

    // Kiểm tra đồng hồ ban đầu
    expect(screen.getByTestId('quiz-time').textContent).toBe('15s');

    // Lặp 100 lần: mỗi lần advance(100) kèm một lần ép trang cha render lại (tổng 10 giây)
    for (let i = 0; i < 100; i++) {
      advance(100);
      act(() => {
        forceParentRender();
      });
    }

    // Sau 10 giây thật (10,000 ms), đồng hồ trên đảo (quiz-time) phải trừ đúng khoảng 10 giây
    // Ban đầu 15s -> còn khoảng 5s (sai số ±1, tức từ 4s đến 6s), KHÔNG bị đứng ở 15s
    const timeText = screen.getByTestId('quiz-time').textContent ?? '';
    const secondsRemaining = parseInt(timeText, 10);
    expect(secondsRemaining).toBeGreaterThanOrEqual(4);
    expect(secondsRemaining).toBeLessThanOrEqual(6);

    // Để hết giờ (chạy thêm 6 giây cho chắc chắn vượt quá 5 giây còn lại)
    advance(6000);

    // Sự kiện timeout xuất hiện trên Dynamic Island và hộp phản hồi
    const ev = screen.getByTestId('quiz-island-event');
    expect(ev.getAttribute('data-kind')).toBe('timeout');
    expect(ev.textContent).toContain('Hết giờ!');
    expect(screen.getByRole('status').textContent).toContain('Hết giờ!');
  });

  it('dùng quyền trợ giúp 50:50 không làm đồng hồ bị khựng hay reset nhịp', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.01);
    const h = handlers();
    wrap(<QuizArena words={words} stats={emptyStats()} {...h} />);

    expect(screen.getByTestId('quiz-time').textContent).toBe('15s');

    // Chạy 2 giây -> còn 13s
    advance(2000);
    expect(screen.getByTestId('quiz-time').textContent).toBe('13s');

    // Dùng quyền trợ giúp 50:50 (bằng phím H)
    press('h');
    expect(screen.getByTestId('quiz-island-event').getAttribute('data-kind')).toBe('lifeline');

    // Chạy thêm 2 giây nữa -> phải còn 11s (chứ không bị tính lại từ 13s hay đứng)
    advance(2000);
    expect(screen.getByTestId('quiz-time').textContent).toBe('11s');
  });
});
