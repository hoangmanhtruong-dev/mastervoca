// Đối chiếu kết quả giải mù với đáp án của đề, ghi thành cờ cho trang duyệt.
// node tools/exam-check/merge-solve.mjs vstep/mini-01 <result.json của người giải mù> <tên nguồn, ví dụ claude hoặc codex>
// Mỗi nguồn một tệp riêng: chạy nguồn này không ghi đè nguồn khác.
import fs from 'node:fs';
import { fingerprint, readPaper, resultFile, RESULTS, rowsOf } from './lib.mjs';

const [paperPath, solved, source] = process.argv.slice(2);
if (!paperPath || !solved || !/^[a-z0-9-]+$/.test(source ?? '')) throw new Error('dùng: merge-solve.mjs <exam/paper> <result.json> <tên nguồn: chữ thường, số, gạch nối>');
const paper = readPaper(paperPath);
const answers = new Map(JSON.parse(fs.readFileSync(solved, 'utf8')).map((r) => [r.id, r]));
const rows = rowsOf(paper);
if (answers.size !== rows.length) throw new Error(`kết quả có ${answers.size} mã câu, đề có ${rows.length} câu`);
const missing = rows.filter((r) => !answers.has(r.item.id)).map((r) => r.item.id);
if (missing.length) throw new Error(`người giải mù bỏ sót: ${missing.join(', ')}`);

const letter = (i) => 'ABCD'[i];
const items = {};
rows.forEach((r, k) => {
  const s = answers.get(r.item.id);
  const key = letter(r.item.answer);
  if (!['A', 'B', 'C', 'D'].slice(0, r.item.options.length).includes(s.choice)) throw new Error(`${r.item.id}: lựa chọn không hợp lệ ${JSON.stringify(s.choice)}`);
  const also = (s.alsoDefensible ?? []).filter((x) => x !== s.choice);
  const notes = (s.issues ?? []).filter((x) => x && x.note);
  const mismatch = s.choice !== key;
  const level = mismatch || also.length || notes.some((n) => n.severity === 'major') ? 'high' : notes.length || s.confidence !== 'high' ? 'low' : null;
  items[r.item.id] = {
    no: k + 1,
    fingerprint: fingerprint(r),
    level,
    solver: s.choice,
    key,
    mismatch,
    confidence: s.confidence,
    alsoDefensible: also,
    guessable: !!s.guessable,
    notes,
  };
});
const list = Object.values(items);
const summary = {
  total: list.length,
  mismatch: list.filter((x) => x.mismatch).length,
  high: list.filter((x) => x.level === 'high').length,
  low: list.filter((x) => x.level === 'low').length,
  guessable: list.filter((x) => x.guessable).length,
};
fs.mkdirSync(RESULTS, { recursive: true });
fs.writeFileSync(resultFile(paperPath, `solve.${source}`), JSON.stringify({ paper: paperPath, source, version: paper.version, summary, items }, null, 1) + '\n');
console.log(paperPath, source, JSON.stringify(summary));
