import { DayHistory, SrsEntry, Topic, UserStats } from '@/types/vocab';
import { StorageService } from '@/services/storageService';
import { isDailyGoal, isSpeechRate } from '@/lib/core/prefs';
import { sanitizeGoal } from '@/lib/learning/roadmap';

/**
 * Đồng bộ local-first: kéo thay đổi từ máy chủ, gộp vào dữ liệu cục bộ, rồi đẩy thay đổi cục bộ lên.
 * Quy tắc xung đột (khớp trigger SQL trong supabase/migrations):
 *  - Từng từ (word_progress): bản ghi có dấu thời gian mới hơn thắng.
 *  - XP, combo cao nhất, kỷ lục: lấy giá trị lớn hơn (chỉ tăng).
 *  - Lịch sử theo ngày: lấy giá trị lớn hơn của từng trường.
 *  - Streak, ngày hoạt động, cài đặt: theo bản mới hơn.
 *  - Bộ từ tùy chỉnh: thêm các bộ còn thiếu.
 */

export interface WordRow {
  word_id: string;
  box: number;
  due: string | null;
  wrong: number;
  seen: number;
  completed: boolean;
  mistyped: boolean;
  updated_at: string;
  synced_at?: string;
}
export interface StatsRow {
  xp: number;
  streak: number;
  last_active: string | null;
  highest_combo: number;
  best_endless: number;
  settings: Record<string, unknown>;
  updated_at: string;
  synced_at?: string;
}
export interface HistoryRow {
  day: string;
  words: number;
  keys: number;
  correct: number;
  xp: number;
  ms: number;
  synced_at?: string;
}
export interface TopicRow {
  topic_id: string;
  data: Topic;
  deleted: boolean;
  updated_at: string;
  synced_at?: string;
}

/** Cầu nối tới máy chủ (Supabase thật hoặc bản giả trong test) */
export interface SyncTransport {
  pullWords(sinceIso: string | null): Promise<WordRow[]>;
  pullStats(): Promise<StatsRow | null>;
  pullHistory(sinceIso: string | null): Promise<HistoryRow[]>;
  pullTopics(sinceIso: string | null): Promise<TopicRow[]>;
  pushWords(rows: WordRow[]): Promise<void>;
  pushStats(row: StatsRow): Promise<void>;
  pushHistory(rows: HistoryRow[]): Promise<void>;
  pushTopics(rows: TopicRow[]): Promise<void>;
  submitScore(game: string, score: number): Promise<void>;
}

export interface SyncMeta {
  userId: string;
  lastPushMs: number;
  lastPullIso: string | null;
}

export type SyncStatus = 'idle' | 'syncing' | 'ok' | 'error' | 'offline';

const META_KEY = 'study_voca_sync_v1';
const PENDING_KEY = 'study_voca_pending_scores_v1';
const HISTORY_PUSH_DAYS = 7;

const toIso = (ms: number) => new Date(ms).toISOString();
const toMs = (iso: string) => new Date(iso).getTime();

// ---------------------------------------------------------------- hàm thuần (dễ test)

/** Các hàng word_progress đã thay đổi sau `sinceMs`. Dữ liệu cũ chưa có dấu thời gian coi như mới (1ms). */
export function buildWordRows(stats: UserStats, sinceMs: number): WordRow[] {
  const srs = stats.srs ?? {};
  const completed = new Set(stats.completedWordIds);
  const mistyped = new Set(stats.mistypedWordIds);
  const ids = new Set([...Object.keys(srs), ...completed, ...mistyped]);
  const today = StorageService.getToday();
  const rows: WordRow[] = [];
  for (const id of ids) {
    const e = srs[id];
    const ts = e?.u ?? 1;
    if (ts <= sinceMs) continue;
    rows.push({
      word_id: id,
      box: e?.box ?? 0,
      due: e?.due ?? today,
      wrong: e?.wrong ?? 0,
      seen: e?.seen ?? 0,
      completed: completed.has(id),
      mistyped: mistyped.has(id),
      updated_at: toIso(ts),
    });
  }
  return rows;
}

export function buildStatsRow(stats: UserStats): StatsRow {
  return {
    xp: stats.xp,
    streak: stats.streak,
    last_active: stats.lastActiveDate || null,
    highest_combo: stats.highestCombo,
    best_endless: stats.bestEndless ?? 0,
    settings: {
      soundEnabled: stats.soundEnabled,
      transitionSpeed: stats.transitionSpeed ?? 2,
      graphicsMode: stats.graphicsMode ?? '3d',
      ...(stats.dailyGoal !== undefined ? { dailyGoal: stats.dailyGoal } : {}),
      ...(stats.voiceAccent ? { voiceAccent: stats.voiceAccent } : {}),
      ...(stats.speechRate !== undefined ? { speechRate: stats.speechRate } : {}),
      ...(stats.autoSpeak !== undefined ? { autoSpeak: stats.autoSpeak } : {}),
      ...(stats.reduceMotion !== undefined ? { reduceMotion: stats.reduceMotion } : {}),
      ...(stats.graphicsQuality ? { graphicsQuality: stats.graphicsQuality } : {}),
      ...(stats.goal ? { goal: stats.goal } : {}),
    },
    updated_at: toIso(stats.updatedAt ?? Date.now()),
  };
}

