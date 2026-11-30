/**
 * Bài đang làm dở: lưu sau mỗi thay đổi để tắt app hay mất điện vẫn làm tiếp được. Mỗi hồ sơ giữ một bài.
 * Bấm Thoát (có xác nhận) hoặc nộp bài thì xoá.
 */
import { getActiveProfileId, OWNER_ID } from '@/lib/profiles';
import { PAPERS } from '@/lib/exam/catalog';
import type { Answers } from '@/lib/exam/scoring';

export interface ExamDraft {
  paperPath: string;
  paperVersion: number;
  paperTitle: string;
  mode: 'exam' | 'practice';
  partId?: string;
  startedAt: string;
  /** Số giây đã làm (không tính thời gian app tắt) */
  elapsed: number;
  answers: Answers;
  flags: string[];
  view: number;
  /** Thi thật: nhóm đang phát; null khi phần nghe đã hết */
  playIdx: number | null;
}

const keyFor = (profile: string) => (profile === OWNER_ID ? 'mastervoca_exam_draft_v1' : `mastervoca_exam_draft_v1__${profile}`);

export function sanitizeDraft(v: unknown): ExamDraft | null {
  const d = v as Partial<ExamDraft> | null;
  if (!d || typeof d !== 'object') return null;
  if (typeof d.paperPath !== 'string' || !PAPERS.some((p) => p.path === d.paperPath)) return null;
  if ((d.mode !== 'exam' && d.mode !== 'practice') || typeof d.paperVersion !== 'number' || typeof d.startedAt !== 'string') return null;
  if (!d.answers || typeof d.answers !== 'object' || !Array.isArray(d.flags)) return null;
  const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? Math.floor(x) : 0);
  return {
    paperPath: d.paperPath,
    paperVersion: d.paperVersion,
    paperTitle: typeof d.paperTitle === 'string' ? d.paperTitle : '',
    mode: d.mode,
    ...(typeof d.partId === 'string' ? { partId: d.partId } : {}),
    startedAt: d.startedAt,
    elapsed: num(d.elapsed),
    answers: Object.fromEntries(Object.entries(d.answers).filter(([, a]) => Number.isInteger(a))) as Answers,
    flags: d.flags.filter((x): x is string => typeof x === 'string'),
    view: num(d.view),
    playIdx: typeof d.playIdx === 'number' && d.playIdx >= 0 ? Math.floor(d.playIdx) : null,
  };
}

export function getDraft(profile: string = getActiveProfileId()): ExamDraft | null {
  try {
    return sanitizeDraft(JSON.parse(localStorage.getItem(keyFor(profile)) ?? 'null'));
  } catch {
    return null;
  }
}

export function saveDraft(d: ExamDraft, profile: string = getActiveProfileId()): void {
  try {
    localStorage.setItem(keyFor(profile), JSON.stringify(d));
  } catch {
    // bỏ qua (hết dung lượng, chế độ riêng tư)
  }
}

export function clearDraft(profile: string = getActiveProfileId()): void {
  try {
    localStorage.removeItem(keyFor(profile));
  } catch {
    // bỏ qua
  }
}
