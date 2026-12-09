import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StorageService } from '@/services/storageService';
import { isoWeekKey } from '@/lib/core/dates';
import { seededRng } from '@/lib/core/rng';
import { MAX_WRONG, guessLetter, initBalloon, isSolved, maskWord, wordScore, wrongLetters } from '@/lib/games/balloon';
import { HOLES, ROUND_SECONDS, difficulty, holeLabel, keyToHole, planSpawn } from '@/lib/games/whack';
import { LANES, buildGates, clampLane, moveLane, resolveGate, travelMs } from '@/lib/games/laneRunner';
import { GRAVITY, isGone, launchFor, positionAt, segmentHitsCircle } from '@/lib/games/slice';
import { BOSS_HP, HEAL_ON_MISS, HEARTS, answerBattle, bossFor, bossScore, buildBossDeck, damageFor, initBattle, pickBossWords } from '@/lib/games/boss';
import { emptyStats, makeWord } from './helpers';

describe('tuần ISO', () => {
  it('thứ Hai là ngày đầu tuần; các ngày cùng tuần cùng khoá', () => {
    expect(isoWeekKey('2026-03-09')).toBe('2026-W11'); // thứ Hai
    expect(isoWeekKey('2026-03-15')).toBe('2026-W11'); // Chủ nhật
    expect(isoWeekKey('2026-03-16')).toBe('2026-W12');
  });
  it('xử lý ranh giới năm theo chuẩn ISO 8601', () => {
    expect(isoWeekKey('2026-01-01')).toBe('2026-W01');
    expect(isoWeekKey('2025-12-29')).toBe('2026-W01'); // thứ Hai thuộc tuần chứa thứ Năm 1/1/2026
    expect(isoWeekKey('2027-01-01')).toBe('2026-W53'); // 2026 có 53 tuần
    expect(isoWeekKey('2024-12-30')).toBe('2025-W01');
    expect(isoWeekKey('2020-12-31')).toBe('2020-W53');
  });
});

describe('thống kê từ sai theo tuần và kết quả trùm', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-03-10T12:00:00'));
  });
  afterEach(() => vi.useRealTimers());

  it('mỗi lần sai cộng một vào tuần hiện tại, tuần mới tách riêng', () => {
    StorageService.recordWordError('a');
    StorageService.recordWordError('a');
    StorageService.recordWordError('b');
    vi.setSystemTime(new Date('2026-03-17T12:00:00'));
    const s = StorageService.recordWordError('a');
    expect(s.weeklyMisses!['2026-W11']).toEqual({ a: 2, b: 1 });
    expect(s.weeklyMisses!['2026-W12']).toEqual({ a: 1 });
  });

  it('chỉ giữ 8 tuần gần nhất', () => {
    const base = new Date('2026-01-05T12:00:00').getTime();
    for (let i = 0; i < 12; i++) {
      vi.setSystemTime(base + i * 7 * 86400000);
      StorageService.recordWordError('w');
      StorageService.getStats();
    }
    expect(Object.keys(StorageService.getStats().weeklyMisses!).length).toBeLessThanOrEqual(8);
  });

  it('recordBossResult giữ sát thương cao nhất và nhớ đã hạ trùm', () => {
    StorageService.recordBossResult('2026-W11', 600, false);
    StorageService.recordBossResult('2026-W11', 400, false);
    expect(StorageService.getStats().boss!['2026-W11']).toEqual({ best: 600, defeated: false });
    StorageService.recordBossResult('2026-W11', 1000, true);
    StorageService.recordBossResult('2026-W11', 100, false);
    expect(StorageService.getStats().boss!['2026-W11']).toEqual({ best: 1000, defeated: true });
  });
});

