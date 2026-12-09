import type { LevelBand, Topic } from '@/types/vocab';
import { fold } from '@/lib/core/search';
import {
  CHAPTERS,
  chapterMetaForTopic,
  chaptersForBand,
  fallbackChapter,
  type ChapterTheme,
} from '@/config/chapters';

/** Logic thuần cho trang Học: trạng thái chủ đề, nhóm theo chương, thư viện tìm kiếm, bài nổi bật */

export type TopicStatus = 'new' | 'learning' | 'done';
export type StatusFilter = 'all' | TopicStatus;
export type CurriculumFilter = 'all' | 'sgk' | 'yle';

const YLE_TAGS = new Set(['starters', 'movers', 'flyers']);

/** Kiểm tra chủ đề có thuộc nhóm chương trình học (SGK Lớp 1–5 hay Cambridge YLE) không */
export function matchesCurriculum(topic: Topic, filter: CurriculumFilter): boolean {
  if (filter === 'all') return true;
  const tags = topic.curriculum;
  if (!tags || tags.length === 0) return false;
  if (filter === 'sgk') return tags.some((c) => c.startsWith('sgk-'));
  return tags.some((c) => YLE_TAGS.has(c));
}

/** Quy đổi phần trăm thuộc từ của chủ đề sang 0–3 sao (0→0, 1–49→1, 50–99→2, 100→3) */
export function topicStars(pct: number): 0 | 1 | 2 | 3 {
  if (pct <= 0) return 0;
  if (pct < 50) return 1;
  if (pct < 100) return 2;
  return 3;
}

export interface TopicProgress {
  done: number;
  total: number;
  pct: number;
  status: TopicStatus;
}

export interface SavedStudySessionInfo {
  index: number;
  seenCount: number;
  updatedAt?: number;
}

export interface ChapterGroup {
  id: string;
  band: LevelBand;
  title: string;
  icon: string;
  theme: ChapterTheme;
  topics: Topic[];
  doneTopics: number;
  totalTopics: number;
  doneWords: number;
  totalWords: number;
  pct: number;
  isCurrent: boolean;
}

export interface LibrarySearchOptions {
  band: LevelBand | 'all';
  status: StatusFilter;
  query: string;
  done: ReadonlySet<string>;
  curriculum?: CurriculumFilter;
}

export interface LibrarySearchResult {
  topic: Topic;
  progress: TopicProgress;
  chapterId: string;
  chapterTitle: string;
  matchKind: 'none' | 'en-title' | 'vi-title' | 'word';
  matchReason?: {
    word: string;
    meaning: string;
  };
}

export type FeaturedTopicResult =
  | {
      kind: 'continue';
      topic: Topic;
      chapterTitle: string;
      theme: ChapterTheme;
      done: number;
      total: number;
      seenCount?: number;
    }
  | {
      kind: 'start';
      topic: Topic;
      chapterTitle: string;
      theme: ChapterTheme;
      total: number;
    }
  | {
      kind: 'completed-band';
      nextBand: LevelBand | null;
      totalTopics: number;
      totalWords: number;
    };

const BAND_ORDER: readonly LevelBand[] = ['0-3.0', '3.5-5.0'];

