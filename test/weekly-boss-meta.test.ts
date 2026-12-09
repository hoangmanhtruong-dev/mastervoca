import { beforeEach, describe, expect, it } from 'vitest';
import { addProfile, setActiveProfile, renameProfile } from '@/lib/core/profiles';
import type { BossAnswer, BossQuestionItem, BossRun } from '@/lib/games/weeklyBossArena';
import {
  BOSS_FAMILY_STORAGE_KEY,
  BOSS_ITEMS,
  BOSS_META_STORAGE_KEY,
  BOSS_TITLES,
  MAX_ITEMS_PER_RUN,
  WEEKLY_BOSS_ROSTER,
  analyzeStagePerformance,
  bossForWeek,
  buyBossItem,
  buyBossTitle,
  consumeBossItem,
  createDefaultBossMetaStore,
  creditBossCrystals,
  equipBossTitle,
  getBossById,
  grantCheckpointItem,
  loadBossMetaStore,
  loadFamilyBossLeaderboard,
  recordBossEncounter,
  recordBossVictory,
  recordFamilyBossScore,
  saveBossMetaStore,
} from '@/lib/games/weeklyBossMeta';

function makeDummyItem(idx: number): BossQuestionItem {
  return {
    wordId: `w-${idx}`,
    word: `word${idx}`,
    meaning: `nghĩa ${idx}`,
    ipa: `/w${idx}/`,
    kind: 'meaning-choice',
    sentence: `This is ___ ${idx}.`,
    fullSentence: `This is word${idx} ${idx}.`,
    acceptedAnswers: [`word${idx}`],
    distractors: ['alpha', 'beta', 'gamma'],
    source: 'recent',
    pool: 'vocab',
  };
}

function makeAnswer(ok: boolean): BossAnswer {
  return {
    ok,
    grade: ok ? 'self' : 'wrong',
    usedHint: false,
    usedAltReading: false,
    value: ok ? 'ok' : 'no',
  };
}

function makeRun(results: boolean[]): Pick<BossRun, 'deck' | 'answers'> {
  return {
    deck: results.map((_, idx) => makeDummyItem(idx)),
    answers: results.map((ok) => makeAnswer(ok)),
  };
}

describe('weeklyBossMeta — 1. 4 Trùm xoay vòng theo tuần ISO', () => {
  it('có đủ 4 Trùm với đúng thông số kỹ năng', () => {
    expect(WEEKLY_BOSS_ROSTER).toHaveLength(4);

    const ash = getBossById('ash-dragon');
    expect(ash.name).toBe('Hắc Long Tro Tàn');
    expect(ash.zone).toBe('Thung lũng Tro Tàn');
    expect(ash.timerSec).toBe(18);
    expect(ash.hpMult).toBe(1);
    expect(ash.healAmount).toBe(35);
    expect(ash.streakScoreBonus).toBe(0);
    expect(ash.typingChipsDamageBonus).toBe(0);
    expect(ash.streakCrystalBonus).toBe(0);

    const frost = getBossById('frost-serpent');
    expect(frost.name).toBe('Băng Xà Cực Bắc');
    expect(frost.zone).toBe('Đỉnh Băng Giá');
    expect(frost.timerSec).toBe(15);
    expect(frost.streakScoreBonus).toBe(0.2);
    expect(frost.hpMult).toBe(1);
    expect(frost.healAmount).toBe(35);

    const golem = getBossById('stone-golem');
    expect(golem.name).toBe('Thạch Ma Rừng Sâu');
    expect(golem.zone).toBe('Rừng Cổ Thụ');
    expect(golem.hpMult).toBe(1.15);
    expect(golem.healAmount).toBe(50);
    expect(golem.typingChipsDamageBonus).toBe(0.3);
    expect(golem.timerSec).toBe(18);

    const phoenix = getBossById('thunder-phoenix');
    expect(phoenix.name).toBe('Phượng Hoàng Sấm Sét');
    expect(phoenix.zone).toBe('Đỉnh Sấm Sét');
    expect(phoenix.streakCrystalBonus).toBe(10);
    expect(phoenix.timerSec).toBe(18);
    expect(phoenix.hpMult).toBe(1);
    expect(phoenix.healAmount).toBe(35);
  });

  it('xoay vòng đều 4 Trùm theo weekNumberOf(weekKey) % 4', () => {
    expect(bossForWeek('2026-W04').id).toBe('ash-dragon');
    expect(bossForWeek('2026-W05').id).toBe('frost-serpent');
    expect(bossForWeek('2026-W06').id).toBe('stone-golem');
    expect(bossForWeek('2026-W07').id).toBe('thunder-phoenix');
    expect(bossForWeek('2026-W08').id).toBe('ash-dragon');
  });

  it('getBossById fallback về ash-dragon khi thiếu hoặc sai id', () => {
    expect(getBossById().id).toBe('ash-dragon');
    expect(getBossById('unknown-boss').id).toBe('ash-dragon');
  });
});

