import { describe, expect, it } from 'vitest';
import { CATEGORY_LABEL_KEY, CATEGORY_ORDER, DEFAULT_GAME, GAMES, getGame } from '@/games/registry';
import { meaningOf, exampleMeaningOf } from '@/lib/learning/meaning';
import { makeWord } from './helpers';

describe('registry game', () => {
  it('id không trùng và đều thuộc một nhóm hợp lệ', () => {
    const ids = GAMES.map((g) => g.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const g of GAMES) {
      expect(CATEGORY_ORDER).toContain(g.category);
      expect(CATEGORY_LABEL_KEY[g.category]).toBeTruthy();
      expect(['free', 'pro']).toContain(g.access);
      expect(['topic', 'learned', 'standalone']).toContain(g.source);
    }
  });

  it('game mặc định tồn tại và miễn phí', () => {
    expect(getGame(DEFAULT_GAME).access).toBe('free');
  });

  it('Sinh tồn vô tận là Pro và tự lấy từ đã học', () => {
    expect(getGame('endless')).toMatchObject({ access: 'pro', source: 'learned' });
  });

  it('phân quyền và nhóm của game giai đoạn 2 đúng như đã chốt trong docs/PLAN.md', () => {
    const expected: Record<string, [string, string, string]> = {
      'true-false': ['free', 'topic', 'listening'],
      'flip-match': ['free', 'topic', 'meaning'],
      garden: ['free', 'standalone', 'retention'],
      wordle: ['free', 'standalone', 'spelling'],
      'listen-shoot': ['pro', 'topic', 'listening'],
      cloze: ['pro', 'topic', 'context'],
    };
    for (const [id, [access, source, category]] of Object.entries(expected)) {
      expect(getGame(id as never), id).toMatchObject({ id, access, source, category });
    }
  });
});

describe('meaningOf', () => {
  it('trả về nghĩa tiếng Việt (điểm truy cập duy nhất)', () => {
    const w = makeWord('a', 'apple');
    expect(meaningOf(w)).toBe('nghĩa apple');
    expect(exampleMeaningOf(w)).toBe('Đây là apple.');
  });
});
