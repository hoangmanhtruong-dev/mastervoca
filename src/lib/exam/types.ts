/**
 * Schema đề thi (phòng thi v3). Xem docs/v3/04-exam-room.md.
 * Dữ liệu đề nằm ở public/exams/<exam>/<paper>/paper.json; âm thanh tạo bằng tools/tts/exam_tts.py.
 */

export type ExamId = 'toeic' | 'vstep';
export type PaperKind = 'full' | 'mini' | 'practice' | 'pilot';
/** draft: đang soạn, chưa được phát hành; published: mọi câu đều phải đã duyệt */
export type PaperStatus = 'draft' | 'published';

/** Vai đọc trong kịch bản. Tool TTS ánh xạ sang giọng cụ thể */
export type Voice = 'narrator' | 'man-us' | 'woman-us' | 'man-uk' | 'woman-uk' | 'woman2-us';

export interface ScriptLine {
  voice: Voice;
  text: string;
  /** Khoảng lặng sau câu (giây) */
  pauseAfter?: number;
  /** Đánh dấu dòng đọc câu hỏi số `item` (để nghe lại đúng câu đó ở màn xem lại) */
  item?: string;
}

export interface AudioRef {
  /** Đường dẫn tương đối trong thư mục đề */
  file: string;
  start: number;
  end: number;
}

export interface ImageRef {
  file: string;
  alt: string;
  credit: string;
}

export interface Review {
  status: 'approved' | 'needs-fix' | 'rejected';
  at: string;
  /** Thời gian duyệt câu này (giây), để đo công */
  seconds: number;
  note?: string;
}

export interface Item {
  id: string;
  /** Câu hỏi in ra (TOEIC phần 1, 2 không in) */
  prompt?: string;
  options: string[];
  answer: number;
  /** Đáp án chỉ được đọc, không in (TOEIC phần 1, 2) */
  spokenOptions?: boolean;
  explanationVi: string;
  wordIds: string[];
  skill: string;
  level: 'easy' | 'medium' | 'hard';
  audio?: AudioRef;
  review?: Review;
}

export interface ItemGroup {
  id: string;
  script?: ScriptLine[];
  passage?: string;
  image?: ImageRef;
  audio?: AudioRef;
  items: Item[];
}

export interface ExamPart {
  /** 'toeic-l1'...'toeic-l4', 'toeic-r5'...; 'vstep-l1'... */
  id: string;
  title: string;
  directionsVi: string;
  groups: ItemGroup[];
}

export interface ExamSection {
  id: 'listening' | 'reading';
  /** Tổng thời gian (giây); phần nghe tính theo độ dài âm thanh */
  seconds: number;
  parts: ExamPart[];
}

export interface Credit {
  what: string;
  source: string;
  license: string;
}

export interface ExamPaper {
  id: string;
  exam: ExamId;
  kind: PaperKind;
  status: PaperStatus;
  version: number;
  title: string;
  sections: ExamSection[];
  credits: Credit[];
}

/** Số lựa chọn bắt buộc theo phần thi */
export const OPTION_COUNT: Record<string, number> = {
  'toeic-l1': 4,
  'toeic-l2': 3,
  'toeic-l3': 4,
  'toeic-l4': 4,
  'toeic-r5': 4,
  'toeic-r6': 4,
  'toeic-r7': 4,
  'vstep-l1': 4,
  'vstep-l2': 4,
  'vstep-l3': 4,
  'vstep-r1': 4,
};

export const itemsOf = (paper: ExamPaper): { part: ExamPart; group: ItemGroup; item: Item }[] =>
  paper.sections.flatMap((s) => s.parts.flatMap((part) => part.groups.flatMap((group) => group.items.map((item) => ({ part, group, item })))));