describe('weeklyBossMeta — 2. Kinh tế Tinh thể, Vật phẩm & Danh hiệu', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('khai báo đúng 3 vật phẩm, giới hạn 2 vật phẩm/trận và 4 danh hiệu', () => {
    expect(MAX_ITEMS_PER_RUN).toBe(2);
    expect(BOSS_ITEMS.map((i) => [i.id, i.price])).toEqual([
      ['mirror-5050', 25],
      ['frost-clock', 20],
      ['rune-shield', 20],
    ]);
    expect(BOSS_TITLES.map((t) => [t.name, t.price])).toEqual([
      ['Thợ Săn Tro Tàn', 60],
      ['Kẻ Phá Băng', 80],
      ['Bậc Thầy Thạch Cổ', 100],
      ['Chúa Tể Sấm Sét', 120],
    ]);
  });

  it('cộng tinh thể, mua & tiêu dùng vật phẩm đúng logic và không cho âm', () => {
    let store = createDefaultBossMetaStore();
    expect(buyBossItem(store, 'mirror-5050')).toMatchObject({
      ok: false,
      reason: 'insufficient-crystals',
    });

    store = creditBossCrystals(store, 50);
    store = creditBossCrystals(store, -20); // bỏ qua số âm
    expect(store.crystals).toBe(50);

    const bought1 = buyBossItem(store, 'mirror-5050');
    expect(bought1.ok).toBe(true);
    expect(bought1.store.crystals).toBe(25);
    expect(bought1.store.inventory['mirror-5050']).toBe(1);

    const bought2 = buyBossItem(bought1.store, 'frost-clock');
    expect(bought2.ok).toBe(true);
    expect(bought2.store.crystals).toBe(5);
    expect(bought2.store.inventory['frost-clock']).toBe(1);

    const used = consumeBossItem(bought2.store, 'mirror-5050');
    expect(used.ok).toBe(true);
    expect(used.store.inventory['mirror-5050']).toBe(0);

    const usedAgain = consumeBossItem(used.store, 'mirror-5050');
    expect(usedAgain.ok).toBe(false);
    expect(usedAgain.reason).toBe('out-of-stock');
  });

  it('mua và trang bị / tháo danh hiệu đúng quy tắc', () => {
    let store = creditBossCrystals(createDefaultBossMetaStore(), 150);
    const titleId = BOSS_TITLES[0].id;

    // Chưa sở hữu không thể trang bị
    expect(equipBossTitle(store, titleId)).toMatchObject({ ok: false, reason: 'not-owned' });

    const bought = buyBossTitle(store, titleId);
    expect(bought.ok).toBe(true);
    expect(bought.store.crystals).toBe(90);
    expect(bought.store.ownedTitles).toContain(titleId);
    store = bought.store;

    // Mua trùng bị từ chối
    expect(buyBossTitle(store, titleId)).toMatchObject({ ok: false, reason: 'already-owned' });

    // Trang bị và tháo
    const eq = equipBossTitle(store, titleId);
    expect(eq.ok).toBe(true);
    expect(eq.store.equippedTitle).toBe(titleId);

    const unEq = equipBossTitle(eq.store, null);
    expect(unEq.ok).toBe(true);
    expect(unEq.store.equippedTitle).toBeNull();
  });

  it('ghi nhận gặp Trùm, chiến thắng và cập nhật kỷ lục điểm', () => {
    let store = createDefaultBossMetaStore();
    store = recordBossEncounter(store, 'frost-serpent');
    store = recordBossEncounter(store, 'frost-serpent'); // không trùng
    expect(store.encounteredBosses).toEqual(['frost-serpent']);

    store = recordBossVictory(store, 'stone-golem', 650, '2026-03-10T10:00:00Z');
    expect(store.encounteredBosses).toContain('stone-golem');
    expect(store.defeatedBosses['stone-golem']).toEqual({
      wins: 1,
      bestScore: 650,
      lastWonAt: '2026-03-10T10:00:00Z',
    });

    // Thắng lần 2 điểm thấp hơn -> vẫn tăng wins nhưng giữ bestScore cũ
    store = recordBossVictory(store, 'stone-golem', 500, '2026-03-17T10:00:00Z');
    expect(store.defeatedBosses['stone-golem']).toEqual({
      wins: 2,
      bestScore: 650,
      lastWonAt: '2026-03-17T10:00:00Z',
    });

    // Thắng lần 3 điểm cao hơn -> cập nhật bestScore
    store = recordBossVictory(store, 'stone-golem', 820, '2026-03-24T10:00:00Z');
    expect(store.defeatedBosses['stone-golem'].bestScore).toBe(820);
    expect(store.defeatedBosses['stone-golem'].wins).toBe(3);
  });

  it('grantCheckpointItem tặng 1 vật phẩm ngẫu nhiên vào kho', () => {
    const base = createDefaultBossMetaStore();
    const g0 = grantCheckpointItem(base, () => 0.0);
    expect(g0.item.id).toBe('mirror-5050');
    expect(g0.store.inventory['mirror-5050']).toBe(1);

    const g1 = grantCheckpointItem(g0.store, () => 0.5);
    expect(g1.item.id).toBe('frost-clock');
    expect(g1.store.inventory['frost-clock']).toBe(1);

    const g2 = grantCheckpointItem(g1.store, () => 0.99);
    expect(g2.item.id).toBe('rune-shield');
    expect(g2.store.inventory['rune-shield']).toBe(1);
  });

  it('lưu & tải localStorage (mv_weekly_boss_meta_v1) và tự làm sạch dữ liệu hỏng', () => {
    let store = creditBossCrystals(createDefaultBossMetaStore(), 100);
    store = buyBossItem(store, 'rune-shield').store;
    store = buyBossTitle(store, BOSS_TITLES[0].id).store;
    store = equipBossTitle(store, BOSS_TITLES[0].id).store;
    store = recordBossVictory(store, 'ash-dragon', 700, '2026-03-15T08:00:00Z');

    saveBossMetaStore(store);
    expect(localStorage.getItem(BOSS_META_STORAGE_KEY)).toBeTruthy();

    const loaded = loadBossMetaStore();
    expect(loaded).toEqual(store);

    // Dữ liệu hỏng không làm sập app
    localStorage.setItem(
      BOSS_META_STORAGE_KEY,
      JSON.stringify({
        crystals: -99,
        inventory: { 'mirror-5050': 'bad', 'frost-clock': 3 },
        ownedTitles: ['invalid-id', BOSS_TITLES[1].id],
        equippedTitle: 'not-owned',
        encounteredBosses: ['ash-dragon', 'fake-boss'],
      })
    );
    const cleaned = loadBossMetaStore();
    expect(cleaned.crystals).toBe(0);
    expect(cleaned.inventory).toEqual({ 'mirror-5050': 0, 'frost-clock': 3, 'rune-shield': 0 });
    expect(cleaned.ownedTitles).toEqual([BOSS_TITLES[1].id]);
    expect(cleaned.equippedTitle).toBeNull();
    expect(cleaned.encounteredBosses).toEqual(['ash-dragon']);
  });
});

