import { KIDS_TOPICS, type KidsWord } from '@/data/kidsData';
import { KIDS_IMAGES } from '@/data/kidsImages';
import type { PixelArenaAgeGroup } from '@/lib/games/pixelArenaMeta';
import type { UserStats, VocabWord, WordEnrichment } from '@/types/vocab';

export type TowerBiomeId = 'stone' | 'frost' | 'magma' | 'sky' | 'cosmic';

export type TowerRunMode = 'endless' | 'sprint-15' | 'hard-words';

export type TowerQuestionType =
  | 'listen-picture'
  | 'pick-word'
  | 'phonics-gap'
  | 'letter-scramble'
  | 'context-cloze'
  | 'speed-tf'
  | 'quick-pairs'
  | 'reverse-recall';

export interface TowerWordItem {
  id: string;
  word: string;
  vi: string;
  emoji: string;
  slug?: string;
  imageUrl?: string;
  ipa?: string;
  example?: string;
  exampleVi?: string;
  enrichment?: WordEnrichment;
}

export interface TowerQuestionBase {
  id: string;
  type: TowerQuestionType;
  target: TowerWordItem;
  durationMs: number;
  ageGroup: PixelArenaAgeGroup;
  wave: number;
}

export interface ListenPictureQuestion extends TowerQuestionBase {
  type: 'listen-picture';
  choices: TowerWordItem[];
  autoSpeak: true;
}

export interface PickWordQuestion extends TowerQuestionBase {
  type: 'pick-word';
  choices: TowerWordItem[];
  promptVi: string;
}

export interface PhonicsGapQuestion extends TowerQuestionBase {
  type: 'phonics-gap';
  maskedWord: string;
  missingIndex: number;
  missingLetter: string;
  options: string[];
}

export interface LetterScrambleTile {
  id: string;
  char: string;
}

export interface LetterScrambleQuestion extends TowerQuestionBase {
  type: 'letter-scramble';
  answer: string;
  tiles: LetterScrambleTile[];
  promptVi: string;
}

export interface ContextClozeQuestion extends TowerQuestionBase {
  type: 'context-cloze';
  sentence: string;
  sentenceVi: string;
  choices: TowerWordItem[];
  source: 'enrichment' | 'example' | 'fallback';
}

export interface SpeedTfQuestion extends TowerQuestionBase {
  type: 'speed-tf';
  shownVi: string;
  isMatch: boolean;
  distractorWord?: TowerWordItem;
}

export interface QuickPairEntry {
  id: string;
  word: string;
  vi: string;
  emoji: string;
}

export interface QuickPairsQuestion extends TowerQuestionBase {
  type: 'quick-pairs';
  pairs: QuickPairEntry[];
  leftItems: { id: string; label: string }[];
  rightItems: { id: string; label: string; emoji: string }[];
}

export interface ReverseRecallQuestion extends TowerQuestionBase {
  type: 'reverse-recall';
  promptVi: string;
  answer: string;
  wordLength: number;
  hintPrefix: string;
}

export type TowerQuestion =
  | ListenPictureQuestion
  | PickWordQuestion
  | PhonicsGapQuestion
  | LetterScrambleQuestion
  | ContextClozeQuestion
  | SpeedTfQuestion
  | QuickPairsQuestion
  | ReverseRecallQuestion;

export interface TowerBossPrompt {
  id: string;
  target: TowerWordItem;
  promptType: 'pick-word' | 'speed-tf' | 'phonics-gap';
  choices?: TowerWordItem[];
  shownVi?: string;
  isMatch?: boolean;
  maskedWord?: string;
  missingLetter?: string;
  letterOptions?: string[];
}

export type TowerQuestKind = 'fast-answer' | 'no-hint' | 'keep-combo' | 'boss-clean';

export interface TowerQuest {
  id: string;
  kind: TowerQuestKind;
  title: string;
  desc: string;
  bonusScore: number;
  bonusEnergy: number;
  targetValue: number;
}

export interface BuildTowerQuestionParams {
  pool: readonly TowerWordItem[];
  ageGroup: PixelArenaAgeGroup;
  wave: number;
  type?: TowerQuestionType;
  lastWordId?: string | null;
  lastType?: TowerQuestionType | null;
  varietyEnabled?: boolean;
  durationMult?: number;
  enrichmentMap?: Record<string, WordEnrichment>;
  rng?: () => number;
}

