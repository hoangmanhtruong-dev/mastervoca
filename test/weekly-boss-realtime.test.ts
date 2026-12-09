// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import {
  DEFAULT_FALLBACK_POLL_MS,
  DEFAULT_UPGRADE_RETRY_MS,
  WeeklyBossRealtimeController,
  type EnergyPulsePayload,
  type EnergyUpdateEvent,
  type RealtimeChannelLike,
  type RealtimeClientLike,
} from '@/services/weeklyBossRealtime';
import {
  BossLeaderboardPanel,
  LEADERBOARD_POLL_MS,
} from '@/components/games/weeklyboss/BossLeaderboardPanel';
import type {
  BossServiceResult,
  WeeklyBossLeaderboardResponse,
  WeeklyBossStateResponse,
} from '@/services/weeklyBossService';
import { makeWord } from './helpers';

vi.mock('@/services/soundService', () => ({
  soundService: {
    playHitSound: vi.fn(),
    playErrorSound: vi.fn(),
    playVictorySound: vi.fn(),
  },
}));

interface MockChannelHarness {
  channel: RealtimeChannelLike;
  emitStatus: (status: string) => void;
  emitBroadcast: (payload: EnergyPulsePayload) => void;
  sent: EnergyPulsePayload[];
}

function createMockRealtimeClient() {
  const channels: MockChannelHarness[] = [];
  const removeChannel = vi.fn();

  const client: RealtimeClientLike = {
    channel: vi.fn(() => {
      let broadcastCb: ((msg: { payload?: unknown }) => void) | null = null;
      let statusCb: ((status: string) => void) | undefined;
      const sent: EnergyPulsePayload[] = [];

      const ch: RealtimeChannelLike = {
        on(_type, _filter, cb) {
          broadcastCb = cb;
          return ch;
        },
        subscribe(cb) {
          statusCb = cb;
          return ch;
        },
        send(msg) {
          sent.push(msg.payload);
          return Promise.resolve('ok');
        },
        unsubscribe: vi.fn(),
      };

      channels.push({
        channel: ch,
        emitStatus: (s) => statusCb?.(s),
        emitBroadcast: (p) => broadcastCb?.({ payload: p }),
        sent,
      });
      return ch;
    }),
    removeChannel,
  };

  return { client, channels, removeChannel };
}

