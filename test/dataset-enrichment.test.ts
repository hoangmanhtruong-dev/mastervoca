// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { VOCABULARY_TOPICS } from '@/data/vocabData';
import type { RootTreeEntry, WordEnrichment } from '@/types/vocab';
import { VOCAB_SVG_SCENES, VocabSvgArt, resolveSvgScene } from '@/components/study/VocabSvgArt';
import {
  CUSTOM_MNEMONICS_STORAGE_KEY,
  clearVocabLoaderCache,
  getCustomMnemonic,
  getWordEnrichmentSync,
  loadBandEnrichment,
  loadRootsIndex,
  saveCustomMnemonic,
} from '@/lib/learning/vocabLoader';

const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'public/data');

const band0Json = JSON.parse(
  fs.readFileSync(path.join(DATA_DIR, 'enrichment-band-0.json'), 'utf8')
) as Record<string, WordEnrichment>;

const band35Json = JSON.parse(
  fs.readFileSync(path.join(DATA_DIR, 'enrichment-band-35.json'), 'utf8')
) as Record<string, WordEnrichment & { mnemonic: WordEnrichment['mnemonic'] & { curated?: boolean } }>;

const rootsJson = JSON.parse(
  fs.readFileSync(path.join(DATA_DIR, 'roots-index.json'), 'utf8')
) as RootTreeEntry[];

const allWords = VOCABULARY_TOPICS.flatMap((t) => t.words);
const allWordIdSet = new Set(allWords.map((w) => w.id));
const band0Words = allWords.filter((w) => w.band === '0-3.0');
const band35Words = allWords.filter((w) => w.band === '3.5-5.0');

