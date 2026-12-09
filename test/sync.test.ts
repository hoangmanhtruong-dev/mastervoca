import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StorageService } from '@/services/storageService';
import {
  buildHistoryRows,
  buildStatsRow,
  buildWordRows,
  mergePulled,
  PendingScores,
  SyncService,
  type HistoryRow,
  type StatsRow,
  type SyncTransport,
  type TopicRow,
  type WordRow,
} from '@/services/syncService';
import { emptyStats, makeTopic } from './helpers';

const at = (iso: string) => vi.setSystemTime(new Date(iso));

/** Máy chủ giả mô phỏng đúng quy tắc trigger SQL: LWW theo hàng, gộp max, đóng dấu synced_at */
class FakeServer {
  words = new Map<string, WordRow>();
  stats: StatsRow | null = null;
  history = new Map<string, HistoryRow>();
  topics = new Map<string, TopicRow>();
  scores: Array<{ game: string; score: number }> = [];
  offline = false;
  calls = 0;

  private stamp = () => new Date().toISOString();
  private guard() {
    this.calls++;
    if (this.offline) throw new Error('offline');
  }

  transport: SyncTransport = {
    pullWords: async (since) => (this.guard(), [...this.words.values()].filter((r) => !since || r.synced_at! > since)),
    pullStats: async () => (this.guard(), this.stats),
    pullHistory: async (since) => (this.guard(), [...this.history.values()].filter((r) => !since || r.synced_at! > since)),
    pullTopics: async (since) => (this.guard(), [...this.topics.values()].filter((r) => !since || r.synced_at! > since)),
    pushWords: async (rows) => {
      this.guard();
      for (const r of rows) {
        const cur = this.words.get(r.word_id);
        if (cur && r.updated_at <= cur.updated_at) continue; // sync_lww
        this.words.set(r.word_id, { ...r, synced_at: this.stamp() });
      }
    },
    pushStats: async (row) => {
      this.guard();
      const cur = this.stats;
      if (!cur) {
        this.stats = { ...row, synced_at: this.stamp() };
        return;
      }
      const older = row.updated_at < cur.updated_at;
      this.stats = {
        ...row,
        xp: Math.max(cur.xp, row.xp),
        highest_combo: Math.max(cur.highest_combo, row.highest_combo),
        best_endless: Math.max(cur.best_endless, row.best_endless),
        ...(older ? { streak: cur.streak, last_active: cur.last_active, settings: cur.settings, updated_at: cur.updated_at } : {}),
        synced_at: this.stamp(),
      };
    },
    pushHistory: async (rows) => {
      this.guard();
      for (const r of rows) {
        const c = this.history.get(r.day);
        this.history.set(r.day, {
          day: r.day,
          words: Math.max(c?.words ?? 0, r.words),
          keys: Math.max(c?.keys ?? 0, r.keys),
          correct: Math.max(c?.correct ?? 0, r.correct),
          xp: Math.max(c?.xp ?? 0, r.xp),
          ms: Math.max(c?.ms ?? 0, r.ms),
          synced_at: this.stamp(),
        });
      }
    },
    pushTopics: async (rows) => {
      this.guard();
      for (const r of rows) {
        const c = this.topics.get(r.topic_id);
        if (c && r.updated_at <= c.updated_at) continue;
        this.topics.set(r.topic_id, { ...r, synced_at: this.stamp() });
      }
    },
    submitScore: async (game, score) => {
      this.guard();
      this.scores.push({ game, score });
    },
  };
}

/** Giả lập nhiều thiết bị bằng cách hoán đổi nội dung localStorage */
const devices: Record<string, Record<string, string>> = {};
let current = '';
const snapshot = () => {
  const out: Record<string, string> = {};
  for (const k of ['study_voca_stats_v1', 'study_voca_custom_topics_v1', 'study_voca_sync_v1', 'study_voca_pending_scores_v1']) {
    const v = localStorage.getItem(k);
    if (v !== null) out[k] = v;
  }
  return out;
};
const switchTo = (name: string) => {
  if (current) devices[current] = snapshot();
  localStorage.clear();
  for (const [k, v] of Object.entries(devices[name] ?? {})) localStorage.setItem(k, v);
  current = name;
};

