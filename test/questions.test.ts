import { describe, expect, it } from 'vitest';
import { buildOptions, buildQuizQuestions, prioritizeWords } from '@/lib/learning/questions';
import { seededRng } from '@/lib/core/rng';
import { emptyStats, makeWord } from './helpers';

const pool = Array.from({ length: 12 }, (_, i) => makeWord(`w${i}`, `word${i}`));

describe('buildOptions', () => {
  it('luôn chứa đáp án đúng, không trùng, đủ số lượng', () => {
    for (let i = 0; i < 50; i++) {
      const opts = buildOptions(pool[0], pool, 4, seededRng(String(i)));
      expect(opts).toHaveLength(4);
      expect(opts.some((o) => o.id === 'w0')).toBe(true);
      expect(new Set(opts.map((o) => o.id)).size).toBe(4);
    }
  });

  it('bộ từ nhỏ thì trả về ít lựa chọn hơn nhưng vẫn có đáp án', () => {
    const opts = buildOptions(pool[0], pool.slice(0, 2), 4);
    expect(opts.map((o) => o.id).sort()).toEqual(['w0', 'w1']);
  });

  it('bỏ qua từ gây nhiễu trùng chữ với đáp án', () => {
    const dup = makeWord('dup', 'word0');
    const opts = buildOptions(pool[0], [pool[0], dup, pool[1]], 3);
    expect(opts.some((o) => o.id === 'dup')).toBe(false);
  });
});

describe('prioritizeWords', () => {
  it('đưa từ hay sai lên đầu', () => {
    const stats = emptyStats({ mistypedWordIds: ['w5', 'w9'] });
    const out = prioritizeWords(pool, stats, seededRng('p'));
    expect(out.slice(0, 2).map((w) => w.id).sort()).toEqual(['w5', 'w9']);
    expect(out).toHaveLength(pool.length);
  });
});

describe('buildQuizQuestions', () => {
  it('giới hạn số câu, xoay vòng 3 kiểu, câu nghe không có lựa chọn', () => {
    const qs = buildQuizQuestions(pool, emptyStats(), { max: 9, rng: seededRng('q') });
    expect(qs).toHaveLength(9);
    expect(new Set(qs.map((q) => q.type)).size).toBe(3);
    for (const q of qs) {
      if (q.type === 'listen') expect(q.options).toHaveLength(0);
      else expect(q.options.some((o) => o.id === q.word.id)).toBe(true);
    }
    expect(new Set(qs.map((q) => q.word.id)).size).toBe(9);
  });
});
