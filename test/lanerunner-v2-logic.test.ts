import { describe, expect, it } from 'vitest';
import {
  CHECKPOINT_INTERVAL_M,
  LANE_BIOME_ORDER,
  LANE_BIOMES,
  getLaneBiome,
  getNextCheckpointM,
  type LaneBiomeId,
} from '@/lib/games/laneBiomes';
import {
  CAR_UPGRADES,
  CAR_UPGRADE_BY_ID,
  LANE_POWERUPS,
  LANE_POWERUP_BY_ID,
  buildCheckpointSprint,
  buildHardWordsLanePool,
  buildLaneGateV2,
  canUsePowerup,
  computeCarUpgradeModifiers,
  draftCarUpgrades,
  pickLaneGateType,
  resolveKidsImageUrl,
  type CarUpgradeId,
  type LaneGateType,
  type LanePowerupId,
} from '@/lib/games/laneRunnerV2';
import type { VocabWord } from '@/types/vocab';
import { emptyStats, makeWord } from './helpers';

function makeSeededRng(seed = 42): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

const SAMPLE_WORDS: VocabWord[] = [
  makeWord('w1', 'apple', { vietnamese: 'quả táo', example: 'I eat an apple every morning.' }),
  makeWord('w2', 'banana', { vietnamese: 'quả chuối', example: 'The monkey likes banana.' }),
  makeWord('w3', 'cat', { vietnamese: 'con mèo', example: 'A cute cat sleeps on the sofa.' }),
  makeWord('w4', 'dog', { vietnamese: 'con chó', example: 'My dog runs very fast.' }),
  makeWord('w5', 'elephant', { vietnamese: 'con voi', example: 'The elephant is huge.' }),
  makeWord('w6', 'rainbow', { vietnamese: 'cầu vồng', example: 'Look at the rainbow in the sky.' }),
];

