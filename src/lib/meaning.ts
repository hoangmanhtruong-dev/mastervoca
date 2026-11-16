import { VocabWord } from '@/types/vocab';

/**
 * Điểm truy cập DUY NHẤT tới nghĩa của từ. Không đọc `word.vietnamese` trực tiếp ở nơi khác.
 * Trong giao diện React, dùng `useLocale().meaning(word)` (tự theo ngôn ngữ đang chọn).
 *
 * Thêm ngôn ngữ nghĩa mới: mở rộng MeaningLang, thêm bảng định nghĩa như src/data/definitionsEn.ts,
 * rồi bổ sung nhánh ở hàm dưới. Từ không có nghĩa ở ngôn ngữ yêu cầu (ví dụ từ người dùng tự nạp) rơi về tiếng Việt.
 */
export type MeaningLang = 'vi' | 'en';

export const meaningOf = (word: VocabWord, lang: MeaningLang = 'vi'): string => {
  if (lang === 'en') return word.meanings?.en ?? word.vietnamese;
  return word.vietnamese;
};

/** Bản dịch câu ví dụ theo ngôn ngữ. Chuỗi rỗng nghĩa là không có bản dịch (ví dụ tiếng Anh gốc đã đủ). */
export const exampleMeaningOf = (word: VocabWord, lang: MeaningLang = 'vi'): string => {
  if (lang === 'en') return '';
  return word.exampleVi;
};
