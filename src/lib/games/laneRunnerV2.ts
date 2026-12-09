import { KIDS_TOPICS, type KidsWord } from '@/data/kidsData';
import { KIDS_IMAGES } from '@/data/kidsImages';
import type { PixelArenaAgeGroup } from '@/lib/games/pixelArenaMeta';
import type { UserStats, VocabWord } from '@/types/vocab';

export type LaneRaceMode = 'grand-prix-1500' | 'endless' | 'hard-words';

export type LaneGateType =
  | 'listen-picture'
  | 'lane-choice'
  | 'phonics-gate'
  | 'cloze-gate'
  | 'tf-split'
  | 'turbo-scramble'
  | 'checkpoint-sprint';

export type LanePowerupId = 'nitro' | 'shield' | 'magnet' | 'brake';

export type CarUpgradeId =
  | 'turbo-engine'
  | 'grip-tires'
  | 'shock-bumper'
  | 'mega-nitro'
  | 'headlights'
  | 'gold-chassis';

export type CarUpgradeRarity = 'common' | 'rare' | 'epic';

export interface LaneOptionV2 {
  id: string;
  word: string;
  meaning: string;
  label: string;
  sublabel?: string;
  emoji?: string;
  slug?: string;
  imageUrl?: string | null;
}

export interface LaneScrambleTile {
  id: string;
  char: string;
}

export interface LaneCheckpointPrompt {
  id: string;
  wordId: string;
  word: string;
  meaning: string;
  emoji: string;
  slug?: string;
  imageUrl: string | null;
  promptType: 'lane-choice' | 'phonics-gate' | 'tf-split';
  promptText: string;
  laneCount: 2 | 3;
  options: LaneOptionV2[];
  correctLane: number;
  maskedWord?: string;
  missingLetter?: string;
  tfShownMeaning?: string;
  tfIsMatch?: boolean;
}

export interface LaneGateV2 {
  id: string;
  type: LaneGateType;
  wordId: string;
  word: string;
  meaning: string;
  ipa?: string;
  emoji: string;
  slug?: string;
  imageUrl: string | null;
  /** Tương thích với hợp đồng UI/test hiện có (kids-audio | meaning | listen) */
  promptMode: 'kids-audio' | 'meaning' | 'listen';
  promptTitle: string;
  promptText: string;
  laneCount: 2 | 3;
  options: LaneOptionV2[];
  correctLane: number;
  autoSpeak: boolean;
  // Phonics-gate
  maskedWord?: string;
  missingIndex?: number;
  missingLetter?: string;
  // Cloze-gate
  clozeSentence?: string;
  clozeSentenceVi?: string;
  // TF-split
  tfShownMeaning?: string;
  tfIsMatch?: boolean;
  // Turbo-scramble
  scrambleAnswer?: string;
  scrambleTiles?: LaneScrambleTile[];
  // Checkpoint-sprint (3 câu tốc độ tại mỗi mốc 500m)
  checkpointPrompts?: LaneCheckpointPrompt[];
}

export interface LanePowerupDef {
  id: LanePowerupId;
  name: string;
  icon: string;
  cost: number;
  hotkey: string;
  shortDesc: string;
  desc: string;
}

export interface LanePowerupContext {
  hasActiveShield?: boolean;
  nitroActive?: boolean;
  brakeActive?: boolean;
  magnetActive?: boolean;
  laneCount?: number;
  isCheckpoint?: boolean;
  isPaused?: boolean;
  phase?: 'approach' | 'feedback' | 'pit-stop' | 'checkpoint';
}

export interface CarUpgradeDef {
  id: CarUpgradeId;
  name: string;
  icon: string;
  rarity: CarUpgradeRarity;
  shortDesc: string;
  desc: string;
}

export interface CarUpgradeModifiers {
  distanceMult: number;
  scoreMult: number;
  travelTimeMult: number;
  bonusMaxLives: number;
  autoShieldAtCheckpoint: boolean;
  energyGainMult: number;
  nitroCostMult: number;
  freeHintPerGate: boolean;
  dodgeChance: number;
}

export interface BuildLaneGateV2Params {
  words: readonly VocabWord[];
  ageGroup: PixelArenaAgeGroup;
  gateIndex: number;
  targetWord?: VocabWord;
  type?: LaneGateType;
  lastType?: LaneGateType | null;
  varietyEnabled?: boolean;
  getMeaning?: (word: VocabWord) => string;
  rng?: () => number;
}

export interface BuildCheckpointSprintParams {
  words: readonly VocabWord[];
  ageGroup: PixelArenaAgeGroup;
  checkpointIndex?: number;
  count?: number;
  getMeaning?: (word: VocabWord) => string;
  rng?: () => number;
}

interface InternalWordEntry {
  id: string;
  word: string;
  meaning: string;
  ipa?: string;
  example?: string;
  exampleVi?: string;
  emoji: string;
  slug?: string;
  imageUrl: string | null;
}

