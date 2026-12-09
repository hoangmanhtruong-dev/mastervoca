import {
  WeeklyBossService,
  type BossServiceErrorCode,
  type BossServiceResult,
  type ClaimBossRewardResponse,
  type FinishBossRunResponse,
  type RemoteBossRun,
  type SubmitBossAnswerParams,
  type SubmitBossAnswerResponse,
  type WeeklyBossStateResponse,
} from '@/services/weeklyBossService';

export const OUTBOX_STORAGE_KEY = 'mv_weekly_boss_outbox_v1';
export const RECEIPTS_STORAGE_KEY = 'mv_weekly_boss_receipts_v1';
export const TAB_SYNC_CHANNEL_NAME = 'mv_weekly_boss_sync_v1';
export const TAB_SYNC_STORAGE_KEY = 'mv_weekly_boss_sync_v1_msg';

// ============================================================================
// UUID / Client Answer ID & Client-side Mutex (Chống bấm đúp)
// ============================================================================

export function generateClientUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const hex = () => Math.floor(Math.random() * 0xffff).toString(16).padStart(4, '0');
  return `${hex()}${hex()}-${hex()}-4${hex().slice(1)}-8${hex().slice(1)}-${hex()}${hex()}${hex()}`;
}

/**
 * Mutex phía client (`inFlight` theo `${runId}:${questionIndex}`) + giữ cố định `clientAnswerId`
 * cho mỗi câu để khi retry mạng luôn gửi cùng 1 UUID.
 */
export class BossActionMutex {
  private readonly inFlight = new Set<string>();
  private readonly answerIds = new Map<string, string>();

  public isLocked(key: string): boolean {
    return this.inFlight.has(key);
  }

  public getOrCreateAnswerId(runId: string, questionIndex: number): string {
    const key = `${runId}:${questionIndex}`;
    const existing = this.answerIds.get(key);
    if (existing) return existing;
    const id = generateClientUuid();
    this.answerIds.set(key, id);
    return id;
  }

  public clearAnswerId(runId: string, questionIndex: number): void {
    this.answerIds.delete(`${runId}:${questionIndex}`);
  }

  public clearRun(runId: string): void {
    const prefix = `${runId}:`;
    for (const k of this.answerIds.keys()) {
      if (k.startsWith(prefix)) this.answerIds.delete(k);
    }
  }

  public async runExclusive<T>(
    key: string,
    fn: () => Promise<T>
  ): Promise<{ skipped: true } | { skipped: false; value: T }> {
    if (this.inFlight.has(key)) {
      return { skipped: true };
    }
    this.inFlight.add(key);
    try {
      const value = await fn();
      return { skipped: false, value };
    } finally {
      this.inFlight.delete(key);
    }
  }
}

// ============================================================================
// Retry with Exponential Backoff + Jitter (1s -> 2s -> 4s, max 3)
// ============================================================================

const RETRYABLE_ERRORS = new Set<BossServiceErrorCode>([
  'offline',
  'timeout',
  'lock_timeout',
  'server_error',
  'rate_limited',
]);

export function isRetryableBossError(code?: BossServiceErrorCode): boolean {
  return Boolean(code && RETRYABLE_ERRORS.has(code));
}

export async function retryWithBackoff<T>(
  fn: () => Promise<BossServiceResult<T>>,
  opts: {
    maxRetries?: number;
    baseDelaysMs?: readonly number[];
    jitterMs?: () => number;
    sleepFn?: (ms: number) => Promise<void>;
  } = {}
): Promise<BossServiceResult<T>> {
  const maxRetries = opts.maxRetries ?? 3;
  const baseDelays = opts.baseDelaysMs ?? [1_000, 2_000, 4_000];
  const jitterMs = opts.jitterMs ?? (() => Math.floor(Math.random() * 250));
  const sleep =
    opts.sleepFn ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));

  let attempt = 0;
  while (true) {
    const res = await fn();
    if (res.ok || !isRetryableBossError(res.error) || attempt >= maxRetries) {
      return res;
    }
    const base = baseDelays[Math.min(attempt, baseDelays.length - 1)];
    await sleep(base + Math.max(0, jitterMs()));
    attempt += 1;
  }
}

// ============================================================================
// Local Outbox Storage (`mv_weekly_boss_outbox_v1`) & Receipt Cache
// ============================================================================