export interface BuildBossShieldParams {
  pool: readonly TowerWordItem[];
  ageGroup: PixelArenaAgeGroup;
  wave: number;
  mode?: TowerRunMode;
  enrichmentMap?: Record<string, WordEnrichment>;
  rng?: () => number;
}

const ALL_KIDS_WORDS: readonly KidsWord[] = KIDS_TOPICS.flatMap((topic) => topic.words);
const KIDS_BY_WORD = new Map<string, KidsWord>(
  ALL_KIDS_WORDS.map((k) => [k.word.trim().toLowerCase(), k])
);

const CLASSIC_TYPE_BY_AGE: Record<PixelArenaAgeGroup, TowerQuestionType> = {
  0: 'listen-picture',
  1: 'pick-word',
  2: 'reverse-recall',
};

const MECHANIC_POOL_BY_AGE: Record<PixelArenaAgeGroup, readonly TowerQuestionType[]> = {
  0: ['listen-picture', 'phonics-gap'],
  1: ['pick-word', 'listen-picture', 'phonics-gap', 'letter-scramble', 'speed-tf', 'quick-pairs'],
  2: ['reverse-recall', 'phonics-gap', 'letter-scramble', 'context-cloze', 'speed-tf', 'quick-pairs'],
};

const DURATION_MULT_BY_TYPE: Record<TowerQuestionType, number> = {
  'listen-picture': 1,
  'pick-word': 1,
  'phonics-gap': 1,
  'letter-scramble': 1.2,
  'context-cloze': 1.15,
  'speed-tf': 0.8,
  'quick-pairs': 1.35,
  'reverse-recall': 1,
};

const VOWELS = ['a', 'e', 'i', 'o', 'u'] as const;
const CONSONANTS = [
  'b', 'c', 'd', 'f', 'g', 'h', 'k', 'l', 'm', 'n', 'p', 'r', 's', 't', 'v', 'w', 'y',
] as const;

