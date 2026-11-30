// Xuất đề đã bỏ đáp án, giải thích và dấu duyệt cho người giải mù.
// node tools/exam-check/export-blind.mjs vstep/mini-01 <tệp ra, đặt trong một thư mục riêng ngoài dự án>
import fs from 'node:fs';
import path from 'node:path';
import { readPaper } from './lib.mjs';

const [paperPath, out] = process.argv.slice(2);
if (!paperPath || !out) throw new Error('dùng: export-blind.mjs <exam/paper> <tệp ra>');
const paper = readPaper(paperPath);
let no = 0;
const blind = {
  exam: paper.exam,
  groups: paper.sections.flatMap((s) =>
    s.parts.flatMap((part) =>
      part.groups.map((g) => ({
        section: s.id,
        part: part.title,
        ...(g.script ? { transcript: g.script.map((l) => `[${l.voice}] ${l.text}`) } : {}),
        ...(g.passage ? { passage: g.passage } : {}),
        items: g.items.map((i) => ({ id: i.id, no: ++no, ...(i.prompt ? { question: i.prompt } : {}), options: Object.fromEntries(i.options.map((o, k) => ['ABCD'[k], o])) })),
      }))
    )
  ),
};
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(blind, null, 2));
console.log(`${paperPath}: ${no} câu -> ${out}`);