export function buildHistoryRows(stats: UserStats, days = HISTORY_PUSH_DAYS): HistoryRow[] {
  const entries = Object.entries(stats.history ?? {}).sort(([a], [b]) => (a < b ? 1 : -1)).slice(0, days);
  return entries.map(([day, h]) => ({ day, words: h.words, keys: h.keys, correct: h.correct, xp: h.xp, ms: h.ms }));
}

export interface PulledData {
  words: WordRow[];
  stats: StatsRow | null;
  history: HistoryRow[];
  topics: TopicRow[];
}

/** Gộp dữ liệu máy chủ vào bản cục bộ. Không sửa đối tượng đầu vào. */
export function mergePulled(local: UserStats, localTopics: Topic[], pulled: PulledData): { stats: UserStats; topics: Topic[] } {
  const stats: UserStats = structuredClone(local);
  stats.srs ??= {};
  stats.history ??= {};
  const completed = new Set(stats.completedWordIds);
  const mistyped = new Set(stats.mistypedWordIds);

  for (const r of pulled.words) {
    const serverMs = toMs(r.updated_at);
    const mine = stats.srs[r.word_id];
    const localMs = mine?.u ?? (completed.has(r.word_id) || mistyped.has(r.word_id) || mine ? 1 : 0);
    if (serverMs <= localMs) continue;
    const entry: SrsEntry = { box: r.box, due: r.due ?? StorageService.getToday(), wrong: r.wrong, seen: r.seen, u: serverMs };
    stats.srs[r.word_id] = entry;
    if (r.completed) completed.add(r.word_id);
    else completed.delete(r.word_id);
    if (r.mistyped) mistyped.add(r.word_id);
    else mistyped.delete(r.word_id);
  }
  stats.completedWordIds = [...completed];
  stats.mistypedWordIds = [...mistyped];

  const s = pulled.stats;
  if (s) {
    stats.xp = Math.max(stats.xp, s.xp);
    stats.highestCombo = Math.max(stats.highestCombo, s.highest_combo);
    stats.bestEndless = Math.max(stats.bestEndless ?? 0, s.best_endless);
    if (toMs(s.updated_at) > (local.updatedAt ?? 0)) {
      stats.streak = s.streak;
      if (s.last_active) stats.lastActiveDate = s.last_active;
      const st = s.settings as Partial<Pick<UserStats, 'soundEnabled' | 'transitionSpeed' | 'graphicsMode' | 'dailyGoal' | 'voiceAccent' | 'speechRate' | 'autoSpeak' | 'reduceMotion' | 'graphicsQuality'>>;
      if (typeof st.soundEnabled === 'boolean') stats.soundEnabled = st.soundEnabled;
      if (st.transitionSpeed === 0.5 || st.transitionSpeed === 2 || st.transitionSpeed === 4) stats.transitionSpeed = st.transitionSpeed;
      if (st.graphicsMode === '2d' || st.graphicsMode === '3d') stats.graphicsMode = st.graphicsMode;
      if (typeof st.dailyGoal === 'number' && isDailyGoal(st.dailyGoal)) stats.dailyGoal = st.dailyGoal;
      if (st.voiceAccent === 'en-US' || st.voiceAccent === 'en-GB') stats.voiceAccent = st.voiceAccent;
      if (typeof st.speechRate === 'number' && isSpeechRate(st.speechRate)) stats.speechRate = st.speechRate;
      if (typeof st.autoSpeak === 'boolean') stats.autoSpeak = st.autoSpeak;
      if (typeof st.reduceMotion === 'boolean') stats.reduceMotion = st.reduceMotion;
      if (st.graphicsQuality === 'auto' || st.graphicsQuality === 'high' || st.graphicsQuality === 'eco') stats.graphicsQuality = st.graphicsQuality;
      const goal = sanitizeGoal((s.settings as { goal?: unknown }).goal);
      if (goal) stats.goal = goal;
      stats.updatedAt = toMs(s.updated_at);
    }
  }

  for (const h of pulled.history) {
    const cur: DayHistory = stats.history[h.day] ?? { words: 0, keys: 0, correct: 0, xp: 0, ms: 0 };
    stats.history[h.day] = {
      words: Math.max(cur.words, h.words),
      keys: Math.max(cur.keys, h.keys),
      correct: Math.max(cur.correct, h.correct),
      xp: Math.max(cur.xp, h.xp),
      ms: Math.max(cur.ms, h.ms),
    };
  }

  const have = new Set(localTopics.map((t) => t.id));
  const topics = [...localTopics];
  for (const t of pulled.topics) {
    if (!t.deleted && t.data && !have.has(t.topic_id)) {
      topics.push(t.data);
      have.add(t.topic_id);
    }
  }
  return { stats, topics };
}

