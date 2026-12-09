import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { formatInt } from '@/lib/core/format';

describe('formatInt (định dạng số không phụ thuộc locale của máy)', () => {
  it('tiếng Việt dùng dấu chấm, tiếng Anh dùng dấu phẩy; mặc định là tiếng Việt (cùng ngôn ngữ gốc với lần dựng trên máy chủ)', () => {
    expect(formatInt(1960)).toBe('1.960');
    expect(formatInt(1960, 'vi')).toBe('1.960');
    expect(formatInt(1960, 'en')).toBe('1,960');
    expect(formatInt(1234567, 'vi')).toBe('1.234.567');
    expect(formatInt(1234567, 'en')).toBe('1,234,567');
  });

  it('số nhỏ, số 0, số âm và số lẻ', () => {
    expect(formatInt(0)).toBe('0');
    expect(formatInt(7)).toBe('7');
    expect(formatInt(999)).toBe('999');
    expect(formatInt(1000)).toBe('1.000');
    expect(formatInt(-1569, 'en')).toBe('-1,569');
    expect(formatInt(1569.6)).toBe('1.570');
  });
});

describe('chống lỗi hydration do định dạng theo locale', () => {
  it('các component hiển thị số không gọi toLocaleString() trần (máy chủ và trình duyệt cho kết quả khác nhau)', () => {
    const bad: string[] = [];
    for (const f of readdirSync('src/components').filter((x) => x.endsWith('.tsx'))) {
      const src = readFileSync(`src/components/${f}`, 'utf8');
      if (/\.toLocaleString\(\s*\)/.test(src)) bad.push(f);
    }
    expect(bad).toEqual([]);
  });
});
