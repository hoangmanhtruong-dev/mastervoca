/** Chấm bài và quy đổi điểm ước lượng (hàm thuần). Không phải điểm chính thức */
import { itemsOf, type ExamId, type ExamPaper, type ExamPart, type Item, type ItemGroup } from '@/lib/exam/types';

export type Answers = Record<string, number | null | undefined>;

export interface Row {
  part: ExamPart;
  group: ItemGroup;
  item: Item;
  /** Số thứ tự câu trong đề (từ 1) */
  no: number;
  section: 'listening' | 'reading';
}

/** Danh sách câu theo thứ tự đề, có thể lọc theo một phần */
export function rowsOf(paper: ExamPaper, partId?: string): Row[] {
  const out: Row[] = [];
  let no = 0;
  for (const s of paper.sections)
    for (const part of s.parts)
      for (const group of part.groups)
        for (const item of group.items) {
          no++;
          if (!partId || part.id === partId) out.push({ part, group, item, no, section: s.id });
        }
  return out;
}

export interface Tally {
  correct: number;
  total: number;
}

export interface Graded {
  correct: number;
  total: number;
  answered: number;
  byPart: Record<string, Tally>;
  bySection: Partial<Record<'listening' | 'reading', Tally>>;
  bySkill: Record<string, Tally>;
  wrongIds: string[];
  /** Điểm ước lượng theo thang của kỳ thi; null khi đề quá ngắn để ước lượng */
  estimate: Estimate | null;
}

export type Estimate =
  /** approx: đề ngắn, chỉ nên hiện thành khoảng điểm */
  | { exam: 'toeic'; listening?: number; reading?: number; total?: number; approx?: boolean }
  | { exam: 'vstep'; listening?: number; reading?: number };

const add = (t: Record<string, Tally>, key: string, ok: boolean) => {
  const v = (t[key] ??= { correct: 0, total: 0 });
  v.total++;
  if (ok) v.correct++;
};

/** TOEIC: mỗi kỹ năng 5–495, tuyến tính, làm tròn bội số 5 */
export const toeicScale = (correct: number, total: number): number => (total ? Math.round((5 + (correct / total) * 490) / 5) * 5 : 5);
/** VSTEP: thang 10 cho từng kỹ năng, làm tròn 0,5 */
export const vstepScale = (correct: number, total: number): number => (total ? Math.round((correct / total) * 20) / 2 : 0);

/** Bậc ứng với điểm thang 10 của một kỹ năng; null khi dưới 4,0 (chưa đạt bậc 3) */
export const vstepBand = (score: number): 3 | 4 | 5 | null => (score >= 8.5 ? 5 : score >= 6 ? 4 : score >= 4 ? 3 : null);

/** Đề ngắn: nửa độ rộng của khoảng điểm TOEIC, cho tổng điểm và cho từng kỹ năng */
export const APPROX_SPREAD = { total: 50, section: 25 };

/** Điểm TOEIC để hiển thị: một số, hoặc một khoảng với đề ngắn */
export function toeicText(score: number, approx: boolean | undefined, kind: 'total' | 'section'): string {
  if (!approx) return String(score);
  const spread = APPROX_SPREAD[kind];
  const [min, max] = kind === 'total' ? [10, 990] : [5, 495];
  return `${Math.max(min, score - spread)}–${Math.min(max, score + spread)}`;
}

/** Đề dưới ngưỡng này thì không quy đổi điểm, chỉ hiện số câu đúng */
export const MIN_ITEMS_FOR_ESTIMATE = 15;

export function grade(paper: ExamPaper, answers: Answers, rows: Row[] = rowsOf(paper)): Graded {
  const byPart: Record<string, Tally> = {};
  const bySkill: Record<string, Tally> = {};
  const bySectionRaw: Record<string, Tally> = {};
  const wrongIds: string[] = [];
  let correct = 0;
  let answered = 0;
  for (const { part, item, section } of rows) {
    const a = answers[item.id];
    if (a !== null && a !== undefined) answered++;
    const ok = a === item.answer;
    if (ok) correct++;
    else wrongIds.push(item.id);
    add(byPart, part.id, ok);
    add(bySkill, item.skill, ok);
    add(bySectionRaw, section, ok);
  }
  const bySection = bySectionRaw as Graded['bySection'];
  // Chỉ quy đổi điểm khi làm cả đề: một phần riêng lẻ không đại diện cho cả kỹ năng
  const whole = rows.length === rowsOf(paper).length;
  let estimate = whole ? estimateOf(paper.exam, bySection) : null;
  if (estimate?.exam === 'toeic' && paper.kind === 'mini') estimate = { ...estimate, approx: true };
  return { correct, total: rows.length, answered, byPart, bySection, bySkill, wrongIds, estimate };
}

export function estimateOf(exam: ExamId, bySection: Graded['bySection']): Estimate | null {
  const l = bySection.listening;
  const r = bySection.reading;
  const enough = (t?: Tally) => !!t && t.total >= MIN_ITEMS_FOR_ESTIMATE;
  if (!enough(l) && !enough(r)) return null;
  if (exam === 'toeic') {
    const listening = enough(l) ? toeicScale(l!.correct, l!.total) : undefined;
    const reading = enough(r) ? toeicScale(r!.correct, r!.total) : undefined;
    return { exam, listening, reading, total: listening !== undefined && reading !== undefined ? listening + reading : undefined };
  }
  return { exam, listening: enough(l) ? vstepScale(l!.correct, l!.total) : undefined, reading: enough(r) ? vstepScale(r!.correct, r!.total) : undefined };
}

/** Từ vựng gắn với các câu sai (không trùng) */
export function wrongWordIds(paper: ExamPaper, wrongIds: readonly string[]): string[] {
  const wrong = new Set(wrongIds);
  return [...new Set(itemsOf(paper).filter((x) => wrong.has(x.item.id)).flatMap((x) => x.item.wordIds))];
}

export const pct = (t?: Tally): number => (t && t.total ? Math.round((t.correct / t.total) * 100) : 0);
