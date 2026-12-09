import { getSupabase } from '@/lib/core/supabase';
import { isAuthFeatureEnabled } from '@/config/features';
import {
  WeeklyBossService,
  type BossServiceResult,
  type WeeklyBossStateResponse,
} from '@/services/weeklyBossService';

export type BossRealtimeState =
  | 'IDLE'
  | 'SUBSCRIBING'
  | 'CONNECTED'
  | 'PAUSED_HIDDEN'
  | 'RECONNECTING'
  | 'FALLBACK_POLLING';

export type BossScreenName = 'home' | 'community' | 'fight' | 'review' | 'rank' | 'history' | 'other';

export interface EnergyPulsePayload {
  weekKey: string;
  totalEnergy: number;
  target: number;
  serverTs: string;
}

export interface EnergyUpdateEvent {
  weekKey: string;
  totalEnergy: number;
  target: number;
  source: 'broadcast' | 'optimistic' | 'server_resync';
}

export interface RealtimeChannelLike {
  on: (
    type: 'broadcast',
    filter: { event: string },
    callback: (msg: { payload?: unknown }) => void
  ) => RealtimeChannelLike;
  subscribe: (callback?: (status: string, err?: unknown) => void) => RealtimeChannelLike;
  send: (payload: {
    type: 'broadcast';
    event: string;
    payload: EnergyPulsePayload;
  }) => Promise<unknown> | unknown;
  unsubscribe?: () => Promise<unknown> | unknown;
}

export interface RealtimeClientLike {
  channel: (
    name: string,
    opts?: { config?: { broadcast?: { self?: boolean; ack?: boolean } } }
  ) => RealtimeChannelLike;
  removeChannel: (channel: RealtimeChannelLike) => Promise<unknown> | unknown;
}

export const RECONNECT_BACKOFF_MS = [2_000, 5_000, 12_000] as const;
export const DEFAULT_HIDDEN_PAUSE_MS = 30_000;
export const DEFAULT_COALESCE_MS = 10_000;
export const DEFAULT_THROTTLE_MS = 2_000;
export const DEFAULT_FALLBACK_POLL_MS = 20_000;
export const DEFAULT_UPGRADE_RETRY_MS = 5 * 60 * 1000;
export const DEFAULT_MAX_JUMP_DELTA = 50;
export const DEFAULT_MAX_FAILURES = 3;

export interface WeeklyBossRealtimeOptions {
  client?: RealtimeClientLike | null;
  fetchState?: () => Promise<BossServiceResult<WeeklyBossStateResponse>>;
  onEnergyUpdate?: (update: EnergyUpdateEvent) => void;
  onStateChange?: (state: BossRealtimeState) => void;
  jitterFn?: () => number;
  nowFn?: () => number;
  isOnlineFn?: () => boolean;
  isHiddenFn?: () => boolean;
  hiddenPauseMs?: number;
  coalesceMs?: number;
  throttleMs?: number;
  fallbackPollMs?: number;
  upgradeRetryMs?: number;
  maxJumpDelta?: number;
  maxFailures?: number;
}

function isEligibleScreen(screen: BossScreenName): boolean {
  return screen === 'home' || screen === 'community';
}

/**
 * State machine quản lý kênh Realtime Broadcast `boss:community:{weekKey}` có kiểm soát:
 * - Chỉ subscribe khi đang ở màn `home` / `community` & online.
 * - Đóng ngay khi sang `fight`, `review`, `rank`, `history` hoặc unmount.
 * - `visibilitychange`: ẩn > 30s đóng kênh (`PAUSED_HIDDEN`), quay lại resync 1 lần & nối lại.
 * - Coalesce 10s (+ jitter 0..2s), monotonic merge, chặn delta nhảy vọt > 50 (gọi resync DB).
 * - Hạ cấp `FALLBACK_POLLING` 20s sau 3 lỗi backoff (`2s -> 5s -> 12s`) và thử nâng cấp lại sau 5 phút.
 */
export class WeeklyBossRealtimeController {
  private state: BossRealtimeState = 'IDLE';
  private weekKey: string | null = null;
  private screen: BossScreenName = 'other';
  private channel: RealtimeChannelLike | null = null;
  private intentionalClose = false;
  private destroyed = false;

