import type { VocabWord } from '@/types/vocab';

/** XP thưởng khi gõ đúng một từ (mỗi từ một lần mỗi ngày) */
export const SPELL_XP = 5;

/** Gợi ý chữ cái: giữ chữ đầu và phần cuối, che các chữ ngay sau chữ đầu. "airport" -> "a _ _ p o r t" */
export function spellHint(word: string): string {
  return word
    .split(' ')
    .map((part) => {
      const letters = part.split('');
      const hide = Math.floor(letters.length / 3);
      return letters.map((ch, i) => (i >= 1 && i <= hide && /[a-z]/i.test(ch) ? '_' : ch)).join(' ');
    })
    .join('   ');
}

const norm = (s: string) => s.toLowerCase().replace(/[-\s]+/g, ' ').trim();

/** So khớp bài gõ với từ: không phân biệt hoa thường, gạch nối và khoảng trắng coi như nhau */
export const isSpellingCorrect = (input: string, word: string): boolean => norm(input) === norm(word);

export interface WordFamily {
  /** root: cùng gốc từ (ví dụ nutrition / nutritionist); topic: cùng chủ đề khi không có từ cùng gốc */
  kind: 'root' | 'topic';
  words: VocabWord[];
}

/** Từ gia đình: các từ khác cùng gốc trong toàn bộ dữ liệu; nếu không có thì lấy các từ cùng chủ đề */
export function wordFamily(word: VocabWord, pool: readonly VocabWord[], topicWords: readonly VocabWord[], max = 4): WordFamily {
  const w = word.word.toLowerCase();
  const stem = w.length >= 7 ? w.slice(0, w.length - 3) : w.length >= 5 ? w.slice(0, w.length - 1) : w;
  const seen = new Set<string>([w]);
  const root: VocabWord[] = [];
  if (stem.length >= 4) {
    for (const x of pool) {
      const xw = x.word.toLowerCase();
      if (seen.has(xw) || !xw.startsWith(stem)) continue;
      seen.add(xw);
      root.push(x);
      if (root.length >= max) break;
    }
  }
  if (root.length > 0) return { kind: 'root', words: root };
  const topic = topicWords.filter((x) => x.id !== word.id).slice(0, max);
  return { kind: 'topic', words: topic };
}

/** Một số thành tố ghép từ quen thuộc (nghĩa tiếng Việt) để tự sinh mẹo "air + port" */
const PARTS: Record<string, string> = {
  air: 'không khí', port: 'cảng', sun: 'mặt trời', rain: 'mưa', book: 'sách', fire: 'lửa', water: 'nước', home: 'nhà', house: 'nhà',
  work: 'việc', school: 'trường', class: 'lớp', room: 'phòng', foot: 'chân', ball: 'bóng', day: 'ngày', night: 'đêm', light: 'ánh sáng',
  hand: 'tay', bed: 'giường', sea: 'biển', side: 'bên', man: 'người', time: 'thời gian', back: 'sau', down: 'xuống', up: 'lên',
  head: 'đầu', eye: 'mắt', ear: 'tai', mail: 'thư', post: 'bưu', board: 'bảng', paper: 'giấy', sand: 'cát', star: 'sao', moon: 'trăng',
  snow: 'tuyết', wind: 'gió', tree: 'cây', farm: 'nông trại', land: 'đất', ship: 'tàu', car: 'xe', bus: 'xe buýt', ground: 'mặt đất',
  way: 'đường', road: 'đường', line: 'tuyến', shop: 'cửa hàng', store: 'kho', market: 'chợ', word: 'từ', milk: 'sữa', cake: 'bánh',
  cream: 'kem', ice: 'đá', hair: 'tóc', pass: 'qua', bird: 'chim', fish: 'cá', flower: 'hoa', key: 'chìa khoá', walk: 'đi bộ', play: 'chơi',
};

const SUFFIX: [string, string][] = [
  ['tion', 'hành động / quá trình'], ['sion', 'hành động / quá trình'], ['ment', 'kết quả / hành động'], ['ness', 'trạng thái'],
  ['ful', 'đầy'], ['less', 'không có'], ['able', 'có thể'], ['ible', 'có thể'], ['ist', 'người làm nghề'], ['ity', 'tính chất'],
  ['ize', 'làm cho'], ['ship', 'tình trạng / mối quan hệ'], ['hood', 'giai đoạn / trạng thái'], ['ous', 'có tính'], ['ly', 'một cách'],
];
const PREFIX: [string, string][] = [
  ['inter', 'giữa'], ['super', 'siêu / trên'], ['trans', 'xuyên qua'], ['under', 'dưới / thiếu'], ['over', 'quá'], ['anti', 'chống'],
  ['dis', 'không / ngược'], ['mis', 'sai'], ['non', 'không'], ['pre', 'trước'], ['sub', 'dưới'], ['un', 'không'], ['re', 'lại'],
];

export type Mnemonic =
  | { kind: 'compound'; a: string; aVi: string; b: string; bVi: string }
  | { kind: 'suffix'; stem: string; part: string; vi: string }
  | { kind: 'prefix'; part: string; vi: string; rest: string }
  | { kind: 'shape'; length: number; first: string; tail: string };

/** Mẹo nhớ tự sinh (dữ liệu có cấu trúc để giao diện dịch theo ngôn ngữ): ghép từ (air + port), hậu tố / tiền tố quen thuộc, hoặc hình dạng chữ */
export function mnemonicFor(word: string): Mnemonic {
  const w = word.toLowerCase();
  if (!w.includes(' ') && !w.includes('-')) {
    for (let i = 3; i <= w.length - 3; i++) {
      const a = w.slice(0, i);
      const b = w.slice(i);
      if (PARTS[a] && PARTS[b]) return { kind: 'compound', a, aVi: PARTS[a], b, bVi: PARTS[b] };
    }
    for (const [suf, vi] of SUFFIX) {
      const stem = w.slice(0, w.length - suf.length);
      if (w.endsWith(suf) && stem.length >= 4) return { kind: 'suffix', stem, part: suf, vi };
    }
    for (const [pre, vi] of PREFIX) {
      const rest = w.slice(pre.length);
      if (w.startsWith(pre) && rest.length >= 4) return { kind: 'prefix', part: pre, vi, rest };
    }
  }
  const letters = w.replace(/[^a-z]/g, '');
  return { kind: 'shape', length: letters.length, first: letters[0] ?? '', tail: letters.slice(-Math.min(3, Math.max(1, letters.length - 1))) };
}
