/** Phân tích lịch sử làm đề (hàm thuần) */
import type { Attempt } from '@/lib/exam/attempts';
import type { Tally } from '@/lib/exam/scoring';
import type { ExamId } from '@/lib/exam/types';

/** Chỉ xét các lượt gần đây để phản ánh trình độ hiện tại */
export const RECENT_ATTEMPTS = 10;
/** Phần phải có ít nhất từng này câu đã làm mới đủ để nhận xét */
export const MIN_PART_ITEMS = 5;
/** Từ tỉ lệ đúng này trở lên thì không coi là phần yếu */
export const GOOD_PCT = 80;

export interface WeakPart {
  partId: string;
  pct: number;
  total: number;
}

export function weakestPart(attempts: readonly Attempt[], exam: ExamId): WeakPart | null {
  const sum: Record<string, Tally> = {};
  for (const a of attempts.filter((x) => x.exam === exam).slice(0, RECENT_ATTEMPTS))
    for (const [id, v] of Object.entries(a.byPart ?? {})) {
      const s = (sum[id] ??= { correct: 0, total: 0 });
      s.correct += v.correct;
      s.total += v.total;
    }
  const ranked = Object.entries(sum)
    .filter(([, v]) => v.total >= MIN_PART_ITEMS)
    .map(([partId, v]) => ({ partId, pct: Math.round((v.correct / v.total) * 100), total: v.total }))
    .sort((a, b) => a.pct - b.pct);
  return ranked[0] && ranked[0].pct < GOOD_PCT ? ranked[0] : null;
}

/** Lượt gần nhất có điểm ước lượng của kỳ thi này */
export const latestScored = (attempts: readonly Attempt[], exam: ExamId): Attempt | undefined => attempts.find((a) => a.exam === exam && !!a.estimate);
