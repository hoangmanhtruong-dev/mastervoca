// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addDays } from '@/lib/core/dates';
import {
  applyBossSrsGrade,
  fadingWordIds,
  FORGOT_BELOW,
  LAPSE_ELAPSED_DAYS,
  REMEMBER_AT,
  retention,
} from '@/lib/learning/memory';
import { DEFAULT_FILTER, filterHardWords } from '@/lib/learning/notebook';
import {
  buildAcceptedAnswers,
  buildBossDeck,
  buildBossDeckWithOptions,
  buildReviewQueue,
  calcRunPoints,
  gradeBossAnswer,
  maskWordInSentence,
  normalizeBossInput,
  questionKindFor,
  type BossAnswer,
  type BossQuestionItem,
} from '@/lib/games/weeklyBossArena';
import { StorageService } from '@/services/storageService';
import { emptyStats, makeWord } from './helpers';

const TODAY = '2026-03-10';
const WEEK_KEY = '2026-W11';

function buildRichWordBank() {
  return [
    makeWord('rev1', 'resilient', {
      topicId: 't-mind',
      vietnamese: 'kiên cường',
      example: 'She was resilient after setbacks.',
    }),
    makeWord('rev2', 'retreat', {
      topicId: 't-action',
      vietnamese: 'rút lui',
      example: 'The scouts had to retreat safely.',
    }),
    makeWord('rev3', 'conquer', {
      topicId: 't-action',
      vietnamese: 'chinh phục',
      example: 'He conquered his fear of heights.',
    }),
    makeWord('rev4', 'fragile', {
      topicId: 't-obj',
      vietnamese: 'mong manh',
      example: 'Handle this fragile glass with care.',
    }),
    makeWord('rec1', 'shelter', {
      topicId: 't-home',
      vietnamese: 'nơi trú ẩn',
      example: 'We found shelter under a bridge.',
    }),
    makeWord('rec2', 'borrow', {
      topicId: 't-daily',
      vietnamese: 'mượn',
      example: 'May I borrow your pen?',
    }),
    makeWord('rec3', 'glimpse', {
      topicId: 't-sight',
      vietnamese: 'cái nhìn thoáng qua',
      example: 'I caught a glimpse of the fox.',
    }),
    makeWord('rec4', 'lantern', {
      topicId: 't-obj',
      vietnamese: 'đèn lồng',
      example: 'She lit a lantern in the dark.',
    }),
    makeWord('rec5', 'compass', {
      topicId: 't-travel',
      vietnamese: 'la bàn',
      example: 'A compass always points north.',
    }),
    makeWord('rec6', 'harvest', {
      topicId: 't-nature',
      vietnamese: 'thu hoạch',
      example: 'Farmers harvest rice in autumn.',
    }),
    makeWord('ctx1', 'ancient', {
      topicId: 't-history',
      vietnamese: 'cổ xưa',
      example: 'The temple is ancient.',
      collocation: 'ancient civilization',
    }),
    makeWord('ctx2', 'voyage', {
      topicId: 't-travel',
      vietnamese: 'chuyến hải trình',
      example: 'The voyage lasted three weeks.',
      collocation: 'long sea voyage',
    }),
    makeWord('phrase1', 'ice cream', {
      topicId: 't-food',
      vietnamese: 'kem',
      example: 'Children love ice cream in summer.',
    }),
    makeWord('sample1', 'bridge', {
      topicId: 't-city',
      vietnamese: 'cây cầu',
      example: 'They walked across the bridge.',
    }),
    makeWord('sample2', 'forest', {
      topicId: 't-nature',
      vietnamese: 'khu rừng',
      example: 'Birds sing in the forest.',
    }),
    makeWord('sample3', 'harbor', {
      topicId: 't-city',
      vietnamese: 'bến cảng',
      example: 'Boats rest in the harbor.',
    }),
  ];
}

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(new Date(`${TODAY}T12:00:00`));
});

afterEach(() => {
  vi.useRealTimers();
});

