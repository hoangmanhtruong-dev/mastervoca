import type { VocabWord } from '@/types/vocab';
import type { Rng } from '@/lib/core/rng';
import { shuffle } from '@/lib/core/rng';

/**
 * Nối chữ trong lưới (Word Search):
 * Mỗi từ nằm trên MỘT ĐƯỜNG THẲNG gồm 8 hướng (ngang trái/phải, dọc lên/xuống, 4 đường chéo),
 * đọc liên tục xuôi hoặc ngược, mỗi ô dùng một lần.
 * Các từ có thể cắt nhau chỉ khi trùng đúng chữ cái.
 */

export const GRID_SIZE = 7;
export const MIN_WORDS = 4;
export const MAX_WORDS = 7;

export type Cell = readonly [row: number, col: number];
export type Direction8 = readonly [dr: number, dc: number];

export interface PlacedWord {
  word: VocabWord;
  text: string;
  path: Cell[];
  dir?: Direction8;
}

export interface WordGrid {
  size: number;
  /** letters[r][c] */
  letters: string[][];
  placed: PlacedWord[];
}

export const DIRS_8: readonly Direction8[] = [
  [0, 1],   // ngang phải (east)
  [0, -1],  // ngang trái (west - ngược)
  [1, 0],   // dọc xuống (south)
  [-1, 0],  // dọc lên (north - ngược)
  [1, 1],   // chéo xuống phải (southeast)
  [-1, -1], // chéo lên trái (northwest - ngược)
  [1, -1],  // chéo xuống trái (southwest)
  [-1, 1],  // chéo lên phải (northeast - ngược)
] as const;

export const DIRS = DIRS_8;

export const isGridWord = (w: string): boolean => /^[a-z]{3,8}$/i.test(w);

export const adjacent = (a: Cell, b: Cell): boolean =>
  Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])) === 1;

export const sameCell = (a: Cell, b: Cell): boolean => a[0] === b[0] && a[1] === b[1];

export const cellKey = (c: Cell): string => `${c[0]},${c[1]}`;

/**
 * Trả về danh sách ô trên đường thẳng hợp lệ theo 8 hướng từ a đến b.
 * Nếu không nằm trên cùng một đường thẳng (ngang, dọc, chéo), trả về null.
 */
export function lineCells(a: Cell, b: Cell): Cell[] | null {
  const dr = b[0] - a[0];
  const dc = b[1] - a[1];
  if (dr === 0 && dc === 0) return [[a[0], a[1]]];

  const absR = Math.abs(dr);
  const absC = Math.abs(dc);

  let stepR = 0;
  let stepC = 0;
  let steps = 0;

  if (dr === 0 && dc !== 0) {
    stepC = dc > 0 ? 1 : -1;
    steps = absC;
  } else if (dr !== 0 && dc === 0) {
    stepR = dr > 0 ? 1 : -1;
    steps = absR;
  } else if (absR === absC && absR !== 0) {
    stepR = dr > 0 ? 1 : -1;
    stepC = dc > 0 ? 1 : -1;
    steps = absR;
  } else {
    return null;
  }

  const cells: Cell[] = [];
  for (let i = 0; i <= steps; i++) {
    cells.push([a[0] + i * stepR, a[1] + i * stepC]);
  }
  return cells;
}

/**
 * Hít (snap) con trỏ về đường thẳng gần nhất theo 8 hướng từ ô bắt đầu `start`.
 * Giới hạn trong kích thước lưới `size` (mặc định GRID_SIZE).
 */
