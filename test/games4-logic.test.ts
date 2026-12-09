import { beforeEach, describe, expect, it } from 'vitest';
import { mulberry32 } from '@/lib/core/rng';
import { buildBridgeQuestions, canPlayBridge } from '@/lib/games/bridge';
import { catchLetter, catchTile, COLS, DECOYS, initStack, isStackable, isVisible, stepStack, timeFor, type StackState } from '@/lib/games/letterStack';
import { adjacent, clueMask, generateGrid, isValidPath, lineCells, matchSelection, MIN_WORDS, spell, type Cell } from '@/lib/games/wordGrid';
import { buildIslands, isIslandComplete, isIslandUnlocked, isStageUnlocked, islandStars, stageGame, starsFor, STAGES_PER_ISLAND } from '@/lib/games/adventure';
import { StorageService } from '@/services/storageService';
import { emptyStats, makeWord } from './helpers';
import type { RoundResult } from '@/types/vocab';

const NAMES = ['river', 'stone', 'cloud', 'bridge', 'garden', 'window', 'planet', 'forest', 'castle', 'island', 'market', 'silver', 'travel', 'winter', 'summer'];
const words = NAMES.map((w, i) => makeWord(`w${i}`, w, { collocation: `adj${i} ${w}` }));

describe('Xây cầu: bộ tạo câu hỏi', () => {
  it('che đúng từ trong cụm, đáp án nằm trong 4 lựa chọn không trùng', () => {
    const qs = buildBridgeQuestions(words, { rng: mulberry32(1), max: 20 });
    expect(qs.length).toBe(words.length);
    for (const q of qs) {
      expect(q.parts.before + q.parts.token + q.parts.after).toBe(q.word.collocation);
      expect(q.parts.token.toLowerCase()).toBe(q.word.word);
      expect(q.options).toHaveLength(4);
      expect(new Set(q.options.map((o) => o.id)).size).toBe(4);
      expect(q.options.some((o) => o.id === q.word.id)).toBe(true);
    }
  });

  it('bỏ từ không có cụm, cụm không chứa từ, hoặc cụm chỉ gồm đúng từ đó', () => {
    const odd = [
      makeWord('a', 'alpha'), // không có cụm
      makeWord('b', 'bravo', { collocation: 'something else' }), // không chứa từ
      makeWord('c', 'charlie', { collocation: 'charlie' }), // không còn gợi ý
      ...words.slice(0, 4),
    ];
    const qs = buildBridgeQuestions(odd, { rng: mulberry32(2) });
    expect(qs.map((q) => q.word.id).sort()).toEqual(['w0', 'w1', 'w2', 'w3']);
  });

  it('canPlayBridge cần ít nhất 4 cụm dùng được', () => {
    expect(canPlayBridge(words.slice(0, 3))).toBe(false);
    expect(canPlayBridge(words.slice(0, 4))).toBe(true);
  });
});