describe('Giải cứu bằng chữ', () => {
  it('đoán đúng lộ chữ, thắng khi lộ hết', () => {
    let s = initBalloon('Sea');
    let r = guessLetter(s, 's');
    expect(r.result).toBe('hit');
    s = r.state;
    s = guessLetter(s, 'e').state;
    expect(s.status).toBe('playing');
    r = guessLetter(s, 'a');
    expect(r.state.status).toBe('won');
    expect(isSolved(r.state)).toBe(true);
  });

  it('đoán sai nổ một bóng, đủ 6 thì thua và lộ đáp án; chữ lặp / ký tự lạ không bị phạt', () => {
    let s = initBalloon('cat');
    for (const c of 'xyzqwj') s = guessLetter(s, c).state;
    expect(s.wrong).toBe(MAX_WRONG);
    expect(s.status).toBe('lost');
    expect(maskWord(s).every((m) => m.revealed)).toBe(true);
    expect(wrongLetters(s)).toEqual(['x', 'y', 'z', 'q', 'w', 'j']);

    let t = initBalloon('cat');
    t = guessLetter(t, 'x').state;
    expect(guessLetter(t, 'x')).toMatchObject({ result: 'repeat' });
    expect(guessLetter(t, '1').result).toBe('ignored');
    expect(guessLetter(t, ' ').result).toBe('ignored');
    expect(guessLetter(t, 'Enter').result).toBe('ignored');
    expect(t.wrong).toBe(1);
  });

  it('dấu cách và gạch nối hiện sẵn, không cần đoán', () => {
    let s = initBalloon('ice-cream');
    expect(maskWord(s).filter((m) => m.revealed).map((m) => m.ch)).toEqual(['-']);
    for (const c of 'icecram') s = guessLetter(s, c).state;
    expect(s.status).toBe('won');
  });

  it('sau khi kết thúc không nhận thêm chữ; điểm giảm theo số bóng nổ', () => {
    let s = initBalloon('go');
    s = guessLetter(guessLetter(s, 'g').state, 'o').state;
    expect(guessLetter(s, 'z').result).toBe('ignored');
    expect(wordScore(0, 0)).toBeGreaterThan(wordScore(3, 0));
    expect(wordScore(MAX_WRONG, 0)).toBe(100);
    expect(wordScore(0, 99)).toBe(100 + 25 * MAX_WRONG + 100);
  });
});

describe('Đập chuột', () => {
  const targets = ['a', 'b', 'c'].map((i) => makeWord(i, `tgt${i}`));
  const others = ['x', 'y'].map((i) => makeWord(i, `oth${i}`));

  it('bố cục phím: QWE/ASD/ZXC và bàn phím số đều chỉ tới 9 lỗ', () => {
    expect(['q', 'w', 'e', 'a', 's', 'd', 'z', 'x', 'c'].map((k) => keyToHole(k))).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect(['7', '8', '9', '4', '5', '6', '1', '2', '3'].map((k) => keyToHole(k))).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect(keyToHole('Q')).toBe(0);
    expect(keyToHole('p')).toBeUndefined();
    expect(Array.from({ length: HOLES }, (_, i) => holeLabel(i))).toEqual(['Q', 'W', 'E', 'A', 'S', 'D', 'Z', 'X', 'C']);
  });

  it('không bao giờ chọn lỗ đang có từ; hết lỗ trống thì null', () => {
    const rng = seededRng('w');
    for (let i = 0; i < 200; i++) {
      const occ = new Set([0, 1, 2, 3]);
      const sp = planSpawn(occ, targets, others, 10, rng)!;
      expect(occ.has(sp.hole)).toBe(false);
      expect(sp.hole).toBeGreaterThanOrEqual(0);
      expect(sp.hole).toBeLessThan(HOLES);
    }
    expect(planSpawn(new Set(Array.from({ length: HOLES }, (_, i) => i)), targets, others, 0)).toBeNull();
  });

  it('từ đúng chủ đề chiếm khoảng 40-55% và cờ isTarget khớp danh sách nguồn', () => {
    const rng = seededRng('ratio');
    let hits = 0;
    const n = 3000;
    for (let i = 0; i < n; i++) {
      const sp = planSpawn(new Set(), targets, others, 22, rng)!;
      expect(sp.isTarget ? targets : others).toContain(sp.word);
      if (sp.isTarget) hits++;
    }
    expect(hits / n).toBeGreaterThan(0.4);
    expect(hits / n).toBeLessThan(0.55);
  });

  it('thiếu một loại nguồn vẫn chạy được', () => {
    expect(planSpawn(new Set(), targets, [], 0)!.isTarget).toBe(true);
    expect(planSpawn(new Set(), [], others, 0)!.isTarget).toBe(false);
    expect(planSpawn(new Set(), [], [], 0)).toBeNull();
  });

  it('độ khó tăng dần: trồi nhanh hơn, ở lại ngắn hơn, nhiều từ nhiễu hơn', () => {
    const a = difficulty(0);
    const b = difficulty(ROUND_SECONDS);
    expect(b.spawnEveryMs).toBeLessThan(a.spawnEveryMs);
    expect(b.lifetimeMs).toBeLessThan(a.lifetimeMs);
    expect(b.targetRatio).toBeLessThan(a.targetRatio);
    expect(difficulty(-5)).toEqual(a);
    expect(difficulty(9999)).toEqual(b);
  });
});

