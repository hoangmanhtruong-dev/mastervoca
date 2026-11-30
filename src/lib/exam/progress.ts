/** Dữ liệu cho biểu đồ tiến bộ (hàm thuần) */
import type { Attempt } from '@/lib/exam/attempts';
import type { ExamId } from '@/lib/exam/types';

/** Số lượt gần nhất được vẽ */
export const MAX_POINTS = 12;

export type SeriesKey = 'total' | 'listening' | 'reading';

export const SERIES: Record<ExamId, readonly SeriesKey[]> = { toeic: ['total'], vstep: ['listening', 'reading'] };

/** Điểm trên thang 10 ứng với ngưỡng của từng bậc VSTEP */
export const VSTEP_BAND_SCORE: Record<3 | 4 | 5, number> = { 3: 4, 4: 6, 5: 8.5 };

export interface ProgressPoint {
  id: string;
  at: string;
  title: string;
  /** Đề ngắn: điểm chỉ là khoảng */
  approx: boolean;
  values: Partial<Record<SeriesKey, number>>;
}

/** Phải trả lời ít nhất từng này phần số câu: nộp gần như để trống thì điểm không nói lên trình độ */
export const MIN_ANSWERED = 0.5;

/**
 * Chỉ lấy lượt phản ánh đúng trình độ: làm cả đề, chế độ thi thật, không bị gián đoạn, quy đổi được điểm.
 * Chế độ luyện hiện đáp án ngay nên điểm cao hơn thực lực.
 * Đầu vào mới nhất đứng đầu; kết quả xếp từ cũ đến mới.
 */
export function progressPoints(attempts: readonly Attempt[], exam: ExamId): ProgressPoint[] {
  const out: ProgressPoint[] = [];
  for (const a of attempts) {
    const e = a.estimate;
    if (a.exam !== exam || a.mode !== 'exam' || a.partId || a.interrupted || !e || e.exam !== exam) continue;
    if (Object.values(a.answers ?? {}).filter((v) => v !== null && v !== undefined).length < a.total * MIN_ANSWERED) continue;
    const values: ProgressPoint['values'] = {};
    if (e.exam === 'toeic') {
      if (e.total !== undefined) values.total = e.total;
    } else {
      if (e.listening !== undefined) values.listening = e.listening;
      if (e.reading !== undefined) values.reading = e.reading;
    }
    if (Object.keys(values).length === 0) continue;
    out.push({ id: a.id, at: a.finishedAt, title: a.paperTitle, approx: e.exam === 'toeic' && !!e.approx, values });
    if (out.length === MAX_POINTS) break;
  }
  return out.reverse();
}

/** Khung dọc của biểu đồ. VSTEP cố định 0–10; TOEIC co theo dữ liệu, làm tròn trăm, rộng tối thiểu 200 điểm */
export function yDomain(exam: ExamId, values: readonly number[]): { min: number; max: number; ticks: number[] } {
  if (exam === 'vstep') return { min: 0, max: 10, ticks: [0, 2.5, 5, 7.5, 10] };
  let min = Math.max(0, Math.floor(Math.min(...values, 990) / 100) * 100);
  let max = Math.min(1000, Math.ceil(Math.max(...values, 10) / 100) * 100);
  while (max - min < 200) {
    if (min > 0) min -= 100;
    if (max - min < 200 && max < 1000) max += 100;
  }
  const step = max - min > 500 ? 200 : 100;
  const ticks: number[] = [];
  for (let v = min; v <= max; v += step) ticks.push(v);
  return { min, max, ticks };
}