describe('1. Chọn bộ đề cá nhân hóa (buildBossDeck)', () => {
  it('chọn đúng 8 câu theo tỷ lệ 4 recent · 3 review · 1 context và ưu tiên từ sai nhiều nhất tuần này', () => {
    const words = buildRichWordBank();
    const stats = emptyStats({
      completedWordIds: ['rec1', 'rec2', 'rec3', 'rec4', 'ctx1'],
      mistypedWordIds: ['rev3', 'rev4'],
      weeklyMisses: {
        [WEEK_KEY]: {
          rev1: 5, // sai nhiều nhất tuần này
          rev2: 2,
        },
      },
      srs: {
        rev1: { box: 1, due: TODAY, wrong: 5, seen: 6, last: addDays(TODAY, -3) },
        rev2: { box: 1, due: TODAY, wrong: 2, seen: 3, last: addDays(TODAY, -3) },
        rev3: { box: 1, due: TODAY, wrong: 3, seen: 4, last: addDays(TODAY, -4) },
        rev4: { box: 1, due: TODAY, wrong: 1, seen: 2, last: addDays(TODAY, -2) },
        rec1: { box: 1, due: addDays(TODAY, 1), wrong: 0, seen: 1, last: TODAY },
        rec2: { box: 1, due: addDays(TODAY, 1), wrong: 0, seen: 1, last: addDays(TODAY, -1) },
        rec3: { box: 1, due: addDays(TODAY, 1), wrong: 0, seen: 1, last: addDays(TODAY, -2) },
        rec4: { box: 1, due: addDays(TODAY, 1), wrong: 0, seen: 1, last: addDays(TODAY, -3) },
        ctx1: { box: 3, due: addDays(TODAY, 7), wrong: 0, seen: 5, last: addDays(TODAY, -10) },
      },
    });

    const res = buildBossDeckWithOptions(words, stats, 2, {
      weekKey: WEEK_KEY,
      today: TODAY,
      seed: 101,
    });

    expect(res.deck).toHaveLength(8);
    expect(res.insufficientPersonalWords).toBe(false);
    expect(res.counts).toEqual({ recent: 4, review: 3, context: 1, sample: 0 });

    const reviewIds = res.deck.filter((q) => q.source === 'review').map((q) => q.wordId);
    expect(reviewIds).toContain('rev1');
    expect(reviewIds).toContain('rev2');

    // Từ nguồn context có collocation phải tạo câu chỗ trống từ collocation
    const ctxItem = res.deck.find((q) => q.source === 'context');
    expect(ctxItem).toBeDefined();
    expect(ctxItem!.wordId).toBe('ctx1');
    expect(ctxItem!.sentence).toContain('___');
    expect(ctxItem!.fullSentence).toBe('ancient civilization');
  });

  it('user mới (0–3 từ đã học): insufficientPersonalWords === true và bù đủ 8 câu từ sample', () => {
    const words = buildRichWordBank();
    const freshRes = buildBossDeckWithOptions(words, emptyStats(), 2, {
      weekKey: WEEK_KEY,
      today: TODAY,
      seed: 7,
    });
    expect(freshRes.insufficientPersonalWords).toBe(true);
    expect(freshRes.deck).toHaveLength(8);
    expect(freshRes.counts.sample).toBe(8);

    const fewStats = emptyStats({ completedWordIds: ['rec1', 'rec2', 'rec3'] });
    const fewRes = buildBossDeckWithOptions(words, fewStats, 2, {
      weekKey: WEEK_KEY,
      today: TODAY,
      seed: 7,
    });
    expect(fewRes.insufficientPersonalWords).toBe(true);
    expect(fewRes.deck).toHaveLength(8);
    expect(fewRes.counts.recent + fewRes.counts.context + fewRes.counts.sample).toBe(8);
  });

  it('khử trùng mặt chữ giữa 2 chủ đề khác wordId (không có 2 câu trùng normalizeBossInput(word))', () => {
    const words = [
      makeWord('bank-finance', 'bank', { topicId: 't-fin', vietnamese: 'ngân hàng', example: 'I went to the bank.' }),
      makeWord('bank-river', 'Bank', { topicId: 't-nat', vietnamese: 'bờ sông', example: 'They sat on the river bank.' }),
      ...buildRichWordBank().slice(0, 8),
    ];
    const stats = emptyStats({
      completedWordIds: ['bank-finance', 'bank-river', 'rev1', 'rev2', 'rec1', 'rec2', 'rec3', 'rec4'],
    });
    const res = buildBossDeckWithOptions(words, stats, 2, {
      weekKey: WEEK_KEY,
      today: TODAY,
      seed: 19,
    });
    const norms = res.deck.map((q) => normalizeBossInput(q.word));
    expect(new Set(norms).size).toBe(norms.length);
  });

  it('giảm lặp trận kề khi truyền recentRunWordIds và kho đủ dư', () => {
    const words = buildRichWordBank();
    const stats = emptyStats({
      completedWordIds: ['rec1', 'rec2', 'rec3', 'rec4', 'rec5', 'rec6', 'ctx1', 'ctx2'],
      mistypedWordIds: ['rev1', 'rev2', 'rev3'],
      srs: {
        rev1: { box: 1, due: TODAY, wrong: 2, seen: 3, last: addDays(TODAY, -3) },
        rev2: { box: 1, due: TODAY, wrong: 2, seen: 3, last: addDays(TODAY, -3) },
        rev3: { box: 1, due: TODAY, wrong: 2, seen: 3, last: addDays(TODAY, -3) },
        rec1: { box: 1, due: addDays(TODAY, 1), wrong: 0, seen: 1, last: TODAY },
        rec2: { box: 1, due: addDays(TODAY, 1), wrong: 0, seen: 1, last: TODAY },
        rec3: { box: 1, due: addDays(TODAY, 1), wrong: 0, seen: 1, last: TODAY },
        rec4: { box: 1, due: addDays(TODAY, 1), wrong: 0, seen: 1, last: TODAY },
        rec5: { box: 1, due: addDays(TODAY, 1), wrong: 0, seen: 1, last: TODAY },
        rec6: { box: 1, due: addDays(TODAY, 1), wrong: 0, seen: 1, last: TODAY },
        ctx1: { box: 2, due: addDays(TODAY, 3), wrong: 0, seen: 3, last: TODAY },
        ctx2: { box: 2, due: addDays(TODAY, 3), wrong: 0, seen: 3, last: TODAY },
      },
    });
    const recentRunWordIds = ['rec1', 'rec2'];
    const res = buildBossDeckWithOptions(words, stats, 2, {
      weekKey: WEEK_KEY,
      today: TODAY,
      seed: 55,
      recentRunWordIds,
    });
    const recentChosen = res.deck.filter((q) => q.source === 'recent').map((q) => q.wordId);
    expect(recentChosen).toHaveLength(4);
    // 4 từ recent nên ưu tiên chọn từ nhóm chưa có trong recentRunWordIds (rec3..rec6, ctx1..ctx2)
    expect(recentChosen).not.toContain('rec1');
    expect(recentChosen).not.toContain('rec2');
  });

  it('chống lặp vị trí đáp án đúng liên tiếp, tránh immediate priming và ưu tiên từ đơn cho Chặng 3', () => {
    const words = buildRichWordBank();
    const stats = emptyStats({
      completedWordIds: ['rec1', 'rec2', 'rec3', 'rec4', 'phrase1', 'ctx1'],
      mistypedWordIds: ['rev1', 'rev2', 'rev3'],
    });
    const res = buildBossDeckWithOptions(words, stats, 2, {
      weekKey: WEEK_KEY,
      today: TODAY,
      seed: 99,
    });

    // Chặng 3 (câu 7-8, index 6-7): ưu tiên từ đơn không khoảng trắng
    expect(res.deck[6].word).not.toContain(' ');
    expect(res.deck[7].word).not.toContain(' ');
    expect(res.deck[6].kind).toBe('context-typing');
    expect(res.deck[7].kind).toBe('context-typing');

    // Không có 2 câu liên tiếp cùng vị trí nút đáp án đúng
    for (let i = 1; i < res.deck.length; i++) {
      const prevSlot = res.deck[i - 1].choiceOrder!.indexOf(0);
      const curSlot = res.deck[i].choiceOrder!.indexOf(0);
      expect(curSlot).not.toBe(prevSlot);
    }

    // Distractor của câu i không trùng đáp án đúng của câu i + 1 (tránh immediate priming)
    for (let i = 0; i < res.deck.length - 1; i++) {
      const nextWord = normalizeBossInput(res.deck[i + 1].word);
      const distNorms = res.deck[i].distractors.map((d) => normalizeBossInput(d));
      expect(distNorms).not.toContain(nextWord);
    }
  });

  it('nhóm 0 (3 câu) & nhóm 1 (5 câu) dùng kidsLearn, ưu tiên từ sai, đủ imageOptions & ảnh /kids/<slug>.png', () => {
    const words = buildRichWordBank();
    const stats = emptyStats({
      kidsLearn: {
        words: {
          'pets:dog': { r: 1, w: 4 },
          'wild:lion': { r: 0, w: 3 },
          'pets:cat': { r: 5, w: 0 },
        },
      },
    });

    const g0 = buildBossDeckWithOptions(words, stats, 0, { weekKey: WEEK_KEY, seed: 12 });
    expect(g0.deck).toHaveLength(3);
    expect(g0.insufficientPersonalWords).toBe(false);
    expect(g0.deck.map((q) => q.wordId)).toContain('pets:dog');
    expect(g0.deck.map((q) => q.wordId)).toContain('wild:lion');
    for (const q of g0.deck) {
      expect(q.pool).toBe('kids');
      expect(q.kind).toBe('audio-image');
      expect(q.imageOptions).toHaveLength(2);
      expect(q.imageUrl).toMatch(/^\/kids\/.+\.png$/);
      expect(new Set(q.imageOptions!.map((o) => o.emoji)).size).toBe(2);
    }

    const g1 = buildBossDeckWithOptions(words, stats, 1, { weekKey: WEEK_KEY, seed: 12 });
    expect(g1.deck).toHaveLength(5);
    expect(g1.deck[0].kind).toBe('audio-image');
    expect(g1.deck[1].kind).toBe('audio-image');
    expect(g1.deck[2].kind).toBe('image-word');
    expect(g1.deck[3].kind).toBe('image-word');
    expect(['context-typing', 'image-word']).toContain(g1.deck[4].kind);
    for (const q of g1.deck) {
      expect(q.pool).toBe('kids');
      expect(q.imageOptions).toHaveLength(3);
      expect(new Set(q.imageOptions!.map((o) => o.emoji)).size).toBe(3);
    }
  });

  it('giữ tương thích ngược chữ ký positional cũ của buildBossDeck', () => {
    const words = buildRichWordBank();
    const res = buildBossDeck(words, emptyStats(), 2, WEEK_KEY, 42);
    expect(res.deck).toHaveLength(8);
  });
});

