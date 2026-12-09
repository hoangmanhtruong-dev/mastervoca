import { describe, expect, it } from 'vitest';
import { hashString, mulberry32, pickDaily, seededRng, shuffle } from '@/lib/core/rng';

describe('rng', () => {
  it('cùng seed cho cùng dãy số', () => {
    const a = seededRng('abc');
    const b = seededRng('abc');
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });

  it('khác seed cho dãy khác và nằm trong [0,1)', () => {
    const a = mulberry32(1);
    const b = mulberry32(2);
    expect(a()).not.toBe(b());
    for (let i = 0; i < 1000; i++) {
      const v = a();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('hashString ổn định', () => {
    expect(hashString('daily')).toBe(hashString('daily'));
    expect(hashString('a')).not.toBe(hashString('b'));
  });

  it('shuffle giữ nguyên phần tử, không sửa mảng gốc, lặp lại được theo seed', () => {
    const src = [1, 2, 3, 4, 5, 6, 7, 8];
    const out = shuffle(src, seededRng('x'));
    expect([...out].sort()).toEqual(src);
    expect(src).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(shuffle(src, seededRng('x'))).toEqual(out);
  });

  it('pickDaily cố định theo ngày, đổi theo ngày/salt, và an toàn với mảng rỗng', () => {
    const items = Array.from({ length: 50 }, (_, i) => i);
    expect(pickDaily(items, '2026-03-10')).toBe(pickDaily(items, '2026-03-10'));
    const picks = new Set(Array.from({ length: 30 }, (_, d) => pickDaily(items, `2026-03-${String(d + 1).padStart(2, '0')}`)));
    expect(picks.size).toBeGreaterThan(10);
    expect(pickDaily([], '2026-03-10')).toBeUndefined();
  });
});
