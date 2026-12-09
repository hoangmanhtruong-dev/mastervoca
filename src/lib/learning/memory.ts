import type { SrsEntry } from '@/types/vocab';
import { addDays, dayNumber } from '@/lib/core/dates';

/** Khoảng cách ôn tập (ngày) theo hộp Leitner 1..5: nguồn duy nhất, StorageService dùng lại */
export const SRS_DAYS = [1, 3, 7, 14, 30];

/** Từ có độ nhớ từ ngưỡng này trở lên được tính là "đang nhớ" */
export const REMEMBER_AT = 0.8;
/** Dưới ngưỡng này là "đã quên" */
export const FORGOT_BELOW = 0.6;
/** Số từ tối đa trong một phiên "Ôn 3 phút" */
export const RESCUE_SIZE = 15;
/** Trả lời sai: coi như đã trôi qua từng này ngày kể từ lần ôn (từ rơi vào vùng "sắp quên") */
export const LAPSE_ELAPSED_DAYS = 3;

/** Độ bền (ngày) của một mục SRS: theo hộp, giảm nhẹ nếu hay sai */
export function stability(e: Pick<SrsEntry, 'box' | 'wrong' | 'seen'>): number {
  const base = SRS_DAYS[Math.min(5, Math.max(1, e.box)) - 1];
  const wrongRate = e.seen > 0 ? Math.min(1, e.wrong / e.seen) : 0;
  return base * (1 - 0.4 * wrongRate);
}

/** Ngày ôn gần nhất. Mục cũ chưa có `last` thì suy ra từ ngày đến hạn */
export function lastReview(e: SrsEntry): string {
  return e.last ?? addDays(e.due, -SRS_DAYS[Math.min(5, Math.max(1, e.box)) - 1]);
}

/** Độ nhớ 0..1 sau t ngày: R = 1 / (1 + t / (9·S)), đúng 0.9 vào lúc đến hạn */
export function retentionAfter(s: number, t: number): number {
  return 1 / (1 + Math.max(0, t) / (9 * s));
}

/** Độ nhớ của một từ vào ngày `today`; null nếu chưa học (hộp 0) */
export function retention(e: SrsEntry, today: string): number | null {
  if (!e || e.box < 1) return null;
  const t = dayNumber(today) - dayNumber(lastReview(e));
  return retentionAfter(stability(e), t);
}

export interface MemorySnapshot {
  /** Từ đang nhớ (R ≥ 0.8) */
  remembered: number;
  /** Từ sắp quên: đang nhớ nhưng sẽ rơi dưới ngưỡng trong 24 giờ tới, hoặc R trong [0.6, 0.8) */
  fading: number;
  /** Từ đã quên (R < 0.6) */
  forgotten: number;
  /** Tổng số từ đã học (hộp ≥ 1) */
  total: number;
}

interface Scored {
  id: string;
  r: number;
  /** R sau 1 ngày nữa */
  next: number;
}

function scored(srs: Record<string, SrsEntry> | undefined, today: string): Scored[] {
  const out: Scored[] = [];
  for (const [id, e] of Object.entries(srs ?? {})) {
    const r = retention(e, today);
    if (r === null) continue;
    out.push({ id, r, next: retention(e, addDays(today, 1)) ?? r });
  }
  return out;
}

const isFading = (s: Scored) => (s.r >= FORGOT_BELOW && s.r < REMEMBER_AT) || (s.r >= REMEMBER_AT && s.next < REMEMBER_AT);

/** "Đang nhớ" gồm cả từ sắp quên nhưng vẫn ≥ 0.8 hôm nay, nên `remembered` + `forgotten` + từ vùng giữa = total */
export function memorySnapshot(srs: Record<string, SrsEntry> | undefined, today: string): MemorySnapshot {
  const list = scored(srs, today);
  return {
    remembered: list.filter((s) => s.r >= REMEMBER_AT).length,
    fading: list.filter(isFading).length,
    forgotten: list.filter((s) => s.r < FORGOT_BELOW).length,
    total: list.length,
  };
}

/** Các từ cần cứu: sắp quên hoặc đã quên, từ yếu nhất trước (dùng cho "Ôn 3 phút") */
export function fadingWordIds(srs: Record<string, SrsEntry> | undefined, today: string, limit = RESCUE_SIZE): string[] {
  return scored(srs, today)
    .filter((s) => isFading(s) || s.r < FORGOT_BELOW)
    .sort((a, b) => a.r - b.r || a.id.localeCompare(b.id))
    .slice(0, limit)
    .map((s) => s.id);
}

/** Dự báo số từ còn nhớ nếu nghỉ học `days` ngày kể từ hôm nay */
export function forecastRemembered(srs: Record<string, SrsEntry> | undefined, today: string, days: number): number {
  return memorySnapshot(srs, addDays(today, days)).remembered;
}

/** Phút ước tính để ôn xong `n` từ (≈ 12 giây một từ), tối thiểu 1 */
export const rescueMinutes = (n: number): number => Math.max(1, Math.round((n * 12) / 60));

/** 3 mức đánh giá trí nhớ cho Trùm cuối tuần: tự nhớ đúng, đúng có hỗ trợ, hoặc sai */
export type BossRecallGrade = 'self' | 'assisted' | 'wrong';

/**
 * Tính mục SRS mới sau một câu Trùm cuối tuần theo 3 mức:
 * - 'self': Tự nhớ đúng -> tăng hộp Leitner (tối đa 5), chống farm tăng nhiều hộp trong cùng 1 ngày
 * - 'assisted': Đúng sau gợi ý / gần đúng có hỗ trợ -> giữ nguyên hộp (tối thiểu 1), kéo lịch ôn sớm (tối đa +1 ngày)
 * - 'wrong': Sai -> về hộp 1, due = hôm nay, last = hôm nay - LAPSE_ELAPSED_DAYS (rớt vùng sắp quên)
 */
export function applyBossSrsGrade(
  prev: SrsEntry | undefined,
  grade: BossRecallGrade,
  today: string,
  now: number = Date.now()
): SrsEntry {
  const baseBox = prev?.box ?? 0;
  const seen = (prev?.seen ?? 0) + 1;
  const wrong = prev?.wrong ?? 0;

  if (grade === 'self') {
    let nextBox: number;
    let nextDue: string;
    if (baseBox === 0) {
      nextBox = 1;
      nextDue = addDays(today, SRS_DAYS[0]);
    } else if (prev!.due <= today || prev!.last !== today) {
      nextBox = Math.min(5, baseBox + 1);
      nextDue = addDays(today, SRS_DAYS[nextBox - 1]);
    } else {
      // Đã tự nhớ đúng trong chính ngày hôm nay và chưa đến hạn mới -> chống farm nhiều hộp/ngày
      nextBox = baseBox;
      nextDue = prev!.due;
    }
    return {
      box: nextBox,
      due: nextDue,
      wrong,
      seen,
      last: today,
      u: now,
    };
  }

  if (grade === 'assisted') {
    const nextBox = Math.max(1, baseBox);
    const earlyDue = prev && prev.box >= 1 && prev.due <= today ? today : addDays(today, 1);
    return {
      box: nextBox,
      due: earlyDue,
      wrong,
      seen,
      last: prev?.last ?? today,
      u: now,
    };
  }

  // grade === 'wrong'
  return {
    box: 1,
    due: today,
    wrong: wrong + 1,
    seen,
    last: addDays(today, -LAPSE_ELAPSED_DAYS),
    u: now,
  };
}
