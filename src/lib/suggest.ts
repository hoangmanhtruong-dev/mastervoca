import type { Topic } from '@/types/vocab';
import { pickDaily } from '@/lib/rng';

/** Gợi ý "học gì tiếp" cho trang Học */
export type Suggestion =
  | { kind: 'review'; count: number }
  | { kind: 'continue'; topic: Topic; done: number; total: number }
  | { kind: 'start'; topic: Topic; total: number }
  | null;

interface SuggestInput {
  topics: readonly Topic[];
  /** Ưu tiên chủ đề trong cấp độ này */
  band: Topic['band'];
  completedWordIds: readonly string[];
  /** Số từ đã đến hạn ôn */
  dueCount: number;
  lockedTopicIds: ReadonlySet<string>;
}

/**
 * Thứ tự ưu tiên: ôn từ đến hạn -> tiếp tục chủ đề dang dở (nhiều nhất trước) -> bắt đầu chủ đề chưa học đầu tiên.
 * Chủ đề bị khoá (gói Free) và chủ đề đã học xong không được gợi ý. Ưu tiên cấp độ đang chọn, hết thì tìm cấp khác.
 */
export function suggestNext({ topics, band, completedWordIds, dueCount, lockedTopicIds }: SuggestInput): Suggestion {
  if (dueCount > 0) return { kind: 'review', count: dueCount };
  const done = new Set(completedWordIds);
  const open = topics
    .filter((t) => !lockedTopicIds.has(t.id) && t.words.length > 0)
    .map((t) => ({ topic: t, done: t.words.filter((w) => done.has(w.id)).length, total: t.words.length }))
    .filter((x) => x.done < x.total);

  for (const pool of [open.filter((x) => x.topic.band === band), open]) {
    const started = pool.filter((x) => x.done > 0).sort((a, b) => b.done / b.total - a.done / a.total)[0];
    if (started) return { kind: 'continue', ...started };
    const fresh = pool[0];
    if (fresh) return { kind: 'start', topic: fresh.topic, total: fresh.total };
  }
  return null;
}

interface GameLike {
  id: string;
  access: 'free' | 'pro';
  source: 'topic' | 'learned' | 'standalone';
}

/** Game gợi ý của ngày: mỗi ngày một game chọn chủ đề, người chơi dùng được, ổn định trong cả ngày */
export function suggestGameOfDay<G extends GameLike>(games: readonly G[], isPro: boolean, ymd: string): G | undefined {
  const pool = games.filter((g) => g.source === 'topic' && (isPro || g.access === 'free'));
  return pickDaily(pool, ymd, 'game-of-day');
}
