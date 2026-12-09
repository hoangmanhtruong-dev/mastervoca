import { describe, expect, it } from 'vitest';
import { isImeKey } from '@/lib/core/ime';

const ev = (over: Partial<KeyboardEvent>) => ({ isComposing: false, key: 'a', keyCode: 65, ...over }) as KeyboardEvent;

describe('isImeKey', () => {
  it('phím thường không phải IME', () => {
    expect(isImeKey(ev({}))).toBe(false);
    expect(isImeKey(ev({ key: 'ê', keyCode: 0 }))).toBe(false);
  });

  it('nhận ra các dấu hiệu của bộ gõ', () => {
    expect(isImeKey(ev({ isComposing: true }))).toBe(true);
    expect(isImeKey(ev({ key: 'Process' }))).toBe(true);
    expect(isImeKey(ev({ keyCode: 229 }))).toBe(true);
  });
});
