// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import BalloonRescueGame from '@/components/games/balloon/BalloonRescueGame';
import { soundService } from '@/services/soundService';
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

const Harness: React.FC<{
  words: VocabWord[];
  onFinishRound?: (result: RoundResult) => void;
  onExit?: () => void;
  paused?: boolean;
}> = ({ words: wList, onFinishRound = vi.fn(), onExit = vi.fn(), paused = false }) => {
  const [stats, setStats] = React.useState<UserStats>(() => emptyStats());
  return (
    <BalloonRescueGame
      words={wList}
      stats={stats}
      paused={paused}
      onStatsUpdate={setStats}
      onFinishRound={onFinishRound}
      onExit={onExit}
    />
  );
};

describe('Trò Cứu khinh khí cầu (BalloonRescueGame UI)', () => {
  const words = [
    makeWord('w1', 'cat', { vietnamese: 'con mèo' }),
    makeWord('w2', 'dog', { vietnamese: 'con chó' }),
    makeWord('w3', 'fox', { vietnamese: 'con cáo' }),
  ];

  /** Xác định từ đang chơi từ nghĩa tiếng Việt trên thẻ Gợi ý và tra trong danh sách words */
  const currentVocabWord = (): VocabWord => {
    const meaningEl = document.querySelector('p.text-base.font-semibold');
    const meaningText = meaningEl?.textContent?.trim();
    const found = words.find((w) => w.vietnamese === meaningText);
    if (!found) throw new Error(`Cannot find word for meaning: "${meaningText}"`);
    return found;
  };

  const currentWord = () => currentVocabWord().word.toLowerCase();

  const guessWrong = (existingWrongs: string[] = []) => {
    const cur = currentWord();
    const candidate = 'abcdefghijklmnopqrstuvwxyz'
      .split('')
      .find((c) => !cur.includes(c) && !existingWrongs.includes(c) && c !== 'h' && c !== 'l');
    if (!candidate) throw new Error('No wrong letter available');
    press(candidate);
    return candidate;
  };

  const solveWord = () => {
    const cur = currentWord();
    const letters = Array.from(new Set(cur.split('').filter((c: string) => /^[a-z]$/.test(c))));
    letters.forEach((c: string) => {
      const btn = screen.queryByRole('button', { name: c });
      if (btn) fireEvent.click(btn);
      else press(c);
    });
  };

  it('đảo thu gọn hiện đủ 6 tim, điểm 0, không có button bên trong đảo', () => {
    wrap(<Harness words={words} />);
    const island = screen.getByTestId('bl-island');
    expect(island.getAttribute('data-state')).toBe('collapsed');
    expect(island.getAttribute('data-level')).toBe('ok');
    expect(screen.getByTestId('bl-score').textContent).toBe('0');

    // Không có nút bấm bên trong đảo
    expect(island.querySelectorAll('button')).toHaveLength(0);

    // 6 tim đều sống
    const lives = screen.getByTestId('island-lives');
    const hearts = lives.querySelectorAll('[data-alive="true"]');
    expect(hearts).toHaveLength(6);
  });

  it('hiện dòng hướng dẫn một câu và thước đo khoảng cách trong cảnh 3D', () => {
    wrap(<Harness words={words} />);
    expect(
      screen.getByText('Đoán chữ cái. Sai một chữ sẽ nổ một bóng - giữ khinh khí cầu bay!')
    ).toBeTruthy();

    const sceneImg = screen.getByRole('img', { name: '6/6' });
    expect(sceneImg).toBeTruthy();
    expect(screen.getByText('An toàn')).toBeTruthy();
    expect(screen.getByText('Nguy hiểm')).toBeTruthy();
  });

  it('đoán chữ đúng: sự kiện good, ô chữ hiện với lớp lật, phím ảo thành xanh', () => {
    wrap(<Harness words={words} />);
    const cur = currentWord();
    const letter = cur[0];
    press(letter);

    const island = screen.getByTestId('bl-island');
    expect(island.getAttribute('data-state')).toBe('event');
    const event = screen.getByTestId('bl-island-event');
    expect(event.getAttribute('data-kind')).toBe('good');
    expect(event.textContent).toContain(`Đúng chữ ${letter.toUpperCase()}!`);

    // Ô chữ đầu tiên hiện và có class bl-flip
    const slots = document.querySelectorAll('[aria-label="Từ cần đoán"] > span');
    expect(slots[0].textContent).toBe(letter);
    expect(slots[0].className).toContain('bl-flip');

    // Phím ảo đổi sang màu xanh và bị disabled
    const keyBtn = screen.getByRole('button', { name: letter });
    expect(keyBtn.className).toContain('bg-ok');
    expect((keyBtn as HTMLButtonElement).disabled).toBe(true);

    // Sau khi sự kiện kết thúc, đảo thu gọn lại
    advance(1500);
    expect(island.getAttribute('data-state')).toBe('collapsed');
  });

  it('đoán chữ sai: sự kiện life, số tim còn 5, text Còn 5 bóng, chip chữ sai và widget cập nhật', () => {
    wrap(<Harness words={words} />);
    const wrong = guessWrong();

    const island = screen.getByTestId('bl-island');
    expect(island.getAttribute('data-state')).toBe('event');
    const event = screen.getByTestId('bl-island-event');
    expect(event.getAttribute('data-kind')).toBe('life');
    expect(event.textContent).toContain('Nổ bóng!');

    // Dòng "Còn 5 bóng"
    expect(screen.getAllByText('Còn 5 bóng').length).toBeGreaterThanOrEqual(1);

    // Chip chữ sai
    expect(within(screen.getByTestId('bl-wrong-letters')).getByText(wrong)).toBeTruthy();

    // Widget "Bóng còn lại"
    expect(screen.getByTestId('bl-stat-balloons').textContent).toContain('5');

    // Chờ sự kiện life kết thúc để đảo thu về collapsed thì ô tim mới hiện
    advance(2000);
    expect(island.getAttribute('data-state')).toBe('collapsed');
    const lives = screen.getByTestId('island-lives');
    expect(lives.querySelectorAll('[data-alive="true"]')).toHaveLength(5);
  });

  it('còn 1 bóng: sự kiện warn và data-level="warn"', () => {
    wrap(<Harness words={words} />);
    const cur = currentWord();
    const wrongList = 'abcdefghijklmnopqrstuvwxyz'
      .split('')
      .filter((c) => !cur.includes(c) && c !== 'h' && c !== 'l')
      .slice(0, 5);

    for (let i = 0; i < 4; i++) {
      press(wrongList[i]);
    }

    // Lần sai thứ 5 -> còn 1 bóng
    press(wrongList[4]);

    const island = screen.getByTestId('bl-island');
    const event = screen.getByTestId('bl-island-event');
    expect(event.getAttribute('data-kind')).toBe('warn');
    expect(island.getAttribute('data-level')).toBe('warn');
    expect(event.textContent).toContain('Còn 1 bóng thôi!');
  });

  it('thắng từ: sự kiện finish, chip +điểm, hộp phản hồi role="status" Giải cứu thành công, Enter sang từ kế', () => {
    wrap(<Harness words={words} />);
    solveWord();

    // Sự kiện finish
    const event = screen.getByTestId('bl-island-event');
    expect(event.getAttribute('data-kind')).toBe('finish');
    expect(screen.getByTestId('bl-delta').textContent).toContain('+');

    // Hộp phản hồi role="status"
    const statusBox = screen.getByRole('status');
    expect(statusBox.textContent).toContain('Giải cứu thành công!');

    // Enter sang từ kế tiếp
    press('Enter');
    expect(screen.getByText('Từ 2 / 3')).toBeTruthy();
  });

  it('thua từ khi sai 6 lần: sự kiện bad, hộp phản hồi hiện đáp án', () => {
    wrap(<Harness words={words} />);
    const cur = currentWord();
    const wrongList = 'abcdefghijklmnopqrstuvwxyz'
      .split('')
      .filter((c) => !cur.includes(c) && c !== 'h' && c !== 'l')
      .slice(0, 6);
    wrongList.forEach(press);

    const event = screen.getByTestId('bl-island-event');
    expect(event.getAttribute('data-kind')).toBe('bad');
    expect(event.textContent).toContain('Khinh khí cầu đã rơi!');

    const statusBox = screen.getByRole('status');
    expect(statusBox.textContent).toContain(`Khinh khí cầu đã rơi! Đáp án là "${cur}".`);
  });

  it('gợi ý chữ (H): lộ đúng một chữ, trừ lượt 2 -> 1, sự kiện info, hết lượt thì khoá nút', () => {
    wrap(<Harness words={words} />);
    const hintBtn = screen.getByRole('button', { name: /Gợi ý chữ \(H\)/i });
    expect((hintBtn as HTMLButtonElement).disabled).toBe(false);

    // Gợi ý lần 1 bằng phím H
    press('h');

    // Sự kiện info trên đảo
    const event = screen.getByTestId('bl-island-event');
    expect(event.getAttribute('data-kind')).toBe('info');
    expect(event.textContent).toContain('Gợi ý chữ');

    // Widget gợi ý còn: 1 / 2
    expect(screen.getByTestId('bl-stat-hints').textContent).toContain('1 / 2');

    // Đã có 1 chữ trong từ được lộ
    const slots = document.querySelectorAll('[aria-label="Từ cần đoán"] > span');
    const revealedSlots = [...slots].filter((s) => s.textContent !== '_');
    expect(revealedSlots).toHaveLength(1);

    // Gợi ý lần 2 bằng click nút
    fireEvent.click(hintBtn);
    expect(screen.getByTestId('bl-stat-hints').textContent).toContain('0 / 2');
    expect((hintBtn as HTMLButtonElement).disabled).toBe(true);

    // Nhấn tiếp phím H không làm thay đổi gì
    press('h');
    expect(screen.getByTestId('bl-stat-hints').textContent).toContain('0 / 2');
  });

  it('chuỗi 3 từ thắng liên tiếp: phát sự kiện streak', () => {
    wrap(<Harness words={words} />);
    // Từ 1
    solveWord();
    press('Enter');

    // Từ 2
    solveWord();
    press('Enter');

    // Từ 3 -> thắng -> combo = 3
    solveWord();

    const event = screen.getByTestId('bl-island-event');
    expect(event.getAttribute('data-kind')).toBe('streak');
    expect(event.textContent).toContain('Chuỗi ×3!');
  });

  it('nghe phát âm: nút hoặc phím L gọi soundService.speakWord', () => {
    wrap(<Harness words={words} />);
    const cur = currentWord();
    const speakBtn = screen.getByRole('button', { name: 'Nghe phát âm' });
    fireEvent.click(speakBtn);
    expect(soundService.speakWord).toHaveBeenCalledWith(cur);

    press('l');
    expect(soundService.speakWord).toHaveBeenCalledTimes(2);
  });

  it('ván kết thúc: hoàn thành từ cuối và nhấn Enter gọi onFinishRound đúng một lần', () => {
    const onFinishRound = vi.fn();
    wrap(<Harness words={words} onFinishRound={onFinishRound} />);

    // Từ 1
    solveWord();
    press('Enter');

    // Từ 2
    solveWord();
    press('Enter');

    // Từ 3
    solveWord();
    expect(onFinishRound).not.toHaveBeenCalled();

    press('Enter');
    expect(onFinishRound).toHaveBeenCalledTimes(1);
    const result = onFinishRound.mock.calls[0][0];
    expect(result.wordsLearned).toBe(3);
    expect(result.accuracy).toBe(100);
  });

  it('paused = true thì phím không có tác dụng', () => {
    wrap(<Harness words={words} paused={true} />);
    const cur = currentWord();
    press(cur[0]);
    // Ô chữ vẫn bị che
    const slots = document.querySelectorAll('[aria-label="Từ cần đoán"] > span');
    expect(slots[0].textContent).toBe('_');

    // Phím H không gợi ý
    press('h');
    expect(screen.getByTestId('bl-stat-hints').textContent).toContain('2 / 2');
  });

  it('không có từ để chơi: hiện thông báo', () => {
    wrap(<Harness words={[]} />);
    expect(screen.getByText('Không có từ nào để chơi.')).toBeTruthy();
  });

  it('tự chuyển từ khi thắng; giữ nút khi thua từ', () => {
    wrap(<Harness words={words} />);

    // Thua từ 1 (đoán sai 6 lần)
    const cur1 = currentWord();
    const wrongList = 'abcdefghijklmnopqrstuvwxyz'
      .split('')
      .filter((c) => !cur1.includes(c) && c !== 'h' && c !== 'l')
      .slice(0, 6);
    wrongList.forEach(press);

    // Có nút "Từ tiếp"
    expect(screen.getByRole('button', { name: /Từ tiếp/ })).toBeTruthy();
    // Sau AUTO_ADVANCE_MS + 200, vẫn ở từ 1
    advance(AUTO_ADVANCE_MS + 200);
    expect(screen.getByRole('button', { name: /Từ tiếp/ })).toBeTruthy();
    expect(screen.getByText('Từ 1 / 3')).toBeTruthy();

    // Bấm Enter để sang từ 2
    press('Enter');
    expect(screen.getByText('Từ 2 / 3')).toBeTruthy();

    // Thắng từ 2
    solveWord();
    // Không có nút "Từ tiếp"
    expect(screen.queryByRole('button', { name: /Từ tiếp/ })).toBeNull();

    // Sau AUTO_ADVANCE_MS + 50, tự chuyển sang từ 3
    advance(AUTO_ADVANCE_MS + 50);
    expect(screen.getByText('Từ 3 / 3')).toBeTruthy();
  });
});
