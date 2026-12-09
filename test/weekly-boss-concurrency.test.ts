// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BossActionMutex,
  BossTabSync,
  OUTBOX_STORAGE_KEY,
  clearOutboxForRun,
  enqueueOutboxItem,
  getClaimedReceiptCode,
  loadOutbox,
  reconcileRankedRun,
  retryWithBackoff,
  saveClaimedReceiptCode,
  shouldApplyTabSync,
  type BossReconcileTransport,
  type BossTabSyncMessage,
} from '@/services/weeklyBossOutbox';
import {
  WeeklyBossService,
  setWeeklyBossClientForTest,
  type BossRpcClientLike,
  type WeeklyBossStateResponse,
} from '@/services/weeklyBossService';

// Giả lập BroadcastChannel trong jsdom để kiểm thử đồng bộ 2 tab thật
class MockBroadcastChannel {
  public static channels = new Map<string, Set<MockBroadcastChannel>>();
  public readonly name: string;
  public onmessage: ((ev: MessageEvent) => void) | null = null;
  private closed = false;

  constructor(name: string) {
    this.name = name;
    const set = MockBroadcastChannel.channels.get(name) ?? new Set();
    set.add(this);
    MockBroadcastChannel.channels.set(name, set);
  }

  public postMessage(data: unknown): void {
    if (this.closed) return;
    const peers = MockBroadcastChannel.channels.get(this.name);
    if (!peers) return;
    for (const peer of peers) {
      if (peer === this || peer.closed) continue;
      peer.onmessage?.({ data } as MessageEvent);
    }
  }

  public close(): void {
    this.closed = true;
    MockBroadcastChannel.channels.get(this.name)?.delete(this);
  }

  public static reset(): void {
    MockBroadcastChannel.channels.clear();
  }
}

function makeStateResponse(
  runId: string,
  currentIndex: number,
  status: 'active' | 'completed' | 'expired' = 'active'
): WeeklyBossStateResponse {
  return {
    server_now: '2026-12-10T10:00:00Z',
    timezone: 'Asia/Ho_Chi_Minh',
    event: {
      week_key: '2026-W50',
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
      total_energy: 420,
      target: 1000,
    },
    me: {
      authenticated: true,
      active_run:
        status === 'active'
          ? {
              id: runId,
              week_key: '2026-W50',
              run_type: 'rank',
              age_group: 2,
              status: 'active',
              version: currentIndex + 1,
              deck: [],
              hint_indices: [],
              total_questions: 8,
              current_index: currentIndex,
              score: currentIndex * 100,
              correct_count: currentIndex,
              hint_count: 0,
              won: false,
              started_at: '2026-12-10T09:50:00Z',
              updated_at: '2026-12-10T09:55:00Z',
            }
          : null,
      recent_runs:
        status !== 'active'
          ? [
              {
                id: runId,
                week_key: '2026-W50',
                run_type: 'rank',
                age_group: 2,
                status,
                version: currentIndex + 1,
                deck: [],
                hint_indices: [],
                total_questions: 8,
                current_index: currentIndex,
                score: 650,
                correct_count: 7,
                hint_count: 1,
                won: true,
                started_at: '2026-12-10T09:50:00Z',
                updated_at: '2026-12-10T09:55:00Z',
              },
            ]
          : [],
    },
  };
}

beforeEach(() => {
  localStorage.clear();
  MockBroadcastChannel.reset();
  vi.stubGlobal('BroadcastChannel', MockBroadcastChannel);
});

