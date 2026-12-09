import { describe, expect, it } from 'vitest';
import {
  calcWinRate,
  countGuessMatches,
  distributionBarPct,
  evaluateGuess,
  guessDotState,
  isStreakMilestone,
  keyStates,
  streakMilestoneName,
  applyResult,
  emptyWordleStats,
  MAX_GUESSES,
} from '@/lib/games/wordle';

describe('Logic Wordle (wordle.ts)', () => {
  describe('calcWinRate', () => {
    it('chưa chơi ván nào hoặc số thắng bằng 0 trả về 0', () => {
      expect(calcWinRate(0, 0)).toBe(0);
      expect(calcWinRate(0, 10)).toBe(0);
      expect(calcWinRate(-1, 5)).toBe(0);
      expect(calcWinRate(5, -1)).toBe(0);
    });

    it('tính phần trăm làm tròn chuẩn xác', () => {
      expect(calcWinRate(1, 3)).toBe(33);
      expect(calcWinRate(2, 3)).toBe(67);
      expect(calcWinRate(5, 10)).toBe(50);
      expect(calcWinRate(10, 10)).toBe(100);
      expect(calcWinRate(15, 10)).toBe(100); // chặn trần 100
    });
  });

  describe('distributionBarPct', () => {
    it('count hoặc maxCount <= 0 trả về 0', () => {
      expect(distributionBarPct(0, 0)).toBe(0);
      expect(distributionBarPct(0, 5)).toBe(0);
      expect(distributionBarPct(5, 0)).toBe(0);
      expect(distributionBarPct(-2, 10)).toBe(0);
    });

    it('tính tỉ lệ phần trăm chuẩn xác', () => {
      expect(distributionBarPct(1, 4)).toBe(25);
      expect(distributionBarPct(2, 4)).toBe(50);
      expect(distributionBarPct(4, 4)).toBe(100);
      expect(distributionBarPct(5, 4)).toBe(100); // chặn trần 100
    });
  });

  describe('isStreakMilestone và streakMilestoneName', () => {
    it('isStreakMilestone chỉ true tại đúng các mốc 3, 7, 14', () => {
      expect(isStreakMilestone(0)).toBe(false);
      expect(isStreakMilestone(1)).toBe(false);
      expect(isStreakMilestone(2)).toBe(false);
      expect(isStreakMilestone(3)).toBe(true);
      expect(isStreakMilestone(4)).toBe(false);
      expect(isStreakMilestone(6)).toBe(false);
      expect(isStreakMilestone(7)).toBe(true);
      expect(isStreakMilestone(8)).toBe(false);
      expect(isStreakMilestone(13)).toBe(false);
      expect(isStreakMilestone(14)).toBe(true);
      expect(isStreakMilestone(15)).toBe(false);
    });

    it('streakMilestoneName trả về danh hiệu theo bậc chuỗi', () => {
      expect(streakMilestoneName(0)).toBeNull();
      expect(streakMilestoneName(2)).toBeNull();
      expect(streakMilestoneName(3)).toBe('Chuỗi 3 ngày');
      expect(streakMilestoneName(5)).toBe('Chuỗi 3 ngày');
      expect(streakMilestoneName(7)).toBe('Chuỗi 7 ngày');
      expect(streakMilestoneName(10)).toBe('Chuỗi 7 ngày');
      expect(streakMilestoneName(14)).toBe('Chuỗi 14 ngày');
      expect(streakMilestoneName(30)).toBe('Chuỗi 14 ngày');
    });
  });

  describe('countGuessMatches', () => {
    it('đúng hoàn toàn cả từ', () => {
      const res = countGuessMatches('apple', 'apple');
      expect(res).toEqual({ correct: 5, present: 0 });
    });

    it('sai hoàn toàn không có chữ nào', () => {
      const res = countGuessMatches('zzzzz', 'apple');
      expect(res).toEqual({ correct: 0, present: 0 });
    });

    it('có cả chữ đúng vị trí và chữ đúng nhưng sai chỗ', () => {
      // answer: 'crane'
      // guess:  'trace' -> t(absent), r(correct at 1), a(correct at 2), c(present), e(correct at 4)
      const res = countGuessMatches('trace', 'crane');
      expect(res).toEqual({ correct: 3, present: 1 });
    });

    it('xử lý chữ cái lặp lại chuẩn luật Wordle', () => {
      // answer: 'water' (chỉ có 1 chữ 't')
      // guess:  'teeth' -> t ở 0 (present), e ở 1 (absent vì e ở water là index 3), e ở 2 (present), t ở 3 (absent), h ở 4 (absent)
      const states = evaluateGuess('teeth', 'water');
      expect(states[0]).toBe('present'); // 1 chữ 't'
      expect(states[3]).toBe('absent'); // chữ 't' thứ 2 là absent
    });
  });

  describe('guessDotState', () => {
    it('lượt chưa đoán trả về unused', () => {
      expect(guessDotState(undefined, 'apple')).toBe('unused');
      expect(guessDotState('', 'apple')).toBe('unused');
    });

    it('lượt đoán đúng cả từ trả về correct', () => {
      expect(guessDotState('apple', 'apple')).toBe('correct');
    });

    it('lượt đoán có ký tự đúng hoặc sai chỗ trả về present', () => {
      expect(guessDotState('apply', 'apple')).toBe('present');
      expect(guessDotState('leapp', 'apple')).toBe('present');
    });

    it('lượt đoán không trúng chữ nào trả về absent', () => {
      expect(guessDotState('zzzzz', 'apple')).toBe('absent');
    });
  });

  describe('applyResult hồi quy', () => {
    it('thắng cập nhật chuỗi và phân bố', () => {
      const init = emptyWordleStats();
      const s1 = applyResult(init, '2026-03-10', true, 3);
      expect(s1.played).toBe(1);
      expect(s1.won).toBe(1);
      expect(s1.streak).toBe(1);
      expect(s1.best).toBe(1);
      expect(s1.distribution[2]).toBe(1);

      // Thắng ngày tiếp theo
      const s2 = applyResult(s1, '2026-03-11', true, 4);
      expect(s2.played).toBe(2);
      expect(s2.won).toBe(2);
      expect(s2.streak).toBe(2);
      expect(s2.best).toBe(2);
      expect(s2.distribution[3]).toBe(1);

      // Thua ngày sau đó
      const s3 = applyResult(s2, '2026-03-12', false, MAX_GUESSES);
      expect(s3.played).toBe(3);
      expect(s3.won).toBe(2);
      expect(s3.streak).toBe(0);
      expect(s3.best).toBe(2);
    });
  });

  describe('keyStates', () => {
    it('ghi nhận trạng thái ưu tiên cao nhất của từng chữ', () => {
      // guess 1: 'apply' -> a: correct, p: correct, p: correct, l: correct, y: absent
      // guess 2: 'apple' -> e: correct
      const ks = keyStates(['apply', 'apple'], 'apple');
      expect(ks['a']).toBe('correct');
      expect(ks['p']).toBe('correct');
      expect(ks['l']).toBe('correct');
      expect(ks['e']).toBe('correct');
      expect(ks['y']).toBe('absent');
    });
  });
});