const ALL_KIDS_WORDS: readonly KidsWord[] = KIDS_TOPICS.flatMap((topic) => topic.words);
const KIDS_BY_WORD = new Map<string, KidsWord>(
  ALL_KIDS_WORDS.map((kw) => [kw.word.trim().toLowerCase(), kw])
);

const VOWELS = ['a', 'e', 'i', 'o', 'u'] as const;
const CONSONANTS = [
  'b', 'c', 'd', 'f', 'g', 'h', 'k', 'l', 'm', 'n', 'p', 'r', 's', 't', 'v', 'w', 'y',
] as const;

const AGE_0_ROTATION: readonly LaneGateType[] = ['phonics-gate', 'listen-picture'];
const AGE_1_ROTATION: readonly LaneGateType[] = [
  'listen-picture',
  'phonics-gate',
  'tf-split',
  'cloze-gate',
  'turbo-scramble',
];
const AGE_2_ROTATION: readonly LaneGateType[] = [
  'phonics-gate',
  'cloze-gate',
  'tf-split',
  'turbo-scramble',
];

export const LANE_POWERUPS: readonly LanePowerupDef[] = [
  {
    id: 'nitro',
    name: 'Nitro X2',
    icon: '🔥',
    cost: 50,
    hotkey: '1',
    shortDesc: 'x2 Quãng đường & Điểm',
    desc: 'Bứt tốc bùng nổ: nhân đôi quãng đường và điểm số ở cổng hiện tại.',
  },
  {
    id: 'shield',
    name: 'Khiên Năng Lượng',
    icon: '🛡️',
    cost: 40,
    hotkey: '2',
    shortDesc: 'Chặn 1 lần va chạm',
    desc: 'Tạo lớp khiên bảo vệ, hấp thụ 1 lần chọn sai làn mà không mất Tim.',
  },
  {
    id: 'magnet',
    name: 'Nam Châm Hút Làn',
    icon: '🧲',
    cost: 35,
    hotkey: '3',
    shortDesc: 'Loại 1 làn sai',
    desc: 'Khóa bỏ 1 làn sai và phát sáng định hướng làn đúng.',
  },
  {
    id: 'brake',
    name: 'Phanh Thời Gian',
    icon: '⏱️',
    cost: 30,
    hotkey: '4',
    shortDesc: 'Làm chậm cổng +45%',
    desc: 'Kéo dài thời gian cổng lao tới thêm 45% để đọc kỹ đáp án.',
  },
] as const;

export const LANE_POWERUP_BY_ID: Record<LanePowerupId, LanePowerupDef> = Object.fromEntries(
  LANE_POWERUPS.map((p) => [p.id, p])
) as Record<LanePowerupId, LanePowerupDef>;

export const CAR_UPGRADES: readonly CarUpgradeDef[] = [
  {
    id: 'turbo-engine',
    name: 'Động Cơ Turbo',
    icon: '🚀',
    rarity: 'common',
    shortDesc: '+20% quãng đường & +15% điểm',
    desc: 'Tăng công suất xe đua, cộng thêm 20% mét đường và 15% điểm mỗi cổng vượt qua.',
  },
  {
    id: 'grip-tires',
    name: 'Lốp Bám Đường',
    icon: '🛞',
    rarity: 'common',
    shortDesc: '+20% thời gian tiếp cận cổng',
    desc: 'Bám đường vững vàng, giúp cổng lao tới chậm hơn 20% để xử lý chính xác.',
  },
  {
    id: 'shock-bumper',
    name: 'Cản Chống Sốc',
    icon: '🛡️',
    rarity: 'rare',
    shortDesc: '+1 Tim tối đa & tự bật Khiên mỗi 500m',
    desc: 'Mở rộng giới hạn sinh lực thêm 1 Tim và tự kích hoạt 1 Khiên ở mỗi Checkpoint 500m.',
  },
  {
    id: 'mega-nitro',
    name: 'Bình Nitro Kép',
    icon: '⚡',
    rarity: 'rare',
    shortDesc: '+40% nạp năng lượng & -20% giá Nitro',
    desc: 'Sạc năng lượng nhanh hơn 40% mỗi câu đúng và giảm 20% chi phí kích hoạt Nitro.',
  },
  {
    id: 'headlights',
    name: 'Đèn Pha Quét Cổng',
    icon: '💡',
    rarity: 'common',
    shortDesc: 'Miễn phí 1 Gợi ý mỗi cổng',
    desc: 'Chiếu sáng nghĩa gợi ý miễn phí ở các cổng nghe ẩn chữ mà không bị trừ điểm.',
  },
  {
    id: 'gold-chassis',
    name: 'Khung Xe Vàng',
    icon: '👑',
    rarity: 'epic',
    shortDesc: '+35% tổng điểm & 25% né mất Tim',
    desc: 'Khung hợp kim hoàng gia tăng 35% điểm tổng và cho 25% cơ hội né mất Tim khi va chạm.',
  },
] as const;

