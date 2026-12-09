import {
  ARENA_PHASES,
  EXPLORE_PHASES,
  phaseOfIndex,
  weekNumberOf,
  type BossRun,
} from '@/lib/games/weeklyBossArena';
import { getActiveProfileId, getProfiles, OWNER_ID } from '@/lib/core/profiles';
import { readJson, writeJson } from '@/lib/core/store';

// ============================================================================
// 1. 4 Trùm xoay vòng theo tuần ISO (WEEKLY_BOSS_ROSTER)
// ============================================================================

export type BossId = 'ash-dragon' | 'frost-serpent' | 'stone-golem' | 'thunder-phoenix';

export interface BossProfile {
  id: BossId;
  name: string;
  zone: string;
  tagline: string;
  skillName: string;
  skillDesc: string;
  badgeEmoji: string;
  accentColor: string;
  /** Số giây đếm ngược mỗi câu ở chế độ đấu trường */
  timerSec: number;
  /** Hệ số nhân máu tối đa của Trùm */
  hpMult: number;
  /** Lượng giáp hồi khi người chơi sai liên tiếp */
  healAmount: number;
  /** Thưởng thêm tỷ lệ điểm khi đạt chuỗi đúng (vd 0.2 = +20%) */
  streakScoreBonus: number;
  /** Thưởng thêm tỷ lệ sát thương cho câu tự gõ / ghép câu (vd 0.3 = +30%) */
  typingChipsDamageBonus: number;
  /** Tinh thể thưởng thêm mỗi mốc chuỗi x3 / x5 */
  streakCrystalBonus: number;
}

export const WEEKLY_BOSS_ROSTER: readonly BossProfile[] = [
  {
    id: 'ash-dragon',
    name: 'Hắc Long Tro Tàn',
    zone: 'Thung lũng Tro Tàn',
    tagline: 'Rồng cổ đại canh giữ cổng tri thức bằng ngọn lửa tro.',
    skillName: 'Hơi Thở Tro Tàn',
    skillDesc: 'Cân bằng công thủ: 18 giây mỗi câu, hồi 35 giáp khi sai 2 câu liên tiếp.',
    badgeEmoji: '🐉',
    accentColor: '#ef4444',
    timerSec: 18,
    hpMult: 1,
    healAmount: 35,
    streakScoreBonus: 0,
    typingChipsDamageBonus: 0,
    streakCrystalBonus: 0,
  },
  {
    id: 'frost-serpent',
    name: 'Băng Xà Cực Bắc',
    zone: 'Đỉnh Băng Giá',
    tagline: 'Mãnh xà băng giá ép nhịp độ nhanh, thưởng lớn cho chuỗi chuẩn xác.',
    skillName: 'Hàn Băng Tốc Chiến',
    skillDesc: 'Rút đồng hồ còn 15 giây mỗi câu, nhưng chuỗi đúng nhận thêm +20% điểm.',
    badgeEmoji: '🐍',
    accentColor: '#0ea5e9',
    timerSec: 15,
    hpMult: 1,
    healAmount: 35,
    streakScoreBonus: 0.2,
    typingChipsDamageBonus: 0,
    streakCrystalBonus: 0,
  },
  {
    id: 'stone-golem',
    name: 'Thạch Ma Rừng Sâu',
    zone: 'Rừng Cổ Thụ',
    tagline: 'Người đá ngàn năm giáp dày, yếu thế trước đòn tự gõ và ghép câu.',
    skillName: 'Giáp Đá Cổ Đại',
    skillDesc: 'Máu tăng 15% và hồi 50 giáp khi sai liên tiếp; câu tự gõ & ghép câu gây +30% sát thương.',
    badgeEmoji: '🗿',
    accentColor: '#10b981',
    timerSec: 18,
    hpMult: 1.15,
    healAmount: 50,
    streakScoreBonus: 0,
    typingChipsDamageBonus: 0.3,
    streakCrystalBonus: 0,
  },
  {
    id: 'thunder-phoenix',
    name: 'Phượng Hoàng Sấm Sét',
    zone: 'Đỉnh Sấm Sét',
    tagline: 'Thần điểu lôi điện ban thưởng Tinh thể ở từng mốc chuỗi chuẩn xác.',
    skillName: 'Lôi Quang Bội Thu',
    skillDesc: 'Mỗi mốc chuỗi đúng x3 và x5 thưởng ngay +10 Tinh thể.',
    badgeEmoji: '⚡',
    accentColor: '#f59e0b',
    timerSec: 18,
    hpMult: 1,
    healAmount: 35,
    streakScoreBonus: 0,
    typingChipsDamageBonus: 0,
    streakCrystalBonus: 10,
  },
] as const;

