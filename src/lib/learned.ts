/**
 * "Từ đã thuộc": số từ HỆ THỐNG nằm trong `completedWordIds` (không đếm từ của chủ đề tự nạp hay id cũ không còn tồn tại).
 * Một nguồn duy nhất cho Tổng quan, Thống kê, Kỷ lục. Khác "đã hạ" (từ bắn trúng trong ván/ngày) và "từ khó" (Sổ tay).
 */
const SYSTEM_WORD_ID = /^(?:b(?:0|35|55|70)-\d+|band-[a-z0-9-]+-x\d{2})$/;
/** Từ của bộ luyện thi (TOEIC / IELTS / VSTEP): tính riêng, không lẫn vào "Từ đã thuộc" của lộ trình theo cấp độ */
const EXAM_WORD_ID = /^exam-(?:toeic|ielts|vstep|it|email|finance)-[a-z0-9-]+-x\d{2}$/;

export const isExamWordId = (id: string): boolean => EXAM_WORD_ID.test(id);

export const isSystemWordId = (id: string): boolean => SYSTEM_WORD_ID.test(id);

export const learnedCount = (completedWordIds: readonly string[]): number => new Set(completedWordIds.filter(isSystemWordId)).size;
