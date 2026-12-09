import { describe, expect, it } from 'vitest';
import {
  buildBridgeQuestions,
  calcAccuracy,
  canPlayBridge,
  FIFTY_HINTS_MAX,
  levelForLives,
  LIVES,
  pickEliminations,
  PLANKS,
  planScore,
  summarizeBridge,
} from '@/lib/games/bridge';
import { makeWord } from './helpers';

describe('Bridge logic (hàm thuần và giá trị biên)', () => {
  describe('Hằng số cơ bản', () => {
    it('PLANKS = 8, LIVES = 3, FIFTY_HINTS_MAX = 2', () => {
      expect(PLANKS).toBe(8);
      expect(LIVES).toBe(3);
      expect(FIFTY_HINTS_MAX).toBe(2);
    });
  });

  describe('pickEliminations (50:50)', () => {
    const opts = [
      { id: 'opt1' },
      { id: 'opt2' },
      { id: 'opt3' },
      { id: 'opt4' },
    ];

    it('loại đúng 2 lựa chọn sai trong số 4 lựa chọn, không loại đáp án đúng', () => {
      const elim = pickEliminations(opts, 'opt2');
      expect(elim).toHaveLength(2);
      expect(elim).not.toContain('opt2');
      for (const id of elim) {
        expect(['opt1', 'opt3', 'opt4']).toContain(id);
      }
    });

    it('luôn còn ít nhất 2 lựa chọn gồm đáp án đúng khi có 3 lựa chọn (chỉ loại 1)', () => {
      const threeOpts = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
      const elim = pickEliminations(threeOpts, 'a');
      expect(elim).toHaveLength(1);
      expect(elim).not.toContain('a');
      expect(['b', 'c']).toContain(elim[0]);
    });

    it('chỉ có 2 lựa chọn thì không loại thêm lựa chọn nào (trả về mảng rỗng)', () => {
      const twoOpts = [{ id: 'x' }, { id: 'y' }];
      const elim = pickEliminations(twoOpts, 'x');
      expect(elim).toEqual([]);
    });

    it('chỉ có 1 hoặc 0 lựa chọn thì trả về mảng rỗng', () => {
      expect(pickEliminations([{ id: 'single' }], 'single')).toEqual([]);
      expect(pickEliminations([], 'none')).toEqual([]);
    });

    it('hỗ trợ mảng string ID trực tiếp', () => {
      const strOpts = ['w1', 'w2', 'w3', 'w4'];
      const elim = pickEliminations(strOpts, 'w1');
      expect(elim).toHaveLength(2);
      expect(elim).not.toContain('w1');
    });

    it('dùng RNG giả lập để cho kết quả tất định', () => {
      // RNG luôn trả về 0 để shuffle giữ nguyên thứ tự
      const deterministicRng = () => 0;
      const elim1 = pickEliminations(opts, 'opt1', deterministicRng);
      const elim2 = pickEliminations(opts, 'opt1', deterministicRng);
      expect(elim1).toEqual(elim2);
      expect(elim1).toHaveLength(2);
      expect(elim1).not.toContain('opt1');
    });
  });

  describe('planScore', () => {
    it('khi usedFifty = true, luôn trả về 100 điểm bất kể combo', () => {
      expect(planScore(0, true)).toBe(100);
      expect(planScore(1, true)).toBe(100);
      expect(planScore(3, true)).toBe(100);
      expect(planScore(5, true)).toBe(100);
      expect(planScore(10, true)).toBe(100);
      expect(planScore(20, true)).toBe(100);
    });

    it('khi usedFifty = false, tính 100 + 10 * min(combo, 10)', () => {
      expect(planScore(0, false)).toBe(100);
      expect(planScore(1, false)).toBe(110);
      expect(planScore(2, false)).toBe(120);
      expect(planScore(3, false)).toBe(130);
      expect(planScore(5, false)).toBe(150);
      expect(planScore(8, false)).toBe(180);
      expect(planScore(10, false)).toBe(200);
      // Vượt quá mốc 10 thì bị chặn ở 200
      expect(planScore(11, false)).toBe(200);
      expect(planScore(25, false)).toBe(200);
    });

    it('xử lý combo âm an toàn', () => {
      expect(planScore(-1, false)).toBe(100);
      expect(planScore(-5, true)).toBe(100);
    });
  });

  describe('levelForLives', () => {
    it('còn > 1 mạng thì mức là "ok"', () => {
      expect(levelForLives(3)).toBe('ok');
      expect(levelForLives(2)).toBe('ok');
    });

    it('chỉ còn 1 mạng (hoặc 0 mạng) thì mức là "warn"', () => {
      expect(levelForLives(1)).toBe('warn');
      expect(levelForLives(0)).toBe('warn');
      expect(levelForLives(-1)).toBe('warn');
    });
  });

  describe('calcAccuracy', () => {
    it('tính phần trăm chính xác đúng và làm tròn', () => {
      expect(calcAccuracy(0, 0)).toBe(100);
      expect(calcAccuracy(1, 1)).toBe(100);
      expect(calcAccuracy(0, 1)).toBe(0);
      expect(calcAccuracy(1, 2)).toBe(50);
      expect(calcAccuracy(2, 3)).toBe(67);
      expect(calcAccuracy(3, 4)).toBe(75);
      expect(calcAccuracy(7, 8)).toBe(88);
      expect(calcAccuracy(8, 8)).toBe(100);
    });

    it('xử lý số âm an toàn', () => {
      expect(calcAccuracy(-1, 5)).toBe(0);
      expect(calcAccuracy(5, -1)).toBe(100);
    });
  });

  describe('summarizeBridge', () => {
    it('tổng hợp đúng số ván đã đặt, ván gãy và độ chính xác', () => {
      expect(summarizeBridge([])).toEqual({
        placed: 0,
        broken: 0,
        total: 0,
        accuracy: 100,
      });

      expect(
        summarizeBridge([
          { correct: true },
          { correct: true },
          { correct: true },
        ])
      ).toEqual({
        placed: 3,
        broken: 0,
        total: 3,
        accuracy: 100,
      });

      expect(
        summarizeBridge([
          { correct: true },
          { correct: false },
          { correct: true },
          { correct: false },
        ])
      ).toEqual({
        placed: 2,
        broken: 2,
        total: 4,
        accuracy: 50,
      });

      expect(
        summarizeBridge([
          { correct: false },
          { correct: false },
          { correct: false },
        ])
      ).toEqual({
        placed: 0,
        broken: 3,
        total: 3,
        accuracy: 0,
      });
    });
  });

  describe('buildBridgeQuestions & canPlayBridge', () => {
    const words = [
      makeWord('w1', 'river', { collocation: 'cross the river' }),
      makeWord('w2', 'stone', { collocation: 'rolling stone' }),
      makeWord('w3', 'bridge', { collocation: 'build a bridge' }),
      makeWord('w4', 'water', { collocation: 'cold water' }),
      makeWord('w5', 'forest', { collocation: 'dense forest' }),
    ];

    it('tạo danh sách câu hỏi có đủ parts và 4 options', () => {
      const questions = buildBridgeQuestions(words, { max: 5 });
      expect(questions.length).toBe(5);
      for (const q of questions) {
        expect(q.word).toBeDefined();
        expect(q.parts).toBeDefined();
        expect(q.options).toHaveLength(4);
        expect(q.options.some((o) => o.id === q.word.id)).toBe(true);
      }
    });

    it('bỏ qua từ không có collocation', () => {
      const mixed = [
        makeWord('w1', 'river', { collocation: 'cross the river' }),
        makeWord('w2', 'stone'), // không có collocation
      ];
      const questions = buildBridgeQuestions(mixed);
      expect(questions.length).toBe(1);
      expect(questions[0].word.id).toBe('w1');
    });

    it('canPlayBridge kiểm tra đủ ít nhất 4 từ có collocation', () => {
      expect(canPlayBridge(words)).toBe(true);
      expect(canPlayBridge(words.slice(0, 3))).toBe(false);
      expect(canPlayBridge([makeWord('x', 'solo')])).toBe(false);
    });
  });
});
