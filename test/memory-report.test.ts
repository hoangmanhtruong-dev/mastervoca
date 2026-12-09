import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildWeeklyReport, rememberedOn } from '@/lib/learning/memoryReport';
import { StorageService } from '@/services/storageService';
import { addDays } from '@/lib/core/dates';
import { emptyStats } from './helpers';
import type { UserStats } from '@/types/vocab';

const TODAY = '2026-03-18'; // thứ Tư, tuần ISO 2026-W12
const day = (over: Partial<{ words: number; keys: number; correct: number; xp: number; ms: number; remembered: number }> = {}) => ({ words: 0, keys: 0, correct: 0, xp: 0, ms: 0, ...over });

describe('báo cáo trí nhớ tuần', () => {
  it('đang nhớ hôm nay / 7 ngày trước, chênh lệch, chuỗi 7 ngày lấy từ ảnh chụp đã lưu', () => {
    const s: UserStats = emptyStats({
      history: {
        [addDays(TODAY, -7)]: day({ remembered: 100 }),
        [addDays(TODAY, -3)]: day({ remembered: 110, words: 10 }),
        [TODAY]: day({ remembered: 130, words: 20 }),
      },
    });
    const r = buildWeeklyReport(s, TODAY);
    expect(r).toMatchObject({ rememberedNow: 130, rememberedBefore: 100, delta: 30, from: '2026-03-12', to: TODAY });
    expect(r.series).toHaveLength(7);
    expect(r.series.map((x) => x.remembered)).toEqual([100, 100, 100, 110, 110, 110, 130]); // ngày trống lấy ảnh chụp gần nhất trước đó
  });

  it('không có ảnh chụp: ước tính từ mục SRS hiện tại; không có dữ liệu thì 0', () => {
    expect(rememberedOn(emptyStats(), TODAY)).toBe(0);
    const s = emptyStats({ srs: { a: { box: 3, due: '2026-03-25', wrong: 0, seen: 2, last: TODAY } } });
    expect(rememberedOn(s, TODAY)).toBe(1);
  });

  it('tổng từ đã học, phút, ngày học, độ chính xác, XP, ngày học nhiều nhất; so với 7 ngày trước đó', () => {
    const s = emptyStats({
      history: {
        [addDays(TODAY, -10)]: day({ words: 5, ms: 120000 }), // tuần trước
        [addDays(TODAY, -5)]: day({ words: 12, keys: 40, correct: 30, xp: 80, ms: 300000 }),
        [addDays(TODAY, -2)]: day({ words: 20, keys: 60, correct: 54, xp: 120, ms: 600000 }),
        [TODAY]: day({ words: 3, keys: 10, correct: 6, xp: 20, ms: 60000 }),
      },
    });
    const r = buildWeeklyReport(s, TODAY);
    expect(r).toMatchObject({ wordsStudied: 35, prevWordsStudied: 5, minutes: 16, prevMinutes: 2, activeDays: 3, xp: 220 });
    expect(r.accuracy).toBe(Math.round((90 / 110) * 100));
    expect(r.bestDay).toEqual({ date: addDays(TODAY, -2), words: 20 });
  });

  it('chưa có dữ liệu: độ chính xác null, không có ngày nổi bật', () => {
    const r = buildWeeklyReport(emptyStats(), TODAY);
    expect(r.accuracy).toBeNull();
    expect(r.bestDay).toBeNull();
    expect(r).toMatchObject({ wordsStudied: 0, minutes: 0, activeDays: 0, delta: 0 });
  });

  it('từ sai nhiều nhất của tuần ISO hiện tại, tối đa 5, sai nhiều trước', () => {
    const s = emptyStats({ weeklyMisses: { '2026-W12': { a: 1, b: 5, c: 3, d: 2, e: 4, f: 6 }, '2026-W11': { z: 99 } } });
    expect(buildWeeklyReport(s, TODAY).hardest.map((h) => h.id)).toEqual(['f', 'b', 'e', 'c', 'd']);
  });

  it('từ cần ôn và dự báo nghỉ thêm 7 ngày', () => {
    const s = emptyStats({
      srs: {
        fresh: { box: 5, due: addDays(TODAY, 30), wrong: 0, seen: 3, last: TODAY },
        old: { box: 1, due: addDays(TODAY, -39), wrong: 0, seen: 2, last: addDays(TODAY, -40) },
      },
    });
    const r = buildWeeklyReport(s, TODAY);
    expect(r.needReview).toBe(1);
    expect(r.forecast7).toBeLessThanOrEqual(r.rememberedNow);
  });
});

describe('ảnh chụp "đang nhớ" khi lưu', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-03-18T10:00:00'));
  });
  afterEach(() => vi.useRealTimers());

  it('lưu số từ đang nhớ vào lịch sử hôm nay sau mỗi lần làm đúng', () => {
    StorageService.recordWordSuccess('w1', 0);
    const s = StorageService.recordWordSuccess('w2', 0);
    expect(s.history!['2026-03-18'].remembered).toBe(2);
  });

  it('không tự tạo mục lịch sử cho ngày chưa có hoạt động', () => {
    StorageService.recordWordError('w1'); // không tạo mục history
    expect(StorageService.getStats().history!['2026-03-18']).toBeUndefined();
  });
});
