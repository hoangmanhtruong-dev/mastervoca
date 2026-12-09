import { describe, expect, it } from 'vitest';
import {
  BOSS_HP,
  HEARTS,
  HEAL_ON_MISS,
  MIN_WORDS,
  damageFor,
  initBattle,
  answerBattle,
  bossScore,
  bossHpPct,
  isBossLowHp,
  weakWordsRemaining,
  accuracyPct,
  streakLevelFor,
  summarizeBossBattle,
} from '@/lib/games/boss';
import { makeWord } from './helpers';

describe('Khẳng định các hằng số và công thức xếp hạng đánh trùm không đổi', () => {
  it('hằng số xếp hạng bắt buộc giữ nguyên', () => {
    expect(BOSS_HP).toBe(1000);
    expect(HEARTS).toBe(3);
    expect(HEAL_ON_MISS).toBe(40);
    expect(MIN_WORDS).toBe(4);
  });

  it('công thức sát thương damageFor: 80 + 20 * min(max(combo, 1), 5)', () => {
    // combo ≤ 1: 100
    expect(damageFor(0)).toBe(100);
    expect(damageFor(1)).toBe(100);
    // combo tăng dần 120, 140, 160, 180
    expect(damageFor(2)).toBe(120);
    expect(damageFor(3)).toBe(140);
    expect(damageFor(4)).toBe(160);
    expect(damageFor(5)).toBe(180);
    // trần tối đa 180 cho combo > 5
    expect(damageFor(6)).toBe(180);
    expect(damageFor(10)).toBe(180);
    expect(damageFor(99)).toBe(180);
  });

  it('initBattle khởi tạo đúng trạng thái chuẩn', () => {
    const s = initBattle();
    expect(s.hp).toBe(1000);
    expect(s.hearts).toBe(3);
    expect(s.combo).toBe(0);
    expect(s.maxCombo).toBe(0);
    expect(s.damage).toBe(0);
    expect(s.index).toBe(0);
    expect(s.status).toBe('fighting');
  });

  it('answerBattle khi đúng và khi sai', () => {
    let s = initBattle();
    // Câu 1 đúng: dmg = 100, hp = 900
    s = answerBattle(s, true, 24);
    expect(s.hp).toBe(900);
    expect(s.damage).toBe(100);
    expect(s.combo).toBe(1);
    expect(s.hearts).toBe(3);

    // Câu 2 sai: hp hồi 40 -> 940, mất 1 tim, combo về 0
    s = answerBattle(s, false, 24);
    expect(s.hp).toBe(940);
    expect(s.damage).toBe(100);
    expect(s.combo).toBe(0);
    expect(s.hearts).toBe(2);

    // Hồi máu không vượt quá BOSS_HP
    let nearFull = { ...initBattle(), hp: 990 };
    nearFull = answerBattle(nearFull, false, 24);
    expect(nearFull.hp).toBe(BOSS_HP);
  });

  it('bossScore: đúng công thức xếp hạng', () => {
    const fightingState = { ...initBattle(), damage: 450, status: 'fighting' as const };
    expect(bossScore(fightingState, 24)).toBe(450);

    const wonState = { ...initBattle(), damage: 1000, hearts: 2, index: 8, status: 'won' as const };
    // damage + 200 * hearts + 20 * (total - index) = 1000 + 400 + 20 * 16 = 1720
    expect(bossScore(wonState, 24)).toBe(1000 + 200 * 2 + 20 * (24 - 8));
  });
});

describe('Hàm thuần: bossHpPct (phần trăm máu trùm)', () => {
  it('tính chính xác phần trăm 0..100', () => {
    expect(bossHpPct(1000)).toBe(100);
    expect(bossHpPct(500)).toBe(50);
    expect(bossHpPct(250)).toBe(25);
    expect(bossHpPct(0)).toBe(0);
    expect(bossHpPct(333)).toBe(33);
    expect(bossHpPct(667)).toBe(67);
  });

  it('xử lý giá trị biên: âm, vượt trần, max <= 0', () => {
    expect(bossHpPct(-50)).toBe(0);
    expect(bossHpPct(1500)).toBe(100);
    expect(bossHpPct(500, 0)).toBe(0);
    expect(bossHpPct(500, -100)).toBe(0);
  });
});

