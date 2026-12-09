import type { UserStats } from '@/types/vocab';
import { learnedCount } from '@/lib/learning/learned';

export interface PersonalRecords {
  combo: number;
  endless: number;
  bossBest: number;
  bossWins: number;
  bossWeeks: number;
  streak: number;
  learned: number;
  totalXp: number;
}

/** Kỷ lục cá nhân lưu trên máy (không cần đăng nhập) */
export function personalRecords(stats: UserStats): PersonalRecords {
  const boss = Object.values(stats.boss ?? {});
  return {
    combo: stats.highestCombo,
    endless: stats.bestEndless ?? 0,
    bossBest: boss.reduce((m, b) => Math.max(m, b.best), 0),
    bossWins: boss.filter((b) => b.defeated).length,
    bossWeeks: boss.length,
    streak: stats.streak,
    learned: learnedCount(stats.completedWordIds),
    totalXp: stats.xp,
  };
}