export function snapLine(
  start: Cell,
  pointer: Cell | readonly [number, number],
  size: number = GRID_SIZE
): Cell[] {
  const dr = pointer[0] - start[0];
  const dc = pointer[1] - start[1];
  if (dr === 0 && dc === 0) return [[start[0], start[1]]];

  // Góc theo radians (-PI đến PI]
  const angle = Math.atan2(dr, dc);
  // Làm tròn về 1 trong 8 hướng (mỗi hướng 45 độ = PI/4)
  const octant = Math.round(angle / (Math.PI / 4));

  let stepR = 0;
  let stepC = 0;
  if (octant === 0) {
    stepR = 0;
    stepC = 1;
  } else if (octant === 1) {
    stepR = 1;
    stepC = 1;
  } else if (octant === 2) {
    stepR = 1;
    stepC = 0;
  } else if (octant === 3) {
    stepR = 1;
    stepC = -1;
  } else if (octant === 4 || octant === -4) {
    stepR = 0;
    stepC = -1;
  } else if (octant === -3) {
    stepR = -1;
    stepC = -1;
  } else if (octant === -2) {
    stepR = -1;
    stepC = 0;
  } else if (octant === -1) {
    stepR = -1;
    stepC = 1;
  }

  const maxDist = Math.max(Math.abs(dr), Math.abs(dc));
  const steps = Math.max(1, Math.round(maxDist));

  const cells: Cell[] = [];
  for (let i = 0; i <= steps; i++) {
    const r = start[0] + i * stepR;
    const c = start[1] + i * stepC;
    if (size > 0 && (r < 0 || r >= size || c < 0 || c >= size)) break;
    cells.push([r, c]);
  }

  return cells.length > 0 ? cells : [[start[0], start[1]]];
}

/** Một đường chọn có hợp lệ không: các ô liền kề, không lặp ô */
export function isValidPath(path: readonly Cell[]): boolean {
  const seen = new Set<string>();
  for (let i = 0; i < path.length; i++) {
    const k = cellKey(path[i]);
    if (seen.has(k)) return false;
    seen.add(k);
    if (i > 0 && !adjacent(path[i - 1], path[i])) return false;
  }
  return path.length > 0;
}

export const spell = (grid: WordGrid, path: readonly Cell[]): string =>
  path.map(([r, c]) => grid.letters[r]?.[c] ?? '').join('');

/**
 * Kiểm tra đường vừa chọn có khớp một từ chưa tìm không.
 * Hỗ trợ khớp cả xuôi lẫn NGƯỢC theo đường thẳng.
 */
export function matchSelection(
  grid: WordGrid,
  path: readonly Cell[],
  found: ReadonlySet<string>
): PlacedWord | null {
  if (path.length < 2) return null;
  const line = lineCells(path[0], path[path.length - 1]);
  if (!line || line.length !== path.length) return null;
  for (let i = 0; i < path.length; i++) {
    if (path[i][0] !== line[i][0] || path[i][1] !== line[i][1]) return null;
  }

  const forward = spell(grid, path);
  const backward = forward.split('').reverse().join('');

  const hitForward = grid.placed.find((p) => p.text === forward && !found.has(p.text));
  if (hitForward) return hitForward;

  const hitBackward = grid.placed.find((p) => p.text === backward && !found.has(p.text));
  if (hitBackward) return hitBackward;

  return null;
}

interface PlacementCandidate {
  r0: number;
  c0: number;
  dir: Direction8;
  path: Cell[];
  overlaps: number;
}

/**
 * Sinh một lưới giấu các từ trong `words` theo 8 hướng thẳng.
 * Ưu tiên đa dạng hướng (phải có cả chéo và ngược), từ có thể cắt nhau nếu trùng đúng chữ cái.
 * Ô trống còn lại điền chữ ngẫu nhiên từ pool chữ cái.
 * Nhận `rng` để kết quả test hoàn toàn xác định.
 */
