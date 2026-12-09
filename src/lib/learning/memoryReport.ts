import type { UserStats } from '@/types/vocab';
import { addDays, isoWeekKey } from '@/lib/core/dates';
import { fadingWordIds, forecastRemembered, memorySnapshot } from '@/lib/learning/memory';

/** Báo cáo trí nhớ 7 ngày gần nhất (Pro). Tính hoàn toàn trên máy từ lịch sử đã lưu */

export interface WeeklyMemoryReport {
  /** Ngày đầu và cuối của 7 ngày (cuối = hôm nay) */
  from: string;
  to: string;
  rememberedNow: number;
  /** Số từ đang nhớ cách đây 7 ngày */
  rememberedBefore: number;
  delta: number;
  /** Từ sắp quên / đã quên cần ôn lúc này */
  needReview: number;
  /** Dự báo số từ còn nhớ nếu nghỉ thêm 7 ngày */
  forecast7: number;
  wordsStudied: number;
  prevWordsStudied: number;
  minutes: number;
  prevMinutes: number;
  activeDays: number;
  /** Độ chính xác 7 ngày (null nếu chưa có dữ liệu) */
  accuracy: number | null;
  xp: number;
  bestDay: { date: string; words: number } | null;
  /** Từ sai nhiều nhất trong tuần ISO hiện tại */
  hardest: { id: string; misses: number }[];
  /** Số từ đang nhớ mỗi ngày trong 7 ngày (để vẽ biểu đồ) */
  series: { date: string; remembered: number }[];
}

/** Số từ đang nhớ vào cuối `date`: ưu tiên ảnh chụp đã lưu, rồi ảnh chụp gần nhất trước đó, cuối cùng ước tính từ mục SRS hiện tại */
export function rememberedOn(stats: UserStats, date: string): number {
  const h = stats.history ?? {};
  if (typeof h[date]?.remembered === 'number') return h[date].remembered!;
  for (let i = 1; i <= 30; i++) {
    const r = h[addDays(date, -i)]?.remembered;
    if (typeof r === 'number') return r;
  }
  return memorySnapshot(stats.srs, date).remembered;
}

const sumDays = (stats: UserStats, from: string, to: string, pick: (d: { words: number; ms: number }) => number): number => {
  let n = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const e = stats.history?.[d];
    if (e) n += pick(e);
  }
  return n;
};

export function buildWeeklyReport(stats: UserStats, today: string): WeeklyMemoryReport {
  const from = addDays(today, -6);
  const prevFrom = addDays(today, -13);
  const prevTo = addDays(today, -7);
  const days = Array.from({ length: 7 }, (_, i) => addDays(from, i));
  const rememberedNow = rememberedOn(stats, today);
  const rememberedBefore = rememberedOn(stats, prevTo);

  let keys = 0;
  let correct = 0;
  let xp = 0;
  let best: { date: string; words: number } | null = null;
  let activeDays = 0;
  for (const d of days) {
    const e = stats.history?.[d];
    if (!e) continue;
    keys += e.keys;
    correct += e.correct;
    xp += e.xp;
    if (e.words > 0) activeDays++;
    if (e.words > 0 && (!best || e.words > best.words)) best = { date: d, words: e.words };
  }

  const week = stats.weeklyMisses?.[isoWeekKey(today)] ?? {};
  const hardest = Object.entries(week)
    .map(([id, misses]) => ({ id, misses }))
    .sort((a, b) => b.misses - a.misses || a.id.localeCompare(b.id))
    .slice(0, 5);

  return {
    from,
    to: today,
    rememberedNow,
    rememberedBefore,
    delta: rememberedNow - rememberedBefore,
    needReview: fadingWordIds(stats.srs, today, 100000).length,
    forecast7: forecastRemembered(stats.srs, today, 7),
    wordsStudied: sumDays(stats, from, today, (d) => d.words),
    prevWordsStudied: sumDays(stats, prevFrom, prevTo, (d) => d.words),
    minutes: Math.round(sumDays(stats, from, today, (d) => d.ms) / 60000),
    prevMinutes: Math.round(sumDays(stats, prevFrom, prevTo, (d) => d.ms) / 60000),
    activeDays,
    accuracy: keys > 0 ? Math.round((correct / keys) * 100) : null,
    xp,
    bestDay: best,
    hardest,
    series: days.map((date) => ({ date, remembered: rememberedOn(stats, date) })),
  };
}
