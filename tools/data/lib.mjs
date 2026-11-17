// Tiện ích chung cho dây chuyền dữ liệu (giai đoạn A, docs/MASTER-PLAN-v2.md)
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createJiti } from 'jiti';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const RAW = join(ROOT, 'data-raw');

/** Đọc CSV (có ngoặc kép, xuống dòng trong ô, \r\n); bỏ BOM và dòng chú thích bắt đầu bằng ## */
export function parseCsv(text) {
  text = text.replace(/^﻿/, '');
  const rows = [];
  let row = [];
  let cell = '';
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; } else q = false;
      } else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.length && !(r.length === 1 && r[0] === '') && !String(r[0]).startsWith('##'));
}

export const readCsv = (rel) => parseCsv(readFileSync(join(RAW, rel), 'utf8'));
export const has = (rel) => existsSync(join(RAW, rel));

/** Chuẩn hoá từ để so khớp: chữ thường, bỏ khoảng trắng thừa, thống nhất dấu nháy */
export const norm = (w) => String(w).trim().toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, ' ');

/** Nạp dữ liệu từ vựng hiện có của app (file TypeScript) qua jiti, có alias @ -> src */
export async function loadAppTopics() {
  const jiti = createJiti(import.meta.url, { alias: { '@': join(ROOT, 'src') }, interopDefault: true });
  const mod = await jiti.import(join(ROOT, 'src', 'data', 'vocabData.ts'));
  return mod.VOCABULARY_TOPICS;
}
