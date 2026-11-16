import { KIDS_TOPICS, type KidsTopic, type KidsWord } from '@/data/kidsData';
import { shuffle, type Rng } from '@/lib/rng';
import type { UserStats } from '@/types/vocab';
import { addDays } from '@/lib/dates';

export type KidsActivity = 'cards' | 'listen' | 'memory' | 'balloons';
export const KIDS_ACTIVITIES: KidsActivity[] = ['cards', 'listen', 'memory', 'balloons'];

export const LISTEN_ROUNDS = 6;
export const LISTEN_CHOICES = 3;
export const MEMORY_PAIRS = 4;

export const findKidsTopic = (id: string): KidsTopic | undefined => KIDS_TOPICS.find((t) => t.id === id);

export interface ListenRound {
  target: KidsWord;
  choices: KidsWord[];
}

/** Vòng "Nghe & chọn": mỗi vòng một từ đích + (LISTEN_CHOICES-1) từ gây nhiễu cùng chủ đề, đều khác nhau */
export function buildListenRounds(topic: KidsTopic, rng: Rng = Math.random, rounds = LISTEN_ROUNDS, focusIds: readonly string[] = []): ListenRound[] {
  // Từ bé hay sai được hỏi trước (tối đa một nửa số vòng), phần còn lại ngẫu nhiên
  const focus = new Set(focusIds.slice(0, Math.floor(rounds / 2)));
  const targets = [...shuffle(topic.words.filter((w) => focus.has(w.id)), rng), ...shuffle(topic.words.filter((w) => !focus.has(w.id)), rng)];
  const out: ListenRound[] = [];
  for (let i = 0; i < rounds; i++) {
    const target = targets[i % targets.length];
    const distractors = shuffle(
      topic.words.filter((w) => w.id !== target.id && w.emoji !== target.emoji),
      rng
    ).slice(0, LISTEN_CHOICES - 1);
    out.push({ target, choices: shuffle([target, ...distractors], rng) });
  }
  return out;
}

export interface MemoryCard {
  uid: string;
  word: KidsWord;
}

/** Bộ bài lật hình: MEMORY_PAIRS cặp từ khác nhau, mỗi từ hai thẻ, trộn ngẫu nhiên */
export function buildMemoryDeck(topic: KidsTopic, rng: Rng = Math.random, pairs = MEMORY_PAIRS): MemoryCard[] {
  const picked = shuffle(topic.words, rng).slice(0, pairs);
  const cards = picked.flatMap((w) => [
    { uid: `${w.id}#a`, word: w },
    { uid: `${w.id}#b`, word: w },
  ]);
  return shuffle(cards, rng);
}

/** Hoạt động nào cũng tặng tối thiểu 1 sao khi hoàn thành: bé không bao giờ "thua" */
export const cardsStars = (): number => 1;

export function listenStars(firstTry: number, total: number): number {
  if (total <= 0) return 1;
  const ratio = firstTry / total;
  return ratio >= 0.83 ? 3 : ratio >= 0.5 ? 2 : 1;
}

export function memoryStars(moves: number, pairs = MEMORY_PAIRS): number {
  if (moves <= pairs + 2) return 3;
  if (moves <= pairs * 2 + 2) return 2;
  return 1;
}

/** Số hoạt động đã xong (0-4) và tổng sao (0-12) của một chủ đề */
export function kidsTopicProgress(stats: UserStats, topicId: string): { done: number; stars: number } {
  const e = stats.kids?.[topicId] ?? {};
  const vals = KIDS_ACTIVITIES.map((a) => e[a] ?? 0);
  return { done: vals.filter((v) => v > 0).length, stars: vals.reduce((a, b) => a + b, 0) };
}

export function kidsTotalStars(stats: UserStats): number {
  return Object.keys(stats.kids ?? {}).reduce((sum, id) => sum + kidsTopicProgress(stats, id).stars, 0);
}

