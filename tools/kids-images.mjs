// Lập danh sách ảnh trong public/kids để chế độ Bé học dùng ảnh thay emoji.
//   npm run kids:images
// Ảnh đặt tên theo từ: dog.svg, ice-cream.webp ... (xem docs/kids/image-prompts.md).
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const dir = new URL('public/kids/', root);
mkdirSync(dir, { recursive: true });

const data = readFileSync(new URL('src/data/kidsData.ts', root), 'utf8');
const slugs = new Set([...data.matchAll(/slug: "([^"]+)"/g)].map((m) => m[1]));

const found = {};
const unknown = [];
for (const f of readdirSync(dir).sort()) {
  const m = /^(.+)\.(svg|png|webp|jpe?g)$/i.exec(f);
  if (!m) continue;
  const slug = m[1].toLowerCase();
  if (!slugs.has(slug)) {
    unknown.push(f);
    continue;
  }
  // nếu một từ có nhiều đuôi, ưu tiên svg rồi webp, png, jpg
  const rank = (name) => (/\.svg$/i.test(name) ? 0 : /\.webp$/i.test(name) ? 1 : /\.png$/i.test(name) ? 2 : 3);
  if (!found[slug] || rank(f) < rank(found[slug])) found[slug] = f;
}

const lines = Object.entries(found).map(([s, f]) => `  ${JSON.stringify(s)}: ${JSON.stringify('/kids/' + f)},`);
const out = `// TỰ SINH bởi \`npm run kids:images\` (tools/kids-images.mjs): danh sách ảnh minh hoạ có trong public/kids.
// Từ nào có ảnh ở đây thì chế độ Bé học dùng ảnh thay cho emoji.
export const KIDS_IMAGES: Record<string, string> = {
${lines.join('\n')}${lines.length ? '\n' : ''}};
`;
writeFileSync(new URL('src/data/kidsImages.ts', root), out, 'utf8');

console.log(`Có ảnh: ${Object.keys(found).length}/${slugs.size} từ.`);
if (unknown.length) console.log('Tên file không khớp từ nào (bỏ qua):', unknown.join(', '));
const missing = [...slugs].filter((s) => !found[s]);
if (missing.length) console.log(`Còn thiếu ${missing.length} ảnh (dùng emoji tạm): ${missing.slice(0, 12).join(', ')}${missing.length > 12 ? ', ...' : ''}`);
