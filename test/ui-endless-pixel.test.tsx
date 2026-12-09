// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import EndlessGame from '@/components/games/endless/EndlessGame';
import {
  loadArenaFamilyLeaderboard,
  loadArenaMeta,
  saveArenaAgeGroup,
} from '@/lib/games/pixelArenaMeta';
import { StorageService } from '@/services/storageService';
import type { RoundResult, UserStats, VocabWord } from '@/types/vocab';
import { emptyStats, makeWord } from './helpers';

const mockSound = vi.hoisted(() => ({
  playBossCorrectSound: vi.fn(),
  playBossStreakFanfare: vi.fn(),
  playBossWrongSound: vi.fn(),
  speakWord: vi.fn(),
}));

vi.mock('@/services/soundService', () => ({
  soundService: mockSound,
}));

const WORDS: VocabWord[] = [
  makeWord('w-apple', 'apple', { vietnamese: 'quả táo' }),
  makeWord('w-tiger', 'tiger', { vietnamese: 'con hổ' }),
  makeWord('w-river', 'river', { vietnamese: 'dòng sông' }),
  makeWord('w-cloud', 'cloud', { vietnamese: 'đám mây' }),
  makeWord('w-castle', 'castle', { vietnamese: 'lâu đài' }),
  makeWord('w-planet', 'planet', { vietnamese: 'hành tinh' }),
];

const VI_TO_WORD = new Map(WORDS.map((w) => [w.vietnamese, w.word]));

const wrap = (ui: React.ReactElement) => render(<LocaleProvider>{ui}</LocaleProvider>);
const advance = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

