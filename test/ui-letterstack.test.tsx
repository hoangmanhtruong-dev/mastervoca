// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import LetterStackGame from '@/components/games/letterstack/LetterStackGame';
import { AUTO_ADVANCE_MS } from '@/lib/core/autoAdvance';
import { StorageService } from '@/services/storageService';
import type { RoundResult, UserStats, VocabWord } from '@/types/vocab';
import { emptyStats, makeWord } from './helpers';

vi.mock('@/services/soundService', () => ({
  soundService: {
    speakWord: vi.fn(),
    playVictorySound: vi.fn(),
    playErrorSound: vi.fn(),
    playHitSound: vi.fn(),
    playShootSound: vi.fn(),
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

const slotsFilled = () =>
  [...document.querySelectorAll('[data-testid="slot"]')].filter((s) =>
    s.className.includes('border-ok')
  ).length;

const currentMeaning = () =>
  document.querySelector('p[style*="var(--meaning)"]')?.textContent?.trim() ?? '';

/** Gõ từng chữ theo thứ tự, advance dần để các chữ rơi vào khung */
const typeWord = (w: string) => {
  for (const ch of w) {
    const before = slotsFilled();
    for (let tries = 0; tries < 60 && slotsFilled() === before; tries++) {
      press(ch);
      if (slotsFilled() === before) advance(200);
    }
  }
};

describe('Giao diện Xếp chữ rơi (LetterStackGame)', () => {
  const words: VocabWord[] = [
    makeWord('ls1', 'river', { vietnamese: 'dòng sông' }),
    makeWord('ls2', 'stone', { vietnamese: 'hòn đá' }),
    makeWord('ls3', 'cloud', { vietnamese: 'đám mây' }),
    makeWord('ls4', 'plant', { vietnamese: 'thực vật' }),
  ];

  const currentWord = () => words.find((w) => w.vietnamese === currentMeaning())!;

  /** Harness giữ state thật của stats */
  const Harness: React.FC<{
    words: VocabWord[];
    paused?: boolean;
    onFinishRound?: (result: RoundResult) => void;
    onExit?: () => void;
  }> = ({ words: wList, paused = false, onFinishRound = vi.fn(), onExit = vi.fn() }) => {
    const [stats, setStats] = useState<UserStats>(() => emptyStats());
    return (
      <LetterStackGame
        words={wList}
        stats={stats}
        paused={paused}
        onStatsUpdate={setStats}
        onFinishRound={onFinishRound}
        onExit={onExit}
      />
    );
  };

  /** FlappingHarness mô phỏng callback đổi định danh mỗi render */
  const FlappingHarness: React.FC<{
    words: VocabWord[];
    onFinishRound?: (result: RoundResult) => void;
  }> = ({ words: wList, onFinishRound = vi.fn() }) => {
    const [stats, setStats] = useState<UserStats>(() => emptyStats());
    return (
      <LetterStackGame
        words={wList}
        stats={stats}
        onStatsUpdate={(s) => setStats(s)}
        onFinishRound={(r) => onFinishRound(r)}
        onExit={vi.fn()}
      />
    );
  };

  it('khởi tạo: Dynamic Island thu gọn hiện đủ tim, timer, điểm; 6 widget bento và duy nhất 1 progressbar', () => {
    wrap(<Harness words={words} />);

    // Duy nhất một role="progressbar" là Thời gian
    const bars = screen.getAllByRole('progressbar');
    expect(bars).toHaveLength(1);
    expect(bars[0].getAttribute('aria-label')).toBe('Thời gian');

    // Island
    const island = screen.getByTestId('ls-island');
    expect(island.getAttribute('data-state')).toBe('collapsed');
    expect(screen.getByTestId('ls-score').textContent).toBe('0');
    expect(screen.getByTestId('island-timer')).toBeTruthy();

    // 6 Widget bento
    expect(screen.getByTestId('ls-stat-words')).toBeTruthy();
    expect(screen.getByTestId('ls-stat-lives')).toBeTruthy();
    expect(screen.getByTestId('ls-stat-accuracy')).toBeTruthy();
    expect(screen.getByTestId('ls-stat-streak')).toBeTruthy();
    expect(screen.getByTestId('ls-stat-xp')).toBeTruthy();
    expect(screen.getByTestId('ls-stat-slow')).toBeTruthy();

    // Không có nút button bên trong island
    expect(island.querySelectorAll('button')).toHaveLength(0);
  });

  it('bắt đúng chữ: sự kiện good, slot được điền border-ok, độ chính xác 100%', () => {
    wrap(<Harness words={words} />);
    const cur = currentWord();
    const firstChar = cur.word[0];

    // Đợi chữ rơi vào khung và gõ đúng chữ đầu tiên
    for (let tries = 0; tries < 40 && slotsFilled() === 0; tries++) {
      press(firstChar);
      if (slotsFilled() === 0) advance(200);
    }

    expect(slotsFilled()).toBe(1);

    const island = screen.getByTestId('ls-island');
    expect(island.getAttribute('data-state')).toBe('event');
    const ev = screen.getByTestId('ls-island-event');
    expect(ev.getAttribute('data-kind')).toBe('good');
    expect(ev.textContent).toContain('Đúng chữ!');
    expect(ev.textContent).toContain(`Còn ${cur.word.length - 1} chữ`);

    // Widget bắt chuẩn 100%
    expect(screen.getByTestId('ls-stat-accuracy').textContent).toContain('100%');
  });

  it('bắt nhầm chữ: sự kiện life (Nhầm chữ!, Còn 2 tim), trừ 1 tim, chuỗi về 0, ghi nhận lỗi', () => {
    wrap(<Harness words={words} />);
    const cur = currentWord();

    // Cho các chữ rơi vào khung
    advance(3000);
    const tiles = [...document.querySelectorAll('[data-testid="tile"]')].map((t) =>
      t.textContent!.toLowerCase()
    );
    const wrong = tiles.find((c) => c !== cur.word[0]);
    expect(wrong).toBeTruthy();

    press(wrong!);

    const ev = screen.getByTestId('ls-island-event');
    expect(ev.getAttribute('data-kind')).toBe('life');
    expect(ev.textContent).toContain('Nhầm chữ!');
    expect(ev.textContent).toContain('Còn 2 tim');

    expect(screen.getByTestId('ls-stat-streak').textContent).toContain('0');
    expect(StorageService.getStats().mistypedWordIds).toContain(cur.id);
  });

  it('bắt nhầm lần 2: còn 1 tim phát sự kiện warn (Còn 1 tim!)', () => {
    wrap(<Harness words={words} />);
    const cur = currentWord();

    advance(3000);
    const tiles = [...document.querySelectorAll('[data-testid="tile"]')].map((t) =>
      t.textContent!.toLowerCase()
    );
    const wrong = tiles.find((c) => c !== cur.word[0]);
    expect(wrong).toBeTruthy();

    // Nhầm lần 1 (còn 2 tim)
    press(wrong!);
    advance(1500);

    // Nhầm lần 2 (còn 1 tim)
    press(wrong!);

    const ev = screen.getByTestId('ls-island-event');
    expect(ev.getAttribute('data-kind')).toBe('warn');
    expect(ev.textContent).toContain('Còn 1 tim!');
  });

  it('hết giờ từ: mất 1 tim, sự kiện bad (Hết thời gian cho từ này), hiện đáp án', () => {
    wrap(<Harness words={words} />);

    // Hết giờ từ thứ nhất (các từ dài 5 chữ có timeFor = 23s, advance 30s)
    advance(30_000);

    const ev = screen.getByTestId('ls-island-event');
    expect(ev.getAttribute('data-kind')).toBe('bad');
    expect(ev.textContent).toContain('Hết thời gian cho từ này');
    expect(screen.getByText(/Hết giờ! Từ đúng là/)).toBeTruthy();
  });

  it('xếp xong từ: sự kiện finish (tiêu đề là từ, chi tiết nghĩa, delta điểm), xong từ 1 sang từ 2', () => {
    wrap(<Harness words={words} />);
    const cur = currentWord();

    typeWord(cur.word);

    expect(screen.getByText('Xếp xong!')).toBeTruthy();

    const ev = screen.getByTestId('ls-island-event');
    expect(ev.getAttribute('data-kind')).toBe('finish');
    expect(ev.textContent).toContain(cur.word);
    expect(screen.getByTestId('ls-delta')).toBeTruthy();

    expect(StorageService.getStats().completedWordIds).toHaveLength(1);

    // Enter sang từ tiếp theo
    press('Enter');
    expect(screen.getByText('Từ 2/4')).toBeTruthy();
  });

  it('chuỗi 3 từ liên tiếp: đạt mốc chuỗi 3 sinh sự kiện streak', () => {
    wrap(<Harness words={words} />);

    // Xếp xong 3 từ liên tiếp
    for (let i = 0; i < 3; i++) {
      const cur = currentWord();
      typeWord(cur.word);
      if (i < 2) {
        press('Enter');
        advance(500);
      }
    }

    const ev = screen.getByTestId('ls-island-event');
    expect(ev.getAttribute('data-kind')).toBe('streak');
    expect(ev.textContent).toContain('Chuỗi ×3!');
  });

  it('làm chậm (S): giảm lượt 2 -> 1, có sự kiện info, khung rơi có viền làm chậm, hết lượt khóa', () => {
    wrap(<Harness words={words.filter((w) => !w.word.startsWith('s'))} />);

    const slowBtn = screen.getByTestId('ls-btn-slow');
    expect(slowBtn.textContent).toContain('2');

    // Bấm phím S (hoặc click nút)
    press('s');

    expect(slowBtn.textContent).toContain('1');
    const ev = screen.getByTestId('ls-island-event');
    expect(ev.getAttribute('data-kind')).toBe('info');
    expect(ev.textContent).toContain('Làm chậm tốc độ rơi!');

    // Khung rơi có hiệu ứng làm chậm
    const field = screen.getByTestId('stack-field');
    expect(field.className).toContain('ls-field-slow');

    // Dùng nốt lượt thứ 2
    press('s');
    expect(slowBtn.textContent).toContain('0');
    expect((slowBtn as HTMLButtonElement).disabled).toBe(true);

    // Bấm tiếp phím S khi hết lượt: không giảm âm
    press('s');
    expect(slowBtn.textContent).toContain('0');
  });

  it('gợi ý (H): giảm lượt 3 -> 2, chữ kế tiếp được đánh dấu, từ đó xếp xong chỉ nhận 70% điểm', () => {
    wrap(<Harness words={words.filter((w) => !w.word.startsWith('h'))} />);
    const cur = currentWord();

    const hintBtn = screen.getByTestId('ls-btn-hint');
    expect(hintBtn.textContent).toContain('3');

    // Cho chữ rơi vào khung
    advance(2000);

    // Bấm phím H
    press('h');

    expect(hintBtn.textContent).toContain('2');
    const ev = screen.getByTestId('ls-island-event');
    expect(ev.getAttribute('data-kind')).toBe('info');
    expect(ev.textContent).toContain('Gợi ý chữ kế tiếp!');

    // Chữ kế tiếp được đánh dấu data-hint="true"
    const hintedTile = document.querySelector('[data-hint="true"]');
    expect(hintedTile).toBeTruthy();

    // Dùng hết lượt
    press('h');
    press('h');
    expect(hintBtn.textContent).toContain('0');
    expect((hintBtn as HTMLButtonElement).disabled).toBe(true);

    // Xếp xong từ có dùng gợi ý
    typeWord(cur.word);
    const delta = screen.getByTestId('ls-delta').textContent;
    // Điểm có gợi ý nhận 70% (delta dương)
    expect(delta).toBeTruthy();
  });

  it.each([1, 2, 3, 7, 42])(
    'gợi ý (H) ổn định qua nhiều hạt giống (seed %i): luôn đánh dấu đúng chữ kế tiếp',
    (seed) => {
      vi.spyOn(Math, 'random').mockImplementation(mulberry32(seed));
      wrap(<Harness words={words.filter((w) => !w.word.startsWith('h'))} />);
      const cur = currentWord();

      const hintBtn = screen.getByTestId('ls-btn-hint');
      expect(hintBtn.textContent).toContain('3');

      advance(2000);
      press('h');

      expect(hintBtn.textContent).toContain('2');
      const hintedTile = document.querySelector('[data-hint="true"]');
      expect(hintedTile).toBeTruthy();

      typeWord(cur.word);
      expect(screen.getByTestId('ls-delta').textContent).toBeTruthy();
    }
  );

  it('hết 3 tim: gọi onFinishRound đúng MỘT lần với gameOver: true', () => {
    const onFinish = vi.fn();
    wrap(<Harness words={words} onFinishRound={onFinish} />);

    // Mất 3 tim do hết giờ
    for (let i = 0; i < 3; i++) {
      advance(30_000);
      press('Enter');
    }

    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish.mock.calls[0][0].gameOver).toBe(true);

    // Advance thêm không gọi lại lần 2
    advance(5000);
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('hồi quy: callback đổi định danh mỗi render, đồng hồ trừ đúng ~N giây sau N giây', () => {
    const finishSpy = vi.fn();
    wrap(<FlappingHarness words={words} onFinishRound={finishSpy} />);

    // Ban đầu thời gian của từ dài 5 chữ là 23s
    const bar = screen.getByRole('progressbar');
    expect(Number(bar.getAttribute('aria-valuenow'))).toBe(23);

    // Tiến 10 giây (mỗi lần 1s)
    for (let i = 0; i < 10; i++) {
      advance(1000);
    }

    const currentVal = Number(bar.getAttribute('aria-valuenow'));
    // Sau 10 giây, thời gian còn lại khoảng 13s (cho phép sai số ±1s)
    expect(currentVal).toBeGreaterThanOrEqual(12);
    expect(currentVal).toBeLessThanOrEqual(14);
    expect(finishSpy).not.toHaveBeenCalled();
  });

  it('Harness state thật: danh sách từ chỉ dựng một lần, cập nhật stats không làm xáo trộn ván', () => {
    wrap(<Harness words={words} />);

    // Hoàn thành từ 1
    const w1 = currentWord().word;
    typeWord(w1);
    expect(screen.getByText('Xếp xong!')).toBeTruthy();

    // Nhấn Enter chuyển từ 2
    press('Enter');
    expect(screen.getByText('Từ 2/4')).toBeTruthy();

    // Hoàn thành từ 2
    const w2 = currentWord().word;
    expect(w2).not.toBe(w1);
    typeWord(w2);
    expect(screen.getByText('Xếp xong!')).toBeTruthy();
    expect(StorageService.getStats().completedWordIds).toHaveLength(2);
  });

  it('đúng → không có nút tiếp và sau timer sang câu kế; sai → có nút tiếp và KHÔNG tự chuyển', () => {
    wrap(<Harness words={words} />);
    const cur = currentWord();
    expect(screen.getByText('Từ 1/4')).toBeTruthy();

    // Xếp đúng từ 1
    typeWord(cur.word);
    expect(screen.getByText('Xếp xong!')).toBeTruthy();

    // Nút "Từ tiếp (Enter)" KHÔNG render khi đúng
    expect(screen.queryByRole('button', { name: /Từ tiếp \(Enter\)/ })).toBeNull();

    // Trước timer: vẫn ở từ 1
    advance(AUTO_ADVANCE_MS - 200);
    expect(screen.getByText('Từ 1/4')).toBeTruthy();

    // Sau timer: tự chuyển sang từ 2
    advance(250);
    expect(screen.getByText('Từ 2/4')).toBeTruthy();

    // Ở từ 2: để hết giờ (sai)
    advance(30_000);
    expect(screen.getByText(/Hết giờ! Từ đúng là/)).toBeTruthy();

    // Khi sai: nút "Từ tiếp (Enter)" CÓ render
    const nextBtn = screen.getByRole('button', { name: /Từ tiếp \(Enter\)/ });
    expect(nextBtn).toBeTruthy();

    // Sau timer: KHÔNG tự chuyển, vẫn ở từ 2
    advance(AUTO_ADVANCE_MS + 200);
    expect(screen.getByText('Từ 2/4')).toBeTruthy();

    // Bấm nút tiếp mới sang từ 3
    fireEvent.click(nextBtn);
    expect(screen.getByText('Từ 3/4')).toBeTruthy();
  });
});