/** Cổng phụ huynh: câu hỏi cộng đơn giản mà trẻ 3-6 tuổi chưa làm được */
export interface ParentQuestion {
  question: string;
  answer: number;
  choices: number[];
}

export function buildParentQuestion(rng: Rng = Math.random): ParentQuestion {
  const a = 6 + Math.floor(rng() * 4);
  const b = 5 + Math.floor(rng() * 5);
  const answer = a + b;
  const wrong = shuffle([answer - 2, answer - 1, answer + 1, answer + 2, answer + 3].filter((n) => n > 0), rng).slice(0, 2);
  return { question: `${a} + ${b}`, answer, choices: shuffle([answer, ...wrong], rng) };
}

// ===================== Theo dõi học tập & thời gian chơi =====================

/** Từ trong chủ đề mà bé chọn sai nhiều hơn chọn đúng (cần ôn lại), sai nhiều nhất trước */
export function kidsPracticeIds(stats: UserStats, topic: KidsTopic): string[] {
  const words = stats.kidsLearn?.words ?? {};
  return topic.words
    .filter((w) => (words[w.id]?.w ?? 0) > (words[w.id]?.r ?? 0))
    .sort((a, b) => (words[b.id]!.w - words[b.id]!.r) - (words[a.id]!.w - words[a.id]!.r))
    .map((w) => w.id);
}

/** Số phút bé đã chơi trong ngày */
export const kidsMinutesOn = (stats: UserStats, day: string): number => stats.kidsLearn?.minutes?.[day] ?? 0;

/** Đã hết giờ chơi hôm nay chưa (tính cả phút phụ huynh cho thêm) */
export function kidsLimitReached(stats: UserStats, day: string): boolean {
  const limit = stats.kidsLearn?.dailyLimit;
  if (!limit) return false;
  return kidsMinutesOn(stats, day) >= limit + (stats.kidsLearn?.bonus?.[day] ?? 0);
}

export const KIDS_LIMIT_OPTIONS = [15, 30, 45, 60] as const;

export interface KidsReport {
  totalStars: number;
  topicsStarted: number;
  /** Từ bé đã biết: đúng ít nhất 1 lần và đúng nhiều hơn sai */
  known: KidsWord[];
  /** Từ cần ôn: sai nhiều hơn đúng */
  practice: KidsWord[];
  minutesToday: number;
  /** Phút chơi 7 ngày gần nhất, cũ trước mới sau */
  week: { day: string; minutes: number }[];
}

export function kidsReport(stats: UserStats, today: string): KidsReport {
  const words = stats.kidsLearn?.words ?? {};
  const all = new Map<string, KidsWord>();
  for (const t of KIDS_TOPICS) for (const w of t.words) if (!all.has(w.slug)) all.set(w.slug, w);
  const bySlug = new Map<string, { r: number; w: number }>();
  for (const t of KIDS_TOPICS) for (const w of t.words) {
    const e = words[w.id];
    if (!e) continue;
    const cur = bySlug.get(w.slug) ?? { r: 0, w: 0 };
    bySlug.set(w.slug, { r: cur.r + e.r, w: cur.w + e.w });
  }
  const known: KidsWord[] = [];
  const practice: KidsWord[] = [];
  for (const [slug, e] of bySlug) {
    const w = all.get(slug)!;
    if (e.r > 0 && e.r > e.w) known.push(w);
    else if (e.w > e.r) practice.push(w);
  }
  return {
    totalStars: kidsTotalStars(stats),
    topicsStarted: Object.keys(stats.kids ?? {}).filter((id) => kidsTopicProgress(stats, id).done > 0).length,
    known,
    practice,
    minutesToday: kidsMinutesOn(stats, today),
    week: Array.from({ length: 7 }, (_, i) => {
      const day = addDays(today, i - 6);
      return { day, minutes: kidsMinutesOn(stats, day) };
    }),
  };
}
