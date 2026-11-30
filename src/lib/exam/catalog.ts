/** Danh mục đề trong public/exams. Mỗi đề mới phải khai báo ở đây (test/exam-content.test.ts kiểm tra khớp với ổ đĩa) */
import type { ExamId, ExamPaper, PaperKind } from '@/lib/exam/types';

export interface PaperEntry {
  /** Thư mục trong public/exams */
  path: string;
  exam: ExamId;
  kind: PaperKind;
  /** free: ai cũng làm được; pro: cần gói Pro */
  access: 'free' | 'pro';
}

export const PAPERS: readonly PaperEntry[] = [
  { path: 'toeic/pilot-01', exam: 'toeic', kind: 'pilot', access: 'free' },
  { path: 'toeic/practice-01', exam: 'toeic', kind: 'practice', access: 'free' },
  { path: 'toeic/practice-02', exam: 'toeic', kind: 'practice', access: 'free' },
  { path: 'vstep/practice-01', exam: 'vstep', kind: 'practice', access: 'free' },
];

export const paperUrl = (entry: Pick<PaperEntry, 'path'>, file = 'paper.json'): string => `/exams/${entry.path}/${file}`;

const cache = new Map<string, Promise<ExamPaper>>();

/** Tải một đề (lưu đệm trong phiên) */
export function loadPaper(entry: PaperEntry): Promise<ExamPaper> {
  let p = cache.get(entry.path);
  if (!p) {
    p = fetch(paperUrl(entry)).then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json() as Promise<ExamPaper>;
    });
    p.catch(() => cache.delete(entry.path));
    cache.set(entry.path, p);
  }
  return p;
}

/** Thông tin cấu trúc các phần thi để hiển thị ô "Luyện từng phần" */
export interface PartInfo {
  id: string;
  section: 'listening' | 'reading';
  title: string;
  /** Mô tả ngắn tiếng Việt */
  desc: string;
  /** Số câu trong đề thật */
  official: number;
}

export const EXAM_PARTS: Record<ExamId, readonly PartInfo[]> = {
  toeic: [
    { id: 'toeic-l1', section: 'listening', title: 'Phần 1 · Tranh', desc: 'Nghe 4 câu, chọn câu tả đúng bức tranh', official: 6 },
    { id: 'toeic-l2', section: 'listening', title: 'Phần 2 · Hỏi – đáp', desc: 'Nghe câu hỏi, chọn câu đáp phù hợp', official: 25 },
    { id: 'toeic-l3', section: 'listening', title: 'Phần 3 · Hội thoại', desc: 'Hội thoại ngắn, mỗi bài 3 câu hỏi', official: 39 },
    { id: 'toeic-l4', section: 'listening', title: 'Phần 4 · Bài nói', desc: 'Thông báo, tin nhắn, mỗi bài 3 câu hỏi', official: 30 },
    { id: 'toeic-r5', section: 'reading', title: 'Phần 5 · Điền câu', desc: 'Ngữ pháp và từ vựng trong câu', official: 30 },
    { id: 'toeic-r6', section: 'reading', title: 'Phần 6 · Điền đoạn', desc: 'Điền từ và câu vào đoạn văn', official: 16 },
    { id: 'toeic-r7', section: 'reading', title: 'Phần 7 · Đọc hiểu', desc: 'Bài đơn, bài kép và bài ba', official: 54 },
  ],
  vstep: [
    { id: 'vstep-l1', section: 'listening', title: 'Nghe 1 · Thông báo', desc: 'Thông báo, hướng dẫn ngắn', official: 8 },
    { id: 'vstep-l2', section: 'listening', title: 'Nghe 2 · Hội thoại', desc: 'Hội thoại đời sống, học tập', official: 12 },
    { id: 'vstep-l3', section: 'listening', title: 'Nghe 3 · Bài giảng', desc: 'Bài giảng, bài nói dài', official: 15 },
    { id: 'vstep-r1', section: 'reading', title: 'Đọc · 4 bài', desc: 'Độ khó tăng dần từ bậc 3 đến bậc 5', official: 40 },
  ],
};

export const EXAM_INFO: Record<ExamId, { title: string; tagline: string; full: string }> = {
  toeic: { title: 'TOEIC', tagline: 'Nghe và Đọc · 200 câu · khoảng 2 giờ', full: 'Nghe khoảng 45 phút, Đọc 75 phút' },
  vstep: { title: 'VSTEP', tagline: 'Nghe và Đọc bậc 3–5 · 75 câu · khoảng 100 phút', full: 'Nghe khoảng 40 phút, Đọc 60 phút' },
};