describe('weeklyBossMeta — 3. Phân tích 3 chặng sau trận', () => {
  it('tính đúng tỷ lệ 3 chặng, chặng mạnh/yếu, maxStreak và lời khuyên ở chế độ Đấu trường', () => {
    // 9 câu -> mỗi chặng 3 câu:
    // Chặng 0: 3/3 (100%)
    // Chặng 1: 2/3 (67%)
    // Chặng 2: 1/3 (33%)
    const run = makeRun([true, true, true, true, false, true, false, false, true]);
    const report = analyzeStagePerformance(run, false);

    expect(report.stages).toEqual([
      { phase: 0, name: 'Mở cổng', skill: 'Nhận diện', correct: 3, total: 3, pct: 100 },
      { phase: 1, name: 'Phá giáp', skill: 'Hiểu nghĩa', correct: 2, total: 3, pct: 67 },
      { phase: 2, name: 'Đòn quyết định', skill: 'Nhớ lại', correct: 1, total: 3, pct: 33 },
    ]);
    expect(report.strongestStage?.phase).toBe(0);
    expect(report.weakestStage?.phase).toBe(2);
    expect(report.maxStreak).toBe(4);
    expect(report.coachingTip).toContain('Mở cổng');
    expect(report.coachingTip).toContain('Nhớ lại');
    expect(report.coachingTip).toContain('Đòn quyết định');
  });

  it('hỗ trợ tên chặng chế độ Khám phá (isExplore = true) và trường hợp toàn thắng 100%', () => {
    const run = makeRun([true, true, true, true, true, true]);
    const report = analyzeStagePerformance(run, true);

    expect(report.stages[0].name).toBe('Tìm dấu chân');
    expect(report.stages[1].name).toBe('Mở đường');
    expect(report.stages[2].name).toBe('Gặp linh thú');
    expect(report.maxStreak).toBe(6);
    expect(report.coachingTip).toContain('Xuất sắc');
    expect(report.coachingTip).toContain('6');
  });

  it('xử lý an toàn khi bộ đề rỗng', () => {
    const report = analyzeStagePerformance(makeRun([]));
    expect(report.strongestStage).toBeNull();
    expect(report.weakestStage).toBeNull();
    expect(report.maxStreak).toBe(0);
    expect(report.coachingTip.length).toBeGreaterThan(0);
  });
});

