import { getSupabase, isBackendConfigured } from '@/lib/core/supabase';
import { isAuthFeatureEnabled } from '@/config/features';
import type { AuthStatus } from '@/services/authService';
import type { BossAgeGroup, BossQuestionItem, BossRunType } from '@/lib/games/weeklyBossArena';

// ============================================================================
// Execution Mode Resolution (Hybrid Local-First vs Ranked Remote)
// ============================================================================

export type BossExecutionMode = 'ranked_remote' | 'local_only';

export type BossLocalOnlyReason =
  | 'auth_disabled'
  | 'solo_or_sample'
  | 'backend_unconfigured'
  | 'child_profile'
  | 'guest'
  | 'offline';

export interface BossExecutionModeInput {
  runType: BossRunType;
  ageGroup: BossAgeGroup;
  authStatus: AuthStatus;
  isOnline: boolean;
  backendConfigured?: boolean;
}

export interface BossExecutionModeResolution {
  mode: BossExecutionMode;
  reason?: BossLocalOnlyReason;
}

/**
 * Quyết định chạy Ranked trên Supabase hay chạy 100% Local-First.
 * Chỉ trả `'ranked_remote'` khi đủ cả 5 điều kiện:
 *   runType === 'rank' && backendConfigured && ageGroup === 2 && authStatus === 'signedIn' && isOnline
 */
export function resolveBossExecutionMode(
  input: BossExecutionModeInput
): BossExecutionModeResolution {
  if (!isAuthFeatureEnabled()) {
    return { mode: 'local_only', reason: 'auth_disabled' };
  }
  const configured = input.backendConfigured ?? isBackendConfigured;
  if (input.runType !== 'rank') {
    return { mode: 'local_only', reason: 'solo_or_sample' };
  }
  if (!configured) {
    return { mode: 'local_only', reason: 'backend_unconfigured' };
  }
  if (input.ageGroup !== 2) {
    return { mode: 'local_only', reason: 'child_profile' };
  }
  if (input.authStatus !== 'signedIn') {
    return { mode: 'local_only', reason: 'guest' };
  }
  if (!input.isOnline) {
    return { mode: 'local_only', reason: 'offline' };
  }
  return { mode: 'ranked_remote' };
}

// ============================================================================
// Clock Offset & Vietnam ISO Week Helpers (Asia/Ho_Chi_Minh, UTC+7)
// ============================================================================

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const CLOCK_SKEW_WARNING_MS = 5 * 60 * 1000;
const DEVICE_ID_KEY = 'mv_weekly_boss_device_id';

let clockOffsetMs = 0;

export function getClockOffsetMs(): number {
  return clockOffsetMs;
}

export function setClockOffsetMs(offsetMs: number): void {
  if (Number.isFinite(offsetMs)) {
    clockOffsetMs = offsetMs;
  }
}

export function syncClockFromServerNow(serverNowIso?: string | null, nowMs: number = Date.now()): number {
  if (!serverNowIso) return clockOffsetMs;
  const parsed = Date.parse(serverNowIso);
  if (Number.isFinite(parsed)) {
    clockOffsetMs = parsed - nowMs;
  }
  return clockOffsetMs;
}

export function resetClockOffsetMs(): void {
  clockOffsetMs = 0;
}

export function getServerNowMs(localNowMs: number = Date.now()): number {
  return localNowMs + clockOffsetMs;
}

/** True khi đồng hồ máy client lệch quá 5 phút so với đồng hồ PostgreSQL */
export function isClockSkewed(thresholdMs: number = CLOCK_SKEW_WARNING_MS): boolean {
  return Math.abs(clockOffsetMs) > thresholdMs;
}

/**
 * Tính mã tuần ISO `YYYY-Www` theo múi giờ Việt Nam (`Asia/Ho_Chi_Minh`, UTC+7).
 * Luôn cho kết quả nhất quán không phụ thuộc múi giờ hệ điều hành của client.
 */
