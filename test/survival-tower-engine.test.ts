import { describe, expect, it } from 'vitest';
import {
  buildBossShieldPrompts,
  buildHardWordsPool,
  buildTowerQuestion,
  buildTowerWordPool,
  getBiomeIdForFloor,
  getEffectiveDurationMs,
  isBossFloor,
  isFinalSprintBoss,
  pickQuestionType,
  resolveKidsImageUrl,
  rollFloorQuest,
  type TowerQuestionType,
  type TowerWordItem,
} from '@/lib/games/survivalTower';
import {
  canCastSkill,
  computeRelicModifiers,
  draftRelics,
  getEffectiveSkillCost,
  TOWER_RELICS,
  TOWER_SKILLS,
  type TowerRelicId,
} from '@/lib/games/survivalTowerRelics';
import type { VocabWord, WordEnrichment } from '@/types/vocab';
import { emptyStats, makeWord } from './helpers';

function makeSeededRng(seed = 42): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

const SAMPLE_VOCAB: VocabWord[] = [
  makeWord('w-apple', 'apple', {
    vietnamese: 'quả táo',
    example: 'I eat a fresh apple every morning.',
    exampleVi: 'Tôi ăn một quả táo tươi mỗi sáng.',
  }),
  makeWord('w-tiger', 'tiger', {
    vietnamese: 'con hổ',
    example: 'The tiger runs fast in the forest.',
    exampleVi: 'Con hổ chạy nhanh trong rừng.',
  }),
  makeWord('w-cloud', 'cloud', {
    vietnamese: 'đám mây',
    example: 'A white cloud floats in the sky.',
    exampleVi: 'Một đám mây trắng trôi trên bầu trời.',
  }),
  makeWord('w-castle', 'castle', {
    vietnamese: 'lâu đài',
    example: 'The old castle stands on the hill.',
    exampleVi: 'Lâu đài cổ đứng trên ngọn đồi.',
  }),
  makeWord('w-river', 'river', {
    vietnamese: 'dòng sông',
    example: 'Boats sail along the river.',
    exampleVi: 'Thuyền đi dọc theo dòng sông.',
  }),
  makeWord('w-planet', 'planet', {
    vietnamese: 'hành tinh',
    example: 'Earth is a blue planet.',
    exampleVi: 'Trái Đất là một hành tinh xanh.',
  }),
  makeWord('w-bridge', 'bridge', {
    vietnamese: 'cây cầu',
    example: 'We walk across the stone bridge.',
    exampleVi: 'Chúng tôi đi qua cây cầu đá.',
  }),
  makeWord('w-lantern', 'lantern', {
    vietnamese: 'đèn lồng',
    example: 'She carries a red lantern.',
    exampleVi: 'Cô ấy cầm một chiếc đèn lồng đỏ.',
  }),
  makeWord('w-compass', 'compass', {
    vietnamese: 'la bàn',
    example: 'The compass points north.',
    exampleVi: 'Chiếc la bàn chỉ hướng bắc.',
  }),
  makeWord('w-volcano', 'volcano', {
    vietnamese: 'núi lửa',
    example: 'Smoke rises from the volcano.',
    exampleVi: 'Khói bốc lên từ núi lửa.',
  }),
];

const SAMPLE_POOL: TowerWordItem[] = buildTowerWordPool(SAMPLE_VOCAB, 2);

const SAMPLE_ENRICHMENT: Record<string, WordEnrichment> = {
  'w-apple': {
    wordId: 'w-apple',
    visualCue: { emoji: '🍎', imageUrl: '/kids/apple.svg' },
    sentenceBuilder: {
      sentence: 'She slices a sweet apple for lunch.',
      vi: 'Cô ấy cắt một quả táo ngọt cho bữa trưa.',
      chunks: ['She', 'slices', 'a', 'sweet', 'apple', 'for', 'lunch.'],
    },
    wordWeb: { synonyms: ['fruit'] },
    mnemonic: { soundBridge: 'áp-pồ', visualStory: 'Táo đỏ mọng' },
  },
};

