/** Lịch sử làm đề, lưu trên máy theo từng hồ sơ */
import { getActiveProfileId, OWNER_ID } from '@/lib/profiles';
import type { ExamId } from '@/lib/exam/types';
import type { Answers, Estimate, Tally } from '@/lib/exam/scoring';

export interface Attempt {
  id: string;
  paperPath: string;
  paperId: string;
  paperVersion: number;
  paperTitle: string;
  exam: ExamId;
  mode: 'exam' | 'practice';
  /** Luyện một phần: mã phần */
  partId?: string;
  startedAt: string;
  finishedAt: string;
  seconds: number;
  correct: number;
  total: number;
  estimate: Estimate | null;
  answers: Answers;
  /** Số câu đúng theo từng phần (để tìm phần yếu) */
  byPart?: Record<string, Tally>;
  /** Bài bị đóng giữa chừng rồi làm tiếp: điểm không phản ánh đúng điều kiện thi */
  interrupted?: boolean;
}

const MAX = 50;
const keyFor = (profile: string) => (profile === OWNER_ID ? 'mastervoca_exam_attempts_v1' : `mastervoca_exam_attempts_v1__${profile}`);

function isAttempt(v: unknown): v is Attempt {
  const a = v as Attempt;
  return !!a && typeof a.id === 'string' && typeof a.paperPath === 'string' && typeof a.correct === 'number' && typeof a.total === 'number' && typeof a.finishedAt === 'string' && (a.mode === 'exam' || a.mode === 'practice');
}

export function getAttempts(profile: string = getActiveProfileId()): Attempt[] {
  try {
    const v = JSON.parse(localStorage.getItem(keyFor(profile)) ?? '[]');
    return Array.isArray(v) ? v.filter(isAttempt) : [];
  } catch {
    return [];
  }
}

/** Thêm một lượt làm (mới nhất đứng đầu, giữ tối đa 50) */
export function saveAttempt(a: Attempt, profile: string = getActiveProfileId()): Attempt[] {
  const list = [a, ...getAttempts(profile).filter((x) => x.id !== a.id)].slice(0, MAX);
  try {
    localStorage.setItem(keyFor(profile), JSON.stringify(list));
  } catch {
    // bỏ qua (hết dung lượng, chế độ riêng tư)
  }
  return list;
}