export function getVietnamIsoWeekKey(utcMs: number = getServerNowMs()): string {
  const vnDate = new Date(utcMs + VN_OFFSET_MS);
  const year = vnDate.getUTCFullYear();
  const month = vnDate.getUTCMonth();
  const day = vnDate.getUTCDate();

  // Dùng chuẩn ISO-8601: Thứ 5 của tuần hiện tại quyết định năm ISO & số tuần
  const d = new Date(Date.UTC(year, month, day));
  const dayNum = d.getUTCDay() || 7; // 1 (Mon) .. 7 (Sun)
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const isoYear = d.getUTCFullYear();
  const yearStart = new Date(Date.UTC(isoYear, 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${isoYear}-W${String(weekNo).padStart(2, '0')}`;
}

export function getVietnamPrevIsoWeekKey(utcMs: number = getServerNowMs()): string {
  return getVietnamIsoWeekKey(utcMs - 7 * 86_400_000);
}

/**
 * Đếm ngược mili-giây còn lại tới `endsAtIso` dựa trên đồng hồ máy chủ đã bù `clockOffsetMs`.
 */
export function getRemainingEventMs(endsAtIso: string, localNowMs: number = Date.now()): number {
  const endsMs = Date.parse(endsAtIso);
  if (!Number.isFinite(endsMs)) return 0;
  return Math.max(0, endsMs - getServerNowMs(localNowMs));
}

export function getOrCreateBossDeviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_ID_KEY);
    if (existing && existing.length <= 80) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `dev_${crypto.randomUUID()}`
        : `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(DEVICE_ID_KEY, generated);
    return generated;
  } catch {
    return `dev_ephemeral_${Date.now().toString(36)}`;
  }
}

// ============================================================================
// RPC Types (khớp 100% đặc tả SQL Đợt 3 & 4 trong plan-v4-weekly-boss.md)
// ============================================================================

export type BossRecallGrade = 'self' | 'assisted' | 'wrong';

export interface BossEventInfo {
  week_key: string;
  boss_code: string;
  boss_name: string;
  starts_at: string;
  ends_at: string;
  community_target: number;
  daily_energy_cap: number;
  question_count: number;
  status: 'scheduled' | 'active' | 'closed';
}

export interface BossCommunityInfo {
  total_energy: number;
  target: number;
  my_today_contributions?: number;
  my_week_contributions?: number;
  daily_cap?: number;
}

export interface RemoteBossAnswer {
  id?: number;
  run_id?: string;
  question_index: number;
  word_id: string;
  submitted_value: string;
  is_correct: boolean;
  grade: BossRecallGrade;
  used_hint: boolean;
  used_near_miss: boolean;
  used_alt_reading: boolean;
  timed_out: boolean;
  points_awarded: 0 | 50 | 100;
  client_answer_id?: string | null;
  answered_at?: string;
}

export interface RemoteBossRun {
  id: string;
  user_id?: string;
  week_key: string;
  run_type: 'rank';
  age_group: number;
  status: 'active' | 'completed' | 'expired' | 'abandoned';
  version: number;
  deck: BossQuestionItem[];
  hint_indices: number[];
  total_questions: number;
  current_index: number;
  score: number;
  correct_count: number;
  hint_count: number;
  won: boolean;
  client_device_id?: string | null;
  started_at: string;
  updated_at: string;
  finished_at?: string | null;
  answers?: RemoteBossAnswer[];
  reward_claimed?: boolean;
  receipt_code?: string | null;
}

export interface WeeklyBossStateResponse {
  server_now: string;
  timezone: string;
  event: BossEventInfo;
  community: BossCommunityInfo;
  me: {
    authenticated?: boolean;
    active_run: RemoteBossRun | null;
    answers?: RemoteBossAnswer[];
    recent_runs?: RemoteBossRun[];
    best_score?: number;
    rank?: number | null;
    today_contributions?: number;
    unclaimed_runs?: RemoteBossRun[];
  } | null;
}

export interface StartBossRunResponse {
  status: 'ok';
  resumed: boolean;
  server_now: string;
  run: RemoteBossRun;
}

export interface MarkBossHintResponse {
  status: 'ok' | 'event_expired';
  hint_indices?: number[];
  current_week_key?: string;
  server_now?: string;
}

export interface SubmitBossAnswerParams {
  runId: string;
  expectedIndex: number;
  wordId: string;
  submittedValue: string;
  usedHint?: boolean;
  usedNearMiss?: boolean;
  usedAltReading?: boolean;
  timedOut?: boolean;
  clientAnswerId?: string | null;
}

export interface SubmitBossAnswerResponse {
  status: 'ok' | 'already_answered' | 'stale_state' | 'event_expired';
  grade?: BossRecallGrade;
  points_awarded?: 0 | 50 | 100;
  is_correct?: boolean;
  server_index?: number;
  run_version?: number;
  running_score?: number;
  ready_to_finish?: boolean;
  answer?: RemoteBossAnswer;
  answers?: RemoteBossAnswer[];
  allow_personal_finish?: boolean;
  current_week_key?: string;
  server_now?: string;
}

export interface FinishBossRunResponse {
  status: 'ok' | 'already_finished' | 'event_expired';
  score?: number;
  won?: boolean;
  new_personal_best?: boolean;
  best_score?: number;
  rank?: number | null;
  contribution_status?: 'contributed' | 'already_contributed' | 'daily_contribution_cap';
  community_energy_added?: number;
  community_capped?: boolean;
  community_total?: number;
  allow_personal_finish?: boolean;
  current_week_key?: string;
  server_now?: string;
  run_version?: number;
}

export interface BossRewardReceipt {
  run_id: string;
  week_key: string;
  receipt_code: string;
  crystals_awarded: number;
  xp_awarded: number;
  won: boolean;
  claimed_at: string;
}

export interface ClaimBossRewardResponse {
  status: 'ok' | 'reward_already_claimed';
  already_claimed: boolean;
  receipt: BossRewardReceipt;
  server_now?: string;
}

export interface RemoteLeaderboardEntry {
  rank: number;
  user_id?: string;
  display_name: string;
  best_score: number;
  attempts_count?: number;
  achieved_at?: string;
  is_me?: boolean;
}

export interface WeeklyBossLeaderboardResponse {
  week_key: string;
  is_current_week: boolean;
  server_now: string;
  total_players: number;
  entries: RemoteLeaderboardEntry[];
  me: RemoteLeaderboardEntry | null;
}

// ============================================================================
// Normalized Error Handling & RPC Invocation (with 1-time JWT Refresh)
// ============================================================================

export type BossServiceErrorCode =
  | 'unconfigured'
  | 'offline'
  | 'timeout'
  | 'auth_expired'
  | 'rate_limited'
  | 'invalid_payload'
  | 'run_not_found'
  | 'lock_timeout'
  | 'server_error'
  | 'unknown';

export interface BossServiceResult<T> {
  ok: boolean;
  data?: T;
  error?: BossServiceErrorCode;
  detail?: string;
  httpStatus?: number;
  pgCode?: string;
  refreshedSession?: boolean;
}

interface RawSupabaseError {
  code?: string;
  message?: string;
  details?: string;
  hint?: string;
  status?: number;
}

export function normalizeBossRpcError(err: RawSupabaseError | unknown): {
  error: BossServiceErrorCode;
  detail?: string;
  httpStatus?: number;
  pgCode?: string;
} {
  if (!err || typeof err !== 'object') {
    return { error: 'unknown', detail: typeof err === 'string' ? err : undefined };
  }
  const e = err as RawSupabaseError;
  const code = (e.code ?? '').toUpperCase();
  const msg = (e.message ?? '').toLowerCase();
  const status = typeof e.status === 'number' ? e.status : undefined;

  if (
    status === 401 ||
    code === '28000' ||
    code === 'PGRST301' ||
    msg.includes('not_authenticated') ||
    msg.includes('jwt expired') ||
    msg.includes('invalid jwt') ||
    msg.includes('unauthorized')
  ) {
    return { error: 'auth_expired', detail: e.message, httpStatus: status, pgCode: e.code };
  }

  if (status === 429 || code === '54000' || msg.includes('rate_limited') || msg.includes('too many')) {
    return { error: 'rate_limited', detail: e.message, httpStatus: status, pgCode: e.code };
  }

  if (code === '22023' || msg.includes('invalid_payload') || msg.includes('invalid_deck')) {
    return { error: 'invalid_payload', detail: e.message, httpStatus: status, pgCode: e.code };
  }

  if (code === 'P0002' || msg.includes('run_not_found')) {
    return { error: 'run_not_found', detail: e.message, httpStatus: status, pgCode: e.code };
  }

  if (code === '55P03' || msg.includes('lock timeout')) {
    return { error: 'lock_timeout', detail: e.message, httpStatus: status, pgCode: e.code };
  }

  if (code === '57014' || msg.includes('timeout') || msg.includes('aborted')) {
    return { error: 'timeout', detail: e.message, httpStatus: status, pgCode: e.code };
  }

  if (
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('offline')
  ) {
    return { error: 'offline', detail: e.message, httpStatus: status, pgCode: e.code };
  }

  if ((status !== undefined && status >= 500) || code === 'P0001') {
    return { error: 'server_error', detail: e.message, httpStatus: status, pgCode: e.code };
  }

  return { error: 'unknown', detail: e.message, httpStatus: status, pgCode: e.code };
}

export interface BossRpcClientLike {
  rpc: (
    fn: string,
    params?: Record<string, unknown>
  ) => PromiseLike<{ data: unknown; error: RawSupabaseError | null; status?: number }>;
  auth: {
    refreshSession: () => Promise<{
      data: { session: unknown | null };
      error: RawSupabaseError | null;
    }>;
  };
}

let testClientOverride: BossRpcClientLike | null = null;

/** Dùng trong unit test để inject Supabase client giả */
export function setWeeklyBossClientForTest(client: BossRpcClientLike | null): void {
  testClientOverride = client;
}

function resolveClient(explicit?: BossRpcClientLike | null): BossRpcClientLike | null {
  if (explicit !== undefined) return explicit;
  if (testClientOverride) return testClientOverride;
  return getSupabase() as unknown as BossRpcClientLike | null;
}

const DEFAULT_RPC_TIMEOUT_MS = 8_000;

async function withTimeout<T>(promise: PromiseLike<T>, timeoutMs: number): Promise<T> {
  if (timeoutMs <= 0) return await promise;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      Promise.resolve(promise),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject({ message: `RPC timeout after ${timeoutMs}ms`, code: '57014' });
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

export interface InvokeRpcOptions {
  requireAuth?: boolean;
  timeoutMs?: number;
  client?: BossRpcClientLike | null;
}

async function invokeRpc<T>(
  rpcName: string,
  params: Record<string, unknown> | undefined,
  opts: InvokeRpcOptions = {}
): Promise<BossServiceResult<T>> {
  if (!isAuthFeatureEnabled()) {
    return { ok: false, error: 'unconfigured', detail: 'Auth feature is disabled' };
  }
  const client = resolveClient(opts.client);
  if (!client) {
    return { ok: false, error: 'unconfigured', detail: 'Supabase backend is not configured' };
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { ok: false, error: 'offline', detail: 'Browser is offline' };
  }

  const timeoutMs = opts.timeoutMs ?? DEFAULT_RPC_TIMEOUT_MS;
  const requireAuth = opts.requireAuth ?? true;

  const executeOnce = async (): Promise<BossServiceResult<T>> => {
    try {
      const res = await withTimeout(
        params ? client.rpc(rpcName, params) : client.rpc(rpcName),
        timeoutMs
      );
      if (res.error) {
        const mapped = normalizeBossRpcError({
          ...res.error,
          status: res.error.status ?? res.status,
        });
        return { ok: false, ...mapped };
      }
      const data = res.data as T;
      if (data && typeof data === 'object' && 'server_now' in data) {
        syncClockFromServerNow((data as { server_now?: string }).server_now);
      }
      return { ok: true, data };
    } catch (err) {
      const mapped = normalizeBossRpcError(err);
      return { ok: false, ...mapped };
    }
  };

  const first = await executeOnce();
  if (first.ok || first.error !== 'auth_expired' || !requireAuth) {
    return first;
  }

  // Ngoại lệ #8: JWT hết hạn -> tự refreshSession() đúng 1 lần rồi retry RPC
  try {
    const refreshed = await client.auth.refreshSession();
    if (refreshed.error || !refreshed.data?.session) {
      return first;
    }
  } catch {
    return first;
  }

  const retry = await executeOnce();
  return retry.ok ? { ...retry, refreshedSession: true } : retry;
}

// ============================================================================
// Public Service Wrapper for the 7 Supabase RPCs
// ============================================================================

export const WeeklyBossService = {
  resolveExecutionMode: resolveBossExecutionMode,
  getClockOffsetMs,
  setClockOffsetMs,
  resetClockOffsetMs,
  getServerNowMs,
  isClockSkewed,
  getVietnamIsoWeekKey,
  getVietnamPrevIsoWeekKey,
  getRemainingEventMs,
  getOrCreateDeviceId: getOrCreateBossDeviceId,

  /** 1. Lấy trạng thái sự kiện tuần hiện tại, tổng năng lượng 32 shard và active_run của user */
  getState(opts?: InvokeRpcOptions): Promise<BossServiceResult<WeeklyBossStateResponse>> {
    return invokeRpc<WeeklyBossStateResponse>('get_weekly_boss_state', undefined, {
      requireAuth: false,
      ...opts,
    });
  },

  /** 2. Bắt đầu (hoặc resume) phiên đấu Ranked 8 câu trên server */
  startRun(
    params: {
      deck: BossQuestionItem[];
      ageGroup?: BossAgeGroup;
      deviceId?: string;
    },
    opts?: InvokeRpcOptions
  ): Promise<BossServiceResult<StartBossRunResponse>> {
    return invokeRpc<StartBossRunResponse>(
      'start_boss_run',
      {
        p_deck: params.deck,
        p_age_group: params.ageGroup ?? 2,
        p_device_id: params.deviceId ?? getOrCreateBossDeviceId(),
      },
      { requireAuth: true, ...opts }
    );
  },

  /** 3. Đánh dấu đã mở gợi ý ở câu hỏi trên server (chống tắt cờ gợi ý phía client) */
  markHint(
    runId: string,
    questionIndex: number,
    opts?: InvokeRpcOptions
  ): Promise<BossServiceResult<MarkBossHintResponse>> {
    return invokeRpc<MarkBossHintResponse>(
      'mark_boss_hint',
      {
        p_run_id: runId,
        p_question_index: questionIndex,
      },
      { requireAuth: true, ...opts }
    );
  },

  /** 4. Nộp đáp án từng câu để server chấm theo acceptedAnswers & hint_indices */
  submitAnswer(
    params: SubmitBossAnswerParams,
    opts?: InvokeRpcOptions
  ): Promise<BossServiceResult<SubmitBossAnswerResponse>> {
    return invokeRpc<SubmitBossAnswerResponse>(
      'submit_boss_answer',
      {
        p_run_id: params.runId,
        p_expected_index: params.expectedIndex,
        p_word_id: params.wordId,
        p_submitted_value: params.submittedValue,
        p_used_hint: Boolean(params.usedHint),
        p_used_near_miss: Boolean(params.usedNearMiss),
        p_used_alt_reading: Boolean(params.usedAltReading),
        p_timed_out: Boolean(params.timedOut),
        p_client_answer_id: params.clientAnswerId ?? null,
      },
      { requireAuth: true, ...opts }
    );
  },

  /** 5. Chốt trận Ranked: ghi nhận sổ cái cộng đồng (trần 5/ngày), cộng 1/32 shard & cập nhật BXH */
  finishRun(
    runId: string,
    opts?: InvokeRpcOptions
  ): Promise<BossServiceResult<FinishBossRunResponse>> {
    return invokeRpc<FinishBossRunResponse>(
      'finish_boss_run',
      { p_run_id: runId },
      { requireAuth: true, ...opts }
    );
  },

  /** 6. Nhận thưởng idempotent theo run_id (trả biên nhận cũ nếu đã nhận trước đó) */
  claimReward(
    runId: string,
    opts?: InvokeRpcOptions
  ): Promise<BossServiceResult<ClaimBossRewardResponse>> {
    return invokeRpc<ClaimBossRewardResponse>(
      'claim_boss_reward',
      { p_run_id: runId },
      { requireAuth: true, ...opts }
    );
  },

  /** 7. Lấy bảng xếp hạng tuần ('current' | 'previous' | 'YYYY-Www') với đồng hạng rank() */
  getLeaderboard(
    weekKey: 'current' | 'previous' | string = 'current',
    limit = 50,
    offset = 0,
    opts?: InvokeRpcOptions
  ): Promise<BossServiceResult<WeeklyBossLeaderboardResponse>> {
    return invokeRpc<WeeklyBossLeaderboardResponse>(
      'get_weekly_boss_leaderboard',
      {
        p_week_key: weekKey,
        p_limit: limit,
        p_offset: offset,
      },
      { requireAuth: false, ...opts }
    );
  },
};
