import { describe, expect, it } from 'vitest';
import type { SrsEntry } from '@/types/vocab';
import { addDays } from '@/lib/core/dates';
import { fadingWordIds, forecastRemembered, memorySnapshot, REMEMBER_AT, retention, retentionAfter, stability } from '@/lib/learning/memory';

const TODAY = '2026-11-17';
const entry = (box: number, last: string, extra: Partial<SrsEntry> = {}): SrsEntry => ({ box, due: addDays(last, [1, 3, 7, 14, 30][box - 1]), wrong: 0, seen: 3, last, ...extra });

describe('mô hình độ nhớ', () => {
  it('độ bền theo hộp và giảm khi hay sai', () => {
    expect(stability({ box: 1, wrong: 0, seen: 5 })).toBe(1);
    expect(stability({ box: 5, wrong: 0, seen: 5 })).toBe(30);
    expect(stability({ box: 3, wrong: 5, seen: 5 })).toBeCloseTo(7 * 0.6);
  });

  it('R = 1 lúc vừa ôn, 0.9 lúc đến hạn, giảm dần sau đó', () => {
    expect(retentionAfter(7, 0)).toBe(1);
    expect(retentionAfter(7, 7)).toBeCloseTo(0.9, 5);
    expect(retentionAfter(7, 30)).toBeLessThan(retentionAfter(7, 14));
  });

  it('mục chưa học (hộp 0) không có độ nhớ; mục cũ không có `last` được suy ra từ due', () => {
    expect(retention({ box: 0, due: TODAY, wrong: 0, seen: 0 }, TODAY)).toBeNull();
    const old: SrsEntry = { box: 2, due: TODAY, wrong: 0, seen: 2 }; // last suy ra = due - 3 ngày
    expect(retention(old, TODAY)).toBeCloseTo(retentionAfter(3, 3), 5);
  });

  it('đếm đang nhớ / sắp quên / đã quên', () => {
    const srs = {
      fresh: entry(3, TODAY), // vừa ôn: nhớ
      mid: entry(1, addDays(TODAY, -2)), // R ≈ 0.82 nhưng ngày mai < 0.8: sắp quên
      fading: entry(1, addDays(TODAY, -3)), // R = 0.75: sắp quên
      lost: entry(1, addDays(TODAY, -40)), // R rất thấp: đã quên
      unseen: { box: 0, due: TODAY, wrong: 0, seen: 0 } as SrsEntry,
    };
    const s = memorySnapshot(srs, TODAY);
    expect(s.total).toBe(4);
    expect(s.remembered).toBe(2); // fresh + mid
    expect(s.fading).toBe(2); // mid + fading
    expect(s.forgotten).toBe(1);
  });

  it('con số "đang nhớ" tụt khi nghỉ học', () => {
    const srs = { a: entry(2, TODAY), b: entry(1, TODAY), c: entry(3, TODAY) };
    const now = memorySnapshot(srs, TODAY).remembered;
    const later = forecastRemembered(srs, TODAY, 20);
    expect(now).toBe(3);
    expect(later).toBeLessThan(now);
  });

  it('từ cần cứu xếp yếu nhất trước, giới hạn số lượng, bỏ từ còn chắc', () => {
    const srs = {
      fresh: entry(5, TODAY),
      weak: entry(1, addDays(TODAY, -10)),
      weaker: entry(1, addDays(TODAY, -30)),
      fading: entry(1, addDays(TODAY, -3)),
    };
    expect(fadingWordIds(srs, TODAY)).toEqual(['weaker', 'weak', 'fading']);
    expect(fadingWordIds(srs, TODAY, 2)).toEqual(['weaker', 'weak']);
    expect(retention(srs.fresh, TODAY)!).toBeGreaterThanOrEqual(REMEMBER_AT);
  });
});