  private localEnergy = 0;
  private targetEnergy = 1000;
  private lastPulseReceivedAt = 0;
  private lastEmitAt = 0;
  private pendingEmitEnergy: number | null = null;
  private failureCount = 0;

  private hiddenPauseTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private fallbackPollTimer: ReturnType<typeof setInterval> | null = null;
  private upgradeTimer: ReturnType<typeof setTimeout> | null = null;
  private throttleTimer: ReturnType<typeof setTimeout> | null = null;

  private readonly clientOverride?: RealtimeClientLike | null;
  private readonly fetchState: () => Promise<BossServiceResult<WeeklyBossStateResponse>>;
  private readonly onEnergyUpdate?: (update: EnergyUpdateEvent) => void;
  private readonly onStateChange?: (state: BossRealtimeState) => void;
  private readonly jitterFn: () => number;
  private readonly nowFn: () => number;
  private readonly isOnlineFn: () => boolean;
  private readonly isHiddenFn: () => boolean;
  private readonly hiddenPauseMs: number;
  private readonly coalesceMs: number;
  private readonly throttleMs: number;
  private readonly fallbackPollMs: number;
  private readonly upgradeRetryMs: number;
  private readonly maxJumpDelta: number;
  private readonly maxFailures: number;

  private boundVisibilityHandler: (() => void) | null = null;
  private boundOnlineHandler: (() => void) | null = null;
  private boundOfflineHandler: (() => void) | null = null;

  constructor(opts: WeeklyBossRealtimeOptions = {}) {
    this.clientOverride = opts.client;
    this.fetchState = opts.fetchState ?? (() => WeeklyBossService.getState());
    this.onEnergyUpdate = opts.onEnergyUpdate;
    this.onStateChange = opts.onStateChange;
    this.jitterFn = opts.jitterFn ?? (() => Math.floor(Math.random() * 2000));
    this.nowFn = opts.nowFn ?? (() => Date.now());
    this.isOnlineFn =
      opts.isOnlineFn ??
      (() => (typeof navigator === 'undefined' ? true : navigator.onLine !== false));
    this.isHiddenFn =
      opts.isHiddenFn ??
      (() => (typeof document === 'undefined' ? false : document.hidden === true));
    this.hiddenPauseMs = opts.hiddenPauseMs ?? DEFAULT_HIDDEN_PAUSE_MS;
    this.coalesceMs = opts.coalesceMs ?? DEFAULT_COALESCE_MS;
    this.throttleMs = opts.throttleMs ?? DEFAULT_THROTTLE_MS;
    this.fallbackPollMs = opts.fallbackPollMs ?? DEFAULT_FALLBACK_POLL_MS;
    this.upgradeRetryMs = opts.upgradeRetryMs ?? DEFAULT_UPGRADE_RETRY_MS;
    this.maxJumpDelta = opts.maxJumpDelta ?? DEFAULT_MAX_JUMP_DELTA;
    this.maxFailures = opts.maxFailures ?? DEFAULT_MAX_FAILURES;

    this.attachDomListeners();
  }

  public getState(): BossRealtimeState {
    return this.state;
  }

  public getLocalEnergy(): number {
    return this.localEnergy;
  }

  public getTargetEnergy(): number {
    return this.targetEnergy;
  }

  public getFailureCount(): number {
    return this.failureCount;
  }

  /** Đồng bộ giá trị khởi tạo từ `get_weekly_boss_state` */
  public seedFromServer(weekKey: string, totalEnergy: number, target: number): void {
    const weekChanged = this.weekKey !== weekKey;
    this.weekKey = weekKey;
    this.targetEnergy = target;
    this.localEnergy = weekChanged ? totalEnergy : Math.max(this.localEnergy, totalEnergy);
  }

  /**
   * Cập nhật màn hình hiện tại và `weekKey`.
   * Tự động mở/đóng kênh theo đúng state machine.
   */
  public setContext(screen: BossScreenName, weekKey: string | null): void {
    if (this.destroyed) return;
    const prevWeek = this.weekKey;
    this.screen = screen;
    this.weekKey = weekKey;

    if (!isEligibleScreen(screen) || !weekKey || !this.isOnlineFn()) {
      this.teardownToIdle();
      return;
    }

    if (this.isHiddenFn()) {
      this.closeChannelOnly();
      this.clearAllTimers();
      this.setState('PAUSED_HIDDEN');
      return;
    }

    // Nếu đổi tuần hoặc đang IDLE thì mở kết nối mới
    if (prevWeek !== weekKey || this.state === 'IDLE') {
      this.failureCount = 0;
      this.subscribeNow();
    }
  }