export interface SubmitAnswerOutboxItem {
  id: string;
  type: 'submit_answer';
  runId: string;
  weekKey: string;
  questionIndex: number;
  wordId: string;
  submittedValue: string;
  usedHint: boolean;
  usedNearMiss: boolean;
  usedAltReading: boolean;
  timedOut: boolean;
  clientAnswerId: string;
  createdAt: number;
  attempts: number;
}

export interface FinishRunOutboxItem {
  id: string;
  type: 'finish_run';
  runId: string;
  weekKey: string;
  createdAt: number;
  attempts: number;
}

export interface ClaimRewardOutboxItem {
  id: string;
  type: 'claim_reward';
  runId: string;
  weekKey: string;
  createdAt: number;
  attempts: number;
}

export type BossOutboxItem =
  | SubmitAnswerOutboxItem
  | FinishRunOutboxItem
  | ClaimRewardOutboxItem;

export type BossOutboxEnqueueInput =
  | (Omit<SubmitAnswerOutboxItem, 'id' | 'createdAt' | 'attempts' | 'clientAnswerId'> & {
      clientAnswerId?: string;
    })
  | Omit<FinishRunOutboxItem, 'id' | 'createdAt' | 'attempts'>
  | Omit<ClaimRewardOutboxItem, 'id' | 'createdAt' | 'attempts'>;

export function loadOutbox(): BossOutboxItem[] {
  try {
    const raw = JSON.parse(localStorage.getItem(OUTBOX_STORAGE_KEY) ?? '[]');
    return Array.isArray(raw) ? (raw as BossOutboxItem[]) : [];
  } catch {
    return [];
  }
}

