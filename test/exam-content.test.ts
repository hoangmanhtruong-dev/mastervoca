// Kiểm tra tự động nội dung đề (docs/v3/03-content-pipeline.md, bước 3). Chạy cùng npm test cho mọi đề trong content/exams.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { VOCABULARY_TOPICS } from '@/data/vocabData';
import { EXAM_TOPICS } from '@/data/exam';
import { itemsOf, OPTION_COUNT, type ExamPaper } from '@/lib/exam/types';
import { EXAM_PARTS } from '@/lib/exam/catalog';
import { passageBlocks } from '@/components/examroom/Passage';

const ROOT = path.resolve(__dirname, '../public/exams');

function papers(): { file: string; paper: ExamPaper }[] {
  const out: { file: string; paper: ExamPaper }[] = [];
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name === 'paper.json') out.push({ file: path.relative(ROOT, p), paper: JSON.parse(fs.readFileSync(p, 'utf8')) });
    }
  };
  if (fs.existsSync(ROOT)) walk(ROOT);
  return out;
}

const WORD_IDS = new Set([...VOCABULARY_TOPICS, ...EXAM_TOPICS].flatMap((t) => t.words.map((w) => w.id)));
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9' ]/g, '').replace(/\s+/g, ' ').trim();

describe('nội dung đề thi', () => {
  const all = papers();

  it('có ít nhất một đề và mã câu không trùng giữa các đề', () => {
    expect(all.length).toBeGreaterThan(0);
    const ids = all.flatMap(({ paper }) => itemsOf(paper).map((x) => x.item.id));
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
  });

  it('đề đầy đủ có đúng số câu của từng phần như đề thật', () => {
    for (const { file, paper } of all.filter((x) => x.paper.kind === 'full')) {
      const have = Object.fromEntries(EXAM_PARTS[paper.exam].map((p) => [p.id, itemsOf(paper).filter((x) => x.part.id === p.id).length]));
      expect(have, file).toEqual(Object.fromEntries(EXAM_PARTS[paper.exam].map((p) => [p.id, p.official])));
    }
  });

  it('bảng trong bài đọc được nhận ra thành cột; đoạn chữ và tin nhắn không bị biến thành bảng', () => {
    const rows = itemsOf(all.find((x) => x.paper.id === 'toeic-full-01')!.paper);
    const tables = (groupId: string) => passageBlocks(rows.find((x) => x.group.id === groupId)!.group.passage!).filter((b) => b.type === 'table');
    expect(tables('g-l3-13')[0]).toMatchObject({ rows: expect.arrayContaining([['Priority', '2–3 days', '$9']]) });
    for (const id of ['g-l3-12', 'g-l4-09', 'g-l4-10', 'g-r7-11', 'g-r7-12', 'g-r7-14']) expect(tables(id).length, id).toBeGreaterThan(0);
    for (const id of ['g-r7-01', 'g-r7-06', 'g-r7-09']) expect(tables(id), id).toEqual([]);
  });

  it('đề ngắn theo đúng tỉ lệ trong đặc tả', () => {
    const counts = (id: string) => {
      const paper = all.find((x) => x.paper.id === id)!.paper;
      return EXAM_PARTS[paper.exam].map((p) => itemsOf(paper).filter((x) => x.part.id === p.id).length);
    };
    expect(counts('toeic-mini-01')).toEqual([2, 6, 9, 9, 8, 4, 12]);
    expect(counts('vstep-mini-01')).toEqual([3, 4, 5, 8]);
  });

  for (const { file, paper } of all) {
    describe(file, () => {
      const rows = itemsOf(paper);

      it('cấu trúc từng câu đúng: số lựa chọn, đáp án, lựa chọn không trùng, có giải thích, từ vựng có thật', () => {
        const problems: string[] = [];
        for (const { part, item } of rows) {
          const need = OPTION_COUNT[part.id];
          if (!need) problems.push(`${item.id}: phần ${part.id} chưa khai báo số lựa chọn`);
          else if (item.options.length !== need) problems.push(`${item.id}: cần ${need} lựa chọn, có ${item.options.length}`);
          if (!Number.isInteger(item.answer) || item.answer < 0 || item.answer >= item.options.length) problems.push(`${item.id}: đáp án ngoài phạm vi`);
          if (new Set(item.options.map(norm)).size !== item.options.length) problems.push(`${item.id}: lựa chọn trùng nhau`);
          if (!item.explanationVi?.trim()) problems.push(`${item.id}: thiếu giải thích`);
          if (item.wordIds.length === 0) problems.push(`${item.id}: chưa gắn từ vựng`);
          for (const w of item.wordIds) if (!WORD_IDS.has(w)) problems.push(`${item.id}: không có từ ${w}`);
        }
        expect(problems).toEqual([]);
      });

      it('kịch bản nghe khớp câu hỏi: lựa chọn chỉ đọc phải có trong kịch bản, câu hỏi in ra phải được đọc', () => {
        const problems: string[] = [];
        for (const { part, group, item } of rows) {
          if (!group.script) continue;
          const spoken = group.script.map((l) => norm(l.text));
          // Chỉ TOEIC phần 3, 4 đọc to câu hỏi; VSTEP chỉ in câu hỏi
          const readsPrompt = part.id === 'toeic-l3' || part.id === 'toeic-l4';
          if (item.spokenOptions) {
            item.options.forEach((o, i) => {
              const label = norm(`${'ABCD'[i]}. ${o}`);
              if (!spoken.includes(label)) problems.push(`${item.id}: kịch bản không đọc lựa chọn ${'ABCD'[i]}`);
            });
          }
          if (item.prompt && readsPrompt) {
            const line = group.script.find((l) => l.item === item.id);
            if (!line) problems.push(`${item.id}: kịch bản không đọc câu hỏi`);
            else if (norm(line.text) !== norm(item.prompt)) problems.push(`${item.id}: câu hỏi đọc khác câu hỏi in`);
          }
        }
        for (const g of rows.map((r) => r.group)) {
          for (const l of g.script ?? []) if (l.item && !g.items.some((x) => x.id === l.item)) problems.push(`${g.id}: kịch bản trỏ tới câu không có ${l.item}`);
        }
        expect(problems).toEqual([]);
      });

      it('không lộ đáp án qua hình thức: vị trí đáp án đúng rải đều, đáp án đúng không thường là câu dài nhất', () => {
        if (rows.length < 8) return;
        const byCount = new Map<number, number[]>();
        for (const { item } of rows) byCount.set(item.options.length, [...(byCount.get(item.options.length) ?? []), item.answer]);
        for (const [n, answers] of byCount) {
          if (answers.length < 6) continue;
          const most = Math.max(...Array.from({ length: n }, (_, i) => answers.filter((a) => a === i).length));
          expect(most / answers.length, `${n} lựa chọn: một vị trí chiếm quá nhiều đáp án đúng`).toBeLessThanOrEqual(n === 3 ? 0.5 : 0.4);
        }
        const longest = rows.filter(({ item }) => {
          const len = item.options.map((o) => o.length);
          return len.every((l, i) => i === item.answer || l < len[item.answer]);
        }).length;
        expect(longest / rows.length, 'đáp án đúng thường là lựa chọn dài nhất').toBeLessThanOrEqual(0.5);
      });

      it('tranh: tệp có thật, ghi rõ nguồn và giấy phép; mỗi câu TOEIC phần 1 đều có tranh', () => {
        const problems: string[] = [];
        const dir = path.dirname(path.join(ROOT, file));
        for (const { part, group, item } of rows) {
          if (part.id === 'toeic-l1' && !group.image) problems.push(`${item.id}: phần 1 thiếu tranh`);
          if (!group.image) continue;
          if (!fs.existsSync(path.join(dir, group.image.file))) problems.push(`${group.id}: không thấy ${group.image.file}`);
          if (!/CC0|Public domain|CC BY/i.test(group.image.credit) || !/https?:\/\//.test(group.image.credit)) problems.push(`${group.id}: thiếu nguồn hoặc giấy phép ảnh`);
        }
        expect(problems).toEqual([]);
      });

      it('đề đã phát hành: mọi câu đã được duyệt là Đạt', () => {
        if (paper.status !== 'published') return;
        expect(rows.filter(({ item }) => item.review?.status !== 'approved').map(({ item }) => item.id)).toEqual([]);
      });
    });
  }
});
