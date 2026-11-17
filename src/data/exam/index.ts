import type { LevelBand, Topic } from '@/types/vocab';
import { parseExtraLine } from '@/data/extraWords';
import { TOEIC_TOPICS } from './toeic';
import { IELTS_TOPICS } from './ielts';
import { VSTEP_TOPICS } from './vstep';
import { IT_TOPICS } from './it';
import { EMAIL_TOPICS } from './email';
import { FINANCE_TOPICS } from './finance';

/** Ba bộ luyện thi và ba bộ từ chuyên ngành (gói nội dung: Pro hoặc mua bằng XP ở Cửa hàng) */
export type ExamId = 'toeic' | 'ielts' | 'vstep' | 'it' | 'email' | 'finance';

/**
 * Một chủ đề trong bộ luyện thi. Mỗi dòng cùng định dạng gọn với từ bổ sung (src/data/extraWords.ts):
 * `word|ipa|loại từ|nghĩa tiếng Việt|cụm từ|câu ví dụ|dịch câu ví dụ|định nghĩa tiếng Anh`.
 * Chỉ THÊM vào cuối `lines`: id từ sinh theo thứ tự (`exam-<exam>-<slug>-x01`...) và đã lưu trong tiến độ người học.
 */
export interface ExamTopicDef {
  slug: string;
  title: string;
  titleVi: string;
  description: string;
  icon: string;
  /** Cấp độ ước lượng của chủ đề (theo CEFR của đa số từ) */
  band: LevelBand;
  lines: string[];
  /** Đã được kiểm duyệt: agy (tự động) hoặc người */
  reviewed?: 'agy' | 'human';
}

export interface ExamInfo {
  id: ExamId;
  title: string;
  description: string;
  /** 'pack' = bộ từ chuyên ngành, mua được bằng XP (id vật phẩm cửa hàng: `pack-<id>`) */
  kind: 'exam' | 'pack';
}

export const EXAMS: readonly ExamInfo[] = [
  { id: 'toeic', kind: 'exam', title: 'TOEIC', description: 'Từ vựng công sở, kinh doanh, du lịch, đời sống (danh sách TOEIC Service List)' },
  { id: 'ielts', kind: 'exam', title: 'IELTS', description: 'Từ vựng học thuật cho Reading, Writing (danh sách New Academic Word List)' },
  { id: 'vstep', kind: 'exam', title: 'VSTEP', description: 'Từ vựng bậc 3–5 (B1–C1) theo khung CEFR cho kỳ thi VSTEP' },
  { id: 'it', kind: 'pack', title: 'IT', description: 'Từ vựng công nghệ thông tin: phần cứng, mạng, lập trình, an ninh mạng' },
  { id: 'email', kind: 'pack', title: 'Email công việc', description: 'Từ và mẫu câu để viết email chuyên nghiệp: mở đầu, yêu cầu, hẹn họp, kết thư' },
  { id: 'finance', kind: 'pack', title: 'Tài chính', description: 'Từ vựng ngân hàng, kế toán, đầu tư, thuế và kinh tế' },
];

const DEFS: Record<ExamId, ExamTopicDef[]> = { toeic: TOEIC_TOPICS, ielts: IELTS_TOPICS, vstep: VSTEP_TOPICS, it: IT_TOPICS, email: EMAIL_TOPICS, finance: FINANCE_TOPICS };

/** Id vật phẩm cửa hàng của một bộ từ chuyên ngành, và ngược lại */
export const packItemId = (exam: ExamId): string => `pack-${exam}`;

/** Chủ đề của các bộ luyện thi, dựng từ dữ liệu gọn; từ đã gắn định nghĩa tiếng Anh (`meanings.en`) */
export const EXAM_TOPICS: Topic[] = (Object.keys(DEFS) as ExamId[]).flatMap((exam) =>
  DEFS[exam].map((d) => {
    const base = { id: `exam-${exam}-${d.slug}`, band: d.band, title: d.title };
    return {
      ...base,
      exam,
      titleVi: d.titleVi,
      description: d.description,
      icon: d.icon,
      words: d.lines.map((line, i) => {
        const { word, definitionEn } = parseExtraLine(base, line, i);
        return { ...word, meanings: { vi: word.vietnamese, ...(definitionEn ? { en: definitionEn } : {}) } };
      }),
    };
  })
);

export const examTopicsOf = (exam: ExamId, topics: readonly Topic[] = EXAM_TOPICS): Topic[] => topics.filter((t) => t.exam === exam);
