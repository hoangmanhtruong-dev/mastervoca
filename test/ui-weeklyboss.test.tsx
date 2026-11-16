// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import WeeklyBossGame from '@/components/WeeklyBossGame';
import { soundService } from '@/services/soundService';
import { StorageService } from '@/services/storageService';
import { isoWeekKey } from '@/lib/dates';
import { BOSS_HP, HEARTS, HEAL_ON_MISS, damageFor } from '@/lib/boss';
import { AUTO_ADVANCE_MS } from '@/lib/autoAdvance';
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
const WEEK = isoWeekKey(TODAY);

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

describe('Giao diện Trùm cuối tuần (WeeklyBossGame UI)', () => {
  const words: VocabWord[] = Array.from({ length: 12 }, (_, i) =>
    makeWord(`k${i}`, `monster${String.fromCharCode(97 + i)}`, {
      vietnamese: `nghĩa monster${String.fromCharCode(97 + i)}`,
    })
  );

  const hungryStats = (n = 6): UserStats =>
    emptyStats({
      weeklyMisses: { [WEEK]: Object.fromEntries(words.slice(0, n).map((w, i) => [w.id, n - i])) },
    });

  const Harness: React.FC<{
    words?: VocabWord[];
    initialStats?: UserStats;
    paused?: boolean;
    onFinishRound?: (result: RoundResult) => void;
    onExit?: () => void;
  }> = ({
    words: wList = words,
    initialStats = hungryStats(6),
    paused = false,
    onFinishRound = vi.fn(),
    onExit = vi.fn(),
  }) => {
    const [stats, setStats] = useState<UserStats>(() => initialStats);
    return (
      <WeeklyBossGame
        words={wList}
        stats={stats}
        paused={paused}
        onStatsUpdate={setStats}
        onFinishRound={onFinishRound}
        onExit={onExit}
      />
    );
  };

  /** Harness mô phỏng cha render liên tục và đổi định danh mọi callback */
  const FlappingHarness: React.FC<{
    words?: VocabWord[];
    initialStats?: UserStats;
    onFinishRound?: (result: RoundResult) => void;
  }> = ({ words: wList = words, initialStats = hungryStats(6), onFinishRound = vi.fn() }) => {
    const [stats, setStats] = useState<UserStats>(() => initialStats);
    return (
      <WeeklyBossGame
        words={wList}
        stats={stats}
        onStatsUpdate={(s) => setStats(s)}
        onFinishRound={(r) => onFinishRound(r)}
        onExit={vi.fn()}
      />
    );
  };

  const answerQuestion = (correct: boolean) => {
    const heading = screen.getByRole('heading', { level: 3 }).textContent!;
    const buttons = screen.getAllByRole('button').filter((b) => /^\d/.test(b.textContent ?? ''));
    const rightText = heading.startsWith('nghĩa ') ? heading.replace('nghĩa ', '') : `nghĩa ${heading}`;
    const right = buttons.find((b) => b.textContent!.replace(/^\d/, '') === rightText)!;
    const wrong = buttons.find((b) => b !== right)!;
    fireEvent.click(correct ? right : wrong);
  };

  it('đảo thu gọn hiển thị đúng: tim, chip trùm, điểm, không có button bên trong đảo', () => {
    wrap(<Harness />);
    press('Enter'); // Bắt đầu trận chiến

    const island = screen.getByTestId('wb-island');
    expect(island.getAttribute('data-state')).toBe('collapsed');
    expect(island.querySelectorAll('button')).toHaveLength(0);

    const lives = screen.getByTestId('island-lives');
    expect(lives.getAttribute('aria-label')).toBe(`${HEARTS}/${HEARTS}`);

    expect(screen.getByTestId('wb-score').textContent).toBe('0');
    expect(within(island).getByText('Trùm 100%')).toBeTruthy();
  });

  it('trả lời đúng: đảo good kèm delta, máu trùm giảm đúng damageFor, widget cập nhật', () => {
    wrap(<Harness />);
    press('Enter');

    answerQuestion(true);

    const event = screen.getByTestId('wb-island-event');
    expect(event.getAttribute('data-kind')).toBe('good');
    const delta = screen.getByTestId('wb-delta');
    expect(delta.textContent).toBe(`+${damageFor(1)}`);

    // Kiểm tra widget
    const hpStat = screen.getByTestId('wb-stat-hp');
    expect(hpStat.textContent).toContain(`${BOSS_HP - damageFor(1)}/${BOSS_HP}`);

    const dmgStat = screen.getByTestId('wb-stat-damage');
    expect(dmgStat.textContent).toContain(String(damageFor(1)));

    const streakStat = screen.getByTestId('wb-stat-streak');
    expect(streakStat.textContent).toContain('1');

    const accStat = screen.getByTestId('wb-stat-accuracy');
    expect(accStat.textContent).toContain('100%');
  });

  it('trả lời sai: đảo life, máu trùm hồi HEAL_ON_MISS, tim giảm, combo về 0', () => {
    wrap(<Harness />);
    press('Enter');

    // Đầu tiên trả lời đúng 1 câu để máu giảm
    answerQuestion(true);
    advance(1500); // đảo thu về collapsed
    press('Enter'); // sang câu 2

    const hpBeforeMiss = BOSS_HP - damageFor(1);
    answerQuestion(false);

    const event = screen.getByTestId('wb-island-event');
    expect(event.getAttribute('data-kind')).toBe('life');

    const hpStat = screen.getByTestId('wb-stat-hp');
    expect(hpStat.textContent).toContain(`${hpBeforeMiss + HEAL_ON_MISS}/${BOSS_HP}`);

    // Đảo thu về sau sự kiện kiểm tra tim còn 2
    advance(2000);
    const lives = screen.getByTestId('island-lives');
    expect(lives.getAttribute('aria-label')).toBe(`2/${HEARTS}`);
  });

  it('chuỗi combo 3: đảo streak (Đòn liên hoàn ×3)', () => {
    wrap(<Harness />);
    press('Enter');

    // Câu 1 đúng
    answerQuestion(true);
    advance(1500);
    press('Enter');

    // Câu 2 đúng
    answerQuestion(true);
    advance(1500);
    press('Enter');

    // Câu 3 đúng -> combo = 3
    answerQuestion(true);
    const event = screen.getByTestId('wb-island-event');
    expect(event.getAttribute('data-kind')).toBe('streak');
    expect(screen.getByText('Đòn liên hoàn ×3!')).toBeTruthy();

    const streakStat = screen.getByTestId('wb-stat-streak');
    expect(streakStat.className).toContain('widget--yellow');
  });

  it('máu trùm xuống dưới 25%: đảo warn (Trùm sắp gục)', () => {
    wrap(<Harness />);
    press('Enter');

    // Đánh 6 câu đúng liên tiếp:
    // dmg: 100, 120, 140, 160, 180, 180 = 880 tổng sát thương
    // Máu còn lại = 1000 - 880 = 120 (<= 250 tức 25%)
    for (let i = 0; i < 5; i++) {
      answerQuestion(true);
      advance(1500);
      press('Enter');
    }
    // Câu 6 đưa máu trùm từ 300 xuống 120 (< 250)
    answerQuestion(true);
    const event = screen.getByTestId('wb-island-event');
    expect(event.getAttribute('data-kind')).toBe('warn');
    expect(screen.getByText('Trùm sắp gục!')).toBeTruthy();
  });

  it('hạ gục trùm: đảo finish, onFinishRound gọi đúng một lần với kết quả thắng', () => {
    const onFinishRound = vi.fn();
    StorageService.saveStats(hungryStats(6));
    wrap(<Harness onFinishRound={onFinishRound} />);
    press('Enter');

    let guard = 0;
    while (!screen.queryByText('Hạ gục trùm!') && guard++ < 30) {
      answerQuestion(true);
      if (screen.queryByText('Hạ gục trùm!')) break;
      advance(1500);
      press('Enter');
    }

    // Khi trả lời đúng hạ gục trùm: không render nút Kết thúc trận đấu, tự chuyển sau timer
    expect(screen.queryByText(/Kết thúc trận đấu/)).toBeNull();
    const event = screen.getByTestId('wb-island-event');
    expect(event.getAttribute('data-kind')).toBe('finish');
    expect(screen.getByText('Hạ gục trùm!')).toBeTruthy();

    // Tự động kết thúc trận sau nhịp auto-advance
    advance(AUTO_ADVANCE_MS + 50);
    expect(onFinishRound).toHaveBeenCalledTimes(1);
    const r = onFinishRound.mock.calls[0][0];
    expect(r).toMatchObject({
      rankedGame: 'weekly-boss',
      bossDefeated: true,
      gameOver: false,
    });
    expect(r.score).toBeGreaterThan(BOSS_HP);

    // Bấm Enter thêm: không gọi lần hai
    press('Enter');
    expect(onFinishRound).toHaveBeenCalledTimes(1);
  });

  it('hết tim: đảo bad và thua cuộc', () => {
    const onFinishRound = vi.fn();
    wrap(<Harness onFinishRound={onFinishRound} />);
    press('Enter');

    for (let i = 0; i < HEARTS; i++) {
      answerQuestion(false);
      if (i < HEARTS - 1) {
        advance(2000);
        press('Enter');
      }
    }

    expect(screen.getByText(/Kết thúc trận đấu/)).toBeTruthy();
    const event = screen.getByTestId('wb-island-event');
    expect(event.getAttribute('data-kind')).toBe('bad');
    expect(screen.getByText('Trùm đã thắng... lần này')).toBeTruthy();

    press('Enter');
    expect(onFinishRound).toHaveBeenCalledTimes(1);
    const r = onFinishRound.mock.calls[0][0];
    expect(r).toMatchObject({
      gameOver: true,
      bossDefeated: false,
      rankedGame: 'weekly-boss',
    });
  });

  it('tiện ích phát âm: nút tròn và phím L gọi soundService.speakWord', () => {
    wrap(<Harness />);
    press('Enter');

    const listenBtn = screen.getByTestId('wb-btn-listen');
    fireEvent.click(listenBtn);
    expect(soundService.speakWord).toHaveBeenCalledTimes(1);

    press('l');
    expect(soundService.speakWord).toHaveBeenCalledTimes(2);

    press('L');
    expect(soundService.speakWord).toHaveBeenCalledTimes(3);
  });

  it('FlappingHarness: callback đổi định danh mỗi render không làm trận bị reset giữa chừng', () => {
    const onFinishRound = vi.fn();
    wrap(<FlappingHarness onFinishRound={onFinishRound} />);
    press('Enter');

    // Trả lời đúng câu 1
    answerQuestion(true);
    advance(1500);
    press('Enter');

    // Ở câu 2, máu trùm phải là 900 (không bị reset về 1000)
    const hpStat = screen.getByTestId('wb-stat-hp');
    expect(hpStat.textContent).toContain('900/1000');

    // Tiếp tục trả lời đúng câu 2
    answerQuestion(true);
    expect(screen.getByTestId('wb-stat-damage').textContent).toContain(
      String(damageFor(1) + damageFor(2))
    );
  });

  it('tự chuyển câu khi đúng; giữ nút khi sai', () => {
    wrap(<Harness />);
    press('Enter');

    // Trả lời sai: có nút Câu tiếp, không tự chuyển sau timeout
    answerQuestion(false);
    expect(screen.getByRole('button', { name: /Câu tiếp/ })).toBeTruthy();
    advance(AUTO_ADVANCE_MS + 200);
    expect(screen.getByRole('button', { name: /Câu tiếp/ })).toBeTruthy();

    // Bấm Enter để sang câu tiếp
    press('Enter');
    expect(screen.queryByRole('button', { name: /Câu tiếp/ })).toBeNull();

    // Trả lời đúng: không có nút Câu tiếp, tự chuyển sang câu tiếp sau AUTO_ADVANCE_MS
    answerQuestion(true);
    expect(screen.queryByRole('button', { name: /Câu tiếp/ })).toBeNull();
    advance(AUTO_ADVANCE_MS + 50);
    // Đã sang câu kế: máu trùm giảm
    expect(screen.getByTestId('wb-stat-hp').textContent).toContain('900/1000');
  });
});