export function topicProgress(topic: Topic, done: ReadonlySet<string>): TopicProgress {
  const total = topic.words.length;
  const got = topic.words.filter((w) => done.has(w.id)).length;
  return {
    done: got,
    total,
    pct: total ? Math.round((got / total) * 100) : 0,
    status: total > 0 && got === total ? 'done' : got > 0 ? 'learning' : 'new',
  };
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
    return (
      fold(t.title).includes(q) ||
      fold(t.titleVi).includes(q) ||
      t.words.some((w) => fold(w.word).includes(q) || fold(w.vietnamese).includes(q))
    );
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

/** Đọc tóm tắt phiên học dở từ localStorage (hỗ trợ cả khóa mới và khóa cũ) */
export function readSavedStudySessions(): Record<string, SavedStudySessionInfo> {
  if (typeof window === 'undefined') return {};
  const result: Record<string, SavedStudySessionInfo> = {};

  // Khóa cũ study_voca_fc_progress_v1
  try {
    const legacyRaw = localStorage.getItem('study_voca_fc_progress_v1');
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw) as Record<string, { index?: number; seen?: string[] }>;
      for (const [id, v] of Object.entries(legacy ?? {})) {
        if (v && typeof v.index === 'number' && Array.isArray(v.seen) && v.seen.length > 0) {
          result[id] = { index: v.index, seenCount: v.seen.length };
        }
      }
    }
  } catch {
    // bỏ qua lỗi dữ liệu cũ
  }

  // Khóa mới study_voca_study_session_v1 (ghi đè nếu có)
  try {
    const raw = localStorage.getItem('study_voca_study_session_v1');
    if (raw) {
      const map = JSON.parse(raw) as Record<
        string,
        { index?: number; seenIds?: string[]; updatedAt?: number }
      >;
      for (const [id, v] of Object.entries(map ?? {})) {
        if (v && typeof v.index === 'number' && Array.isArray(v.seenIds) && v.seenIds.length > 0) {
          result[id] = { index: v.index, seenCount: v.seenIds.length, updatedAt: v.updatedAt };
        }
      }
    }
  } catch {
    // bỏ qua
  }

  return result;
}

/**
 * Gom nhóm toàn bộ chủ đề trong một cấp độ theo `chapters.ts`.
 * Mọi chủ đề chưa nằm trong bảng ánh xạ (hoặc bộ từ tự nạp `custom-*`) tự động vào chương dự phòng
 * để bảo đảm mỗi chủ đề xuất hiện đúng 1 lần.
 */
export function groupTopicsByChapter(
  topics: readonly Topic[],
  band: LevelBand,
  done: ReadonlySet<string>,
  lockedTopicIds: ReadonlySet<string> = new Set(),
  savedSessions: Readonly<Record<string, SavedStudySessionInfo>> = {},
  curriculum: CurriculumFilter = 'all'
): ChapterGroup[] {
  const bandTopics = topics.filter((t) => t.band === band && matchesCurriculum(t, curriculum));
  if (bandTopics.length === 0) return [];

  const byId = new Map<string, Topic>();
  for (const tp of bandTopics) byId.set(tp.id, tp);

  const used = new Set<string>();
  const groups: Omit<ChapterGroup, 'isCurrent'>[] = [];

  const buildGroup = (
    meta: { id: string; band: LevelBand; title: string; icon: string; theme: ChapterTheme },
    list: Topic[]
  ): Omit<ChapterGroup, 'isCurrent'> => {
    let doneTopics = 0;
    let doneWords = 0;
    let totalWords = 0;
    for (const tp of list) {
      const p = topicProgress(tp, done);
      if (p.status === 'done') doneTopics++;
      doneWords += p.done;
      totalWords += p.total;
    }
    return {
      ...meta,
      topics: list,
      doneTopics,
      totalTopics: list.length,
      doneWords,
      totalWords,
      pct: totalWords ? Math.round((doneWords / totalWords) * 100) : 0,
    };
  };

  for (const ch of chaptersForBand(band)) {
    const list: Topic[] = [];
    for (const tid of ch.topicIds) {
      const tp = byId.get(tid);
      if (tp && !used.has(tp.id)) {
        used.add(tp.id);
        list.push(tp);
      }
    }
    if (list.length > 0) {
      groups.push(buildGroup(ch, list));
    }
  }

  // Các chủ đề chưa ánh xạ: tách riêng custom-* và chủ đề hệ thống mở rộng
  const unmappedSystem: Topic[] = [];
  const unmappedCustom: Topic[] = [];
  for (const tp of bandTopics) {
    if (used.has(tp.id)) continue;
    used.add(tp.id);
    if (tp.id.startsWith('custom-')) unmappedCustom.push(tp);
    else unmappedSystem.push(tp);
  }
  if (unmappedSystem.length > 0) {
    groups.push(buildGroup(fallbackChapter(band, false), unmappedSystem));
  }
  if (unmappedCustom.length > 0) {
    groups.push(buildGroup(fallbackChapter(band, true), unmappedCustom));
  }

  // Xác định chương hiện tại: chương chứa bài đang học dở cao nhất (hoặc có phiên học dở),
  // không thì chương chứa bài chưa học đầu tiên chưa khóa, không thì chương đầu tiên.
  let currentChapterId: string | null = null;
  let bestLearningScore = -1;
  for (const g of groups) {
    for (const tp of g.topics) {
      if (lockedTopicIds.has(tp.id)) continue;
      const p = topicProgress(tp, done);
      const sess = savedSessions[tp.id];
      if (p.status === 'learning') {
        const score = 1000 + p.pct;
        if (score > bestLearningScore) {
          bestLearningScore = score;
          currentChapterId = g.id;
        }
      } else if (p.status === 'new' && sess && sess.seenCount > 0) {
        const score = sess.seenCount;
        if (score > bestLearningScore) {
          bestLearningScore = score;
          currentChapterId = g.id;
        }
      }
    }
  }

  if (!currentChapterId) {
    for (const g of groups) {
      if (g.topics.some((tp) => !lockedTopicIds.has(tp.id) && topicProgress(tp, done).status === 'new')) {
        currentChapterId = g.id;
        break;
      }
    }
  }
  if (!currentChapterId && groups.length > 0) {
    currentChapterId = groups[0].id;
  }

  return groups.map((g) => ({
    ...g,
    isCurrent: g.id === currentChapterId,
  }));
}

