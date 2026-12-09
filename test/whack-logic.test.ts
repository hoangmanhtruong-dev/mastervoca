import { describe, expect, it } from 'vitest';
import {
  HOLES,
  ROUND_SECONDS,
  LIVES,
  MAX_FREEZES,
  FREEZE_DURATION_MS,
  freezeFactor,
  canFreeze,
  levelForWhack,
  whackAccuracy,
  isStreakMilestone,
  summarizeWhack,
  difficulty,
  keyToHole,
  holeLabel,
  planSpawn,
} from '@/lib/games/whack';
import { makeWord } from './helpers';

describe('whack-logic: Pure functions & edge cases', () => {
  it('hằng số cơ bản', () => {
    expect(HOLES).toBe(9);
    expect(ROUND_SECONDS).toBe(45);
    expect(LIVES).toBe(3);
    expect(MAX_FREEZES).toBe(2);
    expect(FREEZE_DURATION_MS).toBe(3000);
  });

  describe('freezeFactor', () => {
    it('khi đang đóng băng (now < frozenUntil) thì trả về 0', () => {
      expect(freezeFactor(1000, 4000)).toBe(0);
      expect(freezeFactor(3999, 4000)).toBe(0);
      expect(freezeFactor(0, 10)).toBe(0);
    });

    it('khi vừa hết hoặc sau thời gian đóng băng (now >= frozenUntil) thì trả về 1', () => {
      expect(freezeFactor(4000, 4000)).toBe(1);
      expect(freezeFactor(4001, 4000)).toBe(1);
      expect(freezeFactor(10000, 0)).toBe(1);
    });

    it('xử lý giá trị biên không hợp lệ hoặc NaN an toàn (trả về 1 để không kẹt game)', () => {
      expect(freezeFactor(NaN, 1000)).toBe(1);
      expect(freezeFactor(1000, NaN)).toBe(1);
    });
  });

  describe('canFreeze', () => {
    it('cho phép đóng băng khi còn lượt và không đang trong lúc đóng băng', () => {
      expect(canFreeze(2, 5000, 0)).toBe(true);
      expect(canFreeze(1, 6000, 5000)).toBe(true);
    });

    it('không cho phép khi hết lượt hoặc đang trong lúc đóng băng', () => {
      expect(canFreeze(0, 5000, 0)).toBe(false);
      expect(canFreeze(-1, 5000, 0)).toBe(false);
      expect(canFreeze(1, 4000, 5000)).toBe(false);
    });
  });

  describe('levelForWhack', () => {
    it('thời gian <= 5s luôn là critical (kể cả mạng đầy)', () => {
      expect(levelForWhack(5, 3)).toBe('critical');
      expect(levelForWhack(4.2, 3)).toBe('critical');
      expect(levelForWhack(1, 1)).toBe('critical');
      expect(levelForWhack(0.1, 2)).toBe('critical');
    });

    it('thời gian <= 10s hoặc còn <= 1 tim là warn', () => {
      expect(levelForWhack(10, 3)).toBe('warn');
      expect(levelForWhack(8.5, 3)).toBe('warn');
      expect(levelForWhack(35, 1)).toBe('warn');
      expect(levelForWhack(45, 0)).toBe('warn');
    });

    it('thời gian > 10s và còn >= 2 tim là ok', () => {
      expect(levelForWhack(11, 2)).toBe('ok');
      expect(levelForWhack(45, 3)).toBe('ok');
      expect(levelForWhack(25, 2)).toBe('ok');
    });
  });

  describe('whackAccuracy', () => {
    it('tính phần trăm chính xác làm tròn', () => {
      expect(whackAccuracy(10, 0)).toBe(100);
      expect(whackAccuracy(0, 10)).toBe(0);
      expect(whackAccuracy(5, 5)).toBe(50);
      expect(whackAccuracy(1, 2)).toBe(33);
      expect(whackAccuracy(2, 1)).toBe(67);
    });

    it('chưa đập lần nào (0/0) trả về 0', () => {
      expect(whackAccuracy(0, 0)).toBe(0);
    });

    it('xử lý số âm an toàn', () => {
      expect(whackAccuracy(-1, -1)).toBe(0);
      expect(whackAccuracy(2, -1)).toBe(100);
    });
  });

  describe('isStreakMilestone', () => {
    it('các mốc 3, 5, 8 là true', () => {
      expect(isStreakMilestone(3)).toBe(true);
      expect(isStreakMilestone(5)).toBe(true);
      expect(isStreakMilestone(8)).toBe(true);
    });

    it('các số khác là false', () => {
      expect(isStreakMilestone(0)).toBe(false);
      expect(isStreakMilestone(1)).toBe(false);
      expect(isStreakMilestone(2)).toBe(false);
      expect(isStreakMilestone(4)).toBe(false);
      expect(isStreakMilestone(6)).toBe(false);
      expect(isStreakMilestone(7)).toBe(false);
      expect(isStreakMilestone(9)).toBe(false);
      expect(isStreakMilestone(10)).toBe(false);
    });
  });

  describe('summarizeWhack', () => {
    it('tổng hợp chính xác các thông số', () => {
      const summary = summarizeWhack(8, 2, 4, 6, 850, 120);
      expect(summary).toEqual({
        hits: 8,
        misses: 2,
        total: 10,
        accuracy: 80,
        streak: 4,
        bestStreak: 6,
        score: 850,
        xp: 120,
      });
    });

    it('xử lý giá trị âm', () => {
      const summary = summarizeWhack(-2, -1, -5, -3, -100, -50);
      expect(summary).toEqual({
        hits: 0,
        misses: 0,
        total: 0,
        accuracy: 0,
        streak: 0,
        bestStreak: 0,
        score: 0,
        xp: 0,
      });
    });
  });

  describe('difficulty & mapping phím & planSpawn', () => {
    it('difficulty tăng tốc dần từ t=0 đến t=1', () => {
      const d0 = difficulty(0);
      const dEnd = difficulty(ROUND_SECONDS);
      expect(d0.spawnEveryMs).toBeGreaterThan(dEnd.spawnEveryMs);
      expect(d0.lifetimeMs).toBeGreaterThan(dEnd.lifetimeMs);
      expect(d0.targetRatio).toBeGreaterThan(dEnd.targetRatio);
    });

    it('keyToHole và holeLabel', () => {
      expect(keyToHole('q')).toBe(0);
      expect(keyToHole('w')).toBe(1);
      expect(keyToHole('e')).toBe(2);
      expect(keyToHole('a')).toBe(3);
      expect(keyToHole('s')).toBe(4);
      expect(keyToHole('d')).toBe(5);
      expect(keyToHole('z')).toBe(6);
      expect(keyToHole('x')).toBe(7);
      expect(keyToHole('c')).toBe(8);
      expect(keyToHole('7')).toBe(0);
      expect(keyToHole('1')).toBe(6);

      expect(holeLabel(0)).toBe('Q');
      expect(holeLabel(4)).toBe('S');
      expect(holeLabel(8)).toBe('C');
    });

    it('planSpawn trả về null khi mọi lỗ bị chiếm', () => {
      const occupied = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8]);
      const mockWord = makeWord('w1', 'cat', { vietnamese: 'con mèo', topicId: 't1' });
      const sp = planSpawn(occupied, [mockWord], [], 10);
      expect(sp).toBeNull();
    });
  });
});
