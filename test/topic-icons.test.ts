import { describe, expect, it } from 'vitest';
import { VOCABULARY_TOPICS } from '@/data/vocabData';
import { TOPIC_ICON } from '@/config/topicIconMap';

describe('icon chủ đề', () => {
  it('mỗi chủ đề hệ thống có một icon riêng, không chủ đề nào dùng chung icon với chủ đề khác', () => {
    const missing = VOCABULARY_TOPICS.filter((t) => !TOPIC_ICON[t.id]).map((t) => t.id);
    expect(missing).toEqual([]);
    const byIcon = new Map<unknown, string[]>();
    for (const t of VOCABULARY_TOPICS) byIcon.set(TOPIC_ICON[t.id], [...(byIcon.get(TOPIC_ICON[t.id]) ?? []), t.id]);
    const dups = [...byIcon.values()].filter((v) => v.length > 1);
    expect(dups).toEqual([]);
  });

  it('không có ánh xạ thừa cho chủ đề không còn tồn tại', () => {
    const ids = new Set(VOCABULARY_TOPICS.map((t) => t.id));
    expect(Object.keys(TOPIC_ICON).filter((id) => !ids.has(id))).toEqual([]);
  });
});
