import type { VocabWord } from '@/types/vocab';

/** Bỏ dấu tiếng Việt và hạ chữ thường để tìm không phân biệt dấu ("tre em" khớp "trẻ em") */
export const fold = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .trim();

/**
 * Tìm từ vựng theo từ tiếng Anh hoặc nghĩa. Xếp hạng: trùng hẳn > bắt đầu bằng > chứa trong từ > chứa trong nghĩa.
 * Tìm theo nghĩa cần từ 2 ký tự để tránh nhiễu. Cùng điểm thì từ ngắn hơn đứng trước.
 */
export function searchWords(words: readonly VocabWord[], query: string, limit = 8): VocabWord[] {
  const q = fold(query);
  if (!q) return [];
  const scored: { w: VocabWord; score: number }[] = [];
  for (const w of words) {
    const en = fold(w.word);
    let score = 0;
    if (en === q) score = 100;
    else if (en.startsWith(q)) score = 80;
    else if (en.includes(q)) score = 60;
    else if (q.length >= 2 && (fold(w.vietnamese).includes(q) || fold(w.meanings?.en ?? '').includes(q))) score = 40;
    if (score > 0) scored.push({ w, score });
  }
  return scored.sort((a, b) => b.score - a.score || a.w.word.length - b.w.word.length).slice(0, limit).map((x) => x.w);
}

export interface PaletteCommand {
  id: string;
  label: string;
  /** Từ khoá phụ để tìm (tên khác, tiếng Anh...) */
  keywords?: string;
  run: () => void;
}

/** Lọc lệnh theo nhãn và từ khoá; để trống thì trả về tất cả theo thứ tự gốc */
export function searchCommands(commands: readonly PaletteCommand[], query: string): PaletteCommand[] {
  const q = fold(query);
  if (!q) return [...commands];
  return commands
    .map((c) => {
      const label = fold(c.label);
      const hay = `${label} ${fold(c.keywords ?? '')}`;
      const score = label.startsWith(q) ? 3 : label.includes(q) ? 2 : hay.includes(q) ? 1 : 0;
      return { c, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.c);
}
