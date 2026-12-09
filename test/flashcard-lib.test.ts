import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isSpellingCorrect, mnemonicFor, SPELL_XP, spellHint, wordFamily } from '@/lib/learning/flashcard';
import { StorageService } from '@/services/storageService';
import { makeWord } from './helpers';

describe('spellHint', () => {
  it('giữ chữ đầu và phần cuối, che các chữ ngay sau chữ đầu', () => {
    expect(spellHint('airport')).toBe('a _ _ p o r t');
    expect(spellHint('shop')).toBe('s _ o p');
    expect(spellHint('sun')).toBe('s _ n');
    expect(spellHint('it')).toBe('i t'); // quá ngắn: không che
  });

  it('từ nhiều chữ: che từng phần, phần cách nhau rõ ràng', () => {
    expect(spellHint('ice cream')).toBe('i _ e   c _ e a m');
  });
});

describe('isSpellingCorrect', () => {
  it('không phân biệt hoa thường, thừa khoảng trắng; gạch nối và khoảng trắng coi như nhau', () => {
    expect(isSpellingCorrect('Airport', 'airport')).toBe(true);
    expect(isSpellingCorrect('  airport  ', 'airport')).toBe(true);
    expect(isSpellingCorrect('ice  cream', 'ice cream')).toBe(true);
    expect(isSpellingCorrect('ice-cream', 'ice cream')).toBe(true);
  });
  it('sai chữ thì không đúng', () => {
    expect(isSpellingCorrect('airpor', 'airport')).toBe(false);
    expect(isSpellingCorrect('airports', 'airport')).toBe(false);
    expect(isSpellingCorrect('', 'airport')).toBe(false);
  });
});

describe('wordFamily', () => {
  const nut = makeWord('n1', 'nutrition');
  const pool = [nut, makeWord('n2', 'nutritionist'), makeWord('n3', 'nutritious'), makeWord('x', 'airport'), makeWord('y', 'nutrient')];

  it('ưu tiên các từ cùng gốc trong toàn bộ dữ liệu (không gồm chính từ đó)', () => {
    const f = wordFamily(nut, pool, [nut]);
    expect(f.kind).toBe('root');
    expect(f.words.map((w) => w.word)).toEqual(['nutritionist', 'nutritious']);
  });

  it('không có từ cùng gốc thì lấy các từ cùng chủ đề (tối đa 4, bỏ chính nó)', () => {
    const airport = makeWord('a', 'airport');
    const topic = [airport, ...['station', 'harbor', 'bridge', 'museum', 'stadium'].map((w, i) => makeWord(`t${i}`, w))];
    const f = wordFamily(airport, topic, topic);
    expect(f.kind).toBe('topic');
    expect(f.words).toHaveLength(4);
    expect(f.words.every((w) => w.id !== 'a')).toBe(true);
  });

  it('giới hạn số từ cùng gốc', () => {
    const big = [nut, ...Array.from({ length: 9 }, (_, i) => makeWord(`z${i}`, `nutrition${'s'.repeat(i + 1)}`))];
    expect(wordFamily(nut, big, [nut], 3).words).toHaveLength(3);
  });
});

describe('mnemonicFor', () => {
  it('từ ghép quen thuộc: air + port', () => {
    expect(mnemonicFor('airport')).toEqual({ kind: 'compound', a: 'air', aVi: 'không khí', b: 'port', bVi: 'cảng' });
    expect(mnemonicFor('sunlight')).toMatchObject({ kind: 'compound', a: 'sun', b: 'light' });
  });
  it('hậu tố và tiền tố quen thuộc', () => {
    expect(mnemonicFor('nutritionist')).toMatchObject({ kind: 'suffix', stem: 'nutrition', part: 'ist' });
    expect(mnemonicFor('careless')).toMatchObject({ kind: 'suffix', part: 'less' });
    expect(mnemonicFor('disagree')).toMatchObject({ kind: 'prefix', part: 'dis', rest: 'agree' });
  });
  it('không có quy tắc thì mô tả hình dạng chữ', () => {
    expect(mnemonicFor('shop')).toEqual({ kind: 'shape', length: 4, first: 's', tail: 'hop' });
    expect(mnemonicFor('ice cream')).toMatchObject({ kind: 'shape', first: 'i' });
  });
});

describe('lưu trữ cho màn học', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-03-10T10:00:00'));
  });
  afterEach(() => vi.useRealTimers());

  it('addMistypedWord: thêm vào Sổ tay một lần, không tăng số lần sai, có dấu thời gian', () => {
    const s1 = StorageService.addMistypedWord('b0-001');
    expect(s1.mistypedWordIds).toEqual(['b0-001']);
    expect(s1.srs!['b0-001'].wrong).toBe(0);
    expect(s1.srs!['b0-001'].u).toBeGreaterThan(0);
    const s2 = StorageService.addMistypedWord('b0-001');
    expect(s2.mistypedWordIds).toEqual(['b0-001']);
    expect(StorageService.getStats().mistypedWordIds).toEqual(['b0-001']);
  });

  it('addMistypedWord giữ nguyên số lần sai đã có của từ', () => {
    StorageService.recordWordError('b0-002');
    const wrong = StorageService.getStats().srs!['b0-002'].wrong;
    StorageService.removeMistypedWord('b0-002');
    expect(StorageService.addMistypedWord('b0-002').srs!['b0-002'].wrong).toBe(wrong);
  });

  it('awardSpellXp: cộng XP một lần cho mỗi từ mỗi ngày, ngày mới nhận lại được', () => {
    const before = StorageService.getStats().xp;
    const a = StorageService.awardSpellXp('b0-001', SPELL_XP);
    expect(a.awarded).toBe(SPELL_XP);
    expect(a.stats.xp).toBe(before + SPELL_XP);
    expect(StorageService.awardSpellXp('b0-001', SPELL_XP).awarded).toBe(0); // cùng ngày: không nhận lại
    expect(StorageService.awardSpellXp('b0-002', SPELL_XP).awarded).toBe(SPELL_XP); // từ khác thì nhận
    expect(StorageService.getStats().xp).toBe(before + 2 * SPELL_XP);
    vi.setSystemTime(new Date('2026-03-11T10:00:00'));
    expect(StorageService.awardSpellXp('b0-001', SPELL_XP).awarded).toBe(SPELL_XP); // ngày mới
  });
});