describe('survivalTower: biomes, boss floors, and quests', () => {
  it('maps floor numbers to the 5 evolving biomes accurately', () => {
    expect(getBiomeIdForFloor(0)).toBe('stone');
    expect(getBiomeIdForFloor(1)).toBe('stone');
    expect(getBiomeIdForFloor(5)).toBe('stone');
    expect(getBiomeIdForFloor(6)).toBe('frost');
    expect(getBiomeIdForFloor(10)).toBe('frost');
    expect(getBiomeIdForFloor(11)).toBe('magma');
    expect(getBiomeIdForFloor(15)).toBe('magma');
    expect(getBiomeIdForFloor(16)).toBe('sky');
    expect(getBiomeIdForFloor(20)).toBe('sky');
    expect(getBiomeIdForFloor(21)).toBe('cosmic');
    expect(getBiomeIdForFloor(50)).toBe('cosmic');
  });

  it('detects boss floors every 5th floor and Final Sprint Boss at floor 15', () => {
    expect(isBossFloor(1, 'endless')).toBe(false);
    expect(isBossFloor(4, 'endless')).toBe(false);
    expect(isBossFloor(5, 'endless')).toBe(true);
    expect(isBossFloor(10, 'endless')).toBe(true);
    expect(isBossFloor(15, 'endless')).toBe(true);
    expect(isBossFloor(20, 'endless')).toBe(true);

    expect(isBossFloor(15, 'sprint-15')).toBe(true);
    expect(isBossFloor(20, 'sprint-15')).toBe(false);
    expect(isFinalSprintBoss(15, 'sprint-15')).toBe(true);
    expect(isFinalSprintBoss(15, 'endless')).toBe(false);
    expect(isBossFloor(10, 'hard-words')).toBe(true);
  });

  it('rolls appropriate floor quests for normal and boss floors', () => {
    const bossQuest = rollFloorQuest(5, 2);
    expect(bossQuest.kind).toBe('boss-clean');
    expect(bossQuest.bonusScore).toBeGreaterThan(0);

    // Age 0 should never get no-hint quest
    for (let wave = 1; wave <= 12; wave++) {
      if (wave % 5 === 0) continue;
      const q = rollFloorQuest(wave, 0);
      expect(q.kind).not.toBe('no-hint');
    }

    const age2Quests = new Set(
      [1, 2, 3, 4].map((w) => rollFloorQuest(w, 2).kind)
    );
    expect(age2Quests.has('fast-answer')).toBe(true);
    expect(age2Quests.has('keep-combo')).toBe(true);
    expect(age2Quests.has('no-hint')).toBe(true);
  });
});

describe('survivalTower: pickQuestionType & duration', () => {
  it('returns classic signature types when varietyEnabled is false or wave === 1', () => {
    expect(pickQuestionType(0, 1, null, true)).toBe('listen-picture');
    expect(pickQuestionType(1, 1, null, true)).toBe('pick-word');
    expect(pickQuestionType(2, 1, null, true)).toBe('reverse-recall');

    expect(pickQuestionType(0, 4, 'listen-picture', false)).toBe('listen-picture');
    expect(pickQuestionType(1, 4, 'pick-word', false)).toBe('pick-word');
    expect(pickQuestionType(2, 4, 'reverse-recall', false)).toBe('reverse-recall');
  });

  it('rotates cleanly across age-appropriate mechanics without repeating lastType back-to-back', () => {
    const allowed: Record<0 | 1 | 2, Set<TowerQuestionType>> = {
      0: new Set(['listen-picture', 'phonics-gap']),
      1: new Set(['pick-word', 'listen-picture', 'phonics-gap', 'letter-scramble', 'speed-tf', 'quick-pairs']),
      2: new Set(['reverse-recall', 'phonics-gap', 'letter-scramble', 'context-cloze', 'speed-tf', 'quick-pairs']),
    };

    for (const age of [0, 1, 2] as const) {
      let last: TowerQuestionType | null = null;
      const seen = new Set<TowerQuestionType>();
      for (let wave = 1; wave <= 12; wave++) {
        const next = pickQuestionType(age, wave, last, true);
        expect(allowed[age].has(next)).toBe(true);
        if (wave > 1) {
          expect(next).not.toBe(last);
        }
        seen.add(next);
        last = next;
      }
      // Every mechanic in the age pool should be visited over 12 waves
      expect(seen.size).toBe(allowed[age].size);
    }
  });

  it('computes effective duration with wave scaling, type multiplier, and relic durationMult', () => {
    const base = getEffectiveDurationMs(2, 1, 'reverse-recall', 1);
    const later = getEffectiveDurationMs(2, 10, 'reverse-recall', 1);
    expect(later).toBeLessThan(base);

    const fastTf = getEffectiveDurationMs(2, 1, 'speed-tf', 1);
    const pairs = getEffectiveDurationMs(2, 1, 'quick-pairs', 1);
    expect(fastTf).toBeLessThan(base);
    expect(pairs).toBeGreaterThan(base);

    const withHourglass = getEffectiveDurationMs(2, 1, 'reverse-recall', 1.2);
    expect(withHourglass).toBeGreaterThan(base);
  });
});