export function saveOutbox(items: BossOutboxItem[]): void {
  try {
    localStorage.setItem(OUTBOX_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore storage quota / private mode
  }
}

export function getOutboxForRun(runId: string): BossOutboxItem[] {
  return loadOutbox().filter((i) => i.runId === runId);
}

/**
 * Thêm thao tác vào hàng đợi cục bộ `mv_weekly_boss_outbox_v1`.
 * Tự khử trùng theo `(type, runId, questionIndex)` và giữ nguyên `clientAnswerId` cũ nếu đã tồn tại.
 */
export function enqueueOutboxItem(input: BossOutboxEnqueueInput): BossOutboxItem[] {
  const items = loadOutbox();
  if (input.type === 'submit_answer') {
    const idx = items.findIndex(
      (i) =>
        i.type === 'submit_answer' &&
        i.runId === input.runId &&
        i.questionIndex === input.questionIndex
    );
    if (idx >= 0) {
      const prev = items[idx] as SubmitAnswerOutboxItem;
      items[idx] = {
        ...prev,
        ...input,
        clientAnswerId: prev.clientAnswerId || input.clientAnswerId || generateClientUuid(),
      };
      saveOutbox(items);
      return items;
    }
    const created: SubmitAnswerOutboxItem = {
      ...input,
      id: `ans:${input.runId}:${input.questionIndex}`,
      clientAnswerId: input.clientAnswerId || generateClientUuid(),
      createdAt: Date.now(),
      attempts: 0,
    };
    items.push(created);
    saveOutbox(items);
    return items;
  }

  const existingIdx = items.findIndex((i) => i.type === input.type && i.runId === input.runId);
  if (existingIdx >= 0) {
    return items;
  }

  const created: FinishRunOutboxItem | ClaimRewardOutboxItem = {
    ...input,
    id: `${input.type}:${input.runId}`,
    createdAt: Date.now(),
    attempts: 0,
  };
  items.push(created);
  saveOutbox(items);
  return items;
}

export function removeOutboxItem(id: string): BossOutboxItem[] {
  const next = loadOutbox().filter((i) => i.id !== id);
  saveOutbox(next);
  return next;
}

export function clearOutboxForRun(runId: string): BossOutboxItem[] {
  const next = loadOutbox().filter((i) => i.runId !== runId);
  saveOutbox(next);
  return next;
}

/** Lưu `receipt_code` cục bộ sau khi nhận thưởng thành công để chống cộng XP đúp sau F5 */
export function getClaimedReceiptCode(runId: string): string | null {
  try {
    const map = JSON.parse(localStorage.getItem(RECEIPTS_STORAGE_KEY) ?? '{}');
    if (map && typeof map === 'object' && typeof map[runId] === 'string') {
      return map[runId];
    }
    return null;
  } catch {
    return null;
  }
}

export function saveClaimedReceiptCode(runId: string, receiptCode: string): void {
  try {
    const raw = JSON.parse(localStorage.getItem(RECEIPTS_STORAGE_KEY) ?? '{}');
    const map = raw && typeof raw === 'object' ? (raw as Record<string, string>) : {};
    map[runId] = receiptCode;
    // Giữ tối đa 100 biên nhận gần nhất
    const keys = Object.keys(map);
    if (keys.length > 100) {
      for (const k of keys.slice(0, keys.length - 100)) delete map[k];
    }
    localStorage.setItem(RECEIPTS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

// ============================================================================
// Reconciliation khi online trở lại (`reconcileRankedRun`)
// ============================================================================

export interface BossReconcileTransport {
  getState: () => Promise<BossServiceResult<WeeklyBossStateResponse>>;
  submitAnswer: (params: SubmitBossAnswerParams) => Promise<BossServiceResult<SubmitBossAnswerResponse>>;
  finishRun: (runId: string) => Promise<BossServiceResult<FinishBossRunResponse>>;
  claimReward: (runId: string) => Promise<BossServiceResult<ClaimBossRewardResponse>>;
}

export interface ReconcileRankedRunResult {
  status: 'synced' | 'paused_offline' | 'expired' | 'auth_expired' | 'error';
  flushedCount: number;
  skippedCount: number;
  remainingCount: number;
  serverIndex: number;
  serverRun: RemoteBossRun | null;
  finishResult?: FinishBossRunResponse;
  claimResult?: ClaimBossRewardResponse;
  /** True khi vừa nhận thưởng lần đầu và chưa ghi nhận cục bộ -> caller cộng XP cục bộ */
  shouldCreditLocalReward: boolean;
  error?: BossServiceErrorCode;
}

const DEFAULT_RECONCILE_TRANSPORT: BossReconcileTransport = {
  getState: () => WeeklyBossService.getState(),
  submitAnswer: (params) => WeeklyBossService.submitAnswer(params),
  finishRun: (runId) => WeeklyBossService.finishRun(runId),
  claimReward: (runId) => WeeklyBossService.claimReward(runId),
};

/**
 * Xả hàng đợi `mv_weekly_boss_outbox_v1` cho `runId` khi online trở lại:
 * 1. Gọi `getState()` đối chiếu `server_index`.
 * 2. Bỏ qua & xóa các câu `< server_index` đã được server ghi nhận.
 * 3. Xả tuần tự các câu còn lại -> `finish_run` -> `claim_reward`.
 */
export async function reconcileRankedRun(
  runId: string,
  transport: BossReconcileTransport = DEFAULT_RECONCILE_TRANSPORT
): Promise<ReconcileRankedRunResult> {
  const stateRes = await transport.getState();
  if (!stateRes.ok || !stateRes.data) {
    const remaining = getOutboxForRun(runId).length;
    return {
      status:
        stateRes.error === 'auth_expired'
          ? 'auth_expired'
          : isRetryableBossError(stateRes.error)
          ? 'paused_offline'
          : 'error',
      flushedCount: 0,
      skippedCount: 0,
      remainingCount: remaining,
      serverIndex: 0,
      serverRun: null,
      shouldCreditLocalReward: false,
      error: stateRes.error,
    };
  }

  const me = stateRes.data.me;
  const serverRun: RemoteBossRun | null =
    me?.active_run?.id === runId
      ? me.active_run
      : me?.recent_runs?.find((r) => r.id === runId) ??
        me?.unclaimed_runs?.find((r) => r.id === runId) ??
        null;

  let serverIndex = serverRun?.current_index ?? 0;
  let flushedCount = 0;
  let skippedCount = 0;
  let finishResult: FinishBossRunResponse | undefined;
  let claimResult: ClaimBossRewardResponse | undefined;
  let shouldCreditLocalReward = false;

  if (serverRun?.status === 'expired') {
    const items = getOutboxForRun(runId);
    for (const item of items) {
      if (item.type === 'submit_answer' || item.type === 'finish_run') {
        removeOutboxItem(item.id);
      }
    }
    return {
      status: 'expired',
      flushedCount: 0,
      skippedCount: items.length,
      remainingCount: getOutboxForRun(runId).length,
      serverIndex,
      serverRun,
      shouldCreditLocalReward: false,
    };
  }

  // 1) Xả tuần tự các `submit_answer` theo thứ tự questionIndex tăng dần
  const answerItems = getOutboxForRun(runId)
    .filter((i): i is SubmitAnswerOutboxItem => i.type === 'submit_answer')
    .sort((a, b) => a.questionIndex - b.questionIndex);

  for (const item of answerItems) {
    if (item.questionIndex < serverIndex) {
      removeOutboxItem(item.id);
      skippedCount += 1;
      continue;
    }

    const res = await transport.submitAnswer({
      runId: item.runId,
      expectedIndex: item.questionIndex,
      wordId: item.wordId,
      submittedValue: item.submittedValue,
      usedHint: item.usedHint,
      usedNearMiss: item.usedNearMiss,
      usedAltReading: item.usedAltReading,
      timedOut: item.timedOut,
      clientAnswerId: item.clientAnswerId,
    });

    if (!res.ok || !res.data) {
      return {
        status:
          res.error === 'auth_expired'
            ? 'auth_expired'
            : isRetryableBossError(res.error)
            ? 'paused_offline'
            : 'error',
        flushedCount,
        skippedCount,
        remainingCount: getOutboxForRun(runId).length,
        serverIndex,
        serverRun,
        shouldCreditLocalReward,
        error: res.error,
      };
    }

    const payload = res.data;
    if (payload.status === 'event_expired') {
      clearOutboxForRun(runId);
      return {
        status: 'expired',
        flushedCount,
        skippedCount,
        remainingCount: 0,
        serverIndex,
        serverRun,
        shouldCreditLocalReward: false,
      };
    }

    if (payload.status === 'ok' || payload.status === 'already_answered') {
      removeOutboxItem(item.id);
      if (payload.status === 'ok') flushedCount += 1;
      else skippedCount += 1;
      if (typeof payload.server_index === 'number') {
        serverIndex = Math.max(serverIndex, payload.server_index);
      } else {
        serverIndex = Math.max(serverIndex, item.questionIndex + 1);
      }
      continue;
    }

    if (payload.status === 'stale_state') {
      if (typeof payload.server_index === 'number') {
        serverIndex = payload.server_index;
      }
      if (item.questionIndex < serverIndex) {
        removeOutboxItem(item.id);
        skippedCount += 1;
      } else {
        // Outbox bị thiếu câu ở giữa -> dừng để UI resync từ server
        return {
          status: 'error',
          flushedCount,
          skippedCount,
          remainingCount: getOutboxForRun(runId).length,
          serverIndex,
          serverRun,
          shouldCreditLocalReward: false,
        };
      }
    }
  }

  // 2) Xả `finish_run` nếu có trong outbox
  const finishItem = getOutboxForRun(runId).find(
    (i): i is FinishRunOutboxItem => i.type === 'finish_run'
  );
  if (finishItem) {
    const res = await transport.finishRun(runId);
    if (!res.ok || !res.data) {
      return {
        status:
          res.error === 'auth_expired'
            ? 'auth_expired'
            : isRetryableBossError(res.error)
            ? 'paused_offline'
            : 'error',
        flushedCount,
        skippedCount,
        remainingCount: getOutboxForRun(runId).length,
        serverIndex,
        serverRun,
        shouldCreditLocalReward,
        error: res.error,
      };
    }
    finishResult = res.data;
    removeOutboxItem(finishItem.id);
    if (res.data.status === 'event_expired') {
      return {
        status: 'expired',
        flushedCount,
        skippedCount,
        remainingCount: getOutboxForRun(runId).length,
        serverIndex,
        serverRun,
        finishResult,
        shouldCreditLocalReward: false,
      };
    }
    flushedCount += 1;
  }

  // 3) Xả `claim_reward` nếu có trong outbox (idempotent, chống cộng XP đúp cục bộ)
  const claimItem = getOutboxForRun(runId).find(
    (i): i is ClaimRewardOutboxItem => i.type === 'claim_reward'
  );
  if (claimItem) {
    const res = await transport.claimReward(runId);
    if (!res.ok || !res.data) {
      return {
        status:
          res.error === 'auth_expired'
            ? 'auth_expired'
            : isRetryableBossError(res.error)
            ? 'paused_offline'
            : 'error',
        flushedCount,
        skippedCount,
        remainingCount: getOutboxForRun(runId).length,
        serverIndex,
        serverRun,
        finishResult,
        shouldCreditLocalReward,
        error: res.error,
      };
    }
    claimResult = res.data;
    removeOutboxItem(claimItem.id);
    flushedCount += 1;

    const existingLocalReceipt = getClaimedReceiptCode(runId);
    if (res.data.receipt?.receipt_code) {
      saveClaimedReceiptCode(runId, res.data.receipt.receipt_code);
    }
    shouldCreditLocalReward = !res.data.already_claimed && !existingLocalReceipt;
  }

  return {
    status: 'synced',
    flushedCount,
    skippedCount,
    remainingCount: getOutboxForRun(runId).length,
    serverIndex,
    serverRun,
    finishResult,
    claimResult,
    shouldCreditLocalReward,
  };
}

// ============================================================================
// Multi-Tab Sync (`BossTabSync`: BroadcastChannel + `storage` fallback)
// ============================================================================

export type BossTabSyncEventType =
  | 'RUN_STARTED'
  | 'ANSWER_COMMITTED'
  | 'RUN_FINISHED'
  | 'REWARD_CLAIMED';

export interface BossTabSyncMessage {
  type: BossTabSyncEventType;
  tabId: string;
  runId: string;
  weekKey: string;
  version: number;
  currentIndex: number;
  score?: number;
  receiptCode?: string;
  ts: number;
}

export type BossTabSyncListener = (msg: BossTabSyncMessage) => void;

/** Kiểm tra gói tin đa tab có mới hơn phiên bản cục bộ hay không */
export function shouldApplyTabSync(localVersion: number, msg: BossTabSyncMessage): boolean {
  return msg.version > localVersion;
}

export class BossTabSync {
  public readonly tabId: string;
  private readonly channelName: string;
  private readonly storageKey: string;
  private readonly listeners = new Set<BossTabSyncListener>();
  private bc: BroadcastChannel | null = null;
  private boundStorageHandler: ((e: StorageEvent) => void) | null = null;
  private closed = false;

  constructor(opts: {
    channelName?: string;
    storageKey?: string;
    tabId?: string;
    disableBroadcastChannel?: boolean;
  } = {}) {
    this.tabId = opts.tabId ?? `tab_${generateClientUuid()}`;
    this.channelName = opts.channelName ?? TAB_SYNC_CHANNEL_NAME;
    this.storageKey = opts.storageKey ?? TAB_SYNC_STORAGE_KEY;

    if (!opts.disableBroadcastChannel && typeof BroadcastChannel !== 'undefined') {
      try {
        this.bc = new BroadcastChannel(this.channelName);
        this.bc.onmessage = (ev: MessageEvent) => {
          this.handleIncoming(ev.data);
        };
      } catch {
        this.bc = null;
      }
    }

    if (!this.bc && typeof window !== 'undefined') {
      this.boundStorageHandler = (e: StorageEvent) => {
        if (e.key !== this.storageKey || !e.newValue) return;
        try {
          this.handleIncoming(JSON.parse(e.newValue));
        } catch {
          // ignore malformed storage message
        }
      };
      window.addEventListener('storage', this.boundStorageHandler);
    }
  }

  public subscribe(listener: BossTabSyncListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public post(
    event: Omit<BossTabSyncMessage, 'tabId' | 'ts'>
  ): BossTabSyncMessage {
    const msg: BossTabSyncMessage = {
      ...event,
      tabId: this.tabId,
      ts: Date.now(),
    };
    if (this.closed) return msg;

    if (this.bc) {
      try {
        this.bc.postMessage(msg);
      } catch {
        // ignore closed channel
      }
    } else if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(this.storageKey, JSON.stringify(msg));
      } catch {
        // ignore quota
      }
    }
    return msg;
  }

  public close(): void {
    if (this.closed) return;
    this.closed = true;
    if (this.bc) {
      try {
        this.bc.close();
      } catch {
        // ignore
      }
      this.bc = null;
    }
    if (this.boundStorageHandler && typeof window !== 'undefined') {
      window.removeEventListener('storage', this.boundStorageHandler);
      this.boundStorageHandler = null;
    }
    this.listeners.clear();
  }

  private handleIncoming(raw: unknown): void {
    if (this.closed || !raw || typeof raw !== 'object') return;
    const msg = raw as Partial<BossTabSyncMessage>;
    if (!msg.type || !msg.tabId || !msg.runId || typeof msg.version !== 'number') return;
    if (msg.tabId === this.tabId) return;
    this.listeners.forEach((fn) => fn(msg as BossTabSyncMessage));
  }
}
