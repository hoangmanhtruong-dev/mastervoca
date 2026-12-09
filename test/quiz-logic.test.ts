import { describe, expect, it } from 'vitest';
import {
  answerPoints,
  eliminateOptions,
  LIFELINES,
  maskWord,
  QUESTION_SECONDS,
  questionSeconds,
  speedBonus,
  STREAK_MILESTONES,
  streakLevel,
  summarize,
  WARN_SECONDS,
} from '@/lib/games/quiz';
import { seededRng } from '@/lib/core/rng';

describe('Quiz: thời gian & cảnh báo', () => {
  it('thời gian từng loại câu hỏi và cảnh báo', () => {
    expect(QUESTION_SECONDS.meaning).toBe(15);
    expect(QUESTION_SECONDS.word).toBe(15);
    expect(QUESTION_SECONDS.listen).toBe(25);
    expect(questionSeconds('meaning')).toBe(15);
    expect(questionSeconds('word')).toBe(15);
    expect(questionSeconds('listen')).toBe(25);
    expect(WARN_SECONDS).toBe(5);
  });
});

describe('Quiz: speedBonus', () => {
  it('dùng ≤ 25% thời gian: thưởng 50 điểm', () => {
    expect(speedBonus(0, 15)).toBe(50);
    expect(speedBonus(3.75, 15)).toBe(50);
    expect(speedBonus(2, 20)).toBe(50);
    expect(speedBonus(5, 20)).toBe(50);
  });

  it('dùng ≤ 50% thời gian: thưởng 25 điểm', () => {
    expect(speedBonus(3.76, 15)).toBe(25);
    expect(speedBonus(7.5, 15)).toBe(25);
    expect(speedBonus(6, 20)).toBe(25);
    expect(speedBonus(10, 20)).toBe(25);
  });

  it('dùng > 50% thời gian: 0 điểm thưởng', () => {
    expect(speedBonus(7.6, 15)).toBe(0);
    expect(speedBonus(15, 15)).toBe(0);
    expect(speedBonus(11, 20)).toBe(0);
  });

  it('xử lý biên limit ≤ 0', () => {
    expect(speedBonus(5, 0)).toBe(0);
    expect(speedBonus(5, -10)).toBe(0);
  });
});

describe('Quiz: answerPoints', () => {
  it('tính điểm chuẩn: 100 + 10 * min(combo, 10) + speedBonus - 25 * hintsUsed', () => {
    // combo = 1 (câu đúng đầu tiên), hết 3s trên 15s (≤ 25% -> +50), không gợi ý
    expect(answerPoints(1, 3, 15, 0)).toBe(100 + 10 * 1 + 50); // 160

    // combo = 5, hết 6s trên 15s (≤ 50% -> +25), không gợi ý
    expect(answerPoints(5, 6, 15, 0)).toBe(100 + 10 * 5 + 25); // 175

    // combo = 12 (kẹp ở 10), hết 10s trên 15s (0 bonus), không gợi ý
    expect(answerPoints(12, 10, 15, 0)).toBe(100 + 10 * 10 + 0); // 200

    // combo = 1, không bonus, dùng 2 gợi ý (-50)
    expect(answerPoints(1, 10, 15, 2)).toBe(100 + 10 - 50); // 60
  });

  it('điểm tối thiểu luôn là 25 dù bị trừ nhiều gợi ý', () => {
    // combo = 0, không bonus, dùng 4 gợi ý: 100 - 100 = 0 -> tối thiểu 25
    expect(answerPoints(0, 14, 15, 4)).toBe(25);
    // bị trừ quá mức cũng tối thiểu 25
    expect(answerPoints(0, 15, 15, 10)).toBe(25);
  });
});

describe('Quiz: eliminateOptions (50:50)', () => {
  it('giới hạn quyền trợ giúp LIFELINES', () => {
    expect(LIFELINES.fifty).toBe(2);
    expect(LIFELINES.hint).toBe(3);
  });

  it('4 lựa chọn: loại đúng 2 đáp án sai, không bao giờ loại đáp án đúng', () => {
    const opts = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }];
    const rng = seededRng('test-5050-seed');
    const eliminated = eliminateOptions(opts, 'b', rng);
    expect(eliminated).toHaveLength(2);
    expect(eliminated).not.toContain('b');
    for (const id of eliminated) {
      expect(['a', 'c', 'd']).toContain(id);
    }
  });

  it('3 lựa chọn: loại 1 đáp án sai để còn lại ít nhất 2 lựa chọn', () => {
    const opts = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    const eliminated = eliminateOptions(opts, 'a');
    expect(eliminated).toHaveLength(1);
    expect(eliminated).not.toContain('a');
  });

  it('2 lựa chọn hoặc ít hơn: không loại lựa chọn nào', () => {
    const opts = [{ id: 'a' }, { id: 'b' }];
    expect(eliminateOptions(opts, 'a')).toEqual([]);
    expect(eliminateOptions([{ id: 'a' }], 'a')).toEqual([]);
    expect(eliminateOptions([], 'a')).toEqual([]);
  });

  it('kết quả xác định khi truyền seededRng', () => {
    const opts = [{ id: 'w1' }, { id: 'w2' }, { id: 'w3' }, { id: 'w4' }];
    const e1 = eliminateOptions(opts, 'w1', seededRng('seed-123'));
    const e2 = eliminateOptions(opts, 'w1', seededRng('seed-123'));
    expect(e1).toEqual(e2);
  });
});

