// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { getThemePref, resolveDark, THEME_KEY } from '@/lib/core/theme';

describe('chế độ giao diện', () => {
  afterEach(() => localStorage.clear());

  it('resolveDark: sáng luôn sáng, tối luôn tối, hệ thống theo máy', () => {
    expect(resolveDark('light', true)).toBe(false);
    expect(resolveDark('dark', false)).toBe(true);
    expect(resolveDark('system', true)).toBe(true);
    expect(resolveDark('system', false)).toBe(false);
  });

  it('getThemePref: chưa lưu hoặc giá trị lạ thì là hệ thống', () => {
    expect(getThemePref()).toBe('system');
    localStorage.setItem(THEME_KEY, 'dark');
    expect(getThemePref()).toBe('dark');
    localStorage.setItem(THEME_KEY, 'abc');
    expect(getThemePref()).toBe('system');
  });
});