export const CAR_UPGRADE_BY_ID: Record<CarUpgradeId, CarUpgradeDef> = Object.fromEntries(
  CAR_UPGRADES.map((u) => [u.id, u])
) as Record<CarUpgradeId, CarUpgradeDef>;

function normalizeSlugKey(value?: string): string {
  if (!value) return '';
  return value.trim().toLowerCase().replace(/\s+/g, '-');
}

/**
 * Tra cứu URL ảnh minh họa `.svg` từ bảng `KIDS_IMAGES` theo slug hoặc từ tiếng Anh.
 * Trả về `null` nếu không có ảnh phù hợp.
 */
export function resolveKidsImageUrl(slug?: string, word?: string): string | null {
  const slugKey = normalizeSlugKey(slug);
  if (slugKey && KIDS_IMAGES[slugKey]) {
    return KIDS_IMAGES[slugKey];
  }

  const wordKey = normalizeSlugKey(word);
  if (wordKey && KIDS_IMAGES[wordKey]) {
    return KIDS_IMAGES[wordKey];
  }

  if (word) {
    const matched = KIDS_BY_WORD.get(word.trim().toLowerCase());
    if (matched) {
      const matchedKey = normalizeSlugKey(matched.slug);
      if (matchedKey && KIDS_IMAGES[matchedKey]) {
        return KIDS_IMAGES[matchedKey];
      }
    }
  }

  return null;
}

function shuffleWithRng<T>(items: readonly T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function fallbackEmojiForVocab(word: VocabWord): string {
  const matched = KIDS_BY_WORD.get(word.word.trim().toLowerCase());
  if (matched) return matched.emoji;
  const topic = (word.topicId || '').toLowerCase();
  if (topic.includes('animal') || topic.includes('pet')) return '🐾';
  if (topic.includes('food') || topic.includes('fruit') || topic.includes('drink')) return '🍎';
  if (topic.includes('school') || topic.includes('study')) return '📚';
  if (topic.includes('nature') || topic.includes('weather')) return '🌿';
  if (topic.includes('travel') || topic.includes('transport')) return '🚀';
  if (topic.includes('family') || topic.includes('home')) return '🏡';
  return '✨';
}

function toEntryFromKids(kw: KidsWord): InternalWordEntry {
  return {
    id: kw.id,
    word: kw.word,
    meaning: kw.vi,
    emoji: kw.emoji,
    slug: kw.slug,
    imageUrl: resolveKidsImageUrl(kw.slug, kw.word),
  };
}

function toEntryFromVocab(
  w: VocabWord,
  getMeaning?: (word: VocabWord) => string
): InternalWordEntry {
  const kw = KIDS_BY_WORD.get(w.word.trim().toLowerCase());
  const slug = kw?.slug;
  return {
    id: w.id,
    word: w.word,
    meaning: getMeaning ? getMeaning(w) : w.vietnamese,
    ipa: w.ipa,
    example: w.example,
    exampleVi: w.exampleVi,
    emoji: kw?.emoji ?? fallbackEmojiForVocab(w),
    slug,
    imageUrl: resolveKidsImageUrl(slug, w.word),
  };
}

function buildEntryPool(
  words: readonly VocabWord[],
  ageGroup: PixelArenaAgeGroup,
  getMeaning?: (word: VocabWord) => string
): InternalWordEntry[] {
  if (ageGroup === 0) {
    return ALL_KIDS_WORDS.map(toEntryFromKids);
  }
  const vocabEntries = words.map((w) => toEntryFromVocab(w, getMeaning));
  if (vocabEntries.length >= 3) {
    return vocabEntries;
  }
  // Bổ sung từ KIDS_TOPICS nếu danh sách từ quá ít để luôn đủ làn
  const existingWords = new Set(vocabEntries.map((e) => e.word.trim().toLowerCase()));
  const extras = ALL_KIDS_WORDS.filter((kw) => !existingWords.has(kw.word.trim().toLowerCase())).map(
    toEntryFromKids
  );
  return [...vocabEntries, ...extras];
}

function pickDistractors(
  target: InternalWordEntry,
  pool: readonly InternalWordEntry[],
  count: number,
  rng: () => number
): InternalWordEntry[] {
  const targetLower = target.word.trim().toLowerCase();
  const seenWords = new Set<string>([targetLower]);
  const primary: InternalWordEntry[] = [];

  for (const item of shuffleWithRng(pool, rng)) {
    const key = item.word.trim().toLowerCase();
    if (item.id === target.id || seenWords.has(key)) continue;
    seenWords.add(key);
    primary.push(item);
    if (primary.length >= count) return primary;
  }

  // Fallback bổ sung từ ALL_KIDS_WORDS nếu pool quá nhỏ
  for (const kw of shuffleWithRng(ALL_KIDS_WORDS, rng)) {
    const key = kw.word.trim().toLowerCase();
    if (seenWords.has(key)) continue;
    seenWords.add(key);
    primary.push(toEntryFromKids(kw));
    if (primary.length >= count) break;
  }

  return primary;
}

function toWordLaneOption(entry: InternalWordEntry): LaneOptionV2 {
  return {
    id: entry.id,
    word: entry.word,
    meaning: entry.meaning,
    label: entry.word,
    emoji: entry.emoji,
    slug: entry.slug,
    imageUrl: entry.imageUrl,
  };
}

function buildPhonicsMask(word: string, rng: () => number): {
  maskedWord: string;
  missingIndex: number;
  missingLetter: string;
} {
  const trimmed = word.trim();
  const letterIndices: number[] = [];
  const vowelIndices: number[] = [];

  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i].toLowerCase();
    if (ch >= 'a' && ch <= 'z') {
      letterIndices.push(i);
      if ((VOWELS as readonly string[]).includes(ch)) {
        vowelIndices.push(i);
      }
    }
  }

  if (letterIndices.length === 0) {
    return {
      maskedWord: '_',
      missingIndex: 0,
      missingLetter: 'a',
    };
  }

  const interiorVowels = vowelIndices.filter((idx) => idx > 0 && idx < trimmed.length - 1);
  const candidates =
    interiorVowels.length > 0
      ? interiorVowels
      : vowelIndices.length > 0
      ? vowelIndices
      : letterIndices.length > 2
      ? letterIndices.slice(1, -1)
      : letterIndices;

  const missingIndex = candidates[Math.floor(rng() * candidates.length)];
  const missingLetter = trimmed[missingIndex].toLowerCase();
  const maskedWord = `${trimmed.slice(0, missingIndex)}_${trimmed.slice(missingIndex + 1)}`;

  return { maskedWord, missingIndex, missingLetter };
}

