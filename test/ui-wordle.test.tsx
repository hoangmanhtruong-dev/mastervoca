// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import WordleGame from '@/components/games/wordle/WordleGame';
import { WordleStore } from '@/lib/games/wordleStore';
import { dailyWord } from '@/lib/games/wordle';
import { loadArenaMeta, saveArenaAgeGroup } from '@/lib/games/pixelArenaMeta';
import { StorageService } from '@/services/storageService';
import { soundService } from '@/services/soundService';
import type { LevelBand, UserStats, VocabWord } from '@/types/vocab';
import { emptyStats, makeWord } from './helpers';

vi.mock('@/services/soundService', () => ({
  soundService: {
    speakWord: vi.fn(),
    playVictorySound: vi.fn(),
    playErrorSound: vi.fn(),
    playShootSound: vi.fn(),
    playHitSound: vi.fn(),
    playBossCorrectSound: vi.fn(),
    playBossStreakFanfare: vi.fn(),
    playBossWrongSound: vi.fn(),
  },
}));

const TODAY = '2026-03-10';

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date(`${TODAY}T12:00:00`));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const wrap = (ui: React.ReactElement) => render(<LocaleProvider>{ui}</LocaleProvider>);
const press = (key: string) => act(() => void fireEvent.keyDown(window, { key }));
const typeWord = (w: string) => w.split('').forEach((ch) => press(ch));
const submitWord = (w: string) => {
  typeWord(w);
  press('Enter');
};

