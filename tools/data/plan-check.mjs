// Kiểm kế hoạch chia nhóm một bộ luyện thi và chia nhóm lớn thành chủ đề ≤ 20 từ.
//   node tools/data/plan-check.mjs toeic          -> báo từ sót / trùng / lạ
//   node tools/data/plan-check.mjs toeic --topics  -> in danh sách chủ đề sau khi chia (slug, số từ, các từ)
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { RAW, ROOT } from './lib.mjs';

const exam = process.argv[2];
const plan = JSON.parse(readFileSync(join(ROOT, 'tools', 'data', 'plans', `${exam}.json`), 'utf8'));
const pick = JSON.parse(readFileSync(join(RAW, `pick-${exam}.json`), 'utf8')).map((e) => e.word);
const MAX = 20;

/** Chia nhóm > MAX thành các phần gần bằng nhau: slug-1, slug-2... */
export function splitGroups(groups) {
  const out = [];
  for (const g of groups) {
    const parts = Math.ceil(g.words.length / MAX);
    const size = Math.ceil(g.words.length / parts);
    for (let p = 0; p < parts; p++) {
      const words = g.words.slice(p * size, (p + 1) * size);
      out.push({ ...g, slug: parts > 1 ? `${g.slug}-${p + 1}` : g.slug, title: parts > 1 ? `${g.title} ${p + 1}` : g.title, titleVi: parts > 1 ? `${g.titleVi} ${p + 1}` : g.titleVi, words });
    }
  }
  return out;
}

const seen = new Map();
for (const g of plan.groups) for (const w of g.words) seen.set(w, [...(seen.get(w) ?? []), g.slug]);
const dup = [...seen].filter(([, s]) => s.length > 1);
const pickSet = new Set(pick);
const unknown = [...seen.keys()].filter((w) => !pickSet.has(w));
const skip = new Set(plan.skip);
const missing = pick.filter((w) => !seen.has(w) && !skip.has(w));

const topics = splitGroups(plan.groups);
console.log(`${exam}: ${seen.size} từ trong ${plan.groups.length} nhóm -> ${topics.length} chủ đề; bỏ qua ${skip.size}`);
console.log('Trùng:', dup.length ? dup.map(([w, s]) => `${w}(${s.join('/')})`).join(', ') : 'không');
console.log('Không có trong danh sách chọn:', unknown.length ? unknown.join(', ') : 'không');
console.log('Chưa xếp nhóm:', missing.length ? missing.join(', ') : 'không');
if (process.argv.includes('--topics')) for (const t of topics) console.log(`${t.slug} (${t.words.length}): ${t.words.join(', ')}`);
