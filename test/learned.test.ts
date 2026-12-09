import { describe, expect, it } from 'vitest';
import { VOCABULARY_TOPICS } from '@/data/vocabData';
import { isSystemWordId, learnedCount } from '@/lib/learning/learned';
import { learnedWordCount } from '@/lib/dashboard/dashboardModel';
import { personalRecords } from '@/lib/dashboard/records';
import { emptyStats } from './helpers';

describe('"Từ đã thuộc" có một nguồn duy nhất', () => {
  it('chỉ đếm từ hệ thống; bỏ id của chủ đề tự nạp, id lạ và id trùng', () => {
    expect(isSystemWordId('b0-001')).toBe(true);
    expect(isSystemWordId('b35-330')).toBe(true);
    expect(isSystemWordId('b55-551')).toBe(true);
    expect(isSystemWordId('b70-590')).toBe(true);
    expect(isSystemWordId('custom-1-0')).toBe(false);
    expect(isSystemWordId('ghost')).toBe(false);
    expect(learnedCount(['b0-001', 'b0-001', 'b35-002', 'custom-1-0', 'ghost'])).toBe(2);
    expect(learnedCount([])).toBe(0);
  });

  it('khớp với phép đếm theo chủ đề ở Tổng quan trên dữ liệu thật; mọi id từ hệ thống đều đúng định dạng', () => {
    const all = VOCABULARY_TOPICS.flatMap((t) => t.words.map((w) => w.id));
    expect(all.every(isSystemWordId)).toBe(true);
    const some = all.filter((_, i) => i % 3 === 0).concat(['custom-9-1', 'ghost']);
    expect(learnedCount(some)).toBe(learnedWordCount(some, VOCABULARY_TOPICS).learned);
    expect(learnedCount(all)).toBe(learnedWordCount(all, VOCABULARY_TOPICS).total);
  });

  it('Kỷ lục cá nhân dùng cùng nguồn (không đếm id không còn tồn tại)', () => {
    expect(personalRecords(emptyStats({ completedWordIds: ['b0-001', 'b0-002', 'zzz', 'custom-1-0'] })).learned).toBe(2);
  });
});