beforeEach(() => {
  localStorage.clear();
  for (const k of Object.keys(devices)) delete devices[k];
  current = '';
  vi.useFakeTimers();
  at('2026-03-10T10:00:00Z');
});
afterEach(() => vi.useRealTimers());

describe('hàm dựng dữ liệu đẩy lên', () => {
  it('chỉ lấy từ thay đổi sau mốc, từ cũ chưa có dấu thời gian coi là mới', () => {
    const stats = emptyStats({
      completedWordIds: ['legacy', 'a'],
      mistypedWordIds: ['b'],
      srs: { a: { box: 2, due: '2026-03-12', wrong: 0, seen: 3, u: 5000 }, b: { box: 1, due: '2026-03-10', wrong: 1, seen: 1, u: 9000 } },
    });
    expect(buildWordRows(stats, 0).map((r) => r.word_id).sort()).toEqual(['a', 'b', 'legacy']);
    expect(buildWordRows(stats, 5000).map((r) => r.word_id)).toEqual(['b']);
    expect(buildWordRows(stats, 9000)).toEqual([]);
    const a = buildWordRows(stats, 0).find((r) => r.word_id === 'a')!;
    expect(a).toMatchObject({ box: 2, completed: true, mistyped: false });
    const b = buildWordRows(stats, 0).find((r) => r.word_id === 'b')!;
    expect(b).toMatchObject({ completed: false, mistyped: true });
  });

  it('chỉ đẩy 7 ngày lịch sử gần nhất và dựng dòng thống kê', () => {
    const history = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`2026-03-${String(i + 1).padStart(2, '0')}`, { words: i, keys: 0, correct: 0, xp: 0, ms: 0 }]));
    const rows = buildHistoryRows(emptyStats({ history }));
    expect(rows).toHaveLength(7);
    expect(rows[0].day).toBe('2026-03-10');
    expect(buildStatsRow(emptyStats({ xp: 50, soundEnabled: false, updatedAt: 1000 }))).toMatchObject({
      xp: 50,
      settings: { soundEnabled: false },
      updated_at: new Date(1000).toISOString(),
    });
  });
});

