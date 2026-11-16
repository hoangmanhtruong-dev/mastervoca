import type { LevelBand, UserStats, VocabWord } from '@/types/vocab';

export type NotebookSort = 'wrong' | 'new' | 'forget';

export interface NotebookFilter {
  sort: NotebookSort;
  band: LevelBand | 'all';
  pos: VocabWord['partOfSpeech'] | 'all';
}

export const DEFAULT_FILTER: NotebookFilter = { sort: 'wrong', band: 'all', pos: 'all' };

/**
 * Lọc và sắp xếp các từ trong Sổ tay.
 * - wrong: sai nhiều nhất trước
 * - new: mới thêm vào sổ trước
 * - forget: sắp quên (đến hạn ôn sớm nhất) trước
 */
export function filterHardWords(words: readonly VocabWord[], stats: UserStats, f: NotebookFilter): VocabWord[] {
  const order = new Map(stats.mistypedWordIds.map((id, i) => [id, i]));
  const srs = stats.srs ?? {};
  const list = words.filter((w) => order.has(w.id) && (f.band === 'all' || w.band === f.band) && (f.pos === 'all' || w.partOfSpeech === f.pos));
  const wrong = (w: VocabWord) => srs[w.id]?.wrong ?? 0;
  const due = (w: VocabWord) => srs[w.id]?.due ?? '9999-12-31';
  const idx = (w: VocabWord) => order.get(w.id) ?? 0;
  return list.sort((a, b) => {
    if (f.sort === 'new') return idx(b) - idx(a);
    if (f.sort === 'forget') return due(a).localeCompare(due(b)) || wrong(b) - wrong(a) || idx(a) - idx(b);
    return wrong(b) - wrong(a) || idx(b) - idx(a);
  });
}

/** Số từ thật sự hiển thị trong Sổ tay: chỉ tính các từ còn tồn tại trong dữ liệu (bỏ id của chủ đề đã xoá). Dùng chung cho mọi huy hiệu đếm. */
export const hardWordsOf = (words: readonly VocabWord[], stats: UserStats): VocabWord[] => filterHardWords(words, stats, DEFAULT_FILTER);

export const RECENT_DAYS = 7;

/** Tóm tắt: sai nhiều lần (từ 3 lần) và mới thêm gần đây (sai lần gần nhất trong RECENT_DAYS ngày qua) */
export function notebookSummary(list: readonly VocabWord[], stats: UserStats, now: number): { total: number; repeated: number; recent: number } {
  const cutoff = now - RECENT_DAYS * 86400000;
  let repeated = 0;
  let recent = 0;
  for (const w of list) {
    const e = stats.srs?.[w.id];
    if ((e?.wrong ?? 0) >= 3) repeated++;
    if ((e?.u ?? 0) >= cutoff) recent++;
  }
  return { total: list.length, repeated, recent };
}