/** Dấu thời gian tạo bộ từ tùy chỉnh, lấy từ id dạng custom-<epoch> (mặc định: hiện tại) */
const topicTimestamp = (t: Topic): number => {
  const n = Number(t.id.replace(/^custom-/, ''));
  return Number.isFinite(n) && n > 0 ? n : Date.now();
};

// ---------------------------------------------------------------- điểm chờ gửi (offline)

export const PendingScores = {
  read(): Record<string, number> {
    try {
      const v = JSON.parse(localStorage.getItem(PENDING_KEY) ?? '{}');
      return v && typeof v === 'object' ? v : {};
    } catch {
      return {};
    }
  },
  add(game: string, score: number) {
    const cur = this.read();
    cur[game] = Math.max(cur[game] ?? 0, score);
    localStorage.setItem(PENDING_KEY, JSON.stringify(cur));
  },
  clear(game: string) {
    const cur = this.read();
    delete cur[game];
    localStorage.setItem(PENDING_KEY, JSON.stringify(cur));
  },
};

// ---------------------------------------------------------------- điều phối

const readMeta = (userId: string): SyncMeta => {
  try {
    const m = JSON.parse(localStorage.getItem(META_KEY) ?? 'null') as SyncMeta | null;
    if (m && m.userId === userId) return m;
  } catch {
    // ignore
  }
  return { userId, lastPushMs: 0, lastPullIso: null };
};
const writeMeta = (m: SyncMeta) => localStorage.setItem(META_KEY, JSON.stringify(m));

const maxIso = (rows: { synced_at?: string }[], prev: string | null): string | null => {
  let best = prev;
  for (const r of rows) if (r.synced_at && (!best || r.synced_at > best)) best = r.synced_at;
  return best;
};

export interface SyncResult {
  pulled: number;
  pushed: number;
  /** true khi dữ liệu cục bộ bị thay đổi bởi bản kéo về (cần nạp lại giao diện) */
  changedLocal: boolean;
}

export class SyncService {
  private static running = false;

  /** Gửi điểm lên bảng xếp hạng; lỗi mạng thì xếp hàng gửi lại ở lần đồng bộ sau */
  public static async submitScore(transport: SyncTransport, game: string, score: number): Promise<boolean> {
    try {
      await transport.submitScore(game, score);
      PendingScores.clear(game);
      return true;
    } catch {
      PendingScores.add(game, score);
      return false;
    }
  }

  public static async run(transport: SyncTransport, userId: string): Promise<SyncResult> {
    if (this.running) return { pulled: 0, pushed: 0, changedLocal: false };
    this.running = true;
    try {
      const meta = readMeta(userId);
      const startedMs = Date.now();

      // 1) Kéo
      const [words, stats, history, topics] = await Promise.all([
        transport.pullWords(meta.lastPullIso),
        transport.pullStats(),
        transport.pullHistory(meta.lastPullIso),
        transport.pullTopics(meta.lastPullIso),
      ]);

      // 2) Gộp
      const before = StorageService.getStats();
      const merged = mergePulled(before, StorageService.getCustomTopics(), { words, stats, history, topics });
      const changedLocal = JSON.stringify(merged.stats) !== JSON.stringify(before) || merged.topics.length !== StorageService.getCustomTopics().length;
      if (changedLocal) {
        StorageService.saveStats(merged.stats, { touch: false });
        StorageService.saveCustomTopics(merged.topics);
      }

      // 3) Đẩy
      const local = StorageService.getStats();
      const wordRows = buildWordRows(local, meta.lastPushMs);
      const topicRows: TopicRow[] = StorageService.getCustomTopics().map((t) => ({
        topic_id: t.id,
        data: t,
        deleted: false,
        updated_at: toIso(topicTimestamp(t)),
      }));
      await transport.pushStats(buildStatsRow(local));
      if (wordRows.length) await transport.pushWords(wordRows);
      const historyRows = buildHistoryRows(local);
      if (historyRows.length) await transport.pushHistory(historyRows);
      if (topicRows.length) await transport.pushTopics(topicRows);

      // 4) Điểm đang chờ
      for (const [game, score] of Object.entries(PendingScores.read())) {
        await this.submitScore(transport, game, score);
      }

      writeMeta({ userId, lastPushMs: startedMs, lastPullIso: maxIso([...words, ...history, ...topics], meta.lastPullIso) });
      return { pulled: words.length + history.length + topics.length, pushed: wordRows.length, changedLocal };
    } finally {
      this.running = false;
    }
  }

  public static resetMeta() {
    try {
      localStorage.removeItem(META_KEY);
    } catch {
      // ignore
    }
  }
}
