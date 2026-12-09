import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { NAME_ADJECTIVES, NAME_ANIMALS, isValidNameParts, parseName } from '@/lib/core/displayNames';

const sql = readFileSync('supabase/migrations/20261113000100_generated_display_names.sql', 'utf8');

/** Lấy các chuỗi trong mảng `select array[ ... ]` của hàm SQL theo tên */
const sqlList = (fn: string): string[] => {
  const block = sql.slice(sql.indexOf(`function public.${fn}()`));
  const arr = /array\[([\s\S]*?)\]/.exec(block)![1];
  return [...arr.matchAll(/'([^']+)'/g)].map((m) => m[1]);
};

describe('tên hiển thị tự sinh', () => {
  it('danh sách TS khớp từng phần tử, đúng thứ tự, với danh sách trong SQL', () => {
    expect([...NAME_ADJECTIVES]).toEqual(sqlList('display_name_adjectives'));
    expect([...NAME_ANIMALS]).toEqual(sqlList('display_name_animals'));
  });

  it('không trùng lặp, chỉ gồm chữ cái ASCII, viết hoa chữ đầu', () => {
    for (const list of [NAME_ADJECTIVES, NAME_ANIMALS]) {
      expect(new Set(list).size).toBe(list.length);
      for (const w of list) expect(w).toMatch(/^[A-Z][a-z]+$/);
    }
  });

  it('tổ hợp dài nhất + 4 chữ số vẫn trong giới hạn 20 ký tự của bảng profiles', () => {
    const maxAdj = Math.max(...NAME_ADJECTIVES.map((w) => w.length));
    const maxAnimal = Math.max(...NAME_ANIMALS.map((w) => w.length));
    expect(maxAdj + 1 + maxAnimal + 1 + 4).toBeLessThanOrEqual(20);
  });

  it('isValidNameParts / parseName', () => {
    expect(isValidNameParts('Swift', 'Fox')).toBe(true);
    expect(isValidNameParts('Swift', 'Dragon')).toBe(false);
    expect(isValidNameParts('Fuck', 'Fox')).toBe(false);
    expect(parseName('Swift Fox 4821')).toEqual(['Swift', 'Fox']);
    expect(parseName('Player123456')).toBeNull(); // tên tạm cũ
    expect(parseName(undefined)).toBeNull();
    expect(parseName('Swift Fox 48')).toBeNull();
  });

  it('migration không còn hàm nhập tên tự do và chỉ cho gọi bởi người đã đăng nhập', () => {
    expect(sql).toContain('drop function if exists public.set_display_name(text);');
    expect(sql).toContain('revoke execute on function public.set_display_name(text, text) from public, anon;');
    expect(sql).toContain('grant execute on function public.set_display_name(text, text) to authenticated;');
  });
});
