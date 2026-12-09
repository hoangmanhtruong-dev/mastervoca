import { describe, expect, it } from 'vitest';
import {
  adjacent,
  calculateGridAccuracy,
  clueMask,
  DIRS_8,
  formatElapsed,
  generateGrid,
  gridWordScore,
  gridWordScoreWithHints,
  isGridWord,
  isValidPath,
  lineCells,
  matchSelection,
  pickHintCell,
  snapLine,
  spell,
  WORD_PALETTE,
  type Cell,
  type WordGrid,
} from '@/lib/games/wordGrid';
import type { VocabWord } from '@/types/vocab';
import { makeWord } from './helpers';

describe('Logic Nối chữ trong lưới (WordGrid logic)', () => {
  const words: VocabWord[] = [
    makeWord('1', 'river'),
    makeWord('2', 'stone'),
    makeWord('3', 'cloud'),
    makeWord('4', 'bridge'),
    makeWord('5', 'garden'),
    makeWord('6', 'planet'),
    makeWord('7', 'forest'),
    makeWord('8', 'silver'),
  ];

  const dummyGrid: WordGrid = {
    size: 7,
    letters: Array.from({ length: 7 }, () => Array(7).fill('x')),
    placed: [
      {
        word: words[0],
        text: 'river',
        path: [
          [0, 0],
          [0, 1],
          [0, 2],
          [0, 3],
          [0, 4],
        ],
      },
      {
        word: words[1],
        text: 'stone',
        path: [
          [1, 0],
          [1, 1],
          [1, 2],
          [1, 3],
          [1, 4],
        ],
      },
      {
        word: words[2],
        text: 'cloud',
        path: [
          [2, 0],
          [2, 1],
          [2, 2],
          [2, 3],
          [2, 4],
        ],
      },
      {
        word: words[3],
        text: 'bridge',
        path: [
          [3, 0],
          [3, 1],
          [3, 2],
          [3, 3],
          [3, 4],
          [3, 5],
        ],
      },
    ],
  };

  // Điền chữ vào dummyGrid.letters
  dummyGrid.placed.forEach((p) => {
    p.path.forEach(([r, c], i) => {
      dummyGrid.letters[r][c] = p.text[i];
    });
  });

  describe('8 hướng và lineCells', () => {
    it('DIRS_8 chứa đủ 8 hướng gồm ngang, dọc và 4 hướng chéo', () => {
      expect(DIRS_8).toHaveLength(8);
      const diagonals = DIRS_8.filter(([dr, dc]) => Math.abs(dr) === 1 && Math.abs(dc) === 1);
      const reverses = DIRS_8.filter(([dr, dc]) => dr < 0 || (dr === 0 && dc < 0));
      expect(diagonals).toHaveLength(4);
      expect(reverses).toHaveLength(4);
    });

    it('lineCells trả về các ô thẳng ngang (xuôi và ngược)', () => {
      expect(lineCells([0, 0], [0, 4])).toEqual([
        [0, 0],
        [0, 1],
        [0, 2],
        [0, 3],
        [0, 4],
      ]);
      expect(lineCells([0, 4], [0, 0])).toEqual([
        [0, 4],
        [0, 3],
        [0, 2],
        [0, 1],
        [0, 0],
      ]);
    });

    it('lineCells trả về các ô thẳng dọc (xuôi và ngược)', () => {
      expect(lineCells([1, 2], [4, 2])).toEqual([
        [1, 2],
        [2, 2],
        [3, 2],
        [4, 2],
      ]);
      expect(lineCells([4, 2], [1, 2])).toEqual([
        [4, 2],
        [3, 2],
        [2, 2],
        [1, 2],
      ]);
    });

    it('lineCells trả về các ô theo cả 4 hướng chéo', () => {
      // Chéo xuống phải
      expect(lineCells([1, 1], [4, 4])).toEqual([
        [1, 1],
        [2, 2],
        [3, 3],
        [4, 4],
      ]);
      // Chéo lên trái (ngược)
      expect(lineCells([4, 4], [1, 1])).toEqual([
        [4, 4],
        [3, 3],
        [2, 2],
        [1, 1],
      ]);
      // Chéo xuống trái
      expect(lineCells([1, 4], [4, 1])).toEqual([
        [1, 4],
        [2, 3],
        [3, 2],
        [4, 1],
      ]);
      // Chéo lên phải (ngược)
      expect(lineCells([4, 1], [1, 4])).toEqual([
        [4, 1],
        [3, 2],
        [2, 3],
        [1, 4],
      ]);
    });

    it('lineCells cho ô trùng nhau trả về mảng 1 ô', () => {
      expect(lineCells([2, 3], [2, 3])).toEqual([[2, 3]]);
    });

    it('lineCells trả về null cho đường không thẳng', () => {
      expect(lineCells([0, 0], [1, 2])).toBeNull();
      expect(lineCells([0, 0], [2, 3])).toBeNull();
      expect(lineCells([1, 1], [3, 4])).toBeNull();
    });
  });

  describe('snapLine', () => {
    it('hít về hướng ngang gần nhất khi kéo lệch nhẹ', () => {
      // dr = 1, dc = 3 -> góc 18.4 độ -> làm tròn về 0 độ (ngang phải)
      const line = snapLine([0, 0], [1, 3], 7);
      expect(line).toEqual([
        [0, 0],
        [0, 1],
        [0, 2],
        [0, 3],
      ]);
    });

    it('hít về hướng dọc gần nhất', () => {
      // dr = 4, dc = 1 -> góc 76 độ -> làm tròn về 90 độ (dọc xuống)
      const line = snapLine([1, 2], [5, 3], 7);
      expect(line).toEqual([
        [1, 2],
        [2, 2],
        [3, 2],
        [4, 2],
        [5, 2],
      ]);
    });

    it('hít về hướng chéo gần nhất', () => {
      // dr = 3, dc = 2 -> góc 56.3 độ -> làm tròn về 45 độ (chéo xuống phải)
      const line = snapLine([0, 0], [3, 2], 7);
      expect(line).toEqual([
        [0, 0],
        [1, 1],
        [2, 2],
        [3, 3],
      ]);
    });

    it('xử lý kéo ngược về sau', () => {
      // dr = 0, dc = -3 -> ngang trái
      const line = snapLine([2, 4], [2, 1], 7);
      expect(line).toEqual([
        [2, 4],
        [2, 3],
        [2, 2],
        [2, 1],
      ]);
    });

    it('giới hạn trong biên kích thước lưới size', () => {
      // Kéo vượt ra ngoài biên
      const line = snapLine([0, 4], [0, 9], 7);
      expect(line[line.length - 1]).toEqual([0, 6]);
    });
  });

  describe('matchSelection xuôi và ngược', () => {
    it('khớp từ khi chọn theo chiều xuôi', () => {
      const p: Cell[] = [
        [0, 0],
        [0, 1],
        [0, 2],
        [0, 3],
        [0, 4],
      ];
      const hit = matchSelection(dummyGrid, p, new Set());
      expect(hit).not.toBeNull();
      expect(hit?.text).toBe('river');
    });

    it('khớp từ khi chọn theo chiều NGƯỢC', () => {
      // Kéo từ cuối từ 'river' về đầu
      const p: Cell[] = [
        [0, 4],
        [0, 3],
        [0, 2],
        [0, 1],
        [0, 0],
      ];
      const hit = matchSelection(dummyGrid, p, new Set());
      expect(hit).not.toBeNull();
      expect(hit?.text).toBe('river');
    });

    it('từ chối từ đã tìm', () => {
      const p: Cell[] = [
        [0, 0],
        [0, 1],
        [0, 2],
        [0, 3],
        [0, 4],
      ];
      expect(matchSelection(dummyGrid, p, new Set(['river']))).toBeNull();
    });

    it('từ chối đường chọn không thẳng', () => {
      // Đường ngoằn ngoèo
      const zigzag: Cell[] = [
        [0, 0],
        [0, 1],
        [1, 1],
        [1, 2],
      ];
      expect(matchSelection(dummyGrid, zigzag, new Set())).toBeNull();
    });
  });

  describe('generateGrid sinh lưới với 8 hướng và đa dạng', () => {
    it('đặt mọi từ trên đường thẳng 8 hướng và đảm bảo tìm được mọi từ', () => {
      const grid = generateGrid(words, { count: 6 });
      expect(grid).not.toBeNull();
      expect(grid!.placed.length).toBeGreaterThanOrEqual(4);
      expect(grid!.size).toBe(7);

      for (const p of grid!.placed) {
        // Kiểm tra đường đi là một đường thẳng hoàn hảo
        const line = lineCells(p.path[0], p.path[p.path.length - 1]);
        expect(line).not.toBeNull();
        expect(line).toEqual(p.path);

        // Chữ cái trong lưới tại các ô đường đi khớp đúng từ
        expect(spell(grid!, p.path)).toBe(p.text);

        // Có thể tìm được qua matchSelection cả xuôi lẫn ngược
        const hitForward = matchSelection(grid!, p.path, new Set());
        expect(hitForward?.text).toBe(p.text);

        const revPath = [...p.path].reverse();
        const hitBackward = matchSelection(grid!, revPath, new Set());
        expect(hitBackward?.text).toBe(p.text);
      }
    });

    it('lưới luôn có ít nhất một hướng chéo và một hướng ngược', () => {
      for (let seed = 1; seed <= 5; seed++) {
        let s = seed * 1000;
        const rng = () => {
          s = (s * 9301 + 49297) % 233280;
          return s / 233280;
        };
        const grid = generateGrid(words, { count: 6, rng });
        expect(grid).not.toBeNull();

        const hasDiagonal = grid!.placed.some(
          (p) => Math.abs(p.dir![0]) === 1 && Math.abs(p.dir![1]) === 1
        );
        const hasReverse = grid!.placed.some(
          (p) => p.dir![0] < 0 || (p.dir![0] === 0 && p.dir![1] < 0)
        );
        expect(hasDiagonal).toBe(true);
        expect(hasReverse).toBe(true);
      }
    });

    it('các từ cắt nhau chỉ khi trùng đúng chữ cái', () => {
      const grid = generateGrid(words, { count: 6 });
      expect(grid).not.toBeNull();

      // Kiểm tra mọi ô được dùng bởi nhiều từ có cùng một chữ cái
      const cellLetters = new Map<string, string>();
      for (const p of grid!.placed) {
        p.path.forEach(([r, c], i) => {
          const k = `${r},${c}`;
          if (cellLetters.has(k)) {
            expect(cellLetters.get(k)).toBe(p.text[i]);
          } else {
            cellLetters.set(k, p.text[i]);
          }
        });
      }
    });

    it('hàm sinh nhận rng cho ra kết quả xác định', () => {
      const rng1 = () => 0.42;
      const rng2 = () => 0.42;
      const g1 = generateGrid(words, { count: 5, rng: rng1 });
      const g2 = generateGrid(words, { count: 5, rng: rng2 });
      expect(g1?.letters).toEqual(g2?.letters);
    });

    it('trả về null khi không đủ từ', () => {
      const grid = generateGrid(words.slice(0, 2));
      expect(grid).toBeNull();
    });
  });

  describe('pickHintCell', () => {
    it('trả về ô đầu tiên của từ chưa tìm', () => {
      const hint = pickHintCell(dummyGrid, [], () => 0);
      expect(hint).toEqual([0, 0]); // từ đầu tiên là 'river' bắt đầu tại [0, 0]
    });

    it('bỏ qua các từ đã tìm và chỉ gợi ý từ còn lại', () => {
      const hint = pickHintCell(dummyGrid, ['river', 'stone'], () => 0);
      expect(hint).toEqual([2, 0]); // từ kế tiếp chưa tìm là 'cloud' tại [2, 0]
    });

    it('hoạt động với Set chứa danh sách từ đã tìm', () => {
      const hint = pickHintCell(dummyGrid, new Set(['river', 'stone', 'cloud']), () => 0);
      expect(hint).toEqual([3, 0]); // còn lại 'bridge' tại [3, 0]
    });

    it('trả về null khi tất cả từ đã tìm xong', () => {
      const hint = pickHintCell(dummyGrid, ['river', 'stone', 'cloud', 'bridge']);
      expect(hint).toBeNull();
    });

    it('trả về null khi grid không có từ nào', () => {
      const emptyGrid: WordGrid = { size: 7, letters: [], placed: [] };
      expect(pickHintCell(emptyGrid, [])).toBeNull();
    });

    it('rng chọn ngẫu nhiên các từ chưa tìm khác nhau', () => {
      const hint1 = pickHintCell(dummyGrid, [], () => 0); // index 0 -> river
      const hint2 = pickHintCell(dummyGrid, [], () => 0.75); // index 3 -> bridge
      expect(hint1).toEqual([0, 0]);
      expect(hint2).toEqual([3, 0]);
    });
  });

  describe('gridWordScoreWithHints', () => {
    it('khi hintCount = 0 thì bằng đúng gridWordScore gốc', () => {
      const base = gridWordScore(5, 1); // len = 5, combo = 1 => 50 + 20*5 + 10 = 160
      expect(gridWordScoreWithHints(5, 1, 0)).toBe(base);
      expect(gridWordScoreWithHints(5, 1, -1)).toBe(base);
    });

    it('trừ 50 điểm cho 1 lần gợi ý', () => {
      const base = gridWordScore(5, 1); // 160
      expect(gridWordScoreWithHints(5, 1, 1)).toBe(base - 50); // 110
    });

    it('trừ 100 điểm cho 2 lần gợi ý', () => {
      const base = gridWordScore(5, 1); // 160
      expect(gridWordScoreWithHints(5, 1, 2)).toBe(base - 100); // 60
    });

    it('điểm không bao giờ giảm xuống dưới sàn tối thiểu 20', () => {
      expect(gridWordScoreWithHints(3, 0, 5)).toBe(20);
      expect(gridWordScoreWithHints(4, 1, 10)).toBe(20);
    });
  });

  describe('calculateGridAccuracy', () => {
    it('khi chưa có lượt nào (total <= 0) thì trả về 100%', () => {
      expect(calculateGridAccuracy(0, 0)).toBe(100);
      expect(calculateGridAccuracy(0, -1)).toBe(100);
    });

    it('tính đúng tỷ lệ phần trăm và làm tròn số', () => {
      expect(calculateGridAccuracy(4, 4)).toBe(100);
      expect(calculateGridAccuracy(2, 4)).toBe(50);
      expect(calculateGridAccuracy(1, 3)).toBe(33);
      expect(calculateGridAccuracy(2, 3)).toBe(67);
      expect(calculateGridAccuracy(0, 5)).toBe(0);
    });
  });

  describe('formatElapsed', () => {
    it('định dạng số giây thành chuỗi mm:ss', () => {
      expect(formatElapsed(0)).toBe('00:00');
      expect(formatElapsed(7)).toBe('00:07');
      expect(formatElapsed(59)).toBe('00:59');
      expect(formatElapsed(60)).toBe('01:00');
      expect(formatElapsed(75)).toBe('01:15');
      expect(formatElapsed(3605)).toBe('60:05');
    });

    it('xử lý số âm hoặc số thập phân', () => {
      expect(formatElapsed(-5)).toBe('00:00');
      expect(formatElapsed(14.8)).toBe('00:14');
    });
  });

  describe('Hàm hỗ trợ lưới cơ bản', () => {
    it('isGridWord kiểm tra độ dài từ 3-8 chữ cái', () => {
      expect(isGridWord('cat')).toBe(true);
      expect(isGridWord('elephant')).toBe(true);
      expect(isGridWord('no')).toBe(false);
      expect(isGridWord('international')).toBe(false);
      expect(isGridWord('cat1')).toBe(false);
    });

    it('adjacent kiểm tra các ô liền kề kể cả chéo', () => {
      expect(adjacent([0, 0], [0, 1])).toBe(true);
      expect(adjacent([0, 0], [1, 1])).toBe(true);
      expect(adjacent([0, 0], [1, 0])).toBe(true);
      expect(adjacent([0, 0], [0, 0])).toBe(false);
      expect(adjacent([0, 0], [0, 2])).toBe(false);
    });

    it('isValidPath kiểm tra tính liền kề và không lặp ô', () => {
      expect(isValidPath([[0, 0], [0, 1], [1, 1]])).toBe(true);
      expect(isValidPath([[0, 0], [0, 2]])).toBe(false);
      expect(isValidPath([[0, 0], [0, 1], [0, 0]])).toBe(false);
      expect(isValidPath([])).toBe(false);
    });

    it('clueMask che từ đúng định dạng chữ đầu + gạch dưới + số chữ', () => {
      expect(clueMask('river')).toBe('r _ _ _ _ (5)');
      expect(clueMask('cloud')).toBe('c _ _ _ _ (5)');
    });

    it('spell ghép chữ từ đường đi trong lưới', () => {
      const p: Cell[] = [
        [0, 0],
        [0, 1],
        [0, 2],
        [0, 3],
        [0, 4],
      ];
      expect(spell(dummyGrid, p)).toBe('river');
    });

    it('WORD_PALETTE chứa 7 màu nhận diện riêng biệt', () => {
      expect(WORD_PALETTE).toHaveLength(7);
      WORD_PALETTE.forEach((color) => {
        expect(color.text).toBeDefined();
        expect(color.bg).toBeDefined();
        expect(color.border).toBeDefined();
        expect(color.line).toBeDefined();
      });
    });
  });
});
