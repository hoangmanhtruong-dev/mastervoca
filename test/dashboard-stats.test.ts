import { describe, expect, it } from 'vitest';
import { dailyQuests, masteryBreakdown, recentAccuracy, weekDots, wrongSeverity, xpToNextLevel } from '@/lib/dashboard/dashboardStats';

const h = (words: number, keys = 0, correct = 0) => ({ words, keys, correct, xp: 0, ms: 0 });

describe('weekDots', () => {
  it('luôn là thứ Hai đến Chủ nhật của tuần chứa hôm nay, đánh dấu hôm nay và ngày chưa tới', () => {
    const dots = weekDots({ '2026-03-09': h(2) }, '2026-03-11'); // thứ Tư
    expect(dots.map((d) => d.date)).toEqual(['2026-03-09', '2026-03-10', '2026-03-11', '2026-03-12', '2026-03-13', '2026-03-14', '2026-03-15']);
    expect(dots.map((d) => d.active)).toEqual([true, false, false, false, false, false, false]);
    expect(dots.map((d) => d.isToday)).toEqual([false, false, true, false, false, false, false]);
    expect(dots.map((d) => d.future)).toEqual([false, false, false, true, true, true, true]);
  });

  it('thứ Hai và Chủ nhật đều rơi đúng tuần; ngày 0 từ không tính là đã học; qua ranh giới tháng/năm', () => {
    expect(weekDots({}, '2026-03-09')[0].isToday).toBe(true);
    expect(weekDots({}, '2026-03-15')[6].isToday).toBe(true);
    expect(weekDots({}, '2026-03-15')[0].date).toBe('2026-03-09');
    expect(weekDots({ '2026-01-01': h(0) }, '2026-01-01').find((d) => d.isToday)!.active).toBe(false);
    expect(weekDots(undefined, '2026-01-01').map((d) => d.date)).toEqual(['2025-12-29', '2025-12-30', '2025-12-31', '2026-01-01', '2026-01-02', '2026-01-03', '2026-01-04']);
  });
});

describe('recentAccuracy', () => {
  it('cộng dồn 7 ngày gần nhất, bỏ ngày cũ hơn, null khi chưa có lượt nào', () => {
    const hist = { '2026-03-10': h(0, 40, 30), '2026-03-04': h(0, 10, 10), '2026-03-03': h(0, 100, 0) };
    expect(recentAccuracy(hist, '2026-03-10')).toEqual({ keys: 50, correct: 40, pct: 80 });
    expect(recentAccuracy({}, '2026-03-10').pct).toBeNull();
    expect(recentAccuracy(undefined, '2026-03-10').pct).toBeNull();
  });

  it('dữ liệu lệch (đúng nhiều hơn tổng) không vượt quá 100%', () => {
    expect(recentAccuracy({ '2026-03-10': h(0, 5, 9) }, '2026-03-10').pct).toBe(100);
  });
});

describe('masteryBreakdown, xpToNextLevel, wrongSeverity', () => {
  const e = (box: number, wrong = 0) => ({ box, due: '', wrong, seen: 1 });
  it('hộp 1-3 đang học, 4-5 thành thạo, 0 chưa tính', () => {
    expect(masteryBreakdown({ a: e(0), b: e(1), c: e(3), d: e(4), f: e(5) })).toEqual({ learning: 2, mastered: 2 });
    expect(masteryBreakdown(undefined)).toEqual({ learning: 0, mastered: 0 });
  });

  it('XP còn thiếu = tổng XP của cấp trừ XP đã có trong cấp, không âm', () => {
    expect(xpToNextLevel({ currentLevelXp: 60, nextLevelXp: 100 })).toBe(40);
    expect(xpToNextLevel({ currentLevelXp: 69, nextLevelXp: 900 })).toBe(831); // cấp 6: đã có 69 XP trong khoảng 900 XP
    expect(xpToNextLevel({ currentLevelXp: 130, nextLevelXp: 100 })).toBe(0);
    expect(xpToNextLevel({ currentLevelXp: 0, nextLevelXp: 0 })).toBeNull();
  });

  it('mức hay sai: từ 3 lần trở lên là high', () => {
    expect(wrongSeverity({ a: e(1, 3), b: e(1, 2) }, 'a')).toBe('high');
    expect(wrongSeverity({ a: e(1, 3), b: e(1, 2) }, 'b')).toBe('mid');
    expect(wrongSeverity(undefined, 'x')).toBe('mid');
  });
});

describe('dailyQuests', () => {
  const base = { kills: 0, goal: 20, dueCount: 0, todayKeys: 0, todayCorrect: 0 };

  it('luôn đúng 3 nhiệm vụ theo thứ tự hạ từ, ôn tập, chính xác', () => {
    expect(dailyQuests(base).map((q) => q.id)).toEqual(['words', 'review', 'accuracy']);
  });

  it('hạ từ: tiến độ theo mục tiêu, kẹp ở 100%', () => {
    const q = dailyQuests({ ...base, kills: 5 })[0];
    expect(q).toMatchObject({ done: false, pct: 25, value: 5 });
    expect(dailyQuests({ ...base, kills: 33 })[0]).toMatchObject({ done: true, pct: 100, value: 20 });
  });

  it('ôn tập: xong khi không còn từ đến hạn', () => {
    expect(dailyQuests({ ...base, dueCount: 7 })[1]).toMatchObject({ done: false, value: 7, pct: 0 });
    expect(dailyQuests(base)[1]).toMatchObject({ done: true, pct: 100 });
  });

  it('chính xác: cần ít nhất 10 lượt mới tính; từ 80% trở lên là xong', () => {
    expect(dailyQuests({ ...base, todayKeys: 4, todayCorrect: 4 })[2]).toMatchObject({ done: false, value: null, pct: 40 });
    expect(dailyQuests({ ...base, todayKeys: 10, todayCorrect: 7 })[2]).toMatchObject({ done: false, value: 70 });
    expect(dailyQuests({ ...base, todayKeys: 10, todayCorrect: 8 })[2]).toMatchObject({ done: true, value: 80, pct: 100 });
    expect(dailyQuests({ ...base, todayKeys: 0, todayCorrect: 0 })[2]).toMatchObject({ done: false, pct: 0 });
  });
});