describe('Dataset Enrichment JSON (Pha 3 · 2 Band 0–3.0 & 3.5–4.5)', () => {
  it('phủ 100% wordId cho cả 2 Band, không thiếu, không thừa, không trùng ID', () => {
    expect(Object.keys(band0Json)).toHaveLength(band0Words.length);
    expect(Object.keys(band35Json)).toHaveLength(band35Words.length);

    for (const w of band0Words) {
      expect(band0Json[w.id], `Thiếu ${w.id} trong band 0`).toBeDefined();
      expect(band0Json[w.id].wordId).toBe(w.id);
    }

    for (const w of band35Words) {
      expect(band35Json[w.id], `Thiếu ${w.id} trong band 35`).toBeDefined();
      expect(band35Json[w.id].wordId).toBe(w.id);
    }

    const overlap = Object.keys(band0Json).filter((id) => Object.prototype.hasOwnProperty.call(band35Json, id));
    expect(overlap).toEqual([]);
  });

  it('mọi bản ghi đều có visualCue, sentenceBuilder khớp câu gốc (3–9 chips), wordWeb và mnemonic hợp lệ', () => {
    const combined = [...Object.values(band0Json), ...Object.values(band35Json)];
    expect(combined).toHaveLength(allWords.length);

    for (const rec of combined) {
      expect(rec.visualCue.emoji.trim().length, rec.wordId).toBeGreaterThan(0);
      if (rec.visualCue.imageUrl) {
        const imgPath = path.join(ROOT_DIR, 'public', rec.visualCue.imageUrl.replace(/^\/+/, ''));
        expect(fs.existsSync(imgPath), `${rec.wordId} -> ${rec.visualCue.imageUrl}`).toBe(true);
      }

      const { sentence, vi, chunks } = rec.sentenceBuilder;
      expect(sentence.trim().length, rec.wordId).toBeGreaterThan(0);
      expect(vi.trim().length, rec.wordId).toBeGreaterThan(0);
      expect(chunks.length, rec.wordId).toBeGreaterThanOrEqual(3);
      expect(chunks.length, rec.wordId).toBeLessThanOrEqual(9);
      const expectedCore = sentence.trim().replace(/[.!?]+$/, '').trim();
      expect(chunks.join(' ').trim(), rec.wordId).toBe(expectedCore);

      expect(rec.wordWeb.relatedIds?.length ?? 0, rec.wordId).toBeGreaterThanOrEqual(3);
      for (const relId of rec.wordWeb.relatedIds ?? []) {
        expect(relId).not.toBe(rec.wordId);
        expect(allWordIdSet.has(relId), `${rec.wordId} -> ${relId}`).toBe(true);
      }

      expect(rec.mnemonic.soundBridge.trim().length, rec.wordId).toBeGreaterThan(0);
      expect(rec.mnemonic.visualStory.trim().length, rec.wordId).toBeGreaterThan(0);
    }
  });

  it('roots-index.json có ≥ 45 gốc từ hợp lệ và 100% wordIds trỏ tới từ có thật trong 2 Band', () => {
    expect(Array.isArray(rootsJson)).toBe(true);
    expect(rootsJson.length).toBeGreaterThanOrEqual(45);

    const seenIds = new Set<string>();
    for (const entry of rootsJson) {
      expect(seenIds.has(entry.id), `Trùng root id: ${entry.id}`).toBe(false);
      seenIds.add(entry.id);

      expect(entry.root.trim().length).toBeGreaterThan(0);
      expect(['Latin', 'Greek', 'Old English', 'French']).toContain(entry.origin);
      expect(entry.meaningVi.trim().length).toBeGreaterThan(0);
      expect(entry.description.trim().length).toBeGreaterThan(0);
      expect(entry.wordIds.length).toBeGreaterThan(0);

      for (const wid of entry.wordIds) {
        expect(allWordIdSet.has(wid), `Root ${entry.id} trỏ tới wordId không có thật: ${wid}`).toBe(true);
      }
    }
  });

  it('phủ 100% 795/795 Band 3.5–4.5 curated Keyword Method & Word Web chuẩn hóa', () => {
    const curatedMnemonicsPath = path.join(ROOT_DIR, 'tools/data/curated-band35-mnemonics.json');
    const curatedWordWebPath = path.join(ROOT_DIR, 'tools/data/curated-band35-wordweb.json');
    const curatedSgk35Path = path.join(ROOT_DIR, 'tools/data/curated-sgk35-enrichment.json');
    const curatedYlePath = path.join(ROOT_DIR, 'tools/data/curated-yle-enrichment.json');
    expect(fs.existsSync(curatedMnemonicsPath)).toBe(true);
    expect(fs.existsSync(curatedWordWebPath)).toBe(true);
    expect(fs.existsSync(curatedSgk35Path)).toBe(true);
    expect(fs.existsSync(curatedYlePath)).toBe(true);

    const curatedMnemonics = JSON.parse(fs.readFileSync(curatedMnemonicsPath, 'utf8')) as Record<string, unknown>;
    const curatedWordWeb = JSON.parse(fs.readFileSync(curatedWordWebPath, 'utf8')) as Record<string, unknown>;
    const curatedSgk35 = JSON.parse(fs.readFileSync(curatedSgk35Path, 'utf8')) as Record<string, { mnemonic?: unknown; wordWeb?: unknown }>;
    const curatedYle = JSON.parse(fs.readFileSync(curatedYlePath, 'utf8')) as Record<string, { mnemonic?: unknown; wordWeb?: unknown }>;

    const mergedMnemonics = { ...curatedMnemonics };
    const mergedWordWeb = { ...curatedWordWeb };
    for (const extra of [curatedSgk35, curatedYle]) {
      for (const [id, entry] of Object.entries(extra)) {
        if (entry?.mnemonic) mergedMnemonics[id] = entry.mnemonic;
        if (entry?.wordWeb) mergedWordWeb[id] = entry.wordWeb;
      }
    }

    expect(Object.keys(mergedMnemonics)).toHaveLength(band35Words.length);
    expect(Object.keys(mergedWordWeb)).toHaveLength(band35Words.length);

    for (const w of band35Words) {
      const rec = band35Json[w.id];
      expect(rec.mnemonic.curated, `Thiếu curated: true ở ${w.id}`).toBe(true);
      const semanticGroups = [
        rec.wordWeb.synonyms?.length ?? 0,
        rec.wordWeb.antonyms?.length ?? 0,
        rec.wordWeb.wordFamily?.length ?? 0,
        rec.wordWeb.collocations?.length ?? 0,
      ].filter((count) => count > 0).length;
      expect(semanticGroups, `WordWeb thiếu nhóm học thuật ở ${w.id}`).toBeGreaterThanOrEqual(2);
    }
  });
});

