import type { LevelBand, Topic, UserStats, VocabWord } from '@/types/vocab';
import { seededRng, shuffle } from '@/lib/core/rng';
import { readJson, writeJson } from '@/lib/core/store';
import type { BiomeTheme } from '@/components/games/adventure/voxelEngine';

export interface AdventureChapterMeta {
  band: LevelBand;
  code: string;
  name: string;
  cefr: string;
  biome: BiomeTheme;
  accent: string;
}

export const ADVENTURE_CHAPTERS: readonly AdventureChapterMeta[] = [
  { band: '0-3.0', code: 'Ch.1', name: 'Đảo Mẫu giáo – Lớp 2', cefr: '0–3.0', biome: 'dawn', accent: '#10B981' },
  { band: '3.5-5.0', code: 'Ch.2', name: 'Đảo Tiểu học Lớp 3–5', cefr: '3.5–4.5', biome: 'mist', accent: '#14B8A6' },
];

export type MapNodeKind = 'stage' | 'chest' | 'boss';
export type MapNodeStatus = 'done' | 'active' | 'locked';

export interface VoxelMapNode {
  id: string;
  index: number;
  kind: MapNodeKind;
  status: MapNodeStatus;
  stars: 0 | 1 | 2 | 3;
  title: string;
  subtitle: string;
  topic?: Topic;
  rewardXp: number;
  rewardGems: number;
  /** Toạ độ % (x, y) đặt node trên bản đồ 840x600 */
  xPct: number;
  yPct: number;
}

export interface VoxelBattleQuestion {
  wordId: string;
  word: string;
  ipa: string;
  meaning: string;
  example: string;
  options: string[];
  correctIndex: number;
}

export interface AdventureVoxelStore {
  gems: number;
  openedChests: string[];
  boosters: { fifty: number; shield: number; x2: number };
  /** Sao từng node (0..3) */
  nodeStars: Record<string, number>;
}

const STORE_KEY = 'mv_leximap_voxel_v1';

const DEFAULT_STORE: AdventureVoxelStore = {
  gems: 240,
  openedChests: [],
  boosters: { fifty: 3, shield: 2, x2: 3 },
  nodeStars: {},
};

export function loadAdventureStore(): AdventureVoxelStore {
  const raw = readJson(STORE_KEY) as Partial<AdventureVoxelStore> | null;
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_STORE, boosters: { ...DEFAULT_STORE.boosters }, openedChests: [], nodeStars: {} };
  return {
    gems: typeof raw.gems === 'number' ? raw.gems : DEFAULT_STORE.gems,
    openedChests: Array.isArray(raw.openedChests) ? raw.openedChests : [],
    boosters: {
      fifty: typeof raw.boosters?.fifty === 'number' ? raw.boosters.fifty : 3,
      shield: typeof raw.boosters?.shield === 'number' ? raw.boosters.shield : 2,
      x2: typeof raw.boosters?.x2 === 'number' ? raw.boosters.x2 : 3,
    },
    nodeStars: raw.nodeStars && typeof raw.nodeStars === 'object' ? raw.nodeStars : {},
  };
}

export function saveAdventureStore(store: AdventureVoxelStore) {
  writeJson(STORE_KEY, store);
}

/** 8 vị trí đẹp mắt trên bản đồ isometric 840×600 (từ Đảo 1 -> Đảo 2 -> Rương -> Đảo 3 -> ... -> Boss) */
const NODE_POSITIONS: readonly { x: number; y: number }[] = [
  { x: 18, y: 24 },
  { x: 37, y: 19 },
  { x: 52, y: 31 }, // Rương báu
  { x: 67, y: 44 },
  { x: 53, y: 56 },
  { x: 35, y: 69 },
  { x: 52, y: 78 },
  { x: 74, y: 76 }, // Cổng Boss
];

/**
 * Chia danh sách chủ đề thật của 1 cấp độ thành từng trang 6 chủ đề + 1 Rương báu + 1 Cổng Boss = 8 đảo Voxel.
 */