export function generateGrid(
  words: readonly VocabWord[],
  opts: { size?: number; count?: number; rng?: Rng; ordered?: readonly VocabWord[] } = {}
): WordGrid | null {
  const { size = GRID_SIZE, count = 6, rng = Math.random } = opts;

  const seen = new Set<string>();
  const candidates = (opts.ordered ?? shuffle(words, rng)).filter((w) => {
    const t = w.word.toLowerCase();
    if (!isGridWord(t) || seen.has(t)) return false;
    seen.add(t);
    return true;
  });

  const targetCount = Math.min(MAX_WORDS, Math.max(MIN_WORDS, count));
  if (candidates.length < MIN_WORDS) return null;

  // Lọc lấy danh sách ứng viên có thể thử đặt
  const wordPool = candidates.slice(0, Math.min(candidates.length, targetCount + 8));

  // Thử sinh tối đa 12 lần với ưu tiên ngẫu nhiên để luôn đạt điều kiện đủ từ + đủ hướng chéo và ngược
  for (let attempt = 0; attempt < 12; attempt++) {
    const letters: string[][] = Array.from({ length: size }, () => Array<string>(size).fill(''));
    const placed: PlacedWord[] = [];
    const dirUsage = new Map<string, number>();

    // Xáo trộn nhẹ thứ tự thử, ưu tiên từ dài trước để dễ xếp
    const trialWords = [...wordPool].sort((a, b) => {
      const diff = b.word.length - a.word.length;
      return diff !== 0 ? diff : rng() - 0.5;
    });

    for (const w of trialWords) {
      if (placed.length >= targetCount) break;
      const text = w.word.toLowerCase();
      const len = text.length;
      const validPlacements: PlacementCandidate[] = [];

      // Duyệt qua tất cả vị trí và 8 hướng
      for (let r0 = 0; r0 < size; r0++) {
        for (let c0 = 0; c0 < size; c0++) {
          for (const dir of DIRS_8) {
            const endR = r0 + (len - 1) * dir[0];
            const endC = c0 + (len - 1) * dir[1];
            if (endR < 0 || endR >= size || endC < 0 || endC >= size) continue;

            let possible = true;
            let overlaps = 0;
            const path: Cell[] = [];

            for (let i = 0; i < len; i++) {
              const r = r0 + i * dir[0];
              const c = c0 + i * dir[1];
              const cur = letters[r][c];
              if (cur !== '') {
                if (cur !== text[i]) {
                  possible = false;
                  break;
                }
                overlaps++;
              }
              path.push([r, c]);
            }

            if (possible) {
              validPlacements.push({ r0, c0, dir, path, overlaps });
            }
          }
        }
      }

      if (validPlacements.length === 0) continue;

      const hasDiagSoFar = placed.some(
        (p) => Math.abs(p.dir![0]) === 1 && Math.abs(p.dir![1]) === 1
      );
      const hasRevSoFar = placed.some(
        (p) => p.dir![0] < 0 || (p.dir![0] === 0 && p.dir![1] < 0)
      );

      // Chấm điểm từng vị trí đặt để đa dạng hướng và ưu tiên chéo/ngược
      const scored = validPlacements.map((cand) => {
        const [dr, dc] = cand.dir;
        const isDiag = Math.abs(dr) === 1 && Math.abs(dc) === 1;
        const isRev = dr < 0 || (dr === 0 && dc < 0);
        const dirKey = `${dr},${dc}`;
        const usage = dirUsage.get(dirKey) ?? 0;

        let score = (cand.overlaps > 0 ? 15 : 0) - usage * 10;
        if (!hasDiagSoFar && isDiag) score += 30;
        if (!hasRevSoFar && isRev) score += 25;
        score += (rng() - 0.5) * 8;
        return { cand, score };
      });

      scored.sort((a, b) => b.score - a.score);
      const chosen = scored[0].cand;

      // Áp dụng đặt từ vào lưới
      chosen.path.forEach(([r, c], i) => {
        letters[r][c] = text[i];
      });
      const dKey = `${chosen.dir[0]},${chosen.dir[1]}`;
      dirUsage.set(dKey, (dirUsage.get(dKey) ?? 0) + 1);
      placed.push({ word: w, text, path: chosen.path, dir: chosen.dir });
    }

    if (placed.length < MIN_WORDS) continue;

    const hasDiagonal = placed.some(
      (p) => Math.abs(p.dir![0]) === 1 && Math.abs(p.dir![1]) === 1
    );
    const hasReverse = placed.some(
      (p) => p.dir![0] < 0 || (p.dir![0] === 0 && p.dir![1] < 0)
    );

    // Ở lần thử đầu tiên đến lần 10, yêu cầu nghiêm ngặt cả chéo lẫn ngược
    if (attempt < 10 && (!hasDiagonal || !hasReverse)) continue;

    // Lấp các ô còn lại bằng chữ ngẫu nhiên từ pool chữ cái
    const pool = placed.map((p) => p.text).join('') + 'etaoinsrhl';
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!letters[r][c]) {
          letters[r][c] = pool[Math.floor(rng() * pool.length)];
        }
      }
    }

    return { size, letters, placed };
  }

  return null;
}

