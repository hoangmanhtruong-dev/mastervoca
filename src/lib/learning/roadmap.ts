import type { LevelBand, Topic, VocabWord } from '@/types/vocab';
import { addDays, dayNumber } from '@/lib/core/dates';
import { seededRng, shuffle } from '@/lib/core/rng';

/** Bộ từ chuyên đề (SGK Lớp 1–5 / Cambridge Starters, Movers, Flyers) mà mục tiêu nhắm tới (tên cũ giữ để tương thích dữ liệu) */
export type GoalPack = 'toeic' | 'ielts' | 'vstep' | 'it' | 'email' | 'finance';
export const GOAL_PACKS: readonly GoalPack[] = ['toeic', 'ielts', 'vstep', 'it', 'email', 'finance'];

/** Thứ tự các cấp độ từ dễ đến khó (0–10 tuổi · Band 0–4.5) */
export const BAND_ORDER: readonly LevelBand[] = ['0-3.0', '3.5-5.0'];

export type GoalKind = 'basic' | 'talk' | 'ielts65' | 'ielts8';
export type GoalMinutes = 5 | 10 | 15 | 20;

export interface LearningGoal {
  kind: GoalKind;
  /** Cấp độ hiện tại (từ bài kiểm tra nhanh hoặc tự chọn) */
  start: LevelBand;
  /** Cấp độ đích: học hết các chủ đề từ `start` tới `target` */
  target: LevelBand;
  /** Thời gian học mỗi ngày (phút) */
  minutes: GoalMinutes;
  /** Ngày kiểm tra / hạn chót của bé (YYYY-MM-DD), tuỳ chọn */
  examDate?: string;
  /** Ngày đặt mục tiêu */
  setAt: string;
  /**
   * Học theo một bộ chuyên đề thay cho các chủ đề theo cấp độ. Trường tuỳ chọn để bản app cũ
   * vẫn đọc được mục tiêu (bản cũ bỏ qua trường này và học theo cấp độ)
   */
  pack?: GoalPack;
  /** Điểm mục tiêu (10–990), trường cũ giữ để tương thích */
  targetScore?: number;
  /** Bậc mục tiêu (trường cũ giữ để tương thích) */
  targetLevel?: 3 | 4 | 5;
}

/** Các mục tiêu chọn được và cấp độ đích tương ứng (Mẫu giáo & Tiểu học 0–10 tuổi) */
export const GOAL_OPTIONS: readonly { kind: GoalKind; target: LevelBand }[] = [
  { kind: 'basic', target: '0-3.0' },
  { kind: 'talk', target: '3.5-5.0' },
];

export const GOAL_MINUTES: readonly GoalMinutes[] = [5, 10, 15, 20];

/** Số từ mới tối đa mỗi ngày theo thời gian học (≈ 40 giây một từ gồm cả ôn lại) */
export const WORDS_PER_DAY: Record<GoalMinutes, number> = { 5: 8, 10: 15, 15: 22, 20: 30 };

const bandIdx = (b: LevelBand) => BAND_ORDER.indexOf(b);
const isYmd = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

/** Làm sạch mục tiêu đọc từ file sao lưu / đám mây: sai cấu trúc thì bỏ */
export function sanitizeGoal(v: unknown): LearningGoal | undefined {
  const g = v as Partial<LearningGoal> | null;
  if (!g || typeof g !== 'object') return undefined;
  if (!GOAL_OPTIONS.some((o) => o.kind === g.kind)) return undefined;
  if (!BAND_ORDER.includes(g.start as LevelBand) || !BAND_ORDER.includes(g.target as LevelBand)) return undefined;
  if (!GOAL_MINUTES.includes(g.minutes as GoalMinutes) || !isYmd(g.setAt)) return undefined;
  const start = g.start as LevelBand;
  const target = g.target as LevelBand;
  return {
    kind: g.kind as GoalKind,
    start: bandIdx(start) <= bandIdx(target) ? start : target,
    target,
    minutes: g.minutes as GoalMinutes,
    ...(isYmd(g.examDate) ? { examDate: g.examDate } : {}),
    setAt: g.setAt,
    ...(GOAL_PACKS.includes(g.pack as GoalPack) ? { pack: g.pack } : {}),
    ...(Number.isInteger(g.targetScore) && g.targetScore! >= 10 && g.targetScore! <= 990 ? { targetScore: g.targetScore } : {}),
    ...(g.targetLevel === 3 || g.targetLevel === 4 || g.targetLevel === 5 ? { targetLevel: g.targetLevel } : {}),
  };
}