const VALID_BOSS_IDS = new Set<string>(WEEKLY_BOSS_ROSTER.map((b) => b.id));

export function isBossId(v: unknown): v is BossId {
  return typeof v === 'string' && VALID_BOSS_IDS.has(v);
}

/** Xoay vòng 4 Trùm theo số tuần ISO (`weekNumberOf(weekKey) % 4`) */
export function bossForWeek(weekKey: string): BossProfile {
  const weekNum = weekNumberOf(weekKey);
  const len = WEEKLY_BOSS_ROSTER.length;
  const idx = ((weekNum % len) + len) % len;
  return WEEKLY_BOSS_ROSTER[idx];
}

/** Tra cứu hồ sơ Trùm theo id; trả về Hắc Long Tro Tàn nếu không khớp */
export function getBossById(id?: string): BossProfile {
  if (!id) return WEEKLY_BOSS_ROSTER[0];
  return WEEKLY_BOSS_ROSTER.find((b) => b.id === id) ?? WEEKLY_BOSS_ROSTER[0];
}

// ============================================================================
// 2. Kinh tế Tinh thể, 3 Vật phẩm trợ chiến & Danh hiệu Trùm
// ============================================================================

export const BOSS_META_STORAGE_KEY = 'mv_weekly_boss_meta_v1';
export const MAX_ITEMS_PER_RUN = 2;

export type BossItemId = 'mirror-5050' | 'frost-clock' | 'rune-shield';

export interface BossItemDef {
  id: BossItemId;
  name: string;
  price: number;
  emoji: string;
  shortDesc: string;
  desc: string;
}

export const BOSS_ITEMS: readonly BossItemDef[] = [
  {
    id: 'mirror-5050',
    name: 'Gương Soi 50/50',
    price: 25,
    emoji: '🪞',
    shortDesc: 'Loại 2 đáp án sai / hé lộ 2 chữ đầu',
    desc: 'Loại 2 đáp án sai ở câu 4 lựa chọn hoặc hé lộ 2 chữ đầu khi tự gõ — giữ nguyên 100 điểm.',
  },
  {
    id: 'frost-clock',
    name: 'Đồng Hồ Băng +10s',
    price: 20,
    emoji: '⏳',
    shortDesc: 'Cộng thêm 10 giây đếm ngược',
    desc: 'Cộng thêm 10 giây đếm ngược cho câu hiện tại — giữ nguyên 100 điểm.',
  },
  {
    id: 'rune-shield',
    name: 'Khiên Cổ Ngữ',
    price: 20,
    emoji: '🛡️',
    shortDesc: 'Chặn 1 lần Trùm hồi giáp',
    desc: 'Chặn 1 lần Trùm hồi giáp khi sai liên tiếp trong trận.',
  },
] as const;

export interface BossTitleDef {
  id: string;
  name: string;
  price: number;
  bossId: BossId;
  emoji: string;
}

