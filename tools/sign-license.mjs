// Ký một khoá kích hoạt:
//   node tools/sign-license.mjs --type lifetime --name "Nguyen Van A"
//   node tools/sign-license.mjs --type yearly   --exp 2027-12-31
//   node tools/sign-license.mjs --type monthly  --exp 2026-12-15
//   node tools/sign-license.mjs --type school   --name "Trung tam ABC" --seats 30 --exp 2027-06-30
// type: monthly | yearly | lifetime | school | family
import { createPrivateKey, sign, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, cur, i, arr) => (cur.startsWith('--') ? [...acc, [cur.slice(2), arr[i + 1]]] : acc), [])
);
const TYPES = ['monthly', 'yearly', 'lifetime', 'school', 'family'];
if (!TYPES.includes(args.type)) {
  console.error('Thiếu hoặc sai --type (monthly | yearly | lifetime | school | family)');
  process.exit(1);
}
if (args.type !== 'lifetime' && !/^\d{4}-\d{2}-\d{2}$/.test(args.exp ?? '')) {
  console.error('Loại này cần --exp YYYY-MM-DD');
  process.exit(1);
}

const jwk = JSON.parse(readFileSync(new URL('./license-private.jwk', import.meta.url), 'utf8'));
const key = createPrivateKey({ key: jwk, format: 'jwk' });

const payload = {
  v: 1,
  t: args.type,
  ...(args.exp ? { e: args.exp } : {}),
  ...(args.name ? { n: args.name } : {}),
  ...(args.seats ? { s: Number(args.seats) } : {}),
  i: randomBytes(6).toString('hex'),
};
const b64u = (buf) => Buffer.from(buf).toString('base64url');
const body = b64u(JSON.stringify(payload));
const sig = sign('sha256', Buffer.from(body), { key, dsaEncoding: 'ieee-p1363' });
console.log(`WS1.${body}.${b64u(sig)}`);