function makeServerState(totalEnergy: number, weekKey = '2026-W50'): BossServiceResult<WeeklyBossStateResponse> {
  return {
    ok: true,
    data: {
      server_now: '2026-12-10T10:00:00Z',
      timezone: 'Asia/Ho_Chi_Minh',
      event: {
        week_key: weekKey,
        boss_code: 'ash-dragon',
        boss_name: 'Rồng Tro Tàn',
        starts_at: '2026-12-07T00:00:00+07:00',
        ends_at: '2026-12-14T00:00:00+07:00',
        community_target: 1000,
        daily_energy_cap: 5,
        question_count: 8,
        status: 'active',
      },
      community: {
        total_energy: totalEnergy,
        target: 1000,
      },
      me: null,
    },
  };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe('Đợt 4 — Vòng đời Realtime Broadcast & Fallback Polling', () => {
  it('chỉ subscribe ở home/community và đóng kênh ngay khi sang fight/review/rank', () => {
    const { client, channels, removeChannel } = createMockRealtimeClient();
    const ctrl = new WeeklyBossRealtimeController({
      client,
      fetchState: vi.fn().mockResolvedValue(makeServerState(100)),
      isHiddenFn: () => false,
      isOnlineFn: () => true,
    });

    ctrl.setContext('fight', '2026-W50');
    expect(ctrl.getState()).toBe('IDLE');
    expect(channels).toHaveLength(0);

    ctrl.setContext('home', '2026-W50');
    expect(ctrl.getState()).toBe('SUBSCRIBING');
    expect(client.channel).toHaveBeenCalledWith('boss:community:2026-W50', {
      config: { broadcast: { self: false, ack: false } },
    });
    channels[0].emitStatus('SUBSCRIBED');
    expect(ctrl.getState()).toBe('CONNECTED');

    // Đóng ngay khi vào trận đấu
    ctrl.setContext('fight', '2026-W50');
    expect(ctrl.getState()).toBe('IDLE');
    expect(removeChannel).toHaveBeenCalledTimes(1);

    // Mở lại khi vào màn community
    ctrl.setContext('community', '2026-W50');
    expect(ctrl.getState()).toBe('SUBSCRIBING');
    channels[1].emitStatus('SUBSCRIBED');
    expect(ctrl.getState()).toBe('CONNECTED');

    ctrl.destroy();
    expect(ctrl.getState()).toBe('IDLE');
  });

  it('visibilitychange: ẩn 15s giữ nguyên kết nối, ẩn 35s (>30s) đóng kênh & resync khi quay lại', async () => {
    const { client, channels, removeChannel } = createMockRealtimeClient();
    const fetchState = vi.fn().mockResolvedValue(makeServerState(260));
    let hidden = false;

    const ctrl = new WeeklyBossRealtimeController({
      client,
      fetchState,
      isHiddenFn: () => hidden,
      isOnlineFn: () => true,
    });

    ctrl.seedFromServer('2026-W50', 250, 1000);
    ctrl.setContext('home', '2026-W50');
    channels[0].emitStatus('SUBSCRIBED');
    expect(ctrl.getState()).toBe('CONNECTED');

    // Ẩn 15s rồi quay lại -> giữ nguyên CONNECTED, không đóng kênh
    hidden = true;
    ctrl.handleVisibilityChange(true);
    vi.advanceTimersByTime(15_000);
    expect(ctrl.getState()).toBe('CONNECTED');
    hidden = false;
    ctrl.handleVisibilityChange(false);
    vi.advanceTimersByTime(20_000);
    expect(ctrl.getState()).toBe('CONNECTED');
    expect(removeChannel).toHaveBeenCalledTimes(0);

    // Ẩn 35s (>30s) -> đóng kênh sang PAUSED_HIDDEN
    hidden = true;
    ctrl.handleVisibilityChange(true);
    vi.advanceTimersByTime(35_000);
    expect(ctrl.getState()).toBe('PAUSED_HIDDEN');
    expect(removeChannel).toHaveBeenCalledTimes(1);

    // Quay lại visible -> resync 1 lần & re-subscribe
    hidden = false;
    ctrl.handleVisibilityChange(false);
    expect(fetchState).toHaveBeenCalledTimes(1);
    expect(ctrl.getState()).toBe('SUBSCRIBING');
    await Promise.resolve();
    expect(ctrl.getLocalEnergy()).toBe(260);

    ctrl.destroy();
  });

  it('coalesce 10s, optimistic +1, monotonic merge và chặn gói Broadcast nhảy vọt > 50', async () => {
    const { client, channels } = createMockRealtimeClient();
    const fetchState = vi.fn().mockResolvedValue(makeServerState(312));
    const updates: EnergyUpdateEvent[] = [];

    const ctrl = new WeeklyBossRealtimeController({
      client,
      fetchState,
      onEnergyUpdate: (u) => updates.push(u),
      jitterFn: () => 0,
      isHiddenFn: () => false,
      isOnlineFn: () => true,
    });

    ctrl.seedFromServer('2026-W50', 300, 1000);
    ctrl.setContext('home', '2026-W50');
    channels[0].emitStatus('SUBSCRIBED');

    // Gửi lần 1 -> optimistic +1 (301) và phát Broadcast vì chưa có pulse trước đó
    const sent1 = ctrl.publishContribution(301, 1000, '2026-12-10T10:00:00Z');
    expect(sent1).toBe(true);
    expect(channels[0].sent).toHaveLength(1);
    expect(ctrl.getLocalEnergy()).toBe(301);

    // Gửi lần 2 sau 4s (< 10s) -> vẫn optimistic +1 (302) nhưng KHÔNG phát Broadcast (coalesced)
    vi.advanceTimersByTime(4_000);
    const sent2 = ctrl.publishContribution(302, 1000, '2026-12-10T10:00:04Z');
    expect(sent2).toBe(false);
    expect(channels[0].sent).toHaveLength(1);
    expect(ctrl.getLocalEnergy()).toBe(302);

    // Nhận Broadcast số cũ (290 < 302) -> monotonic merge bỏ qua
    channels[0].emitBroadcast({
      weekKey: '2026-W50',
      totalEnergy: 290,
      target: 1000,
      serverTs: '2026-12-10T10:00:05Z',
    });
    expect(ctrl.getLocalEnergy()).toBe(302);

    // Nhận Broadcast hợp lệ tăng +8 (310) sau 2.5s
    vi.advanceTimersByTime(2_500);
    channels[0].emitBroadcast({
      weekKey: '2026-W50',
      totalEnergy: 310,
      target: 1000,
      serverTs: '2026-12-10T10:00:07Z',
    });
    expect(ctrl.getLocalEnergy()).toBe(310);

    // Nhận Broadcast giả mạo nhảy vọt +500 (810 - 310 = 500 > 50) -> chặn và gọi resync DB!
    channels[0].emitBroadcast({
      weekKey: '2026-W50',
      totalEnergy: 810,
      target: 1000,
      serverTs: '2026-12-10T10:00:08Z',
    });
    expect(ctrl.getLocalEnergy()).toBe(310);
    expect(fetchState).toHaveBeenCalledTimes(1);
    await Promise.resolve();
    expect(ctrl.getLocalEnergy()).toBe(312);

    ctrl.destroy();
  });

  it('hạ cấp FALLBACK_POLLING 20s sau 3 lỗi backoff (2s -> 5s) và thử nâng cấp lại sau 5 phút', () => {
    const { client, channels } = createMockRealtimeClient();
    const fetchState = vi.fn().mockResolvedValue(makeServerState(500));

    const ctrl = new WeeklyBossRealtimeController({
      client,
      fetchState,
      isHiddenFn: () => false,
      isOnlineFn: () => true,
    });

    ctrl.setContext('home', '2026-W50');
    expect(ctrl.getState()).toBe('SUBSCRIBING');

    // Lỗi 1 -> RECONNECTING, backoff 2s
    channels[0].emitStatus('CHANNEL_ERROR');
    expect(ctrl.getState()).toBe('RECONNECTING');
    vi.advanceTimersByTime(1_999);
    expect(channels).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(channels).toHaveLength(2);
    expect(ctrl.getState()).toBe('SUBSCRIBING');

    // Lỗi 2 -> RECONNECTING, backoff 5s
    channels[1].emitStatus('TIMED_OUT');
    expect(ctrl.getState()).toBe('RECONNECTING');
    vi.advanceTimersByTime(4_999);
    expect(channels).toHaveLength(2);
    vi.advanceTimersByTime(1);
    expect(channels).toHaveLength(3);

    // Lỗi 3 -> hạ cấp ngay sang FALLBACK_POLLING (20s)
    channels[2].emitStatus('CHANNEL_ERROR');
    expect(ctrl.getState()).toBe('FALLBACK_POLLING');

    // Polling mỗi 20s
    vi.advanceTimersByTime(DEFAULT_FALLBACK_POLL_MS);
    expect(fetchState).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(DEFAULT_FALLBACK_POLL_MS);
    expect(fetchState).toHaveBeenCalledTimes(2);

    // Sau đủ 5 phút -> thử nâng cấp lại lên SUBSCRIBING
    vi.advanceTimersByTime(DEFAULT_UPGRADE_RETRY_MS - 2 * DEFAULT_FALLBACK_POLL_MS);
    expect(ctrl.getState()).toBe('SUBSCRIBING');
    expect(channels).toHaveLength(4);
    channels[3].emitStatus('SUBSCRIBED');
    expect(ctrl.getState()).toBe('CONNECTED');

    ctrl.destroy();
  });

  it('BossLeaderboardPanel online: đồng hạng, ghim hạng cá nhân ngoài Top 50, ẩn Đặt lại điểm, polling 45s có điều kiện', async () => {
    vi.useRealTimers();
    const fetchLeaderboard = vi.fn().mockResolvedValue({
      ok: true,
      data: {
        week_key: '2026-W50',
        is_current_week: true,
        server_now: '2026-12-10T10:00:00Z',
        total_players: 88,
        entries: [
          { rank: 1, user_id: 'u1', display_name: 'Cáo Nhanh 1001', best_score: 800, is_me: false },
          { rank: 2, user_id: 'u2', display_name: 'Mèo Thông Thái 2002', best_score: 750, is_me: false },
          { rank: 2, user_id: 'u3', display_name: 'Gấu Dũng Cảm 3003', best_score: 750, is_me: false },
          { rank: 4, user_id: 'u4', display_name: 'Sóc Siêng Năng 4004', best_score: 700, is_me: false },
        ],
        me: {
          rank: 63,
          user_id: 'u-me',
          display_name: 'Rồng Học Chăm 9999',
          best_score: 450,
          is_me: true,
        },
      } satisfies WeeklyBossLeaderboardResponse,
    });

    const words = [makeWord('w1', 'shelter', { vietnamese: 'nơi trú ẩn' })];
    const baseProps = {
      weekKey: '2026-W50',
      weekNum: 50,
      words,
      userBestRanked: 450,
      onRecordRankedScore: vi.fn(),
      onResetRankedScore: vi.fn(),
      onStatsUpdate: vi.fn(),
      isOnlineMode: true,
      isVisibleTab: true,
      fetchLeaderboard,
    };
    render(React.createElement(BossLeaderboardPanel, baseProps));

    await waitFor(() => {
      expect(screen.getByTestId('bxh-pinned-me')).toBeTruthy();
    });

    // Ẩn nút "Đặt lại điểm" khi đang ở chế độ online
    expect(screen.queryByTestId('bxh-reset-score')).toBeNull();
    // Hiển thị ghim hạng #63 ngoài Top 50
    expect(screen.getByTestId('bxh-pinned-me').textContent).toContain('#63');
    expect(screen.getByTestId('bxh-pinned-me').textContent).toContain('Rồng Học Chăm 9999');
    // Đồng hạng #2 xuất hiện cho cả 2 người chơi 750đ
    expect(screen.getByTestId('bxh-list').textContent).toContain('#2');
    expect(screen.getByTestId('bxh-list').textContent).toContain('#4');

    // Kiểm tra polling 45s với fake timers
    cleanup();
    vi.useFakeTimers();
    fetchLeaderboard.mockClear();

    const { rerender } = render(React.createElement(BossLeaderboardPanel, baseProps));

    expect(fetchLeaderboard).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(LEADERBOARD_POLL_MS);
    expect(fetchLeaderboard).toHaveBeenCalledTimes(2);

    // Chuyển khỏi tab BXH (isVisibleTab = false) -> không poll nữa
    rerender(React.createElement(BossLeaderboardPanel, { ...baseProps, isVisibleTab: false }));
    vi.advanceTimersByTime(LEADERBOARD_POLL_MS * 2);
    expect(fetchLeaderboard).toHaveBeenCalledTimes(2);
  });
});
