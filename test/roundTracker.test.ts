import { describe, expect, it } from 'vitest';
import { RoundTracker } from '@/lib/learning/roundTracker';
import { StorageService } from '@/services/storageService';
import { makeWord } from './helpers';

describe('RoundTracker', () => {
  it('cộng dồn combo, XP, điểm và độ chính xác', () => {
    const t = new RoundTracker();
    t.begin(1000);
    expect(t.hit(100)).toBe(1);
    expect(t.hit(100)).toBe(2);
    t.miss(makeWord('a'));
    expect(t.hit(100)).toBe(1);

    const r = t.result(4000);
    expect(r.wordsLearned).toBe(3);
    expect(r.highestCombo).toBe(2);
    expect(r.score).toBe(300);
    expect(r.totalXp).toBe(StorageService.getWordXp(1) + StorageService.getWordXp(2) + StorageService.getWordXp(1));
    expect(r.accuracy).toBe(75);
    expect(r.durationMs).toBe(3000);
    expect(r.keys).toBe(4);
    expect(r.correctKeys).toBe(3);
  });

  it('không ghi trùng từ trượt', () => {
    const t = new RoundTracker();
    const w = makeWord('a');
    t.miss(w);
    t.miss(w);
    expect(t.result(0).missedWords).toHaveLength(1);
  });

  it('vòng rỗng cho độ chính xác 100% và thời gian không âm', () => {
    const t = new RoundTracker();
    t.begin(500);
    const r = t.result(100);
    expect(r.accuracy).toBe(100);
    expect(r.durationMs).toBe(0);
  });

  it('result nhận thêm trường ghi đè', () => {
    expect(new RoundTracker().result(0, { gameOver: true }).gameOver).toBe(true);
  });
});