/**
 * Tìm kiếm cho Thư viện chủ đề:
 * - Không phân biệt hoa thường và dấu tiếng Việt (`fold`).
 * - Thứ tự ưu tiên: 1. Khớp tên tiếng Anh -> 2. Khớp tên tiếng Việt -> 3. Khớp từ bên trong bài (kèm `matchReason`).
 * - Mỗi chủ đề chỉ xuất hiện đúng 1 lần dù nhiều từ bên trong cùng khớp.
 */
export function searchTopicLibrary(
  topics: readonly Topic[],
  options: LibrarySearchOptions
): LibrarySearchResult[] {
  const { band, status, query, done, curriculum = 'all' } = options;
  const q = fold(query);

  const candidates = topics.filter((tp) => {
    if (band !== 'all' && tp.band !== band) return false;
    if (!matchesCurriculum(tp, curriculum)) return false;
    if (status !== 'all' && topicProgress(tp, done).status !== status) return false;
    return true;
  });

  if (!q) {
    return candidates.map((tp) => {
      const ch = chapterMetaForTopic(tp.id, tp.band);
      return {
        topic: tp,
        progress: topicProgress(tp, done),
        chapterId: ch.id,
        chapterTitle: ch.title,
        matchKind: 'none',
      };
    });
  }

  const scored: { result: LibrarySearchResult; rank: number; order: number }[] = [];

  candidates.forEach((tp, idx) => {
    const enTitle = fold(tp.title);
    const viTitle = fold(tp.titleVi);
    const ch = chapterMetaForTopic(tp.id, tp.band);
    const progress = topicProgress(tp, done);

    if (enTitle.includes(q)) {
      const rank = enTitle === q ? 100 : enTitle.startsWith(q) ? 95 : 90;
      scored.push({
        result: { topic: tp, progress, chapterId: ch.id, chapterTitle: ch.title, matchKind: 'en-title' },
        rank,
        order: idx,
      });
      return;
    }

    if (viTitle.includes(q)) {
      const rank = viTitle === q ? 80 : viTitle.startsWith(q) ? 75 : 70;
      scored.push({
        result: { topic: tp, progress, chapterId: ch.id, chapterTitle: ch.title, matchKind: 'vi-title' },
        rank,
        order: idx,
      });
      return;
    }

    // Tìm trong danh sách từ của chủ đề (lấy từ khớp tốt nhất làm matchReason)
    let bestWord: { word: string; meaning: string; score: number } | null = null;
    for (const w of tp.words) {
      const en = fold(w.word);
      const vi = fold(w.vietnamese);
      let s = 0;
      if (en === q) s = 60;
      else if (en.startsWith(q)) s = 55;
      else if (en.includes(q)) s = 50;
      else if (vi.includes(q)) s = 40;
      if (s > 0 && (!bestWord || s > bestWord.score)) {
        bestWord = { word: w.word, meaning: w.vietnamese, score: s };
      }
    }

    if (bestWord) {
      scored.push({
        result: {
          topic: tp,
          progress,
          chapterId: ch.id,
          chapterTitle: ch.title,
          matchKind: 'word',
          matchReason: { word: bestWord.word, meaning: bestWord.meaning },
        },
        rank: bestWord.score,
        order: idx,
      });
    }
  });

  scored.sort((a, b) => b.rank - a.rank || a.order - b.order);
  return scored.map((s) => s.result);
}

