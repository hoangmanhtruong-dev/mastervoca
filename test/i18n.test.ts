import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { EN } from '@/i18n/en';

const STR = String.raw`'((?:[^'\\]|\\.)*)'`;
const unescape = (k: string) => k.replace(/\\'/g, "'");

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : /\.tsx?$/.test(name) ? [p] : [];
  });

const files = walk('src').filter((f) => !f.endsWith('en.ts'));

describe('i18n', () => {
  it('mọi khoá t("...") trong mã nguồn đều có bản dịch tiếng Anh', () => {
    const missing: string[] = [];
    for (const f of files) {
      const src = readFileSync(f, 'utf8');
      for (const m of src.matchAll(new RegExp(String.raw`\bt\(` + STR, 'g'))) {
        const key = unescape(m[1]);
        if (!(key in EN)) missing.push(`${f}: ${key}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('khoá trong registry game (tên, mô tả, nhóm) đều có bản dịch', () => {
    const reg = readFileSync('src/games/registry.ts', 'utf8');
    const keys = [...reg.matchAll(new RegExp(String.raw`(?:nameKey|descKey): ` + STR, 'g'))].map((m) => unescape(m[1]));
    const tail = reg.slice(reg.indexOf('CATEGORY_LABEL_KEY'));
    keys.push(...[...tail.matchAll(new RegExp(String.raw`^\s+\w+: ` + STR + ',?$', 'gm'))].map((m) => unescape(m[1])));
    expect(keys.length).toBeGreaterThan(8);
    expect(keys.filter((k) => !(k in EN))).toEqual([]);
  });

  it('biến {x} trong bản dịch khớp với bản gốc', () => {
    const vars = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(',');
    const bad = Object.entries(EN).filter(([vi, en]) => vars(vi) !== vars(en));
    expect(bad.map(([k]) => k)).toEqual([]);
  });
});