describe('Xếp chữ rơi', () => {
  const visibleAll = (s: StackState): StackState => ({ ...s, tiles: s.tiles.map((t, i) => ({ ...t, y: 0.1 + i * 0.05 })) });

  it('chỉ nhận từ gồm chữ cái dài 3-9', () => {
    expect(isStackable('river')).toBe(true);
    expect(isStackable('at')).toBe(false);
    expect(isStackable('ice cream')).toBe(false);
    expect(isStackable('extraordinary')).toBe(false);
  });

  it('khởi tạo: đủ chữ của từ cộng chữ nhiễu không thuộc từ, cột nằm trong khung', () => {
    const s = initStack('river', mulberry32(3));
    expect(s.tiles).toHaveLength(5 + DECOYS);
    const sorted = s.tiles.map((t) => t.ch).sort().join('');
    expect(sorted.includes('eirrv'.split('').sort().join(''))).toBe(false); // thứ tự đã xáo
    for (const l of 'river') expect(s.tiles.some((t) => t.ch === l)).toBe(true);
    const decoys = s.tiles.filter((t, i, a) => a.findIndex((x) => x.id === t.id) === i).map((t) => t.ch).filter((c) => !'river'.includes(c));
    expect(decoys).toHaveLength(DECOYS);
    expect(s.tiles.every((t) => t.col >= 0 && t.col < COLS)).toBe(true);
    expect(s.timeLeft).toBe(timeFor('river'));
  });

  it('bắt đúng thứ tự thì xếp xong; bắt nhầm báo wrong và không tiến', () => {
    let s = visibleAll(initStack('cat', mulberry32(4)));
    expect(catchLetter(s, 'a').result).toBe('wrong'); // chữ kế tiếp là c
    s = catchLetter(s, 'a').state;
    expect(s.placed).toBe(0);
    for (const ch of 'cat') {
      s = visibleAll(s); // chữ vừa bắt quay lại trên đầu, cho hiện lại để đơn giản
      const r = catchLetter(s, ch);
      expect(r.result).toBe('correct');
      s = r.state;
    }
    expect(s.placed).toBe(3);
    expect(s.status).toBe('done');
    expect(catchLetter(s, 'c').result).toBe('none'); // xong rồi thì không nhận nữa
  });

  it('chữ chưa vào khung, phím không phải chữ, hoặc chữ không có trong khung thì bỏ qua', () => {
    const s = initStack('cat', mulberry32(5));
    const hidden = { ...s, tiles: s.tiles.map((t) => ({ ...t, y: -0.5 })) };
    expect(catchLetter(hidden, 'c').result).toBe('none');
    expect(catchLetter(visibleAll(s), '1').result).toBe('none');
    const v = visibleAll(s);
    const absent = 'abcdefghijklmnopqrstuvwxyz'.split('').find((c) => !v.tiles.some((t) => t.ch === c))!;
    expect(catchLetter(v, absent).result).toBe('none');
  });

  it('bấm vào chữ chưa vào khung hoặc id không tồn tại thì không có tác dụng', () => {
    const s = initStack('cat', mulberry32(5));
    const hidden = { ...s, tiles: s.tiles.map((t) => ({ ...t, y: -0.5 })) };
    expect(catchTile(hidden, hidden.tiles[0].id).result).toBe('none');
    expect(catchTile(visibleAll(s), 999).result).toBe('none');
  });

  it('chữ lặp (book): hai chữ o đều xếp được', () => {
    let s = visibleAll(initStack('book', mulberry32(6)));
    for (const ch of 'book') {
      const r = catchLetter(visibleAll(s), ch);
      expect(r.result).toBe('correct');
      s = r.state;
    }
    expect(s.status).toBe('done');
  });

  it('bắt bằng bấm chuột: chữ quay lại trên đầu sau khi bị bắt', () => {
    const s = visibleAll(initStack('dog', mulberry32(7)));
    const first = s.tiles.find((t) => t.ch === 'd')!;
    const r = catchTile(s, first.id);
    expect(r.result).toBe('correct');
    expect(isVisible(r.state.tiles.find((t) => t.id === first.id)!)).toBe(false);
  });

  it('chữ rơi chạm đáy quay lại đỉnh; hết giờ thì timeout', () => {
    let s = visibleAll(initStack('cat', mulberry32(8)));
    s = { ...s, tiles: s.tiles.map((t) => ({ ...t, y: 0.99 })) };
    const after = stepStack(s, 0.5, mulberry32(9));
    expect(after.tiles.every((t) => t.y < 0.1)).toBe(true);
    const out = stepStack({ ...s, timeLeft: 0.2 }, 0.5, mulberry32(9));
    expect(out.status).toBe('timeout');
    expect(stepStack(out, 1)).toBe(out); // đã kết thúc thì đứng yên
  });
});

