// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import { LeagueModal } from '@/components/modals/LeagueModal';
import { Dashboard } from '@/components/dashboard/Dashboard';
import { StorageService } from '@/services/storageService';
import { addLeagueXp, parseLeague, splitXp, timeLeft, zoneOf, type LeagueData } from '@/services/leagueService';
import { SHIELD_COST_XP } from '@/config/pricing';
import { emptyStats, makeTopic, makeWord } from './helpers';
import type { SupabaseClient } from '@supabase/supabase-js';

vi.mock('@/services/soundService', () => ({ soundService: { setSoundEnabled: vi.fn(), speakWord: vi.fn() } }));

const raw = (over: Record<string, unknown> = {}) => ({
  week: '2026-03-16',
  ends_at: '2026-03-22T17:00:00Z',
  tier: 1,
  joined: true,
  size: 20,
  promote: 5,
  demote: 5,
  me: { rank: 3, display_name: 'Tôi', xp: 120, is_me: true },
  standings: Array.from({ length: 20 }, (_, i) => ({ rank: i + 1, display_name: i === 2 ? 'Tôi' : `Người ${i + 1}`, xp: 400 - i * 15, is_me: i === 2 })),
  last_result: { week: '2026-03-09', tier_before: 0, tier_after: 1, rank: 2, size: 25 },
  ...over,
});

describe('leagueService', () => {
  it('đọc phản hồi hợp lệ và làm sạch dữ liệu lạ', () => {
    const d = parseLeague(raw())!;
    expect(d).toMatchObject({ tier: 1, joined: true, size: 20, promote: 5, demote: 5 });
    expect(d.standings).toHaveLength(20);
    expect(d.me).toEqual({ rank: 3, displayName: 'Tôi', xp: 120, isMe: true });
    expect(d.lastResult).toEqual({ week: '2026-03-09', tierBefore: 0, tierAfter: 1, rank: 2, size: 25 });
    expect(parseLeague(null)).toBeNull();
    expect(parseLeague({ week: 1 })).toBeNull();
    expect(parseLeague(raw({ tier: 9 }))!.tier).toBe(3); // kẹp trong khoảng hợp lệ
    expect(parseLeague(raw({ standings: [{ rank: 'x' }, null, { rank: 1, display_name: 'A', xp: 5, is_me: false }] }))!.standings).toHaveLength(1);
    expect(parseLeague(raw({ last_result: { week: 'x', tier_before: 'a' } }))!.lastResult).toBeNull();
  });

  it('vùng lên hạng / xuống hạng; hạng cao nhất không lên, hạng thấp nhất không xuống', () => {
    const d = { size: 20, promote: 5, demote: 5, tier: 1 };
    expect([1, 5, 6, 15, 16, 20].map((r) => zoneOf(r, d))).toEqual(['promote', 'promote', 'safe', 'safe', 'demote', 'demote']);
    expect(zoneOf(1, { ...d, tier: 3 })).toBe('safe');
    expect(zoneOf(20, { ...d, tier: 0 })).toBe('safe');
    expect(zoneOf(20, { size: 10, promote: 3, demote: 0, tier: 1 })).toBe('safe'); // nhóm nhỏ không ai xuống
  });

  it('đếm ngược tới hết tuần; chia lô XP tối đa 500', () => {
    expect(timeLeft('2026-03-22T17:00:00Z', Date.parse('2026-03-20T14:30:00Z'))).toEqual({ days: 2, hours: 2, minutes: 30 });
    expect(timeLeft('2026-03-22T17:00:00Z', Date.parse('2026-03-30T00:00:00Z'))).toEqual({ days: 0, hours: 0, minutes: 0 });
    expect(splitXp(1250)).toEqual([500, 500, 250]);
    expect(splitXp(0)).toEqual([]);
  });

  it('addLeagueXp gọi RPC với số XP đã kẹp ≤ 500 và trả số máy chủ cộng', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: { added: 120 }, error: null });
    expect(await addLeagueXp({ rpc } as unknown as SupabaseClient, 9999)).toBe(120);
    expect(rpc).toHaveBeenCalledWith('add_league_xp', { p_xp: 500 });
    const bad = vi.fn().mockResolvedValue({ data: null, error: { message: 'rate_limited' } });
    await expect(addLeagueXp({ rpc: bad } as unknown as SupabaseClient, 10)).rejects.toThrow('rate_limited');
  });
});