function buildPhonicsLetterOptions(
  missingLetter: string,
  laneCount: 2 | 3,
  target: InternalWordEntry,
  rng: () => number
): { options: LaneOptionV2[]; correctLane: number } {
  const lower = missingLetter.toLowerCase();
  const isVowel = (VOWELS as readonly string[]).includes(lower);
  const alphabet = isVowel ? VOWELS : CONSONANTS;
  const distractors = shuffleWithRng(
    alphabet.filter((c) => c !== lower),
    rng
  ).slice(0, laneCount - 1);

  const letters = shuffleWithRng([lower, ...distractors], rng);
  const options: LaneOptionV2[] = letters.map((ch) => ({
    id: `phonics-${ch}`,
    word: ch,
    meaning: target.meaning,
    label: ch.toUpperCase(),
    emoji: target.emoji,
    slug: target.slug,
    imageUrl: target.imageUrl,
  }));

  return {
    options,
    correctLane: letters.indexOf(lower),
  };
}

function buildClozeSentence(target: InternalWordEntry): {
  clozeSentence: string;
  clozeSentenceVi: string;
} {
  const wordRegex = new RegExp(`\\b${escapeRegExp(target.word.trim())}\\b`, 'i');
  if (target.example && wordRegex.test(target.example)) {
    return {
      clozeSentence: target.example.replace(wordRegex, '_____'),
      clozeSentenceVi: target.exampleVi || target.meaning,
    };
  }
  const firstChar = target.word.trim()[0]?.toLowerCase() ?? 'a';
  const article = (VOWELS as readonly string[]).includes(firstChar) ? 'an' : 'a';
  return {
    clozeSentence: `Look! There is ${article} _____ on the track.`,
    clozeSentenceVi: `Nhìn kìa! Có "${target.meaning}" trên đường đua.`,
  };
}

function buildScrambleTiles(
  word: string,
  rng: () => number
): { answer: string; tiles: LaneScrambleTile[] } {
  const letters = word
    .trim()
    .toLowerCase()
    .replace(/[^a-z]/g, '');
  const answer = letters.length > 0 ? letters : word.trim().toLowerCase();
  const chars = answer.split('');
  const uniqueChars = new Set(chars);

  let shuffled = shuffleWithRng(chars, rng);
  if (uniqueChars.size >= 2) {
    for (let attempt = 0; attempt < 6 && shuffled.join('') === answer; attempt++) {
      shuffled = shuffleWithRng(chars, rng);
    }
    if (shuffled.join('') === answer) {
      shuffled = [...chars.slice(1), chars[0]];
    }
  }

  return {
    answer,
    tiles: shuffled.map((char, idx) => ({
      id: `tile-${idx}-${char}`,
      char,
    })),
  };
}

/**
 * Tính tổng hợp chỉ số nâng cấp xe từ danh sách nâng cấp đang sở hữu (chống cộng trùng).
 */
