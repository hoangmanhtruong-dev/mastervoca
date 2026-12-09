import fs from 'node:fs';
import path from 'node:path';
import { VOCABULARY_TOPICS, LEVEL_BANDS } from '@/data/vocabData';
import { chapterMetaForTopic } from '@/config/chapters';
import { GAMES, CATEGORY_LABEL_KEY } from '@/games/registry';
import { GROUP_TAG_KEY, RULE_PILLS, gameGroup, type GameGroup } from '@/lib/games/gameCatalog';
import { AGE_GROUP_LABELS, isPixelArenaId } from '@/lib/games/pixelArenaMeta';
import type { GameAgeGroup, GameCategory, GameId, GameTier } from '@/games/types';
import type {
  LevelBand,
  RootTreeEntry,
  SentenceBuilderItem,
  VocabWord,
  WordEnrichment,
  WordEtymology,
  WordMnemonic,
  WordVisualCue,
  WordWebLinks,
} from '@/types/vocab';

type RawWordEnrichment = WordEnrichment & {
  mnemonic: WordMnemonic & { curated?: boolean };
};

export interface SeoTopicWordSummary {
  id: string;
  slug: string;
  word: string;
  ipa: string;
  vietnamese: string;
  partOfSpeech: VocabWord['partOfSpeech'];
  example: string;
  exampleVi: string;
  emoji?: string;
}

export interface SeoTopic {
  id: string;
  slug: string;
  band: LevelBand;
  bandLabel: string;
  bandSubtitle: string;
  title: string;
  titleVi: string;
  description: string;
  icon: string;
  chapterId: string;
  chapterTitle: string;
  chapterTheme: string;
  wordCount: number;
  words: SeoTopicWordSummary[];
}

export interface SeoWordTopicRef {
  topicId: string;
  topicSlug: string;
  topicTitle: string;
  topicTitleVi: string;
  band: LevelBand;
  bandLabel: string;
}

export interface SeoWordSecondaryMeaning {
  id: string;
  vietnamese: string;
  definitionEn?: string;
  partOfSpeech: VocabWord['partOfSpeech'];
  ipa: string;
  example: string;
  exampleVi: string;
  topicId: string;
  topicSlug: string;
  topicTitleVi: string;
  band: LevelBand;
}

export interface SeoWord {
  slug: string;
  id: string;
  ids: string[];
  word: string;
  ipa: string;
  vietnamese: string;
  definitionEn?: string;
  partOfSpeech: VocabWord['partOfSpeech'];
  example: string;
  exampleVi: string;
  collocation?: string;
  hint?: string;
  band: LevelBand;
  bandLabel: string;
  bands: LevelBand[];
  topics: SeoWordTopicRef[];
  secondaryMeanings: SeoWordSecondaryMeaning[];
  visualCue?: WordVisualCue;
  sentenceBuilder?: SentenceBuilderItem;
  wordWeb?: WordWebLinks;
  mnemonic?: WordMnemonic;
  etymology?: WordEtymology;
  rootInfo?: RootTreeEntry;
  relatedSlugs: string[];
}

export interface SeoGame {
  id: GameId;
  slug: string;
  title: string;
  description: string;
  category: GameCategory;
  categoryLabel: string;
  group: GameGroup;
  groupLabel: string;
  tier: GameTier;
  access: 'free' | 'pro';
  source: 'topic' | 'learned' | 'standalone';
  ageGroups: readonly GameAgeGroup[];
  ageGroupLabels: string[];
  rulePills: string[];
  isPixelArena: boolean;
}