describe('survivalTower: all 8 question builders & KIDS_IMAGES resolution', () => {
  it('resolves kids SVG paths via KIDS_IMAGES[slug]', () => {
    expect(resolveKidsImageUrl('apple')).toBe('/kids/apple.svg');
    expect(resolveKidsImageUrl('tiger')).toBe('/kids/tiger.svg');
    expect(resolveKidsImageUrl('non-existent-slug-xyz')).toBeUndefined();
  });

  it('builds listen-picture with 2 choices for Age 0, 3 for Age 1, and resolves SVG imageUrl', () => {
    const q0 = buildTowerQuestion({
      pool: SAMPLE_POOL,
      ageGroup: 0,
      wave: 1,
      type: 'listen-picture',
      rng: makeSeededRng(1),
    });
    expect(q0.type).toBe('listen-picture');
    if (q0.type === 'listen-picture') {
      expect(q0.autoSpeak).toBe(true);
      expect(q0.choices).toHaveLength(2);
      expect(q0.choices.some((c) => c.id === q0.target.id)).toBe(true);
    }

    const appleOnlyPool = SAMPLE_POOL.filter((w) => w.word === 'apple' || w.word === 'tiger');
    const qApple = buildTowerQuestion({
      pool: appleOnlyPool,
      ageGroup: 0,
      wave: 2,
      type: 'listen-picture',
      lastWordId: 'w-tiger',
      rng: makeSeededRng(2),
    });
    expect(qApple.target.word).toBe('apple');
    expect(qApple.target.imageUrl).toBe('/kids/apple.svg');

    const q1 = buildTowerQuestion({
      pool: SAMPLE_POOL,
      ageGroup: 1,
      wave: 2,
      type: 'listen-picture',
      rng: makeSeededRng(3),
    });
    if (q1.type === 'listen-picture') {
      expect(q1.choices).toHaveLength(3);
    }
  });

  it('builds pick-word with 3 distinct choices including target', () => {
    const q = buildTowerQuestion({
      pool: SAMPLE_POOL,
      ageGroup: 1,
      wave: 1,
      type: 'pick-word',
      rng: makeSeededRng(4),
    });
    expect(q.type).toBe('pick-word');
    if (q.type === 'pick-word') {
      expect(q.choices).toHaveLength(3);
      expect(new Set(q.choices.map((c) => c.id)).size).toBe(3);
      expect(q.choices.some((c) => c.id === q.target.id)).toBe(true);
      expect(q.promptVi).toBe(q.target.vi);
    }
  });

  it('builds phonics-gap with valid mask, missingLetter, and distinct options', () => {
    const q0 = buildTowerQuestion({
      pool: SAMPLE_POOL,
      ageGroup: 0,
      wave: 2,
      type: 'phonics-gap',
      rng: makeSeededRng(5),
    });
    expect(q0.type).toBe('phonics-gap');
    if (q0.type === 'phonics-gap') {
      expect(q0.missingIndex).toBe(0);
      expect(q0.maskedWord[0]).toBe('_');
      expect(q0.options).toHaveLength(3);
      expect(q0.options).toContain(q0.missingLetter);
      expect(new Set(q0.options).size).toBe(3);
    }

    const q2 = buildTowerQuestion({
      pool: SAMPLE_POOL,
      ageGroup: 2,
      wave: 3,
      type: 'phonics-gap',
      rng: makeSeededRng(6),
    });
    if (q2.type === 'phonics-gap') {
      expect(q2.options).toHaveLength(4);
      expect(q2.options).toContain(q2.missingLetter);
      expect(q2.maskedWord[q2.missingIndex]).toBe('_');
      const restored =
        q2.maskedWord.slice(0, q2.missingIndex) +
        q2.missingLetter +
        q2.maskedWord.slice(q2.missingIndex + 1);
      expect(restored).toBe(q2.target.word.toLowerCase());
    }
  });

  it('builds letter-scramble with shuffled tiles that reconstruct the exact answer', () => {
    const q = buildTowerQuestion({
      pool: SAMPLE_POOL,
      ageGroup: 2,
      wave: 3,
      type: 'letter-scramble',
      rng: makeSeededRng(7),
    });
    expect(q.type).toBe('letter-scramble');
    if (q.type === 'letter-scramble') {
      const joined = q.tiles.map((t) => t.char).join('');
      expect(joined).not.toBe(q.answer);
      expect(Array.from(joined).sort().join('')).toBe(Array.from(q.answer).sort().join(''));
      expect(q.promptVi).toBe(q.target.vi);
    }
  });

  it('builds context-cloze from enrichment, example, or deterministic fallback', () => {
    // 1. Enrichment source
    const applePool = SAMPLE_POOL.filter((w) => w.id === 'w-apple' || w.id === 'w-tiger' || w.id === 'w-cloud' || w.id === 'w-castle');
    const qEnriched = buildTowerQuestion({
      pool: applePool,
      ageGroup: 2,
      wave: 4,
      type: 'context-cloze',
      enrichmentMap: SAMPLE_ENRICHMENT,
      rng: () => 0, // picks index 0 -> w-apple
    });
    expect(qEnriched.type).toBe('context-cloze');
    if (qEnriched.type === 'context-cloze') {
      expect(qEnriched.source).toBe('enrichment');
      expect(qEnriched.sentence).toContain('_____');
      expect(qEnriched.sentence.toLowerCase()).not.toContain('apple');
      expect(qEnriched.choices).toHaveLength(4);
      expect(qEnriched.choices.some((c) => c.id === 'w-apple')).toBe(true);
    }

    // 2. Example fallback when enrichment is absent
    const qExample = buildTowerQuestion({
      pool: applePool,
      ageGroup: 2,
      wave: 4,
      type: 'context-cloze',
      rng: () => 0,
    });
    if (qExample.type === 'context-cloze') {
      expect(qExample.source).toBe('example');
      expect(qExample.sentence).toContain('_____');
    }

    // 3. Deterministic fallback when neither enrichment nor example contains the word
    const barePool: TowerWordItem[] = [
      { id: 'b1', word: 'nebula', vi: 'tinh vân', emoji: '🌌' },
      { id: 'b2', word: 'comet', vi: 'sao chổi', emoji: '☄️' },
      { id: 'b3', word: 'orbit', vi: 'quỹ đạo', emoji: '🪐' },
    ];
    const qFallback = buildTowerQuestion({
      pool: barePool,
      ageGroup: 1,
      wave: 4,
      type: 'context-cloze',
      rng: () => 0,
    });
    if (qFallback.type === 'context-cloze') {
      expect(qFallback.source).toBe('fallback');
      expect(qFallback.sentence).toContain('_____');
      expect(qFallback.choices).toHaveLength(3);
    }
  });

  it('builds speed-tf with accurate isMatch flag and shownVi', () => {
    const qTrue = buildTowerQuestion({
      pool: SAMPLE_POOL,
      ageGroup: 2,
      wave: 5,
      type: 'speed-tf',
      rng: () => 0.9, // >= 0.5 -> match
    });
    expect(qTrue.type).toBe('speed-tf');
    if (qTrue.type === 'speed-tf') {
      expect(qTrue.isMatch).toBe(true);
      expect(qTrue.shownVi).toBe(qTrue.target.vi);
    }

    const qFalse = buildTowerQuestion({
      pool: SAMPLE_POOL,
      ageGroup: 2,
      wave: 5,
      type: 'speed-tf',
      rng: () => 0.1, // < 0.5 -> mismatch
    });
    if (qFalse.type === 'speed-tf') {
      expect(qFalse.isMatch).toBe(false);
      expect(qFalse.shownVi).not.toBe(qFalse.target.vi);
      expect(qFalse.distractorWord).toBeDefined();
    }
  });

  it('builds quick-pairs with 3 distinct pairs and matching left/right IDs', () => {
    const q = buildTowerQuestion({
      pool: SAMPLE_POOL,
      ageGroup: 2,
      wave: 6,
      type: 'quick-pairs',
      rng: makeSeededRng(11),
    });
    expect(q.type).toBe('quick-pairs');
    if (q.type === 'quick-pairs') {
      expect(q.pairs).toHaveLength(3);
      expect(q.leftItems).toHaveLength(3);
      expect(q.rightItems).toHaveLength(3);
      const pairIds = new Set(q.pairs.map((p) => p.id));
      expect(pairIds.size).toBe(3);
      expect(new Set(q.leftItems.map((i) => i.id))).toEqual(pairIds);
      expect(new Set(q.rightItems.map((i) => i.id))).toEqual(pairIds);
    }
  });

  it('builds reverse-recall with answer, wordLength, and hintPrefix', () => {
    const q = buildTowerQuestion({
      pool: SAMPLE_POOL,
      ageGroup: 2,
      wave: 1,
      type: 'reverse-recall',
      rng: () => 0,
    });
    expect(q.type).toBe('reverse-recall');
    if (q.type === 'reverse-recall') {
      expect(q.answer).toBe('apple');
      expect(q.wordLength).toBe(5);
      expect(q.hintPrefix).toBe('ap');
      expect(q.promptVi).toBe('quả táo');
    }
  });
});