describe('Quiz: maskWord', () => {
  it('từ đơn: hiện revealed chữ cái đầu, phần còn lại là _, cách nhau 1 khoảng trắng', () => {
    expect(maskWord('cat', 0)).toBe('_ _ _');
    expect(maskWord('cat', 1)).toBe('c _ _');
    expect(maskWord('cat', 2)).toBe('c a _');
    expect(maskWord('cat', 3)).toBe('c a t');
  });

  it('giá trị biên: revealed < 0 kẹp về 0, revealed > số chữ cái kẹp về tối đa, chuỗi rỗng', () => {
    expect(maskWord('', 2)).toBe('');
    expect(maskWord('word', -3)).toBe('_ _ _ _');
    expect(maskWord('word', 10)).toBe('w o r d');
  });

  it('giữ nguyên khoảng trắng và dấu câu; các ký tự cách nhau 1 khoảng trắng', () => {
    // Với "ice cream", có 8 chữ cái và 1 khoảng trắng
    // revealed = 2: lộ 2 chữ cái đầu là 'i' và 'c', còn lại là '_'
    // Ký tự cách nhau 1 khoảng trắng: "i c _   _ _ _ _ _"
    expect(maskWord('ice cream', 2)).toBe('i c _   _ _ _ _ _');
    expect(maskWord('ice cream', 0)).toBe('_ _ _   _ _ _ _ _');
    expect(maskWord('ice cream', 8)).toBe('i c e   c r e a m');

    // Dấu gạch ngang / dấu nháy
    expect(maskWord("don't", 1)).toBe("d _ _ ' _");
  });
});

describe('Quiz: streakLevel & STREAK_MILESTONES', () => {
  it('phân cấp combo theo ngưỡng 3 / 5 / 8', () => {
    expect(streakLevel(0)).toBe('none');
    expect(streakLevel(1)).toBe('none');
    expect(streakLevel(2)).toBe('none');
    expect(streakLevel(3)).toBe('warm');
    expect(streakLevel(4)).toBe('warm');
    expect(streakLevel(5)).toBe('hot');
    expect(streakLevel(7)).toBe('hot');
    expect(streakLevel(8)).toBe('blaze');
    expect(streakLevel(15)).toBe('blaze');
  });

  it('mốc streak đặc biệt', () => {
    expect(STREAK_MILESTONES).toEqual([3, 5, 8, 10]);
  });
});

describe('Quiz: summarize', () => {
  it('tổng kết mảng rỗng: giá trị mặc định hợp lý', () => {
    const s = summarize([]);
    expect(s.answered).toBe(0);
    expect(s.correct).toBe(0);
    expect(s.wrong).toBe(0);
    expect(s.accuracy).toBe(0);
    expect(s.bestStreak).toBe(0);
    expect(s.avgSeconds).toBe(0);
    expect(s.fastest).toBeNull();
    expect(s.points).toBe(0);
  });

  it('tổng kết nhiều câu hỏi: chuỗi tốt nhất, tốc độ trung bình, câu đúng nhanh nhất', () => {
    const answers = [
      { ok: true, seconds: 4.2, points: 160 },
      { ok: true, seconds: 2.1, points: 170 },
      { ok: false, seconds: 8.5, points: 0 },
      { ok: true, seconds: 3.0, points: 110 },
      { ok: true, seconds: 5.5, points: 120 },
      { ok: true, seconds: 1.8, points: 180 }, // đúng nhanh nhất
    ];
    const s = summarize(answers);
    expect(s.answered).toBe(6);
    expect(s.correct).toBe(5);
    expect(s.wrong).toBe(1);
    expect(s.accuracy).toBe(Math.round((5 / 6) * 100)); // 83%
    expect(s.bestStreak).toBe(3); // 3 câu cuối đúng liên tiếp
    expect(s.points).toBe(160 + 170 + 0 + 110 + 120 + 180); // 740
    // totalSeconds = 4.2 + 2.1 + 8.5 + 3.0 + 5.5 + 1.8 = 25.1 -> 25.1 / 6 = 4.183 -> 4.2
    expect(s.avgSeconds).toBe(4.2);
    expect(s.fastest).toBe(1.8);
  });

  it('nếu sai toàn bộ thì fastest là null', () => {
    const s = summarize([
      { ok: false, seconds: 5, points: 0 },
      { ok: false, seconds: 2, points: 0 },
    ]);
    expect(s.correct).toBe(0);
    expect(s.wrong).toBe(2);
    expect(s.accuracy).toBe(0);
    expect(s.fastest).toBeNull();
  });
});