export function computeCarUpgradeModifiers(
  ownedIds: readonly CarUpgradeId[]
): CarUpgradeModifiers {
  const owned = new Set<CarUpgradeId>(ownedIds);
  const scoreMult =
    (owned.has('turbo-engine') ? 1.15 : 1) * (owned.has('gold-chassis') ? 1.35 : 1);

  return {
    distanceMult: owned.has('turbo-engine') ? 1.2 : 1,
    scoreMult: Number(scoreMult.toFixed(4)),
    travelTimeMult: owned.has('grip-tires') ? 1.2 : 1,
    bonusMaxLives: owned.has('shock-bumper') ? 1 : 0,
    autoShieldAtCheckpoint: owned.has('shock-bumper'),
    energyGainMult: owned.has('mega-nitro') ? 1.4 : 1,
    nitroCostMult: owned.has('mega-nitro') ? 0.8 : 1,
    freeHintPerGate: owned.has('headlights'),
    dodgeChance: owned.has('gold-chassis') ? 0.25 : 0,
  };
}

/**
 * Rút ngẫu nhiên `count` nâng cấp xe chưa sở hữu cho trạm Pit-Stop.
 */
export function draftCarUpgrades(
  ownedIds: readonly CarUpgradeId[],
  count = 3,
  rng: () => number = Math.random
): CarUpgradeDef[] {
  const owned = new Set<CarUpgradeId>(ownedIds);
  const available = CAR_UPGRADES.filter((u) => !owned.has(u.id));
  const safeCount = Math.max(0, Math.floor(count));
  return shuffleWithRng(available, rng).slice(0, safeCount);
}

/**
 * Kiểm tra xem có thể kích hoạt Power-up với mức năng lượng và ngữ cảnh hiện tại hay không.
 */
export function canUsePowerup(
  id: LanePowerupId,
  energy: number,
  ctx: LanePowerupContext = {}
): boolean {
  if (ctx.isPaused) return false;
  if (ctx.phase && ctx.phase !== 'approach') return false;

  const def = LANE_POWERUP_BY_ID[id];
  if (!def) return false;
  if (!Number.isFinite(energy) || energy < def.cost) return false;

  if (id === 'shield' && ctx.hasActiveShield) return false;
  if (id === 'nitro' && ctx.nitroActive) return false;
  if (id === 'brake' && ctx.brakeActive) return false;
  if (id === 'magnet' && ctx.magnetActive) return false;

  return true;
}

/**
 * Chọn loại cổng theo nhóm tuổi và chỉ số cổng, đảm bảo tuân thủ hợp đồng các cổng đầu của test UI:
 * - Age 0: Cổng 0+ = `listen-picture`; khi `varietyEnabled` & Cổng 2+ xen kẽ `listen-picture` & `phonics-gate`.
 * - Age 1: Cổng 0 = `lane-choice` (meaning, 3 làn); Cổng 1+ xoay vòng 5 dạng cổng.
 * - Age 2: Cổng 0 = `lane-choice` (meaning, 3 làn); Cổng 1 = `lane-choice` (listen, 3 làn); Cổng 2+ xoay vòng 4 dạng cổng.
 */
export function pickLaneGateType(
  ageGroup: PixelArenaAgeGroup,
  gateIndex: number,
  lastType: LaneGateType | null = null,
  varietyEnabled = true
): LaneGateType {
  const safeIdx = Math.max(0, Math.floor(gateIndex));

  if (ageGroup === 0) {
    if (!varietyEnabled || safeIdx < 2) {
      return 'listen-picture';
    }
    const baseIdx = (safeIdx - 2) % AGE_0_ROTATION.length;
    const candidate = AGE_0_ROTATION[baseIdx];
    if (candidate === lastType) {
      return AGE_0_ROTATION[(baseIdx + 1) % AGE_0_ROTATION.length];
    }
    return candidate;
  }

  if (ageGroup === 1) {
    if (!varietyEnabled || safeIdx === 0) {
      return 'lane-choice';
    }
    const baseIdx = (safeIdx - 1) % AGE_1_ROTATION.length;
    const candidate = AGE_1_ROTATION[baseIdx];
    if (candidate === lastType) {
      return AGE_1_ROTATION[(baseIdx + 1) % AGE_1_ROTATION.length];
    }
    return candidate;
  }

  // Age 2 (7–10 tuổi)
  if (!varietyEnabled || safeIdx <= 1) {
    return 'lane-choice';
  }
  const baseIdx = (safeIdx - 2) % AGE_2_ROTATION.length;
  const candidate = AGE_2_ROTATION[baseIdx];
  if (candidate === lastType) {
    return AGE_2_ROTATION[(baseIdx + 1) % AGE_2_ROTATION.length];
  }
  return candidate;
}

/**
 * Tạo chuỗi 3 câu hỏi tăng tốc cho mỗi mốc Checkpoint 500m.
 */
