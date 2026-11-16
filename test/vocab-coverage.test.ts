import { describe, expect, it } from 'vitest';
import { LEVEL_BANDS, VOCABULARY_TOPICS } from '@/data/vocabData';
import { BAND_0_BASIC_TOPICS } from '@/data/vocabBand0_Basics';
import { BAND_35_VERB_TOPICS } from '@/data/vocabBand35_Verbs';
import { BAND_55_VERB_TOPICS } from '@/data/vocabBand55_Verbs';
import { BAND_70_VERB_TOPICS } from '@/data/vocabBand70_Verbs';
import { FREE_TOPICS_PER_BAND } from '@/config/pricing';
import { EntitlementService } from '@/services/entitlementService';

const wordsOf = (band: string) => VOCABULARY_TOPICS.filter((t) => t.band === band).flatMap((t) => t.words);
const newTopics = [...BAND_0_BASIC_TOPICS, ...BAND_35_VERB_TOPICS, ...BAND_55_VERB_TOPICS, ...BAND_70_VERB_TOPICS];

describe('độ phủ từ vựng theo band', () => {
  it('band càng cao, mỗi chủ đề càng nhiều từ; nhãn cấp độ đếm đúng số từ', () => {
    expect(wordsOf('0-3.0')).toHaveLength(400);
    for (const t of VOCABULARY_TOPICS.filter((x) => x.band === '3.5-5.0')) expect(t.words, t.id).toHaveLength(15);
    for (const t of VOCABULARY_TOPICS.filter((x) => x.band === '5.5-6.5')) expect(t.words, t.id).toHaveLength(20);
    for (const t of VOCABULARY_TOPICS.filter((x) => x.band === '7.0-8.0')) expect(t.words, t.id).toHaveLength(25);
    expect(VOCABULARY_TOPICS.reduce((n, t) => n + t.words.length, 0)).toBe(3355);
    for (const b of LEVEL_BANDS) expect(b.badge).toContain(`(${wordsOf(b.id).length} từ)`);
  });

  it('từ bổ sung: đúng định dạng, id không trùng, không trùng từ nào khác, ví dụ chứa từ cần học', () => {
    const all = VOCABULARY_TOPICS.flatMap((t) => t.words);
    const ids = all.map((w) => w.id);
    expect(new Set(ids).size).toBe(ids.length);
    const extras = all.filter((w) => /-x\d{2}$/.test(w.id));
    expect(extras.length).toBeGreaterThan(0);
    const count = new Map<string, number>();
    for (const w of all) count.set(w.word.toLowerCase(), (count.get(w.word.toLowerCase()) ?? 0) + 1);
    expect(extras.filter((w) => (count.get(w.word.toLowerCase()) ?? 0) > 1).map((w) => w.word)).toEqual([]);
    const bad = extras.filter((w) => {
      const first = w.word.split(' ')[0];
      return !w.example.toLowerCase().includes(first.slice(0, Math.max(3, first.length - 3)).toLowerCase());
    });
    expect(bad.map((w) => w.word)).toEqual([]);
    for (const w of extras) {
      expect(w.ipa.startsWith('/'), w.word).toBe(true);
      expect(w.vietnamese.length, w.word).toBeGreaterThan(1);
      expect(w.meanings?.en, w.word).toBeTruthy();
    }
  });

  it('chủ đề mới đều có 10 từ, id từ/chủ đề không trùng, từ mới không trùng từ nào khác', () => {
    const ids = VOCABULARY_TOPICS.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const t of newTopics) {
      expect(t.words, t.id).toHaveLength(10);
      for (const w of t.words) {
        expect(w.topicId).toBe(t.id);
        expect(w.band).toBe(t.band);
        expect(w.example.length).toBeGreaterThan(8);
        expect(w.exampleVi.length).toBeGreaterThan(3);
      }
    }
    const count = new Map<string, number>();
    for (const t of VOCABULARY_TOPICS) for (const w of t.words) count.set(w.word.toLowerCase(), (count.get(w.word.toLowerCase()) ?? 0) + 1);
    const dupNew = newTopics.flatMap((t) => t.words).filter((w) => (count.get(w.word.toLowerCase()) ?? 0) > 1).map((w) => w.word);
    expect(dupNew).toEqual([]);
  });

  it('câu ví dụ của từ mới có chứa từ cần học (cho Điền chỗ trống / Nghe)', () => {
    const bad = newTopics.flatMap((t) => t.words).filter((w) => {
      const stem = w.word.split(' ')[0].slice(0, Math.max(3, w.word.split(' ')[0].length - 3)).toLowerCase();
      return !w.example.toLowerCase().includes(stem);
    });
    expect(bad.map((w) => w.word)).toEqual([]);
  });

  it('động từ và trạng từ không còn hiếm: Band 0 có ≥ 68 động từ, mỗi band có ≥ 10 trạng từ mới', () => {
    const count = (band: string, pos: string) => wordsOf(band).filter((w) => w.partOfSpeech === pos).length;
    expect(count('0-3.0', 'verb')).toBeGreaterThanOrEqual(68);
    expect(count('0-3.0', 'adverb')).toBeGreaterThanOrEqual(20);
    for (const b of ['3.5-5.0', '5.5-6.5', '7.0-8.0']) expect(count(b, 'adverb'), b).toBeGreaterThanOrEqual(10);
    expect(VOCABULARY_TOPICS.flatMap((t) => t.words).filter((w) => w.partOfSpeech === 'verb').length).toBeGreaterThanOrEqual(160);
  });

  it('gói Free: toàn bộ Band 0 (400 từ) mở; mỗi cấp còn lại mở 8 chủ đề đầu; Pro mở hết', () => {
    const locked = EntitlementService.getLockedTopicIds(VOCABULARY_TOPICS, false);
    expect(VOCABULARY_TOPICS.filter((t) => t.band === '0-3.0' && locked.has(t.id))).toHaveLength(0);
    for (const b of ['3.5-5.0', '5.5-6.5', '7.0-8.0'] as const) {
      const inBand = VOCABULARY_TOPICS.filter((t) => t.band === b);
      expect(inBand.filter((t) => !locked.has(t.id))).toHaveLength(FREE_TOPICS_PER_BAND);
      expect(inBand.slice(0, FREE_TOPICS_PER_BAND).every((t) => !locked.has(t.id))).toBe(true);
    }
    const freeWords = VOCABULARY_TOPICS.filter((t) => !locked.has(t.id)).reduce((n, t) => n + t.words.length, 0);
    expect(freeWords).toBeGreaterThanOrEqual(600); // người học Free có hơn 600 từ để học
    expect(EntitlementService.getLockedTopicIds(VOCABULARY_TOPICS, true).size).toBe(0);
  });
});
