import type { SrsEntry, UserStats, VocabWord } from '@/types/vocab';
import { dayNumber } from '@/lib/core/dates';

/**
 * Vườn từ vựng = ôn tập ngắt quãng được vẽ thành hình.
 * Mỗi từ đã học là một cây: hộp Leitner 1..5 quyết định độ lớn; quá hạn ôn thì khát nước, quá lâu thì héo.
 */
export type PlantState = 'healthy' | 'thirsty' | 'wilted';

export const WILT_AFTER_DAYS = 3;

export function plantState(entry: Pick<SrsEntry, 'due'>, today: string): PlantState {
  const overdue = dayNumber(today) - dayNumber(entry.due);
  if (overdue < 0) return 'healthy';
  return overdue < WILT_AFTER_DAYS ? 'thirsty' : 'wilted';
}

export interface Plant {
  word: VocabWord;
  /** 1..5 */
  box: number;
  state: PlantState;
  overdueDays: number;
}

const URGENCY: Record<PlantState, number> = { wilted: 0, thirsty: 1, healthy: 2 };

/** Danh sách cây, xếp cây cần chăm trước (héo nhất lên đầu), cây khoẻ xếp theo độ lớn giảm dần */
export function buildGarden(stats: UserStats, words: readonly VocabWord[], today: string): Plant[] {
  const srs = stats.srs ?? {};
  const plants: Plant[] = [];
  for (const word of words) {
    const e = srs[word.id];
    if (!e || e.box < 1) continue;
    plants.push({
      word,
      box: Math.min(5, e.box),
      state: plantState(e, today),
      overdueDays: Math.max(0, dayNumber(today) - dayNumber(e.due)),
    });
  }
  return plants.sort(
    (a, b) =>
      URGENCY[a.state] - URGENCY[b.state] ||
      (a.state === 'healthy' ? b.box - a.box : b.overdueDays - a.overdueDays) ||
      (a.word.word < b.word.word ? -1 : 1)
  );
}

export interface GardenSummary {
  total: number;
  healthy: number;
  thirsty: number;
  wilted: number;
  /** Số cây đã ở hộp 5 (trưởng thành) */
  mature: number;
}

export interface GardenStats extends GardenSummary {
  /** Tỉ lệ cây khoẻ trong vườn (0..100) */
  healthRate: number;
  /** Độ lớn trung bình (hộp Leitner 1..5, làm tròn 1 chữ số thập phân) */
  avgBox: number;
}

/** Tỉ lệ cây khoẻ (%) trên tổng số cây trong vườn (0..100). Vườn trống = 0 */
export function gardenHealthRate(plants: readonly Pick<Plant, 'state'>[]): number {
  if (plants.length === 0) return 0;
  const healthyCount = plants.filter((p) => p.state === 'healthy').length;
  return Math.round((healthyCount / plants.length) * 100);
}

/** Độ lớn trung bình của cây trong vườn (hộp 1..5, làm tròn 1 chữ số thập phân). Vườn trống = 0 */
export function gardenAverageBox(plants: readonly Pick<Plant, 'box'>[]): number {
  if (plants.length === 0) return 0;
  const sum = plants.reduce((acc, p) => acc + p.box, 0);
  return Math.round((sum / plants.length) * 10) / 10;
}

export interface GardenSessionSummary {
  correct: number;
  wrong: number;
  total: number;
}

/** Thống kê số cây đã tưới đúng/sai trong phiên hiện tại */
export function summarizeGardenSession(history: readonly { ok: boolean }[]): GardenSessionSummary {
  let correct = 0;
  let wrong = 0;
  for (const item of history) {
    if (item.ok) correct += 1;
    else wrong += 1;
  }
  return { correct, wrong, total: correct + wrong };
}

export type GardenFilter = 'all' | 'needCare' | 'healthy';

/** Bộ lọc nhanh theo trạng thái (chỉ lọc hiển thị) */
export function filterPlants(plants: readonly Plant[], filter: GardenFilter): Plant[] {
  if (filter === 'needCare') {
    return plants.filter((p) => p.state !== 'healthy');
  }
  if (filter === 'healthy') {
    return plants.filter((p) => p.state === 'healthy');
  }
  return [...plants];
}

export function gardenSummary(plants: readonly Plant[]): GardenSummary {
  const s: GardenSummary = {
    total: plants.length,
    healthy: 0,
    thirsty: 0,
    wilted: 0,
    mature: 0,
  };
  for (const p of plants) {
    s[p.state] += 1;
    if (p.box >= 5) s.mature += 1;
  }
  return s;
}

/** Chỉ số đầy đủ của vườn (bao gồm tỉ lệ khoẻ và hộp trung bình) cho component/widget */
export function gardenStats(plants: readonly Plant[]): GardenStats {
  const base = gardenSummary(plants);
  return {
    ...base,
    healthRate: gardenHealthRate(plants),
    avgBox: gardenAverageBox(plants),
  };
}