describe('Hàm thuần: isBossLowHp (trùm dưới 25% máu)', () => {
  it('đúng khi 0 < hp <= 25% max', () => {
    expect(isBossLowHp(250, 1000)).toBe(true);
    expect(isBossLowHp(200, 1000)).toBe(true);
    expect(isBossLowHp(1, 1000)).toBe(true);
  });

  it('sai khi hp > 25% max hoặc hp <= 0 (đã chết)', () => {
    expect(isBossLowHp(251, 1000)).toBe(false);
    expect(isBossLowHp(500, 1000)).toBe(false);
    expect(isBossLowHp(1000, 1000)).toBe(false);
    expect(isBossLowHp(0, 1000)).toBe(false);
    expect(isBossLowHp(-10, 1000)).toBe(false);
  });
});

describe('Hàm thuần: weakWordsRemaining (từ khó còn lại)', () => {
  const c = [
    makeWord('w1', 'word1'),
    makeWord('w2', 'word2'),
    makeWord('w3', 'word3'),
    makeWord('w4', 'word4'),
  ];

  it('chưa học từ nào -> còn nguyên candidates', () => {
    expect(weakWordsRemaining(c, new Set())).toBe(4);
    expect(weakWordsRemaining(c, [])).toBe(4);
  });

  it('học được 2 từ -> còn 2 từ', () => {
    expect(weakWordsRemaining(c, new Set(['w1', 'w3']))).toBe(2);
    expect(weakWordsRemaining(c, ['w1', 'w3'])).toBe(2);
  });

  it('học hết -> còn 0', () => {
    expect(weakWordsRemaining(c, new Set(['w1', 'w2', 'w3', 'w4']))).toBe(0);
  });

  it('học id ngoài danh sách không làm giảm âm', () => {
    expect(weakWordsRemaining(c, new Set(['other1', 'other2']))).toBe(4);
    expect(weakWordsRemaining([], new Set(['w1']))).toBe(0);
  });
});

describe('Hàm thuần: accuracyPct (tỉ lệ chính xác)', () => {
  it('chưa trả lời câu nào: mặc định 100%', () => {
    expect(accuracyPct(0, 0)).toBe(100);
    expect(accuracyPct(0, -1)).toBe(100);
  });

  it('tính phần trăm đúng làm tròn', () => {
    expect(accuracyPct(1, 1)).toBe(100);
    expect(accuracyPct(0, 1)).toBe(0);
    expect(accuracyPct(1, 2)).toBe(50);
    expect(accuracyPct(1, 3)).toBe(33);
    expect(accuracyPct(2, 3)).toBe(67);
  });

  it('xử lý số âm', () => {
    expect(accuracyPct(-1, 5)).toBe(0);
  });
});

describe('Hàm thuần: streakLevelFor (mức hiển thị chuỗi)', () => {
  it('phân cấp đúng theo chuỗi combo', () => {
    expect(streakLevelFor(0)).toBe('none');
    expect(streakLevelFor(1)).toBe('none');
    expect(streakLevelFor(2)).toBe('warm');
    expect(streakLevelFor(3)).toBe('hot');
    expect(streakLevelFor(4)).toBe('hot');
    expect(streakLevelFor(5)).toBe('blaze');
    expect(streakLevelFor(10)).toBe('blaze');
  });
});

describe('Hàm thuần: summarizeBossBattle (tóm tắt thông số bento)', () => {
  it('tạo summary đầy đủ và chính xác', () => {
    const battle = {
      hp: 600,
      hearts: 2,
      combo: 3,
      maxCombo: 3,
      damage: 440,
      index: 4,
      status: 'fighting' as const,
    };
    const c = [
      makeWord('w1', 'word1'),
      makeWord('w2', 'word2'),
      makeWord('w3', 'word3'),
    ];
    const learned = new Set(['w1']);
    const summary = summarizeBossBattle(battle, c, learned, 3, 4);

    expect(summary).toEqual({
      hp: 600,
      hpPct: 60,
      damage: 440,
      accuracy: 75,
      streak: 3,
      weakRemaining: 2,
    });
  });
});