describe('2. Dạng câu, Chuẩn hóa & Chấm đáp án', () => {
  it('questionKindFor phân hóa đúng 3 nhóm tuổi', () => {
    expect(questionKindFor(0, 0, 3)).toBe('audio-image');
    expect(questionKindFor(1, 0, 5)).toBe('audio-image');
    expect(questionKindFor(1, 2, 5)).toBe('image-word');
    expect(questionKindFor(1, 4, 5, 'cat')).toBe('context-typing');
    expect(questionKindFor(1, 4, 5, 'elephant')).toBe('image-word');
    expect(questionKindFor(2, 0, 8)).toBe('meaning-choice');
    expect(questionKindFor(2, 3, 8)).toBe('context-choice');
    expect(questionKindFor(2, 6, 8)).toBe('context-typing');
  });

  it('normalizeBossInput chuẩn hóa NFKC, dấu nháy cong, gạch nối dài và dấu câu 2 đầu', () => {
    expect(normalizeBossInput('  Shelter!! ')).toBe('shelter');
    expect(normalizeBossInput('don’t')).toBe("don't");
    expect(normalizeBossInput('ice–cream')).toBe('ice-cream');
    expect(normalizeBossInput('  (Hello,   world!)  ')).toBe('hello, world');
  });

  it('buildAcceptedAnswers & maskWordInSentence chấp nhận biến thể UK/US, blankForm và gạch ngang', () => {
    expect(buildAcceptedAnswers('color')).toEqual(expect.arrayContaining(['color', 'colour']));
    expect(buildAcceptedAnswers('colour')).toEqual(expect.arrayContaining(['colour', 'color']));
    expect(buildAcceptedAnswers('ice-cream')).toEqual(expect.arrayContaining(['ice-cream', 'ice cream']));

    const masked = maskWordInSentence('conquer', 'He conquered his fear.', 'chinh phục');
    expect(masked.sentence).toBe('He ___ his fear.');
    expect(masked.blankForm).toBe('conquered');

    const accepted = buildAcceptedAnswers('conquer', masked.blankForm);
    expect(accepted).toEqual(expect.arrayContaining(['conquer', 'conquered']));
  });

  it('gradeBossAnswer: biến thể UK/US & blankForm trả feedbackCode variant và grade self (100đ)', () => {
    const item: BossQuestionItem = {
      wordId: 'w-conquer',
      word: 'conquer',
      meaning: 'chinh phục',
      ipa: '/ˈkɒŋkər/',
      kind: 'context-typing',
      sentence: 'He ___ his fear.',
      fullSentence: 'He conquered his fear.',
      blankForm: 'conquered',
      acceptedAnswers: buildAcceptedAnswers('conquer', 'conquered'),
      distractors: ['retreat', 'borrow'],
      source: 'review',
      pool: 'vocab',
    };

    expect(
      gradeBossAnswer({
        item,
        rawInput: 'conquered',
        usedHint: false,
        alreadyNearMiss: false,
        isTyping: true,
        isImageChoice: false,
      })
    ).toEqual({ status: 'correct', grade: 'self', points: 100, feedbackCode: 'variant' });

    const colorItem: BossQuestionItem = {
      ...item,
      wordId: 'w-color',
      word: 'color',
      blankForm: undefined,
      acceptedAnswers: buildAcceptedAnswers('color'),
    };
    expect(
      gradeBossAnswer({
        item: colorItem,
        rawInput: 'colour',
        usedHint: false,
        alreadyNearMiss: false,
        isTyping: true,
        isImageChoice: false,
      })
    ).toEqual({ status: 'correct', grade: 'self', points: 100, feedbackCode: 'variant' });
  });

  it('gradeBossAnswer: near-miss thiếu 1 chữ chỉ kích hoạt 1 lần cho từ >= 3 ký tự, sửa đúng -> assisted (50đ)', () => {
    const item: BossQuestionItem = {
      wordId: 'w-conquer',
      word: 'conquer',
      meaning: 'chinh phục',
      ipa: '',
      kind: 'context-typing',
      sentence: 'He trained to ___ his fear.',
      fullSentence: 'He trained to conquer his fear.',
      acceptedAnswers: buildAcceptedAnswers('conquer'),
      distractors: ['retreat', 'borrow'],
      source: 'review',
      pool: 'vocab',
    };

    // Lần 1 thiếu 1 chữ -> near-miss (chưa chốt)
    const first = gradeBossAnswer({
      item,
      rawInput: 'conqur',
      usedHint: false,
      alreadyNearMiss: false,
      isTyping: true,
      isImageChoice: false,
    });
    expect(first).toEqual({ status: 'near-miss', points: 0, feedbackCode: 'near-miss' });

    // Lần 2 sửa đúng -> assisted (50đ)
    const secondOk = gradeBossAnswer({
      item,
      rawInput: 'conquer',
      usedHint: false,
      alreadyNearMiss: true,
      isTyping: true,
      isImageChoice: false,
    });
    expect(secondOk).toEqual({ status: 'correct', grade: 'assisted', points: 50, feedbackCode: 'assisted' });

    // Lần 2 vẫn sai -> wrong (0đ)
    const secondWrong = gradeBossAnswer({
      item,
      rawInput: 'conqur',
      usedHint: false,
      alreadyNearMiss: true,
      isTyping: true,
      isImageChoice: false,
    });
    expect(secondWrong).toEqual({ status: 'wrong', grade: 'wrong', points: 0, feedbackCode: 'wrong' });

    // Từ dài 2 ký tự ("go", gõ "g") KHÔNG kích hoạt near-miss
    const shortItem: BossQuestionItem = {
      ...item,
      wordId: 'w-go',
      word: 'go',
      acceptedAnswers: buildAcceptedAnswers('go'),
    };
    const shortRes = gradeBossAnswer({
      item: shortItem,
      rawInput: 'g',
      usedHint: false,
      alreadyNearMiss: false,
      isTyping: true,
      isImageChoice: false,
    });
    expect(shortRes).toEqual({ status: 'wrong', grade: 'wrong', points: 0, feedbackCode: 'wrong' });
  });

  it('gradeBossAnswer: phân biệt self (100đ) / assisted (50đ) / wrong (0đ) và reading-image không bị phạt điểm', () => {
    const imgItem: BossQuestionItem = {
      wordId: 'pets:dog',
      word: 'dog',
      meaning: 'con chó',
      ipa: '',
      kind: 'reading-image',
      sentence: 'Chạm vào hình con chó',
      fullSentence: 'dog — con chó',
      acceptedAnswers: ['dog'],
      distractors: ['cat', 'bird'],
      emoji: '🐶',
      source: 'recent',
      pool: 'kids',
    };

    // reading-image (fallback audio) đúng không mở gợi ý -> vẫn self (100đ)
    expect(
      gradeBossAnswer({
        item: imgItem,
        rawInput: 'pets:dog',
        usedHint: false,
        alreadyNearMiss: false,
        isTyping: false,
        isImageChoice: true,
      })
    ).toEqual({ status: 'correct', grade: 'self', points: 100, feedbackCode: 'exact' });

    // Mở gợi ý -> assisted (50đ)
    expect(
      gradeBossAnswer({
        item: imgItem,
        rawInput: 'pets:dog',
        usedHint: true,
        alreadyNearMiss: false,
        isTyping: false,
        isImageChoice: true,
      })
    ).toEqual({ status: 'correct', grade: 'assisted', points: 50, feedbackCode: 'assisted' });

    // Chọn sai hình -> wrong (0đ)
    expect(
      gradeBossAnswer({
        item: imgItem,
        rawInput: 'pets:cat',
        usedHint: false,
        alreadyNearMiss: false,
        isTyping: false,
        isImageChoice: true,
      })
    ).toEqual({ status: 'wrong', grade: 'wrong', points: 0, feedbackCode: 'wrong' });
  });
});