/**
 * Các chủ đề hệ thống trên đường đi, giữ thứ tự dữ liệu: mục tiêu có `pack` thì là các chủ đề của bộ đó,
 * còn lại là các chủ đề theo cấp độ từ cấp hiện tại tới cấp đích (không gồm chủ đề của bộ chuyên đề)
 */
export function pathTopics(topics: readonly Topic[], goal: Pick<LearningGoal, 'start' | 'target' | 'pack'>): Topic[] {
  if (goal.pack) return topics.filter((t) => t.exam === goal.pack && t.words.length > 0);
  const from = bandIdx(goal.start);
  const to = bandIdx(goal.target);
  return topics.filter((t) => !t.exam && !t.id.startsWith('custom-') && t.words.length > 0 && bandIdx(t.band) >= from && bandIdx(t.band) <= to);
}

export interface MilestoneTopic {
  topic: Topic;
  total: number;
  /** Số từ chưa học trong chủ đề */
  remaining: number;
  locked: boolean;
}

export interface Milestone {
  /** Tuần thứ mấy (từ 1) */
  week: number;
  startDate: string;
  endDate: string;
  topics: MilestoneTopic[];
  /** Số từ chưa học trong tuần này */
  words: number;
}

export interface RoadmapPlan {
  total: number;
  done: number;
  remaining: number;
  pct: number;
  /** Số từ mới cần học mỗi ngày */
  daily: number;
  /** Số từ mới tối đa mỗi ngày theo thời gian học */
  cap: number;
  /** Số ngày tới hạn chót, null nếu không có hạn hoặc đã qua */
  daysLeft: number | null;
  /** Không kịp hạn chót với thời gian học hiện tại */
  behind: boolean;
  /** Ngày dự kiến học xong; null nếu đã xong */
  finishDate: string | null;
  /** Các chủ đề đã học xong */
  doneTopics: number;
  weeks: Milestone[];
  /** Chủ đề nên học tiếp (chủ đề dang dở nhiều nhất, nếu không thì chủ đề chưa học đầu tiên); bỏ qua chủ đề bị khoá */
  nextTopic: Topic | null;
  /** Số chủ đề trên đường đi bị khoá ở gói Free */
  lockedTopics: number;
}

/**
 * Tính lộ trình từ dữ liệu hiện tại (tính lại mỗi lần mở: học nhanh thì sớm xong, tụt lại thì tự dời ngày, không phạt).
 * Số từ mỗi ngày = ceil(còn lại / số ngày tới hạn), kẹp bởi thời gian học mỗi ngày.
 */
export function buildRoadmap(
  topics: readonly Topic[],
  goal: LearningGoal,
  completedWordIds: readonly string[],
  today: string,
  lockedTopicIds: ReadonlySet<string> = new Set()
): RoadmapPlan {
  const doneSet = new Set(completedWordIds);
  const path = pathTopics(topics, goal).map((topic) => {
    const remaining = topic.words.filter((w) => !doneSet.has(w.id)).length;
    return { topic, total: topic.words.length, remaining, locked: lockedTopicIds.has(topic.id) };
  });
  const total = path.reduce((n, p) => n + p.total, 0);
  const remaining = path.reduce((n, p) => n + p.remaining, 0);
  const cap = WORDS_PER_DAY[goal.minutes];

  const daysLeft = goal.examDate && dayNumber(goal.examDate) > dayNumber(today) ? dayNumber(goal.examDate) - dayNumber(today) : null;
  let daily = cap;
  let behind = false;
  if (remaining === 0) daily = 0;
  else if (daysLeft !== null) {
    const need = Math.ceil(remaining / daysLeft);
    if (need > cap) behind = true;
    else daily = Math.max(need, Math.min(cap, 5));
  }
  const finishDate = remaining === 0 ? null : addDays(today, Math.ceil(remaining / Math.max(1, daily)));

  // Chia các từ còn lại thành từng tuần, theo thứ tự chủ đề
  const weekSize = Math.max(1, daily * 7);
  const weeks: Milestone[] = [];
  let before = 0;
  for (const p of path) {
    if (p.remaining === 0) continue;
    const week = Math.floor(before / weekSize) + 1;
    let m = weeks[weeks.length - 1];
    if (!m || m.week !== week) {
      m = { week, startDate: addDays(today, (week - 1) * 7), endDate: addDays(today, week * 7 - 1), topics: [], words: 0 };
      weeks.push(m);
    }
    m.topics.push(p);
    m.words += p.remaining;
    before += p.remaining;
  }

  const open = path.filter((p) => p.remaining > 0 && !p.locked);
  const started = open.filter((p) => p.remaining < p.total).sort((a, b) => a.remaining / a.total - b.remaining / b.total)[0];
  const nextTopic = (started ?? open[0])?.topic ?? null;

  return {
    total,
    done: total - remaining,
    remaining,
    pct: total ? Math.round(((total - remaining) / total) * 100) : 0,
    daily,
    cap,
    daysLeft,
    behind,
    finishDate,
    doneTopics: path.filter((p) => p.remaining === 0).length,
    weeks,
    nextTopic,
    lockedTopics: path.filter((p) => p.locked && p.remaining > 0).length,
  };
}