export function buildVoxelStageNodes(
  bandTopics: readonly Topic[],
  band: LevelBand,
  pageIndex: number,
  stats: UserStats,
  store: AdventureVoxelStore
): { nodes: VoxelMapNode[]; totalPages: number } {
  const perPage = 6;
  const totalPages = Math.max(1, Math.ceil(bandTopics.length / perPage));
  const safePage = Math.max(0, Math.min(totalPages - 1, pageIndex));
  const slice = bandTopics.slice(safePage * perPage, safePage * perPage + perPage);
  const completedSet = new Set(stats.completedWordIds);

  const stageStarsFor = (tp: Topic): 0 | 1 | 2 | 3 => {
    const saved = store.nodeStars[tp.id] ?? 0;
    const advEntry = stats.adventure?.[tp.id];
    const fromAdv = advEntry?.stars?.length ? Math.min(3, Math.max(0, ...advEntry.stars)) : 0;
    const learnedRatio = tp.words.length > 0 ? tp.words.filter((w) => completedSet.has(w.id)).length / tp.words.length : 0;
    const fromLearned = learnedRatio >= 0.9 ? 3 : learnedRatio >= 0.5 ? 2 : learnedRatio > 0 ? 1 : 0;
    return Math.max(saved, fromAdv, fromLearned) as 0 | 1 | 2 | 3;
  };

  const nodes: VoxelMapNode[] = [];
  let prevDone = true;

  // 2 đảo đầu
  const addTopicNode = (tp: Topic | undefined, slot: number) => {
    if (!tp) return;
    const stars = stageStarsFor(tp);
    const done = stars > 0;
    const status: MapNodeStatus = done ? 'done' : prevDone ? 'active' : 'locked';
    nodes.push({
      id: tp.id,
      index: nodes.length,
      kind: 'stage',
      status,
      stars,
      title: tp.title,
      subtitle: tp.titleVi,
      topic: tp,
      rewardXp: 80 + slot * 15,
      rewardGems: 15 + slot * 3,
      xPct: NODE_POSITIONS[slot].x,
      yPct: NODE_POSITIONS[slot].y,
    });
    prevDone = done;
  };

  addTopicNode(slice[0], 0);
  addTopicNode(slice[1], 1);

  // Node 2: Rương báu giữa chặng
  const chestId = `chest-${band}-${safePage}`;
  const chestOpened = store.openedChests.includes(chestId);
  nodes.push({
    id: chestId,
    index: nodes.length,
    kind: 'chest',
    status: chestOpened ? 'done' : prevDone ? 'active' : 'locked',
    stars: chestOpened ? 3 : 0,
    title: `Rương Báu Chặng ${safePage + 1}`,
    subtitle: '+50 Đá quý · +1 Khiên Bảo Vệ',
    rewardXp: 50,
    rewardGems: 50,
    xPct: NODE_POSITIONS[2].x,
    yPct: NODE_POSITIONS[2].y,
  });

  // 4 đảo tiếp theo
  addTopicNode(slice[2], 3);
  addTopicNode(slice[3], 4);
  addTopicNode(slice[4], 5);
  addTopicNode(slice[5], 6);

  // Node cuối: Cổng Boss tổng hợp từ của cả chặng
  const bossId = `boss-${band}-${safePage}`;
  const bossStars = (store.nodeStars[bossId] ?? 0) as 0 | 1 | 2 | 3;
  const bossWords = slice.flatMap((t) => t.words);
  const bossTopic: Topic | undefined =
    bossWords.length > 0
      ? {
          id: bossId,
          band,
          title: `BOSS: Rồng Chặng ${safePage + 1}`,
          titleVi: `Tổng ôn ${slice.length} chủ đề vừa qua`,
          description: '',
          icon: 'Flame',
          words: bossWords,
        }
      : undefined;

  nodes.push({
    id: bossId,
    index: nodes.length,
    kind: 'boss',
    status: bossStars > 0 ? 'done' : prevDone ? 'active' : 'locked',
    stars: bossStars,
    title: `BOSS: Rồng Chặng ${safePage + 1}`,
    subtitle: 'Vượt qua Rồng Voxel để mở chặng kế tiếp',
    topic: bossTopic,
    rewardXp: 250,
    rewardGems: 40,
    xPct: NODE_POSITIONS[7].x,
    yPct: NODE_POSITIONS[7].y,
  });

  return { nodes, totalPages };
}

/** Tạo bộ 6 câu hỏi từ vựng thật cho Đấu trường 3D Pixel Voxel */
export function buildVoxelBattleQuestions(
  topicWords: readonly VocabWord[],
  allWords: readonly VocabWord[],
  count = 6,
  seed = Date.now(),
  meaningOf: (w: VocabWord) => string = (w) => w.vietnamese
): VoxelBattleQuestion[] {
  const rng = seededRng(`voxel-battle:${seed}`);
  const pool = topicWords.length > 0 ? topicWords : allWords;
  const chosen = shuffle([...pool], rng).slice(0, Math.min(count, pool.length));

  return chosen.map((w) => {
    const correctMeaning = meaningOf(w);
    const distractors = shuffle(
      allWords.filter((o) => o.id !== w.id && meaningOf(o) !== correctMeaning),
      rng
    )
      .slice(0, 3)
      .map((o) => meaningOf(o));
    const options = shuffle([correctMeaning, ...distractors], rng);
    return {
      wordId: w.id,
      word: w.word,
      ipa: w.ipa ?? '',
      meaning: correctMeaning,
      example: w.example ?? '',
      options,
      correctIndex: options.indexOf(correctMeaning),
    };
  });
}