export function buildCheckpointSprint(
  params: BuildCheckpointSprintParams
): LaneCheckpointPrompt[] {
  const {
    words,
    ageGroup,
    checkpointIndex = 1,
    count = 3,
    getMeaning,
    rng = Math.random,
  } = params;

  const safeCount = Math.max(1, Math.floor(count));
  const pool = buildEntryPool(words, ageGroup, getMeaning);
  const shuffledPool = shuffleWithRng(pool, rng);
  const promptOrder: readonly ('lane-choice' | 'phonics-gate' | 'tf-split')[] =
    ageGroup === 0
      ? ['lane-choice', 'lane-choice', 'phonics-gate']
      : ['lane-choice', 'tf-split', 'phonics-gate'];

  const prompts: LaneCheckpointPrompt[] = [];

  for (let i = 0; i < safeCount; i++) {
    const target = shuffledPool[i % shuffledPool.length];
    const promptType = promptOrder[i % promptOrder.length];
    const id = `cp-${checkpointIndex}-p${i}-${target.id}`;

    if (promptType === 'tf-split') {
      const distractors = pickDistractors(target, pool, 1, rng);
      const canFake = distractors.length > 0 && distractors[0].meaning !== target.meaning;
      const tfIsMatch = !canFake || rng() < 0.5;
      const tfShownMeaning = tfIsMatch ? target.meaning : distractors[0].meaning;

      prompts.push({
        id,
        wordId: target.id,
        word: target.word,
        meaning: target.meaning,
        emoji: target.emoji,
        slug: target.slug,
        imageUrl: target.imageUrl,
        promptType: 'tf-split',
        promptText: `"${target.word}" có nghĩa là "${tfShownMeaning}"?`,
        laneCount: 2,
        options: [
          { id: 'tf-true', word: 'true', meaning: 'Đúng', label: 'ĐÚNG', emoji: '✅' },
          { id: 'tf-false', word: 'false', meaning: 'Sai', label: 'SAI', emoji: '❌' },
        ],
        correctLane: tfIsMatch ? 0 : 1,
        tfShownMeaning,
        tfIsMatch,
      });
      continue;
    }

    const laneCount: 2 | 3 = ageGroup === 0 ? 2 : 3;

    if (promptType === 'phonics-gate') {
      const { maskedWord, missingLetter } = buildPhonicsMask(target.word, rng);
      const { options, correctLane } = buildPhonicsLetterOptions(
        missingLetter,
        laneCount,
        target,
        rng
      );

      prompts.push({
        id,
        wordId: target.id,
        word: target.word,
        meaning: target.meaning,
        emoji: target.emoji,
        slug: target.slug,
        imageUrl: target.imageUrl,
        promptType: 'phonics-gate',
        promptText: `Điền chữ cái còn thiếu: ${maskedWord} (${target.meaning})`,
        laneCount,
        options,
        correctLane,
        maskedWord,
        missingLetter,
      });
      continue;
    }

    // lane-choice
    const distractors = pickDistractors(target, pool, laneCount - 1, rng);
    const ordered = shuffleWithRng([target, ...distractors], rng);
    const options = ordered.map(toWordLaneOption);
    const correctLane = ordered.findIndex((o) => o.id === target.id);

    prompts.push({
      id,
      wordId: target.id,
      word: target.word,
      meaning: target.meaning,
      emoji: target.emoji,
      slug: target.slug,
      imageUrl: target.imageUrl,
      promptType: 'lane-choice',
      promptText: target.meaning,
      laneCount,
      options,
      correctLane,
    });
  }

  return prompts;
}

/**
 * Khởi tạo một cổng đua v2 hoàn chỉnh cho bất kỳ loại cổng nào trong 7 loại của Grand Prix Pixel.
 */
