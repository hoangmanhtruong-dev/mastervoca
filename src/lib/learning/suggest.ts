import type { Topic } from '@/types/vocab';
import { pickDaily } from '@/lib/core/rng';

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

/** Kết quả chọn bài thống nhất cho trang Home (thẻ chính + Buổi học hôm nay dùng chung một chủ đề) */
export interface HomeRecommendation {
  /** Hành động nổi bật duy nhất trên thẻ xanh chính */
  primary: Suggestion;
  /** Chủ đề học tiếp thống nhất (từ lộ trình nếu đã đặt mục tiêu, ngược lại từ suggestNext) */
  topic: { kind: 'continue' | 'start'; topic: Topic; done: number; total: number } | null;
}

export function resolveHomeRecommendation(input: SuggestInput & { roadmapTopic?: Topic | null }): HomeRecommendation {
  const { topics, band, completedWordIds, dueCount, lockedTopicIds, roadmapTopic } = input;
  const doneSet = new Set(completedWordIds);

  let nextTopic: HomeRecommendation['topic'] = null;
  if (roadmapTopic && !lockedTopicIds.has(roadmapTopic.id) && roadmapTopic.words.length > 0) {
    const done = roadmapTopic.words.filter((w) => doneSet.has(w.id)).length;
    const total = roadmapTopic.words.length;
    if (done < total) {
      nextTopic = { kind: done > 0 ? 'continue' : 'start', topic: roadmapTopic, done, total };
    }
  }

  if (!nextTopic) {
    const fallback = suggestNext({ topics, band, completedWordIds, dueCount: 0, lockedTopicIds });
    if (fallback && fallback.kind === 'continue') {
      nextTopic = { kind: 'continue', topic: fallback.topic, done: fallback.done, total: fallback.total };
    } else if (fallback && fallback.kind === 'start') {
      nextTopic = { kind: 'start', topic: fallback.topic, done: 0, total: fallback.total };
    }
  }

  // Khi vừa có bài đang học dở vừa có từ đến hạn: ưu tiên bài đang học dở lên thẻ chính, đặt ôn tập ở Buổi học hôm nay
  let primary: Suggestion;
  if (nextTopic?.kind === 'continue') {
    primary = { kind: 'continue', topic: nextTopic.topic, done: nextTopic.done, total: nextTopic.total };
  } else if (dueCount > 0) {
    primary = { kind: 'review', count: dueCount };
  } else if (nextTopic?.kind === 'start') {
    primary = { kind: 'start', topic: nextTopic.topic, total: nextTopic.total };
  } else {
    primary = null;
  }

  return { primary, topic: nextTopic };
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
