import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { VOCABULARY_TOPICS } from '@/data/vocabData';
import { DEFINITIONS_EN } from '@/data/definitionsEn';
import { exampleMeaningOf, meaningOf } from '@/lib/learning/meaning';
import { makeWord } from './helpers';

const words = VOCABULARY_TOPICS.flatMap((t) => t.words);

describe('định nghĩa tiếng Anh', () => {
  it('có ít nhất 900 từ (gốc + bổ sung · Band 0–4.5), id không trùng', () => {
    expect(words.length).toBeGreaterThanOrEqual(900);
    expect(new Set(words.map((w) => w.id)).size).toBe(words.length);
  });

  it('mỗi từ đều có định nghĩa tiếng Anh, và bảng định nghĩa không có id thừa', () => {
    const noDef = words.filter((w) => !w.meanings?.en).map((w) => w.id);
    expect(noDef).toEqual([]);
    const ids = new Set(words.map((w) => w.id));
    expect(Object.keys(DEFINITIONS_EN).filter((id) => !ids.has(id))).toEqual([]);
  });

  it('định nghĩa: chỉ ASCII, độ dài hợp lý, không chứa chính từ cần học', () => {
    const bad: string[] = [];
    for (const w of words) {
      const d = w.meanings!.en!;
      const head = w.word.toLowerCase();
      const spaced = head.replace(/-/g, ' ');
      if (/[^\x20-\x7e]/.test(d)) bad.push(`${w.id} non-ascii`);
      if (d.length < 8 || d.length > 110) bad.push(`${w.id} length ${d.length}`);
      if (d !== d.trim() || /\s{2,}/.test(d)) bad.push(`${w.id} whitespace`);
      if (new RegExp(`\\b${head}\\b`).test(d.toLowerCase()) || new RegExp(`\\b${spaced}\\b`).test(d.toLowerCase())) bad.push(`${w.id} contains "${w.word}"`);
      if (/[À-ỹ]/.test(d)) bad.push(`${w.id} vietnamese`);
    }
    expect(bad).toEqual([]);
  });

  it('hai từ khác nhau không dùng chung hệt một định nghĩa (tránh nhầm lẫn khi làm câu hỏi chọn nghĩa)', () => {
    const byDef = new Map<string, Set<string>>();
    for (const w of words) {
      const d = w.meanings!.en!;
      byDef.set(d, (byDef.get(d) ?? new Set()).add(w.word.toLowerCase()));
    }
    const clashes = [...byDef.entries()].filter(([, ws]) => ws.size > 1).map(([d, ws]) => `${[...ws].join(' / ')}: ${d}`);
    expect(clashes).toEqual([]);
  });
});

describe('nghĩa theo ngôn ngữ', () => {
  it('vi dùng nghĩa tiếng Việt, en dùng định nghĩa tiếng Anh', () => {
    const w = words[0];
    expect(meaningOf(w, 'vi')).toBe(w.vietnamese);
    expect(meaningOf(w, 'en')).toBe(w.meanings!.en);
    expect(meaningOf(w)).toBe(w.vietnamese);
  });

  it('từ tự nạp (chưa có định nghĩa tiếng Anh) rơi về tiếng Việt', () => {
    const custom = makeWord('cw-1', 'banana');
    expect(meaningOf(custom, 'en')).toBe(custom.vietnamese);
  });

  it('bản dịch câu ví dụ chỉ có ở tiếng Việt', () => {
    const w = words[0];
    expect(exampleMeaningOf(w, 'vi')).toBe(w.exampleVi);
    expect(exampleMeaningOf(w, 'en')).toBe('');
  });
});

describe('chất lượng dữ liệu nguồn', () => {
  const files = readdirSync('src/data').filter((f) => f.startsWith('vocabBand') || f.startsWith('vocabData'));

  it('không còn chữ bị lỗi mã hoá (mojibake) trong các file dữ liệu', () => {
    // Dấu hiệu điển hình khi tiếng Việt UTF-8 bị đọc nhầm bảng mã Windows (ví dụ "Ä‘", "á»", "Ă¡")
    const mojibake = /Ä[‘‰¡¢£¤¥¦§¨©]|á»|áº|Ă[¡¢£¤¥¦§¨©ª«¬®¯°±²³´µ¶·¸¹º»¼½¾¿]|Ã[¡-¿]/;
    const bad = files.filter((f) => mojibake.test(readFileSync(`src/data/${f}`, 'utf8')));
    expect(bad).toEqual([]);
  });

  it('mọi từ có IPA dạng /.../ và nghĩa tiếng Việt không rỗng', () => {
    const bad = words.filter((w) => !/^\/.+\/$/.test(w.ipa) || !w.vietnamese.trim()).map((w) => w.id);
    expect(bad).toEqual([]);
  });

  it('chỉ gồm chữ thường, dấu cách và gạch nối để gõ được bằng mọi bàn phím', () => {
    const bad = words.filter((w) => !/^[a-z]+(?:[ -][a-z]+)*$/.test(w.word)).map((w) => w.word);
    expect(bad).toEqual([]);
  });
});