export const BOSS_TITLES: readonly BossTitleDef[] = [
  {
    id: 'title-ash-hunter',
    name: 'Thợ Săn Tro Tàn',
    price: 60,
    bossId: 'ash-dragon',
    emoji: '🔥',
  },
  {
    id: 'title-frost-breaker',
    name: 'Kẻ Phá Băng',
    price: 80,
    bossId: 'frost-serpent',
    emoji: '❄️',
  },
  {
    id: 'title-stone-master',
    name: 'Bậc Thầy Thạch Cổ',
    price: 100,
    bossId: 'stone-golem',
    emoji: '🪨',
  },
  {
    id: 'title-thunder-lord',
    name: 'Chúa Tể Sấm Sét',
    price: 120,
    bossId: 'thunder-phoenix',
    emoji: '⚡',
  },
] as const;

export function getBossItem(id: BossItemId): BossItemDef | undefined {
  return BOSS_ITEMS.find((item) => item.id === id);
}

export function getBossTitle(id: string | null | undefined): BossTitleDef | undefined {
  if (!id) return undefined;
  return BOSS_TITLES.find((t) => t.id === id);
}

export interface DefeatedBossRecord {
  wins: number;
  bestScore: number;
  lastWonAt: string;
}

export interface BossMetaStore {
  crystals: number;
  inventory: Record<BossItemId, number>;
  ownedTitles: string[];
  equippedTitle: string | null;
  defeatedBosses: Record<BossId, DefeatedBossRecord>;
  encounteredBosses: BossId[];
}

function createEmptyDefeatedBosses(): Record<BossId, DefeatedBossRecord> {
  return {
    'ash-dragon': { wins: 0, bestScore: 0, lastWonAt: '' },
    'frost-serpent': { wins: 0, bestScore: 0, lastWonAt: '' },
    'stone-golem': { wins: 0, bestScore: 0, lastWonAt: '' },
    'thunder-phoenix': { wins: 0, bestScore: 0, lastWonAt: '' },
  };
}

export function createDefaultBossMetaStore(): BossMetaStore {
  return {
    crystals: 0,
    inventory: {
      'mirror-5050': 0,
      'frost-clock': 0,
      'rune-shield': 0,
    },
    ownedTitles: [],
    equippedTitle: null,
    defeatedBosses: createEmptyDefeatedBosses(),
    encounteredBosses: [],
  };
}

function nonNegInt(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
}

const VALID_TITLE_IDS = new Set<string>(BOSS_TITLES.map((t) => t.id));

function sanitizeBossMetaStore(raw: unknown): BossMetaStore {
  const base = createDefaultBossMetaStore();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Partial<BossMetaStore>;

  const crystals = nonNegInt(obj.crystals);

  const rawInv = (obj.inventory && typeof obj.inventory === 'object'
    ? obj.inventory
    : {}) as Partial<Record<BossItemId, unknown>>;
  const inventory: Record<BossItemId, number> = {
    'mirror-5050': nonNegInt(rawInv['mirror-5050']),
    'frost-clock': nonNegInt(rawInv['frost-clock']),
    'rune-shield': nonNegInt(rawInv['rune-shield']),
  };

  const ownedTitles = Array.isArray(obj.ownedTitles)
    ? Array.from(new Set(obj.ownedTitles.filter((t): t is string => typeof t === 'string' && VALID_TITLE_IDS.has(t))))
    : [];

  const equippedTitle =
    typeof obj.equippedTitle === 'string' && ownedTitles.includes(obj.equippedTitle)
      ? obj.equippedTitle
      : null;

  const defeatedBosses = createEmptyDefeatedBosses();
  const rawDefeated = (obj.defeatedBosses && typeof obj.defeatedBosses === 'object'
    ? obj.defeatedBosses
    : {}) as Partial<Record<BossId, Partial<DefeatedBossRecord>>>;
  for (const boss of WEEKLY_BOSS_ROSTER) {
    const rec = rawDefeated[boss.id];
    if (rec && typeof rec === 'object') {
      defeatedBosses[boss.id] = {
        wins: nonNegInt(rec.wins),
        bestScore: nonNegInt(rec.bestScore),
        lastWonAt: typeof rec.lastWonAt === 'string' ? rec.lastWonAt : '',
      };
    }
  }

  const encounteredSet = new Set<BossId>();
  if (Array.isArray(obj.encounteredBosses)) {
    for (const id of obj.encounteredBosses) {
      if (isBossId(id)) encounteredSet.add(id);
    }
  }
  for (const boss of WEEKLY_BOSS_ROSTER) {
    if (defeatedBosses[boss.id].wins > 0) encounteredSet.add(boss.id);
  }

  return {
    crystals,
    inventory,
    ownedTitles,
    equippedTitle,
    defeatedBosses,
    encounteredBosses: [...encounteredSet],
  };
}