describe('3. Ghi ngược SRS 3 mức (applyBossSrsGrade & StorageService.recordBossWordOutcome)', () => {
  it('mức 1 (self): từ hộp 1 đến hạn hôm nay -> lên hộp 2, due = today + 3, chống farm cùng ngày', () => {
    const prev = { box: 1, due: TODAY, wrong: 0, seen: 1, last: addDays(TODAY, -1) };
    const after1 = applyBossSrsGrade(prev, 'self', TODAY, 1000);
    expect(after1).toMatchObject({
      box: 2,
      due: addDays(TODAY, 3),
      last: TODAY,
      seen: 2,
      wrong: 0,
    });

    // Gọi self lần 2 trong chính ngày TODAY -> giữ hộp 2 (chống farm)
    const after2 = applyBossSrsGrade(after1, 'self', TODAY, 2000);
    expect(after2.box).toBe(2);
    expect(after2.due).toBe(addDays(TODAY, 3));
    expect(after2.seen).toBe(3);

    // Kiểm tra qua StorageService.recordBossWordOutcome
    const init = StorageService.getStats();
    init.srs!['w1'] = prev;
    StorageService.saveStats(init);

    const s1 = StorageService.recordBossWordOutcome('w1', 'self', { today: TODAY, weekKey: WEEK_KEY });
    expect(s1.srs!['w1'].box).toBe(2);
    expect(s1.completedWordIds).toContain('w1');
    expect(s1.xp).toBeGreaterThan(0);

    const s2 = StorageService.recordBossWordOutcome('w1', 'self', { today: TODAY, weekKey: WEEK_KEY });
    expect(s2.srs!['w1'].box).toBe(2);
  });

  it('mức 2 (assisted): giữ nguyên hộp & kéo lịch ôn sớm, không vào mistypedWordIds', () => {
    // Từ đang hộp 3, due = today + 7 -> giữ hộp 3, due kéo về today + 1
    const prevBox3 = { box: 3, due: addDays(TODAY, 7), wrong: 0, seen: 4, last: addDays(TODAY, -2) };
    const assistedBox3 = applyBossSrsGrade(prevBox3, 'assisted', TODAY, 1000);
    expect(assistedBox3).toMatchObject({
      box: 3,
      due: addDays(TODAY, 1),
      last: addDays(TODAY, -2),
      wrong: 0,
      seen: 5,
    });

    // Từ hộp 0 (từ sample) -> khởi tạo hộp 1, due = today + 1
    const assistedNew = applyBossSrsGrade(undefined, 'assisted', TODAY, 1000);
    expect(assistedNew).toMatchObject({
      box: 1,
      due: addDays(TODAY, 1),
      wrong: 0,
      seen: 1,
    });

    // Qua StorageService: cộng XP nhẹ (~50%), KHÔNG vào mistypedWordIds hay weeklyMisses
    const init = StorageService.getStats();
    init.srs!['w-assist'] = prevBox3;
    StorageService.saveStats(init);
    const s = StorageService.recordBossWordOutcome('w-assist', 'assisted', { today: TODAY, weekKey: WEEK_KEY });
    expect(s.srs!['w-assist'].box).toBe(3);
    expect(s.srs!['w-assist'].due).toBe(addDays(TODAY, 1));
    expect(s.mistypedWordIds).not.toContain('w-assist');
    expect(s.weeklyMisses?.[WEEK_KEY]?.['w-assist']).toBeUndefined();
    expect(s.xp).toBe(Math.round(StorageService.getWordXp(0) / 2));
  });

  it('mức 3 (wrong): rớt hộp 1, last = today - LAPSE_ELAPSED_DAYS, xuất hiện trong fadingWordIds & filterHardWords', () => {
    const words = [makeWord('w-fail', 'conquer')];
    const init = StorageService.getStats();
    init.srs!['w-fail'] = { box: 4, due: addDays(TODAY, 14), wrong: 0, seen: 5, last: addDays(TODAY, -1) };
    StorageService.saveStats(init);

    const s = StorageService.recordBossWordOutcome('w-fail', 'wrong', { today: TODAY, weekKey: WEEK_KEY });
    expect(s.srs!['w-fail']).toMatchObject({
      box: 1,
      due: TODAY,
      last: addDays(TODAY, -LAPSE_ELAPSED_DAYS),
      wrong: 1,
      seen: 6,
    });
    expect(s.xp).toBe(0);
    expect(s.mistypedWordIds).toContain('w-fail');
    expect(s.weeklyMisses?.[WEEK_KEY]?.['w-fail']).toBe(1);

    // Kiểm chứng độ nhớ rơi đúng vùng sắp quên [FORGOT_BELOW, REMEMBER_AT)
    const r = retention(s.srs!['w-fail'], TODAY);
    expect(r).not.toBeNull();
    expect(r!).toBeGreaterThanOrEqual(FORGOT_BELOW);
    expect(r!).toBeLessThan(REMEMBER_AT);

    expect(fadingWordIds(s.srs, TODAY, 15)).toContain('w-fail');
    expect(filterHardWords(words, s, DEFAULT_FILTER).map((w) => w.id)).toContain('w-fail');
  });
});