describe('Chạy đường đua', () => {
  const words = Array.from({ length: 8 }, (_, i) => makeWord(`w${i}`, `word${i}`));

  it('di chuyển làn có giới hạn hai đầu', () => {
    expect(moveLane(0, -1)).toBe(0);
    expect(moveLane(0, 1)).toBe(1);
    expect(moveLane(LANES - 1, 1)).toBe(LANES - 1);
    expect(clampLane(99)).toBe(LANES - 1);
    expect(clampLane(-3)).toBe(0);
  });

  it('cổng: đủ 3 làn, đáp án nằm đúng ở làn đã ghi, đáp án ngẫu nhiên giữa các làn', () => {
    const gates = buildGates(words, emptyStats(), { max: 8, rng: seededRng('g') });
    expect(gates).toHaveLength(8);
    const lanes = new Set<number>();
    for (const g of gates) {
      expect(g.options).toHaveLength(LANES);
      expect(g.options[g.correctLane].id).toBe(g.word.id);
      expect(new Set(g.options.map((o) => o.id)).size).toBe(LANES);
      lanes.add(g.correctLane);
    }
    expect(lanes.size).toBeGreaterThan(1);
  });

  it('resolveGate đúng khi nhân vật ở làn đáp án', () => {
    expect(resolveGate(1, { correctLane: 1 })).toBe(true);
    expect(resolveGate(0, { correctLane: 1 })).toBe(false);
  });

  it('tốc độ tăng dần theo mốc nhưng có mức sàn', () => {
    expect(travelMs(0)).toBeGreaterThan(travelMs(5));
    expect(travelMs(5)).toBeGreaterThan(travelMs(10));
    expect(travelMs(9999)).toBe(2400);
    expect(travelMs(-4)).toBe(travelMs(0));
  });

  it('ít hơn 2 lựa chọn thì bỏ câu đó', () => {
    expect(buildGates([words[0]], emptyStats())).toEqual([]);
  });
});

