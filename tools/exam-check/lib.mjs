// Dùng chung cho bộ lọc tự động trước khi người duyệt đề
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const PAPERS = path.resolve(HERE, '../../public/exams');
export const RESULTS = path.join(HERE, 'results');

export const readPaper = (p) => JSON.parse(fs.readFileSync(path.join(PAPERS, p, 'paper.json'), 'utf8'));
export const resultFile = (p, kind) => path.join(RESULTS, `${p.replace('/', '-')}.${kind}.json`);

/** Mọi lượt giải mù của một đề, mỗi người giải một tệp: <đề>.solve.<tên>.json */
export function solveFiles(p) {
  const prefix = `${p.replace('/', '-')}.solve.`;
  if (!fs.existsSync(RESULTS)) return [];
  return fs
    .readdirSync(RESULTS)
    .filter((f) => f.startsWith(prefix) && f.endsWith('.json'))
    .sort()
    .map((f) => ({ source: f.slice(prefix.length, -'.json'.length), file: path.join(RESULTS, f) }));
}

export const rowsOf = (paper) =>
  paper.sections.flatMap((s) => s.parts.flatMap((part) => part.groups.flatMap((group) => group.items.map((item) => ({ section: s.id, part, group, item })))));

/** Dấu vân tay nội dung câu: câu, bài đọc hoặc lời thoại đổi thì kết quả kiểm cũ không còn đúng */
export const fingerprint = ({ group, item }) =>
  crypto
    .createHash('sha1')
    .update(JSON.stringify([group.passage ?? '', (group.script ?? []).map((l) => l.text), item.prompt ?? '', item.options, item.answer]))
    .digest('hex')
    .slice(0, 12);