describe('4. Hàng đợi ôn tập (buildReviewQueue) & calcRunPoints', () => {
  const dummyDeck = Array.from({ length: 8 }, (_, i) => ({
    wordId: `w${i}`,
    word: `word${i}`,
    meaning: `nghĩa ${i}`,
    ipa: '',
    kind: 'meaning-choice' as const,
    sentence: '___',
    fullSentence: `word${i}`,
    acceptedAnswers: [`word${i}`],
    distractors: ['a', 'b'] as [string, string],
    source: 'recent' as const,
    pool: 'vocab' as const,
  }));

  it('sắp câu wrong trước, rồi assisted; bỏ qua câu self khi có từ vấp', () => {
    const answers: BossAnswer[] = [
      { ok: true, grade: 'self', usedHint: false, usedAltReading: false, value: 'word0' },
      { ok: true, grade: 'assisted', usedHint: true, usedAltReading: false, value: 'word1' },
      { ok: true, grade: 'self', usedHint: false, usedAltReading: false, value: 'word2' },
      { ok: false, grade: 'wrong', usedHint: false, usedAltReading: false, value: 'x' },
      { ok: true, grade: 'self', usedHint: false, usedAltReading: false, value: 'word4' },
      { ok: true, grade: 'self', usedHint: false, usedAltReading: false, value: 'word5' },
      { ok: true, grade: 'self', usedHint: false, usedAltReading: false, value: 'word6' },
      { ok: true, grade: 'self', usedHint: false, usedAltReading: false, value: 'word7' },
    ];
    expect(buildReviewQueue({ deck: dummyDeck, answers })).toEqual([3, 1]);
    expect(calcRunPoints({ answers })).toBe(650);
  });

  it('trận đúng tuyệt đối (8 self) trả về toàn bộ 8 chỉ số để xem lại', () => {
    const answers: BossAnswer[] = dummyDeck.map((q) => ({
      ok: true,
      grade: 'self',
      usedHint: false,
      usedAltReading: false,
      value: q.word,
    }));
    expect(buildReviewQueue({ deck: dummyDeck, answers })).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(calcRunPoints({ answers })).toBe(800);
  });
});