describe('laneBiomes — 5 chặng đường đua & mốc Checkpoint 500m', () => {
  it('định nghĩa đầy đủ 5 biome với bảng màu sky/road/stripe/accent/glow và nhãn tiếng Việt', () => {
    expect(LANE_BIOME_ORDER).toEqual(['neon', 'canyon', 'glacier', 'rainbow', 'starlight']);

    const expectedMeta: Record<LaneBiomeId, { emoji: string; name: string }> = {
      neon: { emoji: '🌆', name: 'Phố Đêm Neon' },
      canyon: { emoji: '🏜️', name: 'Sa Mạc Cát Vàng' },
      glacier: { emoji: '❄️', name: 'Đèo Băng Tuyết' },
      rainbow: { emoji: '🌈', name: 'Cầu Vượt Cầu Vồng' },
      starlight: { emoji: '🌌', name: 'Đường Đua Vũ Trụ' },
    };

    for (const id of LANE_BIOME_ORDER) {
      const theme = LANE_BIOMES[id];
      expect(theme.id).toBe(id);
      expect(theme.emoji).toBe(expectedMeta[id].emoji);
      expect(theme.name).toBe(expectedMeta[id].name);
      expect(theme.skyBands).toHaveLength(4);
      expect(theme.bannerColors).toHaveLength(3);
      expect(theme.particleColors).toHaveLength(3);
      expect(theme.roadBody).toMatch(/^#/);
      expect(theme.stripeColor).toMatch(/^#/);
      expect(theme.accent).toMatch(/^#/);
      expect(theme.glow).toContain('rgba');
    }
  });

  it('getLaneBiome trả đúng biome theo từng mốc khoảng cách 500m và xử lý biên an toàn', () => {
    expect(getLaneBiome(-100).id).toBe('neon');
    expect(getLaneBiome(Number.NaN).id).toBe('neon');
    expect(getLaneBiome(0).id).toBe('neon');
    expect(getLaneBiome(499).id).toBe('neon');
    expect(getLaneBiome(500).id).toBe('canyon');
    expect(getLaneBiome(999).id).toBe('canyon');
    expect(getLaneBiome(1000).id).toBe('glacier');
    expect(getLaneBiome(1499).id).toBe('glacier');
    expect(getLaneBiome(1500).id).toBe('rainbow');
    expect(getLaneBiome(1999).id).toBe('rainbow');
    expect(getLaneBiome(2000).id).toBe('starlight');
    expect(getLaneBiome(4850).id).toBe('starlight');
  });

  it('getNextCheckpointM luôn trả bội số 500m tiếp theo lớn hơn quãng đường hiện tại', () => {
    expect(CHECKPOINT_INTERVAL_M).toBe(500);
    expect(getNextCheckpointM(-50)).toBe(500);
    expect(getNextCheckpointM(0)).toBe(500);
    expect(getNextCheckpointM(1)).toBe(500);
    expect(getNextCheckpointM(499)).toBe(500);
    expect(getNextCheckpointM(500)).toBe(1000);
    expect(getNextCheckpointM(999)).toBe(1000);
    expect(getNextCheckpointM(1000)).toBe(1500);
    expect(getNextCheckpointM(1500)).toBe(2000);
    expect(getNextCheckpointM(2499)).toBe(2500);
  });
});

describe('laneRunnerV2 — resolveKidsImageUrl (.svg lookup)', () => {
  it('tra cứu đúng đường dẫn .svg theo slug hoặc word và chuẩn hóa khoảng trắng/chữ hoa', () => {
    expect(resolveKidsImageUrl('apple')).toBe('/kids/apple.svg');
    expect(resolveKidsImageUrl(undefined, 'dog')).toBe('/kids/dog.svg');
    expect(resolveKidsImageUrl('  Christmas Tree  ')).toBe('/kids/christmas-tree.svg');
    expect(resolveKidsImageUrl('unknown-slug', 'banana')).toBe('/kids/banana.svg');
    expect(resolveKidsImageUrl('nonexistent-xyz-999', 'nonexistent-xyz-999')).toBeNull();
    expect(resolveKidsImageUrl()).toBeNull();
  });
});

describe('laneRunnerV2 — 4 Power-ups & canUsePowerup', () => {
  it('có đúng 4 power-up với chi phí nitro:50, shield:40, magnet:35, brake:30', () => {
    expect(LANE_POWERUPS).toHaveLength(4);
    const expectedCosts: Record<LanePowerupId, number> = {
      nitro: 50,
      shield: 40,
      magnet: 35,
      brake: 30,
    };
    for (const [id, cost] of Object.entries(expectedCosts) as [LanePowerupId, number][]) {
      expect(LANE_POWERUP_BY_ID[id].cost).toBe(cost);
    }
  });

  it('canUsePowerup kiểm tra đủ năng lượng, không kích hoạt trùng và tôn trọng trạng thái pause/phase', () => {
    expect(canUsePowerup('nitro', 49)).toBe(false);
    expect(canUsePowerup('nitro', 50)).toBe(true);
    expect(canUsePowerup('shield', 40)).toBe(true);
    expect(canUsePowerup('magnet', 35)).toBe(true);
    expect(canUsePowerup('brake', 30)).toBe(true);
    expect(canUsePowerup('brake', 29)).toBe(false);

    // Chặn kích hoạt trùng
    expect(canUsePowerup('shield', 100, { hasActiveShield: true })).toBe(false);
    expect(canUsePowerup('nitro', 100, { nitroActive: true })).toBe(false);
    expect(canUsePowerup('brake', 100, { brakeActive: true })).toBe(false);
    expect(canUsePowerup('magnet', 100, { magnetActive: true })).toBe(false);

    // Chặn khi pause hoặc ngoài phase approach
    expect(canUsePowerup('brake', 100, { isPaused: true })).toBe(false);
    expect(canUsePowerup('brake', 100, { phase: 'feedback' })).toBe(false);
    expect(canUsePowerup('brake', 100, { phase: 'pit-stop' })).toBe(false);
    expect(canUsePowerup('brake', 100, { phase: 'approach' })).toBe(true);
  });
});

describe('laneRunnerV2 — 6 Car Upgrades & Pit-Stop Draft', () => {
  const ALL_UPGRADE_IDS: CarUpgradeId[] = [
    'turbo-engine',
    'grip-tires',
    'shock-bumper',
    'mega-nitro',
    'headlights',
    'gold-chassis',
  ];

  it('có đủ 6 nâng cấp xe và tính modifier mặc định / từng món / tổng hợp chống trùng', () => {
    expect(CAR_UPGRADES).toHaveLength(6);
    for (const id of ALL_UPGRADE_IDS) {
      expect(CAR_UPGRADE_BY_ID[id]).toBeDefined();
    }

    const base = computeCarUpgradeModifiers([]);
    expect(base).toEqual({
      distanceMult: 1,
      scoreMult: 1,
      travelTimeMult: 1,
      bonusMaxLives: 0,
      autoShieldAtCheckpoint: false,
      energyGainMult: 1,
      nitroCostMult: 1,
      freeHintPerGate: false,
      dodgeChance: 0,
    });

    const full = computeCarUpgradeModifiers([...ALL_UPGRADE_IDS, 'turbo-engine', 'gold-chassis']);
    expect(full.distanceMult).toBe(1.2);
    expect(full.scoreMult).toBeCloseTo(1.15 * 1.35, 3);
    expect(full.travelTimeMult).toBe(1.2);
    expect(full.bonusMaxLives).toBe(1);
    expect(full.autoShieldAtCheckpoint).toBe(true);
    expect(full.energyGainMult).toBe(1.4);
    expect(full.nitroCostMult).toBe(0.8);
    expect(full.freeHintPerGate).toBe(true);
    expect(full.dodgeChance).toBe(0.25);
  });

  it('draftCarUpgrades loại bỏ nâng cấp đã sở hữu và trả đủ số lượng duy nhất', () => {
    const rng = makeSeededRng(7);
    const firstDraft = draftCarUpgrades([], 3, rng);
    expect(firstDraft).toHaveLength(3);
    expect(new Set(firstDraft.map((u) => u.id)).size).toBe(3);

    const owned: CarUpgradeId[] = ['turbo-engine', 'grip-tires', 'shock-bumper', 'mega-nitro'];
    const remainingDraft = draftCarUpgrades(owned, 3, rng);
    expect(remainingDraft).toHaveLength(2);
    for (const u of remainingDraft) {
      expect(owned).not.toContain(u.id);
    }

    expect(draftCarUpgrades(ALL_UPGRADE_IDS, 3, rng)).toEqual([]);
  });
});

describe('laneRunnerV2 — pickLaneGateType & hợp đồng early-gate (ui-lanerunner.test.tsx)', () => {
  it('Age 0: Cổng 0–1 là listen-picture; từ Cổng 2+ (varietyEnabled) xen kẽ listen-picture & phonics-gate', () => {
    expect(pickLaneGateType(0, 0, null, true)).toBe('listen-picture');
    expect(pickLaneGateType(0, 1, 'listen-picture', true)).toBe('listen-picture');
    expect(pickLaneGateType(0, 2, 'listen-picture', true)).toBe('phonics-gate');
    expect(pickLaneGateType(0, 3, 'phonics-gate', true)).toBe('listen-picture');
    // Tắt variety luôn giữ listen-picture
    expect(pickLaneGateType(0, 4, 'listen-picture', false)).toBe('listen-picture');
  });

  it('Age 1: Cổng 0 là lane-choice; Cổng 1+ xoay vòng 5 dạng cổng đa dạng', () => {
    expect(pickLaneGateType(1, 0, null, true)).toBe('lane-choice');

    const seen = new Set<LaneGateType>();
    let last: LaneGateType | null = 'lane-choice';
    for (let idx = 1; idx <= 5; idx++) {
      const next = pickLaneGateType(1, idx, last, true);
      expect(next).not.toBe(last);
      seen.add(next);
      last = next;
    }
    expect(seen).toEqual(
      new Set(['listen-picture', 'phonics-gate', 'tf-split', 'cloze-gate', 'turbo-scramble'])
    );
    expect(pickLaneGateType(1, 3, 'lane-choice', false)).toBe('lane-choice');
  });

  it('Age 2: Cổng 0 & 1 là lane-choice (meaning -> listen); Cổng 2+ xoay vòng 4 dạng cổng nâng cao', () => {
    expect(pickLaneGateType(2, 0, null, true)).toBe('lane-choice');
    expect(pickLaneGateType(2, 1, 'lane-choice', true)).toBe('lane-choice');

    const seen = new Set<LaneGateType>();
    let last: LaneGateType | null = 'lane-choice';
    for (let idx = 2; idx <= 5; idx++) {
      const next = pickLaneGateType(2, idx, last, true);
      expect(next).not.toBe(last);
      seen.add(next);
      last = next;
    }
    expect(seen).toEqual(new Set(['phonics-gate', 'cloze-gate', 'tf-split', 'turbo-scramble']));
    expect(pickLaneGateType(2, 4, 'lane-choice', false)).toBe('lane-choice');
  });

  it('buildLaneGateV2 đảm bảo promptMode & laneCount ở các cổng đầu khớp test/ui-lanerunner.test.tsx', () => {
    const rng = makeSeededRng(101);

    // Age 0 Gate 0: 2 lanes, listen-picture, kids-audio, autoSpeak
    const age0Gate0 = buildLaneGateV2({ words: SAMPLE_WORDS, ageGroup: 0, gateIndex: 0, rng });
    expect(age0Gate0.type).toBe('listen-picture');
    expect(age0Gate0.laneCount).toBe(2);
    expect(age0Gate0.options).toHaveLength(2);
    expect(age0Gate0.promptMode).toBe('kids-audio');
    expect(age0Gate0.autoSpeak).toBe(true);

    // Age 1 Gate 0: 3 lanes, lane-choice, promptMode = 'meaning'
    const age1Gate0 = buildLaneGateV2({ words: SAMPLE_WORDS, ageGroup: 1, gateIndex: 0, rng });
    expect(age1Gate0.type).toBe('lane-choice');
    expect(age1Gate0.laneCount).toBe(3);
    expect(age1Gate0.options).toHaveLength(3);
    expect(age1Gate0.promptMode).toBe('meaning');

    // Age 2 Gate 0: 3 lanes, meaning; Gate 1: 3 lanes, listen + autoSpeak
    const age2Gate0 = buildLaneGateV2({ words: SAMPLE_WORDS, ageGroup: 2, gateIndex: 0, rng });
    expect(age2Gate0.type).toBe('lane-choice');
    expect(age2Gate0.laneCount).toBe(3);
    expect(age2Gate0.promptMode).toBe('meaning');

    const age2Gate1 = buildLaneGateV2({ words: SAMPLE_WORDS, ageGroup: 2, gateIndex: 1, rng });
    expect(age2Gate1.type).toBe('lane-choice');
    expect(age2Gate1.laneCount).toBe(3);
    expect(age2Gate1.promptMode).toBe('listen');
    expect(age2Gate1.autoSpeak).toBe(true);
  });
});

describe('laneRunnerV2 — buildLaneGateV2 (đủ 7 dạng cổng) & buildCheckpointSprint', () => {
  const ALL_GATE_TYPES: LaneGateType[] = [
    'listen-picture',
    'lane-choice',
    'phonics-gate',
    'cloze-gate',
    'tf-split',
    'turbo-scramble',
    'checkpoint-sprint',
  ];

  it('xây dựng hợp lệ cả 7 dạng cổng với correctLane hợp lệ và trường chuyên biệt đầy đủ', () => {
    const rng = makeSeededRng(2026);

    for (const type of ALL_GATE_TYPES) {
      const gate = buildLaneGateV2({
        words: SAMPLE_WORDS,
        ageGroup: 2,
        gateIndex: 2,
        targetWord: SAMPLE_WORDS[0],
        type,
        rng,
      });

      expect(gate.type).toBe(type);
      expect(gate.options.length).toBe(gate.laneCount);
      expect(gate.correctLane).toBeGreaterThanOrEqual(0);
      expect(gate.correctLane).toBeLessThan(gate.options.length);

      if (type === 'listen-picture') {
        expect(gate.autoSpeak).toBe(true);
        expect(gate.imageUrl).toBe('/kids/apple.svg');
      } else if (type === 'phonics-gate') {
        expect(gate.maskedWord).toContain('_');
        expect(gate.missingLetter).toBeDefined();
        expect(gate.options[gate.correctLane].word).toBe(gate.missingLetter);
      } else if (type === 'cloze-gate') {
        expect(gate.clozeSentence).toContain('_____');
        expect(gate.options[gate.correctLane].word).toBe('apple');
      } else if (type === 'tf-split') {
        expect(gate.laneCount).toBe(2);
        expect(gate.options.map((o) => o.label)).toEqual(['ĐÚNG', 'SAI']);
        expect(typeof gate.tfIsMatch).toBe('boolean');
        expect(gate.correctLane).toBe(gate.tfIsMatch ? 0 : 1);
      } else if (type === 'turbo-scramble') {
        expect(gate.scrambleAnswer).toBe('apple');
        expect(gate.scrambleTiles).toHaveLength(5);
        expect(gate.scrambleTiles!.map((t) => t.char).sort().join('')).toBe('aelpp');
        expect(gate.scrambleTiles!.map((t) => t.char).join('')).not.toBe('apple');
      } else if (type === 'checkpoint-sprint') {
        expect(gate.checkpointPrompts).toHaveLength(3);
      }
    }
  });

  it('buildCheckpointSprint luôn trả 3 câu tốc độ hợp lệ kể cả khi danh sách từ rỗng', () => {
    const rng = makeSeededRng(55);
    const prompts = buildCheckpointSprint({
      words: SAMPLE_WORDS,
      ageGroup: 2,
      checkpointIndex: 1,
      rng,
    });
    expect(prompts).toHaveLength(3);
    for (const p of prompts) {
      expect(p.options.length).toBe(p.laneCount);
      expect(p.correctLane).toBeGreaterThanOrEqual(0);
      expect(p.correctLane).toBeLessThan(p.options.length);
    }

    // Fallback an toàn khi words rỗng
    const emptyFallback = buildCheckpointSprint({
      words: [],
      ageGroup: 0,
      checkpointIndex: 2,
      rng,
    });
    expect(emptyFallback).toHaveLength(3);
    expect(emptyFallback.every((p) => p.laneCount === 2)).toBe(true);
  });
});

describe('laneRunnerV2 — buildHardWordsLanePool', () => {
  it('ưu tiên từ mistyped, weeklyMisses và hộp SRS yếu lên đầu và bù đủ minCount', () => {
    const stats = emptyStats({
      mistypedWordIds: ['w4'],
      weeklyMisses: {
        '2026-W10': { w3: 5 },
      },
      srs: {
        w1: { box: 5, due: '2026-04-01', seen: 10, wrong: 0 },
        w2: { box: 1, due: '2026-03-10', seen: 4, wrong: 3 },
        w5: { box: 2, due: '2026-03-11', seen: 3, wrong: 1 },
      },
    });

    const pool = buildHardWordsLanePool([...SAMPLE_WORDS, SAMPLE_WORDS[0]], stats, 5);
    expect(pool).toHaveLength(5);
    // w3 (weeklyMisses=5 -> score 15) & w4 (mistyped -> score 10) ở top 2
    expect(pool.slice(0, 2).map((w) => w.id)).toEqual(['w3', 'w4']);
    // Tiếp theo là weak SRS sorted by wrong desc: w2 (wrong 3), w5 (wrong 1)
    expect(pool.slice(2, 4).map((w) => w.id)).toEqual(['w2', 'w5']);
    // Không trùng lặp ID
    expect(new Set(pool.map((w) => w.id)).size).toBe(pool.length);
  });
});