export function loadBossMetaStore(): BossMetaStore {
  return sanitizeBossMetaStore(readJson(BOSS_META_STORAGE_KEY));
}

export function saveBossMetaStore(store: BossMetaStore): void {
  writeJson(BOSS_META_STORAGE_KEY, sanitizeBossMetaStore(store));
}

export function creditBossCrystals(store: BossMetaStore, amount: number): BossMetaStore {
  const delta = nonNegInt(amount);
  if (delta === 0) return store;
  return {
    ...store,
    crystals: store.crystals + delta,
  };
}

export interface BossMetaActionResult<R extends string = string> {
  store: BossMetaStore;
  ok: boolean;
  reason?: R;
}

export function buyBossItem(
  store: BossMetaStore,
  itemId: BossItemId
): BossMetaActionResult<'invalid-item' | 'insufficient-crystals'> {
  const item = getBossItem(itemId);
  if (!item) return { store, ok: false, reason: 'invalid-item' };
  if (store.crystals < item.price) {
    return { store, ok: false, reason: 'insufficient-crystals' };
  }
  return {
    ok: true,
    store: {
      ...store,
      crystals: store.crystals - item.price,
      inventory: {
        ...store.inventory,
        [itemId]: (store.inventory[itemId] ?? 0) + 1,
      },
    },
  };
}

export function consumeBossItem(
  store: BossMetaStore,
  itemId: BossItemId
): BossMetaActionResult<'invalid-item' | 'out-of-stock'> {
  const item = getBossItem(itemId);
  if (!item) return { store, ok: false, reason: 'invalid-item' };
  const current = store.inventory[itemId] ?? 0;
  if (current <= 0) {
    return { store, ok: false, reason: 'out-of-stock' };
  }
  return {
    ok: true,
    store: {
      ...store,
      inventory: {
        ...store.inventory,
        [itemId]: current - 1,
      },
    },
  };
}

export function buyBossTitle(
  store: BossMetaStore,
  titleId: string
): BossMetaActionResult<'invalid-title' | 'already-owned' | 'insufficient-crystals'> {
  const title = getBossTitle(titleId);
  if (!title) return { store, ok: false, reason: 'invalid-title' };
  if (store.ownedTitles.includes(title.id)) {
    return { store, ok: false, reason: 'already-owned' };
  }
  if (store.crystals < title.price) {
    return { store, ok: false, reason: 'insufficient-crystals' };
  }
  return {
    ok: true,
    store: {
      ...store,
      crystals: store.crystals - title.price,
      ownedTitles: [...store.ownedTitles, title.id],
    },
  };
}

export function equipBossTitle(
  store: BossMetaStore,
  titleId: string | null
): BossMetaActionResult<'not-owned'> {
  if (titleId === null) {
    return {
      ok: true,
      store: {
        ...store,
        equippedTitle: null,
      },
    };
  }
  if (!store.ownedTitles.includes(titleId)) {
    return { store, ok: false, reason: 'not-owned' };
  }
  return {
    ok: true,
    store: {
      ...store,
      equippedTitle: titleId,
    },
  };
}

export function recordBossEncounter(store: BossMetaStore, bossId: BossId): BossMetaStore {
  if (!isBossId(bossId) || store.encounteredBosses.includes(bossId)) return store;
  return {
    ...store,
    encounteredBosses: [...store.encounteredBosses, bossId],
  };
}