/** Chữ cái đầu + số chữ, ví dụ "r _ _ _ _ _ _ _ (8)" */
export const clueMask = (text: string): string =>
  `${text[0]} ${Array(text.length - 1).fill('_').join(' ')} (${text.length})`;

export const gridWordScore = (len: number, combo: number): number =>
  50 + 20 * len + 10 * Math.min(combo, 10);

/**
 * Chọn ô đầu tiên của một từ chưa tìm trong lưới.
 * Trả về null nếu đã tìm hết từ hoặc không có từ nào hợp lệ.
 */
export function pickHintCell(
  grid: WordGrid,
  foundTexts: readonly string[] | ReadonlySet<string>,
  rng: Rng = Math.random
): Cell | null {
  const foundSet = foundTexts instanceof Set ? foundTexts : new Set(foundTexts);
  const remaining = grid.placed.filter((p) => !foundSet.has(p.text));
  if (remaining.length === 0) return null;
  const idx = Math.min(Math.floor(rng() * remaining.length), remaining.length - 1);
  const chosen = remaining[idx];
  return chosen.path[0] ?? null;
}

/**
 * Tính điểm cho từ khi có gợi ý: trừ 50 điểm mỗi gợi ý áp dụng cho từ đó, tối thiểu 20 điểm.
 */
export function gridWordScoreWithHints(
  len: number,
  combo: number,
  hintCount: number = 1
): number {
  const base = gridWordScore(len, combo);
  if (hintCount <= 0) return base;
  return Math.max(20, base - 50 * hintCount);
}

/**
 * Tính phần trăm chính xác từ số lượt nối đúng / tổng số lượt nối (làm tròn).
 * Nếu chưa có lượt nào (total <= 0), mặc định 100%.
 */
export function calculateGridAccuracy(correctMoves: number, totalMoves: number): number {
  if (totalMoves <= 0) return 100;
  return Math.round((Math.max(0, correctMoves) / totalMoves) * 100);
}

/**
 * Định dạng số giây trôi qua thành mm:ss (ví dụ: 0 -> '00:00', 65 -> '01:05').
 */
export function formatElapsed(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export interface WordPaletteColor {
  text: string;
  bg: string;
  border: string;
  line: string;
}

export const WORD_PALETTE: readonly WordPaletteColor[] = [
  { text: '#10B981', bg: 'rgba(16, 185, 129, 0.18)', border: '#10B981', line: 'rgba(16, 185, 129, 0.85)' },
  { text: '#06B6D4', bg: 'rgba(6, 182, 212, 0.18)', border: '#06B6D4', line: 'rgba(6, 182, 212, 0.85)' },
  { text: '#8B5CF6', bg: 'rgba(139, 92, 246, 0.18)', border: '#8B5CF6', line: 'rgba(139, 92, 246, 0.85)' },
  { text: '#F59E0B', bg: 'rgba(245, 158, 11, 0.18)', border: '#F59E0B', line: 'rgba(245, 158, 11, 0.85)' },
  { text: '#EC4899', bg: 'rgba(236, 72, 153, 0.18)', border: '#EC4899', line: 'rgba(236, 72, 153, 0.85)' },
  { text: '#3B82F6', bg: 'rgba(59, 130, 246, 0.18)', border: '#3B82F6', line: 'rgba(59, 130, 246, 0.85)' },
  { text: '#14B8A6', bg: 'rgba(20, 184, 166, 0.18)', border: '#14B8A6', line: 'rgba(20, 184, 166, 0.85)' },
] as const;