const makeHandlers = () => ({
  onStatsUpdate: vi.fn<(s: UserStats) => void>(),
  onFinishRound: vi.fn<(r: RoundResult) => void>(),
  onExit: vi.fn(),
});

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-04-10T10:00:00'));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('Flagship #1: Tháp Sinh Tồn Pixel (EndlessGame)', () => {
  it('hiển thị Sảnh Đấu với Canvas, kỷ lục, nút bắt đầu và chuyển đổi đủ 4 tab (Sảnh Đấu · BXH · Huy hiệu · Tuỳ chỉnh)', () => {
    const h = makeHandlers();
    wrap(<EndlessGame words={WORDS} stats={emptyStats()} {...h} />);

    expect(screen.getByTestId('pixel-arena-shell').getAttribute('data-arena-id')).toBe('endless');
    expect(screen.getByTestId('endless-lobby')).toBeTruthy();
    expect(screen.getByTestId('survival-tower-canvas')).toBeTruthy();
    expect(screen.getByTestId('endless-best-score').textContent).toBe('0');
    expect(screen.getByTestId('endless-best-wave').textContent).toBe('Tầng 0');
    expect(screen.getByTestId('endless-start-btn')).toBeTruthy();

    // Tab BXH
    fireEvent.click(screen.getByTestId('pa-tab-rank'));
    const lb = screen.getByTestId('pixel-arena-leaderboard');
    expect(lb).toBeTruthy();
    expect(within(lb).getByText(/Tháp Sinh Tồn Pixel/)).toBeTruthy();

    // Tab Huy hiệu (4 huy hiệu: Tầng 5, 15, 30, 50)
    fireEvent.click(screen.getByTestId('pa-tab-badges'));
    expect(screen.getByTestId('endless-badges-panel')).toBeTruthy();
    expect(screen.getByTestId('endless-badge-endless-wave-5').getAttribute('data-unlocked')).toBe('false');
    expect(screen.getByTestId('endless-badge-endless-wave-15')).toBeTruthy();
    expect(screen.getByTestId('endless-badge-endless-wave-30')).toBeTruthy();
    expect(screen.getByTestId('endless-badge-endless-wave-50')).toBeTruthy();

    // Tab Tuỳ chỉnh -> đổi 3 nhóm tuổi 0-3 / 4-6 / 7-10
    fireEvent.click(screen.getByTestId('pa-tab-settings'));
    fireEvent.click(screen.getByTestId('pa-age-0'));
    expect(loadArenaMeta('endless').ageGroup).toBe(0);

    fireEvent.click(screen.getByTestId('pa-age-1'));
    expect(loadArenaMeta('endless').ageGroup).toBe(1);

    fireEvent.click(screen.getByTestId('pa-age-2'));
    expect(loadArenaMeta('endless').ageGroup).toBe(2);
  });

  it('nhóm 0–3 tuổi: phát âm từ kho KIDS_TOPICS, hiện 2 hình lựa chọn và cộng điểm khi chạm đúng', () => {
    saveArenaAgeGroup('endless', 0);
    const h = makeHandlers();
    wrap(<EndlessGame words={WORDS} stats={emptyStats()} {...h} />);

    fireEvent.click(screen.getByTestId('endless-start-btn'));
    expect(screen.getByTestId('endless-mode-age-0')).toBeTruthy();
    expect(mockSound.speakWord).toHaveBeenCalledTimes(1);

    const targetWord = mockSound.speakWord.mock.calls[0][0] as string;
    const choice0 = screen.getByTestId('endless-choice-0');
    const choice1 = screen.getByTestId('endless-choice-1');
    const correctBtn = choice0.getAttribute('data-word') === targetWord ? choice0 : choice1;

    fireEvent.click(correctBtn);
    expect(mockSound.playBossCorrectSound).toHaveBeenCalledWith(1);
    expect(screen.getByTestId('endless-wave').textContent).toBe('Tầng 2');
    expect(screen.getByTestId('endless-combo').textContent).toContain('x1');
  });

  it('nhóm 4–6 tuổi: hiện 3 lựa chọn từ tiếng Anh và ghi SRS khi chọn đúng', () => {
    saveArenaAgeGroup('endless', 1);
    const h = makeHandlers();
    wrap(<EndlessGame words={WORDS} stats={emptyStats()} {...h} />);

    fireEvent.click(screen.getByTestId('endless-start-btn'));
    expect(screen.getByTestId('endless-mode-age-1')).toBeTruthy();

    const choices = [
      screen.getByTestId('endless-choice-0'),
      screen.getByTestId('endless-choice-1'),
      screen.getByTestId('endless-choice-2'),
    ];
    expect(choices).toHaveLength(3);

    // Tìm nghĩa tiếng Việt đang hiển thị và bấm đáp án khớp
    const matchedWord = WORDS.find((w) => screen.queryByText(w.vietnamese));
    expect(matchedWord).toBeDefined();
    const btn = choices.find((c) => c.getAttribute('data-word') === matchedWord!.word)!;
    fireEvent.click(btn);

    expect(mockSound.playBossCorrectSound).toHaveBeenCalledWith(1);
    expect(StorageService.getStats().srs?.[matchedWord!.id]).toBeDefined();
    expect(h.onStatsUpdate).toHaveBeenCalled();
  });

  it('nhóm 7–10 tuổi: gõ đúng 5 tầng mở huy hiệu Thủ Thành Tầng 5, đạt Combo x3 phát fanfare, mất 3 tim sẽ tổng kết và ghi BXH Gia đình', () => {
    saveArenaAgeGroup('endless', 2);
    const h = makeHandlers();
    wrap(<EndlessGame words={WORDS} stats={emptyStats()} {...h} />);

    fireEvent.click(screen.getByTestId('endless-start-btn'));
    expect(screen.getByTestId('endless-mode-age-2')).toBeTruthy();

    // Trả lời đúng 5 tầng liên tiếp
    for (let i = 0; i < 5; i++) {
      const vi = screen.getByTestId('endless-prompt-vi').textContent!.trim();
      const answer = VI_TO_WORD.get(vi)!;
      const input = screen.getByTestId('endless-type-input');
      fireEvent.change(input, { target: { value: answer } });
      fireEvent.submit(input.closest('form')!);
      advance(450);
    }

    expect(mockSound.playBossStreakFanfare).toHaveBeenCalledWith(3);
    expect(screen.getByTestId('endless-wave').textContent).toBe('Tầng 6');
    expect(screen.getByTestId('endless-combo').textContent).toContain('x5');

    // Trả lời sai 3 lần liên tiếp để hết 3 tim
    for (let miss = 0; miss < 3; miss++) {
      const input = screen.getByTestId('endless-type-input');
      fireEvent.change(input, { target: { value: 'zzzzzz' } });
      fireEvent.submit(input.closest('form')!);
      advance(750);
    }

    expect(mockSound.playBossWrongSound).toHaveBeenCalledTimes(3);
    expect(screen.getByTestId('endless-gameover')).toBeTruthy();
    expect(screen.getByTestId('endless-summary-wave').textContent).toBe('5');
    expect(screen.getByTestId('endless-new-badges').textContent).toContain('Thủ Thành Tầng 5');

    // Kiểm tra lưu meta & BXH Gia đình
    const meta = loadArenaMeta('endless');
    expect(meta.bestScore).toBeGreaterThan(0);
    expect(meta.bestMetric).toBe(5);
    expect(meta.unlockedBadges).toContain('endless-wave-5');

    const family = loadArenaFamilyLeaderboard('endless');
    expect(family.length).toBe(1);
    expect(family[0].bestMetric).toBe(5);

    // Quay về Sảnh Đấu thấy kỷ lục mới
    fireEvent.click(screen.getByTestId('endless-lobby-btn'));
    expect(screen.getByTestId('endless-lobby')).toBeTruthy();
    expect(screen.getByTestId('endless-best-wave').textContent).toBe('Tầng 5');
  });
});
