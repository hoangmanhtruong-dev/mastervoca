import type { Topic, UserStats, VocabWord } from '@/types/vocab';
import { LEVEL_BANDS } from '@/data/vocabData';
import { StorageService } from '@/services/storageService';
import { addDays } from '@/lib/core/dates';
import { dailyQuests, masteryBreakdown, recentAccuracy, reviewedTodayCount, weekDots } from '@/lib/dashboard/dashboardStats';

/**
 * "Từ đã thuộc" có đúng một nguồn: số từ trong `completedWordIds` thuộc các chủ đề hệ thống.
 * Khác với "đã hạ" (số từ bắn trúng trong ngày, `daily.kills`) và "từ khó" (`mistypedWordIds`).
 */
export function learnedWordCount(completedWordIds: readonly string[], topics: readonly Topic[]): { learned: number; total: number } {
  const done = new Set(completedWordIds);
  const system = topics.filter((tp) => !tp.id.startsWith('custom-'));
  return {
    total: system.reduce((n, tp) => n + tp.words.length, 0),
    learned: system.reduce((n, tp) => n + tp.words.filter((w) => done.has(w.id)).length, 0),
  };
}

export type DashboardModel = ReturnType<typeof buildDashboardModel>;

/** Số liệu cho các widget Tổng quan (thuần dữ liệu, không phụ thuộc giao diện) */
export function buildDashboardModel(stats: UserStats, topics: readonly Topic[], dueCount: number) {
  const today = StorageService.getToday();
  const done = new Set(stats.completedWordIds);
  const systemTopics = topics.filter((tp) => !tp.id.startsWith('custom-'));
  const { learned, total: totalWords } = learnedWordCount(stats.completedWordIds, topics);

  const daily = stats.daily;
  const goal = daily?.goal ?? 20;
  const kills = daily?.kills ?? 0;
  const todayHist = stats.history?.[today];
  const week = Array.from({ length: 14 }, (_, i) => {
    const date = addDays(today, i - 13);
    return { date, words: stats.history?.[date]?.words ?? 0 };
  });
  const last7 = week.slice(7);
  const acc = recentAccuracy(stats.history, today);
  const byId = new Map(topics.flatMap((tp) => tp.words).map((w) => [w.id, w]));
  const weekTotal = last7.reduce((n, d) => n + d.words, 0);
  const hardWords = stats.mistypedWordIds.map((id) => byId.get(id)).filter((w): w is VocabWord => !!w);
  const reviewedToday = reviewedTodayCount(stats.srs, today);
  const reviewState: 'due' | 'done' | 'empty' = dueCount > 0 ? 'due' : reviewedToday > 0 ? 'done' : 'empty';
  const srsCount = Object.keys(stats.srs ?? {}).length;
  const isNewUser = learned === 0 && kills === 0 && weekTotal === 0 && acc.pct === null && hardWords.length === 0 && srsCount === 0;

  return {
    today,
    kills,
    goal,
    remainingToGoal: Math.max(0, goal - kills),
    goalReached: kills >= goal,
    goalExceeded: kills > goal,
    claimed: !!daily?.claimed,
    streak: stats.streak,
    dots: weekDots(stats.history, today),
    todayWords: todayHist?.words ?? 0,
    todayAccuracy: todayHist && todayHist.keys > 0 ? Math.round((todayHist.correct / todayHist.keys) * 100) : null,
    acc,
    learned,
    totalWords,
    learnedPct: totalWords ? Math.round((learned / totalWords) * 100) : 0,
    mastery: masteryBreakdown(stats.srs),
    level: StorageService.getLevelInfo(stats.xp),
    week: last7,
    week14: week,
    weekTotal,
    chartMax: Math.max(1, goal, ...last7.map((d) => d.words)),
    reviewedToday,
    reviewState,
    isNewUser,
    quests: dailyQuests({ kills, goal, dueCount, todayKeys: todayHist?.keys ?? 0, todayCorrect: todayHist?.correct ?? 0 }),
    bands: LEVEL_BANDS.map((b) => {
      const list = systemTopics.filter((tp) => tp.band === b.id);
      const total = list.reduce((n, tp) => n + tp.words.length, 0);
      const got = list.reduce((n, tp) => n + tp.words.filter((w) => done.has(w.id)).length, 0);
      const doneTopics = list.filter((tp) => tp.words.length > 0 && tp.words.every((w) => done.has(w.id))).length;
      return { band: b, total, got, topics: list.length, doneTopics, pct: total ? Math.round((got / total) * 100) : 0 };
    }),
    hardWords,
  };
}

/** Câu tiêu đề lớn của trang Home, sinh từ tiến độ thật */
export function dashboardHeadline(m: Pick<DashboardModel, 'remainingToGoal' | 'goal'>): { key: string; vars?: Record<string, number> } {
  if (m.remainingToGoal <= 0) return { key: 'Đã hoàn thành mục tiêu hôm nay' };
  return { key: 'Còn {n} từ nữa là xong hôm nay.', vars: { n: m.remainingToGoal } };
}
