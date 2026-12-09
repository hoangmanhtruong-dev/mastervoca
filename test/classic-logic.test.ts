import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import {
  wpm,
  accuracyPct,
  comboMilestone,
  streakLevel,
  canTriggerEvent,
  wordProgressPct,
  triggerHaptic,
  timeForWord,
  calculateWordScore,
  livesLevel,
  shouldAutoHintFirstLetter,
} from '@/lib/games/classic';

describe('Logic thuần trò chơi Chính tả (classic.ts)', () => {
  describe('wpm', () => {
    it('trả về 0 khi thời gian < 5 giây', () => {
      expect(wpm(10, 0)).toBe(0);
      expect(wpm(10, 4.9)).toBe(0);
      expect(wpm(50, -2)).toBe(0);
    });

    it('trả về 0 khi số phím đúng <= 0', () => {
      expect(wpm(0, 10)).toBe(0);
      expect(wpm(-5, 10)).toBe(0);
    });

    it('tính WPM chính xác theo chuẩn 5 phím = 1 từ khi thời gian >= 5 giây', () => {
      expect(wpm(5, 60)).toBe(1);
      expect(wpm(25, 30)).toBe(10);
      expect(wpm(50, 10)).toBe(60);
      expect(wpm(7, 10)).toBe(8);
    });
  });

  describe('accuracyPct', () => {
    it('trả về 100% khi chưa gõ phím nào (keys <= 0)', () => {
      expect(accuracyPct(0, 0)).toBe(100);
      expect(accuracyPct(0, -1)).toBe(100);
      expect(accuracyPct(5, 0)).toBe(100);
    });

    it('tính phần trăm chính xác làm tròn 0..100', () => {
      expect(accuracyPct(10, 10)).toBe(100);
      expect(accuracyPct(0, 10)).toBe(0);
      expect(accuracyPct(5, 10)).toBe(50);
      expect(accuracyPct(1, 3)).toBe(33);
      expect(accuracyPct(2, 3)).toBe(67);
    });

    it('xử lý biên khi correct < 0', () => {
      expect(accuracyPct(-2, 10)).toBe(0);
    });
  });

  describe('comboMilestone', () => {
    it('nhận diện đúng các mốc combo đặc biệt: 3, 5, 8, 10, 15, 20, 30, 50', () => {
      const milestones = [3, 5, 8, 10, 15, 20, 30, 50];
      for (const m of milestones) {
        expect(comboMilestone(m)).toBe(true);
      }
    });

    it('trả về false cho các số combo không phải mốc', () => {
      const nonMilestones = [0, 1, 2, 4, 6, 7, 9, 11, 14, 16, 21, 99];
      for (const n of nonMilestones) {
        expect(comboMilestone(n)).toBe(false);
      }
    });
  });

  describe('streakLevel', () => {
    it('trả về "warm" cho combo từ 2 đến 4', () => {
      expect(streakLevel(2)).toBe('warm');
      expect(streakLevel(3)).toBe('warm');
      expect(streakLevel(4)).toBe('warm');
    });

    it('trả về "hot" cho combo từ 5 đến 9', () => {
      expect(streakLevel(5)).toBe('hot');
      expect(streakLevel(7)).toBe('hot');
      expect(streakLevel(9)).toBe('hot');
    });

    it('trả về "blaze" cho combo >= 10', () => {
      expect(streakLevel(10)).toBe('blaze');
      expect(streakLevel(15)).toBe('blaze');
      expect(streakLevel(50)).toBe('blaze');
    });
  });

  describe('canTriggerEvent', () => {
    it('luôn cho phép khi lastTime <= 0', () => {
      expect(canTriggerEvent(0, 1000, 400)).toBe(true);
      expect(canTriggerEvent(-1, 500, 400)).toBe(true);
    });

    it('chặn sự kiện khi khoảng cách chưa đủ minIntervalMs', () => {
      expect(canTriggerEvent(1000, 1200, 400)).toBe(false);
      expect(canTriggerEvent(1000, 1399, 400)).toBe(false);
    });

    it('cho phép sự kiện khi khoảng cách >= minIntervalMs', () => {
      expect(canTriggerEvent(1000, 1400, 400)).toBe(true);
      expect(canTriggerEvent(1000, 2000, 400)).toBe(true);
    });
  });

  describe('wordProgressPct', () => {
    it('trả về 0 khi totalWords <= 0', () => {
      expect(wordProgressPct(0, 0)).toBe(0);
      expect(wordProgressPct(5, -1)).toBe(0);
    });

    it('tính đúng tiến độ phần trăm hoàn thành từ', () => {
      expect(wordProgressPct(0, 4)).toBe(0);
      expect(wordProgressPct(1, 4)).toBe(25);
      expect(wordProgressPct(2, 4)).toBe(50);
      expect(wordProgressPct(4, 4)).toBe(100);
    });

    it('kẹp giá trị trong khoảng 0..100', () => {
      expect(wordProgressPct(-1, 5)).toBe(0);
      expect(wordProgressPct(10, 5)).toBe(100);
    });
  });

  describe('timeForWord', () => {
    it('trả về tối thiểu 8 giây khi len <= 0 hoặc len nhỏ', () => {
      expect(timeForWord(0)).toBe(8);
      expect(timeForWord(-1)).toBe(8);
      expect(timeForWord(1)).toBe(8);
    });

    it('tính thời gian tỉ lệ theo độ dài từ', () => {
      // 5 + 3*2 = 11s
      expect(timeForWord(3)).toBe(11);
      // 5 + 5*2 = 15s
      expect(timeForWord(5)).toBe(15);
      // 5 + 8*2 = 21s
      expect(timeForWord(8)).toBe(21);
    });

    it('kẹp trần tối đa 30 giây cho từ dài', () => {
      expect(timeForWord(15)).toBe(30);
      expect(timeForWord(25)).toBe(30);
    });
  });

  describe('calculateWordScore', () => {
    it('tính điểm cơ bản khi hết thời gian và không có combo', () => {
      const score = calculateWordScore(0, 15, 0);
      expect(score.base).toBe(10);
      expect(score.timeBonus).toBe(0);
      expect(score.multiplier).toBe(1);
      expect(score.total).toBe(10);
    });

    it('thưởng điểm thời gian nhanh có trần tối đa 15 XP', () => {
      // Còn đầy đủ thời gian
      const scoreFull = calculateWordScore(15, 15, 0);
      expect(scoreFull.timeBonus).toBe(15);
      expect(scoreFull.total).toBe(25);

      // Còn một nửa thời gian
      const scoreHalf = calculateWordScore(7.5, 15, 0);
      expect(scoreHalf.timeBonus).toBe(8);
      expect(scoreHalf.total).toBe(18);
    });

    it('nhân hệ số điểm theo mốc combo', () => {
      // Combo >= 2: x1.5
      const scoreCombo2 = calculateWordScore(0, 15, 2);
      expect(scoreCombo2.multiplier).toBe(1.5);
      expect(scoreCombo2.total).toBe(15);

      // Combo >= 5: x2.0
      const scoreCombo5 = calculateWordScore(0, 15, 5);
      expect(scoreCombo5.multiplier).toBe(2);
      expect(scoreCombo5.total).toBe(20);

      // Combo >= 10: x2.5
      const scoreCombo10 = calculateWordScore(15, 15, 10);
      expect(scoreCombo10.multiplier).toBe(2.5);
      // (10 + 15) * 2.5 = 62.5 -> 63
      expect(scoreCombo10.total).toBe(63);
    });
  });

  describe('livesLevel', () => {
    it('trả về critical khi <= 1 tim', () => {
      expect(livesLevel(1)).toBe('critical');
      expect(livesLevel(0)).toBe('critical');
    });

    it('trả về warn khi còn 2 tim', () => {
      expect(livesLevel(2)).toBe('warn');
    });

    it('trả về ok khi còn 3 tim', () => {
      expect(livesLevel(3)).toBe('ok');
    });
  });

  describe('shouldAutoHintFirstLetter', () => {
    it('chưa gợi ý nếu lỗi < 2', () => {
      expect(shouldAutoHintFirstLetter(0)).toBe(false);
      expect(shouldAutoHintFirstLetter(1)).toBe(false);
    });

    it('tự gợi ý khi lỗi chữ đầu >= 2 lần', () => {
      expect(shouldAutoHintFirstLetter(2)).toBe(true);
      expect(shouldAutoHintFirstLetter(3)).toBe(true);
    });
  });

  describe('triggerHaptic', () => {
    const originalNavigator = globalThis.navigator;

    beforeEach(() => {
      vi.stubGlobal('navigator', {
        vibrate: vi.fn(),
      });
    });

    afterEach(() => {
      vi.stubGlobal('navigator', originalNavigator);
      if (typeof window !== 'undefined') {
        delete (window as { matchMedia?: unknown }).matchMedia;
      }
      vi.restoreAllMocks();
    });

    it('gọi navigator.vibrate khi thiết bị hỗ trợ và không bật giảm chuyển động', () => {
      const matchMediaMock = vi.fn().mockReturnValue({ matches: false });
      vi.stubGlobal('matchMedia', matchMediaMock);
      if (typeof window !== 'undefined') {
        window.matchMedia = matchMediaMock as unknown as typeof window.matchMedia;
      }
      triggerHaptic(8);
      expect(navigator.vibrate).toHaveBeenCalledWith(8);
    });

    it('không rung nếu bật giảm chuyển động (prefers-reduced-motion: reduce)', () => {
      const matchMediaMock = vi.fn().mockReturnValue({ matches: true });
      vi.stubGlobal('matchMedia', matchMediaMock);
      if (typeof window !== 'undefined') {
        window.matchMedia = matchMediaMock as unknown as typeof window.matchMedia;
      }
      triggerHaptic(45);
      expect(navigator.vibrate).not.toHaveBeenCalled();
    });
  });
});
