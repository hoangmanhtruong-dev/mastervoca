import { beforeEach, describe, expect, it } from 'vitest';
import { KIDS_TOPICS } from '@/data/kidsData';
import {
  buildListenRounds,
  buildMemoryDeck,
  buildParentQuestion,
  cardsStars,
  findKidsTopic,
  kidsTopicProgress,
  kidsTotalStars,
  LISTEN_CHOICES,
  LISTEN_ROUNDS,
  listenStars,
  memoryStars,
  MEMORY_PAIRS,
} from '@/lib/learning/kids';
import { mulberry32 } from '@/lib/core/rng';
import { StorageService } from '@/services/storageService';
import { emptyStats } from './helpers';

describe('dữ liệu Bé học', () => {
  it('chủ đề và từ hợp lệ: id duy nhất, ≥ 5 từ, emoji không trùng trong một chủ đề', () => {
    expect(KIDS_TOPICS.length).toBeGreaterThanOrEqual(20);
    const ids = KIDS_TOPICS.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const t of KIDS_TOPICS) {
      expect(t.words.length, t.id).toBeGreaterThanOrEqual(5);
      expect(new Set(t.words.map((w) => w.emoji)).size, `${t.id} emoji`).toBe(t.words.length);
      expect(new Set(t.words.map((w) => w.id)).size, `${t.id} id`).toBe(t.words.length);
      for (const w of t.words) {
        expect(w.word).toMatch(/^[a-z]+(?: [a-z]+)*$/);
        expect(w.slug).toBe(w.word.replace(/ /g, '-'));
        expect(w.vi.length).toBeGreaterThan(0);
        expect(w.emoji.length).toBeGreaterThan(0);
      }
    }
  });

  it('cùng một từ ở nhiều chủ đề luôn dùng cùng emoji (để một ảnh thay được mọi nơi)', () => {
    const seen = new Map<string, string>();
    for (const t of KIDS_TOPICS) for (const w of t.words) {
      if (seen.has(w.slug)) expect(seen.get(w.slug), w.slug).toBe(w.emoji);
      seen.set(w.slug, w.emoji);
    }
  });
});

describe('Nghe & chọn', () => {
  const topic = findKidsTopic('pets')!;

  it('mỗi vòng có đủ lựa chọn khác nhau và luôn chứa đáp án', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const rounds = buildListenRounds(topic, mulberry32(seed));
      expect(rounds).toHaveLength(LISTEN_ROUNDS);
      for (const r of rounds) {
        expect(r.choices).toHaveLength(LISTEN_CHOICES);
        expect(r.choices.map((c) => c.id)).toContain(r.target.id);
        expect(new Set(r.choices.map((c) => c.id)).size).toBe(LISTEN_CHOICES);
        expect(new Set(r.choices.map((c) => c.emoji)).size).toBe(LISTEN_CHOICES);
      }
    }
  });

  it('các từ đích không lặp lại khi chủ đề đủ từ; cùng seed cho cùng kết quả', () => {
    const a = buildListenRounds(topic, mulberry32(3));
    expect(new Set(a.map((r) => r.target.id)).size).toBe(LISTEN_ROUNDS);
    expect(buildListenRounds(topic, mulberry32(3)).map((r) => r.target.id)).toEqual(a.map((r) => r.target.id));
  });

  it('sao: làm đúng ngay lần đầu nhiều thì nhiều sao, nhưng luôn có ít nhất 1', () => {
    expect(listenStars(6, 6)).toBe(3);
    expect(listenStars(5, 6)).toBe(3);
    expect(listenStars(4, 6)).toBe(2);
    expect(listenStars(3, 6)).toBe(2);
    expect(listenStars(2, 6)).toBe(1);
    expect(listenStars(0, 6)).toBe(1);
    expect(cardsStars()).toBe(1);
  });
});

describe('Lật hình', () => {
  const topic = findKidsTopic('fruits')!;

  it('bộ bài gồm các cặp: mỗi từ đúng hai thẻ, các từ khác nhau', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const deck = buildMemoryDeck(topic, mulberry32(seed));
      expect(deck).toHaveLength(MEMORY_PAIRS * 2);
      const count = new Map<string, number>();
      for (const c of deck) count.set(c.word.id, (count.get(c.word.id) ?? 0) + 1);
      expect(count.size).toBe(MEMORY_PAIRS);
      expect([...count.values()].every((n) => n === 2)).toBe(true);
      expect(new Set(deck.map((c) => c.uid)).size).toBe(deck.length);
    }
  });

  it('sao theo số lượt lật', () => {
    expect(memoryStars(4)).toBe(3);
    expect(memoryStars(6)).toBe(3);
    expect(memoryStars(7)).toBe(2);
    expect(memoryStars(10)).toBe(2);
    expect(memoryStars(11)).toBe(1);
    expect(memoryStars(40)).toBe(1);
  });
});

describe('cổng phụ huynh', () => {
  it('đáp án nằm trong các lựa chọn, lựa chọn khác nhau và dương', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const q = buildParentQuestion(mulberry32(seed));
      const [a, b] = q.question.split(' + ').map(Number);
      expect(a + b).toBe(q.answer);
      expect(q.choices).toContain(q.answer);
      expect(new Set(q.choices).size).toBe(q.choices.length);
      expect(q.choices.every((n) => n > 0)).toBe(true);
      expect(a + b).toBeGreaterThanOrEqual(11);
    }
  });
});

describe('lưu sao Bé học', () => {
  beforeEach(() => localStorage.clear());

  it('chỉ giữ số sao cao nhất và giới hạn 0-3', () => {
    StorageService.recordKidsStars('pets', 'listen', 2);
    StorageService.recordKidsStars('pets', 'listen', 1);
    expect(StorageService.getStats().kids!.pets.listen).toBe(2);
    StorageService.recordKidsStars('pets', 'listen', 9);
    expect(StorageService.getStats().kids!.pets.listen).toBe(3);
    StorageService.recordKidsStars('pets', 'cards', -4);
    expect(StorageService.getStats().kids!.pets.cards).toBe(0);
  });

  it('tiến độ chủ đề và tổng sao', () => {
    const s = emptyStats();
    expect(kidsTopicProgress(s, 'pets')).toEqual({ done: 0, stars: 0 });
    s.kids = { pets: { cards: 1, listen: 3 }, wild: { memory: 2 } };
    expect(kidsTopicProgress(s, 'pets')).toEqual({ done: 2, stars: 4 });
    expect(kidsTotalStars(s)).toBe(6);
  });
});
