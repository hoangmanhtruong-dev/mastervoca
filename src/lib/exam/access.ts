/**
 * Phân quyền phòng thi (docs/v3/04): đề đầy đủ là Pro; Free làm được đề ngắn và vài lượt luyện từng phần mỗi ngày.
 * Đề còn là bản thử nghiệm (`draft`) chỉ có ở bản test: mở cho mọi người và không tính vào giới hạn lượt.
 */
import { FREE_EXAM_PART_ROUNDS_PER_DAY } from '@/config/pricing';
import { getActiveProfileId, OWNER_ID } from '@/lib/profiles';
import { localDateString } from '@/lib/dates';
import type { PaperEntry } from '@/lib/exam/catalog';
import type { ExamPaper } from '@/lib/exam/types';

export type ExamAccess = 'ok' | 'pro' | 'limit';

/** Lượt luyện này có bị tính vào giới hạn mỗi ngày không */
export const countsTowardLimit = (paper: Pick<ExamPaper, 'status'>, partId: string | undefined, isPro: boolean): boolean => !isPro && !!partId && paper.status === 'published';

export function examAccess(entry: Pick<PaperEntry, 'access' | 'kind'>, paper: Pick<ExamPaper, 'status'>, partId: string | undefined, isPro: boolean, usedToday: number): ExamAccess {
  if (isPro || paper.status === 'draft') return 'ok';
  // Luyện một phần trong đề Pro vẫn tính như bài luyện miễn phí có giới hạn lượt; làm cả đề thì cần Pro
  if (!partId && (entry.access === 'pro' || entry.kind === 'full')) return 'pro';
  if (countsTowardLimit(paper, partId, isPro) && usedToday >= FREE_EXAM_PART_ROUNDS_PER_DAY) return 'limit';
  return 'ok';
}

const keyFor = (profile: string) => (profile === OWNER_ID ? 'mastervoca_exam_rounds_v1' : `mastervoca_exam_rounds_v1__${profile}`);

export function roundsToday(profile: string = getActiveProfileId(), today: string = localDateString()): number {
  try {
    const v = JSON.parse(localStorage.getItem(keyFor(profile)) ?? 'null') as { date?: string; n?: number } | null;
    return v?.date === today && typeof v.n === 'number' ? v.n : 0;
  } catch {
    return 0;
  }
}

export function addRound(profile: string = getActiveProfileId(), today: string = localDateString()): void {
  try {
    localStorage.setItem(keyFor(profile), JSON.stringify({ date: today, n: roundsToday(profile, today) + 1 }));
  } catch {
    // bỏ qua
  }
}