afterEach(() => {
  setWeeklyBossClientForTest(null);
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('Đợt 3 & 4 — Concurrency, Outbox & Multi-tab Sync', () => {
  it('chống bấm đúp bằng BossActionMutex và giữ cố định clientAnswerId cho cùng câu hỏi', async () => {
    const mutex = new BossActionMutex();
    const id1 = mutex.getOrCreateAnswerId('run-1', 2);
    const id2 = mutex.getOrCreateAnswerId('run-1', 2);
    const idOther = mutex.getOrCreateAnswerId('run-1', 3);
    expect(id1).toBe(id2);
    expect(id1).not.toBe(idOther);

    let resolveFirst!: () => void;
    const firstGate = new Promise<void>((r) => {
      resolveFirst = r;
    });
    const calls: number[] = [];

    const p1 = mutex.runExclusive('run-1:2', async () => {
      calls.push(1);
      await firstGate;
      return 'ok-1';
    });
    // Bấm đúp ngay khi p1 đang in-flight
    const p2 = mutex.runExclusive('run-1:2', async () => {
      calls.push(2);
      return 'ok-2';
    });

    expect(mutex.isLocked('run-1:2')).toBe(true);
    expect(await p2).toEqual({ skipped: true });

    resolveFirst();
    expect(await p1).toEqual({ skipped: false, value: 'ok-1' });
    expect(mutex.isLocked('run-1:2')).toBe(false);
    expect(calls).toEqual([1]);
  });

  it('xử lý already_answered và stale_state từ submit_boss_answer', async () => {
    const rpc = vi
      .fn()
      .mockResolvedValueOnce({
        data: {
          status: 'already_answered',
          server_index: 3,
          run_version: 4,
          answer: {
            question_index: 2,
            word_id: 'w3',
            submitted_value: 'glimpse',
            is_correct: true,
            grade: 'self',
            used_hint: false,
            used_near_miss: false,
            used_alt_reading: false,
            timed_out: false,
            points_awarded: 100,
          },
        },
        error: null,
      })
      .mockResolvedValueOnce({
        data: {
          status: 'stale_state',
          server_index: 5,
          run_version: 6,
          answers: [],
        },
        error: null,
      });

    const mockClient: BossRpcClientLike = {
      rpc,
      auth: { refreshSession: vi.fn() },
    };
    setWeeklyBossClientForTest(mockClient);

    const res1 = await WeeklyBossService.submitAnswer({
      runId: 'run-1',
      expectedIndex: 2,
      wordId: 'w3',
      submittedValue: 'glimpse',
      clientAnswerId: 'uuid-q2',
    });
    expect(res1.ok).toBe(true);
    expect(res1.data?.status).toBe('already_answered');
    expect(res1.data?.server_index).toBe(3);

    const res2 = await WeeklyBossService.submitAnswer({
      runId: 'run-1',
      expectedIndex: 7,
      wordId: 'w8',
      submittedValue: 'lantern',
    });
    expect(res2.ok).toBe(true);
    expect(res2.data?.status).toBe('stale_state');
    expect(res2.data?.server_index).toBe(5);
  });

  it('đồng bộ 2 tab qua BroadcastChannel và fallback storage event theo version đơn điệu', () => {
    const tabA = new BossTabSync({ tabId: 'tab-A' });
    const tabB = new BossTabSync({ tabId: 'tab-B' });

    const receivedA: BossTabSyncMessage[] = [];
    const receivedB: BossTabSyncMessage[] = [];
    tabA.subscribe((m) => receivedA.push(m));
    tabB.subscribe((m) => receivedB.push(m));

    tabA.post({
      type: 'ANSWER_COMMITTED',
      runId: 'run-42',
      weekKey: '2026-W50',
      version: 5,
      currentIndex: 4,
      score: 350,
    });

    // Tab A không tự nhận tin nhắn của chính mình; Tab B nhận và nhảy câu nếu version > localVersion
    expect(receivedA).toHaveLength(0);
    expect(receivedB).toHaveLength(1);
    expect(receivedB[0].currentIndex).toBe(4);
    expect(shouldApplyTabSync(3, receivedB[0])).toBe(true);
    expect(shouldApplyTabSync(5, receivedB[0])).toBe(false);

    tabA.close();
    tabB.close();

    // Kiểm tra fallback window 'storage' khi BroadcastChannel không khả dụng
    const tabC = new BossTabSync({ tabId: 'tab-C', disableBroadcastChannel: true });
    const receivedC: BossTabSyncMessage[] = [];
    tabC.subscribe((m) => receivedC.push(m));

    const payload: BossTabSyncMessage = {
      type: 'RUN_FINISHED',
      tabId: 'tab-D',
      runId: 'run-42',
      weekKey: '2026-W50',
      version: 9,
      currentIndex: 8,
      score: 700,
      ts: Date.now(),
    };
    window.dispatchEvent(
      new StorageEvent('storage', {
        key: 'mv_weekly_boss_sync_v1_msg',
        newValue: JSON.stringify(payload),
      })
    );
    expect(receivedC).toHaveLength(1);
    expect(receivedC[0].type).toBe('RUN_FINISHED');
    tabC.close();
  });

  it('xả hàng đợi mv_weekly_boss_outbox_v1 khi online: bỏ qua câu < server_index và xả tuần tự phần còn lại', async () => {
    const runId = 'run-offline-1';
    enqueueOutboxItem({
      type: 'submit_answer',
      runId,
      weekKey: '2026-W50',
      questionIndex: 2,
      wordId: 'w3',
      submittedValue: 'glimpse',
      usedHint: false,
      usedNearMiss: false,
      usedAltReading: false,
      timedOut: false,
      clientAnswerId: 'cid-2',
    });
    enqueueOutboxItem({
      type: 'submit_answer',
      runId,
      weekKey: '2026-W50',
      questionIndex: 3,
      wordId: 'w4',
      submittedValue: 'ancient',
      usedHint: true,
      usedNearMiss: false,
      usedAltReading: false,
      timedOut: false,
      clientAnswerId: 'cid-3',
    });
    enqueueOutboxItem({
      type: 'finish_run',
      runId,
      weekKey: '2026-W50',
    });
    enqueueOutboxItem({
      type: 'claim_reward',
      runId,
      weekKey: '2026-W50',
    });

    // Kiểm tra đã lưu đúng khóa localStorage
    expect(JSON.parse(localStorage.getItem(OUTBOX_STORAGE_KEY) ?? '[]')).toHaveLength(4);

    // Server đã có sẵn tới câu index 3 (tức câu 2 đã ghi trước khi rớt mạng)
    const submitAnswer = vi.fn().mockResolvedValue({
      ok: true,
      data: {
        status: 'ok',
        grade: 'assisted',
        points_awarded: 50,
        server_index: 4,
        run_version: 5,
      },
    });
    const finishRun = vi.fn().mockResolvedValue({
      ok: true,
      data: {
        status: 'ok',
        score: 650,
        won: true,
        contribution_status: 'contributed',
        community_total: 421,
      },
    });
    const claimReward = vi.fn().mockResolvedValue({
      ok: true,
      data: {
        status: 'ok',
        already_claimed: false,
        receipt: {
          run_id: runId,
          week_key: '2026-W50',
          receipt_code: 'RCPT-001',
          crystals_awarded: 80,
          xp_awarded: 120,
          won: true,
          claimed_at: '2026-12-10T10:01:00Z',
        },
      },
    });

    const transport: BossReconcileTransport = {
      getState: vi.fn().mockResolvedValue({ ok: true, data: makeStateResponse(runId, 3) }),
      submitAnswer,
      finishRun,
      claimReward,
    };

    const result = await reconcileRankedRun(runId, transport);
    expect(result.status).toBe('synced');
    // Câu index 2 bị bỏ qua (skipped), câu 3 + finish + claim được xả (flushed = 3)
    expect(result.skippedCount).toBe(1);
    expect(result.flushedCount).toBe(3);
    expect(result.remainingCount).toBe(0);
    expect(result.shouldCreditLocalReward).toBe(true);
    expect(submitAnswer).toHaveBeenCalledTimes(1);
    expect(submitAnswer).toHaveBeenCalledWith(
      expect.objectContaining({ expectedIndex: 3, clientAnswerId: 'cid-3' })
    );
    expect(getClaimedReceiptCode(runId)).toBe('RCPT-001');
    expect(loadOutbox()).toHaveLength(0);
  });

  it('nhận thưởng idempotent sau F5: không cộng XP cục bộ lần 2 khi already_claimed = true hoặc đã có receipt_code', async () => {
    const runId = 'run-f5-reward';
    saveClaimedReceiptCode(runId, 'RCPT-EXISTING');

    enqueueOutboxItem({
      type: 'claim_reward',
      runId,
      weekKey: '2026-W50',
    });

    const transport: BossReconcileTransport = {
      getState: vi
        .fn()
        .mockResolvedValue({ ok: true, data: makeStateResponse(runId, 8, 'completed') }),
      submitAnswer: vi.fn(),
      finishRun: vi.fn(),
      claimReward: vi.fn().mockResolvedValue({
        ok: true,
        data: {
          status: 'reward_already_claimed',
          already_claimed: true,
          receipt: {
            run_id: runId,
            week_key: '2026-W50',
            receipt_code: 'RCPT-EXISTING',
            crystals_awarded: 80,
            xp_awarded: 120,
            won: true,
            claimed_at: '2026-12-10T10:01:00Z',
          },
        },
      }),
    };

    const res = await reconcileRankedRun(runId, transport);
    expect(res.status).toBe('synced');
    expect(res.claimResult?.already_claimed).toBe(true);
    expect(res.shouldCreditLocalReward).toBe(false);
    clearOutboxForRun(runId);
  });

  it('retryWithBackoff thử lại theo 1s -> 2s -> 4s tối đa 3 lần cho lỗi mạng và dừng ngay với invalid_payload', async () => {
    const delays: number[] = [];
    const fn = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, error: 'offline' as const })
      .mockResolvedValueOnce({ ok: false, error: 'timeout' as const })
      .mockResolvedValueOnce({ ok: true, data: { value: 99 } });

    const res = await retryWithBackoff(fn, {
      jitterMs: () => 0,
      sleepFn: async (ms) => {
        delays.push(ms);
      },
    });
    expect(res).toEqual({ ok: true, data: { value: 99 } });
    expect(delays).toEqual([1000, 2000]);

    const nonRetryable = vi.fn().mockResolvedValue({ ok: false, error: 'invalid_payload' as const });
    const res2 = await retryWithBackoff(nonRetryable, {
      sleepFn: async () => {
        throw new Error('should not sleep');
      },
    });
    expect(res2.error).toBe('invalid_payload');
    expect(nonRetryable).toHaveBeenCalledTimes(1);
  });
});
