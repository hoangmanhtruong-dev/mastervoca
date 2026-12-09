import { describe, expect, it } from 'vitest';
import {
  LANES,
  LIVES,
  MAX_SLOWS,
  MAX_PEEKS,
  clampLane,
  moveLane,
  travelMs,
  slowedTravelMs,
  gateScoreWithPeek,
  normalGateScore,
  accuracyPct,
  speedSeconds,
  levelForLives,
  summarizeRunner,
  resolveGate,
  buildGates,
} from '@/lib/games/laneRunner';
import { emptyStats, makeWord } from './helpers';

describe('Logic thuần Chạy đường đua (laneRunner)', () => {
  describe('Hằng số cơ bản', () => {
    it('LANES = 3 và LIVES = 3', () => {
      expect(LANES).toBe(3);
      expect(LIVES).toBe(3);
      expect(MAX_SLOWS).toBe(2);
      expect(MAX_PEEKS).toBe(1);
    });
  });

  describe('clampLane & moveLane', () => {
    it('clampLane giữ giá trị trong khoảng 0..2', () => {
      expect(clampLane(-2)).toBe(0);
      expect(clampLane(0)).toBe(0);
      expect(clampLane(1)).toBe(1);
      expect(clampLane(2)).toBe(2);
      expect(clampLane(3)).toBe(2);
      expect(clampLane(10)).toBe(2);
    });

    it('moveLane dịch chuyển sang trái/phải có chặn biên', () => {
      expect(moveLane(1, -1)).toBe(0);
      expect(moveLane(0, -1)).toBe(0);
      expect(moveLane(1, 1)).toBe(2);
      expect(moveLane(2, 1)).toBe(2);
    });
  });

  describe('travelMs: thời gian cổng di chuyển', () => {
    it('tốc độ tăng dần (thời gian giảm) theo level và có mức sàn 2400ms', () => {
      expect(travelMs(0)).toBe(6500);
      expect(travelMs(1)).toBe(6150);
      expect(travelMs(2)).toBe(5800);
      expect(travelMs(10)).toBe(3000);
      expect(travelMs(11)).toBe(2650);
      expect(travelMs(12)).toBe(2400);
      expect(travelMs(15)).toBe(2400);
      expect(travelMs(20)).toBe(2400);
    });

    it('level âm được chặn về level 0', () => {
      expect(travelMs(-1)).toBe(6500);
      expect(travelMs(-5)).toBe(6500);
    });
  });

  describe('slowedTravelMs: làm chậm cổng hiện tại 40% mỗi lần', () => {
    it('tăng 40% cho lần dùng đầu tiên', () => {
      expect(slowedTravelMs(6500, 1)).toBe(9100);
      expect(slowedTravelMs(2400, 1)).toBe(3360);
      expect(slowedTravelMs(5000, 1)).toBe(7000);
    });

    it('tăng 80% khi dùng 2 lần', () => {
      expect(slowedTravelMs(5000, 2)).toBe(9000);
      expect(slowedTravelMs(2400, 2)).toBe(4320);
    });

    it('hỗ trợ tham số boolean hoặc mặc định', () => {
      expect(slowedTravelMs(5000)).toBe(7000);
      expect(slowedTravelMs(5000, true)).toBe(7000);
      expect(slowedTravelMs(5000, false)).toBe(5000);
    });

    it('xử lý giá trị biên: thời gian <= 0 hoặc lượt <= 0', () => {
      expect(slowedTravelMs(0, 1)).toBe(0);
      expect(slowedTravelMs(-100, 1)).toBe(0);
      expect(slowedTravelMs(5000, 0)).toBe(5000);
      expect(slowedTravelMs(5000, -1)).toBe(5000);
    });
  });

  describe('gateScoreWithPeek: điểm khi qua cổng có hé lộ', () => {
    it('không hé lộ: nhận nguyên điểm', () => {
      expect(gateScoreWithPeek(100, false)).toBe(100);
      expect(gateScoreWithPeek(150, false)).toBe(150);
    });

    it('hé lộ: chỉ nhận 50% điểm, tối thiểu 20 điểm', () => {
      expect(gateScoreWithPeek(100, true)).toBe(50);
      expect(gateScoreWithPeek(100)).toBe(50);
      expect(gateScoreWithPeek(110, true)).toBe(55);
      expect(gateScoreWithPeek(30, true)).toBe(20);
      expect(gateScoreWithPeek(10, true)).toBe(20);
      expect(gateScoreWithPeek(0, true)).toBe(20);
      expect(gateScoreWithPeek(-50, true)).toBe(20);
    });

    it('không hé lộ với điểm âm trả về 0', () => {
      expect(gateScoreWithPeek(-50, false)).toBe(0);
    });
  });

  describe('normalGateScore: điểm qua cổng tăng theo combo', () => {
    it('combo 0 được 110, combo tăng thêm 10 mỗi nấc, trần ở combo 9+ (200 điểm)', () => {
      expect(normalGateScore(0)).toBe(110);
      expect(normalGateScore(1)).toBe(120);
      expect(normalGateScore(5)).toBe(160);
      expect(normalGateScore(9)).toBe(200);
      expect(normalGateScore(15)).toBe(200);
    });
  });

  describe('accuracyPct & speedSeconds & levelForLives', () => {
    it('accuracyPct tính tỉ lệ % chính xác làm tròn', () => {
      expect(accuracyPct(0, 0)).toBe(0);
      expect(accuracyPct(5, 10)).toBe(50);
      expect(accuracyPct(1, 3)).toBe(33);
      expect(accuracyPct(2, 3)).toBe(67);
      expect(accuracyPct(10, 10)).toBe(100);
      expect(accuracyPct(-1, 5)).toBe(0);
    });

    it('speedSeconds định dạng tốc độ giây/cổng', () => {
      expect(speedSeconds(6500)).toBe('6.5');
      expect(speedSeconds(2400)).toBe('2.4');
      expect(speedSeconds(0)).toBe('0.0');
      expect(speedSeconds(-500)).toBe('0.0');
    });

    it('levelForLives cảnh báo khi còn 1 tim', () => {
      expect(levelForLives(3)).toBe('ok');
      expect(levelForLives(2)).toBe('ok');
      expect(levelForLives(1)).toBe('warn');
      expect(levelForLives(0)).toBe('warn');
    });
  });

  describe('summarizeRunner', () => {
    it('tổng hợp đúng thông số của 6 widget', () => {
      const summary = summarizeRunner({
        passed: 4,
        total: 10,
        correct: 3,
        lives: 2,
        streak: 2,
        bestStreak: 3,
        xp: 45,
        travelMs: 5800,
      });

      expect(summary.passed).toBe(4);
      expect(summary.total).toBe(10);
      expect(summary.correct).toBe(3);
      expect(summary.lives).toBe(2);
      expect(summary.accuracy).toBe(75);
      expect(summary.streak).toBe(2);
      expect(summary.bestStreak).toBe(3);
      expect(summary.xp).toBe(45);
      expect(summary.speed).toBe('5.8');
    });
  });

  describe('resolveGate', () => {
    it('đúng khi người chơi ở làn đáp án, sai khi khác làn', () => {
      expect(resolveGate(0, { correctLane: 0 })).toBe(true);
      expect(resolveGate(1, { correctLane: 0 })).toBe(false);
      expect(resolveGate(2, { correctLane: 2 })).toBe(true);
    });
  });

  describe('buildGates', () => {
    const words = [
      makeWord('w1', 'apple'),
      makeWord('w2', 'banana'),
      makeWord('w3', 'cat'),
      makeWord('w4', 'dog'),
    ];

    it('tạo danh sách cổng với đủ 3 làn và đáp án hợp lệ', () => {
      const gates = buildGates(words, emptyStats(), { max: 4 });
      expect(gates.length).toBeGreaterThan(0);
      expect(gates.length).toBeLessThanOrEqual(4);

      for (const g of gates) {
        expect(g.options.length).toBe(LANES);
        expect(g.correctLane).toBeGreaterThanOrEqual(0);
        expect(g.correctLane).toBeLessThan(LANES);
        expect(g.options[g.correctLane].id).toBe(g.word.id);
      }
    });

    it('danh sách từ ít hơn 2 trả về mảng rỗng', () => {
      expect(buildGates([], emptyStats())).toEqual([]);
      expect(buildGates([makeWord('w1', 'apple')], emptyStats())).toEqual([]);
    });
  });
});
