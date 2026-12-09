// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import { KIDS_TOPICS } from '@/data/kidsData';
import { buildListenRounds, kidsLimitReached, kidsPracticeIds, kidsReport } from '@/lib/learning/kids';
import { mulberry32 } from '@/lib/core/rng';
import { StorageService } from '@/services/storageService';
import { KidsBalloons } from '@/components/kids/KidsBalloons';
import { KidsMode } from '@/components/kids/KidsMode';
import type { UserStats } from '@/types/vocab';
import { emptyStats } from './helpers';

vi.mock('@/services/soundService', () => ({ soundService: { speakWord: vi.fn(), playHitSound: vi.fn(), playErrorSound: vi.fn(), setSoundEnabled: vi.fn() } }));

const topic = KIDS_TOPICS[0];
const wrap = (ui: React.ReactElement) => render(<LocaleProvider>{ui}</LocaleProvider>);

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('Bé học: ôn từ hay sai, giới hạn thời gian, báo cáo', () => {
  it('từ sai nhiều hơn đúng được ưu tiên hỏi trước (tối đa nửa số vòng)', () => {
    const [a, b] = topic.words;
    const stats = emptyStats({ kidsLearn: { words: { [a.id]: { r: 0, w: 3 }, [b.id]: { r: 1, w: 2 } } } });
    expect(kidsPracticeIds(stats, topic)).toEqual([a.id, b.id]);
    const rounds = buildListenRounds(topic, mulberry32(1), 6, [a.id, b.id]);
    expect(rounds.slice(0, 2).map((r) => r.target.id).sort()).toEqual([a.id, b.id].sort());
  });

  it('giới hạn phút: chưa đặt thì không hết giờ; đủ phút thì hết; phút cho thêm kéo dài', () => {
    const day = '2026-11-16';
    expect(kidsLimitReached(emptyStats({ kidsLearn: { minutes: { [day]: 500 } } }), day)).toBe(false);
    expect(kidsLimitReached(emptyStats({ kidsLearn: { dailyLimit: 15, minutes: { [day]: 15 } } }), day)).toBe(true);
    expect(kidsLimitReached(emptyStats({ kidsLearn: { dailyLimit: 15, minutes: { [day]: 15 }, bonus: { [day]: 15 } } }), day)).toBe(false);
  });

  it('báo cáo: từ đã biết, từ cần ôn, phút 7 ngày', () => {
    const [a, b] = topic.words;
    const day = '2026-11-16';
    const r = kidsReport(emptyStats({ kidsLearn: { words: { [a.id]: { r: 2, w: 0 }, [b.id]: { r: 0, w: 1 } }, minutes: { [day]: 12, '2026-11-14': 5 } } }), day);
    expect(r.known.map((w) => w.slug)).toEqual([a.slug]);
    expect(r.practice.map((w) => w.slug)).toEqual([b.slug]);
    expect(r.minutesToday).toBe(12);
    expect(r.week).toHaveLength(7);
    expect(r.week[6]).toEqual({ day, minutes: 12 });
    expect(r.week[4].minutes).toBe(5);
  });

  it('lưu trả lời và phút chơi vào tiến trình', () => {
    StorageService.recordKidsAnswer('pets:dog', true);
    StorageService.recordKidsAnswer('pets:dog', false);
    StorageService.addKidsMinutes(2);
    const s = StorageService.getStats();
    expect(s.kidsLearn?.words?.['pets:dog']).toEqual({ r: 1, w: 1 });
    expect(s.kidsLearn?.minutes?.[StorageService.getToday()]).toBe(2);
  });
});

describe('Bé học: trò Bóng bay', () => {
  it('chạm đúng bóng: ghi đúng ngay; chạm nhầm: ghi sai một lần rồi vẫn chơi tiếp; xong 6 vòng thì có sao', () => {
    const onAnswer = vi.fn();
    const onDone = vi.fn();
    wrap(<KidsBalloons topic={topic} onAnswer={onAnswer} onDone={onDone} />);
    for (let i = 0; i < 6; i++) {
      // Chạm lần lượt mọi bóng: các bóng nhầm chỉ lắc, bóng đúng nổ (thứ tự ngẫu nhiên nên có thể chạm nhầm trước)
      act(() => {
        for (const b of screen.getAllByTestId('kids-balloon')) fireEvent.click(b);
      });
      act(() => {
        vi.advanceTimersByTime(1200);
      });
    }
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone.mock.calls[0][0]).toBeGreaterThanOrEqual(1);
    expect(onAnswer.mock.calls.length).toBeGreaterThanOrEqual(6);
  });
});

describe('Bé học: Góc phụ huynh và hết giờ', () => {
  const Harness: React.FC<{ init: UserStats; onExit: () => void }> = ({ init, onExit }) => {
    const [stats, setStats] = React.useState(init);
    return <KidsMode stats={stats} onStatsUpdate={setStats} onExit={onExit} />;
  };
  const passGate = () => {
    const gate = screen.getByRole('dialog', { name: 'Dành cho phụ huynh' });
    const q = within(gate).getByTestId('parent-question').textContent!.replace('= ?', '').split('+').map((n) => Number(n.trim()));
    const right = within(gate).getAllByRole('button').find((b) => Number(b.textContent) === q[0] + q[1])!;
    fireEvent.click(right);
  };

  it('hết giờ thì hiện màn nghỉ; phụ huynh cho chơi thêm 15 phút thì bé chơi tiếp', () => {
    const today = StorageService.getToday();
    const init = emptyStats({ kidsLearn: { dailyLimit: 15, minutes: { [today]: 20 } } });
    StorageService.saveStats(init);
    wrap(<Harness init={init} onExit={() => {}} />);
    expect(screen.getByTestId('kids-time-up')).toBeTruthy();
    fireEvent.click(within(screen.getByTestId('kids-time-up')).getByRole('button', { name: /Dành cho phụ huynh/ }));
    passGate();
    const panel = screen.getByRole('dialog', { name: 'Góc phụ huynh' });
    fireEvent.click(within(panel).getByRole('button', { name: /Cho bé chơi thêm 15 phút/ }));
    expect(screen.queryByTestId('kids-time-up')).toBeNull();
  });

  it('phụ huynh đặt giới hạn 30 phút được lưu lại', () => {
    const init = emptyStats();
    StorageService.saveStats(init);
    wrap(<Harness init={init} onExit={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Dành cho phụ huynh' }));
    passGate();
    const panel = screen.getByRole('dialog', { name: 'Góc phụ huynh' });
    fireEvent.click(within(panel).getByRole('button', { name: '30 phút' }));
    expect(StorageService.getStats().kidsLearn?.dailyLimit).toBe(30);
    expect(within(panel).getByRole('button', { name: '30 phút' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('chơi mỗi phút được cộng vào thời gian hôm nay', () => {
    const init = emptyStats();
    StorageService.saveStats(init);
    wrap(<Harness init={init} onExit={() => {}} />);
    act(() => {
      vi.advanceTimersByTime(60_000 * 3);
    });
    expect(StorageService.getStats().kidsLearn?.minutes?.[StorageService.getToday()]).toBe(3);
  });
});
