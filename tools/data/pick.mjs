// Chọn từ còn thiếu cho 3 bộ luyện thi từ data-raw/index.json -> data-raw/pick-<exam>.json
//   node tools/data/pick.mjs
// TOEIC: TSL (theo hạng tần suất TSL). IELTS: NAWL (theo tần suất ECDICT). VSTEP: CEFR B1–B2 có trong NGSL (theo hạng NGSL),
// không trùng với hai bộ kia. Từ đã có trong app bị loại.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { RAW } from './lib.mjs';

const idx = JSON.parse(readFileSync(join(RAW, 'index.json'), 'utf8'));
/** Từ chức năng / tên riêng / từ quá cơ bản không đáng thành thẻ học */
const SKIP = new Set(['mister', 'mr', 'mrs', 'ms', 'ok', 'okay', 'etc', 'inc', 'ltd', 'co', 'per', 'via', 'thereby', 'whereby', 'hereby', 'pm', 'am']);
const ok = (e) => !e.app && !SKIP.has(e.word) && e.word.length >= 3 && !/^[a-z]$/.test(e.word);
const byFrq = (a, b) => (a.frq || 1e9) - (b.frq || 1e9);

const toeic = idx.filter((e) => ok(e) && e.lists.includes('tsl')).sort((a, b) => (a.tslRank ?? 1e9) - (b.tslRank ?? 1e9));
const taken = new Set(toeic.map((e) => e.word));
const ielts = idx.filter((e) => ok(e) && e.lists.includes('nawl') && !taken.has(e.word)).sort(byFrq);
for (const e of ielts) taken.add(e.word);
const vstep = idx
  .filter((e) => ok(e) && (e.cefr === 'B1' || e.cefr === 'B2') && e.lists.includes('ngsl') && !taken.has(e.word))
  .sort((a, b) => (a.ngslRank ?? 1e9) - (b.ngslRank ?? 1e9));

const slim = (e) => ({ word: e.word, cefr: e.cefr, pos: e.pos, ipa: e.ipa, defEn: e.defEn, exchange: e.exchange, lists: e.lists });
for (const [name, list] of Object.entries({ toeic, ielts, vstep })) {
  writeFileSync(join(RAW, `pick-${name}.json`), JSON.stringify(list.map(slim), null, 0));
  const cefr = {};
  for (const e of list) cefr[e.cefr ?? '?'] = (cefr[e.cefr ?? '?'] ?? 0) + 1;
  console.log(`${name}: ${list.length} từ`, JSON.stringify(cefr), '| ví dụ:', list.slice(0, 12).map((e) => e.word).join(', '));
}