export function recordBossVictory(
  store: BossMetaStore,
  bossId: BossId,
  score: number,
  wonAt = new Date().toISOString()
): BossMetaStore {
  if (!isBossId(bossId)) return store;
  const prev = store.defeatedBosses[bossId] ?? { wins: 0, bestScore: 0, lastWonAt: '' };
  const cleanScore = nonNegInt(score);
  const encounteredBosses = store.encounteredBosses.includes(bossId)
    ? store.encounteredBosses
    : [...store.encounteredBosses, bossId];
  return {
    ...store,
    encounteredBosses,
    defeatedBosses: {
      ...store.defeatedBosses,
      [bossId]: {
        wins: prev.wins + 1,
        bestScore: Math.max(prev.bestScore, cleanScore),
        lastWonAt: wonAt,
      },
    },
  };
}

/** Tặng 1 vật phẩm ngẫu nhiên khi vượt Checkpoint ở trận dài */
export function grantCheckpointItem(
  store: BossMetaStore,
  rng: () => number = Math.random
): { store: BossMetaStore; item: BossItemDef } {
  const raw = rng();
  const clamped = Number.isFinite(raw) ? Math.min(0.9999999, Math.max(0, raw)) : 0;
  const idx = Math.floor(clamped * BOSS_ITEMS.length);
  const item = BOSS_ITEMS[idx] ?? BOSS_ITEMS[0];
  return {
    item,
    store: {
      ...store,
      inventory: {
        ...store.inventory,
        [item.id]: (store.inventory[item.id] ?? 0) + 1,
      },
    },
  };
}

// ============================================================================
// 3. Phân tích 3 chặng sau trận (analyzeStagePerformance)
// ============================================================================

export interface StagePerformanceItem {
  phase: 0 | 1 | 2;
  name: string;
  skill: string;
  correct: number;
  total: number;
  pct: number;
}

export interface StagePerformanceReport {
  stages: [StagePerformanceItem, StagePerformanceItem, StagePerformanceItem];
  strongestStage: StagePerformanceItem | null;
  weakestStage: StagePerformanceItem | null;
  maxStreak: number;
  coachingTip: string;
}

export function analyzeStagePerformance(
  run: Pick<BossRun, 'deck' | 'answers'>,
  isExplore = false
): StagePerformanceReport {
  const meta = isExplore ? EXPLORE_PHASES : ARENA_PHASES;
  const stages: [StagePerformanceItem, StagePerformanceItem, StagePerformanceItem] = [
    { phase: 0, name: meta[0].name, skill: meta[0].skill, correct: 0, total: 0, pct: 0 },
    { phase: 1, name: meta[1].name, skill: meta[1].skill, correct: 0, total: 0, pct: 0 },
    { phase: 2, name: meta[2].name, skill: meta[2].skill, correct: 0, total: 0, pct: 0 },
  ];

  const totalQuestions = run.deck.length;
  let currentStreak = 0;
  let maxStreak = 0;

  for (let i = 0; i < totalQuestions; i++) {
    const phase = phaseOfIndex(i, totalQuestions);
    stages[phase].total += 1;
    const ans = run.answers[i];
    if (ans?.ok) {
      stages[phase].correct += 1;
      currentStreak += 1;
      if (currentStreak > maxStreak) maxStreak = currentStreak;
    } else {
      currentStreak = 0;
    }
  }

  for (const s of stages) {
    s.pct = s.total > 0 ? Math.round((s.correct / s.total) * 100) : 0;
  }

  const activeStages = stages.filter((s) => s.total > 0);
  if (activeStages.length === 0) {
    return {
      stages,
      strongestStage: null,
      weakestStage: null,
      maxStreak: 0,
      coachingTip: 'Chưa có dữ liệu câu trả lời để phân tích. Hãy hoàn thành trận đấu để xem nhận xét từng chặng nhé!',
    };
  }

  let strongestStage = activeStages[0];
  let weakestStage = activeStages[0];

  for (let i = 1; i < activeStages.length; i++) {
    const cand = activeStages[i];
    if (
      cand.pct > strongestStage.pct ||
      (cand.pct === strongestStage.pct && cand.correct > strongestStage.correct)
    ) {
      strongestStage = cand;
    }
    const candWrong = cand.total - cand.correct;
    const weakWrong = weakestStage.total - weakestStage.correct;
    if (
      cand.pct < weakestStage.pct ||
      (cand.pct === weakestStage.pct && candWrong >= weakWrong)
    ) {
      weakestStage = cand;
    }
  }

  let coachingTip: string;
  if (activeStages.every((s) => s.pct === 100)) {
    coachingTip = `Xuất sắc! Bạn làm chủ trọn vẹn cả 3 chặng (nổi bật ở chặng ${strongestStage.name} – ${strongestStage.skill} đạt 100%), chuỗi dài nhất ${maxStreak} câu đúng liên tiếp.`;
  } else if (strongestStage.pct === weakestStage.pct) {
    coachingTip = `Phong độ ổn định ở cả 3 chặng (${strongestStage.pct}%). Hãy luyện thêm kỹ năng ${weakestStage.skill} ở chặng ${weakestStage.name} để bứt phá điểm số nhé!`;
  } else {
    coachingTip = `Bạn mạnh nhất ở chặng ${strongestStage.name} (${strongestStage.skill}, ${strongestStage.pct}%). Hãy luyện thêm kỹ năng ${weakestStage.skill} ở chặng ${weakestStage.name} (${weakestStage.pct}%) để hạ Trùm nhanh hơn nhé!`;
  }

  return {
    stages,
    strongestStage,
    weakestStage,
    maxStreak,
    coachingTip,
  };
}