describe('VocabSvgArt (14 bối cảnh SVG Vector nhẹ + ưu tiên ảnh /kids/ có fallback)', () => {
  afterEach(() => {
    cleanup();
  });

  it('ánh xạ đầy đủ 14 bối cảnh chủ đề SVG và render SVG + emoji sắc nét', () => {
    expect(VOCAB_SVG_SCENES).toHaveLength(14);
    expect(resolveSvgScene('band-35-nature')).toBe('nature');
    expect(resolveSvgScene('band-35-travel')).toBe('travel');
    expect(resolveSvgScene('band-35-tech')).toBe('tech');
    expect(resolveSvgScene('band-35-culinary')).toBe('food');
    expect(resolveSvgScene('band-35-weather-climate')).toBe('weather');

    render(
      React.createElement(VocabSvgArt, {
        testId: 'svg-art-card',
        emoji: '🌋',
        palette: 'emerald',
        topicId: 'band-35-geography',
        size: 'md',
      })
    );

    const card = screen.getByTestId('svg-art-card');
    expect(card.dataset.artMode).toBe('svg');
    expect(card.dataset.scene).toBe('nature');
    expect(card.textContent).toContain('🌋');
    expect(card.querySelector('svg')).toBeTruthy();
  });

  it('ưu tiên ảnh /kids/<slug>.png và tự động fallback sang SVG Vector khi ảnh lỗi', () => {
    render(
      React.createElement(VocabSvgArt, {
        testId: 'img-art-card',
        emoji: '🐱',
        imageUrl: '/kids/cat.png',
        alt: 'cat',
        palette: 'orange',
        topicId: 'band-0-pets',
        size: 'sm',
      })
    );

    const card = screen.getByTestId('img-art-card');
    expect(card.dataset.artMode).toBe('image');
    const img = card.querySelector('img') as HTMLImageElement;
    expect(img).toBeTruthy();
    expect(img.getAttribute('src')).toBe('/kids/cat.png');

    fireEvent.error(img);

    const fallback = screen.getByTestId('img-art-card');
    expect(fallback.dataset.artMode).toBe('svg');
    expect(fallback.dataset.scene).toBe('animals');
    expect(fallback.textContent).toContain('🐱');
    expect(fallback.querySelector('svg')).toBeTruthy();
  });
});

describe('vocabLoader (cache, deduplicate promise & custom mnemonic localStorage)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    clearVocabLoaderCache();
    window.localStorage.clear();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('loadBandEnrichment cache kết quả và deduplicate các lệnh fetch gọi song song', async () => {
    const sampleId = band0Words[0].id;
    const mockPayload = { [sampleId]: band0Json[sampleId] };

    const fetchMock = vi.fn().mockImplementation(async (url: string) => {
      expect(url).toBe('/data/enrichment-band-0.json');
      return new Response(JSON.stringify(mockPayload), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    expect(getWordEnrichmentSync(sampleId)).toBeUndefined();

    const [r1, r2] = await Promise.all([
      loadBandEnrichment('0-3.0'),
      loadBandEnrichment('0-3.0'),
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(r1).toBe(r2);
    expect(r1[sampleId].wordId).toBe(sampleId);

    // Gọi lần 3 đọc thẳng từ in-memory cache
    const r3 = await loadBandEnrichment('0-3.0');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(r3).toBe(r1);

    // getWordEnrichmentSync hoạt động sau khi đã tải
    expect(getWordEnrichmentSync(sampleId)?.wordId).toBe(sampleId);
  });

  it('loadRootsIndex cache kết quả và deduplicate promise', async () => {
    const mockRoots = rootsJson.slice(0, 3);
    const fetchMock = vi.fn().mockImplementation(async (url: string) => {
      expect(url).toBe('/data/roots-index.json');
      return new Response(JSON.stringify(mockRoots), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const [a, b] = await Promise.all([loadRootsIndex(), loadRootsIndex()]);
    const c = await loadRootsIndex();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(a).toBe(b);
    expect(c).toBe(a);
    expect(a).toHaveLength(3);
  });

  it('saveCustomMnemonic & getCustomMnemonic lưu/xóa vào localStorage và tự động gộp vào getWordEnrichmentSync', async () => {
    const sampleId = band35Words[0].id;
    const mockPayload = { [sampleId]: band35Json[sampleId] };

    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(mockPayload), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    ) as unknown as typeof fetch;

    await loadBandEnrichment('3.5-5.0');

    expect(getCustomMnemonic(sampleId)).toBeUndefined();
    saveCustomMnemonic(sampleId, '  Mẹo riêng của bé: nhớ điểm đến Đà Nẵng!  ');
    expect(getCustomMnemonic(sampleId)).toBe('Mẹo riêng của bé: nhớ điểm đến Đà Nẵng!');

    const storedRaw = window.localStorage.getItem(CUSTOM_MNEMONICS_STORAGE_KEY);
    expect(storedRaw).toContain(sampleId);

    const enriched = getWordEnrichmentSync(sampleId);
    expect(enriched?.mnemonic.customNote).toBe('Mẹo riêng của bé: nhớ điểm đến Đà Nẵng!');

    // Lưu chuỗi rỗng sẽ xóa mẹo cá nhân
    saveCustomMnemonic(sampleId, '   ');
    expect(getCustomMnemonic(sampleId)).toBeUndefined();
    expect(getWordEnrichmentSync(sampleId)?.mnemonic.customNote).toBeUndefined();
  });
});
