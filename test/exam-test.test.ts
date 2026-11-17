import { describe, expect, it } from 'vitest';
import { EXAM_TOPICS, examTopicsOf } from '@/data/exam';
import { buildExamTest, DEFAULT_TEST_SIZE, scoreExamTest } from '@/lib/examTest';
import { makeTopic, makeWord } from './helpers';

describe('đề luyện từ vựng theo kỳ thi', () => {
  const toeic = examTopicsOf('toeic');

  it('đủ số câu; mỗi câu 4 lựa chọn khác nhau, đáp án đúng nằm trong đó; không trùng từ', () => {
    const qs = buildExamTest(toeic, 'seed-a');
    expect(qs).toHaveLength(DEFAULT_TEST_SIZE);
    expect(new Set(qs.map((q) => q.id)).size).toBe(qs.length);
    for (const q of qs) {
      expect(q.options).toHaveLength(4);
      expect(new Set(q.options.map((o) => o.toLowerCase())).size).toBe(4);
      expect(q.options[q.answer]).toBe(q.word.word);
      expect(q.prompt.length).toBeGreaterThan(1);
    }
  });

  it('cố định theo seed; seed khác ra đề khác', () => {
    const a = buildExamTest(toeic, 'x').map((q) => q.id);
    expect(buildExamTest(toeic, 'x').map((q) => q.id)).toEqual(a);
    expect(buildExamTest(toeic, 'y').map((q) => q.id)).not.toEqual(a);
  });

  it('loại câu xoay vòng cloze / định nghĩa / nghĩa; câu cloze có chỗ trống và không lộ từ; định nghĩa không chứa từ cần tìm', () => {
    const qs = buildExamTest(toeic, 'types', 30);
    const types = new Set(qs.map((q) => q.type));
    expect(types).toEqual(new Set(['cloze', 'definition', 'meaning']));
    for (const q of qs.filter((x) => x.type === 'definition')) expect(q.prompt.toLowerCase()).not.toContain(q.word.word.toLowerCase());
    for (const q of qs.filter((x) => x.type === 'cloze')) {
      expect(q.prompt).toContain('_____');
      expect(q.prompt.toLowerCase()).not.toContain(q.word.word.toLowerCase());
    }
  });

  it('rải đều nhiều chủ đề, không dồn vào một chủ đề', () => {
    const qs = buildExamTest(toeic, 'spread');
    expect(new Set(qs.map((q) => q.word.topicId)).size).toBeGreaterThanOrEqual(15);
  });

  it('từ gây nhiễu ưu tiên khác chủ đề với đáp án khi có thể', () => {
    const qs = buildExamTest(toeic, 'away', 20);
    for (const q of qs) {
      const wrong = q.options.filter((_, i) => i !== q.answer);
      const byWord = new Map(toeic.flatMap((t) => t.words).map((w) => [w.word, w.topicId]));
      const sameTopic = wrong.filter((w) => byWord.get(w) === q.word.topicId);
      expect(sameTopic.length, q.word.word).toBe(0);
    }
  });

  it('lấy từ gây nhiễu cùng loại từ khi có thể', () => {
    const qs = buildExamTest(EXAM_TOPICS.filter((t) => t.exam === 'ielts'), 'pos', 40);
    const sameKind = qs.filter((q) => q.word.partOfSpeech === 'adjective');
    expect(sameKind.length).toBeGreaterThan(0);
  });

  it('bộ từ quá nhỏ thì không tạo đề; ít từ hơn số câu thì tạo ít câu hơn', () => {
    const tiny = makeTopic('t', '0-3.0', [makeWord('a', 'alpha'), makeWord('b', 'beta'), makeWord('c', 'gamma')]);
    expect(buildExamTest([tiny], 's')).toEqual([]);
    const small = makeTopic('s', '0-3.0', ['one', 'two', 'three', 'four', 'five', 'six'].map((w, i) => makeWord(`s${i}`, w, { vietnamese: `nghĩa ${w}` })));
    expect(buildExamTest([small], 's', 20)).toHaveLength(6);
  });

  it('chấm điểm: đúng, sai, bỏ trống; điểm theo chủ đề, chủ đề dưới 60% là cần ôn', () => {
    const qs = buildExamTest(toeic, 'score', 10);
    const answers: (number | undefined)[] = qs.map((q, i) => (i < 6 ? q.answer : i < 8 ? (q.answer + 1) % 4 : undefined));
    const r = scoreExamTest(qs, answers);
    expect(r).toMatchObject({ correct: 6, total: 10, pct: 60, answered: 8 });
    expect(r.rightIds).toHaveLength(6);
    expect(r.wrongIds).toHaveLength(4);
    expect(r.byTopic.reduce((n, t) => n + t.total, 0)).toBe(10);
    expect(r.weak.every((t) => t.pct < 60)).toBe(true);
    expect(r.byTopic[0].pct).toBeLessThanOrEqual(r.byTopic[r.byTopic.length - 1].pct); // yếu nhất trước
    expect(scoreExamTest(qs, []).pct).toBe(0);
    expect(scoreExamTest([], []).pct).toBe(0);
  });
});