export function buildLaneGateV2(params: BuildLaneGateV2Params): LaneGateV2 {
  const {
    words,
    ageGroup,
    gateIndex,
    targetWord,
    type,
    lastType = null,
    varietyEnabled = true,
    getMeaning,
    rng = Math.random,
  } = params;

  const safeIdx = Math.max(0, Math.floor(gateIndex));
  const resolvedType = type ?? pickLaneGateType(ageGroup, safeIdx, lastType, varietyEnabled);
  const pool = buildEntryPool(words, ageGroup, getMeaning);

  const target: InternalWordEntry = targetWord
    ? toEntryFromVocab(targetWord, getMeaning)
    : pool[safeIdx % pool.length];

  const baseLaneCount: 2 | 3 = ageGroup === 0 ? 2 : 3;
  const gateId = `gate-${safeIdx}-${resolvedType}-${target.id}`;

  if (resolvedType === 'checkpoint-sprint') {
    const checkpointPrompts = buildCheckpointSprint({
      words,
      ageGroup,
      checkpointIndex: Math.max(1, Math.floor(safeIdx / 5) + 1),
      count: 3,
      getMeaning,
      rng,
    });
    const first = checkpointPrompts[0];
    return {
      id: gateId,
      type: 'checkpoint-sprint',
      wordId: first.wordId,
      word: first.word,
      meaning: first.meaning,
      emoji: first.emoji,
      slug: first.slug,
      imageUrl: first.imageUrl,
      promptMode: ageGroup === 0 ? 'kids-audio' : 'meaning',
      promptTitle: 'Checkpoint Sprint — Vượt 3 cổng tốc độ!',
      promptText: first.promptText,
      laneCount: first.laneCount,
      options: first.options,
      correctLane: first.correctLane,
      autoSpeak: ageGroup === 0,
      checkpointPrompts,
    };
  }

  if (resolvedType === 'listen-picture') {
    const distractors = pickDistractors(target, pool, baseLaneCount - 1, rng);
    const ordered = shuffleWithRng([target, ...distractors], rng);
    const options = ordered.map(toWordLaneOption);
    return {
      id: gateId,
      type: 'listen-picture',
      wordId: target.id,
      word: target.word,
      meaning: target.meaning,
      ipa: target.ipa,
      emoji: target.emoji,
      slug: target.slug,
      imageUrl: target.imageUrl,
      promptMode: 'kids-audio',
      promptTitle: 'Nghe & chạm đúng hình',
      promptText: target.meaning,
      laneCount: baseLaneCount,
      options,
      correctLane: ordered.findIndex((o) => o.id === target.id),
      autoSpeak: true,
    };
  }

  if (resolvedType === 'phonics-gate') {
    const { maskedWord, missingIndex, missingLetter } = buildPhonicsMask(target.word, rng);
    const { options, correctLane } = buildPhonicsLetterOptions(
      missingLetter,
      baseLaneCount,
      target,
      rng
    );
    return {
      id: gateId,
      type: 'phonics-gate',
      wordId: target.id,
      word: target.word,
      meaning: target.meaning,
      ipa: target.ipa,
      emoji: target.emoji,
      slug: target.slug,
      imageUrl: target.imageUrl,
      promptMode: ageGroup === 0 ? 'kids-audio' : 'meaning',
      promptTitle: 'Cổng Âm Vị — Điền chữ cái còn thiếu',
      promptText: `${maskedWord} · ${target.meaning}`,
      laneCount: baseLaneCount,
      options,
      correctLane,
      autoSpeak: ageGroup === 0,
      maskedWord,
      missingIndex,
      missingLetter,
    };
  }

  if (resolvedType === 'cloze-gate') {
    const { clozeSentence, clozeSentenceVi } = buildClozeSentence(target);
    const distractors = pickDistractors(target, pool, baseLaneCount - 1, rng);
    const ordered = shuffleWithRng([target, ...distractors], rng);
    const options = ordered.map(toWordLaneOption);
    return {
      id: gateId,
      type: 'cloze-gate',
      wordId: target.id,
      word: target.word,
      meaning: target.meaning,
      ipa: target.ipa,
      emoji: target.emoji,
      slug: target.slug,
      imageUrl: target.imageUrl,
      promptMode: 'meaning',
      promptTitle: 'Cổng Ngữ Cảnh — Điền từ vào câu',
      promptText: clozeSentence,
      laneCount: baseLaneCount,
      options,
      correctLane: ordered.findIndex((o) => o.id === target.id),
      autoSpeak: false,
      clozeSentence,
      clozeSentenceVi,
    };
  }

  if (resolvedType === 'tf-split') {
    const distractors = pickDistractors(target, pool, 1, rng);
    const canFake = distractors.length > 0 && distractors[0].meaning !== target.meaning;
    const tfIsMatch = !canFake || rng() < 0.5;
    const tfShownMeaning = tfIsMatch ? target.meaning : distractors[0].meaning;
    return {
      id: gateId,
      type: 'tf-split',
      wordId: target.id,
      word: target.word,
      meaning: target.meaning,
      ipa: target.ipa,
      emoji: target.emoji,
      slug: target.slug,
      imageUrl: target.imageUrl,
      promptMode: 'meaning',
      promptTitle: 'Ngã Rẽ Đúng / Sai',
      promptText: `"${target.word}" = "${tfShownMeaning}"?`,
      laneCount: 2,
      options: [
        { id: 'tf-true', word: 'true', meaning: 'Đúng', label: 'ĐÚNG', emoji: '✅' },
        { id: 'tf-false', word: 'false', meaning: 'Sai', label: 'SAI', emoji: '❌' },
      ],
      correctLane: tfIsMatch ? 0 : 1,
      autoSpeak: false,
      tfShownMeaning,
      tfIsMatch,
    };
  }

  if (resolvedType === 'turbo-scramble') {
    const { answer, tiles } = buildScrambleTiles(target.word, rng);
    const distractors = pickDistractors(target, pool, baseLaneCount - 1, rng);
    const ordered = shuffleWithRng([target, ...distractors], rng);
    const options = ordered.map(toWordLaneOption);
    return {
      id: gateId,
      type: 'turbo-scramble',
      wordId: target.id,
      word: target.word,
      meaning: target.meaning,
      ipa: target.ipa,
      emoji: target.emoji,
      slug: target.slug,
      imageUrl: target.imageUrl,
      promptMode: 'meaning',
      promptTitle: 'Turbo Xếp Chữ — Ghép đúng từ vựng',
      promptText: target.meaning,
      laneCount: baseLaneCount,
      options,
      correctLane: ordered.findIndex((o) => o.id === target.id),
      autoSpeak: false,
      scrambleAnswer: answer,
      scrambleTiles: tiles,
    };
  }

  // Default: 'lane-choice'
  const isListenPrompt = ageGroup === 2 && safeIdx % 2 === 1;
  const promptMode: 'kids-audio' | 'meaning' | 'listen' =
    ageGroup === 0 ? 'kids-audio' : isListenPrompt ? 'listen' : 'meaning';
  const distractors = pickDistractors(target, pool, baseLaneCount - 1, rng);
  const ordered = shuffleWithRng([target, ...distractors], rng);
  const options = ordered.map(toWordLaneOption);

  return {
    id: gateId,
    type: 'lane-choice',
    wordId: target.id,
    word: target.word,
    meaning: target.meaning,
    ipa: target.ipa,
    emoji: target.emoji,
    slug: target.slug,
    imageUrl: target.imageUrl,
    promptMode,
    promptTitle:
      promptMode === 'listen'
        ? 'Câu nghe ẩn chữ — chọn đúng làn!'
        : promptMode === 'kids-audio'
        ? 'Nghe & chạm đúng hình'
        : 'Chọn làn có từ đúng với nghĩa',
    promptText: target.meaning,
    laneCount: baseLaneCount,
    options,
    correctLane: ordered.findIndex((o) => o.id === target.id),
    autoSpeak: promptMode === 'listen' || promptMode === 'kids-audio',
  };
}

