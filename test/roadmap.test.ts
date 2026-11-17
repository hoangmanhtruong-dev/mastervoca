import { describe, expect, it } from 'vitest';
import type { LevelBand, VocabWord } from '@/types/vocab';
import { buildRoadmap, clampTarget, estimateBand, pathTopics, placementQuiz, sanitizeGoal, todayPlan, type LearningGoal } from '@/lib/roadmap';
import { makeTopic, makeWord } from './helpers';

const TODAY = '2026-03-10';
const mk = (id: string, band: LevelBand, n: number) => makeTopic(id, band, Array.from({ length: n }, (_, i) => makeWord(`${id}-${i}`, `${id}w${i}`, { topicId: id, band })));
const topics = [mk('a', '0-3.0', 10), mk('b', '0-3.0', 10), mk('c', '3.5-5.0', 20), mk('d', '5.5-6.5', 30), mk('custom-x', '3.5-5.0', 5)];
const goal = (over: Partial<LearningGoal> = {}): LearningGoal => ({ kind: 'ielts65', start: '0-3.0', target: '5.5-6.5', minutes: 10, setAt: TODAY, ...over });

describe('lộ trình theo mục tiêu', () => {
  it('đường đi gồm chủ đề hệ thống từ cấp hiện tại tới cấp đích, bỏ chủ đề tự nạp', () => {
    expect(pathTopics(topics, goal()).map((t) => t.id)).toEqual(['a', 'b', 'c', 'd']);
    expect(pathTopics(topics, goal({ start: '3.5-5.0', target: '3.5-5.0' })).map((t) => t.id)).toEqual(['c']);
  });

  it('không có hạn chót: mỗi ngày học đủ số từ theo thời gian học, ngày xong dự kiến theo đó', () => {
    const p = buildRoadmap(topics, goal(), [], TODAY);
    expect(p).toMatchObject({ total: 70, done: 0, remaining: 70, daily: 15, cap: 15, behind: false, daysLeft: null });
    expect(p.finishDate).toBe('2026-03-15'); // ceil(70/15) = 5 ngày
  });

  it('có hạn chót rộng rãi: chia đều số từ mỗi ngày (không học quá mức cần thiết)', () => {
    const p = buildRoadmap(topics, goal({ examDate: '2026-03-30' }), [], TODAY); // còn 20 ngày
    expect(p.daysLeft).toBe(20);
    expect(p.daily).toBe(4 > 0 ? Math.max(Math.ceil(70 / 20), 5) : 0); // ceil(70/20)=4 -> tối thiểu 5 từ/ngày
    expect(p.behind).toBe(false);
  });

  it('hạn chót quá gấp: báo không kịp, giữ mức tối đa theo thời gian học và dời ngày xong', () => {
    const p = buildRoadmap(topics, goal({ examDate: '2026-03-12' }), [], TODAY); // còn 2 ngày
    expect(p.behind).toBe(true);
    expect(p.daily).toBe(15);
    expect(p.finishDate).toBe('2026-03-15');
  });

  it('hạn chót đã qua thì coi như không có hạn', () => {
    expect(buildRoadmap(topics, goal({ examDate: '2026-03-01' }), [], TODAY).daysLeft).toBeNull();
  });

  it('học tới đâu tính tới đó: từ đã học giảm phần còn lại, chủ đề xong được đếm, gợi ý chủ đề dang dở', () => {
    const done = [...topics[0].words.map((w) => w.id), ...topics[1].words.slice(0, 4).map((w) => w.id)];
    const p = buildRoadmap(topics, goal(), done, TODAY);
    expect(p).toMatchObject({ done: 14, remaining: 56, doneTopics: 1, pct: 20 });
    expect(p.nextTopic?.id).toBe('b'); // chủ đề dang dở
  });

  it('chia các tuần theo số từ/ngày × 7, chủ đề xong không nằm trong tuần, tuần có ngày bắt đầu/kết thúc', () => {
    const more = [...topics.slice(0, 4), mk('e', '5.5-6.5', 40)];
    const p = buildRoadmap(more, goal({ minutes: 5 }), [], TODAY); // 8 từ/ngày => 56 từ/tuần, còn 110 từ
    expect(p.weeks[0]).toMatchObject({ week: 1, startDate: TODAY, endDate: '2026-03-16' });
    // chủ đề thuộc tuần chứa từ đầu tiên của nó: a(0) b(10) c(20) d(40) e(70)
    expect(p.weeks.map((w) => [w.week, w.topics.map((t) => t.topic.id)])).toEqual([[1, ['a', 'b', 'c', 'd']], [2, ['e']]]);
    expect(p.weeks[1].startDate).toBe('2026-03-17');
    expect(p.weeks.reduce((n, w) => n + w.words, 0)).toBe(110);
  });

  it('chủ đề bị khoá (gói Free) không được gợi ý, nhưng vẫn đếm', () => {
    const p = buildRoadmap(topics, goal({ target: '0-3.0' }), [], TODAY, new Set(['a']));
    expect(p.nextTopic?.id).toBe('b');
    expect(p.lockedTopics).toBe(1);
  });

  it('học xong hết: không còn việc mới, không có ngày xong', () => {
    const all = topics.flatMap((t) => t.words.map((w) => w.id));
    const p = buildRoadmap(topics, goal(), all, TODAY);
    expect(p).toMatchObject({ remaining: 0, daily: 0, finishDate: null, nextTopic: null, pct: 100 });
  });

  it('làm sạch mục tiêu đọc từ file/đám mây: sai thì bỏ, start không vượt target', () => {
    expect(sanitizeGoal(goal())).toEqual(goal());
    expect(sanitizeGoal({ ...goal(), kind: 'hack' })).toBeUndefined();
    expect(sanitizeGoal({ ...goal(), minutes: 99 })).toBeUndefined();
    expect(sanitizeGoal({ ...goal(), setAt: 'hôm nay' })).toBeUndefined();
    expect(sanitizeGoal(null)).toBeUndefined();
    expect(sanitizeGoal({ ...goal({ start: '7.0-8.0', target: '3.5-5.0' }), examDate: 'abc' })).toMatchObject({ start: '3.5-5.0', target: '3.5-5.0' });
    expect(sanitizeGoal({ ...goal({ start: '7.0-8.0', target: '3.5-5.0' }), examDate: 'abc' })!.examDate).toBeUndefined();
    expect(clampTarget('5.5-6.5', '3.5-5.0')).toBe('5.5-6.5');
  });
});