  /**
   * Gọi sau `finish_boss_run` thành công (`contribution_status === 'contributed'`):
   * - Tăng optimistic +1 ngay lập tức trên UI.
   * - Chỉ phát Broadcast `energy_pulse` nếu đã quá 10s (+ jitter 0..2s) kể từ lần nhận/phát gần nhất.
   */
  public publishContribution(
    serverTotalEnergy: number,
    target: number = this.targetEnergy,
    serverTs: string = new Date(this.nowFn()).toISOString()
  ): boolean {
    if (!this.weekKey) return false;
    const optimistic = Math.max(this.localEnergy + 1, serverTotalEnergy);
    this.localEnergy = optimistic;
    this.targetEnergy = target;
    this.lastEmitAt = this.nowFn();
    this.onEnergyUpdate?.({
      weekKey: this.weekKey,
      totalEnergy: optimistic,
      target,
      source: 'optimistic',
    });

    const now = this.nowFn();
    const threshold = this.coalesceMs + Math.max(0, this.jitterFn());
    const elapsed = this.lastPulseReceivedAt === 0 ? Infinity : now - this.lastPulseReceivedAt;

    if (elapsed < threshold) {
      return false;
    }

    if (this.channel && this.state === 'CONNECTED') {
      this.lastPulseReceivedAt = now;
      this.channel.send({
        type: 'broadcast',
        event: 'energy_pulse',
        payload: {
          weekKey: this.weekKey,
          totalEnergy: optimistic,
          target,
          serverTs,
        },
      });
      return true;
    }

    return false;
  }

  /** Xử lý sự kiện ẩn/hiện tab (gọi tự động qua document listener hoặc gọi trực tiếp trong test) */
  public handleVisibilityChange(hidden: boolean = this.isHiddenFn()): void {
    if (this.destroyed) return;
    if (!isEligibleScreen(this.screen) || !this.weekKey) return;

    if (hidden) {
      if (
        this.state === 'CONNECTED' ||
        this.state === 'SUBSCRIBING' ||
        this.state === 'RECONNECTING'
      ) {
        this.clearHiddenPauseTimer();
        this.hiddenPauseTimer = setTimeout(() => {
          this.hiddenPauseTimer = null;
          if (this.destroyed || !this.isHiddenFn()) return;
          this.closeChannelOnly();
          this.clearReconnectTimer();
          this.setState('PAUSED_HIDDEN');
        }, this.hiddenPauseMs);
      }
      return;
    }

    // Tab quay lại visible
    this.clearHiddenPauseTimer();
    if (this.state === 'PAUSED_HIDDEN') {
      void this.resyncFromServer();
      if (this.isOnlineFn()) {
        this.failureCount = 0;
        this.subscribeNow();
      }
    }
  }

  /** Xử lý online/offline */
  public handleNetworkChange(online: boolean): void {
    if (this.destroyed) return;
    if (!online) {
      this.teardownToIdle();
      return;
    }
    if (isEligibleScreen(this.screen) && this.weekKey && !this.isHiddenFn()) {
      this.failureCount = 0;
      void this.resyncFromServer();
      this.subscribeNow();
    }
  }

  /** Gọi 1 lần `get_weekly_boss_state` để xác thực lại tổng năng lượng từ PostgreSQL */
  public async resyncFromServer(): Promise<void> {
    if (this.destroyed || !this.isOnlineFn()) return;
    try {
      const res = await this.fetchState();
      if (!res.ok || !res.data || this.destroyed) return;
      const serverWeek = res.data.event.week_key;
      const serverTotal = res.data.community.total_energy;
      const serverTarget = res.data.community.target;

      if (this.weekKey && serverWeek !== this.weekKey) {
        this.weekKey = serverWeek;
        this.localEnergy = serverTotal;
      } else {
        this.weekKey = serverWeek;
        this.localEnergy = Math.max(this.localEnergy, serverTotal);
      }
      this.targetEnergy = serverTarget;
      this.lastEmitAt = this.nowFn();
      this.onEnergyUpdate?.({
        weekKey: serverWeek,
        totalEnergy: this.localEnergy,
        target: serverTarget,
        source: 'server_resync',
      });
    } catch {
      // Giữ trạng thái hiện tại, không ném lỗi ra UI
    }
  }