/** Convert an English word/phrase into a clean lowercase URL slug. */
export function wordToSlug(word: string): string {
  return word
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

/** Convert a topic ID into a clean URL-safe lowercase slug. */
export function topicToSlug(topicId: string): string {
  return topicId
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

interface CatalogCache {
  topics: SeoTopic[];
  topicsBySlug: Map<string, SeoTopic>;
  words: SeoWord[];
  wordsBySlug: Map<string, SeoWord>;
  games: SeoGame[];
  gamesBySlug: Map<string, SeoGame>;
}

let cachedCatalog: CatalogCache | null = null;

function readJsonFile<T>(relativePath: string): T {
  const fullPath = path.join(process.cwd(), relativePath);
  const raw = fs.readFileSync(fullPath, 'utf8');
  return JSON.parse(raw) as T;
}

function mergeUniqueStrings(
  a?: readonly string[],
  b?: readonly string[],
): string[] | undefined {
  const set = new Set<string>();
  if (a) for (const item of a) if (item) set.add(item);
  if (b) for (const item of b) if (item) set.add(item);
  return set.size > 0 ? Array.from(set) : undefined;
}

function mergeWordWeb(
  base?: WordWebLinks,
  extra?: WordWebLinks,
): WordWebLinks | undefined {
  if (!base) return extra;
  if (!extra) return base;

  const familyMap = new Map<string, { word: string; pos: string; vi: string }>();
  for (const item of base.wordFamily ?? []) {
    familyMap.set(`${item.word.toLowerCase()}|${item.pos}`, item);
  }
  for (const item of extra.wordFamily ?? []) {
    const key = `${item.word.toLowerCase()}|${item.pos}`;
    if (!familyMap.has(key)) familyMap.set(key, item);
  }

  return {
    synonyms: mergeUniqueStrings(base.synonyms, extra.synonyms),
    antonyms: mergeUniqueStrings(base.antonyms, extra.antonyms),
    collocations: mergeUniqueStrings(base.collocations, extra.collocations),
    relatedIds: mergeUniqueStrings(base.relatedIds, extra.relatedIds),
    wordFamily: familyMap.size > 0 ? Array.from(familyMap.values()) : undefined,
  };
}

function buildCatalog(): CatalogCache {
  const band0Enrichment = readJsonFile<Record<string, RawWordEnrichment>>(
    'public/data/enrichment-band-0.json',
  );
  const band35Enrichment = readJsonFile<Record<string, RawWordEnrichment>>(
    'public/data/enrichment-band-35.json',
  );
  const rootsIndex = readJsonFile<RootTreeEntry[]>('public/data/roots-index.json');

  const enrichmentByWordId = new Map<string, RawWordEnrichment>();
  for (const [id, rec] of Object.entries(band0Enrichment)) {
    enrichmentByWordId.set(id, rec);
  }
  for (const [id, rec] of Object.entries(band35Enrichment)) {
    enrichmentByWordId.set(id, rec);
  }

  const rootByWordId = new Map<string, RootTreeEntry>();
  for (const entry of rootsIndex) {
    for (const wordId of entry.wordIds) {
      if (!rootByWordId.has(wordId)) {
        rootByWordId.set(wordId, entry);
      }
    }
  }

  const bandMetaById = new Map(LEVEL_BANDS.map((b) => [b.id, b] as const));

  const topics: SeoTopic[] = [];
  const topicsBySlug = new Map<string, SeoTopic>();
  const wordsBySlug = new Map<string, SeoWord>();
  const curatedFlagBySlug = new Map<string, boolean>();
  const wordIdToSlug = new Map<string, string>();
  const topicSlugsByWordSlug = new Map<string, string[]>();

  for (const topic of VOCABULARY_TOPICS) {
    const slug = topicToSlug(topic.id);
    const chapter = chapterMetaForTopic(topic.id, topic.band);
    const bandMeta = bandMetaById.get(topic.band);
    const bandLabel = bandMeta?.title ?? topic.band;
    const bandSubtitle = bandMeta?.subtitle ?? '';

    const topicWords: SeoTopicWordSummary[] = [];

    for (const w of topic.words) {
      const wSlug = wordToSlug(w.word);
      const enrichment = enrichmentByWordId.get(w.id);
      const rootInfo = rootByWordId.get(w.id);

      wordIdToSlug.set(w.id, wSlug);

      topicWords.push({
        id: w.id,
        slug: wSlug,
        word: w.word,
        ipa: w.ipa,
        vietnamese: w.vietnamese,
        partOfSpeech: w.partOfSpeech,
        example: w.example,
        exampleVi: w.exampleVi,
        emoji: enrichment?.visualCue?.emoji,
      });

      const topicRef: SeoWordTopicRef = {
        topicId: topic.id,
        topicSlug: slug,
        topicTitle: topic.title,
        topicTitleVi: topic.titleVi,
        band: topic.band,
        bandLabel,
      };

      const existing = wordsBySlug.get(wSlug);
      if (!existing) {
        const seoWord: SeoWord = {
          slug: wSlug,
          id: w.id,
          ids: [w.id],
          word: w.word,
          ipa: w.ipa,
          vietnamese: w.vietnamese,
          definitionEn: w.meanings?.en,
          partOfSpeech: w.partOfSpeech,
          example: w.example,
          exampleVi: w.exampleVi,
          collocation: w.collocation,
          hint: w.hint,
          band: w.band,
          bandLabel,
          bands: [w.band],
          topics: [topicRef],
          secondaryMeanings: [],
          visualCue: enrichment?.visualCue,
          sentenceBuilder: enrichment?.sentenceBuilder,
          wordWeb: enrichment?.wordWeb,
          mnemonic: enrichment?.mnemonic
            ? {
                soundBridge: enrichment.mnemonic.soundBridge,
                visualStory: enrichment.mnemonic.visualStory,
              }
            : undefined,
          etymology: enrichment?.etymology,
          rootInfo,
          relatedSlugs: [],
        };
        wordsBySlug.set(wSlug, seoWord);
        curatedFlagBySlug.set(wSlug, Boolean(enrichment?.mnemonic?.curated));
        topicSlugsByWordSlug.set(wSlug, [slug]);
      } else {
        if (!existing.ids.includes(w.id)) {
          existing.ids.push(w.id);
        }
        if (!existing.bands.includes(w.band)) {
          existing.bands.push(w.band);
        }
        if (!existing.topics.some((t) => t.topicId === topic.id)) {
          existing.topics.push(topicRef);
          const list = topicSlugsByWordSlug.get(wSlug);
          if (list) list.push(slug);
        }

        const isDifferentSense =
          w.vietnamese.trim().toLowerCase() !==
            existing.vietnamese.trim().toLowerCase() ||
          w.partOfSpeech !== existing.partOfSpeech ||
          w.example.trim() !== existing.example.trim();

        if (isDifferentSense) {
          existing.secondaryMeanings.push({
            id: w.id,
            vietnamese: w.vietnamese,
            definitionEn: w.meanings?.en,
            partOfSpeech: w.partOfSpeech,
            ipa: w.ipa,
            example: w.example,
            exampleVi: w.exampleVi,
            topicId: topic.id,
            topicSlug: slug,
            topicTitleVi: topic.titleVi,
            band: w.band,
          });
        }

        if (!existing.definitionEn && w.meanings?.en) {
          existing.definitionEn = w.meanings.en;
        }
        if (!existing.collocation && w.collocation) {
          existing.collocation = w.collocation;
        }
        if (!existing.hint && w.hint) {
          existing.hint = w.hint;
        }
        if (!existing.visualCue && enrichment?.visualCue) {
          existing.visualCue = enrichment.visualCue;
        }
        if (!existing.sentenceBuilder && enrichment?.sentenceBuilder) {
          existing.sentenceBuilder = enrichment.sentenceBuilder;
        }
        if (enrichment?.wordWeb) {
          existing.wordWeb = mergeWordWeb(existing.wordWeb, enrichment.wordWeb);
        }
        if (
          enrichment?.mnemonic &&
          (!existing.mnemonic ||
            (!curatedFlagBySlug.get(wSlug) && enrichment.mnemonic.curated))
        ) {
          existing.mnemonic = {
            soundBridge: enrichment.mnemonic.soundBridge,
            visualStory: enrichment.mnemonic.visualStory,
          };
          curatedFlagBySlug.set(wSlug, Boolean(enrichment.mnemonic.curated));
        }
        if (!existing.etymology && enrichment?.etymology) {
          existing.etymology = enrichment.etymology;
        }
        if (!existing.rootInfo && rootInfo) {
          existing.rootInfo = rootInfo;
        }
      }
    }

    const seoTopic: SeoTopic = {
      id: topic.id,
      slug,
      band: topic.band,
      bandLabel,
      bandSubtitle,
      title: topic.title,
      titleVi: topic.titleVi,
      description: topic.description,
      icon: topic.icon,
      chapterId: chapter.id,
      chapterTitle: chapter.title,
      chapterTheme: chapter.theme,
      wordCount: topicWords.length,
      words: topicWords,
    };

    topics.push(seoTopic);
    topicsBySlug.set(slug, seoTopic);
  }

  // Resolve relatedSlugs to valid canonical slugs in our catalog (excluding self).
  const words = Array.from(wordsBySlug.values());
  for (const word of words) {
    const relatedSet = new Set<string>();
    for (const relId of word.wordWeb?.relatedIds ?? []) {
      const relSlug = wordIdToSlug.get(relId);
      if (relSlug && relSlug !== word.slug && wordsBySlug.has(relSlug)) {
        relatedSet.add(relSlug);
      }
    }

    if (relatedSet.size < 3) {
      const primaryTopicSlug = word.topics[0]?.topicSlug;
      const primaryTopic = primaryTopicSlug
        ? topicsBySlug.get(primaryTopicSlug)
        : undefined;
      if (primaryTopic) {
        for (const sibling of primaryTopic.words) {
          if (sibling.slug !== word.slug && wordsBySlug.has(sibling.slug)) {
            relatedSet.add(sibling.slug);
            if (relatedSet.size >= 4) break;
          }
        }
      }
    }

    word.relatedSlugs = Array.from(relatedSet);
  }

  const games: SeoGame[] = GAMES.map((g) => {
    const group = gameGroup(g);
    return {
      id: g.id,
      slug: g.id,
      title: g.nameKey,
      description: g.descKey,
      category: g.category,
      categoryLabel: CATEGORY_LABEL_KEY[g.category],
      group,
      groupLabel: GROUP_TAG_KEY[group],
      tier: g.tier,
      access: g.access,
      source: g.source,
      ageGroups: g.ageGroups,
      ageGroupLabels: g.ageGroups.map((ag) => AGE_GROUP_LABELS[ag]),
      rulePills: RULE_PILLS[g.id] ?? [],
      isPixelArena: isPixelArenaId(g.id),
    };
  });

  const gamesBySlug = new Map(games.map((g) => [g.slug, g] as const));

  return {
    topics,
    topicsBySlug,
    words,
    wordsBySlug,
    games,
    gamesBySlug,
  };
}

function getCache(): CatalogCache {
  if (!cachedCatalog) {
    cachedCatalog = buildCatalog();
  }
  return cachedCatalog;
}

export function getAllTopicsSeo(): SeoTopic[] {
  return getCache().topics;
}

export function getTopicSeoBySlug(slug: string): SeoTopic | undefined {
  return getCache().topicsBySlug.get(topicToSlug(slug));
}

export function getAllWordsSeo(): SeoWord[] {
  return getCache().words;
}

export function getWordSeoBySlug(slug: string): SeoWord | undefined {
  return getCache().wordsBySlug.get(wordToSlug(slug));
}

export function getAllGamesSeo(): SeoGame[] {
  return getCache().games;
}

export function getGameSeoBySlug(slug: string): SeoGame | undefined {
  return getCache().gamesBySlug.get(slug.trim().toLowerCase());
}
