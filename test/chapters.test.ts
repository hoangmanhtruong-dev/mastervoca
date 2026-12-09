import { describe, expect, it } from 'vitest';
import { VOCABULARY_TOPICS } from '@/data/vocabData';
import { CHAPTERS } from '@/config/chapters';
import { groupTopicsByChapter } from '@/lib/learning/learn';
import type { LevelBand } from '@/types/vocab';
import { makeTopic, makeWord } from './helpers';

const BANDS: LevelBand[] = ['0-3.0', '3.5-5.0'];

describe('config/chapters — toàn bộ 102 chủ đề hệ thống (Band 0–4.5)', () => {
  it('tổng số chủ đề hệ thống là 102 và mỗi ID xuất hiện đúng 1 lần trong CHAPTERS', () => {
    expect(VOCABULARY_TOPICS).toHaveLength(102);

    const systemIds = new Set(VOCABULARY_TOPICS.map((t) => t.id));
    const mappedIds: string[] = [];
    for (const ch of CHAPTERS) {
      for (const id of ch.topicIds) {
        mappedIds.push(id);
      }
    }

    // Không trùng lặp trong bảng ánh xạ
    const seen = new Set<string>();
    const duplicates: string[] = [];
    for (const id of mappedIds) {
      if (seen.has(id)) duplicates.push(id);
      seen.add(id);
    }
    expect(duplicates).toEqual([]);

    // Không thiếu bất kỳ chủ đề hệ thống nào
    const missing = [...systemIds].filter((id) => !seen.has(id));
    expect(missing).toEqual([]);

    // Không có ID mồ côi (không tồn tại trong dữ liệu)
    const orphan = [...seen].filter((id) => !systemIds.has(id));
    expect(orphan).toEqual([]);
  });

  it('mỗi chương chỉ chứa các chủ đề thuộc đúng band của chương đó', () => {
    const byId = new Map(VOCABULARY_TOPICS.map((t) => [t.id, t]));
    for (const ch of CHAPTERS) {
      expect(ch.title.trim().length).toBeGreaterThan(0);
      expect(ch.topicIds.length).toBeGreaterThan(0);
      for (const id of ch.topicIds) {
        expect(byId.get(id)?.band).toBe(ch.band);
      }
    }
  });

  it('groupTopicsByChapter gom đủ toàn bộ 102 chủ đề ở cả 2 cấp độ, không mất và không trùng', () => {
    const seen = new Set<string>();
    for (const band of BANDS) {
      const groups = groupTopicsByChapter(VOCABULARY_TOPICS, band, new Set());
      const expectedInBand = VOCABULARY_TOPICS.filter((t) => t.band === band);
      const groupedTopics = groups.flatMap((g) => g.topics);

      expect(groupedTopics).toHaveLength(expectedInBand.length);
      for (const tp of groupedTopics) {
        expect(seen.has(tp.id)).toBe(false);
        seen.add(tp.id);
      }
      // Đúng 1 chương được đánh dấu hiện tại
      expect(groups.filter((g) => g.isCurrent)).toHaveLength(1);
    }
    expect(seen.size).toBe(102);
  });

  it('chủ đề mới chưa ánh xạ và bộ từ tự nạp (custom-*) đều vào chương dự phòng, không bị mất', () => {
    const extraSystem = makeTopic('band-0-future-topic', '0-3.0', [makeWord('f-1', 'future')]);
    const customTopic = makeTopic('custom-my-set', '0-3.0', [makeWord('c-1', 'custom')]);
    const list = [...VOCABULARY_TOPICS, extraSystem, customTopic];

    const groups = groupTopicsByChapter(list, '0-3.0', new Set());
    const allIds = groups.flatMap((g) => g.topics.map((t) => t.id));
    expect(allIds.filter((id) => id === 'band-0-future-topic')).toHaveLength(1);
    expect(allIds.filter((id) => id === 'custom-my-set')).toHaveLength(1);
    expect(groups.some((g) => g.title === 'Chủ đề mở rộng')).toBe(true);
    expect(groups.some((g) => g.title === 'Bộ từ của bạn')).toBe(true);
  });
});
