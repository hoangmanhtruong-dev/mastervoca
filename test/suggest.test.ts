import { beforeEach, describe, expect, it } from 'vitest';
import { resolveHomeRecommendation, suggestGameOfDay, suggestNext } from '@/lib/learning/suggest';
import { loadFavoriteGames, toggleFavoriteGame } from '@/lib/learning/favorites';
import { makeTopic, makeWord } from './helpers';
import type { Topic } from '@/types/vocab';

const topic = (id: string, band: Topic['band'], n = 4): Topic =>
  makeTopic(id, band, Array.from({ length: n }, (_, i) => makeWord(`${id}-${i}`, `word${i}`, { topicId: id, band })));

const base = { band: '0-3.0' as const, completedWordIds: [] as string[], dueCount: 0, lockedTopicIds: new Set<string>() };

describe('suggestNext', () => {
  const topics = [topic('a', '0-3.0'), topic('b', '0-3.0'), topic('c', '3.5-5.0')];

  it('có từ đến hạn thì ưu tiên ôn', () => {
    expect(suggestNext({ ...base, topics, dueCount: 5 })).toEqual({ kind: 'review', count: 5 });
  });

  it('chưa học gì thì bắt đầu chủ đề đầu tiên của cấp đang chọn', () => {
    const s = suggestNext({ ...base, topics });
    expect(s).toMatchObject({ kind: 'start', total: 4 });
    expect(s && s.kind === 'start' && s.topic.id).toBe('a');
  });

  it('có chủ đề dang dở thì tiếp tục chủ đề đã học nhiều nhất, bỏ qua chủ đề đã xong', () => {
    const done = ['a-0', 'a-1', 'a-2', 'a-3', 'b-0']; // a xong, b mới 1/4
    const s = suggestNext({ ...base, topics, completedWordIds: done });
    expect(s && s.kind === 'continue' && s.topic.id).toBe('b');
    expect(s && s.kind === 'continue' && [s.done, s.total]).toEqual([1, 4]);

    const more = suggestNext({ ...base, topics, completedWordIds: ['a-0', 'b-0', 'b-1'] });
    expect(more && more.kind === 'continue' && more.topic.id).toBe('b'); // 2/4 hơn 1/4
  });

  it('bỏ chủ đề bị khoá; hết chủ đề trong cấp thì sang cấp khác; hết tất cả thì null', () => {
    const locked = new Set(['a']);
    const s = suggestNext({ ...base, topics, lockedTopicIds: locked });
    expect(s && s.kind === 'start' && s.topic.id).toBe('b');

    const allBandDone = ['a-0', 'a-1', 'a-2', 'a-3', 'b-0', 'b-1', 'b-2', 'b-3'];
    const other = suggestNext({ ...base, topics, completedWordIds: allBandDone });
    expect(other && other.kind === 'start' && other.topic.id).toBe('c');

    const everything = [...allBandDone, 'c-0', 'c-1', 'c-2', 'c-3'];
    expect(suggestNext({ ...base, topics, completedWordIds: everything })).toBeNull();
    expect(suggestNext({ ...base, topics: [] })).toBeNull();
  });
});

describe('resolveHomeRecommendation', () => {
  const topics = [topic('a', '0-3.0', 4), topic('b', '3.5-5.0', 4)];

  it('thống nhất theo roadmapTopic khi đã đặt lộ trình (thẻ chính và Buổi học hôm nay cùng 1 bài)', () => {
    const rec = resolveHomeRecommendation({ ...base, topics, roadmapTopic: topics[1] });
    expect(rec.primary).toMatchObject({ kind: 'start', total: 4 });
    expect(rec.primary && rec.primary.kind === 'start' && rec.primary.topic.id).toBe('b');
    expect(rec.topic?.topic.id).toBe('b');
  });

  it('khi vừa có bài đang học dở vừa có từ đến hạn: ưu tiên bài đang học dở lên thẻ chính', () => {
    const rec = resolveHomeRecommendation({ ...base, topics, completedWordIds: ['b-0', 'b-1'], dueCount: 5, roadmapTopic: topics[1] });
    expect(rec.primary).toMatchObject({ kind: 'continue', done: 2, total: 4 });
    expect(rec.primary && rec.primary.kind === 'continue' && rec.primary.topic.id).toBe('b');
    expect(rec.topic?.topic.id).toBe('b');
  });

  it('khi chưa có bài đang học dở nhưng có từ đến hạn: đưa ôn tập lên thẻ chính và giữ bài mới cho Buổi học hôm nay', () => {
    const rec = resolveHomeRecommendation({ ...base, topics, dueCount: 8, roadmapTopic: topics[1] });
    expect(rec.primary).toEqual({ kind: 'review', count: 8 });
    expect(rec.topic?.topic.id).toBe('b');
  });
});

describe('suggestGameOfDay', () => {
  const games = [
    { id: 'f1', access: 'free', source: 'topic' },
    { id: 'f2', access: 'free', source: 'topic' },
    { id: 'p1', access: 'pro', source: 'topic' },
    { id: 's1', access: 'free', source: 'standalone' },
    { id: 'l1', access: 'free', source: 'learned' },
  ] as const;

  it('ổn định trong ngày, chỉ chọn game chọn chủ đề; Free không bị gợi ý game Pro', () => {
    const a = suggestGameOfDay(games, false, '2026-03-10');
    expect(a).toEqual(suggestGameOfDay(games, false, '2026-03-10'));
    for (let d = 1; d <= 28; d++) {
      const g = suggestGameOfDay(games, false, `2026-03-${String(d).padStart(2, '0')}`)!;
      expect(['f1', 'f2']).toContain(g.id);
      expect(['f1', 'f2', 'p1']).toContain(suggestGameOfDay(games, true, `2026-03-${String(d).padStart(2, '0')}`)!.id);
    }
  });

  it('qua các ngày không luôn ra cùng một game; không có game phù hợp thì undefined', () => {
    const ids = new Set(Array.from({ length: 30 }, (_, d) => suggestGameOfDay(games, true, `2026-04-${String(d + 1).padStart(2, '0')}`)!.id));
    expect(ids.size).toBeGreaterThan(1);
    expect(suggestGameOfDay([], true, '2026-03-10')).toBeUndefined();
  });
});

describe('favorites', () => {
  beforeEach(() => localStorage.clear());

  it('bật/tắt và lưu lại; dữ liệu hỏng thì coi như rỗng', () => {
    expect(loadFavoriteGames()).toEqual([]);
    let list = toggleFavoriteGame([], 'quiz');
    list = toggleFavoriteGame(list, 'slice');
    expect(loadFavoriteGames()).toEqual(['quiz', 'slice']);
    list = toggleFavoriteGame(list, 'quiz');
    expect(list).toEqual(['slice']);
    expect(loadFavoriteGames()).toEqual(['slice']);

    localStorage.setItem('study_voca_fav_games_v1', '{not json');
    expect(loadFavoriteGames()).toEqual([]);
    localStorage.setItem('study_voca_fav_games_v1', JSON.stringify(['a', 5, null, 'b']));
    expect(loadFavoriteGames()).toEqual(['a', 'b']);
  });
});
