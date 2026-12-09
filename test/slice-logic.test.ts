import { describe, expect, it } from 'vitest';
import {
  accuracyPct,
  isGone,
  isStreakMilestone,
  launchFor,
  levelForLives,
  positionAt,
  progressPct,
  scoreForSlice,
  segmentHitsCircle,
  timeScale,
  GRAVITY,
  LIVES,
  MAX_SLOW,
  SLOW_DURATION_S,
  SLOW_FACTOR,
} from '@/lib/games/slice';

describe('Logic chém chữ (src/lib/slice.ts)', () => {
  describe('Hằng số trò chơi', () => {
    it('khởi tạo mạng LIVES = 3, trần làm chậm MAX_SLOW = 2, thời lượng 4s, hệ số 0.5', () => {
      expect(LIVES).toBe(3);
      expect(MAX_SLOW).toBe(2);
      expect(SLOW_DURATION_S).toBe(4);
      expect(SLOW_FACTOR).toBe(0.5);
      expect(GRAVITY).toBe(900);
    });
  });

  describe('timeScale (làm chậm thời gian vật lý)', () => {
    it('trả về 0.5 khi thời gian hiện tại nhỏ hơn mốc kết thúc', () => {
      expect(timeScale(0, 4000)).toBe(0.5);
      expect(timeScale(1000, 4000)).toBe(0.5);
      expect(timeScale(3999, 4000)).toBe(0.5);
      expect(timeScale(1.5, 4.0)).toBe(0.5);
    });

    it('trả về 1.0 khi thời gian hiện tại bằng hoặc vượt quá mốc kết thúc', () => {
      expect(timeScale(4000, 4000)).toBe(1.0);
      expect(timeScale(4001, 4000)).toBe(1.0);
      expect(timeScale(10000, 4000)).toBe(1.0);
      expect(timeScale(4.0, 4.0)).toBe(1.0);
      expect(timeScale(4.1, 4.0)).toBe(1.0);
    });

    it('hoạt động đúng với giá trị 0 hoặc mốc kết thúc 0', () => {
      expect(timeScale(0, 0)).toBe(1.0);
      expect(timeScale(100, 0)).toBe(1.0);
    });
  });

  describe('accuracyPct (độ chính xác phần trăm)', () => {
    it('khi chưa có lượt chém nào (total = 0) trả về 100%', () => {
      expect(accuracyPct(0, 0)).toBe(100);
      expect(accuracyPct(0, -1)).toBe(100);
    });

    it('tính đúng tỉ lệ phần trăm làm tròn chuẩn', () => {
      expect(accuracyPct(1, 1)).toBe(100);
      expect(accuracyPct(3, 4)).toBe(75);
      expect(accuracyPct(1, 3)).toBe(33);
      expect(accuracyPct(2, 3)).toBe(67);
      expect(accuracyPct(0, 5)).toBe(0);
    });

    it('giới hạn an toàn trong khoảng 0..100', () => {
      expect(accuracyPct(15, 10)).toBe(100);
      expect(accuracyPct(-2, 10)).toBe(0);
    });
  });

  describe('isStreakMilestone (mốc chuỗi 3, 5, 8)', () => {
    it('trả về true tại đúng các mốc 3, 5, 8', () => {
      expect(isStreakMilestone(3)).toBe(true);
      expect(isStreakMilestone(5)).toBe(true);
      expect(isStreakMilestone(8)).toBe(true);
    });

    it('trả về false ở các giá trị khác', () => {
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

  describe('progressPct (tiến độ câu hỏi)', () => {
    it('trả về 0 khi total <= 0', () => {
      expect(progressPct(0, 0)).toBe(0);
      expect(progressPct(1, -5)).toBe(0);
    });

    it('tính đúng tiến độ phần trăm và làm tròn', () => {
      expect(progressPct(0, 12)).toBe(0);
      expect(progressPct(3, 12)).toBe(25);
      expect(progressPct(6, 12)).toBe(50);
      expect(progressPct(12, 12)).toBe(100);
    });

    it('chặn trần tối đa 100%', () => {
      expect(progressPct(15, 12)).toBe(100);
    });
  });

  describe('levelForLives (mức cảnh báo của đảo)', () => {
    it('trả về "ok" khi còn 2 hoặc 3 tim', () => {
      expect(levelForLives(3)).toBe('ok');
      expect(levelForLives(2)).toBe('ok');
    });

    it('trả về "warn" khi còn 1 hoặc 0 tim', () => {
      expect(levelForLives(1)).toBe('warn');
      expect(levelForLives(0)).toBe('warn');
      expect(levelForLives(-1)).toBe('warn');
    });
  });

  describe('scoreForSlice (điểm chém từ theo chuỗi)', () => {
    it('tính điểm chuẩn theo công thức 100 + 10 * min(combo, 10)', () => {
      expect(scoreForSlice(0)).toBe(100);
      expect(scoreForSlice(1)).toBe(110);
      expect(scoreForSlice(5)).toBe(150);
      expect(scoreForSlice(10)).toBe(200);
      expect(scoreForSlice(15)).toBe(200); // kẹp trần tại 10
    });
  });

  describe('segmentHitsCircle (kiểm tra va chạm nhát chém)', () => {
    it('trả về true khi đoạn thẳng cắt ngang qua hình tròn', () => {
      // Đoạn từ (0, 50) đến (100, 50), tâm hình tròn (50, 50), bán kính 10
      expect(segmentHitsCircle(0, 50, 100, 50, 50, 50, 10)).toBe(true);
    });

    it('trả về true khi một đầu mút nằm bên trong hình tròn', () => {
      expect(segmentHitsCircle(50, 50, 100, 100, 52, 52, 10)).toBe(true);
    });

    it('trả về false khi nhát chém trượt ngoài phạm vi bán kính', () => {
      // Đoạn từ (0, 0) đến (100, 0), tâm hình tròn (50, 50), bán kính 20
      expect(segmentHitsCircle(0, 0, 100, 0, 50, 50, 20)).toBe(false);
    });

    it('hoạt động đúng khi đoạn thẳng có độ dài bằng 0 (chạm tại 1 điểm)', () => {
      expect(segmentHitsCircle(50, 50, 50, 50, 50, 50, 5)).toBe(true);
      expect(segmentHitsCircle(0, 0, 0, 0, 50, 50, 5)).toBe(false);
    });
  });

  describe('Vật lý bay quả (launchFor, positionAt, isGone)', () => {
    it('launchFor tạo thông số tung hợp lệ trong khung hình', () => {
      const l = launchFor(0, 4, 800, 600, () => 0.5);
      expect(l.y0).toBe(640);
      expect(l.vy).toBeLessThan(0); // vận tốc hướng lên
      expect(l.delay).toBeGreaterThan(0);
    });

    it('positionAt trả về null trước khi delay kết thúc và toạ độ parabol sau đó', () => {
      const l = { x0: 100, y0: 600, vx: 50, vy: -500, delay: 0.5 };
      expect(positionAt(l, 0.2)).toBeNull();
      const p = positionAt(l, 0.5);
      expect(p).not.toBeNull();
      expect(p!.x).toBe(100);
      expect(p!.y).toBe(600);

      // Sau 1 giây kể từ khi tung (tSec = 1.5): t = 1.0s
      const p1 = positionAt(l, 1.5);
      expect(p1!.x).toBe(100 + 50 * 1.0);
      expect(p1!.y).toBe(600 - 500 * 1.0 + 0.5 * GRAVITY * 1.0 * 1.0);
    });

    it('isGone trả về true khi quả đã qua đỉnh và rơi khỏi đáy khung', () => {
      const l = { x0: 100, y0: 600, vx: 0, vy: -300, delay: 0.2 };
      // Trước khi tung
      expect(isGone(l, 0.1, 600)).toBe(false);
      // Đang bay lên
      expect(isGone(l, 0.4, 600)).toBe(false);
      // Đã rơi xuống quá đáy (h + 60 = 660)
      expect(isGone(l, 3.0, 600)).toBe(true);
    });
  });
});
