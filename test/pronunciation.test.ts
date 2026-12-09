import { describe, it, expect } from 'vitest';
import { scorePronunciation, isSpeechRecognitionSupported } from '@/lib/learning/pronunciation';

describe('scorePronunciation', () => {
  it('exact match gives 3 stars', () => {
    const r = scorePronunciation('Elephant', ' elephant. ');
    expect(r.stars).toBe(3);
    expect(r.matched).toBe(true);
  });
  it('phrase containing word gives 3 stars', () => {
    expect(scorePronunciation('elephant', 'the elephant').stars).toBe(3);
    expect(scorePronunciation('cat', 'a cat').stars).toBe(3);
  });
  it('minor typo gives 2 stars', () => {
    const r = scorePronunciation('elephant', 'elefant');
    expect(r.stars).toBe(2);
    expect(r.matched).toBe(true);
  });
  it('mismatch gives 1 star', () => {
    const r = scorePronunciation('elephant', 'banana');
    expect(r.stars).toBe(1);
    expect(r.matched).toBe(false);
  });
  it('empty input gives 1 star', () => {
    const r = scorePronunciation('cat', '');
    expect(r.stars).toBe(1);
    expect(r.score).toBe(0);
  });
  it('is SSR-safe', () => {
    expect(typeof isSpeechRecognitionSupported()).toBe('boolean');
  });
});
