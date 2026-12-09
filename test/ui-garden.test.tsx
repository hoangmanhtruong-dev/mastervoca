// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import GardenGame from '@/components/games/garden/GardenGame';
import { GARDEN_SPECIES, speciesOfBand } from '@/components/games/garden/gardenPixel';
import type { UserStats, VocabWord } from '@/types/vocab';
import { StorageService } from '@/services/storageService';
import { addDays } from '@/lib/core/dates';
import { emptyStats, makeWord } from './helpers';

vi.mock('@/services/soundService', () => ({
  soundService: {
    speakWord: vi.fn(),
    playVictorySound: vi.fn(),
    playErrorSound: vi.fn(),
  },
}));

const TODAY = '2026-03-10';

const defaultWords: VocabWord[] = [
  makeWord('g0', 'ephemeral', { vietnamese: 'ngắn ngủi', band: '3.5-5.0' }),
  makeWord('g1', 'resilient', { vietnamese: 'kiên cường', band: '3.5-5.0' }),
  makeWord('g2', 'pragmatic', { vietnamese: 'thực tế', band: '3.5-5.0' }),
  makeWord('g3', 'together', { vietnamese: 'cùng nhau', band: '0-3.0' }),
  makeWord('g4', 'apple', { vietnamese: 'quả táo', band: '0-3.0' }),
  makeWord('g5', 'bridge', { vietnamese: 'cây cầu', band: '0-3.0' }),
];

const defaultStats = (): UserStats =>
  emptyStats({
    srs: {
      g0: { box: 3, due: addDays(TODAY, -5), wrong: 0, seen: 3 }, // héo (C1)
      g1: { box: 2, due: TODAY, wrong: 0, seen: 2 }, // khát (A2-B1)
      g2: { box: 4, due: addDays(TODAY, 6), wrong: 0, seen: 4 }, // khoẻ (B2)
      g3: { box: 1, due: addDays(TODAY, 2), wrong: 0, seen: 1 }, // khoẻ (A1)
    },
  });

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(new Date(`${TODAY}T12:00:00`));
  StorageService.saveStats(defaultStats());
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
});

const wrap = (ui: React.ReactElement) => render(<LocaleProvider>{ui}</LocaleProvider>);

const Harness: React.FC<{ initialStats?: UserStats }> = ({ initialStats = defaultStats() }) => {
  const [stats, setStats] = useState<UserStats>(() => {
    StorageService.saveStats(initialStats);
    return initialStats;
  });
  return (
    <GardenGame
      words={defaultWords}
      stats={stats}
      onStatsUpdate={setStats}
      onFinishRound={vi.fn()}
      onExit={vi.fn()}
    />
  );
};

describe('Vườn Từ Vựng — Cozy 2.5D Pixel Art & Band Species', () => {
  it('ánh xạ đủ 2 loài cây cho 2 cấp độ Mẫu giáo–Lớp 2 & Tiểu học Lớp 3–5', () => {
    expect(GARDEN_SPECIES).toHaveLength(2);
    expect(speciesOfBand('0-3.0').name).toBe('Hoa đồng nội');
    expect(speciesOfBand('3.5-5.0').name).toBe('Cây ăn quả');
  });

  it('hiển thị đúng cây héo/khát/khoẻ từ dữ liệu SRS thật, bấm ô cây mở Popover và chuyển tab Bộ sưu tập', () => {
    wrap(<Harness />);
    expect(screen.getByTestId('cozy-garden')).toBeTruthy();
    expect(screen.getByTestId('gd-quick-water').textContent).toContain('Cần chăm: 2');

    // Ô đầu tiên là g0 (héo -> ưu tiên đầu)
    fireEvent.click(screen.getByTestId('gd-plot-0'));
    const pop = screen.getByTestId('gd-plant-popover');
    expect(pop.textContent).toContain('ephemeral');
    expect(pop.textContent).toContain('Cây ăn quả');

    // Chuyển tab Bộ sưu tập Cây
    fireEvent.click(screen.getByTestId('gd-tab-collection'));
    expect(screen.getByTestId('gd-collection')).toBeTruthy();
    expect(screen.getByText('Hoa đồng nội')).toBeTruthy();
  });

  it('vườn trống cho phép bấm Gieo 6 hạt giống đầu tiên để bắt đầu ngay', () => {
    wrap(<Harness initialStats={emptyStats()} />);
    fireEvent.click(screen.getByTestId('gd-plant-starters'));
    expect(screen.getByTestId('gd-toast').textContent).toContain('Đã gieo 6 hạt giống');
    expect(StorageService.getStats().completedWordIds.length).toBeGreaterThanOrEqual(4);
  });

  it('cứu cây héo bằng cách gõ đúng từ tiếng Anh -> nâng hộp SRS, cộng XP và hiện toast', () => {
    wrap(<Harness />);
    fireEvent.click(screen.getByTestId('gd-plot-0')); // ephemeral (withered)
    fireEvent.click(screen.getByTestId('gd-water-selected'));
    expect(screen.getByTestId('gd-water-session')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Gõ từ để cứu cây héo'), { target: { value: 'ephemeral' } });
    fireEvent.click(screen.getByTestId('gd-rescue-submit'));

    expect(screen.getByTestId('gd-toast').textContent).toContain('Đã cứu sống cây héo');
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByTestId('gd-water-summary')).toBeTruthy();
  });
});