function shuffleWithRng<T>(items: readonly T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function pickDistinct<T>(
  items: readonly T[],
  count: number,
  excludePredicate: (item: T) => boolean,
  rng: () => number
): T[] {
  const candidates = items.filter((item) => !excludePredicate(item));
  return shuffleWithRng(candidates, rng).slice(0, Math.max(0, count));
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function resolveKidsImageUrl(slug?: string): string | undefined {
  if (!slug) return undefined;
  const normalized = slug.trim().toLowerCase().replace(/\s+/g, '-');
  return KIDS_IMAGES[normalized];
}

function hydrateWordItem(
  item: TowerWordItem,
  enrichmentMap?: Record<string, WordEnrichment>
): TowerWordItem {
  const enrichment = item.enrichment ?? enrichmentMap?.[item.id];
  const slug = item.slug ?? KIDS_BY_WORD.get(item.word.trim().toLowerCase())?.slug;
  const imageUrl =
    item.imageUrl ??
    enrichment?.visualCue?.imageUrl ??
    resolveKidsImageUrl(slug ?? item.word);
  const emoji =
    item.emoji && item.emoji !== '✨'
      ? item.emoji
      : enrichment?.visualCue?.emoji ??
        KIDS_BY_WORD.get(item.word.trim().toLowerCase())?.emoji ??
        item.emoji ??
        '✨';

  return {
    ...item,
    slug,
    imageUrl,
    emoji,
    enrichment,
  };
}

export function buildTowerWordPool(
  words: readonly VocabWord[],
  ageGroup: PixelArenaAgeGroup,
  enrichmentMap?: Record<string, WordEnrichment>
): TowerWordItem[] {
  const vocabByLower = new Map(words.map((w) => [w.word.trim().toLowerCase(), w]));

  const kidsPool: TowerWordItem[] = ALL_KIDS_WORDS.map((k) => {
    const matched = vocabByLower.get(k.word.trim().toLowerCase());
    const id = matched?.id ?? k.id;
    return hydrateWordItem(
      {
        id,
        word: k.word,
        vi: k.vi,
        emoji: k.emoji,
        slug: k.slug,
        ipa: matched?.ipa,
        example: matched?.example,
        exampleVi: matched?.exampleVi,
      },
      enrichmentMap
    );
  });

  if (ageGroup === 0) return kidsPool;

  const vocabPool: TowerWordItem[] = words.map((w) => {
    const matchedKid = KIDS_BY_WORD.get(w.word.trim().toLowerCase());
    return hydrateWordItem(
      {
        id: w.id,
        word: w.word,
        vi: w.vietnamese,
        emoji: matchedKid?.emoji ?? '✨',
        slug: matchedKid?.slug,
        ipa: w.ipa,
        example: w.example,
        exampleVi: w.exampleVi,
      },
      enrichmentMap
    );
  });

  if (vocabPool.length === 0) return kidsPool;
  if (ageGroup === 1 && vocabPool.length < 3) return kidsPool;
  return vocabPool;
}

export function getBiomeIdForFloor(wave: number): TowerBiomeId {
  const safeWave = Math.max(1, Math.floor(wave));
  if (safeWave <= 5) return 'stone';
  if (safeWave <= 10) return 'frost';
  if (safeWave <= 15) return 'magma';
  if (safeWave <= 20) return 'sky';
  return 'cosmic';
}

export function isBossFloor(wave: number, mode: TowerRunMode): boolean {
  const safeWave = Math.floor(wave);
  if (safeWave < 5 || safeWave % 5 !== 0) return false;
  if (mode === 'sprint-15') return safeWave <= 15;
  return true;
}

export function isFinalSprintBoss(wave: number, mode: TowerRunMode): boolean {
  return mode === 'sprint-15' && Math.floor(wave) === 15;
}

export function pickQuestionType(
  ageGroup: PixelArenaAgeGroup,
  wave: number,
  lastType: TowerQuestionType | null,
  varietyEnabled: boolean,
  rng?: () => number
): TowerQuestionType {
  const classic = CLASSIC_TYPE_BY_AGE[ageGroup];
  if (!varietyEnabled || wave <= 1) {
    return classic;
  }

  const pool = MECHANIC_POOL_BY_AGE[ageGroup];
  const candidates = pool.filter((t) => t !== lastType);
  if (candidates.length === 0) return classic;

  if (rng) {
    const idx = Math.floor(rng() * candidates.length);
    return candidates[Math.min(candidates.length - 1, Math.max(0, idx))];
  }

  // Deterministic clean rotation across all age-appropriate mechanics without repeating lastType
  const stepIndex = Math.max(0, Math.floor(wave) - 1) % pool.length;
  const preferred = pool[stepIndex];
  if (preferred !== lastType) return preferred;
  return pool[(stepIndex + 1) % pool.length];
}

export function getEffectiveDurationMs(
  ageGroup: PixelArenaAgeGroup,
  wave: number,
  type: TowerQuestionType,
  durationMult = 1
): number {
  const step = Math.max(0, Math.floor(wave) - 1);
  let baseMs: number;
  if (ageGroup === 0) {
    baseMs = Math.max(11_000, 18_000 - step * 250);
  } else if (ageGroup === 1) {
    baseMs = Math.max(7_000, 13_000 - step * 300);
  } else {
    baseMs = Math.max(5_000, 12_000 - step * 350);
  }

  const safeMult = Number.isFinite(durationMult) ? Math.max(0.5, durationMult) : 1;
  const typeMult = DURATION_MULT_BY_TYPE[type] ?? 1;
  const raw = baseMs * typeMult * safeMult;
  return Math.max(3_000, Math.round(raw / 100) * 100);
}

function buildPhonicsGapData(
  word: string,
  ageGroup: PixelArenaAgeGroup,
  rng: () => number
): { maskedWord: string; missingIndex: number; missingLetter: string; options: string[] } {
  const clean = word.trim().toLowerCase();
  const letterIndices: number[] = [];
  for (let i = 0; i < clean.length; i++) {
    if (/[a-z]/.test(clean[i])) {
      letterIndices.push(i);
    }
  }

  if (letterIndices.length === 0) {
    return {
      maskedWord: '_',
      missingIndex: 0,
      missingLetter: 'a',
      options: ['a', 'e', 'i'],
    };
  }

  let missingIndex: number;
  if (ageGroup === 0) {
    missingIndex = letterIndices[0];
  } else {
    const interior = letterIndices.filter(
      (idx) => idx > letterIndices[0] && idx < letterIndices[letterIndices.length - 1]
    );
    const vowelInterior = interior.filter((idx) => (VOWELS as readonly string[]).includes(clean[idx]));
    const pickPool =
      vowelInterior.length > 0 ? vowelInterior : interior.length > 0 ? interior : letterIndices;
    missingIndex = pickPool[Math.floor(rng() * pickPool.length)] ?? letterIndices[0];
  }

  const missingLetter = clean[missingIndex];
  const maskedWord = `${clean.slice(0, missingIndex)}_${clean.slice(missingIndex + 1)}`;

  const optionCount = ageGroup === 2 ? 4 : 3;
  const isVowel = (VOWELS as readonly string[]).includes(missingLetter);
  const distractorSource = isVowel ? VOWELS : CONSONANTS;
  const distractors = pickDistinct(
    distractorSource,
    optionCount - 1,
    (ch) => ch === missingLetter,
    rng
  );
  const options = shuffleWithRng([missingLetter, ...distractors], rng);

  return { maskedWord, missingIndex, missingLetter, options };
}

function buildContextClozeSentence(
  target: TowerWordItem
): { sentence: string; sentenceVi: string; source: 'enrichment' | 'example' | 'fallback' } {
  const wordRegex = new RegExp(`\\b${escapeRegExp(target.word.trim())}\\b`, 'i');

  const enrichedSentence = target.enrichment?.sentenceBuilder?.sentence?.trim();
  if (enrichedSentence && wordRegex.test(enrichedSentence)) {
    return {
      sentence: enrichedSentence.replace(wordRegex, '_____'),
      sentenceVi: target.enrichment?.sentenceBuilder?.vi?.trim() || target.vi,
      source: 'enrichment',
    };
  }

  const exampleSentence = target.example?.trim();
  if (exampleSentence && wordRegex.test(exampleSentence)) {
    return {
      sentence: exampleSentence.replace(wordRegex, '_____'),
      sentenceVi: target.exampleVi?.trim() || target.vi,
      source: 'example',
    };
  }

  return {
    sentence: 'Look! That is a _____ right here.',
    sentenceVi: `Nhìn kìa! Đó là "${target.vi}" ở ngay đây.`,
    source: 'fallback',
  };
}

export function buildTowerQuestion(params: BuildTowerQuestionParams): TowerQuestion {
  const {
    pool,
    ageGroup,
    wave,
    lastWordId = null,
    lastType = null,
    varietyEnabled = true,
    durationMult = 1,
    enrichmentMap,
    rng = Math.random,
  } = params;

  const safePool =
    pool.length > 0
      ? pool.map((item) => hydrateWordItem(item, enrichmentMap))
      : buildTowerWordPool([], ageGroup, enrichmentMap);

  const type =
    params.type ?? pickQuestionType(ageGroup, wave, lastType, varietyEnabled);

  const candidates =
    safePool.length > 1 && lastWordId
      ? safePool.filter((item) => item.id !== lastWordId)
      : safePool;
  const target =
    candidates[Math.floor(rng() * candidates.length)] ?? safePool[0];

  const durationMs = getEffectiveDurationMs(ageGroup, wave, type, durationMult);
  const base: TowerQuestionBase = {
    id: `w${wave}-${type}-${target.id}`,
    type,
    target,
    durationMs,
    ageGroup,
    wave,
  };

  switch (type) {
    case 'listen-picture': {
      const choiceCount = ageGroup === 0 ? 2 : 3;
      const distractors = pickDistinct(
        safePool,
        choiceCount - 1,
        (item) => item.id === target.id || item.word.toLowerCase() === target.word.toLowerCase(),
        rng
      );
      return {
        ...base,
        type: 'listen-picture',
        choices: shuffleWithRng([target, ...distractors], rng),
        autoSpeak: true,
      };
    }

    case 'pick-word': {
      const distractors = pickDistinct(
        safePool,
        2,
        (item) => item.id === target.id || item.word.toLowerCase() === target.word.toLowerCase(),
        rng
      );
      return {
        ...base,
        type: 'pick-word',
        choices: shuffleWithRng([target, ...distractors], rng),
        promptVi: target.vi,
      };
    }

    case 'phonics-gap': {
      const gap = buildPhonicsGapData(target.word, ageGroup, rng);
      return {
        ...base,
        type: 'phonics-gap',
        ...gap,
      };
    }

    case 'letter-scramble': {
      const answer = target.word.trim().toLowerCase().replace(/\s+/g, '');
      const chars = Array.from(answer);
      const rawTiles: LetterScrambleTile[] = chars.map((char, idx) => ({
        id: `${target.id}-${idx}-${char}`,
        char,
      }));
      let tiles = shuffleWithRng(rawTiles, rng);
      const hasMultipleDistinctChars = new Set(chars).size >= 2;
      if (hasMultipleDistinctChars && tiles.map((t) => t.char).join('') === answer) {
        tiles = [...tiles.slice(1), tiles[0]];
      }
      return {
        ...base,
        type: 'letter-scramble',
        answer,
        tiles,
        promptVi: target.vi,
      };
    }

    case 'context-cloze': {
      const cloze = buildContextClozeSentence(target);
      const choiceCount = ageGroup === 2 ? 4 : 3;
      const distractors = pickDistinct(
        safePool,
        choiceCount - 1,
        (item) => item.id === target.id || item.word.toLowerCase() === target.word.toLowerCase(),
        rng
      );
      return {
        ...base,
        type: 'context-cloze',
        sentence: cloze.sentence,
        sentenceVi: cloze.sentenceVi,
        choices: shuffleWithRng([target, ...distractors], rng),
        source: cloze.source,
      };
    }

    case 'speed-tf': {
      const otherMeaningPool = safePool.filter(
        (item) => item.id !== target.id && item.vi.trim().toLowerCase() !== target.vi.trim().toLowerCase()
      );
      const wantMatch = otherMeaningPool.length === 0 ? true : rng() >= 0.5;
      if (wantMatch) {
        return {
          ...base,
          type: 'speed-tf',
          shownVi: target.vi,
          isMatch: true,
        };
      }
      const distractor =
        otherMeaningPool[Math.floor(rng() * otherMeaningPool.length)] ?? otherMeaningPool[0];
      return {
        ...base,
        type: 'speed-tf',
        shownVi: distractor.vi,
        isMatch: false,
        distractorWord: distractor,
      };
    }

    case 'quick-pairs': {
      const extra = pickDistinct(
        safePool,
        2,
        (item) => item.id === target.id || item.word.toLowerCase() === target.word.toLowerCase(),
        rng
      );
      const pairWords = [target, ...extra];
      const pairs: QuickPairEntry[] = pairWords.map((item) => ({
        id: item.id,
        word: item.word,
        vi: item.vi,
        emoji: item.emoji,
      }));
      const leftItems = shuffleWithRng(
        pairs.map((p) => ({ id: p.id, label: p.word })),
        rng
      );
      const rightItems = shuffleWithRng(
        pairs.map((p) => ({ id: p.id, label: p.vi, emoji: p.emoji })),
        rng
      );
      return {
        ...base,
        type: 'quick-pairs',
        pairs,
        leftItems,
        rightItems,
      };
    }

    case 'reverse-recall':
    default: {
      const answer = target.word.trim().toLowerCase();
      return {
        ...base,
        type: 'reverse-recall',
        promptVi: target.vi,
        answer,
        wordLength: answer.length,
        hintPrefix: answer.slice(0, answer.length >= 4 ? 2 : 1),
      };
    }
  }
}

export function buildBossShieldPrompts(params: BuildBossShieldParams): TowerBossPrompt[] {
  const { pool, ageGroup, wave, enrichmentMap, rng = Math.random } = params;
  const safePool =
    pool.length > 0
      ? pool.map((item) => hydrateWordItem(item, enrichmentMap))
      : buildTowerWordPool([], ageGroup, enrichmentMap);

  const count = Math.floor(wave) === 15 ? 4 : 3;
  const shuffledTargets = shuffleWithRng(safePool, rng);

  const promptTypes: readonly ('pick-word' | 'speed-tf' | 'phonics-gap')[] =
    ageGroup === 0
      ? ['pick-word', 'phonics-gap', 'pick-word', 'phonics-gap']
      : ['pick-word', 'speed-tf', 'phonics-gap', 'pick-word'];

  const prompts: TowerBossPrompt[] = [];
  for (let i = 0; i < count; i++) {
    const target = shuffledTargets[i % shuffledTargets.length];
    const promptType = promptTypes[i % promptTypes.length];

    if (promptType === 'pick-word') {
      const choiceCount = ageGroup === 0 ? 2 : 3;
      const distractors = pickDistinct(
        safePool,
        choiceCount - 1,
        (item) => item.id === target.id || item.word.toLowerCase() === target.word.toLowerCase(),
        rng
      );
      prompts.push({
        id: `boss-w${wave}-${i}-${target.id}`,
        target,
        promptType,
        choices: shuffleWithRng([target, ...distractors], rng),
      });
    } else if (promptType === 'speed-tf') {
      const otherMeaningPool = safePool.filter(
        (item) => item.id !== target.id && item.vi.trim().toLowerCase() !== target.vi.trim().toLowerCase()
      );
      const isMatch = otherMeaningPool.length === 0 ? true : rng() >= 0.5;
      const shownVi = isMatch
        ? target.vi
        : (otherMeaningPool[Math.floor(rng() * otherMeaningPool.length)] ?? otherMeaningPool[0]).vi;
      prompts.push({
        id: `boss-w${wave}-${i}-${target.id}`,
        target,
        promptType,
        shownVi,
        isMatch,
      });
    } else {
      const gap = buildPhonicsGapData(target.word, ageGroup, rng);
      prompts.push({
        id: `boss-w${wave}-${i}-${target.id}`,
        target,
        promptType,
        maskedWord: gap.maskedWord,
        missingLetter: gap.missingLetter,
        letterOptions: gap.options,
      });
    }
  }

  return prompts;
}

export function buildHardWordsPool(
  words: readonly VocabWord[],
  stats: UserStats,
  minCount = 8
): VocabWord[] {
  if (words.length === 0) return [];

  const mistypedSet = new Set(stats.mistypedWordIds ?? []);
  const srs = stats.srs ?? {};

  const mistypedWords: VocabWord[] = [];
  const weakSrsWords: { word: VocabWord; wrong: number; box: number }[] = [];
  const restWords: VocabWord[] = [];
  const seenIds = new Set<string>();

  for (const w of words) {
    if (seenIds.has(w.id)) continue;
    seenIds.add(w.id);

    if (mistypedSet.has(w.id)) {
      mistypedWords.push(w);
      continue;
    }

    const entry = srs[w.id];
    if (entry && (entry.box <= 2 || entry.wrong > 0)) {
      weakSrsWords.push({ word: w, wrong: entry.wrong, box: entry.box });
      continue;
    }

    restWords.push(w);
  }

  weakSrsWords.sort((a, b) => {
    if (b.wrong !== a.wrong) return b.wrong - a.wrong;
    return a.box - b.box;
  });

  const prioritized: VocabWord[] = [
    ...mistypedWords,
    ...weakSrsWords.map((item) => item.word),
  ];

  const targetSize = Math.min(Math.max(1, Math.floor(minCount)), seenIds.size);
  if (prioritized.length < targetSize) {
    const needed = targetSize - prioritized.length;
    prioritized.push(...restWords.slice(0, needed));
  }

  return prioritized;
}

export function rollFloorQuest(
  wave: number,
  ageGroup: PixelArenaAgeGroup,
  rng?: () => number
): TowerQuest {
  const safeWave = Math.max(1, Math.floor(wave));

  if (safeWave >= 5 && safeWave % 5 === 0) {
    return {
      id: `quest-w${safeWave}-boss-clean`,
      kind: 'boss-clean',
      title: 'Phá Khiên Hoàn Hảo',
      desc: 'Đánh bại Boss tầng này mà không để mất Tim nào.',
      bonusScore: 200,
      bonusEnergy: 30,
      targetValue: 1,
    };
  }

  const quests: TowerQuest[] = [
    {
      id: `quest-w${safeWave}-fast`,
      kind: 'fast-answer',
      title: 'Phản Xạ Tia Chớp',
      desc: 'Trả lời đúng khi vẫn còn hơn 50% thời gian.',
      bonusScore: 80,
      bonusEnergy: 15,
      targetValue: 50,
    },
    {
      id: `quest-w${safeWave}-combo`,
      kind: 'keep-combo',
      title: 'Giữ Lửa Liên Hoàn',
      desc: 'Vượt qua tầng này để nâng chuỗi Combo hiện tại.',
      bonusScore: 60,
      bonusEnergy: 15,
      targetValue: 1,
    },
  ];

  if (ageGroup > 0) {
    quests.push({
      id: `quest-w${safeWave}-no-hint`,
      kind: 'no-hint',
      title: 'Tự Lực Cánh Sinh',
      desc: 'Hoàn thành tầng này mà không dùng gợi ý.',
      bonusScore: 70,
      bonusEnergy: 20,
      targetValue: 1,
    });
  }

  const idx = rng
    ? Math.floor(rng() * quests.length)
    : (safeWave - 1) % quests.length;
  return quests[Math.min(quests.length - 1, Math.max(0, idx))];
}