// ============================================================================
// 4. BXH Gia đình / Nhiều hồ sơ trên cùng 1 máy (mv_weekly_boss_family_v1)
// ============================================================================

export const BOSS_FAMILY_STORAGE_KEY = 'mv_weekly_boss_family_v1';

export interface FamilyBossRecord {
  profileId: string;
  profileName: string;
  avatar: string;
  bestScore: number;
  wins: number;
  bossId: BossId;
  updatedAt: string;
}

export interface FamilyBossStore {
  byWeek: Record<string, Record<string, FamilyBossRecord>>;
}

export interface FamilyBossLeaderboardEntry extends FamilyBossRecord {
  rank: number;
  isCurrentProfile: boolean;
}

export interface RecordFamilyBossScoreInput {
  weekKey: string;
  score: number;
  bossId: BossId;
  won: boolean;
  profileId?: string;
  profileName?: string;
  avatar?: string;
  updatedAt?: string;
}

function sanitizeFamilyBossStore(raw: unknown): FamilyBossStore {
  if (!raw || typeof raw !== 'object') return { byWeek: {} };
  const obj = raw as Partial<FamilyBossStore>;
  if (!obj.byWeek || typeof obj.byWeek !== 'object') return { byWeek: {} };

  const byWeek: Record<string, Record<string, FamilyBossRecord>> = {};
  for (const [weekKey, weekMap] of Object.entries(obj.byWeek)) {
    if (!weekKey || !weekMap || typeof weekMap !== 'object') continue;
    const cleanWeek: Record<string, FamilyBossRecord> = {};
    for (const [pid, rec] of Object.entries(weekMap)) {
      if (!pid || !rec || typeof rec !== 'object') continue;
      const r = rec as Partial<FamilyBossRecord>;
      cleanWeek[pid] = {
        profileId: typeof r.profileId === 'string' && r.profileId ? r.profileId : pid,
        profileName: typeof r.profileName === 'string' && r.profileName.trim() ? r.profileName.trim() : 'Người chơi',
        avatar: typeof r.avatar === 'string' && r.avatar ? r.avatar : '🦊',
        bestScore: nonNegInt(r.bestScore),
        wins: nonNegInt(r.wins),
        bossId: isBossId(r.bossId) ? r.bossId : 'ash-dragon',
        updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : '',
      };
    }
    byWeek[weekKey] = cleanWeek;
  }
  return { byWeek };
}