describe('LeagueModal', () => {
  afterEach(cleanup);
  const wrap = (league: LeagueData | null, status: 'idle' | 'loading' | 'ok' | 'error' = 'ok', over = {}) => {
    const props = { league, status, onRefresh: vi.fn(), onClose: vi.fn(), ...over };
    render(
      <LocaleProvider>
        <LeagueModal {...props} />
      </LocaleProvider>
    );
    return props;
  };

  it('bảng xếp hạng: đánh dấu bạn, vùng lên hạng (5 đầu) và xuống hạng (5 cuối), chú thích vùng', () => {
    wrap(parseLeague(raw()));
    expect(screen.getByTestId('tier-badge').getAttribute('data-tier')).toBe('1');
    const rows = screen.getAllByTestId('standing');
    expect(rows).toHaveLength(20);
    expect(rows.filter((r) => r.getAttribute('data-zone') === 'promote')).toHaveLength(5);
    expect(rows.filter((r) => r.getAttribute('data-zone') === 'demote')).toHaveLength(5);
    expect(rows.find((r) => r.getAttribute('data-me') === 'true')!.textContent).toContain('Tôi');
    expect(screen.getByTestId('league-legend').textContent).toContain('Top 5 lên hạng');
    expect(screen.getByTestId('league-legend').textContent).toContain('5 người cuối xuống hạng');
  });

  it('kết quả tuần trước: lên hạng / giữ / xuống hạng', () => {
    const { unmount } = render(
      <LocaleProvider>
        <LeagueModal league={parseLeague(raw())} status="ok" onRefresh={vi.fn()} onClose={vi.fn()} />
      </LocaleProvider>
    );
    expect(screen.getByTestId('last-result').getAttribute('data-outcome')).toBe('up');
    expect(screen.getByTestId('last-result').textContent).toContain('lên hạng Bạc');
    unmount();
    wrap(parseLeague(raw({ last_result: { week: 'w', tier_before: 2, tier_after: 1, rank: 28, size: 30 } })));
    expect(screen.getByTestId('last-result').getAttribute('data-outcome')).toBe('down');
  });

  it('chưa vào nhóm tuần này thì mời kiếm XP; đang tải / lỗi hiện thông báo; làm mới và đóng', () => {
    const p = wrap(parseLeague(raw({ joined: false, me: null, standings: [], size: 0 })));
    expect(screen.getByTestId('not-joined')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Làm mới' }));
    expect(p.onRefresh).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Đóng' }));
    expect(p.onClose).toHaveBeenCalledTimes(1);
    cleanup();
    wrap(null, 'error');
    expect(screen.getByRole('status').textContent).toContain('Không tải được giải đấu');
  });
});

describe('khiên giữ chuỗi', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-03-10T10:00:00'));
  });
  afterEach(() => vi.useRealTimers());
  const seed = (patch: Record<string, unknown>) => localStorage.setItem('study_voca_stats_v1', JSON.stringify({ ...emptyStats(), lastActiveDate: '2026-03-10', streak: 5, xp: 1000, ...patch }));

  it('lỡ đúng một ngày và có khiên: chuỗi được giữ, trừ một khiên, ghi nhận đã dùng', () => {
    seed({ lastActiveDate: '2026-03-08', shields: 1 });
    const s = StorageService.getStats();
    expect(s).toMatchObject({ streak: 6, shields: 0, shieldUsed: { date: '2026-03-10', n: 1 } });
  });

  it('không có khiên hoặc lỡ nhiều ngày hơn số khiên: chuỗi về 1 như cũ', () => {
    seed({ lastActiveDate: '2026-03-08', shields: 0 });
    expect(StorageService.getStats().streak).toBe(1);
    localStorage.clear();
    seed({ lastActiveDate: '2026-03-06', shields: 1 }); // lỡ 3 ngày, 1 khiên
    const s = StorageService.getStats();
    expect(s.streak).toBe(1);
    expect(s.shields).toBe(1); // không tiêu khiên vô ích
  });

  it('hôm qua có học thì không dùng khiên', () => {
    seed({ lastActiveDate: '2026-03-09', shields: 2 });
    expect(StorageService.getStats()).toMatchObject({ streak: 6, shields: 2 });
  });

  it('mua khiên bằng XP: trừ XP, Free tối đa 1, Pro tối đa 3, không đủ XP thì không mua', () => {
    seed({ xp: 1000 });
    // Tiêu XP khả dụng nhưng tổng XP (cấp độ) giữ nguyên
    expect(StorageService.buyShield(false)).toMatchObject({ shields: 1, xp: 1000, spent: SHIELD_COST_XP });
    expect(StorageService.buyShield(false)).toBeNull(); // Free đã đủ 1
    expect(StorageService.buyShield(true)?.shields).toBe(2);
    expect(StorageService.buyShield(true)?.shields).toBe(3);
    expect(StorageService.buyShield(true)).toBeNull(); // đã đủ 3
    localStorage.clear();
    seed({ xp: SHIELD_COST_XP - 1 });
    expect(StorageService.buyShield(true)).toBeNull();
  });

  it('Pro: mỗi tháng tặng 2 khiên một lần; Free không được tặng', () => {
    seed({});
    expect(StorageService.grantMonthlyShields(false).shields ?? 0).toBe(0);
    expect(StorageService.grantMonthlyShields(true).shields).toBe(2);
    expect(StorageService.grantMonthlyShields(true).shields).toBe(2); // cùng tháng: không tặng lại
    vi.setSystemTime(new Date('2026-04-02T10:00:00'));
    expect(StorageService.grantMonthlyShields(true).shields).toBe(3); // kẹp ở tối đa 3
  });
});