describe('Nối chữ trong lưới: bộ sinh lưới', () => {
  const pool = NAMES.map((w, i) => makeWord(`g${i}`, w));

  it('với nhiều seed: đường thẳng đủ 8 hướng, chữ khớp từ, đủ số từ', () => {
    const seenDirs = new Set<string>();
    for (let seed = 1; seed <= 60; seed++) {
      const g = generateGrid(pool, { rng: mulberry32(seed) });
      expect(g, `seed ${seed}`).not.toBeNull();
      const grid = g!;
      expect(grid.placed.length).toBeGreaterThanOrEqual(MIN_WORDS);
      for (const p of grid.placed) {
        expect(p.path).toHaveLength(p.text.length);
        const line = lineCells(p.path[0], p.path[p.path.length - 1]);
        expect(line).toEqual(p.path);
        expect(spell(grid, p.path)).toBe(p.text);
        if (p.dir) {
          seenDirs.add(`${p.dir[0]},${p.dir[1]}`);
        } else if (p.path.length >= 2) {
          const dr = Math.sign(p.path[1][0] - p.path[0][0]);
          const dc = Math.sign(p.path[1][1] - p.path[0][1]);
          seenDirs.add(`${dr},${dc}`);
        }
        for (const [r, c] of p.path) {
          expect(r >= 0 && c >= 0 && r < grid.size && c < grid.size).toBe(true);
        }
      }
      expect(grid.letters.flat().every((c) => /^[a-z]$/.test(c))).toBe(true);
    }
    expect(seenDirs.size).toBe(8);
  });

  it('cùng seed cho cùng lưới', () => {
    const a = generateGrid(pool, { rng: mulberry32(11) });
    const b = generateGrid(pool, { rng: mulberry32(11) });
    expect(a).toEqual(b);
  });

  it('trả về null khi không đủ từ dùng được; bỏ từ trùng và từ có khoảng trắng', () => {
    expect(generateGrid(pool.slice(0, 3))).toBeNull();
    const bad = [makeWord('x1', 'ice cream'), makeWord('x2', 'at'), makeWord('x3', 'river'), makeWord('x4', 'river'), makeWord('x5', 'stone'), makeWord('x6', 'cloud')];
    expect(generateGrid(bad)).toBeNull(); // chỉ còn 3 từ khác nhau dùng được
  });

  it('matchSelection: nhận đường hợp lệ, từ chối đường đứt quãng, lặp ô, từ đã tìm, hoặc sai chữ', () => {
    const grid = generateGrid(pool, { rng: mulberry32(12) })!;
    const target = grid.placed[0];
    expect(matchSelection(grid, target.path, new Set())?.text).toBe(target.text);
    expect(matchSelection(grid, target.path, new Set([target.text]))).toBeNull();
    expect(matchSelection(grid, target.path.slice(0, -1), new Set())).toBeNull(); // thiếu chữ cuối
    const gap: Cell[] = [target.path[0], [target.path[0][0] + 3, target.path[0][1]]];
    expect(isValidPath(gap)).toBe(false);
    expect(isValidPath([target.path[0], target.path[1], target.path[0]])).toBe(false);
    expect(adjacent([0, 0], [1, 1])).toBe(true);
    expect(adjacent([0, 0], [0, 2])).toBe(false);
  });

  it('clueMask chỉ lộ chữ đầu và độ dài', () => {
    expect(clueMask('river')).toBe('r _ _ _ _ (5)');
  });
});

