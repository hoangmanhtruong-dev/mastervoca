import { describe, it, expect } from 'vitest';
import { PHONICS_DECKS, blendPhonemes } from '@/lib/learning/phonics';

describe('phonics decks', () => {
  it('has 5 decks with words', () => {
    expect(PHONICS_DECKS).toHaveLength(5);
    for (const d of PHONICS_DECKS) expect(d.words.length).toBeGreaterThan(0);
  });
  it('blends phonemes into the word', () => {
    for (const d of PHONICS_DECKS)
      for (const w of d.words) {
        expect(w.phonemes.length).toBeGreaterThan(0);
        expect(blendPhonemes(w.phonemes)).toBe(w.word);
      }
  });
});
