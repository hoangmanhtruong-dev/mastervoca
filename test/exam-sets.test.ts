import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { EXAM_TOPICS, EXAMS, examTopicsOf, type ExamId } from '@/data/exam';
import { VOCABULARY_TOPICS } from '@/data/vocabData';
import { isExamWordId, isSystemWordId } from '@/lib/learned';

const norm = (w: string) => w.trim().toLowerCase();
const MAX_PER_TOPIC = 20;

/** Kế hoạch chia nhóm (tools/data/plans/<exam>.json) chia thành chủ đề ≤ 20 từ, giống tools/data/plan-check.mjs */
function plannedTopics(exam: ExamId): Map<string, string[]> {
  const file = join(process.cwd(), 'tools', 'data', 'plans', `${exam}.json`);
  const out = new Map<string, string[]>();
  if (!existsSync(file)) return out;
  const plan = JSON.parse(readFileSync(file, 'utf8')) as { groups: { slug: string; words: string[] }[] };
  for (const g of plan.groups) {
    const parts = Math.ceil(g.words.length / MAX_PER_TOPIC);
    const size = Math.ceil(g.words.length / parts);
    for (let p = 0; p < parts; p++) out.set(parts > 1 ? `${g.slug}-${p + 1}` : g.slug, g.words.slice(p * size, (p + 1) * size));
  }
  return out;
}

describe('bộ luyện thi TOEIC / IELTS / VSTEP và bộ từ chuyên ngành IT / Email / Tài chính', () => {
  it('có đủ 3 kỳ thi; id chủ đề và id từ là duy nhất, theo mẫu exam-<kỳ thi>-<slug>-xNN, là từ luyện thi (không tính vào từ hệ thống theo cấp độ)', () => {
    expect(EXAMS.map((e) => e.id)).toEqual(['toeic', 'ielts', 'vstep', 'it', 'email', 'finance']);
    const topicIds = EXAM_TOPICS.map((t) => t.id);
    expect(new Set(topicIds).size).toBe(topicIds.length);
    const ids = EXAM_TOPICS.flatMap((t) => t.words.map((w) => w.id));
    expect(new Set(ids).size).toBe(ids.length);
    for (const t of EXAM_TOPICS) {
      expect(t.id).toMatch(/^exam-(toeic|ielts|vstep|it|email|finance)-[a-z0-9-]+$/);
      expect(t.exam).toBeTruthy();
      for (const w of t.words) {
        expect(w.id.startsWith(`${t.id}-x`)).toBe(true);
        expect(isExamWordId(w.id), w.id).toBe(true);
        expect(isSystemWordId(w.id), w.id).toBe(false); // tính riêng, không lẫn vào "Từ đã thuộc" theo cấp độ
      }
    }
  });

  it('mỗi từ đủ dữ liệu: IPA trong / /, nghĩa, cụm từ, câu ví dụ chứa từ (hoặc dạng biến đổi), bản dịch, định nghĩa tiếng Anh', () => {
    for (const t of EXAM_TOPICS) {
      expect(t.words.length, t.id).toBeGreaterThanOrEqual(5);
      expect(t.words.length, t.id).toBeLessThanOrEqual(MAX_PER_TOPIC);
      for (const w of t.words) {
        const at = `${t.id}/${w.word}`;
        expect(w.ipa, at).toMatch(/^\/.+\/$/);
        expect(w.vietnamese.length, at).toBeGreaterThan(1);
        expect(w.collocation?.length ?? 0, at).toBeGreaterThan(2);
        expect(w.exampleVi.length, at).toBeGreaterThan(3);
        expect(w.meanings?.en?.length ?? 0, at).toBeGreaterThan(5);
        const head = norm(w.word).split(' ')[0];
        const stem = head.length > 4 ? head.slice(0, Math.max(3, head.length - 3)) : head;
        expect(w.example.toLowerCase(), at).toContain(stem);
        expect(w.example.length, at).toBeGreaterThan(8);
      }
    }
  });

  it('không trùng từ trong cùng kỳ thi, và không trùng từ đã có ở các band', () => {
    const existing = new Set(VOCABULARY_TOPICS.flatMap((t) => t.words.map((w) => norm(w.word))));
    const all = new Map<string, string>();
    for (const exam of EXAMS.map((e) => e.id)) {
      const words = examTopicsOf(exam).flatMap((t) => t.words.map((w) => norm(w.word)));
      expect(new Set(words).size, exam).toBe(words.length);
      const clash = words.filter((w) => existing.has(w));
      expect(clash, exam).toEqual([]);
      // Một từ chỉ thuộc một bộ (tránh học trùng ở hai nơi)
      for (const w of words) {
        expect(all.get(w), `${w} trùng giữa ${all.get(w)} và ${exam}`).toBeUndefined();
        all.set(w, exam);
      }
    }
  });

  it('khớp kế hoạch chia nhóm của 3 bộ luyện thi: đúng slug, đúng thứ tự từ (chỉ được thêm vào cuối)', () => {
    for (const exam of ['toeic', 'ielts', 'vstep'] as ExamId[]) {
      const plan = plannedTopics(exam);
      for (const t of examTopicsOf(exam)) {
        const slug = t.id.replace(`exam-${exam}-`, '');
        expect(plan.has(slug), `${exam}: thiếu "${slug}" trong kế hoạch`).toBe(true);
        expect(t.words.map((w) => norm(w.word)), t.id).toEqual(plan.get(slug)!.slice(0, t.words.length));
      }
    }
  });
});
