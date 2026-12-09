import { describe, expect, it } from 'vitest';
import {
  buildCloze,
  buildClozeQuestions,
  clozeScore,
  pickEliminations,
  speedBonus,
  summarizeCloze,
  type ClozeAnswerRecord,
} from '@/lib/games/cloze';
import { makeWord } from './helpers';

describe('Logic trò Điền chỗ trống (cloze.ts)', () => {
  describe('speedBonus(seconds)', () => {
    it('thưởng 30 điểm khi trả lời trong vòng <= 4 giây', () => {
      expect(speedBonus(0)).toBe(30);
      expect(speedBonus(1)).toBe(30);
      expect(speedBonus(3.99)).toBe(30);
      expect(speedBonus(4.0)).toBe(30);
    });

    it('thưởng 15 điểm khi trả lời từ > 4 giây đến <= 8 giây', () => {
      expect(speedBonus(4.01)).toBe(15);
      expect(speedBonus(6)).toBe(15);
      expect(speedBonus(7.99)).toBe(15);
      expect(speedBonus(8.0)).toBe(15);
    });

    it('không thưởng điểm khi trả lời > 8 giây', () => {
      expect(speedBonus(8.01)).toBe(0);
      expect(speedBonus(10)).toBe(0);
      expect(speedBonus(60)).toBe(0);
    });

    it('xử lý giá trị biên và đầu vào không hợp lệ', () => {
      expect(speedBonus(-1)).toBe(0);
      expect(speedBonus(Number.NaN)).toBe(0);
      expect(speedBonus(-0.01)).toBe(0);
    });
  });

  describe('pickEliminations(options, correctWordId, rng)', () => {
    const w1 = makeWord('w1', 'apple');
    const w2 = makeWord('w2', 'banana');
    const w3 = makeWord('w3', 'cat');
    const w4 = makeWord('w4', 'dog');

    it('với 4 lựa chọn (1 đúng, 3 sai): loại đúng 2 đáp án sai, không bao giờ loại đáp án đúng', () => {
      const options = [w1, w2, w3, w4];
      const eliminated = pickEliminations(options, 'w1');

      expect(eliminated).toHaveLength(2);
      expect(eliminated).not.toContain('w1');
      for (const id of eliminated) {
        expect(['w2', 'w3', 'w4']).toContain(id);
      }
      expect(eliminated[0]).not.toBe(eliminated[1]);
    });

    it('với 3 lựa chọn (1 đúng, 2 sai): loại 1 đáp án sai để luôn còn >= 2 lựa chọn', () => {
      const options = [w1, w2, w3];
      const eliminated = pickEliminations(options, 'w1');

      expect(eliminated).toHaveLength(1);
      expect(eliminated).not.toContain('w1');
      expect(['w2', 'w3']).toContain(eliminated[0]);
    });

    it('với 2 lựa chọn (1 đúng, 1 sai): không loại thêm để luôn còn >= 2 lựa chọn', () => {
      const options = [w1, w2];
      const eliminated = pickEliminations(options, 'w1');

      expect(eliminated).toEqual([]);
    });

    it('với mảng rỗng hoặc 1 phần tử: không loại', () => {
      expect(pickEliminations([], 'w1')).toEqual([]);
      expect(pickEliminations([w1], 'w1')).toEqual([]);
    });

    it('dùng RNG truyền vào ổn định', () => {
      const options = [w1, w2, w3, w4];
      // Deterministic RNG
      const mockRng = () => 0;
      const res1 = pickEliminations(options, 'w1', mockRng);
      const res2 = pickEliminations(options, 'w1', mockRng);
      expect(res1).toEqual(res2);
    });
  });

  describe('clozeScore(combo, bonus, hintsUsed)', () => {
    it('tính điểm cơ bản 100 + 10 * min(combo, 10)', () => {
      expect(clozeScore(0)).toBe(100);
      expect(clozeScore(1)).toBe(110);
      expect(clozeScore(5)).toBe(150);
      expect(clozeScore(10)).toBe(200);
      expect(clozeScore(15)).toBe(200); // capped at 10
    });

    it('cộng thêm điểm thưởng tốc độ', () => {
      expect(clozeScore(0, 30, 0)).toBe(130);
      expect(clozeScore(1, 30, 0)).toBe(140);
      expect(clozeScore(2, 15, 0)).toBe(135);
      expect(clozeScore(10, 30, 0)).toBe(230);
    });

    it('trừ 25 điểm khi dùng gợi ý', () => {
      expect(clozeScore(0, 0, 1)).toBe(75);
      expect(clozeScore(0, 30, 1)).toBe(105);
      expect(clozeScore(1, 30, 1)).toBe(115);
      expect(clozeScore(5, 15, 1)).toBe(140);
    });

    it('điểm tối thiểu luôn là 25', () => {
      expect(clozeScore(0, 0, 4)).toBe(25); // 100 - 100 = 0 -> sàn 25
      expect(clozeScore(0, 0, 10)).toBe(25);
    });

    it('xử lý giá trị biên và đầu vào âm/NaN', () => {
      expect(clozeScore(-5, -10, 10)).toBe(25);
      expect(clozeScore(Number.NaN, Number.NaN, Number.NaN)).toBe(100);
    });
  });

  describe('summarizeCloze(records)', () => {
    it('tổng kết mảng rỗng đúng chuẩn', () => {
      const summary = summarizeCloze([]);
      expect(summary).toEqual({
        answered: 0,
        correct: 0,
        wrong: 0,
        accuracy: 100,
        currentStreak: 0,
        bestStreak: 0,
        avgSeconds: 0,
        fastest: null,
      });
    });

    it('tính chính xác khi tất cả đều đúng', () => {
      const records: ClozeAnswerRecord[] = [
        { ok: true, seconds: 2.5, points: 130, wordId: 'w1' },
        { ok: true, seconds: 3.5, points: 140, wordId: 'w2' },
        { ok: true, seconds: 1.2, points: 150, wordId: 'w3' },
      ];
      const summary = summarizeCloze(records);
      expect(summary.answered).toBe(3);
      expect(summary.correct).toBe(3);
      expect(summary.wrong).toBe(0);
      expect(summary.accuracy).toBe(100);
      expect(summary.currentStreak).toBe(3);
      expect(summary.bestStreak).toBe(3);
      expect(summary.fastest).toBe(1.2);
      expect(summary.avgSeconds).toBe(2.4); // (2.5 + 3.5 + 1.2) / 3 = 7.2 / 3 = 2.4
    });

    it('tính chuỗi ngắt quãng và tỷ lệ chính xác', () => {
      const records: ClozeAnswerRecord[] = [
        { ok: true, seconds: 2, points: 100, wordId: 'w1' },
        { ok: true, seconds: 3, points: 110, wordId: 'w2' },
        { ok: false, seconds: 5, points: 0, wordId: 'w3' },
        { ok: true, seconds: 1, points: 100, wordId: 'w4' },
      ];
      const summary = summarizeCloze(records);
      expect(summary.answered).toBe(4);
      expect(summary.correct).toBe(3);
      expect(summary.wrong).toBe(1);
      expect(summary.accuracy).toBe(75);
      expect(summary.bestStreak).toBe(2);
      expect(summary.currentStreak).toBe(1);
      expect(summary.fastest).toBe(1);
    });
  });

  describe('buildCloze(word, sentence)', () => {
    it('khớp nguyên từ hoa thường', () => {
      const res = buildCloze('apple', 'I like an Apple every morning.');
      expect(res).not.toBeNull();
      expect(res?.before).toBe('I like an ');
      expect(res?.token).toBe('Apple');
      expect(res?.after).toBe(' every morning.');
    });

    it('khớp theo gốc từ biến thể', () => {
      const res = buildCloze('recommend', 'She recommended this book.');
      expect(res).not.toBeNull();
      expect(res?.token).toBe('recommended');
    });

    it('trả về null nếu không có từ nào khớp', () => {
      expect(buildCloze('cat', 'A dog is barking.')).toBeNull();
    });
  });

  describe('buildClozeQuestions(words, opts)', () => {
    const words = [
      makeWord('w1', 'apple', { example: 'An apple a day.' }),
      makeWord('w2', 'banana', { example: 'A banana is sweet.' }),
      makeWord('w3', 'cherry', { example: 'Fresh cherry here.' }),
      makeWord('w4', 'date', { example: 'Sweet date fruit.' }),
      makeWord('w5', 'elderberry', { example: 'Wild elderberry bush.' }),
    ];

    it('tạo danh sách câu hỏi với tối đa số câu yêu cầu và có 4 options', () => {
      const questions = buildClozeQuestions(words, { max: 3 });
      expect(questions).toHaveLength(3);
      for (const q of questions) {
        expect(q.options).toHaveLength(4);
        expect(q.options.some((o) => o.id === q.word.id)).toBe(true);
      }
    });
  });
});