describe('kế hoạch hôm nay', () => {
  it('ba việc: ôn từ sắp quên, học từ mới, chơi một trò; xong cả ba là ngày xanh', () => {
    const a = todayPlan({ rescueCount: 12, daily: 15, killsToday: 5, keysToday: 0 });
    expect(a.items.map((i) => [i.id, i.done])).toEqual([['review', false], ['learn', false], ['play', false]]);
    expect(a.allDone).toBe(false);
    const b = todayPlan({ rescueCount: 0, daily: 15, killsToday: 20, keysToday: 30 });
    expect(b.allDone).toBe(true);
    expect(b.items[1]).toMatchObject({ value: 15, target: 15 }); // không vượt mục tiêu
  });

  it('đã học hết lộ trình thì việc học từ mới coi như xong', () => {
    expect(todayPlan({ rescueCount: 0, daily: 0, killsToday: 0, keysToday: 1 }).allDone).toBe(true);
  });
});

describe('kiểm tra trình độ nhanh', () => {
  const big = [
    ...(['0-3.0', '3.5-5.0', '5.5-6.5', '7.0-8.0'] as LevelBand[]).map((band, bi) =>
      makeTopic(`p${bi}`, band, Array.from({ length: 12 }, (_, i) => makeWord(`p${bi}-${i}`, `word${bi}x${i}`, { topicId: `p${bi}`, band, vietnamese: `nghĩa ${bi}-${i}` })))
    ),
  ];
  const mean = (w: VocabWord) => w.vietnamese;

  it('mỗi cấp 4 câu, đáp án đúng nằm trong 4 lựa chọn khác nhau, cố định theo seed', () => {
    const qs = placementQuiz(big, mean);
    expect(qs).toHaveLength(16);
    for (const q of qs) {
      expect(q.options).toHaveLength(4);
      expect(new Set(q.options).size).toBe(4);
      expect(q.options[q.answer]).toMatch(/^nghĩa /);
    }
    expect(placementQuiz(big, mean).map((q) => q.id)).toEqual(qs.map((q) => q.id));
  });

  it('ước lượng cấp: cấp đầu tiên đúng dưới 3/4 là cấp cần học', () => {
    const qs = placementQuiz(big, mean);
    const all = qs.map((q) => q.answer);
    expect(estimateBand(qs, all)).toBe('7.0-8.0'); // đúng hết
    const wrongFrom = (band: LevelBand) => qs.map((q, i) => (q.band === band ? (q.answer + 1) % 4 : all[i]));
    expect(estimateBand(qs, wrongFrom('0-3.0'))).toBe('0-3.0');
    expect(estimateBand(qs, wrongFrom('5.5-6.5'))).toBe('5.5-6.5');
    // sai 1/4 ở cấp 3.5-5.0 vẫn tính là vững
    const oneWrong = all.map((a, i) => (i === qs.findIndex((q) => q.band === '3.5-5.0') ? (a + 1) % 4 : a));
    expect(estimateBand(qs, oneWrong)).toBe('7.0-8.0');
  });
});