describe('mergePulled', () => {
  const row = (over: Partial<WordRow>): WordRow => ({
    word_id: 'w',
    box: 3,
    due: '2026-03-20',
    wrong: 0,
    seen: 4,
    completed: true,
    mistyped: false,
    updated_at: new Date(8000).toISOString(),
    ...over,
  });
  const none = { stats: null, history: [], topics: [] };

  it('bản máy chủ mới hơn thắng, cũ hơn bị bỏ qua', () => {
    const local = emptyStats({ srs: { w: { box: 1, due: '2026-03-11', wrong: 0, seen: 1, u: 5000 } }, completedWordIds: ['w'] });
    const newer = mergePulled(local, [], { ...none, words: [row({})] }).stats;
    expect(newer.srs!.w).toMatchObject({ box: 3, u: 8000 });

    const older = mergePulled(local, [], { ...none, words: [row({ updated_at: new Date(2000).toISOString(), box: 5 })] }).stats;
    expect(older.srs!.w.box).toBe(1);
  });

  it('áp dụng cờ đã thuộc / từ khó và không sửa đối tượng đầu vào', () => {
    const local = emptyStats({ mistypedWordIds: ['w'], srs: { w: { box: 1, due: '2026-03-10', wrong: 1, seen: 1, u: 1000 } } });
    const copy = JSON.parse(JSON.stringify(local));
    const out = mergePulled(local, [], { ...none, words: [row({ mistyped: false, completed: true })] }).stats;
    expect(out.mistypedWordIds).toEqual([]);
    expect(out.completedWordIds).toEqual(['w']);
    expect(local).toEqual(copy);
  });

  it('XP và kỷ lục lấy giá trị lớn; streak theo bản mới hơn', () => {
    const local = emptyStats({ xp: 100, highestCombo: 9, bestEndless: 50, streak: 2, updatedAt: 1000 });
    const server: StatsRow = {
      xp: 80,
      streak: 5,
      last_active: '2026-03-10',
      highest_combo: 12,
      best_endless: 40,
      settings: { soundEnabled: false, graphicsMode: '2d', transitionSpeed: 4 },
      updated_at: new Date(5000).toISOString(),
    };
    const out = mergePulled(local, [], { words: [], stats: server, history: [], topics: [] }).stats;
    expect(out).toMatchObject({ xp: 100, highestCombo: 12, bestEndless: 50, streak: 5, soundEnabled: false, graphicsMode: '2d', transitionSpeed: 4 });

    const stale = mergePulled(emptyStats({ streak: 9, updatedAt: 9000, soundEnabled: true }), [], {
      words: [],
      stats: server,
      history: [],
      topics: [],
    }).stats;
    expect(stale).toMatchObject({ streak: 9, soundEnabled: true });
  });

  it('gộp lịch sử theo max từng trường và thêm bộ từ còn thiếu (không trùng, bỏ bộ đã xoá)', () => {
    const local = emptyStats({ history: { '2026-03-10': { words: 5, keys: 20, correct: 10, xp: 100, ms: 1000 } } });
    const t1 = makeTopic('custom-1', '0-3.0');
    const t2 = makeTopic('custom-2', '0-3.0');
    const out = mergePulled(local, [t1], {
      words: [],
      stats: null,
      history: [{ day: '2026-03-10', words: 3, keys: 50, correct: 5, xp: 10, ms: 9000 }],
      topics: [
        { topic_id: 'custom-1', data: t1, deleted: false, updated_at: '' },
        { topic_id: 'custom-2', data: t2, deleted: false, updated_at: '' },
        { topic_id: 'custom-3', data: makeTopic('custom-3', '0-3.0'), deleted: true, updated_at: '' },
      ],
    });
    expect(out.stats.history!['2026-03-10']).toEqual({ words: 5, keys: 50, correct: 10, xp: 100, ms: 9000 });
    expect(out.topics.map((t) => t.id)).toEqual(['custom-1', 'custom-2']);
  });
});

