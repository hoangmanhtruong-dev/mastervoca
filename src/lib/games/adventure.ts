import type { GameId } from '@/games/types';
import type { LevelBand, RoundResult, UserStats, VocabWord } from '@/types/vocab';
import { canPlayBridge } from '@/lib/games/bridge';
import { isGridWord } from '@/lib/games/wordGrid';
import { isStackable } from '@/lib/games/letterStack';

/** Bản đồ phiêu lưu: mỗi chủ đề là một đảo gồm 5 chặng, mỗi chặng dùng một mini game. Xong hết chặng thì mở đảo kế tiếp. */

export const STAGES_PER_ISLAND = 5;

export interface Island {
  topicId: string;
  topicName: string;
  band: LevelBand;
  words: VocabWord[];
}

/** Gom từ theo chủ đề hệ thống (giữ thứ tự xuất hiện). Chủ đề tự nạp không nằm trên bản đồ. */
export function buildIslands(words: readonly VocabWord[], band?: LevelBand): Island[] {
  const map = new Map<string, Island>();
  for (const w of words) {
    if (w.topicId.startsWith('custom-')) continue;
    if (band && w.band !== band) continue;
    const island = map.get(w.topicId) ?? { topicId: w.topicId, topicName: w.topicName, band: w.band, words: [] };
    island.words.push(w);
    map.set(w.topicId, island);
  }
  return [...map.values()];
}

interface StageOption {
  game: GameId;
  pro: boolean;
  /** Chủ đề phải đủ dữ liệu cho game này */
  needs?: (words: readonly VocabWord[]) => boolean;
}

/** Mỗi chặng có danh sách game ưu tiên; chọn game đầu tiên dùng được (đủ dữ liệu, đúng gói) */
const PLAN: StageOption[][] = [
  [{ game: 'flip-match', pro: false }],
  [{ game: 'quiz', pro: false }],
  [{ game: 'bridge', pro: true, needs: canPlayBridge }, { game: 'true-false', pro: false }],
  [{ game: 'word-grid', pro: true, needs: (w) => w.filter((x) => isGridWord(x.word)).length >= 8 }, { game: 'balloon-rescue', pro: false }],
  [{ game: 'letter-stack', pro: true, needs: (w) => w.filter((x) => isStackable(x.word)).length >= 4 }, { game: 'falling', pro: false }],
];

export function stageGame(stage: number, words: readonly VocabWord[], isPro: boolean): GameId {
  const options = PLAN[stage] ?? PLAN[0];
  const usable = options.find((o) => (!o.pro || isPro) && (!o.needs || o.needs(words)));
  return (usable ?? options[options.length - 1]).game;
}

/** Số sao của một chặng: 0 nếu thua hoặc không đúng từ nào; 1 khi hoàn thành; 2 khi chính xác từ 70%; 3 từ 90% */
export function starsFor(result: RoundResult): number {
  if (result.gameOver || result.wordsLearned <= 0) return 0;
  if (result.accuracy >= 90) return 3;
  if (result.accuracy >= 70) return 2;
  return 1;
}

export const islandStars = (stats: UserStats, topicId: string): number[] => {
  const arr = stats.adventure?.[topicId]?.stars ?? [];
  return Array.from({ length: STAGES_PER_ISLAND }, (_, i) => arr[i] ?? 0);
};

export const isIslandComplete = (stats: UserStats, topicId: string): boolean => islandStars(stats, topicId).every((s) => s >= 1);

/** Đảo mở khoá tuần tự: đảo đầu luôn mở, các đảo sau mở khi đảo liền trước hoàn thành */
export const isIslandUnlocked = (stats: UserStats, islands: readonly Island[], index: number): boolean =>
  index === 0 || isIslandComplete(stats, islands[index - 1].topicId);

/** Chặng mở khoá tuần tự trong đảo: chặng đầu luôn mở, chặng sau mở khi chặng trước đạt ít nhất 1 sao */
export const isStageUnlocked = (stats: UserStats, topicId: string, stage: number): boolean =>
  stage === 0 || islandStars(stats, topicId)[stage - 1] >= 1;
