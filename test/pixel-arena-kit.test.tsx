// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import {
  buildArenaSampleLeaderboard,
  loadArenaFamilyLeaderboard,
  loadArenaMeta,
  recordArenaRun,
  saveArenaAgeGroup,
} from '@/lib/games/pixelArenaMeta';
import { addProfile, setActiveProfile } from '@/lib/core/profiles';
import { PixelArenaShell } from '@/components/games/pixelarena/PixelArenaShell';
import { PixelArenaLeaderboard } from '@/components/games/pixelarena/PixelArenaLeaderboard';
import { GameLauncher } from '@/components/games/GameLauncher';
import { ResultOverlay } from '@/components/gamekit/ResultOverlay';
import { GAMES } from '@/games/registry';
import { soundService } from '@/services/soundService';
import { emptyStats, makeTopic, makeWord } from './helpers';

vi.mock('@/services/soundService', () => ({
  soundService: {
    playStarReveal: vi.fn(),
    playBossStreakFanfare: vi.fn(),
    playVictorySound: vi.fn(),
  },
}));

const wrap = (ui: React.ReactElement) => render(<LocaleProvider>{ui}</LocaleProvider>);

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
});

describe('pixelArenaMeta', () => {
  it('lưu kỷ lục cá nhân, mở khóa huy hiệu không trùng và lưu nhóm tuổi theo từng Arena', () => {
    const initial = loadArenaMeta('endless');
    expect(initial).toEqual({
      bestScore: 0,
      bestMetric: 0,
      plays: 0,
      unlockedBadges: [],
      ageGroup: 2,
    });

    const updatedAge = saveArenaAgeGroup('endless', 0);
    expect(updatedAge.ageGroup).toBe(0);
    expect(loadArenaMeta('endless').ageGroup).toBe(0);
    expect(loadArenaMeta('wordle').ageGroup).toBe(2);

    const run1 = recordArenaRun({
      arenaId: 'endless',
      weekKey: '2026-W50',
      score: 1200,
      metricValue: 15,
      badgeIdsUnlocked: ['wave-5', 'wave-15'],
    });
    expect(run1.isNewBest).toBe(true);
    expect(run1.newlyUnlockedBadges).toEqual(['wave-5', 'wave-15']);
    expect(run1.meta.bestScore).toBe(1200);
    expect(run1.meta.bestMetric).toBe(15);
    expect(run1.meta.plays).toBe(1);

    const run2 = recordArenaRun({
      arenaId: 'endless',
      weekKey: '2026-W50',
      score: 900,
      metricValue: 20,
      badgeIdsUnlocked: ['wave-15', 'wave-20'],
    });
    expect(run2.isNewBest).toBe(false);
    expect(run2.newlyUnlockedBadges).toEqual(['wave-20']);
    expect(run2.meta.bestScore).toBe(1200);
    expect(run2.meta.bestMetric).toBe(20);
    expect(run2.meta.plays).toBe(2);
    expect(run2.meta.unlockedBadges).toEqual(['wave-5', 'wave-15', 'wave-20']);
  });

  it('BXH Gia đình xếp hạng đồng hạng rank và gắn đúng isCurrentProfile theo profiles.ts', () => {
    const p1 = addProfile({ name: 'Bố Minh', world: 'warrior', avatar: '🐯' })!;
    const p2 = addProfile({ name: 'Bé Bi', world: 'kid', avatar: '🦊' })!;
    const p3 = addProfile({ name: 'Bé Na', world: 'arena', avatar: '🐼' })!;

    setActiveProfile(p1.id);
    recordArenaRun({ arenaId: 'lane-runner', weekKey: '2026-W50', score: 1500, metricValue: 1500 });

    setActiveProfile(p2.id);
    recordArenaRun({ arenaId: 'lane-runner', weekKey: '2026-W50', score: 1500, metricValue: 1800 });

    setActiveProfile(p3.id);
    recordArenaRun({ arenaId: 'lane-runner', weekKey: '2026-W50', score: 900, metricValue: 900 });

    const board = loadArenaFamilyLeaderboard('lane-runner', '2026-W50');
    expect(board).toHaveLength(3);
    // Bé Bi & Bố Minh cùng 1500 điểm -> đồng hạng #1 (Bé Bi metric 1800 đứng trước), Bé Na hạng #3
    expect(board.map((e) => ({ name: e.profileName, rank: e.rank, cur: e.isCurrentProfile }))).toEqual([
      { name: 'Bé Bi', rank: 1, cur: false },
      { name: 'Bố Minh', rank: 1, cur: false },
      { name: 'Bé Na', rank: 3, cur: true },
    ]);
  });

  it('buildArenaSampleLeaderboard ổn định theo tuần ISO và xử lý đồng hạng', () => {
    const a = buildArenaSampleLeaderboard('wordle', '2026-W50', 400, 'An');
    const b = buildArenaSampleLeaderboard('wordle', '2026-W50', 400, 'An');
    expect(a).toEqual(b);
    expect(a.some((r) => r.isUser && r.name === 'An' && r.score === 400)).toBe(true);

    // Đồng hạng với bot đầu tiên
    const topBotScore = a.find((r) => !r.isUser)!.score;
    const tied = buildArenaSampleLeaderboard('wordle', '2026-W50', topBotScore, 'An');
    const topRows = tied.filter((r) => r.score === topBotScore);
    expect(topRows.length).toBeGreaterThanOrEqual(2);
    expect(new Set(topRows.map((r) => r.rank)).size).toBe(1);
  });
});