describe('Bản đồ phiêu lưu: logic', () => {
  beforeEach(() => localStorage.clear());

  const topicWords = (topicId: string, n: number, band: '0-3.0' | '3.5-5.0' = '0-3.0') =>
    Array.from({ length: n }, (_, i) => makeWord(`${topicId}-${i}`, NAMES[i % NAMES.length], { topicId, topicName: topicId, band, collocation: `adj ${NAMES[i % NAMES.length]}` }));

  it('buildIslands: gom theo chủ đề, giữ thứ tự, bỏ chủ đề tự nạp, lọc theo cấp', () => {
    const all = [...topicWords('a', 3), ...topicWords('custom-1', 3), ...topicWords('b', 2), ...topicWords('c', 2, '3.5-5.0')];
    expect(buildIslands(all).map((i) => i.topicId)).toEqual(['a', 'b', 'c']);
    expect(buildIslands(all, '0-3.0').map((i) => i.topicId)).toEqual(['a', 'b']);
    expect(buildIslands(all)[0].words).toHaveLength(3);
  });

  it('stageGame: chặng đầu cố định; game Pro chỉ khi là Pro và đủ dữ liệu, nếu không dùng game miễn phí thay thế', () => {
    const rich = topicWords('a', 12);
    expect(stageGame(0, rich, false)).toBe('flip-match');
    expect(stageGame(1, rich, true)).toBe('quiz');
    expect(stageGame(2, rich, true)).toBe('bridge');
    expect(stageGame(2, rich, false)).toBe('true-false');
    expect(stageGame(3, rich, true)).toBe('word-grid');
    expect(stageGame(3, rich, false)).toBe('balloon-rescue');
    expect(stageGame(4, rich, true)).toBe('letter-stack');
    expect(stageGame(4, rich, false)).toBe('falling');
    const poor = rich.slice(0, 3); // thiếu dữ liệu: Pro cũng phải dùng game thay thế
    expect(stageGame(2, poor, true)).toBe('true-false');
    expect(stageGame(3, poor, true)).toBe('balloon-rescue');
    expect(stageGame(4, poor, true)).toBe('falling');
  });

  const res = (extra: Partial<RoundResult>): RoundResult => ({ wordsLearned: 5, totalXp: 0, highestCombo: 0, accuracy: 100, ...extra });
  it('starsFor: thua hoặc không đúng từ nào là 0; 1/2/3 sao theo độ chính xác', () => {
    expect(starsFor(res({ gameOver: true }))).toBe(0);
    expect(starsFor(res({ wordsLearned: 0 }))).toBe(0);
    expect(starsFor(res({ accuracy: 50 }))).toBe(1);
    expect(starsFor(res({ accuracy: 70 }))).toBe(2);
    expect(starsFor(res({ accuracy: 89 }))).toBe(2);
    expect(starsFor(res({ accuracy: 90 }))).toBe(3);
  });

  it('recordAdventureStage chỉ giữ số sao cao nhất, kẹp 0-3, lưu qua lần đọc lại', () => {
    StorageService.recordAdventureStage('a', 2, 2);
    StorageService.recordAdventureStage('a', 2, 1);
    StorageService.recordAdventureStage('a', 0, 9);
    const stats = StorageService.getStats();
    expect(stats.adventure!.a.stars).toEqual([3, 0, 2]);
    expect(islandStars(stats, 'a')).toEqual([3, 0, 2, 0, 0]);
  });

  it('mở khoá tuần tự: đảo đầu luôn mở; đảo sau mở khi đảo trước đủ sao; chặng sau mở khi chặng trước có sao', () => {
    const islands = buildIslands([...topicWords('a', 4), ...topicWords('b', 4)]);
    let stats = emptyStats({ adventure: {} });
    expect(isIslandUnlocked(stats, islands, 0)).toBe(true);
    expect(isIslandUnlocked(stats, islands, 1)).toBe(false);
    expect(isStageUnlocked(stats, 'a', 0)).toBe(true);
    expect(isStageUnlocked(stats, 'a', 1)).toBe(false);

    stats = emptyStats({ adventure: { a: { stars: [1, 1, 1, 1] } } });
    expect(isIslandComplete(stats, 'a')).toBe(false); // mới 4/5 chặng
    expect(isStageUnlocked(stats, 'a', 4)).toBe(true);

    stats = emptyStats({ adventure: { a: { stars: Array(STAGES_PER_ISLAND).fill(1) } } });
    expect(isIslandComplete(stats, 'a')).toBe(true);
    expect(isIslandUnlocked(stats, islands, 1)).toBe(true);
    stats = emptyStats({ adventure: { a: { stars: [1, 1, 0, 1, 1] } } });
    expect(isIslandUnlocked(stats, islands, 1)).toBe(false); // một chặng 0 sao vẫn chưa xong đảo
  });
});
