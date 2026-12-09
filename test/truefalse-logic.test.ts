import { describe, expect, it } from 'vitest';
import {
  canAwardTimeBonus,
  CRITICAL_AT,
  levelFor,
  MAX_BONUS_TIERS,
  multiplierFor,
  nextQuestion,
  pointsFor,
  ROUND_SECONDS,
  SKIPS,
  speedBonus,
  summarize,
  tierUp,
  TIME_BONUS_PER_TIER,
  WARN_AT,
} from '@/lib/games/trueFalse';
import type { VocabWord } from '@/types/vocab';

const makeWord = (id: string, word = id): VocabWord => ({
  id,
  word,
  ipa: `/${word}/`,
  vietnamese: `nghĩa ${word}`,
  partOfSpeech: 'noun',
  example: `This is ${word}.`,
  exampleVi: `Đây là ${word}.`,
  band: '0-3.0',
  topicId: 't1',
  topicName: 'T1',
});

describe('Logic Đúng sai tốc độ (trueFalse.ts)', () => {
  it('hằng số đúng quy định', () => {
    expect(ROUND_SECONDS).toBe(60);
    expect(WARN_AT).toBe(10);
    expect(CRITICAL_AT).toBe(5);
    expect(SKIPS).toBe(3);
    expect(TIME_BONUS_PER_TIER).toBe(3);
    expect(MAX_BONUS_TIERS).toBe(4);
  });

  describe('canAwardTimeBonus', () => {
    it('cho phép cộng giờ khi số lần đã cộng < MAX_BONUS_TIERS (0..3), chặn từ 4 trở lên', () => {
      expect(canAwardTimeBonus(0)).toBe(true);
      expect(canAwardTimeBonus(1)).toBe(true);
      expect(canAwardTimeBonus(2)).toBe(true);
      expect(canAwardTimeBonus(3)).toBe(true);
      expect(canAwardTimeBonus(4)).toBe(false);
      expect(canAwardTimeBonus(5)).toBe(false);
      expect(canAwardTimeBonus(10)).toBe(false);
    });
  });

  describe('multiplierFor và pointsFor', () => {
    it('hệ số nhân tăng mỗi 5 câu đúng liên tiếp, tối đa x5', () => {
      expect(multiplierFor(-1)).toBe(1);
      expect(multiplierFor(0)).toBe(1);
      expect(multiplierFor(1)).toBe(1);
      expect(multiplierFor(4)).toBe(1);
      expect(multiplierFor(5)).toBe(2);
      expect(multiplierFor(9)).toBe(2);
      expect(multiplierFor(10)).toBe(3);
      expect(multiplierFor(14)).toBe(3);
      expect(multiplierFor(15)).toBe(4);
      expect(multiplierFor(19)).toBe(4);
      expect(multiplierFor(20)).toBe(5);
      expect(multiplierFor(35)).toBe(5);
    });

    it('điểm cơ bản bằng 100 nhân với multiplier', () => {
      expect(pointsFor(0)).toBe(100);
      expect(pointsFor(4)).toBe(100);
      expect(pointsFor(5)).toBe(200);
      expect(pointsFor(10)).toBe(300);
      expect(pointsFor(15)).toBe(400);
      expect(pointsFor(20)).toBe(500);
    });
  });

  describe('tierUp', () => {
    it('chỉ đúng khi bậc nhân tăng (chuỗi đạt 5, 10, 15, 20)', () => {
      expect(tierUp(0, 1)).toBe(false);
      expect(tierUp(3, 4)).toBe(false);
      expect(tierUp(4, 5)).toBe(true);
      expect(tierUp(5, 6)).toBe(false);
      expect(tierUp(8, 9)).toBe(false);
      expect(tierUp(9, 10)).toBe(true);
      expect(tierUp(14, 15)).toBe(true);
      expect(tierUp(19, 20)).toBe(true);
      expect(tierUp(24, 25)).toBe(false); // đã kịch trần x5
      expect(tierUp(5, 0)).toBe(false); // đứt chuỗi
    });
  });

  describe('speedBonus', () => {
    it('≤ 1.5s nhận +25, ≤ 3s nhận +10, còn lại 0', () => {
      expect(speedBonus(0)).toBe(25);
      expect(speedBonus(0.5)).toBe(25);
      expect(speedBonus(1.5)).toBe(25);
      expect(speedBonus(1.51)).toBe(10);
      expect(speedBonus(2.5)).toBe(10);
      expect(speedBonus(3.0)).toBe(10);
      expect(speedBonus(3.01)).toBe(0);
      expect(speedBonus(5)).toBe(0);
    });
  });

  describe('levelFor', () => {
    it('phân loại mức thời gian đúng theo ngưỡng WARN_AT và CRITICAL_AT', () => {
      expect(levelFor(60)).toBe('ok');
      expect(levelFor(15)).toBe('ok');
      expect(levelFor(10.1)).toBe('ok');
      expect(levelFor(10)).toBe('warn');
      expect(levelFor(8)).toBe('warn');
      expect(levelFor(5.1)).toBe('warn');
      expect(levelFor(5)).toBe('critical');
      expect(levelFor(2)).toBe('critical');
      expect(levelFor(0)).toBe('critical');
      expect(levelFor(-1)).toBe('critical');
    });
  });

  describe('summarize', () => {
    it('mảng rỗng: trả về các thông số bằng 0', () => {
      expect(summarize([])).toEqual({
        answered: 0,
        correct: 0,
        wrong: 0,
        accuracy: 0,
        bestStreak: 0,
        avgSeconds: 0,
        perMinute: 0,
      });
    });

    it('tính đúng cho 1 câu đúng duy nhất', () => {
      const res = summarize([{ ok: true, seconds: 1.5 }]);
      expect(res).toEqual({
        answered: 1,
        correct: 1,
        wrong: 0,
        accuracy: 100,
        bestStreak: 1,
        avgSeconds: 1.5,
        perMinute: 40, // (1 / 1.5) * 60 = 40
      });
    });

    it('tính đúng chuỗi tốt nhất, % chính xác và tốc độ trả lời', () => {
      const records = [
        { ok: true, seconds: 1.0 },
        { ok: true, seconds: 1.2 },
        { ok: true, seconds: 1.4 },
        { ok: false, seconds: 2.0 },
        { ok: true, seconds: 0.8 },
        { ok: true, seconds: 1.0 },
      ];
      // total = 6, correct = 5, wrong = 1
      // accuracy = round(5/6 * 100) = 83%
      // bestStreak = 3 (3 câu đầu)
      // totalSeconds = 1.0 + 1.2 + 1.4 + 2.0 + 0.8 + 1.0 = 7.4
      // avgSeconds = round(7.4 / 6 * 10) / 10 = 1.2
      // perMinute = round(6 / 7.4 * 60) = 49
      const s = summarize(records);
      expect(s.answered).toBe(6);
      expect(s.correct).toBe(5);
      expect(s.wrong).toBe(1);
      expect(s.accuracy).toBe(83);
      expect(s.bestStreak).toBe(3);
      expect(s.avgSeconds).toBe(1.2);
      expect(s.perMinute).toBe(49);
    });

    it('toàn bộ câu sai', () => {
      const records = [
        { ok: false, seconds: 2.0 },
        { ok: false, seconds: 3.0 },
      ];
      const s = summarize(records);
      expect(s.answered).toBe(2);
      expect(s.correct).toBe(0);
      expect(s.wrong).toBe(2);
      expect(s.accuracy).toBe(0);
      expect(s.bestStreak).toBe(0);
      expect(s.avgSeconds).toBe(2.5);
      expect(s.perMinute).toBe(24);
    });

    it('tổng thời gian bằng 0: perMinute bằng 0', () => {
      const s = summarize([{ ok: true, seconds: 0 }]);
      expect(s.perMinute).toBe(0);
      expect(s.avgSeconds).toBe(0);
    });
  });

  describe('nextQuestion', () => {
    const words = [makeWord('w1', 'cat'), makeWord('w2', 'dog'), makeWord('w3', 'bird')];

    it('forceTrue = true luôn trả về câu đúng', () => {
      const q = nextQuestion(words, 0, Math.random, true);
      expect(q.isTrue).toBe(true);
      expect(q.word.id).toBe(q.shown.id);
    });

    it('forceTrue = false trả về câu sai ghép nghĩa từ khác', () => {
      const q = nextQuestion(words, 0, () => 0.99, false);
      expect(q.isTrue).toBe(false);
      expect(q.word.id).not.toBe(q.shown.id);
    });

    it('dưới 2 từ thì luôn trả về isTrue = true', () => {
      const single = [makeWord('w1', 'cat')];
      const q = nextQuestion(single, 0, () => 0.99, false);
      expect(q.isTrue).toBe(true);
      expect(q.shown.id).toBe('w1');
    });

    it('xoay vòng qua danh sách từ theo index', () => {
      const q0 = nextQuestion(words, 0, Math.random, true);
      const q1 = nextQuestion(words, 1, Math.random, true);
      const q3 = nextQuestion(words, 3, Math.random, true);
      expect(q0.word.id).toBe('w1');
      expect(q1.word.id).toBe('w2');
      expect(q3.word.id).toBe('w1'); // 3 % 3 = 0
    });
  });
});