describe('PixelArenaShell', () => {
  it('hiển thị header, 4 tab, thoát và chọn 3 nhóm tuổi trong tab Tuỳ chỉnh', () => {
    const onTabChange = vi.fn();
    const onAgeChange = vi.fn();
    const onExit = vi.fn();

    const { rerender } = wrap(
      <PixelArenaShell
        arenaId="endless"
        title="Tháp Sinh Tồn Pixel"
        badgeLetter="T"
        accentColor="#ef4444"
        activeTab="lobby"
        onTabChange={onTabChange}
        ageGroup={2}
        onAgeChange={onAgeChange}
        onExit={onExit}
      >
        <div data-testid="lobby-body">Nội dung Sảnh Đấu</div>
      </PixelArenaShell>
    );

    expect(screen.getByText('Tháp Sinh Tồn Pixel')).toBeTruthy();
    expect(screen.getByTestId('lobby-body')).toBeTruthy();

    fireEvent.click(screen.getByTestId('pa-exit-btn'));
    expect(onExit).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('pa-tab-settings'));
    expect(onTabChange).toHaveBeenCalledWith('settings');

    rerender(
      <LocaleProvider>
        <PixelArenaShell
          arenaId="endless"
          title="Tháp Sinh Tồn Pixel"
          badgeLetter="T"
          accentColor="#ef4444"
          activeTab="settings"
          onTabChange={onTabChange}
          ageGroup={2}
          onAgeChange={onAgeChange}
          onExit={onExit}
        />
      </LocaleProvider>
    );

    expect(screen.getByTestId('pa-settings-panel')).toBeTruthy();
    fireEvent.click(screen.getByTestId('pa-age-0'));
    expect(onAgeChange).toHaveBeenCalledWith(0);
    fireEvent.click(screen.getByTestId('pa-age-1'));
    expect(onAgeChange).toHaveBeenCalledWith(1);
  });
});

describe('PixelArenaLeaderboard', () => {
  it('chuyển đổi tab Gia đình / Máy này và Tuần này, hiển thị Podium Top 3 và danh sách xếp hạng', () => {
    recordArenaRun({
      arenaId: 'wordle',
      weekKey: '2026-W50',
      score: 520,
      metricValue: 7,
      profileId: 'main',
      profileName: 'Minh',
      avatar: '🦊',
    });

    wrap(
      <PixelArenaLeaderboard
        arenaId="wordle"
        arenaTitle="Mật Mã Cổ Ngữ"
        weekKey="2026-W50"
        userScore={520}
        userName="Minh"
        metricLabel="Chuỗi"
      />
    );

    expect(screen.getByTestId('pa-tab-family').getAttribute('aria-selected')).toBe('true');
    expect(screen.getByTestId('pa-podium')).toBeTruthy();
    expect(within(screen.getByTestId('pa-list')).getByText('Minh')).toBeTruthy();

    fireEvent.click(screen.getByTestId('pa-tab-week'));
    expect(screen.getByTestId('pa-tab-week').getAttribute('aria-selected')).toBe('true');
    expect(within(screen.getByTestId('pa-list')).getByText('Mây')).toBeTruthy();
  });
});

