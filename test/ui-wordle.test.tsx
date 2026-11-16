// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import WordleGame from '@/components/WordleGame';
import { WordleStore } from '@/lib/wordleStore';
import { dailyWord } from '@/lib/wordle';
import { addDays } from '@/lib/dates';
import type { LevelBand, UserStats, VocabWord } from '@/types/vocab';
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

describe('Giao diện Đoán từ mỗi ngày (WordleGame)', () => {
  const pool = ['planet', 'garden', 'bridge', 'castle', 'dragon', 'forest', 'hunter', 'island', 'jungle', 'knight'].map((w, i) =>
    makeWord(`b0-${String(i).padStart(3, '0')}`, w, { band: '0-3.0', topicId: 'sys' })
  );

  const answer = () => dailyWord(pool, '0-3.0', TODAY)!;
  const typeWord = (w: string) => w.split('').forEach((ch) => press(ch));
  const submitWord = (w: string) => {
    typeWord(w);
    press('Enter');
  };

  /** Harness giữ useState<UserStats> thật */
  const Harness: React.FC<{
    words?: VocabWord[];
    band?: LevelBand;
    onExit?: () => void;
    onFinishRound?: () => void;
  }> = ({ words = pool, band = '0-3.0', onExit = vi.fn(), onFinishRound = vi.fn() }) => {
    const [stats, setStats] = useState<UserStats>(() => emptyStats());
    return (
      <WordleGame
        words={words}
        band={band}
        stats={stats}
        onStatsUpdate={setStats}
        onExit={onExit}
        onFinishRound={onFinishRound}
      />
    );
  };

  /** Harness giả lập trang cha re-render với onStatsUpdate mới liên tục */
  const FlappingHarness: React.FC<{
    words?: VocabWord[];
    band?: LevelBand;
  }> = ({ words = pool, band = '0-3.0' }) => {
    const [stats, setStats] = useState<UserStats>(() => emptyStats());
    return (
      <WordleGame
        words={words}
        band={band}
        stats={stats}
        onStatsUpdate={(s) => setStats(s)}
        onExit={vi.fn()}
        onFinishRound={vi.fn()}
      />
    );
  };

  it('đảo thu gọn đúng chuẩn: 6 chấm lượt, chip cấp độ, không có button nào trong đảo', () => {
    wrap(<Harness />);
    const island = screen.getByTestId('wd-island');
    expect(island.getAttribute('data-state')).toBe('collapsed');
    expect(island.querySelectorAll('button')).toHaveLength(0);

    // 6 chấm lượt đoán
    for (let i = 0; i < 6; i++) {
      const dot = screen.getByTestId(`wd-dot-${i}`);
      expect(dot.getAttribute('data-state')).toBe('unused');
    }

    // Chip cấp độ ở bên phải
    expect(screen.getByTestId('wd-right').textContent).toContain('0-3.0');
  });

  it('gõ chưa đủ chữ rồi Enter: đảo nở sự kiện warn, role=status hiện thông báo và không tiêu lượt', () => {
    wrap(<Harness />);
    typeWord('pla');
    press('Enter');

    const ev = screen.getByTestId('wd-island-event');
    expect(ev.getAttribute('data-kind')).toBe('warn');
    expect(ev.textContent).toContain('Chưa đủ 6 chữ');
    expect(screen.getByRole('status').textContent).toBe('Chưa đủ 6 chữ');
    expect(WordleStore.getDay(TODAY, '0-3.0').guesses).toHaveLength(0);
  });

  it('gửi lượt đoán hợp lệ: ô đổi data-state, đảo nở sự kiện info đúng số chữ đúng vị trí và sai chỗ', () => {
    wrap(<Harness />);
    // Giả sử answer là 'dragon' (hoặc từ dailyWord)
    const ans = answer().word;
    // Tạo lượt đoán sai nhưng cùng độ dài 6
    submitWord('zzzzzz');

    const ev = screen.getByTestId('wd-island-event');
    expect(ev.getAttribute('data-kind')).toBe('info');
    expect(ev.textContent).toContain('chữ đúng vị trí');

    // Chờ đảo thu gọn để ô left chứa các chấm lượt hiển thị lại
    advance(1500);

    // Chấm lượt 0 chuyển trạng thái absent
    expect(screen.getByTestId('wd-dot-0').getAttribute('data-state')).toBe('absent');

    // Các ô ở hàng 0 có data-state
    const allCells = document.querySelectorAll('[data-state]');
    const cellStates = Array.from(allCells).map((c) => c.getAttribute('data-state'));
    expect(cellStates).toContain('absent');
    void ans;
  });

  it('đoán đúng từ: đảo báo finish, WordleStore và 6 widget cập nhật', () => {
    wrap(<Harness />);
    submitWord(answer().word);

    const ev = screen.getByTestId('wd-island-event');
    expect(ev.getAttribute('data-kind')).toBe('finish');
    expect(ev.textContent).toContain('Chính xác! 1/6');

    // WordleStore cập nhật
    const storeStats = WordleStore.getStats();
    expect(storeStats.won).toBe(1);
    expect(storeStats.played).toBe(1);
    expect(storeStats.streak).toBe(1);
    expect(storeStats.distribution[0]).toBe(1);

    // 6 widget thông số
    expect(screen.getByTestId('wd-stat-streak').textContent).toContain('1');
    expect(screen.getByTestId('wd-stat-best').textContent).toContain('1');
    expect(screen.getByTestId('wd-stat-winrate').textContent).toContain('100%');
    expect(screen.getByTestId('wd-stat-played').textContent).toContain('1');
    expect(screen.getByTestId('wd-stat-distribution').textContent).toContain('1');
    expect(screen.getByTestId('wd-stat-today').textContent).toContain('Thắng (1/6)');

    // Chờ sự kiện finish kết thúc để đảo thu về collapsed, các chấm lượt hiển thị lại
    advance(3000);

    // Chấm lượt 0 có trạng thái correct
    expect(screen.getByTestId('wd-dot-0').getAttribute('data-state')).toBe('correct');
  });

  it('lượt thứ 6: đảo chuyển mức warn, đoán sai lượt 6 thì báo bad kèm đáp án, widget today báo Thua', () => {
    wrap(<Harness />);
    const ans = answer().word;

    // Gửi 5 lượt đoán sai
    for (let i = 0; i < 5; i++) {
      submitWord('zzzzzz');
      advance(1500);
    }

    // Đảo ở mức warn vì đang ở lượt cuối
    const island = screen.getByTestId('wd-island');
    expect(island.getAttribute('data-level')).toBe('warn');

    // Gửi lượt thứ 6 sai
    submitWord('zzzzzz');

    const ev = screen.getByTestId('wd-island-event');
    expect(ev.getAttribute('data-kind')).toBe('bad');
    expect(ev.textContent).toContain(ans.toUpperCase());

    // Widget Hôm nay chuyển thành Thua (6/6)
    expect(screen.getByTestId('wd-stat-today').textContent).toContain('Thua (6/6)');
    expect(screen.getByTestId('wd-stat-streak').textContent).toContain('0');
  });

  it('thắng/thua rồi mở lại cùng ngày thì khôi phục nguyên vẹn trạng thái', () => {
    wrap(<Harness />);
    submitWord(answer().word);
    expect(screen.getByText('Chính xác! Bạn đoán đúng sau 1 lượt.')).toBeTruthy();

    cleanup();

    wrap(<Harness />);
    expect(screen.getByText('Chính xác! Bạn đoán đúng sau 1 lượt.')).toBeTruthy();
    expect(screen.getByTestId('wd-stat-today').textContent).toContain('Thắng (1/6)');
    expect(screen.getByTestId('wd-dot-0').getAttribute('data-state')).toBe('correct');
  });

  it('sao chép kết quả: nút chia sẻ gọi clipboard và đảo báo info Đã sao chép kết quả', async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, {
      clipboard: { writeText: writeTextMock },
    });

    wrap(<Harness />);
    submitWord(answer().word);

    const shareBtn = screen.getByText('Chia sẻ kết quả');
    await act(async () => {
      fireEvent.click(shareBtn);
    });

    expect(writeTextMock).toHaveBeenCalledTimes(1);
    const ev = screen.getByTestId('wd-island-event');
    expect(ev.getAttribute('data-kind')).toBe('info');
    expect(ev.textContent).toContain('Đã sao chép kết quả');
  });

  it('mốc chuỗi 3 ngày: sau sự kiện finish xuất hiện sự kiện streak', () => {
    // Lưu stats đã thắng 2 ngày liên tiếp
    WordleStore.saveStats(
      {
        played: 2,
        won: 2,
        streak: 2,
        best: 2,
        lastWonDate: addDays(TODAY, -1),
        distribution: [0, 2, 0, 0, 0, 0],
      },
      TODAY
    );

    wrap(<Harness />);
    submitWord(answer().word);

    // Sự kiện finish xuất hiện ngay
    expect(screen.getByTestId('wd-island-event').getAttribute('data-kind')).toBe('finish');

    // Sau 2700ms, sự kiện mốc chuỗi streak xuất hiện
    advance(2800);
    const streakEv = screen.getByTestId('wd-island-event');
    expect(streakEv.getAttribute('data-kind')).toBe('streak');
    expect(streakEv.textContent).toContain('Chuỗi 3 ngày');
  });

  it('bàn phím ảo: click các phím chữ và nút Gửi hoạt động như gõ phím', () => {
    wrap(<Harness />);
    const keyboard = screen.getByLabelText('Bàn phím ảo');
    const ans = answer().word;

    // Gõ từng ký tự qua bàn phím ảo
    for (const ch of ans) {
      const keyBtn = within(keyboard).getByRole('button', { name: ch.toUpperCase() });
      fireEvent.click(keyBtn);
    }

    // Bấm nút Gửi
    const submitBtn = within(keyboard).getByRole('button', { name: 'Gửi' });
    fireEvent.click(submitBtn);

    expect(screen.getByTestId('wd-island-event').getAttribute('data-kind')).toBe('finish');
    expect(screen.getByTestId('wd-stat-today').textContent).toContain('Thắng (1/6)');
  });

  it('FlappingHarness: callback đổi mỗi lần render không làm hỏng trò', () => {
    wrap(<FlappingHarness />);
    submitWord('zzzzzz');
    expect(screen.getByTestId('wd-island-event').getAttribute('data-kind')).toBe('info');
    submitWord(answer().word);
    expect(screen.getByTestId('wd-island-event').getAttribute('data-kind')).toBe('finish');
    expect(WordleStore.getDay(TODAY, '0-3.0').status).toBe('won');
  });

  it('hướng dẫn cách chơi: hiện lần đầu khi chưa xem, có hàng chữ mẫu HOUSE và đóng lại lưu localStorage', () => {
    wrap(<Harness />);

    // Thẻ hướng dẫn hiện lần đầu
    expect(screen.getByTestId('wd-rules-card')).toBeTruthy();
    expect(within(screen.getByTestId('wd-rules-card')).getByRole('heading', { name: 'Cách chơi' })).toBeTruthy();
    expect(screen.getByText('Mỗi ngày một từ')).toBeTruthy();
    expect(screen.getByText('Đoán từ & màu ô')).toBeTruthy();
    expect(screen.getByText('Tăng chuỗi ngày thắng')).toBeTruthy();

    // Hàng ô mẫu HOUSE
    const sampleRow = screen.getByLabelText('HOUSE');
    expect(sampleRow).toBeTruthy();
    expect(within(sampleRow).getByText('H')).toBeTruthy();
    expect(within(sampleRow).getByText('O')).toBeTruthy();
    expect(within(sampleRow).getByText('U')).toBeTruthy();
    expect(within(sampleRow).getByText('S')).toBeTruthy();
    expect(within(sampleRow).getByText('E')).toBeTruthy();

    // Giải thích màu sắc và gợi ý nghĩa
    expect(screen.getByText('Đúng chữ và đúng vị trí.')).toBeTruthy();
    expect(screen.getByText('Có chữ nhưng sai vị trí.')).toBeTruthy();
    expect(screen.getByText('Không có chữ này trong từ.')).toBeTruthy();
    expect(screen.getByText('Gợi ý là nghĩa tiếng Việt nằm trên lưới.')).toBeTruthy();

    // Chưa bấm đóng thì localStorage chưa có cờ
    expect(localStorage.getItem('study_voca_wordle_rules_seen')).toBeNull();

    // Bấm nút "Đã hiểu" để đóng
    fireEvent.click(screen.getByTestId('wd-rules-close'));
    expect(screen.queryByTestId('wd-rules-card')).toBeNull();
    expect(localStorage.getItem('study_voca_wordle_rules_seen')).toBe('true');
  });

  it('nút ? mở lại hướng dẫn cách chơi và nút X đóng lại', () => {
    // Đã lưu cờ trong localStorage -> không tự hiện
    localStorage.setItem('study_voca_wordle_rules_seen', 'true');
    wrap(<Harness />);
    expect(screen.queryByTestId('wd-rules-card')).toBeNull();

    // Bấm nút '?' để mở lại
    fireEvent.click(screen.getByTestId('wd-help-btn'));
    expect(screen.getByTestId('wd-rules-card')).toBeTruthy();

    // Đóng bằng nút X
    fireEvent.click(screen.getByTestId('wd-rules-close-x'));
    expect(screen.queryByTestId('wd-rules-card')).toBeNull();
  });

  it('kết thúc ván thắng: hiện rõ đáp án, nghĩa, số lượt đoán, chuỗi hiện tại và Từ mới vào ngày mai', () => {
    wrap(<Harness />);
    submitWord(answer().word);

    // Đáp án
    expect(screen.getByTestId('wd-result-word').textContent?.trim().toLowerCase()).toBe(answer().word.toLowerCase());
    // Nghĩa
    expect(screen.getByTestId('wd-result-meaning')).toBeTruthy();
    // Số lượt đoán
    expect(screen.getByTestId('wd-result-guesses').textContent).toContain('1/6');
    // Chuỗi hiện tại
    expect(screen.getByTestId('wd-result-streak').textContent).toContain('1');
    // Từ mới vào ngày mai
    expect(screen.getByText('Từ mới vào ngày mai')).toBeTruthy();
  });

  it('kết thúc ván thua: hiện rõ đáp án, nghĩa, số lượt đoán 6/6, chuỗi hiện tại và Từ mới vào ngày mai', () => {
    wrap(<Harness />);
    for (let i = 0; i < 6; i++) {
      submitWord('zzzzzz');
      advance(1500);
    }

    // Đáp án
    expect(screen.getByTestId('wd-result-word').textContent?.trim().toLowerCase()).toBe(answer().word.toLowerCase());
    // Nghĩa
    expect(screen.getByTestId('wd-result-meaning')).toBeTruthy();
    // Số lượt đoán
    expect(screen.getByTestId('wd-result-guesses').textContent).toContain('6/6');
    // Chuỗi hiện tại (về 0 khi thua)
    expect(screen.getByTestId('wd-result-streak').textContent).toContain('0');
    // Từ mới vào ngày mai
    expect(screen.getByText('Từ mới vào ngày mai')).toBeTruthy();
  });
});