describe('Dashboard: giải đấu và khiên', () => {
  afterEach(cleanup);
  const base = () => {
    const topic = makeTopic('t', '0-3.0', [makeWord('t-0', 'alpha', { topicId: 't' })]);
    return { stats: emptyStats({ xp: 1000 }), topics: [topic], isPro: false, remaining: 50, dueCount: 0, suggestion: null, onStatsUpdate: vi.fn(), onStudySuggestion: vi.fn(), onReview: vi.fn(), onPlayGameOfDay: vi.fn(), onOpenNotebook: vi.fn(), onOpenStats: vi.fn(), onOpenCustomVocab: vi.fn(), onOpenGame: vi.fn(), onOpenBand: vi.fn(), onBrowseLevels: vi.fn(), onOpenGames: vi.fn(), onUpgrade: vi.fn() };
  };
  const mount = (over = {}) => {
    render(
      <LocaleProvider>
        <Dashboard {...base()} {...over} />
      </LocaleProvider>
    );
  };

  it('tắt (hồ sơ trẻ / không có máy chủ): không có widget giải đấu', () => {
    mount({ leagueMode: 'off' });
    expect(screen.queryByTestId('w-league')).toBeNull();
  });

  it('chưa đăng nhập: mời đăng nhập; đã đăng nhập: hiện hạng, huy hiệu và mở bảng', () => {
    const onSignIn = vi.fn();
    mount({ leagueMode: 'signin', onSignIn });
    fireEvent.click(screen.getByTestId('league-signin'));
    expect(onSignIn).toHaveBeenCalledTimes(1);
    cleanup();
    const onOpenLeague = vi.fn();
    mount({ leagueMode: 'ready', league: parseLeague(raw()), onOpenLeague });
    expect(screen.getByTestId('league-rank').textContent).toBe('Hạng 3/20');
    expect(within(screen.getByTestId('w-league')).getByTestId('tier-badge').textContent).toContain('Bạc');
    fireEvent.click(screen.getByTestId('league-open'));
    expect(onOpenLeague).toHaveBeenCalledTimes(1);
  });

  it('khiên: hiện số khiên và nút mua; đủ khiên hoặc thiếu XP thì tắt nút; báo khi khiên vừa giữ chuỗi', () => {
    const onBuyShield = vi.fn();
    mount({ onBuyShield });
    expect(screen.getByTestId('shield-row').textContent).toContain('Khiên 0/1');
    fireEvent.click(screen.getByTestId('buy-shield'));
    expect(onBuyShield).toHaveBeenCalledTimes(1);
    cleanup();
    mount({ onBuyShield, stats: emptyStats({ xp: 10 }) });
    expect((screen.getByTestId('buy-shield') as HTMLButtonElement).disabled).toBe(true);
    cleanup();
    mount({ onBuyShield, stats: emptyStats({ xp: 1000, shields: 1 }) });
    expect((screen.getByTestId('buy-shield') as HTMLButtonElement).disabled).toBe(true); // Free tối đa 1
  });
});
