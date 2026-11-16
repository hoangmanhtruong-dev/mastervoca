// Tạo cặp khoá ký giấy phép (chạy MỘT lần). Khoá riêng KHÔNG được commit.
//   node tools/license-keygen.mjs
// - Ghi khoá riêng vào tools/license-private.jwk (đã nằm trong .gitignore)
// - In ra khoá công khai để dán vào src/config/licensePublicKey.ts
import { generateKeyPairSync } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';

const out = new URL('./license-private.jwk', import.meta.url);
if (existsSync(out)) {
  console.error('tools/license-private.jwk đã tồn tại. Xoá thủ công nếu thật sự muốn tạo khoá mới (khoá cũ sẽ vô hiệu).');
  process.exit(1);
}
const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
writeFileSync(out, JSON.stringify(privateKey.export({ format: 'jwk' }), null, 2));
console.log('Đã ghi tools/license-private.jwk. HÃY SAO LƯU file này ở nơi an toàn.\n');
console.log('Khoá công khai (dán vào src/config/licensePublicKey.ts):');
console.log(JSON.stringify(publicKey.export({ format: 'jwk' }), null, 2));
