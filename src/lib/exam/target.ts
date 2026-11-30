/** Điểm mục tiêu của kỳ thi: TOEIC theo thang điểm, VSTEP theo bậc */
import type { LearningGoal } from '@/lib/roadmap';
import type { ExamId } from '@/lib/exam/types';

/** Kỳ thi có phòng thi mà mục tiêu nhắm tới; null với mục tiêu khác (kể cả IELTS, chưa có phòng thi) */
export const examOfGoal = (goal: Pick<LearningGoal, 'pack'> | undefined): ExamId | null => (goal?.pack === 'toeic' || goal?.pack === 'vstep' ? goal.pack : null);

export function targetText(goal: Pick<LearningGoal, 'pack' | 'targetScore' | 'targetLevel'>, t: (key: string, vars?: Record<string, string | number>) => string): string | null {
  if (goal.pack === 'toeic' && goal.targetScore) return String(goal.targetScore);
  if (goal.pack === 'vstep' && goal.targetLevel) return t('Bậc {n}', { n: goal.targetLevel });
  return null;
}