export function loadFamilyBossStore(): FamilyBossStore {
  return sanitizeFamilyBossStore(readJson(BOSS_FAMILY_STORAGE_KEY));
}

export function saveFamilyBossStore(store: FamilyBossStore): void {
  writeJson(BOSS_FAMILY_STORAGE_KEY, sanitizeFamilyBossStore(store));
}

/**
 * Ghi nhận điểm Trùm tuần cho hồ sơ gia đình:
 * - Chỉ cập nhật kỷ lục điểm nếu điểm mới cao hơn điểm cũ trong tuần.
 * - Cộng dồn số trận thắng trong tuần.
 */
export function recordFamilyBossScore(input: RecordFamilyBossScoreInput): FamilyBossRecord {
  const profiles = getProfiles();
  const profileId = input.profileId ?? getActiveProfileId() ?? OWNER_ID;
  const matched = profiles.find((p) => p.id === profileId);

  const profileName = input.profileName?.trim() || matched?.name || 'Người chơi chính';
  const avatar = input.avatar || matched?.avatar || '🦊';
  const score = nonNegInt(input.score);
  const bossId = isBossId(input.bossId) ? input.bossId : 'ash-dragon';
  const now = input.updatedAt ?? new Date().toISOString();

  const store = loadFamilyBossStore();
  const weekMap = store.byWeek[input.weekKey] ?? {};
  const prev = weekMap[profileId];

  let nextRecord: FamilyBossRecord;
  if (!prev) {
    nextRecord = {
      profileId,
      profileName,
      avatar,
      bestScore: score,
      wins: input.won ? 1 : 0,
      bossId,
      updatedAt: now,
    };
  } else {
    const isNewBest = score > prev.bestScore;
    nextRecord = {
      profileId,
      profileName,
      avatar,
      bestScore: isNewBest ? score : prev.bestScore,
      wins: prev.wins + (input.won ? 1 : 0),
      bossId: isNewBest ? bossId : prev.bossId,
      updatedAt: isNewBest ? now : prev.updatedAt,
    };
  }

  saveFamilyBossStore({
    byWeek: {
      ...store.byWeek,
      [input.weekKey]: {
        ...weekMap,
        [profileId]: nextRecord,
      },
    },
  });

  return nextRecord;
}

/**
 * Tải BXH Gia đình của tuần ISO:
 * - Xếp theo điểm cao nhất giảm dần (bằng điểm đồng hạng `rank`, ưu tiên nhiều trận thắng hơn).
 * - Gắn cờ `isCurrentProfile` theo hồ sơ đang hoạt động.
 */
export function loadFamilyBossLeaderboard(
  weekKey: string,
  currentProfileId?: string
): FamilyBossLeaderboardEntry[] {
  const store = loadFamilyBossStore();
  const weekMap = store.byWeek[weekKey];
  if (!weekMap) return [];

  const activeId = currentProfileId ?? getActiveProfileId();
  const profileById = new Map(getProfiles().map((p) => [p.id, p]));

  const records = Object.values(weekMap).map((rec) => {
    const live = profileById.get(rec.profileId);
    return live
      ? { ...rec, profileName: live.name, avatar: live.avatar }
      : rec;
  });

  records.sort((a, b) => {
    if (b.bestScore !== a.bestScore) return b.bestScore - a.bestScore;
    if (b.wins !== a.wins) return b.wins - a.wins;
    return a.profileName.localeCompare(b.profileName, 'vi');
  });

  const result: FamilyBossLeaderboardEntry[] = [];
  for (let i = 0; i < records.length; i++) {
    const rec = records[i];
    const prev = result[i - 1];
    const rank = prev && prev.bestScore === rec.bestScore ? prev.rank : i + 1;
    result.push({
      ...rec,
      rank,
      isCurrentProfile: rec.profileId === activeId,
    });
  }

  return result;
}