describe('survivalTower: buildBossShieldPrompts & buildHardWordsPool', () => {
  it('returns 3 prompts on regular boss floors and 4 prompts at Floor 15 Final Boss', () => {
    const floor5 = buildBossShieldPrompts({
      pool: SAMPLE_POOL,
      ageGroup: 2,
      wave: 5,
      mode: 'sprint-15',
      rng: makeSeededRng(20),
    });
    expect(floor5).toHaveLength(3);

    const floor15 = buildBossShieldPrompts({
      pool: SAMPLE_POOL,
      ageGroup: 2,
      wave: 15,
      mode: 'sprint-15',
      rng: makeSeededRng(21),
    });
    expect(floor15).toHaveLength(4);

    for (const p of floor15) {
      if (p.promptType === 'pick-word') {
        expect(p.choices?.length).toBe(3);
        expect(p.choices?.some((c) => c.id === p.target.id)).toBe(true);
      } else if (p.promptType === 'speed-tf') {
        expect(typeof p.isMatch).toBe('boolean');
        expect(p.shownVi).toBeTruthy();
      } else {
        expect(p.maskedWord).toContain('_');
        expect(p.letterOptions).toContain(p.missingLetter);
      }
    }
  });

  it('prioritizes mistypedWordIds and weak SRS entries, padding to >= 8 words', () => {
    const stats = emptyStats({
      mistypedWordIds: ['w-volcano', 'w-compass'],
      srs: {
        'w-lantern': { box: 1, due: '2026-04-10', wrong: 3, seen: 5 },
        'w-bridge': { box: 2, due: '2026-04-10', wrong: 1, seen: 3 },
        'w-apple': { box: 5, due: '2026-05-01', wrong: 0, seen: 10 },
      },
    });

    const pool = buildHardWordsPool(SAMPLE_VOCAB, stats);
    expect(pool.length).toBeGreaterThanOrEqual(8);
    expect(new Set(pool.map((w) => w.id)).size).toBe(pool.length);
    // Mistyped first
    expect(pool.slice(0, 2).map((w) => w.id)).toEqual(['w-compass', 'w-volcano']);
    // Weak SRS next, sorted by wrong desc
    expect(pool[2].id).toBe('w-lantern');
    expect(pool[3].id).toBe('w-bridge');
  });

  it('handles small word lists without crashing or duplicating', () => {
    const small = SAMPLE_VOCAB.slice(0, 3);
    const pool = buildHardWordsPool(small, emptyStats());
    expect(pool).toHaveLength(3);
  });
});