describe('Registry 2 tầng & GameLauncher bộ lọc độ tuổi', () => {
  it('registry có đúng 4 Flagship Pixel Arenas và 15 Quick Games, mọi game đều có ageGroups hợp lệ', () => {
    const flagships = GAMES.filter((g) => g.tier === 'flagship').map((g) => g.id).sort();
    const quicks = GAMES.filter((g) => g.tier === 'quick');
    expect(flagships).toEqual(['endless', 'lane-runner', 'weekly-boss', 'wordle']);
    expect(quicks).toHaveLength(15);
    for (const g of GAMES) {
      expect(g.ageGroups.length, g.id).toBeGreaterThan(0);
    }
  });

  it('GameLauncher hiển thị 4 Flagship cards và thanh lọc 4 nút tuổi lọc đúng Quick Games', () => {
    const topic = makeTopic(
      't1',
      '0-3.0',
      ['river', 'stone', 'cloud', 'bridge', 'garden', 'window'].map((w, i) =>
        makeWord(`w-${i}`, w, { topicId: 't1', band: '0-3.0' })
      )
    );
    wrap(
      <GameLauncher
        selected="falling"
        isPro
        topics={[topic]}
        stats={emptyStats()}
        band="0-3.0"
        onSelectBand={vi.fn()}
        lockedTopicIds={new Set()}
        onLaunch={vi.fn()}
        onLaunchSpecial={vi.fn()}
        onLockedClick={vi.fn()}
      />
    );

    const flagshipCards = screen.getAllByTestId('flagship-card');
    expect(flagshipCards).toHaveLength(4);
    expect(flagshipCards.every((c) => c.textContent?.includes('Pixel Arena'))).toBe(true);

    // Lọc 0-3 tuổi: chỉ hiện Quick Games có ageGroups chứa 0
    const expectedAge0 = GAMES.filter((g) => g.tier === 'quick' && g.ageGroups.includes(0)).length;
    fireEvent.click(screen.getByTestId('launcher-age-0'));
    expect(screen.getAllByTestId('game-card')).toHaveLength(expectedAge0);

    // Lọc 4-6 tuổi
    const expectedAge1 = GAMES.filter((g) => g.tier === 'quick' && g.ageGroups.includes(1)).length;
    fireEvent.click(screen.getByTestId('launcher-age-1'));
    expect(screen.getAllByTestId('game-card')).toHaveLength(expectedAge1);

    // Lọc 7-10 tuổi: toàn bộ 15 Quick Games
    fireEvent.click(screen.getByTestId('launcher-age-2'));
    expect(screen.getAllByTestId('game-card')).toHaveLength(15);

    // Quay về Tất cả -> hiện lại 4 Flagship + 8 featured bento cards
    fireEvent.click(screen.getByTestId('launcher-age-all'));
    expect(screen.getAllByTestId('flagship-card')).toHaveLength(4);
    expect(screen.getAllByTestId('game-card')).toHaveLength(8);
  });
});

describe('ResultOverlay nâng cấp (rpgSound & srsSummary)', () => {
  it('phát fanfare RPG khi bật rpgSound và hiển thị tóm tắt SRS 3 mức', () => {
    wrap(
      <ResultOverlay
        score={680}
        xp={120}
        accuracy={85}
        stars={3}
        rpgSound
        srsSummary={{ self: 8, assisted: 2, wrong: 1 }}
        onReplay={vi.fn()}
        onExit={vi.fn()}
      />
    );

    expect(soundService.playBossStreakFanfare).toHaveBeenCalledWith(8);
    const srsBox = screen.getByTestId('gk-srs-summary');
    expect(srsBox.textContent).toContain('Tự nhớ');
    expect(srsBox.textContent).toContain('8');
    expect(srsBox.textContent).toContain('Có gợi ý');
    expect(srsBox.textContent).toContain('2');
    expect(srsBox.textContent).toContain('Cần ôn');
    expect(srsBox.textContent).toContain('1');
  });
});
