import { describe, expect, it } from 'vitest';
import {
  calcAccuracy,
  COLS,
  DECOYS,
  FALL_PER_SEC,
  fallFactor,
  initStack,
  isStackable,
  LIVES,
  MAX_HINTS,
  MAX_SLOWS,
  nextLetter,
  nextLetterTileId,
  SLOW_FACTOR,
  SLOW_SECONDS,
  stackScore,
  stackScoreWithHints,
  stepStack,
  timeFor,
  type StackState,
} from '@/lib/games/letterStack';

describe('Hàm thuần LetterStack logic', () => {
  describe('isStackable & timeFor', () => {
    it('chỉ chấp nhận từ độ dài 3-9 chỉ gồm chữ cái a-z', () => {
      expect(isStackable('cat')).toBe(true);
      expect(isStackable('river')).toBe(true);
      expect(isStackable('beautiful')).toBe(true); // 9 chữ cái
      expect(isStackable('no')).toBe(false); // quá ngắn (<3)
      expect(isStackable('extraordinary')).toBe(false); // quá dài (>9)
      expect(isStackable('c-a-t')).toBe(false);
      expect(isStackable('dog 1')).toBe(false);
    });

    it('thời gian mỗi từ = 8 + 3 * len', () => {
      expect(timeFor('cat')).toBe(8 + 3 * 3); // 17s
      expect(timeFor('river')).toBe(8 + 5 * 3); // 23s
      expect(timeFor('elephant')).toBe(8 + 8 * 3); // 32s
    });
  });

  describe('fallFactor (Làm chậm)', () => {
    it('trả về SLOW_FACTOR (0.5) khi now < slowUntil', () => {
      expect(fallFactor(1000, 5000)).toBe(SLOW_FACTOR);
      expect(fallFactor(4999, 5000)).toBe(SLOW_FACTOR);
    });

    it('trả về 1 khi now >= slowUntil hoặc slowUntil <= 0', () => {
      expect(fallFactor(5000, 5000)).toBe(1);
      expect(fallFactor(6000, 5000)).toBe(1);
      expect(fallFactor(1000, 0)).toBe(1);
      expect(fallFactor(1000, -100)).toBe(1);
    });

    it('các hằng số làm chậm đúng chuẩn', () => {
      expect(SLOW_FACTOR).toBe(0.5);
      expect(SLOW_SECONDS).toBe(5);
      expect(MAX_SLOWS).toBe(2);
    });
  });

  describe('nextLetterTileId (Gợi ý chữ kế tiếp)', () => {
    it('trả về null khi trạng thái không phải playing', () => {
      const state: StackState = {
        word: 'cat',
        placed: 0,
        tiles: [{ id: 1, ch: 'c', col: 0, y: 0.5 }],
        timeLeft: 10,
        status: 'done',
      };
      expect(nextLetterTileId(state)).toBeNull();

      const timeoutState: StackState = { ...state, status: 'timeout' };
      expect(nextLetterTileId(timeoutState)).toBeNull();
    });

    it('trả về null khi đã đặt đủ chữ của từ', () => {
      const state: StackState = {
        word: 'cat',
        placed: 3,
        tiles: [{ id: 1, ch: 'c', col: 0, y: 0.5 }],
        timeLeft: 10,
        status: 'playing',
      };
      expect(nextLetterTileId(state)).toBeNull();
    });

    it('trả về tileId của chữ cái đúng kế tiếp khi đang hiển thị trong khung (0 <= y <= 1)', () => {
      const state: StackState = {
        word: 'cat',
        placed: 1, // chữ cần tiếp theo là 'a'
        tiles: [
          { id: 10, ch: 'c', col: 0, y: 0.6 },
          { id: 20, ch: 'a', col: 1, y: 0.4 },
          { id: 30, ch: 't', col: 2, y: 0.2 },
          { id: 40, ch: 'x', col: 3, y: 0.5 },
        ],
        timeLeft: 15,
        status: 'playing',
      };
      expect(nextLetter(state)).toBe('a');
      expect(nextLetterTileId(state)).toBe(20);
    });

    it('ưu tiên tile thấp nhất (y lớn nhất) nếu có nhiều tile cùng chữ kế tiếp', () => {
      const state: StackState = {
        word: 'banana',
        placed: 1, // chữ cần tiếp theo là 'a'
        tiles: [
          { id: 101, ch: 'a', col: 0, y: 0.3 },
          { id: 102, ch: 'a', col: 2, y: 0.75 }, // thấp hơn (gần đáy hơn)
          { id: 103, ch: 'a', col: 4, y: 0.1 },
        ],
        timeLeft: 20,
        status: 'playing',
      };
      expect(nextLetterTileId(state)).toBe(102);
    });

    it('trả về null nếu chữ cần kế tiếp chưa rơi vào khung (y < 0) hoặc đã ra ngoài (y > 1)', () => {
      const state: StackState = {
        word: 'dog',
        placed: 0, // cần 'd'
        tiles: [
          { id: 1, ch: 'd', col: 0, y: -0.2 }, // chưa vào khung
          { id: 2, ch: 'o', col: 1, y: 0.5 },
        ],
        timeLeft: 15,
        status: 'playing',
      };
      expect(nextLetterTileId(state)).toBeNull();

      const statePast: StackState = {
        word: 'dog',
        placed: 0,
        tiles: [{ id: 1, ch: 'd', col: 0, y: 1.2 }], // vượt đáy
        timeLeft: 15,
        status: 'playing',
      };
      expect(nextLetterTileId(statePast)).toBeNull();
    });
  });

  describe('stackScoreWithHints', () => {
    it('khi hintsUsed = 0, điểm bằng đúng stackScore', () => {
      expect(stackScoreWithHints(10, 0, 0)).toBe(stackScore(10, 0));
      expect(stackScoreWithHints(20, 3, 0)).toBe(stackScore(20, 3));
    });

    it('khi hintsUsed > 0, chỉ nhận 70% điểm', () => {
      const base = stackScore(10, 2); // 100 + 10*5 + 20 = 170
      const expected = Math.max(20, Math.round(base * 0.7)); // 170 * 0.7 = 119
      expect(stackScoreWithHints(10, 2, 1)).toBe(expected);
      expect(stackScoreWithHints(10, 2, 2)).toBe(expected);
      expect(expected).toBe(119);
    });

    it('điểm sàn tối thiểu là 20 dù base thấp', () => {
      // Trường hợp base thấp
      expect(stackScoreWithHints(0, 0, 1)).toBe(Math.max(20, Math.round(100 * 0.7))); // 70
      // Kiểm tra giá trị nhỏ
      expect(MAX_HINTS).toBe(3);
    });
  });

  describe('calcAccuracy', () => {
    it('trả về 100 khi total <= 0', () => {
      expect(calcAccuracy(0, 0)).toBe(100);
      expect(calcAccuracy(5, -1)).toBe(100);
    });

    it('tính phần trăm chính xác làm tròn', () => {
      expect(calcAccuracy(5, 10)).toBe(50);
      expect(calcAccuracy(1, 3)).toBe(33);
      expect(calcAccuracy(2, 3)).toBe(67);
      expect(calcAccuracy(10, 10)).toBe(100);
      expect(calcAccuracy(0, 5)).toBe(0);
    });
  });

  describe('stepStack với speedFactor', () => {
    it('khi status !== playing thì không đổi state', () => {
      const st: StackState = { word: 'test', placed: 0, tiles: [], timeLeft: 10, status: 'done' };
      expect(stepStack(st, 1, Math.random, 1)).toEqual(st);
    });

    it('timeLeft giảm đúng dt bất kể speedFactor', () => {
      const st = initStack('cat');
      const s1 = stepStack(st, 0.5, Math.random, 1);
      expect(s1.timeLeft).toBeCloseTo(st.timeLeft - 0.5, 4);

      const s2 = stepStack(st, 0.5, Math.random, 0.5);
      expect(s2.timeLeft).toBeCloseTo(st.timeLeft - 0.5, 4);
    });

    it('quãng đường rơi tỷ lệ thuận với speedFactor', () => {
      const st: StackState = {
        word: 'cat',
        placed: 0,
        tiles: [{ id: 1, ch: 'c', col: 0, y: 0.2 }],
        timeLeft: 10,
        status: 'playing',
      };
      const dt = 1;
      const normal = stepStack(st, dt, Math.random, 1);
      const slowed = stepStack(st, dt, Math.random, 0.5);

      const dyNormal = normal.tiles[0].y - st.tiles[0].y;
      const dySlowed = slowed.tiles[0].y - st.tiles[0].y;

      expect(dyNormal).toBeCloseTo(FALL_PER_SEC * dt, 4);
      expect(dySlowed).toBeCloseTo(FALL_PER_SEC * dt * 0.5, 4);
      expect(dySlowed).toBeCloseTo(dyNormal * 0.5, 4);
    });

    it('khi timeLeft <= 0 chuyển thành timeout', () => {
      const st: StackState = {
        word: 'cat',
        placed: 0,
        tiles: [{ id: 1, ch: 'c', col: 0, y: 0.2 }],
        timeLeft: 0.1,
        status: 'playing',
      };
      const next = stepStack(st, 0.2, Math.random, 1);
      expect(next.timeLeft).toBe(0);
      expect(next.status).toBe('timeout');
    });

    it('chữ chạm đáy (y > 1) quay lại y = -0.1 ở cột khác', () => {
      const st: StackState = {
        word: 'cat',
        placed: 0,
        tiles: [{ id: 1, ch: 'c', col: 2, y: 0.99 }],
        timeLeft: 10,
        status: 'playing',
      };
      const next = stepStack(st, 0.1, () => 0.5, 1);
      expect(next.tiles[0].y).toBe(-0.1);
    });
  });

  describe('initStack', () => {
    it('khởi tạo đầy đủ các thuộc tính với số tile = word.length + DECOYS', () => {
      const st = initStack('river');
      expect(st.word).toBe('river');
      expect(st.placed).toBe(0);
      expect(st.tiles.length).toBe('river'.length + DECOYS);
      expect(st.timeLeft).toBe(timeFor('river'));
      expect(st.status).toBe('playing');
      expect(st.tiles.every((t) => t.col >= 0 && t.col < COLS)).toBe(true);
      expect(LIVES).toBe(3);
    });
  });
});
