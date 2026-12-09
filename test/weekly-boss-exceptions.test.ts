// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  WeeklyBossService,
  getClockOffsetMs,
  getRemainingEventMs,
  getVietnamIsoWeekKey,
  getVietnamPrevIsoWeekKey,
  isClockSkewed,
  normalizeBossRpcError,
  resetClockOffsetMs,
  resolveBossExecutionMode,
  setWeeklyBossClientForTest,
  type BossRpcClientLike,
} from '@/services/weeklyBossService';
import {
  enqueueOutboxItem,
  loadOutbox,
  reconcileRankedRun,
  type BossReconcileTransport,
} from '@/services/weeklyBossOutbox';

beforeEach(() => {
  localStorage.clear();
  resetClockOffsetMs();
});

afterEach(() => {
  setWeeklyBossClientForTest(null);
  resetClockOffsetMs();
  vi.clearAllMocks();
});

describe('Đợt 4 — Ma trận Ngoại lệ: Biên tuần ISO VN, Lệch đồng hồ & JWT Refresh', () => {
  it('resolveBossExecutionMode phân loại chính xác 5 lý do local_only và ranked_remote', () => {
    expect(
      resolveBossExecutionMode({
        runType: 'solo',
        ageGroup: 2,
        authStatus: 'signedIn',
        isOnline: true,
        backendConfigured: true,
      })
    ).toEqual({ mode: 'local_only', reason: 'solo_or_sample' });

    expect(
      resolveBossExecutionMode({
        runType: 'rank',
        ageGroup: 2,
        authStatus: 'signedIn',
        isOnline: true,
        backendConfigured: false,
      })
    ).toEqual({ mode: 'local_only', reason: 'backend_unconfigured' });

    expect(
      resolveBossExecutionMode({
        runType: 'rank',
        ageGroup: 1,
        authStatus: 'signedIn',
        isOnline: true,
        backendConfigured: true,
      })
    ).toEqual({ mode: 'local_only', reason: 'child_profile' });

    expect(
      resolveBossExecutionMode({
        runType: 'rank',
        ageGroup: 2,
        authStatus: 'guest',
        isOnline: true,
        backendConfigured: true,
      })
    ).toEqual({ mode: 'local_only', reason: 'guest' });

    expect(
      resolveBossExecutionMode({
        runType: 'rank',
        ageGroup: 2,
        authStatus: 'signedIn',
        isOnline: false,
        backendConfigured: true,
      })
    ).toEqual({ mode: 'local_only', reason: 'offline' });

    expect(
      resolveBossExecutionMode({
        runType: 'rank',
        ageGroup: 2,
        authStatus: 'signedIn',
        isOnline: true,
        backendConfigured: true,
      })
    ).toEqual({ mode: 'ranked_remote' });
  });

  it('biên tuần ISO Asia/Ho_Chi_Minh: 2026-12-13T16:59:55Z (CN 23:59:55) -> 17:00:05Z (T2 00:00:05) & event_expired', async () => {
    const beforeBoundary = Date.parse('2026-12-13T16:59:55Z'); // 23:59:55 Chủ nhật UTC+7
    const afterBoundary = Date.parse('2026-12-13T17:00:05Z'); // 00:00:05 Thứ 2 UTC+7

    expect(getVietnamIsoWeekKey(beforeBoundary)).toBe('2026-W50');
    expect(getVietnamIsoWeekKey(afterBoundary)).toBe('2026-W51');
    expect(getVietnamPrevIsoWeekKey(afterBoundary)).toBe('2026-W50');

    // Khi qua biên tuần giữa trận, submit_boss_answer trả JSONB status = 'event_expired' (HTTP 200)
    const mockClient: BossRpcClientLike = {
      rpc: vi.fn().mockResolvedValue({
        data: {
          status: 'event_expired',
          allow_personal_finish: true,
          current_week_key: '2026-W51',
          server_now: '2026-12-13T17:00:05Z',
        },
        error: null,
      }),
      auth: { refreshSession: vi.fn() },
    };
    setWeeklyBossClientForTest(mockClient);

    const res = await WeeklyBossService.submitAnswer({
      runId: 'run-w50',
      expectedIndex: 7,
      wordId: 'w8',
      submittedValue: 'lantern',
    });
    expect(res.ok).toBe(true);
    expect(res.data?.status).toBe('event_expired');
    expect(res.data?.allow_personal_finish).toBe(true);
    expect(res.data?.current_week_key).toBe('2026-W51');

    // Outbox khi gặp event_expired sẽ dọn sạch hàng đợi để tránh gửi lặp
    enqueueOutboxItem({
      type: 'submit_answer',
      runId: 'run-w50',
      weekKey: '2026-W50',
      questionIndex: 7,
      wordId: 'w8',
      submittedValue: 'lantern',
      usedHint: false,
      usedNearMiss: false,
      usedAltReading: false,
      timedOut: false,
    });
    const transport: BossReconcileTransport = {
      getState: vi.fn().mockResolvedValue({
        ok: true,
        data: {
          server_now: '2026-12-13T17:00:05Z',
          timezone: 'Asia/Ho_Chi_Minh',
          event: {
            week_key: '2026-W51',
            boss_code: 'ash-dragon',
            boss_name: 'Rồng Tro Tàn',
            starts_at: '2026-12-14T00:00:00+07:00',
            ends_at: '2026-12-21T00:00:00+07:00',
            community_target: 1000,
            daily_energy_cap: 5,
            question_count: 8,
            status: 'active',
          },
          community: { total_energy: 0, target: 1000 },
          me: { active_run: null },
        },
      }),
      submitAnswer: vi.fn().mockResolvedValue(res),
      finishRun: vi.fn(),
      claimReward: vi.fn(),
    };
    const rec = await reconcileRankedRun('run-w50', transport);
    expect(rec.status).toBe('expired');
    expect(loadOutbox()).toHaveLength(0);
  });

  it('tự động tính clockOffsetMs từ server_now và bù lệch đồng hồ cho đếm ngược', async () => {
    const fakeLocalNow = Date.parse('2026-12-10T08:00:00Z'); // Máy client chậm 2 giờ
    const realServerNow = '2026-12-10T10:00:00Z';
    const endsAt = '2026-12-10T10:30:00Z'; // Còn đúng 30 phút theo giờ server

    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(fakeLocalNow);
    const mockClient: BossRpcClientLike = {
      rpc: vi.fn().mockResolvedValue({
        data: {
          server_now: realServerNow,
          timezone: 'Asia/Ho_Chi_Minh',
          event: {
            week_key: '2026-W50',
            boss_code: 'ash-dragon',
            boss_name: 'Rồng Tro Tàn',
            starts_at: '2026-12-07T00:00:00+07:00',
            ends_at: endsAt,
            community_target: 1000,
            daily_energy_cap: 5,
            question_count: 8,
            status: 'active',
          },
          community: { total_energy: 120, target: 1000 },
          me: null,
        },
        error: null,
      }),
      auth: { refreshSession: vi.fn() },
    };
    setWeeklyBossClientForTest(mockClient);

    const res = await WeeklyBossService.getState();
    expect(res.ok).toBe(true);
    expect(getClockOffsetMs()).toBe(2 * 60 * 60 * 1000);
    expect(isClockSkewed()).toBe(true);
    // Đếm ngược còn đúng 30 phút (1_800_000ms) bất chấp máy client chậm 2 giờ
    expect(getRemainingEventMs(endsAt, fakeLocalNow)).toBe(30 * 60 * 1000);

    nowSpy.mockRestore();
  });

  it('JWT hết hạn (401 / 28000): tự gọi refreshSession() đúng 1 lần rồi retry RPC thành công', async () => {
    const rpc = vi
      .fn()
      .mockResolvedValueOnce({
        data: null,
        error: { code: '28000', message: 'not_authenticated', status: 401 },
      })
      .mockResolvedValueOnce({
        data: {
          status: 'ok',
          score: 700,
          won: true,
          contribution_status: 'contributed',
          community_total: 501,
          server_now: '2026-12-10T10:00:00Z',
        },
        error: null,
      });
    const refreshSession = vi.fn().mockResolvedValue({
      data: { session: { access_token: 'fresh-jwt' } },
      error: null,
    });

    setWeeklyBossClientForTest({ rpc, auth: { refreshSession } });

    const res = await WeeklyBossService.finishRun('run-jwt-1');
    expect(res.ok).toBe(true);
    expect(res.refreshedSession).toBe(true);
    expect(refreshSession).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledTimes(2);
  });

  it('JWT refresh thất bại: không lặp vô hạn và trả mã lỗi auth_expired', async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: null,
      error: { message: 'JWT expired', status: 401 },
    });
    const refreshSession = vi.fn().mockResolvedValue({
      data: { session: null },
      error: { message: 'Invalid refresh token' },
    });

    setWeeklyBossClientForTest({ rpc, auth: { refreshSession } });

    const res = await WeeklyBossService.markHint('run-jwt-2', 3);
    expect(res.ok).toBe(false);
    expect(res.error).toBe('auth_expired');
    expect(refreshSession).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it('chuẩn hóa đầy đủ các mã lỗi PostgreSQL & mạng (54000, 22023, P0002, 55P03, 57014)', () => {
    expect(normalizeBossRpcError({ code: '54000', message: 'rate_limited' }).error).toBe('rate_limited');
    expect(normalizeBossRpcError({ code: '22023', message: 'invalid_payload' }).error).toBe('invalid_payload');
    expect(normalizeBossRpcError({ code: 'P0002', message: 'run_not_found' }).error).toBe('run_not_found');
    expect(normalizeBossRpcError({ code: '55P03', message: 'canceling statement due to lock timeout' }).error).toBe(
      'lock_timeout'
    );
    expect(normalizeBossRpcError({ code: '57014', message: 'statement timeout' }).error).toBe('timeout');
    expect(normalizeBossRpcError({ message: 'Failed to fetch' }).error).toBe('offline');
    expect(normalizeBossRpcError({ status: 503, message: 'Service Unavailable' }).error).toBe('server_error');
  });
});
