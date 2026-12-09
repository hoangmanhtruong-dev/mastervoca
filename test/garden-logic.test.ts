import { describe, expect, it } from 'vitest';
import {
  buildGarden,
  filterPlants,
  gardenAverageBox,
  gardenHealthRate,
  gardenStats,
  gardenSummary,
  plantState,
  summarizeGardenSession,
  WILT_AFTER_DAYS,
  type Plant,
} from '@/lib/games/garden';
import type { UserStats, VocabWord } from '@/types/vocab';
import { addDays } from '@/lib/core/dates';
import { emptyStats, makeWord } from './helpers';

const TODAY = '2026-03-10';

describe('Logic Vườn từ vựng (garden.ts)', () => {
  describe('plantState', () => {
    it('chưa đến hạn ôn thì khoẻ mạnh', () => {
      expect(plantState({ due: addDays(TODAY, 1) }, TODAY)).toBe('healthy');
      expect(plantState({ due: addDays(TODAY, 5) }, TODAY)).toBe('healthy');
    });

    it('đến hạn hôm nay hoặc quá hạn dưới WILT_AFTER_DAYS thì khát nước', () => {
      expect(plantState({ due: TODAY }, TODAY)).toBe('thirsty');
      expect(plantState({ due: addDays(TODAY, -1) }, TODAY)).toBe('thirsty');
      expect(plantState({ due: addDays(TODAY, -(WILT_AFTER_DAYS - 1)) }, TODAY)).toBe('thirsty');
    });

    it('quá hạn từ WILT_AFTER_DAYS trở lên thì héo', () => {
      expect(plantState({ due: addDays(TODAY, -WILT_AFTER_DAYS) }, TODAY)).toBe('wilted');
      expect(plantState({ due: addDays(TODAY, -10) }, TODAY)).toBe('wilted');
    });
  });

  describe('buildGarden', () => {
    const words: VocabWord[] = [
      makeWord('w1', 'apple'),
      makeWord('w2', 'banana'),
      makeWord('w3', 'cat'),
      makeWord('w4', 'dog'),
    ];

    it('bỏ qua từ chưa học hoặc box < 1; giới hạn box tối đa là 5', () => {
      const stats: UserStats = emptyStats({
        srs: {
          w1: { box: 0, due: TODAY, wrong: 0, seen: 1 },
          w2: { box: 6, due: addDays(TODAY, 2), wrong: 0, seen: 5 },
        },
      });
      const plants = buildGarden(stats, words, TODAY);
      expect(plants).toHaveLength(1);
      expect(plants[0].word.id).toBe('w2');
      expect(plants[0].box).toBe(5);
      expect(plants[0].state).toBe('healthy');
    });

    it('sắp xếp: héo -> khát -> khoẻ; khoẻ xếp theo độ lớn giảm dần; khát/héo xếp theo trễ giảm dần', () => {
      const stats: UserStats = emptyStats({
        srs: {
          w1: { box: 2, due: addDays(TODAY, -1), wrong: 0, seen: 2 }, // khát, trễ 1 ngày
          w2: { box: 3, due: addDays(TODAY, -5), wrong: 0, seen: 3 }, // héo, trễ 5 ngày
          w3: { box: 1, due: addDays(TODAY, 5), wrong: 0, seen: 1 }, // khoẻ, box 1
          w4: { box: 4, due: addDays(TODAY, 2), wrong: 0, seen: 4 }, // khoẻ, box 4
        },
      });
      const plants = buildGarden(stats, words, TODAY);
      expect(plants.map((p) => p.word.id)).toEqual(['w2', 'w1', 'w4', 'w3']);
    });
  });

  describe('gardenHealthRate (tỉ lệ khoẻ)', () => {
    it('vườn trống trả về 0%', () => {
      expect(gardenHealthRate([])).toBe(0);
    });

    it('tất cả cây khoẻ trả về 100%', () => {
      const plants: Pick<Plant, 'state'>[] = [
        { state: 'healthy' },
        { state: 'healthy' },
      ];
      expect(gardenHealthRate(plants)).toBe(100);
    });

    it('tính đúng tỉ lệ làm tròn khi có cây khát/héo', () => {
      const plants: Pick<Plant, 'state'>[] = [
        { state: 'healthy' },
        { state: 'thirsty' },
        { state: 'wilted' },
      ];
      // 1/3 = 33.33% -> 33%
      expect(gardenHealthRate(plants)).toBe(33);

      const half: Pick<Plant, 'state'>[] = [
        { state: 'healthy' },
        { state: 'thirsty' },
      ];
      expect(gardenHealthRate(half)).toBe(50);
    });
  });

  describe('gardenAverageBox (hộp Leitner trung bình)', () => {
    it('vườn trống trả về 0', () => {
      expect(gardenAverageBox([])).toBe(0);
    });

    it('tính trung bình và làm tròn 1 chữ số thập phân', () => {
      const plants: Pick<Plant, 'box'>[] = [{ box: 1 }, { box: 2 }];
      expect(gardenAverageBox(plants)).toBe(1.5);

      const plants2: Pick<Plant, 'box'>[] = [{ box: 3 }, { box: 3 }, { box: 4 }];
      // 10 / 3 = 3.333 -> 3.3
      expect(gardenAverageBox(plants2)).toBe(3.3);

      const plants3: Pick<Plant, 'box'>[] = [{ box: 2 }, { box: 5 }];
      // 7 / 2 = 3.5
      expect(gardenAverageBox(plants3)).toBe(3.5);
    });
  });

  describe('summarizeGardenSession (thống kê phiên)', () => {
    it('phiên chưa tưới cây nào trả về 0', () => {
      expect(summarizeGardenSession([])).toEqual({ correct: 0, wrong: 0, total: 0 });
    });

    it('tính đúng số cây đúng, sai và tổng cộng', () => {
      const history = [{ ok: true }, { ok: false }, { ok: true }, { ok: true }];
      expect(summarizeGardenSession(history)).toEqual({ correct: 3, wrong: 1, total: 4 });
    });
  });

  describe('filterPlants (bộ lọc hiển thị)', () => {
    const plants: Plant[] = [
      { word: makeWord('w1', 'w1'), box: 3, state: 'healthy', overdueDays: 0 },
      { word: makeWord('w2', 'w2'), box: 2, state: 'thirsty', overdueDays: 1 },
      { word: makeWord('w3', 'w3'), box: 1, state: 'wilted', overdueDays: 4 },
      { word: makeWord('w4', 'w4'), box: 5, state: 'healthy', overdueDays: 0 },
    ];

    it('lọc all trả về đầy đủ', () => {
      expect(filterPlants(plants, 'all')).toHaveLength(4);
    });

    it('lọc needCare chỉ lấy khát nước và héo', () => {
      const res = filterPlants(plants, 'needCare');
      expect(res.map((p) => p.word.id)).toEqual(['w2', 'w3']);
    });

    it('lọc healthy chỉ lấy cây khoẻ mạnh', () => {
      const res = filterPlants(plants, 'healthy');
      expect(res.map((p) => p.word.id)).toEqual(['w1', 'w4']);
    });
  });

  describe('gardenSummary (tổng kết vườn - hợp đồng cũ)', () => {
    it('vườn trống trả về các chỉ số 0', () => {
      expect(gardenSummary([])).toEqual({
        total: 0,
        healthy: 0,
        thirsty: 0,
        wilted: 0,
        mature: 0,
      });
    });

    it('tổng kết chính xác số lượng từng trạng thái và cây trưởng thành', () => {
      const plants: Plant[] = [
        { word: makeWord('w1', 'w1'), box: 5, state: 'healthy', overdueDays: 0 },
        { word: makeWord('w2', 'w2'), box: 4, state: 'healthy', overdueDays: 0 },
        { word: makeWord('w3', 'w3'), box: 2, state: 'thirsty', overdueDays: 1 },
        { word: makeWord('w4', 'w4'), box: 1, state: 'wilted', overdueDays: 4 },
      ];
      const s = gardenSummary(plants);
      expect(s).toEqual({
        total: 4,
        healthy: 2,
        thirsty: 1,
        wilted: 1,
        mature: 1,
      });
    });
  });

  describe('gardenStats (chỉ số mở rộng cho component)', () => {
    it('vườn trống trả về các chỉ số 0 bao gồm healthRate và avgBox', () => {
      expect(gardenStats([])).toEqual({
        total: 0,
        healthy: 0,
        thirsty: 0,
        wilted: 0,
        mature: 0,
        healthRate: 0,
        avgBox: 0,
      });
    });

    it('tổng kết chính xác cả số lượng từng trạng thái, cây trưởng thành, tỉ lệ và avgBox', () => {
      const plants: Plant[] = [
        { word: makeWord('w1', 'w1'), box: 5, state: 'healthy', overdueDays: 0 },
        { word: makeWord('w2', 'w2'), box: 4, state: 'healthy', overdueDays: 0 },
        { word: makeWord('w3', 'w3'), box: 2, state: 'thirsty', overdueDays: 1 },
        { word: makeWord('w4', 'w4'), box: 1, state: 'wilted', overdueDays: 4 },
      ];
      const s = gardenStats(plants);
      expect(s.total).toBe(4);
      expect(s.healthy).toBe(2);
      expect(s.thirsty).toBe(1);
      expect(s.wilted).toBe(1);
      expect(s.mature).toBe(1);
      expect(s.healthRate).toBe(50);
      expect(s.avgBox).toBe(3); // (5+4+2+1)/4 = 3.0
    });
  });
});
