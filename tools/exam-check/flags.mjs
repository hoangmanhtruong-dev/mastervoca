// Gộp kết quả giải mù và kiểm tra âm thanh thành cờ cho từng câu (trang duyệt đề dùng)
import fs from 'node:fs';
import { fingerprint, resultFile, rowsOf, solveFiles } from './lib.mjs';

/** Một nhóm câu bị coi là âm thanh đáng ngờ khi có chỗ lệch dài hoặc tỉ lệ lệch cao */
export const AUDIO_SPAN = 4;
export const AUDIO_RATE = 0.05;

const nameOf = (source) => source.charAt(0).toUpperCase() + source.slice(1);

const load = (file) => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null);

/**
 * level: 'high' (một người giải mù chọn khác, thấy hai đáp án, hoặc báo lỗi nặng) > 'audio' > 'low' (nhắc nhẹ) > null.
 * flaggedBy: số nguồn giải mù có nhắc câu này; sources: số nguồn đã kiểm câu này.
 * Câu đã sửa sau khi kiểm (dấu vân tay khác) thì đánh dấu stale và bỏ kết quả giải mù cũ.
 */
export function flagsFor(paperPath, paper) {
  const solves = solveFiles(paperPath).map(({ source, file }) => ({ source, data: load(file) }));
  const audio = load(resultFile(paperPath, 'audio'));
  if (!solves.length && !audio) return { checked: false, items: {} };
  const heard = new Map((audio?.version === paper.version ? audio.groups : []).map((g) => [g.id, g]));
  const items = {};
  for (const row of rowsOf(paper)) {
    const reasons = [];
    const print = fingerprint(row);
    let level = null;
    let flaggedBy = 0;
    let sources = 0;
    let stale = false;
    for (const { source, data } of solves) {
      const found = data.items[row.item.id];
      if (!found) continue;
      if (found.fingerprint !== print) {
        stale = true;
        continue;
      }
      sources++;
      const who = nameOf(source);
      if (found.level || found.guessable) flaggedBy++;
      if (found.level === 'high') level = 'high';
      else level ??= found.level ?? (found.guessable ? 'low' : null);
      if (found.mismatch) reasons.push(`${who} chọn ${found.solver}, đáp án của đề là ${found.key}.`);
      if (found.alsoDefensible.length) reasons.push(`${who} cho là ${found.alsoDefensible.join(', ')} cũng đứng được.`);
      if (found.confidence !== 'high') reasons.push(`${who} không chắc đáp án.`);
      reasons.push(...found.notes.map((n) => `${who} · ${n.severity === 'major' ? 'nặng' : 'nhẹ'}: ${n.note}`));
      if (found.guessable) reasons.push(`${who} cho là đoán được đáp án mà không cần nghe hoặc đọc.`);
    }
    const g = heard.get(row.group.id);
    if (g?.diffs.length) {
      const serious = !!g.error || g.wordErrorRate > AUDIO_RATE || g.diffs.some((d) => d.words >= AUDIO_SPAN);
      reasons.push(
        ...g.diffs.map((d) => `Âm thanh của nhóm câu này: lời thoại "${d.script || '(không có)'}", Whisper nghe "${d.heard || '(không có)'}" (đoạn: ${d.context}).`)
      );
      if (serious && level !== 'high') level = 'audio';
      else level ??= 'low';
    }
    items[row.item.id] = { level, reasons, flaggedBy, sources, stale: stale && !sources };
  }
  return { checked: true, items };
}