  public destroy(): void {
    this.destroyed = true;
    this.detachDomListeners();
    this.teardownToIdle();
  }

  // --------------------------------------------------------------------------
  // Internal State Machine Methods
  // --------------------------------------------------------------------------

  private resolveClient(): RealtimeClientLike | null {
    if (this.clientOverride !== undefined) return this.clientOverride;
    return getSupabase() as unknown as RealtimeClientLike | null;
  }

  private setState(next: BossRealtimeState): void {
    if (this.state === next) return;
    this.state = next;
    this.onStateChange?.(next);
  }

  private subscribeNow(): void {
    if (!isAuthFeatureEnabled() || this.destroyed || !this.weekKey || !isEligibleScreen(this.screen)) return;
    const client = this.resolveClient();
    if (!client) {
      this.enterFallbackPolling();
      return;
    }

    this.closeChannelOnly();
    this.clearReconnectTimer();
    this.clearFallbackTimers();
    this.setState('SUBSCRIBING');

    const channelName = `boss:community:${this.weekKey}`;
    const ch = client.channel(channelName, {
      config: {
        broadcast: { self: false, ack: false },
      },
    });
    this.channel = ch;

    ch.on('broadcast', { event: 'energy_pulse' }, (msg) => {
      this.handleIncomingPulse(msg?.payload as Partial<EnergyPulsePayload> | undefined);
    });

    ch.subscribe((status) => {
      if (this.destroyed || this.channel !== ch) return;
      if (status === 'SUBSCRIBED') {
        this.failureCount = 0;
        this.setState('CONNECTED');
        return;
      }
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        if (this.intentionalClose) return;
        this.handleChannelFailure();
      }
    });
  }

  private handleIncomingPulse(payload?: Partial<EnergyPulsePayload>): void {
    if (this.destroyed || !payload || !this.weekKey) return;
    if (payload.weekKey !== this.weekKey) return;
    if (typeof payload.totalEnergy !== 'number' || !Number.isFinite(payload.totalEnergy)) return;

    const now = this.nowFn();
    this.lastPulseReceivedAt = now;

    // Chặn gói Broadcast giả mạo nhảy vọt > 50 đơn vị -> gọi 1 lần get_weekly_boss_state xác thực từ DB
    if (payload.totalEnergy - this.localEnergy > this.maxJumpDelta) {
      void this.resyncFromServer();
      return;
    }

    // Monotonic merge
    const nextEnergy = Math.max(this.localEnergy, payload.totalEnergy);
    const nextTarget =
      typeof payload.target === 'number' && payload.target > 0 ? payload.target : this.targetEnergy;

    if (nextEnergy === this.localEnergy && nextTarget === this.targetEnergy) return;

    this.targetEnergy = nextTarget;
    this.scheduleThrottledEmit(nextEnergy);
  }

  private scheduleThrottledEmit(nextEnergy: number): void {
    const now = this.nowFn();
    const elapsed = this.lastEmitAt === 0 ? Infinity : now - this.lastEmitAt;

    if (elapsed >= this.throttleMs && this.throttleTimer === null) {
      this.localEnergy = Math.max(this.localEnergy, nextEnergy);
      this.lastEmitAt = now;
      if (this.weekKey) {
        this.onEnergyUpdate?.({
          weekKey: this.weekKey,
          totalEnergy: this.localEnergy,
          target: this.targetEnergy,
          source: 'broadcast',
        });
      }
      return;
    }

    this.pendingEmitEnergy =
      this.pendingEmitEnergy === null ? nextEnergy : Math.max(this.pendingEmitEnergy, nextEnergy);

    if (this.throttleTimer === null) {
      const waitMs = Math.max(0, this.throttleMs - elapsed);
      this.throttleTimer = setTimeout(() => {
        this.throttleTimer = null;
        if (this.destroyed || this.pendingEmitEnergy === null || !this.weekKey) return;
        const energyToEmit = Math.max(this.localEnergy, this.pendingEmitEnergy);
        this.pendingEmitEnergy = null;
        this.localEnergy = energyToEmit;
        this.lastEmitAt = this.nowFn();
        this.onEnergyUpdate?.({
          weekKey: this.weekKey,
          totalEnergy: energyToEmit,
          target: this.targetEnergy,
          source: 'broadcast',
        });
      }, waitMs);
    }
  }

  private handleChannelFailure(): void {
    this.closeChannelOnly();
    this.failureCount += 1;

    if (this.failureCount >= this.maxFailures) {
      this.enterFallbackPolling();
      return;
    }

    this.setState('RECONNECTING');
    const delayMs =
      RECONNECT_BACKOFF_MS[Math.min(this.failureCount - 1, RECONNECT_BACKOFF_MS.length - 1)];
    this.clearReconnectTimer();
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.destroyed || !isEligibleScreen(this.screen) || !this.weekKey) return;
      if (this.isHiddenFn() || !this.isOnlineFn()) return;
      this.subscribeNow();
    }, delayMs);
  }

  private enterFallbackPolling(): void {
    this.closeChannelOnly();
    this.clearReconnectTimer();
    this.clearFallbackTimers();
    this.setState('FALLBACK_POLLING');

    this.fallbackPollTimer = setInterval(() => {
      if (this.destroyed || !isEligibleScreen(this.screen)) return;
      if (this.isHiddenFn() || !this.isOnlineFn()) return;
      void this.resyncFromServer();
    }, this.fallbackPollMs);

    // Thử nâng cấp lại lên Realtime Broadcast sau 5 phút
    this.upgradeTimer = setTimeout(() => {
      this.upgradeTimer = null;
      if (this.destroyed || !isEligibleScreen(this.screen) || !this.weekKey) return;
      if (this.isHiddenFn() || !this.isOnlineFn()) return;
      this.failureCount = 0;
      this.subscribeNow();
    }, this.upgradeRetryMs);
  }

  private closeChannelOnly(): void {
    const ch = this.channel;
    if (!ch) return;
    this.channel = null;
    this.intentionalClose = true;
    try {
      const client = this.resolveClient();
      if (client) {
        void client.removeChannel(ch);
      } else {
        void ch.unsubscribe?.();
      }
    } finally {
      this.intentionalClose = false;
    }
  }

  private teardownToIdle(): void {
    this.closeChannelOnly();
    this.clearAllTimers();
    this.failureCount = 0;
    this.setState('IDLE');
  }

  private clearHiddenPauseTimer(): void {
    if (this.hiddenPauseTimer !== null) {
      clearTimeout(this.hiddenPauseTimer);
      this.hiddenPauseTimer = null;
    }
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private clearFallbackTimers(): void {
    if (this.fallbackPollTimer !== null) {
      clearInterval(this.fallbackPollTimer);
      this.fallbackPollTimer = null;
    }
    if (this.upgradeTimer !== null) {
      clearTimeout(this.upgradeTimer);
      this.upgradeTimer = null;
    }
  }

  private clearThrottleTimer(): void {
    if (this.throttleTimer !== null) {
      clearTimeout(this.throttleTimer);
      this.throttleTimer = null;
    }
    this.pendingEmitEnergy = null;
  }

  private clearAllTimers(): void {
    this.clearHiddenPauseTimer();
    this.clearReconnectTimer();
    this.clearFallbackTimers();
    this.clearThrottleTimer();
  }

  private attachDomListeners(): void {
    if (typeof document !== 'undefined') {
      this.boundVisibilityHandler = () => this.handleVisibilityChange(this.isHiddenFn());
      document.addEventListener('visibilitychange', this.boundVisibilityHandler);
    }
    if (typeof window !== 'undefined') {
      this.boundOnlineHandler = () => this.handleNetworkChange(true);
      this.boundOfflineHandler = () => this.handleNetworkChange(false);
      window.addEventListener('online', this.boundOnlineHandler);
      window.addEventListener('offline', this.boundOfflineHandler);
    }
  }

  private detachDomListeners(): void {
    if (typeof document !== 'undefined' && this.boundVisibilityHandler) {
      document.removeEventListener('visibilitychange', this.boundVisibilityHandler);
      this.boundVisibilityHandler = null;
    }
    if (typeof window !== 'undefined') {
      if (this.boundOnlineHandler) {
        window.removeEventListener('online', this.boundOnlineHandler);
        this.boundOnlineHandler = null;
      }
      if (this.boundOfflineHandler) {
        window.removeEventListener('offline', this.boundOfflineHandler);
        this.boundOfflineHandler = null;
      }
    }
  }
}
