// Kiểm tra các hình SVG của Bé học theo chuẩn docs/kids/svg-style.md.
//   node tools/kids-svg-check.mjs            -> báo lỗi từng file
//   node tools/kids-svg-check.mjs --sheet    -> thêm tạo public/kids/_sheet.html để xem nhanh toàn bộ hình
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';

const dir = new URL('../public/kids/', import.meta.url);
const ALLOWED = new Set(['svg', 'g', 'path', 'circle', 'ellipse', 'rect', 'polygon', 'polyline', 'line', 'defs', 'linearGradient', 'radialGradient', 'stop', 'title']);
const files = readdirSync(dir).filter((f) => f.endsWith('.svg')).sort();
const problems = [];

for (const f of files) {
  const slug = f.replace(/\.svg$/, '');
  const text = readFileSync(new URL(f, dir), 'utf8');
  const size = statSync(new URL(f, dir)).size;
  const errs = [];
  if (!/^\s*<svg[^>]*xmlns="http:\/\/www\.w3\.org\/2000\/svg"/.test(text)) errs.push('thiếu thẻ mở <svg xmlns=...>');
  if (!/viewBox="0 0 256 256"/.test(text)) errs.push('viewBox phải là 0 0 256 256');
  if (/<svg[^>]*\s(width|height)=/.test(text)) errs.push('không được có width/height ở thẻ svg');
  if (size > 8 * 1024) errs.push(`quá nặng ${(size / 1024).toFixed(1)} KB`);
  for (const m of text.matchAll(/<([a-zA-Z][\w:-]*)/g)) if (!ALLOWED.has(m[1])) errs.push(`phần tử cấm <${m[1]}>`);
  for (const m of text.matchAll(/\sid="([^"]+)"/g)) if (!m[1].startsWith(slug)) errs.push(`id "${m[1]}" thiếu tiền tố ${slug}`);
  if (/href=|url\(\s*['"]?https?:/i.test(text.replace(/url\(#/g, ''))) errs.push('có liên kết ra ngoài');
  // cân bằng thẻ đơn giản
  const opens = [...text.matchAll(/<([a-zA-Z][\w:-]*)(?:\s[^>]*)?(?<!\/)>/g)].length;
  const closes = [...text.matchAll(/<\/[a-zA-Z][\w:-]*>/g)].length;
  if (opens !== closes) errs.push(`thẻ mở/đóng lệch (${opens}/${closes})`);
  if (errs.length) problems.push(`${f}: ${[...new Set(errs)].join('; ')}`);
}

console.log(`Đã kiểm ${files.length} file SVG, ${problems.length} file có lỗi.`);
for (const p of problems) console.log(' - ' + p);

if (process.argv.includes('--sheet')) {
  const cells = files.map((f) => `<figure><img src="${f}" alt=""><figcaption>${f.replace('.svg', '')}</figcaption></figure>`).join('');
  writeFileSync(
    new URL('_sheet.html', dir),
    `<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#f4f6fb;font:12px system-ui}main{display:grid;grid-template-columns:repeat(10,1fr);gap:6px;padding:8px}figure{margin:0;background:#fff;border-radius:10px;padding:4px;text-align:center}img{width:100%;aspect-ratio:1}</style><main>${cells}</main>`,
    'utf8'
  );
  console.log('Đã tạo public/kids/_sheet.html');
}
process.exitCode = problems.length ? 1 : 0;