describe('survivalTowerRelics: relics, draft, modifiers, and active skills', () => {
  it('defines all 8 distinct relics and 4 skills with exact costs', () => {
    expect(TOWER_RELICS).toHaveLength(8);
    const ids = TOWER_RELICS.map((r) => r.id);
    expect(new Set(ids)).toEqual(
      new Set<TowerRelicId>([
        'hourglass',
        'crystal-heart',
        'aegis-regen',
        'combo-flame',
        'thunder-cell',
        'score-crown',
        'scholar-lens',
        'lucky-clover',
      ])
    );

    expect(TOWER_SKILLS).toHaveLength(4);
    expect(Object.fromEntries(TOWER_SKILLS.map((s) => [s.id, s.cost]))).toEqual({
      freeze: 40,
      shield: 50,
      lightning: 75,
      hint: 25,
    });
  });

  it('drafts distinct unowned relics and respects count & rng', () => {
    const rng = makeSeededRng(99);
    const owned: TowerRelicId[] = ['hourglass', 'score-crown', 'lucky-clover'];
    const drafted = draftRelics(owned, 3, rng);
    expect(drafted).toHaveLength(3);
    expect(new Set(drafted.map((r) => r.id)).size).toBe(3);
    for (const r of drafted) {
      expect(owned).not.toContain(r.id);
    }

    // When only 2 unowned remain, returns 2
    const almostAll: TowerRelicId[] = [
      'hourglass',
      'crystal-heart',
      'aegis-regen',
      'combo-flame',
      'thunder-cell',
      'score-crown',
    ];
    expect(draftRelics(almostAll, 3, rng)).toHaveLength(2);

    // When all owned, returns []
    expect(draftRelics(TOWER_RELICS.map((r) => r.id), 3, rng)).toEqual([]);
  });

  it('computes relic modifiers accurately for empty, single, and stacked relics', () => {
    expect(computeRelicModifiers([])).toEqual({
      durationMult: 1,
      bonusMaxHearts: 0,
      autoShieldEveryFloors: 0,
      comboTier2At: 3,
      comboTier3At: 6,
      energyGainMult: 1,
      scoreMult: 1,
      freeHintPerFloor: false,
      dodgeChance: 0,
    });

    const full = computeRelicModifiers(TOWER_RELICS.map((r) => r.id));
    expect(full).toEqual({
      durationMult: 1.2,
      bonusMaxHearts: 1,
      autoShieldEveryFloors: 5,
      comboTier2At: 2,
      comboTier3At: 4,
      energyGainMult: 1.5,
      scoreMult: 1.35,
      freeHintPerFloor: true,
      dodgeChance: 0.25,
    });
  });

  it('enforces energy costs, active-state guards, and Scholar Lens free hint in canCastSkill', () => {
    // Energy thresholds
    expect(canCastSkill('hint', 24)).toBe(false);
    expect(canCastSkill('hint', 25)).toBe(true);
    expect(canCastSkill('freeze', 39)).toBe(false);
    expect(canCastSkill('freeze', 40)).toBe(true);
    expect(canCastSkill('shield', 49)).toBe(false);
    expect(canCastSkill('shield', 50)).toBe(true);
    expect(canCastSkill('lightning', 74)).toBe(false);
    expect(canCastSkill('lightning', 75)).toBe(true);

    // Active state / lock guards
    expect(canCastSkill('freeze', 100, { freezeActive: true })).toBe(false);
    expect(canCastSkill('shield', 100, { shieldActive: true })).toBe(false);
    expect(canCastSkill('hint', 100, { hintUsed: true })).toBe(false);
    expect(canCastSkill('lightning', 100, { locked: true })).toBe(false);

    // Scholar Lens free hint waives cost
    expect(getEffectiveSkillCost('hint', { freeHintAvailable: true })).toBe(0);
    expect(canCastSkill('hint', 0, { freeHintAvailable: true })).toBe(true);
    expect(canCastSkill('hint', 0, { freeHintAvailable: true, hintUsed: true })).toBe(false);
  });
});