describe('Flagship #3: Mật Mã Cổ Ngữ Pixel (WordleGame)', () => {
  const pool: VocabWord[] = [
    // Từ 3 chữ cái cho nhóm 0–3 tuổi
    makeWord('b0-s01', 'cat', { band: '0-3.0', topicId: 'animal', vietnamese: 'con mèo' }),
    makeWord('b0-s02', 'dog', { band: '0-3.0', topicId: 'animal', vietnamese: 'con chó' }),
    makeWord('b0-s03', 'sun', { band: '0-3.0', topicId: 'weather', vietnamese: 'mặt trời' }),
    // Từ 4 chữ cái cho nhóm 4–6 tuổi
    makeWord('b0-m01', 'bird', { band: '0-3.0', topicId: 'animal', vietnamese: 'con chim' }),
    makeWord('b0-m02', 'cake', { band: '0-3.0', topicId: 'food', vietnamese: 'bánh ngọt' }),
    // Từ 6 chữ cái cho nhóm 7–10 tuổi (chuẩn dailyWord 5–9 chữ)
    ...['planet', 'garden', 'bridge', 'castle', 'dragon', 'forest', 'hunter', 'island'].map((w, i) =>
      makeWord(`b0-${String(i).padStart(3, '0')}`, w, {
        band: '0-3.0',
        topicId: 'sys',
        vietnamese: `nghĩa của ${w}`,
        example: `Look at the ${w} today.`,
      })
    ),
  ];

  const answer7to10 = () => dailyWord(pool, '0-3.0', TODAY)!;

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

  it('Sảnh Đấu hiển thị PixelArenaShell, CipherTempleCanvas, chuỗi ngày, điểm cao nhất và 2 nút chơi', () => {
    const onExit = vi.fn();
    wrap(<Harness onExit={onExit} />);

    expect(screen.getByTestId('pixel-arena-shell').getAttribute('data-arena-id')).toBe('wordle');
    expect(screen.getByText('Mật Mã Cổ Ngữ Pixel')).toBeTruthy();
    expect(screen.getByTestId('wordle-lobby')).toBeTruthy();
    expect(screen.getByTestId('cipher-temple-canvas')).toBeTruthy();
    expect(screen.getByTestId('wordle-lobby-streak').textContent).toContain('0');
    expect(screen.getByTestId('wordle-lobby-best-score').textContent).toContain('0');

    expect(screen.getByTestId('wordle-daily-btn').textContent).toContain('Giải Mật Mã Hôm Nay');
    expect(screen.getByTestId('wordle-endless-btn').textContent).toContain('Chơi Vô Hạn');

    fireEvent.click(screen.getByTestId('pa-exit-btn'));
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('chuyển tab BXH, Huy hiệu (1 · 7 · 14 · 30 ngày) và Tuỳ chỉnh 3 nhóm tuổi', () => {
    wrap(<Harness />);

    // Tab BXH
    fireEvent.click(screen.getByTestId('pa-tab-rank'));
    expect(screen.getByTestId('pixel-arena-leaderboard')).toBeTruthy();
    expect(screen.getByTestId('pa-tab-family')).toBeTruthy();
    expect(screen.getByTestId('pa-tab-week')).toBeTruthy();

    // Tab Huy hiệu
    fireEvent.click(screen.getByTestId('pa-tab-badges'));
    expect(screen.getByTestId('wordle-badges-panel')).toBeTruthy();
    expect(screen.getByTestId('wordle-badge-cipher-1')).toBeTruthy();
    expect(screen.getByTestId('wordle-badge-cipher-7')).toBeTruthy();
    expect(screen.getByTestId('wordle-badge-cipher-14')).toBeTruthy();
    expect(screen.getByTestId('wordle-badge-cipher-30')).toBeTruthy();

    // Tab Tuỳ chỉnh -> chọn nhóm 0–3 tuổi
    fireEvent.click(screen.getByTestId('pa-tab-settings'));
    expect(screen.getByTestId('pa-settings-panel')).toBeTruthy();
    fireEvent.click(screen.getByTestId('pa-age-0'));
    expect(loadArenaMeta('wordle').ageGroup).toBe(0);
    expect(screen.getByTestId('pa-age-0').getAttribute('aria-checked')).toBe('true');

    // Chọn nhóm 4–6 tuổi
    fireEvent.click(screen.getByTestId('pa-age-1'));
    expect(loadArenaMeta('wordle').ageGroup).toBe(1);
  });

  it('thích ứng 3 nhóm tuổi: 0–3t chọn từ 3 chữ kèm emoji & nghĩa, 4–6t chọn từ 3–4 chữ, 7–10t ẩn nghĩa tới khi bấm gợi ý', () => {
    // 0–3 tuổi
    saveArenaAgeGroup('wordle', 0);
    wrap(<Harness />);
    fireEvent.click(screen.getByTestId('wordle-daily-btn'));
    expect(screen.getByTestId('wordle-age-badge').textContent).toContain('0–3 tuổi · 3 chữ');
    expect(screen.getByTestId('wordle-age-emoji')).toBeTruthy();
    expect(screen.getByTestId('wordle-meaning-hint')).toBeTruthy();
    cleanup();

    // 4–6 tuổi
    saveArenaAgeGroup('wordle', 1);
    wrap(<Harness />);
    fireEvent.click(screen.getByTestId('wordle-daily-btn'));
    expect(screen.getByTestId('wordle-age-badge').textContent).toContain('4–6 tuổi');
    expect(screen.getByTestId('wordle-meaning-hint')).toBeTruthy();
    cleanup();

    // 7–10 tuổi
    saveArenaAgeGroup('wordle', 2);
    wrap(<Harness />);
    fireEvent.click(screen.getByTestId('wordle-daily-btn'));
    expect(screen.getByTestId('wordle-age-badge').textContent).toContain('7–10 tuổi · 6 chữ');
    expect(screen.queryByTestId('wordle-meaning-hint')).toBeNull();
    fireEvent.click(screen.getByTestId('wordle-hint-meaning-btn'));
    expect(screen.getByTestId('wordle-meaning-hint')).toBeTruthy();
  });

  it('gõ bàn phím cứng & ảo, chấm ô đá cổ ngữ (absent/present/correct), phát âm và hé lộ 1 chữ', () => {
    wrap(<Harness />);
    fireEvent.click(screen.getByTestId('wordle-daily-btn'));

    // Gõ thiếu chữ rồi Enter -> báo lỗi, không tiêu lượt
    typeWord('abc');
    press('Enter');
    expect(screen.getByRole('status').textContent).toContain('Chưa đủ 6 chữ');
    expect(WordleStore.getDay(TODAY, '0-3.0').guesses).toHaveLength(0);

    // Xoá hết bằng Backspace
    press('Backspace');
    press('Backspace');
    press('Backspace');

    // Nghe phát âm
    fireEvent.click(screen.getByTestId('wordle-speak-btn'));
    expect(soundService.speakWord).toHaveBeenCalledWith(answer7to10().word);

    // Hé lộ 1 chữ
    fireEvent.click(screen.getByTestId('wordle-reveal-letter-btn'));
    expect(screen.getByTestId('wordle-revealed-letters').textContent).toContain(
      answer7to10().word[0].toUpperCase()
    );

    // Gửi 1 lượt sai toàn bộ chữ
    submitWord('zzzzzz');
    expect(screen.getByTestId('wordle-cell-0-0').getAttribute('data-state')).toBe('absent');
    expect(soundService.playBossWrongSound).toHaveBeenCalled();

    // Gõ đúng đáp án qua bàn phím ảo
    const keyboard = screen.getByTestId('wordle-keyboard');
    const ans = answer7to10().word;
    for (const ch of ans) {
      fireEvent.click(within(keyboard).getByRole('button', { name: ch.toUpperCase() }));
    }
    fireEvent.click(screen.getByTestId('wordle-submit-btn'));

    // Ô hàng 1 chuyển xanh ngọc (correct), rương mở ('won'), đã dùng gợi ý -> SRS vẫn ghi nhận hoàn thành
    expect(screen.getByTestId('wordle-cell-1-0').getAttribute('data-state')).toBe('correct');
    expect(screen.getByTestId('cipher-temple-canvas').getAttribute('data-state')).toBe('won');
    expect(screen.getByTestId('wd-result-word').textContent?.trim().toLowerCase()).toBe(ans);
    expect(screen.getByTestId('wd-result-guesses').textContent).toContain('2/6');
    expect(StorageService.getStats().completedWordIds).toContain(answer7to10().id);
  });

  it('thắng Mật Mã Hôm Nay: phát âm RPG, ghi recordArenaRun, mở khóa huy hiệu Giải Mã 1 ngày', () => {
    wrap(<Harness />);
    fireEvent.click(screen.getByTestId('wordle-daily-btn'));

    const ans = answer7to10().word;
    submitWord(ans);

    expect(soundService.playBossStreakFanfare).toHaveBeenCalled();
    expect(WordleStore.getStats()).toMatchObject({ won: 1, played: 1, streak: 1 });

    const meta = loadArenaMeta('wordle');
    expect(meta.bestScore).toBeGreaterThan(0);
    expect(meta.bestMetric).toBe(1);
    expect(meta.unlockedBadges).toContain('cipher-1');

    // Quay về Sảnh Đấu & kiểm tra tab Huy hiệu đã mở cipher-1
    fireEvent.click(screen.getByTestId('wordle-return-lobby-btn'));
    expect(screen.getByTestId('wordle-lobby-streak').textContent).toContain('1');
    fireEvent.click(screen.getByTestId('pa-tab-badges'));
    expect(screen.getByTestId('wordle-badge-cipher-1').getAttribute('data-unlocked')).toBe('true');
  });

  it('thua sau 6 lượt: rương chuyển trạng thái lost, ghi SRS wrong & hiển thị đáp án', () => {
    wrap(<Harness />);
    fireEvent.click(screen.getByTestId('wordle-daily-btn'));

    for (let i = 0; i < 6; i++) {
      submitWord('zzzzzz');
    }

    expect(soundService.playBossWrongSound).toHaveBeenCalledWith(true);
    expect(screen.getByTestId('cipher-temple-canvas').getAttribute('data-state')).toBe('lost');
    expect(screen.getByTestId('wd-result-word').textContent?.trim().toLowerCase()).toBe(
      answer7to10().word
    );
    expect(screen.getByTestId('wd-result-guesses').textContent).toContain('6/6');
    expect(StorageService.getStats().mistypedWordIds).toContain(answer7to10().id);
  });

  it('chế độ Chơi Vô Hạn: vào từ Sảnh Đấu, giải xong chuyển sang vòng #2 mượt mà', () => {
    // Chọn nhóm 0–3t (3 chữ: cat, dog, sun) để dễ xác định và thử chơi tiếp vô hạn
    saveArenaAgeGroup('wordle', 0);
    wrap(<Harness />);
    fireEvent.click(screen.getByTestId('wordle-endless-btn'));

    expect(screen.getByTestId('wordle-mode-badge').textContent).toContain('Chơi Vô Hạn · Vòng #1');

    // Thua nhanh 6 lượt để lộ kết quả và bấm Từ Tiếp Theo
    for (let i = 0; i < 6; i++) {
      submitWord('zzz');
    }
    expect(screen.getByTestId('wordle-result-panel')).toBeTruthy();

    fireEvent.click(screen.getByTestId('wordle-next-endless-btn'));
    expect(screen.getByTestId('wordle-mode-badge').textContent).toContain('Chơi Vô Hạn · Vòng #2');
    expect(screen.getByTestId('wordle-cell-0-0').getAttribute('data-state')).toBe('empty');
  });
});