describe('Chém chữ: hình học và quỹ đạo', () => {
  it('đoạn chém cắt hình tròn khi đi xuyên qua, khi sượt qua trong bán kính, và không cắt khi ở xa', () => {
    expect(segmentHitsCircle(0, 0, 100, 0, 50, 0, 10)).toBe(true); // xuyên qua tâm
    expect(segmentHitsCircle(0, 5, 100, 5, 50, 0, 10)).toBe(true); // lệch 5 < r
    expect(segmentHitsCircle(0, 30, 100, 30, 50, 0, 10)).toBe(false); // xa hơn r
    expect(segmentHitsCircle(0, 0, 20, 0, 50, 0, 10)).toBe(false); // đoạn ngắn không tới
    expect(segmentHitsCircle(60, 0, 100, 0, 50, 0, 10)).toBe(true); // điểm đầu nằm sát trong bán kính
  });

  it('đoạn có độ dài 0 (chạm một điểm) chỉ trúng khi điểm đó trong hình tròn', () => {
    expect(segmentHitsCircle(50, 0, 50, 0, 50, 0, 10)).toBe(true);
    expect(segmentHitsCircle(80, 0, 80, 0, 50, 0, 10)).toBe(false);
  });

  it('quả được tung trong khung, lên tới đỉnh rồi rơi xuống và biến mất', () => {
    const w = 900;
    const h = 600;
    const rng = seededRng('s');
    for (let i = 0; i < 4; i++) {
      const l = launchFor(i, 4, w, h, rng);
      expect(l.x0).toBeGreaterThan(0);
      expect(l.x0).toBeLessThan(w);
      expect(positionAt(l, l.delay - 0.01)).toBeNull();
      const t0 = l.delay;
      const tApex = t0 + -l.vy / GRAVITY;
      const apex = positionAt(l, tApex)!;
      expect(apex.y).toBeLessThan(h * 0.6); // lên hẳn nửa trên của khung để dễ thấy và dễ chém
      expect(apex.y).toBeGreaterThan(h * 0.1); // nhưng không bay mất ra ngoài đỉnh
      expect(isGone(l, t0 + 0.1, h)).toBe(false);
      expect(isGone(l, tApex, h)).toBe(false);
      expect(isGone(l, tApex * 3, h)).toBe(true);
    }
  });

  it('các quả được tung lần lượt, không trùng thời điểm', () => {
    const delays = Array.from({ length: 4 }, (_, i) => launchFor(i, 4, 900, 600, seededRng('d' + i)).delay);
    expect([...delays].sort((a, b) => a - b)).toEqual(delays);
    expect(new Set(delays).size).toBe(4);
  });
});

