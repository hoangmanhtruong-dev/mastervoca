import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StorageService } from '@/services/storageService';
import { seededRng } from '@/lib/core/rng';
import { addDays, dayNumber, localDateString } from '@/lib/core/dates';
import {
  applyResult,
  buildShareText,
  dailyWord,
  emptyWordleStats,
  evaluateGuess,
  isWordleCandidate,
  keyStates,
} from '@/lib/games/wordle';
import { buildCloze, buildClozeQuestions } from '@/lib/games/cloze';
import { buildGarden, gardenSummary, plantState } from '@/lib/games/garden';
import { buildBoard, CRITICAL_AT, matchGain, MISS_PENALTY, TIME_LIMIT, timeBonus, WARN_AT } from '@/lib/games/flipMatch';
import { multiplierFor, nextQuestion, pointsFor } from '@/lib/games/trueFalse';
import { emptyStats, makeWord } from './helpers';

describe('dates', () => {
  it('ngày giờ máy, cộng trừ ngày qua tháng/năm/năm nhuận', () => {
    expect(localDateString(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
    expect(dayNumber('2026-03-11') - dayNumber('2026-03-10')).toBe(1);
  });
});

describe('Wordle: chấm lượt đoán', () => {
  const E = (g: string, a: string) => evaluateGuess(g, a).map((s) => s[0]).join('');

  it('đúng hoàn toàn', () => {
    expect(E('crane', 'crane')).toBe('ccccc');
  });
  it('chữ lặp trong lượt đoán chỉ tô vàng theo số lần có trong đáp án', () => {
    expect(E('oozes', 'about')).toBe('paaaa'); // chỉ một chữ O trong "about": O đầu vàng, O sau xám
  });
  it('ví dụ kinh điển ERASE vs SPEED và FLOOR vs ROBOT', () => {
    expect(E('erase', 'speed')).toBe('paapp');
    expect(E('floor', 'robot')).toBe('aapcp');
  });
  it('chữ đúng vị trí được ưu tiên trước chữ lặp ở vị trí khác', () => {
    // đáp án "abbey", đoán "babes": b(0) vàng, a(1) vàng, b(2) xanh, e(3) xanh, s xám
    expect(E('babes', 'abbey')).toBe('ppcca');
  });
  it('keyStates lấy trạng thái tốt nhất của từng chữ', () => {
    const k = keyStates(['crane', 'trace'], 'react');
    expect(k.r).toBe('present');
    expect(k.a).toBe('correct'); // đúng vị trí ở cả hai lượt
    expect(k.c).toBe('correct'); // vàng ở 'crane' rồi xanh ở 'trace' -> lấy trạng thái tốt nhất
    expect(k.e).toBe('present');
    expect(k.t).toBe('present');
    expect(keyStates(['crane'], 'crane').c).toBe('correct');
    expect(keyStates(['zzzzz'], 'crane').z).toBe('absent');
  });
});

describe('Wordle: từ của ngày', () => {
  const pool = [
    ...Array.from({ length: 60 }, (_, i) => makeWord(`b0-${String(i).padStart(3, '0')}`, ['alpha', 'bravos', 'charlie', 'deltas', 'echoes'][i % 5] + (i > 4 ? String.fromCharCode(97 + (i % 26)) : ''), { band: '0-3.0' })),
    makeWord('b35-1', 'zebra', { band: '3.5-5.0' }),
    makeWord('x-1', 'tiny', { band: '0-3.0' }), // quá ngắn
    makeWord('x-2', 'table tennis', { band: '0-3.0' }), // có dấu cách
    makeWord('x-3', 'banana', { band: '0-3.0', topicId: 'custom-1' }), // từ tự nạp
  ];

  it('điều kiện từ hợp lệ', () => {
    expect(isWordleCandidate(makeWord('a', 'alpha'))).toBe(true);
    expect(isWordleCandidate(makeWord('a', 'tiny'))).toBe(false);
    expect(isWordleCandidate(makeWord('a', 'overlylongword'))).toBe(false);
    expect(isWordleCandidate(makeWord('a', 'ice-cream'))).toBe(false);
    expect(isWordleCandidate(makeWord('a', 'banana', { topicId: 'custom-9' }))).toBe(false);
  });

  it('cùng cấp độ + cùng ngày cho cùng từ, bất kể thứ tự dữ liệu', () => {
    const a = dailyWord(pool, '0-3.0', '2026-03-10');
    const b = dailyWord([...pool].reverse(), '0-3.0', '2026-03-10');
    expect(a?.id).toBe(b?.id);
    expect(a?.band).toBe('0-3.0');
    expect(['tiny', 'table tennis', 'banana']).not.toContain(a?.word);
  });

  it('đổi theo ngày và theo cấp độ; cấp không có từ thì undefined', () => {
    const days = new Set(Array.from({ length: 20 }, (_, i) => dailyWord(pool, '0-3.0', addDays('2026-03-01', i))?.id));
    expect(days.size).toBeGreaterThan(5);
    expect(dailyWord(pool, '3.5-5.0', '2026-03-10')?.word).toBe('zebra');
    expect(dailyWord(pool.filter((w) => w.band === '0-3.0'), '3.5-5.0', '2026-03-10')).toBeUndefined();
  });
});

describe('Wordle: chuỗi ngày và thống kê', () => {
  it('thắng liên tiếp tăng chuỗi, bỏ ngày thì về 1, thua thì về 0', () => {
    let s = emptyWordleStats();
    s = applyResult(s, '2026-03-10', true, 3);
    expect(s).toMatchObject({ streak: 1, best: 1, played: 1, won: 1, lastWonDate: '2026-03-10' });
    s = applyResult(s, '2026-03-11', true, 4);
    s = applyResult(s, '2026-03-12', true, 2);
    expect(s).toMatchObject({ streak: 3, best: 3 });
    s = applyResult(s, '2026-03-15', true, 6); // bỏ lỡ ngày
    expect(s.streak).toBe(1);
    expect(s.best).toBe(3);
    s = applyResult(s, '2026-03-16', false, 6);
    expect(s).toMatchObject({ streak: 0, best: 3, played: 5, won: 4 });
  });

  it('thắng hai lần cùng ngày không tăng chuỗi lần hai', () => {
    let s = applyResult(emptyWordleStats(), '2026-03-10', true, 2);
    s = applyResult(s, '2026-03-10', true, 2);
    expect(s.streak).toBe(1);
  });

  it('phân bố lượt đoán', () => {
    let s = emptyWordleStats();
    s = applyResult(s, '2026-03-10', true, 1);
    s = applyResult(s, '2026-03-11', true, 6);
    expect(s.distribution).toEqual([1, 0, 0, 0, 0, 1]);
  });

  it('chuỗi chia sẻ không lộ đáp án', () => {
    const t = buildShareText('2026-03-10', ['crane', 'react'], 'react', true);
    expect(t).toContain('MasterVoca Wordle 2026-03-10 2/6');
    expect(t).not.toContain('react');
    expect(t.split('\n')).toHaveLength(3);
    expect(buildShareText('2026-03-10', ['crane'], 'react', false)).toContain(' X/6');
  });
});

describe('Điền chỗ trống (cloze)', () => {
  it('che nguyên từ, không phân biệt hoa thường', () => {
    const c = buildCloze('sustainable', 'Sustainable development is vital.')!;
    expect(c).toEqual({ before: '', token: 'Sustainable', after: ' development is vital.' });
  });

  it('che dạng biến thể theo gốc từ', () => {
    expect(buildCloze('recommend', 'I highly recommended this book.')!.token).toBe('recommended');
    expect(buildCloze('sustainable', 'Sustainability matters.')!.token).toBe('Sustainability');
    expect(buildCloze('persuade', 'He tried to persuasion them.')).not.toBeNull();
  });

  it('không che nhầm bên trong một từ khác khi khớp nguyên từ, và trả null nếu câu không chứa từ', () => {
    const c = buildCloze('art', 'The party was an art show.')!;
    expect(c.token).toBe('art');
    expect(c.before).toBe('The party was an ');
    expect(buildCloze('zebra', 'There is nothing here.')).toBeNull();
  });

  it('từ nhiều chữ và có ký tự đặc biệt', () => {
    expect(buildCloze('table tennis', 'They play table tennis daily.')!.token).toBe('table tennis');
    expect(buildCloze('well-known', 'It is a well-known fact.')!.token).toBe('well-known');
  });

  it('bộ câu hỏi: đáp án nằm trong lựa chọn, loại từ không có trong câu, giới hạn số câu', () => {
    const words = Array.from({ length: 12 }, (_, i) => makeWord(`w${i}`, `topic${String.fromCharCode(97 + i)}`, { example: `A good ${`topic${String.fromCharCode(97 + i)}`} here.` }));
    words.push(makeWord('bad', 'missingword', { example: 'Nothing matches in this sentence.' }));
    const qs = buildClozeQuestions(words, { max: 10, rng: seededRng('c') });
    expect(qs).toHaveLength(10);
    expect(qs.some((q) => q.word.id === 'bad')).toBe(false);
    for (const q of qs) {
      expect(q.options.some((o) => o.id === q.word.id)).toBe(true);
      expect(q.options).toHaveLength(4);
    }
  });
});

describe('Vườn từ vựng', () => {
  it('trạng thái cây theo số ngày quá hạn', () => {
    expect(plantState({ due: '2026-03-12' }, '2026-03-10')).toBe('healthy');
    expect(plantState({ due: '2026-03-10' }, '2026-03-10')).toBe('thirsty');
    expect(plantState({ due: '2026-03-08' }, '2026-03-10')).toBe('thirsty');
    expect(plantState({ due: '2026-03-07' }, '2026-03-10')).toBe('wilted');
  });

  it('chỉ trồng cây cho từ đã có tiến độ, xếp cây héo/khát lên đầu', () => {
    const words = ['a', 'b', 'c', 'd', 'e'].map((id) => makeWord(id, `word${id}`));
    const stats = emptyStats({
      srs: {
        a: { box: 5, due: '2026-04-01', wrong: 0, seen: 5 },
        b: { box: 2, due: '2026-03-01', wrong: 1, seen: 2 }, // héo
        c: { box: 3, due: '2026-03-10', wrong: 0, seen: 3 }, // khát
        d: { box: 1, due: '2026-03-20', wrong: 0, seen: 1 },
        // e chưa học
      },
    });
    const plants = buildGarden(stats, words, '2026-03-10');
    expect(plants.map((p) => p.word.id)).toEqual(['b', 'c', 'a', 'd']);
    expect(plants[0]).toMatchObject({ state: 'wilted', overdueDays: 9 });
    expect(gardenSummary(plants)).toEqual({ total: 4, healthy: 2, thirsty: 1, wilted: 1, mature: 1 });
  });

  it('vườn rỗng khi chưa học gì', () => {
    expect(buildGarden(emptyStats(), [makeWord('a')], '2026-03-10')).toEqual([]);
    expect(gardenSummary([])).toEqual({ total: 0, healthy: 0, thirsty: 0, wilted: 0, mature: 0 });
  });
});

describe('Lật thẻ ghép cặp', () => {
  const words = Array.from({ length: 11 }, (_, i) => makeWord(`w${i}`, `word${i}`));
  const meaning = (w: { vietnamese: string }) => w.vietnamese;

  it('mỗi từ cho đúng 2 thẻ cùng pairId, tối đa 8 cặp, id thẻ duy nhất', () => {
    const board = buildBoard(words, meaning, seededRng('b'));
    expect(board).toHaveLength(16);
    expect(new Set(board.map((c) => c.id)).size).toBe(16);
    const byPair = new Map<string, string[]>();
    for (const c of board) byPair.set(c.pairId, [...(byPair.get(c.pairId) ?? []), c.kind]);
    expect(byPair.size).toBe(8);
    for (const kinds of byPair.values()) expect(kinds.sort()).toEqual(['meaning', 'word']);
  });

  it('trộn lặp lại được theo seed và ít từ thì bàn nhỏ hơn', () => {
    expect(buildBoard(words, meaning, seededRng('x')).map((c) => c.id)).toEqual(buildBoard(words, meaning, seededRng('x')).map((c) => c.id));
    expect(buildBoard(words.slice(0, 3), meaning)).toHaveLength(6);
  });

  it('điểm: mỗi cặp 100, chuỗi liên tiếp được cộng dồn tối đa 225; thưởng 5 điểm mỗi giây còn lại', () => {
    expect([1, 2, 3, 6, 7, 50].map(matchGain)).toEqual([100, 125, 150, 225, 225, 225]);
    expect(matchGain(0)).toBe(100);
    expect(timeBonus(0)).toBe(0);
    expect(timeBonus(40)).toBe(200);
    expect(timeBonus(-5)).toBe(0);
    expect(MISS_PENALTY).toBeGreaterThan(0);
  });

  it('mốc thời gian hợp lý: hạn giờ > cảnh báo > nhịp đếm > 0', () => {
    expect(TIME_LIMIT).toBeGreaterThan(WARN_AT);
    expect(WARN_AT).toBeGreaterThan(CRITICAL_AT);
    expect(CRITICAL_AT).toBeGreaterThan(0);
  });

});

describe('Đúng sai tốc độ', () => {
  it('hệ số điểm tăng mỗi 5 câu đúng liên tiếp và có trần x5', () => {
    expect([0, 4, 5, 9, 10, 19, 20, 100].map(multiplierFor)).toEqual([1, 1, 2, 2, 3, 4, 5, 5]);
    expect(pointsFor(10)).toBe(300);
  });

  const order = Array.from({ length: 6 }, (_, i) => makeWord(`w${i}`, `word${i}`));

  it('câu đúng hiển thị nghĩa của chính từ; câu sai hiển thị nghĩa của từ khác', () => {
    const t = nextQuestion(order, 2, Math.random, true);
    expect(t).toMatchObject({ isTrue: true });
    expect(t.shown.id).toBe(t.word.id);
    for (let i = 0; i < 50; i++) {
      const f = nextQuestion(order, i, seededRng(String(i)), false);
      expect(f.isTrue).toBe(false);
      expect(f.shown.id).not.toBe(f.word.id);
    }
  });

  it('một từ duy nhất thì luôn là câu đúng; chỉ số quay vòng', () => {
    expect(nextQuestion([order[0]], 3, () => 0.99).isTrue).toBe(true);
    expect(nextQuestion(order, 7, Math.random, true).word.id).toBe('w1');
  });

  it('cân bằng đúng/sai xấp xỉ một nửa', () => {
    const rng = seededRng('balance');
    const n = 2000;
    const trues = Array.from({ length: n }, (_, i) => nextQuestion(order, i, rng)).filter((q) => q.isTrue).length;
    expect(trues / n).toBeGreaterThan(0.45);
    expect(trues / n).toBeLessThan(0.55);
  });
});

describe('recordWordSuccess với countDaily:false (Wordle, tưới cây)', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-03-10T12:00:00'));
  });
  afterEach(() => vi.useRealTimers());

  it('vẫn cộng XP và cập nhật hộp ôn tập nhưng không tính vào trần/nhiệm vụ ngày', () => {
    const s = StorageService.recordWordSuccess('w1', 0, { countDaily: false });
    expect(s.xp).toBe(StorageService.getWordXp(0));
    expect(s.srs!.w1.box).toBe(1);
    expect(s.daily!.kills).toBe(0);

    const t = StorageService.recordWordSuccess('w2', 0);
    expect(t.daily!.kills).toBe(1);
  });

  it('không kích hoạt thưởng nhiệm vụ ngày', () => {
    for (let i = 0; i < 25; i++) StorageService.recordWordSuccess(`w${i}`, 0, { countDaily: false });
    const s = StorageService.getStats();
    expect(s.daily).toMatchObject({ kills: 0, claimed: false });
    expect(s.xp).toBe(25 * StorageService.getWordXp(0));
  });
});
