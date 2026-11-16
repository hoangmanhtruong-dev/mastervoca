import type { Topic } from '@/types/vocab';
import { fold } from '@/lib/search';

/** Logic thuần cho trang Học: trạng thái chủ đề, lọc, chọn mặc định */

export type TopicStatus = 'new' | 'learning' | 'done';
export type StatusFilter = 'all' | TopicStatus;

export interface TopicProgress {
  done: number;
  total: number;
  pct: number;
  status: TopicStatus;
}

export function topicProgress(topic: Topic, done: ReadonlySet<string>): TopicProgress {
  const total = topic.words.length;
  const got = topic.words.filter((w) => done.has(w.id)).length;
  return { done: got, total, pct: total ? Math.round((got / total) * 100) : 0, status: total > 0 && got === total ? 'done' : got > 0 ? 'learning' : 'new' };
}

export function statusCounts(topics: readonly Topic[], done: ReadonlySet<string>): Record<StatusFilter, number> {
  const c: Record<StatusFilter, number> = { all: topics.length, new: 0, learning: 0, done: 0 };
  for (const t of topics) c[topicProgress(t, done).status]++;
  return c;
}

/** Lọc theo trạng thái và ô tìm (khớp tên chủ đề Anh/Việt hoặc bất kỳ từ nào trong chủ đề, không phân biệt dấu) */
export function filterTopics(topics: readonly Topic[], done: ReadonlySet<string>, status: StatusFilter, query: string): Topic[] {
  const q = fold(query);
  return topics.filter((t) => {
    if (status !== 'all' && topicProgress(t, done).status !== status) return false;
    if (!q) return true;
    return fold(t.title).includes(q) || fold(t.titleVi).includes(q) || t.words.some((w) => fold(w.word).includes(q) || fold(w.vietnamese).includes(q));
  });
}

/** Chủ đề chọn sẵn: chủ đề đang học dở (nhiều nhất trước), không thì chủ đề đầu tiên */
export function defaultTopic(topics: readonly Topic[], done: ReadonlySet<string>): Topic | undefined {
  const learning = topics
    .map((t) => ({ t, p: topicProgress(t, done) }))
    .filter((x) => x.p.status === 'learning')
    .sort((a, b) => b.p.pct - a.p.pct)[0];
  return learning?.t ?? topics[0];
}