export interface PlanItem {
  id: 'review' | 'learn' | 'play';
  /** Tiến độ hiện tại / mục tiêu (review: số từ còn cần ôn / 0) */
  value: number;
  target: number;
  done: boolean;
}

/** Kế hoạch hôm nay: ôn từ sắp quên, học từ mới, chơi một trò. Cả ba xong = ngày xanh */
export function todayPlan(input: { rescueCount: number; daily: number; killsToday: number; keysToday: number }): { items: PlanItem[]; allDone: boolean } {
  const items: PlanItem[] = [
    { id: 'review', value: input.rescueCount, target: 0, done: input.rescueCount === 0 },
    { id: 'learn', value: Math.min(input.killsToday, input.daily), target: input.daily, done: input.daily === 0 || input.killsToday >= input.daily },
    { id: 'play', value: input.keysToday > 0 ? 1 : 0, target: 1, done: input.keysToday > 0 },
  ];
  return { items, allDone: items.every((i) => i.done) };
}

// ---------- Kiểm tra trình độ nhanh ----------

export const PLACEMENT_PER_BAND = 4;

export interface PlacementQuestion {
  id: string;
  band: LevelBand;
  word: string;
  /** Nghĩa các đáp án (đã xáo) */
  options: string[];
  answer: number;
}

/** Mỗi cấp 4 câu chọn nghĩa đúng trong 4 đáp án. Cố định theo `seed` để dễ kiểm thử */
export function placementQuiz(topics: readonly Topic[], mean: (w: VocabWord) => string, seed = 'placement'): PlacementQuestion[] {
  const rng = seededRng(seed);
  const out: PlacementQuestion[] = [];
  for (const band of BAND_ORDER) {
    const pool = topics
      .filter((t) => !t.exam && !t.id.startsWith('custom-') && t.band === band)
      .flatMap((t) => t.words)
      .filter((w) => mean(w).trim().length > 0 && !w.word.includes(' '));
    if (pool.length < 4) continue;
    const picks = shuffle(pool, rng).slice(0, PLACEMENT_PER_BAND);
    for (const w of picks) {
      const wrong = shuffle(pool.filter((x) => x.id !== w.id && mean(x) !== mean(w)), rng).slice(0, 3);
      if (wrong.length < 3) continue;
      const options = shuffle([w, ...wrong], rng);
      out.push({ id: w.id, band, word: w.word, options: options.map(mean), answer: options.findIndex((o) => o.id === w.id) });
    }
  }
  return out;
}

/**
 * Ước lượng cấp độ hiện tại: đi từ cấp thấp lên, cấp nào đúng ≥ 3/4 thì coi là đã vững và xét cấp tiếp theo;
 * trả về cấp đầu tiên chưa vững (cấp cần học). Đúng hết cả bốn cấp thì ở cấp cao nhất.
 */
export function estimateBand(questions: readonly PlacementQuestion[], answers: readonly number[]): LevelBand {
  for (const band of BAND_ORDER) {
    const qs = questions.map((q, i) => ({ q, i })).filter((x) => x.q.band === band);
    if (qs.length === 0) return band;
    const right = qs.filter((x) => answers[x.i] === x.q.answer).length;
    if (right < Math.ceil(qs.length * 0.75)) return band;
  }
  return BAND_ORDER[BAND_ORDER.length - 1];
}

/** Cấp đích không thấp hơn cấp hiện tại */
export function clampTarget(start: LevelBand, target: LevelBand): LevelBand {
  return bandIdx(target) < bandIdx(start) ? start : target;
}
