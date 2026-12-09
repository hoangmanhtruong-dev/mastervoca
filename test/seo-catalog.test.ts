import { describe, expect, it } from 'vitest';
import { VOCABULARY_TOPICS } from '@/data/vocabData';
import {
  getAllGamesSeo,
  getAllTopicsSeo,
  getAllWordsSeo,
  getGameSeoBySlug,
  getTopicSeoBySlug,
  getWordSeoBySlug,
  topicToSlug,
  wordToSlug,
} from '@/lib/seo/catalog';

describe('SEO catalog (src/lib/seo/catalog.ts)', () => {
  it('normalizes wordToSlug and topicToSlug into clean URL-safe slugs', () => {
    expect(wordToSlug('  Hello World!  ')).toBe('hello-world');
    expect(wordToSlug('ice-cream')).toBe('ice-cream');
    expect(wordToSlug("don't give up")).toBe('don-t-give-up');
    expect(wordToSlug('  A / B -- C  ')).toBe('a-b-c');

    expect(topicToSlug('band-0-greetings')).toBe('band-0-greetings');
    expect(topicToSlug('  Band_35/Travel!  ')).toBe('band-35-travel');
  });

  it('returns all 102 topics with valid chapter metadata, band labels, and word summaries', () => {
    const topics = getAllTopicsSeo();
    expect(topics).toHaveLength(102);

    const slugSet = new Set<string>();
    for (const topic of topics) {
      expect(topic.slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      expect(slugSet.has(topic.slug), `Duplicate topic slug: ${topic.slug}`).toBe(false);
      slugSet.add(topic.slug);

      expect(topic.chapterId.length).toBeGreaterThan(0);
      expect(topic.chapterTitle.length).toBeGreaterThan(0);
      expect(topic.bandLabel.length).toBeGreaterThan(0);
      expect(topic.wordCount).toBe(topic.words.length);
      expect(topic.wordCount).toBeGreaterThan(0);

      for (const w of topic.words) {
        expect(w.slug).toBe(wordToSlug(w.word));
        expect(w.slug.length).toBeGreaterThan(0);
      }

      expect(getTopicSeoBySlug(topic.slug)).toBe(topic);
    }

    expect(getTopicSeoBySlug('non-existent-topic-xyz')).toBeUndefined();
  });

  it('consolidates all 1345 words into ~1322 unique canonical slugs with ZERO duplicates', () => {
    const rawWordCount = VOCABULARY_TOPICS.reduce((sum, t) => sum + t.words.length, 0);
    expect(rawWordCount).toBe(1345);

    const words = getAllWordsSeo();
    expect(words.length).toBeGreaterThanOrEqual(1300);
    expect(words.length).toBeLessThanOrEqual(1345);

    const slugSet = new Set<string>();
    const coveredIds = new Set<string>();
    let multiTopicWords = 0;

    for (const w of words) {
      expect(w.slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      expect(slugSet.has(w.slug), `Duplicate word slug: ${w.slug}`).toBe(false);
      slugSet.add(w.slug);

      expect(w.ids.length).toBeGreaterThanOrEqual(1);
      expect(w.topics.length).toBeGreaterThanOrEqual(1);
      if (w.topics.length > 1) multiTopicWords++;

      for (const id of w.ids) {
        coveredIds.add(id);
      }
    }

    expect(coveredIds.size).toBe(rawWordCount);
    expect(multiTopicWords).toBeGreaterThan(0);
  });

  it('attaches enrichment (mnemonic, wordWeb, sentenceBuilder, visualCue), rootInfo, and valid relatedSlugs', () => {
    const words = getAllWordsSeo();
    const slugSet = new Set(words.map((w) => w.slug));

    let withRoots = 0;
    for (const w of words) {
      expect(w.visualCue?.emoji.trim().length, w.slug).toBeGreaterThan(0);
      expect(w.mnemonic?.soundBridge.trim().length, w.slug).toBeGreaterThan(0);
      expect(w.mnemonic?.visualStory.trim().length, w.slug).toBeGreaterThan(0);
      expect(w.sentenceBuilder?.sentence.trim().length, w.slug).toBeGreaterThan(0);
      expect(w.sentenceBuilder?.vi.trim().length, w.slug).toBeGreaterThan(0);
      expect(w.wordWeb, w.slug).toBeDefined();

      if (w.rootInfo) {
        withRoots++;
        expect(w.rootInfo.root.trim().length).toBeGreaterThan(0);
        expect(w.rootInfo.meaningVi.trim().length).toBeGreaterThan(0);
      }

      expect(w.relatedSlugs.length, w.slug).toBeGreaterThanOrEqual(3);
      for (const relSlug of w.relatedSlugs) {
        expect(relSlug, `${w.slug} self-link`).not.toBe(w.slug);
        expect(slugSet.has(relSlug), `${w.slug} -> invalid relatedSlug ${relSlug}`).toBe(true);
      }
    }

    expect(withRoots).toBeGreaterThan(50);

    // Roundtrip lookup by canonical slug and unnormalized word input
    const hello = getWordSeoBySlug('hello');
    expect(hello).toBeDefined();
    expect(hello?.word.toLowerCase()).toBe('hello');
    expect(getWordSeoBySlug('  Hello! ')).toBe(hello);
    expect(getWordSeoBySlug('definitely-not-a-word-xyz')).toBeUndefined();
  });

  it('returns all 19 games with 4 Pixel Arenas and valid roundtrip lookups', () => {
    const games = getAllGamesSeo();
    expect(games).toHaveLength(19);

    const pixelArenas = games.filter((g) => g.isPixelArena);
    expect(pixelArenas).toHaveLength(4);
    expect(pixelArenas.map((g) => g.slug).sort()).toEqual([
      'endless',
      'lane-runner',
      'weekly-boss',
      'wordle',
    ]);

    const slugSet = new Set<string>();
    for (const g of games) {
      expect(slugSet.has(g.slug)).toBe(false);
      slugSet.add(g.slug);

      expect(g.title.trim().length).toBeGreaterThan(0);
      expect(g.description.trim().length).toBeGreaterThan(0);
      expect(g.categoryLabel.trim().length).toBeGreaterThan(0);
      expect(g.ageGroups.length).toBeGreaterThan(0);
      expect(g.ageGroupLabels).toHaveLength(g.ageGroups.length);

      expect(getGameSeoBySlug(g.slug)).toBe(g);
    }

    expect(getGameSeoBySlug('unknown-game-xyz')).toBeUndefined();
  });
});