/**
 * Xây dựng danh sách từ khó ưu tiên cho chế độ `hard-words` trên Đường Đua:
 * 1) Từ nằm trong `mistypedWordIds` hoặc có số lần sai tuần (`weeklyMisses`)
 * 2) Từ có hộp SRS thấp (`box <= 2`) hoặc `wrong > 0`
 * 3) Bổ sung các từ còn lại nếu tổng số từ khó ít hơn `minCount` để luôn đủ làn đua.
 */
export function buildHardWordsLanePool(
  words: readonly VocabWord[],
  stats: UserStats,
  minCount = 8
): VocabWord[] {
  const mistypedSet = new Set(stats.mistypedWordIds ?? []);
  const srs = stats.srs ?? {};

  const weeklyMissCounts = new Map<string, number>();
  if (stats.weeklyMisses) {
    for (const weekRecord of Object.values(stats.weeklyMisses)) {
      for (const [wordId, misses] of Object.entries(weekRecord)) {
        if (misses > 0) {
          weeklyMissCounts.set(wordId, (weeklyMissCounts.get(wordId) ?? 0) + misses);
        }
      }
    }
  }

  const seenIds = new Set<string>();
  const highPriority: { word: VocabWord; score: number }[] = [];
  const weakSrs: { word: VocabWord; wrong: number; box: number }[] = [];
  const rest: VocabWord[] = [];

  for (const w of words) {
    if (seenIds.has(w.id)) continue;
    seenIds.add(w.id);

    const isMistyped = mistypedSet.has(w.id);
    const weeklyMiss = weeklyMissCounts.get(w.id) ?? 0;
    const entry = srs[w.id];
    const wrong = entry?.wrong ?? 0;
    const box = entry?.box ?? 1;

    if (isMistyped || weeklyMiss > 0) {
      highPriority.push({
        word: w,
        score: (isMistyped ? 10 : 0) + weeklyMiss * 3 + wrong * 2,
      });
      continue;
    }

    if (entry && (wrong > 0 || box <= 2)) {
      weakSrs.push({ word: w, wrong, box });
      continue;
    }

    rest.push(w);
  }

  highPriority.sort((a, b) => b.score - a.score);
  weakSrs.sort((a, b) => {
    if (b.wrong !== a.wrong) return b.wrong - a.wrong;
    return a.box - b.box;
  });

  const prioritized: VocabWord[] = [
    ...highPriority.map((item) => item.word),
    ...weakSrs.map((item) => item.word),
  ];

  const targetSize = Math.min(Math.max(1, Math.floor(minCount)), seenIds.size);
  if (prioritized.length < targetSize) {
    prioritized.push(...rest.slice(0, targetSize - prioritized.length));
  }

  return prioritized;
}