describe('Trùm cuối tuần', () => {
  const words = Array.from({ length: 20 }, (_, i) => makeWord(`w${i}`, `word${i}`));

  it('chọn từ sai nhiều nhất tuần này trước, rồi sai nhiều nhất mọi thời gian, rồi sổ tay từ khó; không trùng, có giới hạn', () => {
    const stats = emptyStats({
      mistypedWordIds: ['w9', 'w1'],
      srs: {
        w2: { box: 1, due: '2026-03-10', wrong: 5, seen: 6 },
        w3: { box: 1, due: '2026-03-10', wrong: 2, seen: 3 },
        w4: { box: 1, due: '2026-03-10', wrong: 0, seen: 3 }, // không sai -> không chọn
      },
      weeklyMisses: { '2026-W11': { w7: 4, w8: 1 }, '2026-W10': { w5: 9 } },
    });
    const picked = pickBossWords(stats, words, '2026-W11', 10).map((w) => w.id);
    expect(picked).toEqual(['w7', 'w8', 'w2', 'w3', 'w9', 'w1']);
    expect(pickBossWords(stats, words, '2026-W11', 3).map((w) => w.id)).toEqual(['w7', 'w8', 'w2']);
    // tuần khác không lẫn vào
    expect(picked).not.toContain('w5');
  });

  it('bỏ qua id không còn trong kho từ', () => {
    const stats = emptyStats({ weeklyMisses: { '2026-W11': { ghost: 9, w1: 1 } } });
    expect(pickBossWords(stats, words, '2026-W11').map((w) => w.id)).toEqual(['w1']);
  });

  it('bộ câu hỏi quay vòng các từ, đáp án luôn nằm trong lựa chọn, hai kiểu xen kẽ', () => {
    const cand = words.slice(0, 4);
    const deck = buildBossDeck(cand, words, 24, seededRng('d'));
    expect(deck).toHaveLength(12); // 4 từ x 3 lượt
    for (const q of deck) {
      expect(q.options.some((o) => o.id === q.word.id)).toBe(true);
      expect(q.options).toHaveLength(4);
    }
    expect(new Set(deck.map((q) => q.type))).toEqual(new Set(['meaning', 'word']));
    expect(deck.slice(0, 4).map((q) => q.word.id)).toEqual(['w0', 'w1', 'w2', 'w3']);
    expect(buildBossDeck([], words)).toEqual([]);
    expect(buildBossDeck(cand, words, 5)).toHaveLength(5);
  });

  it('sát thương tăng theo combo và có trần', () => {
    expect([1, 2, 3, 5, 6, 50].map(damageFor)).toEqual([100, 120, 140, 180, 180, 180]);
    expect(damageFor(0)).toBe(100);
  });

  it('trận đấu: đúng liên tiếp hạ trùm; sai mất tim, trùm hồi máu, combo về 0', () => {
    let s = initBattle();
    expect(s).toMatchObject({ hp: BOSS_HP, hearts: HEARTS, status: 'fighting' });
    s = answerBattle(s, true, 30);
    s = answerBattle(s, true, 30);
    expect(s).toMatchObject({ hp: BOSS_HP - 100 - 120, combo: 2, damage: 220 });
    s = answerBattle(s, false, 30);
    expect(s).toMatchObject({ hp: BOSS_HP - 220 + HEAL_ON_MISS, hearts: HEARTS - 1, combo: 0, maxCombo: 2 });
    let t = initBattle();
    for (let i = 0; i < 20 && t.status === 'fighting'; i++) t = answerBattle(t, true, 30);
    expect(t.status).toBe('won');
    expect(t.hp).toBe(0);
    expect(t.damage).toBe(BOSS_HP); // sát thương không vượt quá máu còn lại
  });

  it('hết tim thì thua; hết câu hỏi mà trùm còn máu thì trùm bỏ trốn; kết thúc rồi không đổi nữa', () => {
    let s = initBattle();
    for (let i = 0; i < HEARTS; i++) s = answerBattle(s, false, 30);
    expect(s.status).toBe('lost');
    expect(answerBattle(s, true, 30)).toBe(s);

    let e = initBattle();
    e = answerBattle(e, true, 2);
    e = answerBattle(e, true, 2);
    expect(e.status).toBe('escaped');
    expect(e.damage).toBe(220);
  });

  it('điểm trận: thua/bỏ trốn = sát thương; hạ trùm được thưởng theo tim còn lại và tốc độ', () => {
    const win = (wrongs: number, total = 24) => {
      let s = initBattle();
      for (let i = 0; i < wrongs; i++) s = answerBattle(s, false, total);
      while (s.status === 'fighting') s = answerBattle(s, true, total);
      return s;
    };
    const clean = win(0);
    const messy = win(2);
    expect(clean.status).toBe('won');
    expect(bossScore(clean, 24)).toBeGreaterThan(bossScore(messy, 24));
    expect(bossScore(clean, 24)).toBe(clean.damage + 200 * HEARTS + 20 * (24 - clean.index));
    expect(bossScore(clean, 24)).toBeLessThanOrEqual(5000); // dưới trần phía máy chủ
    let lost = initBattle();
    lost = answerBattle(answerBattle(lost, true, 24), false, 24);
    for (let i = 0; i < HEARTS; i++) lost = answerBattle(lost, false, 24);
    expect(lost.status).toBe('lost');
    expect(bossScore(lost, 24)).toBe(lost.damage);
  });

  it('trùm của tuần cố định theo khoá tuần và đổi giữa các tuần', () => {
    expect(bossFor('2026-W11')).toEqual(bossFor('2026-W11'));
    const names = new Set(Array.from({ length: 30 }, (_, i) => bossFor(`2026-W${String(i + 1).padStart(2, '0')}`).name));
    expect(names.size).toBeGreaterThan(10);
    const b = bossFor('2026-W11');
    expect(b.hue).toBeGreaterThanOrEqual(0);
    expect(b.hue).toBeLessThan(360);
    expect([1, 2, 3]).toContain(b.eyes);
  });
});