/**
 * Chọn Bài học nổi bật cho thẻ ngang đầu trang Lộ trình:
 * 1. Ưu tiên bài đang học dở trong cấp hiện tại (hoặc có phiên học dở lưu cục bộ).
 * 2. Không thì bài chưa học đầu tiên theo thứ tự chương.
 * 3. Nếu đã hoàn thành toàn bộ bài đang mở ở cấp hiện tại -> trạng thái hoàn thành + lối sang cấp kế tiếp.
 */
export function pickFeaturedTopic(
  topics: readonly Topic[],
  band: LevelBand,
  done: ReadonlySet<string>,
  lockedTopicIds: ReadonlySet<string> = new Set(),
  savedSessions: Readonly<Record<string, SavedStudySessionInfo>> = {},
  curriculum: CurriculumFilter = 'all'
): FeaturedTopicResult | null {
  const groups = groupTopicsByChapter(topics, band, done, lockedTopicIds, savedSessions, curriculum);
  const orderedTopics = groups.flatMap((g) => g.topics.map((tp) => ({ tp, g })));
  if (orderedTopics.length === 0) return null;

  const unlocked = orderedTopics.filter(({ tp }) => !lockedTopicIds.has(tp.id));
  const pool = unlocked.length > 0 ? unlocked : orderedTopics;

  // 1. Bài đang học dở (tiến độ từ cao nhất)
  const learning = pool
    .map(({ tp, g }) => ({ tp, g, p: topicProgress(tp, done), sess: savedSessions[tp.id] }))
    .filter((x) => x.p.status === 'learning')
    .sort((a, b) => b.p.pct - a.p.pct)[0];

  if (learning) {
    return {
      kind: 'continue',
      topic: learning.tp,
      chapterTitle: learning.g.title,
      theme: learning.g.theme,
      done: learning.p.done,
      total: learning.p.total,
      seenCount: learning.sess?.seenCount,
    };
  }

  // 1b. Bài chưa thuộc từ nào nhưng đã xem dở phiên học
  const inSession = pool
    .map(({ tp, g }) => ({ tp, g, p: topicProgress(tp, done), sess: savedSessions[tp.id] }))
    .filter((x) => x.p.status === 'new' && x.sess && x.sess.seenCount > 0)
    .sort((a, b) => (b.sess?.updatedAt ?? b.sess?.seenCount ?? 0) - (a.sess?.updatedAt ?? a.sess?.seenCount ?? 0))[0];

  if (inSession && inSession.sess) {
    return {
      kind: 'continue',
      topic: inSession.tp,
      chapterTitle: inSession.g.title,
      theme: inSession.g.theme,
      done: inSession.p.done,
      total: inSession.p.total,
      seenCount: Math.min(inSession.sess.seenCount, inSession.p.total),
    };
  }

  // 2. Bài chưa học đầu tiên theo đúng thứ tự chương
  const firstNew = pool.find(({ tp }) => topicProgress(tp, done).status === 'new');
  if (firstNew) {
    return {
      kind: 'start',
      topic: firstNew.tp,
      chapterTitle: firstNew.g.title,
      theme: firstNew.g.theme,
      total: firstNew.tp.words.length,
    };
  }

  // 3. Toàn bộ bài đang mở ở cấp này đã hoàn thành
  const idx = BAND_ORDER.indexOf(band);
  const nextBand = idx >= 0 && idx < BAND_ORDER.length - 1 ? BAND_ORDER[idx + 1] : null;
  const totalWords = orderedTopics.reduce((n, x) => n + x.tp.words.length, 0);
  return {
    kind: 'completed-band',
    nextBand,
    totalTopics: orderedTopics.length,
    totalWords,
  };
}

export { CHAPTERS };