describe('weeklyBossMeta — 4. BXH Gia đình / Nhiều hồ sơ trên cùng 1 máy', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('đọc hồ sơ từ profiles.ts, lưu kỷ lục cao nhất + số trận thắng, xếp đồng hạng và gắn isCurrentProfile', () => {
    const dad = addProfile({ name: 'Bố Minh', world: 'warrior', avatar: '🦁' })!;
    const kid1 = addProfile({ name: 'Bé Na', world: 'arena', avatar: '🐰' })!;
    const kid2 = addProfile({ name: 'Bé Bi', world: 'kid', avatar: '🐼' })!;

    setActiveProfile(dad.id);
    recordFamilyBossScore({ weekKey: '2026-W12', score: 750, bossId: 'ash-dragon', won: true });
    // Điểm thấp hơn trong tuần không ghi đè bestScore nhưng vẫn cộng số trận thắng
    const dadUpdated = recordFamilyBossScore({
      weekKey: '2026-W12',
      score: 600,
      bossId: 'ash-dragon',
      won: true,
    });
    expect(dadUpdated.bestScore).toBe(750);
    expect(dadUpdated.wins).toBe(2);

    // Chuyển sang Bé Na đạt điểm cao hơn
    setActiveProfile(kid1.id);
    recordFamilyBossScore({ weekKey: '2026-W12', score: 900, bossId: 'ash-dragon', won: true });

    // Chuyển sang Bé Bi bằng điểm Bố Minh -> đồng hạng 2
    setActiveProfile(kid2.id);
    recordFamilyBossScore({ weekKey: '2026-W12', score: 750, bossId: 'ash-dragon', won: false });

    // Đổi tên Bé Bi -> BXH phản ánh tên mới
    renameProfile(kid2.id, 'Bi Siêu Nhân');

    expect(localStorage.getItem(BOSS_FAMILY_STORAGE_KEY)).toBeTruthy();

    const board = loadFamilyBossLeaderboard('2026-W12');
    expect(board).toHaveLength(3);

    expect(board[0]).toMatchObject({
      profileId: kid1.id,
      profileName: 'Bé Na',
      bestScore: 900,
      wins: 1,
      rank: 1,
      isCurrentProfile: false,
    });
    expect(board[1]).toMatchObject({
      profileId: dad.id,
      profileName: 'Bố Minh',
      bestScore: 750,
      wins: 2,
      rank: 2,
      isCurrentProfile: false,
    });
    expect(board[2]).toMatchObject({
      profileId: kid2.id,
      profileName: 'Bi Siêu Nhân',
      bestScore: 750,
      wins: 0,
      rank: 2, // bằng điểm 750 -> đồng hạng 2
      isCurrentProfile: true,
    });

    // Tuần khác tách biệt hoàn toàn
    expect(loadFamilyBossLeaderboard('2026-W13')).toEqual([]);
  });

  it('đồng hạng 1 rồi người thứ 3 xếp hạng 3 (competition ranking)', () => {
    recordFamilyBossScore({
      weekKey: '2026-W15',
      profileId: 'p1',
      profileName: 'An',
      avatar: '🦊',
      score: 800,
      bossId: 'frost-serpent',
      won: true,
    });
    recordFamilyBossScore({
      weekKey: '2026-W15',
      profileId: 'p2',
      profileName: 'Bình',
      avatar: '🐯',
      score: 800,
      bossId: 'frost-serpent',
      won: true,
    });
    recordFamilyBossScore({
      weekKey: '2026-W15',
      profileId: 'p3',
      profileName: 'Chi',
      avatar: '🦄',
      score: 650,
      bossId: 'frost-serpent',
      won: true,
    });

    const board = loadFamilyBossLeaderboard('2026-W15', 'p2');
    expect(board.map((e) => [e.profileId, e.rank, e.isCurrentProfile])).toEqual([
      ['p1', 1, false],
      ['p2', 1, true],
      ['p3', 3, false],
    ]);
  });
});
