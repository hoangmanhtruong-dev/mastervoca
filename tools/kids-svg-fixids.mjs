// Thêm tiền tố slug cho mọi id trong các SVG Bé học (tránh trùng id nếu sau này nhúng nhiều hình vào một trang).
//   node tools/kids-svg-fixids.mjs
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const dir = new URL('../public/kids/', import.meta.url);
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
let fixed = 0;
for (const f of readdirSync(dir).filter((x) => x.endsWith('.svg'))) {
  const slug = f.replace(/\.svg$/, '');
  let text = readFileSync(new URL(f, dir), 'utf8');
  const ids = [...text.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]).filter((id) => !id.startsWith(slug));
  if (!ids.length) continue;
  for (const id of ids) {
    const nid = `${slug}-${id}`;
    text = text
      .replace(new RegExp(`id="${escapeRe(id)}"`, 'g'), `id="${nid}"`)
      .replace(new RegExp(`#${escapeRe(id)}(?=[)"'\\s])`, 'g'), `#${nid}`);
  }
  writeFileSync(new URL(f, dir), text, 'utf8');
  fixed++;
}
console.log(`Đã thêm tiền tố id cho ${fixed} file.`);