describe('SyncService.run (hai thiết bị + máy chủ giả)', () => {
  it('tiến độ từ máy A sang máy B, rồi thay đổi của B quay lại A', async () => {
    const server = new FakeServer();

    switchTo('A');
    StorageService.recordWordSuccess('w1', 0);
    StorageService.recordWordSuccess('w2', 0);
    StorageService.recordWordError('w3');
    StorageService.saveCustomTopics([makeTopic('custom-1000', '3.5-5.0')]);
    const r1 = await SyncService.run(server.transport, 'user-1');
    expect(r1.pushed).toBe(3);
    expect(server.words.size).toBe(3);
    expect(server.topics.has('custom-1000')).toBe(true);

    at('2026-03-10T11:00:00Z');
    switchTo('B');
    expect(StorageService.getStats().completedWordIds).toEqual([]);
    const r2 = await SyncService.run(server.transport, 'user-1');
    expect(r2.changedLocal).toBe(true);
    const b = StorageService.getStats();
    expect(b.completedWordIds.sort()).toEqual(['w1', 'w2']);
    expect(b.mistypedWordIds).toEqual(['w3']);
    expect(b.srs!.w1.box).toBe(1);
    expect(StorageService.getCustomTopics().map((t) => t.id)).toEqual(['custom-1000']);

    // B ôn tiếp w3 (đúng) và gỡ khỏi sổ tay
    at('2026-03-10T12:00:00Z');
    StorageService.recordWordSuccess('w3', 0);
    StorageService.removeMistypedWord('w3');
    await SyncService.run(server.transport, 'user-1');

    at('2026-03-10T13:00:00Z');
    switchTo('A');
    await SyncService.run(server.transport, 'user-1');
    const a = StorageService.getStats();
    expect(a.completedWordIds.sort()).toEqual(['w1', 'w2', 'w3']);
    expect(a.mistypedWordIds).toEqual([]);
  });

  it('thay đổi cũ hơn trên máy khác không ghi đè thay đổi mới hơn', async () => {
    const server = new FakeServer();
    switchTo('A');
    at('2026-03-10T10:00:00Z');
    StorageService.recordWordSuccess('w1', 0); // A: box 1 lúc 10:00
    switchTo('B');
    at('2026-03-10T12:00:00Z');
    StorageService.recordWordSuccess('w1', 0); // B: lúc 12:00 (box 1, seen 1)
    StorageService.recordWordError('w1'); // B: sai lúc 12:00 -> box 1, wrong 1
    await SyncService.run(server.transport, 'user-1');

    at('2026-03-10T14:00:00Z');
    switchTo('A'); // A chưa từng đồng bộ, dữ liệu w1 cũ hơn (10:00)
    await SyncService.run(server.transport, 'user-1');
    expect(server.words.get('w1')!.wrong).toBe(1); // bản mới của B còn nguyên
    expect(StorageService.getStats().srs!.w1.wrong).toBe(1); // A nhận bản mới của B
  });

  it('mất mạng: ném lỗi, không làm hỏng dữ liệu cục bộ, lần sau tự đồng bộ lại', async () => {
    const server = new FakeServer();
    switchTo('A');
    StorageService.recordWordSuccess('w1', 0);
    server.offline = true;
    await expect(SyncService.run(server.transport, 'user-1')).rejects.toThrow('offline');
    expect(StorageService.getStats().completedWordIds).toEqual(['w1']);

    server.offline = false;
    const r = await SyncService.run(server.transport, 'user-1');
    expect(r.pushed).toBe(1);
    expect(server.words.has('w1')).toBe(true);
  });

  it('lần sau chỉ đẩy phần thay đổi mới', async () => {
    const server = new FakeServer();
    switchTo('A');
    StorageService.recordWordSuccess('w1', 0);
    await SyncService.run(server.transport, 'user-1');
    at('2026-03-10T10:05:00Z');
    expect((await SyncService.run(server.transport, 'user-1')).pushed).toBe(0);
    at('2026-03-10T10:10:00Z');
    StorageService.recordWordSuccess('w2', 0);
    expect((await SyncService.run(server.transport, 'user-1')).pushed).toBe(1);
  });

  it('đổi tài khoản thì bỏ mốc đồng bộ cũ', async () => {
    const server = new FakeServer();
    switchTo('A');
    StorageService.recordWordSuccess('w1', 0);
    await SyncService.run(server.transport, 'user-1');
    const r = await SyncService.run(new FakeServer().transport, 'user-2');
    expect(r.pushed).toBe(1); // phải đẩy lại toàn bộ lên tài khoản mới
  });

  it('không chạy chồng hai lần đồng thời', async () => {
    const server = new FakeServer();
    switchTo('A');
    StorageService.recordWordSuccess('w1', 0);
    const [r1, r2] = await Promise.all([SyncService.run(server.transport, 'u'), SyncService.run(server.transport, 'u')]);
    expect([r1.pushed, r2.pushed].sort()).toEqual([0, 1]);
  });
});

describe('điểm xếp hạng chờ gửi', () => {
  it('lỗi mạng thì xếp hàng giữ điểm cao nhất, lần đồng bộ sau gửi và xoá hàng chờ', async () => {
    const server = new FakeServer();
    switchTo('A');
    server.offline = true;
    expect(await SyncService.submitScore(server.transport, 'endless', 300)).toBe(false);
    expect(await SyncService.submitScore(server.transport, 'endless', 200)).toBe(false);
    expect(PendingScores.read()).toEqual({ endless: 300 });

    server.offline = false;
    await SyncService.run(server.transport, 'user-1');
    expect(server.scores).toEqual([{ game: 'endless', score: 300 }]);
    expect(PendingScores.read()).toEqual({});
  });

  it('gửi thành công thì không để lại hàng chờ', async () => {
    const server = new FakeServer();
    switchTo('A');
    expect(await SyncService.submitScore(server.transport, 'endless', 500)).toBe(true);
    expect(PendingScores.read()).toEqual({});
  });
});
