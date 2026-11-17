// Gộp các nguồn từ vựng mở thành một bảng chỉ mục: data-raw/index.json
//   node tools/data/build-index.mjs
// Nguồn (tải về data-raw/, không commit): NGSL/TSL/NAWL/BSL (CC BY-SA 4.0), CEFR-J 1.5 + Octanove C1/C2, ECDICT (MIT).
import { writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { RAW, readCsv, norm, loadAppTopics } from './lib.mjs';

const idx = new Map();
const get = (w) => {
  const k = norm(w);
  if (!k || !/^[a-z][a-z' -]*$/.test(k)) return null;
  if (!idx.has(k)) idx.set(k, { word: k, lists: [], cefr: null, pos: [] });
  return idx.get(k);
};

// 1. Danh sách NGSL project (hạng tần suất)
const ranked = (file, list, wordCol = 0, rankCol = 1) => {
  for (const r of readCsv(`ngsl/${file}`).slice(1)) {
    const e = get(r[wordCol]);
    if (!e) continue;
    e.lists.push(list);
    const rank = Number(r[rankCol]);
    if (Number.isFinite(rank)) e[`${list}Rank`] = rank;
  }
};
ranked('NGSL_12_stats.csv', 'ngsl');
ranked('TSL_12_stats.csv', 'tsl');
ranked('BSL_120_stats.csv', 'bsl');
for (const r of readCsv('ngsl/NAWL_12_lemmatized_for_teaching.csv')) {
  const e = get(r[0]);
  if (e && !e.lists.includes('nawl')) e.lists.push('nawl');
}
for (const r of readCsv('ngsl/SUP_lemmatized.csv')) {
  const e = get(r[0]);
  if (e && !e.lists.includes('ngsl')) e.lists.push('ngsl-sup');
}

// 2. Cấp CEFR (CEFR-J A1–B2, Octanove C1–C2); một từ nhiều dòng (nhiều từ loại) thì lấy cấp thấp nhất
const ORDER = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const setCefr = (file) => {
  for (const r of readCsv(`cefrj/${file}`).slice(1)) {
    for (const variant of String(r[0]).split('/')) {
      const e = get(variant);
      if (!e) continue;
      const lvl = String(r[2]).trim().toUpperCase();
      if (!ORDER.includes(lvl)) continue;
      if (!e.cefr || ORDER.indexOf(lvl) < ORDER.indexOf(e.cefr)) e.cefr = lvl;
      if (r[1] && !e.pos.includes(r[1])) e.pos.push(r[1]);
    }
  }
};
setCefr('cefrj-vocabulary-profile-1.5.csv');
setCefr('octanove-vocabulary-profile-c1c2-1.0.csv');

// 3. Từ trong app hiện tại
const topics = await loadAppTopics();
const inApp = new Map();
for (const t of topics) for (const w of t.words) inApp.set(norm(w.word), { id: w.id, band: w.band, topic: t.id });
for (const [k, v] of inApp) {
  const e = get(k);
  if (e) e.app = v;
}

// 4. ECDICT (MIT): phiên âm, tần suất, nhãn kỳ thi, dạng biến đổi — chỉ cho từ đã có trong chỉ mục (bỏ nghĩa tiếng Trung)
const ec = readFileSync(join(RAW, 'ecdict', 'ecdict.csv'), 'utf8');
let n = 0;
for (const line of ec.split('\n')) {
  // Cột: word,phonetic,definition,translation,pos,collins,oxford,tag,bnc,frq,exchange,detail,audio
  const head = line.slice(0, line.indexOf(','));
  const k = norm(head.replace(/^"|"$/g, ''));
  const e = idx.get(k);
  if (!e || e.ipa !== undefined) continue;
  const r = (await import('./lib.mjs')).parseCsv(line)[0];
  if (!r || r.length < 11) continue;
  e.ipa = r[1] || '';
  e.tags = (r[7] || '').split(' ').filter(Boolean);
  e.bnc = Number(r[8]) || 0;
  e.frq = Number(r[9]) || 0;
  e.exchange = r[10] || '';
  e.defEn = (r[2] || '').split('\\n')[0].slice(0, 160);
  n++;
}

const all = [...idx.values()];
writeFileSync(join(RAW, 'index.json'), JSON.stringify(all));
const count = (f) => all.filter(f).length;
console.log(`Chỉ mục: ${all.length} từ, ECDICT khớp ${n}`);
console.log(`Trong app: ${inApp.size} từ, khớp chỉ mục ${count((e) => e.app)}`);
for (const l of ['ngsl', 'tsl', 'nawl', 'bsl']) console.log(`${l.toUpperCase()}: ${count((e) => e.lists.includes(l))} từ, chưa có trong app ${count((e) => e.lists.includes(l) && !e.app)}`);
for (const c of ORDER) console.log(`CEFR ${c}: ${count((e) => e.cefr === c)} từ, chưa có trong app ${count((e) => e.cefr === c && !e.app)}`);
console.log(`ECDICT nhãn ielts: ${count((e) => e.tags?.includes('ielts'))}, chưa có trong app ${count((e) => e.tags?.includes('ielts') && !e.app)}`);
