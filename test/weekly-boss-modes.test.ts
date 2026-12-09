// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import {
  AGE_LABELS,
  buildBossDeckWithOptions,
  gradeBossAnswer,
  normalizeBossInput,
  phaseOfIndex,
  type BossDurationMinutes,
  type BossQuestionItem,
} from '@/lib/games/weeklyBossArena';
import type { VocabWord } from '@/types/vocab';
import { emptyStats, makeWord } from './helpers';

const TODAY = '2026-03-10';
const WEEK_KEY = '2026-W11';

function buildLargeVocabBank(): VocabWord[] {
  const topics: { id: string; name: string; words: [string, string, VocabWord['partOfSpeech'], string][] }[] = [
    {
      id: 't-nature',
      name: 'Thiên nhiên',
      words: [
        ['forest', 'khu rừng', 'noun', 'Birds sing in the forest every morning.'],
        ['river', 'dòng sông', 'noun', 'The river flows into the blue sea.'],
        ['mountain', 'ngọn núi', 'noun', 'We climbed the mountain before noon.'],
        ['valley', 'thung lũng', 'noun', 'Green grass covers the quiet valley.'],
        ['meadow', 'đồng cỏ', 'noun', 'Wild flowers bloom in the meadow.'],
        ['island', 'hòn đảo', 'noun', 'A small boat reached the island.'],
        ['ocean', 'đại dương', 'noun', 'Whales swim across the deep ocean.'],
        ['canyon', 'hẻm núi', 'noun', 'Echoes bounced through the rocky canyon.'],
      ],
    },
    {
      id: 't-travel',
      name: 'Du lịch',
      words: [
        ['compass', 'la bàn', 'noun', 'A compass always points toward north.'],
        ['voyage', 'chuyến hải trình', 'noun', 'The voyage lasted three full weeks.'],
        ['harbor', 'bến cảng', 'noun', 'Fishing boats rest in the harbor.'],
        ['bridge', 'cây cầu', 'noun', 'Travelers walked across the wooden bridge.'],
        ['ticket', 'tấm vé', 'noun', 'Please keep your train ticket safe.'],
        ['luggage', 'hành lý', 'noun', 'She carried her luggage upstairs quickly.'],
        ['journey', 'hành trình', 'noun', 'Every long journey starts with courage.'],
        ['passport', 'hộ chiếu', 'noun', 'Check your passport before boarding now.'],
      ],
    },
    {
      id: 't-action',
      name: 'Hành động',
      words: [
        ['conquer', 'chinh phục', 'verb', 'He tried to conquer his fear.'],
        ['retreat', 'rút lui', 'verb', 'The scouts had to retreat safely.'],
        ['borrow', 'mượn', 'verb', 'May I borrow your blue pen?'],
        ['harvest', 'thu hoạch', 'verb', 'Farmers harvest rice in late autumn.'],
        ['explore', 'khám phá', 'verb', 'Children love to explore old caves.'],
        ['protect', 'bảo vệ', 'verb', 'Trees protect soil from heavy rain.'],
        ['whisper', 'thì thầm', 'verb', 'They whisper secrets during the movie.'],
        ['discover', 'phát hiện', 'verb', 'Scientists discover new stars every year.'],
      ],
    },
    {
      id: 't-trait',
      name: 'Tính cách',
      words: [
        ['resilient', 'kiên cường', 'adjective', 'She stayed resilient after hard setbacks.'],
        ['fragile', 'mong manh', 'adjective', 'Handle this fragile glass with care.'],
        ['ancient', 'cổ xưa', 'adjective', 'The stone temple is very ancient.'],
        ['curious', 'tò mò', 'adjective', 'The curious puppy sniffed every box.'],
        ['gentle', 'dịu dàng', 'adjective', 'A gentle breeze cooled the garden.'],
        ['clever', 'thông minh', 'adjective', 'The clever fox solved the puzzle.'],
        ['honest', 'trung thực', 'adjective', 'Everyone trusts an honest young friend.'],
        ['patient', 'kiên nhẫn', 'adjective', 'Good teachers remain calm and patient.'],
      ],
    },
    {
      id: 't-home',
      name: 'Gia đình',
      words: [
        ['shelter', 'nơi trú ẩn', 'noun', 'We found shelter under a bridge.'],
        ['lantern', 'đèn lồng', 'noun', 'She lit a lantern at night.'],
        ['blanket', 'chiếc chăn', 'noun', 'A warm blanket kept him cozy.'],
        ['kitchen', 'nhà bếp', 'noun', 'Fresh bread smelled great in kitchen.'],
        ['garden', 'khu vườn', 'noun', 'Grandma waters roses in the garden.'],
        ['window', 'cửa sổ', 'noun', 'Sunlight streamed through the open window.'],
        ['pillow', 'chiếc gối', 'noun', 'He rested on a soft pillow.'],
        ['mirror', 'tấm gương', 'noun', 'She smiled at the bright mirror.'],
      ],
    },
    {
      id: 't-sky',
      name: 'Bầu trời',
      words: [
        ['planet', 'hành tinh', 'noun', 'Earth is a living blue planet.'],
        ['comet', 'sao chổi', 'noun', 'A bright comet crossed the sky.'],
        ['rainbow', 'cầu vồng', 'noun', 'A colorful rainbow appeared after rain.'],
        ['thunder', 'tiếng sấm', 'noun', 'Loud thunder rolled over the hills.'],
      ],
    },
  ];

  const out: VocabWord[] = [];
  for (const tp of topics) {
    for (const [word, vietnamese, partOfSpeech, example] of tp.words) {
      out.push(
        makeWord(`${tp.id}:${word}`, word, {
          topicId: tp.id,
          topicName: tp.name,
          vietnamese,
          partOfSpeech,
          example,
          exampleVi: `Ví dụ cho ${vietnamese}`,
        })
      );
    }
  }
  return out;
}

describe('1. Chuẩn nhóm tuổi 0–3 / 4–6 / 7–10 & tương thích ngược legacy', () => {
  it('AGE_LABELS chuẩn 0–3 / 4–6 / 7–10 tuổi', () => {
    expect(AGE_LABELS).toEqual(['0–3 tuổi', '4–6 tuổi', '7–10 tuổi']);
  });

  it('giữ nguyên legacy 3/5/8 câu và dạng cũ khi không truyền durationMinutes', () => {
    const words = buildLargeVocabBank();
    const g0 = buildBossDeckWithOptions(words, emptyStats(), 0, { weekKey: WEEK_KEY, seed: 10 });
    expect(g0.deck).toHaveLength(3);
    expect(g0.deck.every((q) => q.kind === 'audio-image')).toBe(true);

    const g1 = buildBossDeckWithOptions(words, emptyStats(), 1, { weekKey: WEEK_KEY, seed: 10 });
    expect(g1.deck).toHaveLength(5);
    expect(g1.deck.every((q) => ['audio-image', 'image-word', 'context-typing'].includes(q.kind))).toBe(true);

    const g2 = buildBossDeckWithOptions(words, emptyStats(), 2, { weekKey: WEEK_KEY, today: TODAY, seed: 10 });
    expect(g2.deck).toHaveLength(8);
    expect(g2.deck.every((q) => ['meaning-choice', 'context-choice', 'context-typing'].includes(q.kind))).toBe(true);
  });
});

describe('2. Phân bổ dạng câu & payload cho 3 nhóm tuổi theo durationMinutes (10/20/30p)', () => {
  const words = buildLargeVocabBank();

  it('Nhóm 0 (0–3 tuổi, 8/12/15 câu): xoay vòng audio-image / mystery-box / feed-dragon', () => {
    const cases: [BossDurationMinutes, number][] = [
      [10, 8],
      [20, 12],
      [30, 15],
    ];
    for (const [durationMinutes, expectedLen] of cases) {
      const res = buildBossDeckWithOptions(words, emptyStats(), 0, {
        weekKey: WEEK_KEY,
        seed: 21,
        durationMinutes,
      });
      expect(res.deck).toHaveLength(expectedLen);
      res.deck.forEach((q, idx) => {
        const expectedKind = idx % 3 === 0 ? 'audio-image' : idx % 3 === 1 ? 'mystery-box' : 'feed-dragon';
        expect(q.kind).toBe(expectedKind);
        expect(q.pool).toBe('kids');
        expect(q.imageOptions).toHaveLength(2);
      });
    }
  });

  it('Nhóm 1 (4–6 tuổi, 15/21/27 câu): đủ phonics-missing, pair-match (3 cặp), odd-one-out, anagram (<=6 chữ), group-sort', () => {
    const cases: [BossDurationMinutes, number][] = [
      [10, 15],
      [20, 21],
      [30, 27],
    ];
    for (const [durationMinutes, expectedLen] of cases) {
      const res = buildBossDeckWithOptions(words, emptyStats(), 1, {
        weekKey: WEEK_KEY,
        seed: 33,
        durationMinutes,
      });
      expect(res.deck).toHaveLength(expectedLen);

      const p0 = res.deck.filter((_, i) => phaseOfIndex(i, res.deck.length) === 0);
      const p1 = res.deck.filter((_, i) => phaseOfIndex(i, res.deck.length) === 1);
      const p2 = res.deck.filter((_, i) => phaseOfIndex(i, res.deck.length) === 2);

      // Chặng 1: audio-image & phonics-missing
      expect(p0.some((q) => q.kind === 'audio-image')).toBe(true);
      const phonics = p0.filter((q) => q.kind === 'phonics-missing');
      expect(phonics.length).toBeGreaterThan(0);
      for (const q of phonics) {
        expect(q.missingLetterData).toBeDefined();
        const data = q.missingLetterData!;
        expect(data.letterChoices).toHaveLength(4);
        expect(new Set(data.letterChoices).size).toBe(4);
        expect(data.letterChoices).toContain(data.missingChar);
        expect(data.maskedWord[data.missingIndex]).toBe('_');
        expect(data.maskedWord.replace('_', data.missingChar)).toBe(normalizeBossInput(q.word));
      }

      // Chặng 2: image-word, pair-match (3 cặp), odd-one-out
      expect(p1.some((q) => q.kind === 'image-word')).toBe(true);
      const pairs = p1.filter((q) => q.kind === 'pair-match');
      expect(pairs.length).toBeGreaterThan(0);
      for (const q of pairs) {
        expect(q.pairMatchData?.pairs).toHaveLength(3);
        for (const pair of q.pairMatchData!.pairs) {
          expect(pair.leftEmoji).toBeTruthy();
          expect(pair.leftImageUrl).toMatch(/^\/kids\/.+\.png$/);
          expect(pair.rightLabel).toBeTruthy();
        }
      }

      const odds = p1.filter((q) => q.kind === 'odd-one-out');
      expect(odds.length).toBeGreaterThan(0);
      for (const q of odds) {
        expect(q.oddOneOutData?.groupLabel).toBeTruthy();
        expect(q.oddOneOutData?.options).toHaveLength(4);
        expect(q.oddOneOutData!.options.filter((o) => o.isOdd)).toHaveLength(1);
      }

      // Chặng 3: anagram (từ <= 6 chữ) & group-sort (4 thẻ vào 2 rổ)
      const anagrams = p2.filter((q) => q.kind === 'anagram');
      expect(anagrams.length).toBeGreaterThan(0);
      for (const q of anagrams) {
        const clean = normalizeBossInput(q.word);
        expect(clean.length).toBeLessThanOrEqual(6);
        expect(q.anagramLetters).toBeDefined();
        expect(q.anagramLetters!.length).toBe(clean.length);
        expect(q.anagramLetters!.join('')).not.toBe(clean);
        expect([...q.anagramLetters!].sort().join('')).toBe(clean.split('').sort().join(''));
      }

      const sorts = p2.filter((q) => q.kind === 'group-sort');
      expect(sorts.length).toBeGreaterThan(0);
      for (const q of sorts) {
        expect(q.groupSortData).toBeDefined();
        const gs = q.groupSortData!;
        expect(gs.buckets).toHaveLength(2);
        expect(gs.buckets[0].id).not.toBe(gs.buckets[1].id);
        expect(gs.cards).toHaveLength(4);
        expect(gs.cards.filter((c) => c.bucketId === gs.buckets[0].id)).toHaveLength(2);
        expect(gs.cards.filter((c) => c.bucketId === gs.buckets[1].id)).toHaveLength(2);
      }
    }
  });

  it('Nhóm 2 (7–10 tuổi, 18/30/42 câu): đủ pair-match (4 cặp, 1–2 câu/chặng 1), group-sort, odd-one-out, anagram (4–9 chữ)', () => {
    const cases: [BossDurationMinutes, number][] = [
      [10, 18],
      [20, 30],
      [30, 42],
    ];
    for (const [durationMinutes, expectedLen] of cases) {
      const res = buildBossDeckWithOptions(words, emptyStats(), 2, {
        weekKey: WEEK_KEY,
        today: TODAY,
        seed: 77,
        durationMinutes,
      });
      expect(res.deck).toHaveLength(expectedLen);

      const p0 = res.deck.filter((_, i) => phaseOfIndex(i, res.deck.length) === 0);
      const p1 = res.deck.filter((_, i) => phaseOfIndex(i, res.deck.length) === 1);
      const p2 = res.deck.filter((_, i) => phaseOfIndex(i, res.deck.length) === 2);

      // Chặng 1: meaning-choice (4 chọn), listen-meaning, pair-match (1–2 câu, 4 cặp)
      expect(p0.some((q) => q.kind === 'meaning-choice')).toBe(true);
      expect(p0.some((q) => q.kind === 'listen-meaning')).toBe(true);
      const p0Pairs = p0.filter((q) => q.kind === 'pair-match');
      expect(p0Pairs.length).toBeGreaterThanOrEqual(1);
      expect(p0Pairs.length).toBeLessThanOrEqual(2);
      for (const q of p0Pairs) {
        expect(q.pairMatchData?.pairs).toHaveLength(4);
        const lefts = q.pairMatchData!.pairs.map((p) => p.leftLabel);
        const rights = q.pairMatchData!.pairs.map((p) => p.rightLabel);
        expect(new Set(lefts).size).toBe(4);
        expect(new Set(rights).size).toBe(4);
      }
      for (const q of p0.filter((x) => x.kind === 'meaning-choice')) {
        expect(q.distractors).toHaveLength(3);
      }

      // Chặng 2: context-choice, sentence-chips, group-sort, odd-one-out
      expect(p1.some((q) => q.kind === 'context-choice')).toBe(true);
      expect(p1.some((q) => q.kind === 'sentence-chips')).toBe(true);
      const p1Sorts = p1.filter((q) => q.kind === 'group-sort');
      expect(p1Sorts.length).toBeGreaterThan(0);
      for (const q of p1Sorts) {
        const gs = q.groupSortData!;
        expect(gs.buckets).toHaveLength(2);
        expect(gs.cards).toHaveLength(4);
        expect(gs.cards.filter((c) => c.bucketId === gs.buckets[0].id)).toHaveLength(2);
        expect(gs.cards.filter((c) => c.bucketId === gs.buckets[1].id)).toHaveLength(2);
      }

      const p1Odds = p1.filter((q) => q.kind === 'odd-one-out');
      expect(p1Odds.length).toBeGreaterThan(0);
      for (const q of p1Odds) {
        expect(q.oddOneOutData?.options).toHaveLength(4);
        expect(q.oddOneOutData!.options.filter((o) => o.isOdd)).toHaveLength(1);
      }

      // Chặng 3: context-typing & anagram (4–9 chữ)
      expect(p2.some((q) => q.kind === 'context-typing')).toBe(true);
      const p2Anagrams = p2.filter((q) => q.kind === 'anagram');
      expect(p2Anagrams.length).toBeGreaterThan(0);
      for (const q of p2Anagrams) {
        const clean = normalizeBossInput(q.word);
        expect(clean.length).toBeGreaterThanOrEqual(4);
        expect(clean.length).toBeLessThanOrEqual(9);
        expect(q.anagramLetters).toBeDefined();
        expect(q.anagramLetters!.join('')).not.toBe(clean);
        expect([...q.anagramLetters!].sort().join('')).toBe(clean.split('').sort().join(''));
      }
    }
  });
});

describe('3. Chấm điểm gradeBossAnswer cho 7 dạng câu mới', () => {
  const baseItem: BossQuestionItem = {
    wordId: 'pets:dog',
    word: 'dog',
    meaning: 'con chó',
    ipa: '',
    kind: 'mystery-box',
    sentence: 'Chạm vào hình con chó',
    fullSentence: 'dog — con chó',
    acceptedAnswers: ['dog'],
    distractors: ['cat', 'bird'],
    emoji: '🐶',
    source: 'recent',
    pool: 'kids',
  };

  it('mystery-box & feed-dragon: chấm theo wordId hoặc emoji', () => {
    for (const kind of ['mystery-box', 'feed-dragon'] as const) {
      const item: BossQuestionItem = { ...baseItem, kind };
      expect(
        gradeBossAnswer({
          item,
          rawInput: 'pets:dog',
          usedHint: false,
          alreadyNearMiss: false,
          isTyping: false,
          isImageChoice: false,
        })
      ).toEqual({ status: 'correct', grade: 'self', points: 100, feedbackCode: 'exact' });

      expect(
        gradeBossAnswer({
          item,
          rawInput: '🐶',
          usedHint: true,
          alreadyNearMiss: false,
          isTyping: false,
          isImageChoice: false,
        })
      ).toEqual({ status: 'correct', grade: 'assisted', points: 50, feedbackCode: 'assisted' });

      expect(
        gradeBossAnswer({
          item,
          rawInput: 'pets:cat',
          usedHint: false,
          alreadyNearMiss: false,
          isTyping: false,
          isImageChoice: false,
        })
      ).toEqual({ status: 'wrong', grade: 'wrong', points: 0, feedbackCode: 'wrong' });
    }
  });

  it('phonics-missing: so sánh ký tự chuẩn hóa với missingLetterData.missingChar', () => {
    const item: BossQuestionItem = {
      ...baseItem,
      kind: 'phonics-missing',
      missingLetterData: {
        maskedWord: 'd_g',
        missingChar: 'o',
        missingIndex: 1,
        letterChoices: ['a', 'e', 'i', 'o'],
      },
    };

    expect(
      gradeBossAnswer({
        item,
        rawInput: 'O',
        usedHint: false,
        alreadyNearMiss: false,
        isTyping: false,
        isImageChoice: false,
      })
    ).toEqual({ status: 'correct', grade: 'self', points: 100, feedbackCode: 'exact' });

    expect(
      gradeBossAnswer({
        item,
        rawInput: 'o',
        usedHint: true,
        alreadyNearMiss: false,
        isTyping: false,
        isImageChoice: false,
      })
    ).toEqual({ status: 'correct', grade: 'assisted', points: 50, feedbackCode: 'assisted' });

    expect(
      gradeBossAnswer({
        item,
        rawInput: 'a',
        usedHint: false,
        alreadyNearMiss: false,
        isTyping: false,
        isImageChoice: false,
      })
    ).toEqual({ status: 'wrong', grade: 'wrong', points: 0, feedbackCode: 'wrong' });
  });

  it('odd-one-out: khớp id của option có isOdd === true', () => {
    const item: BossQuestionItem = {
      ...baseItem,
      kind: 'odd-one-out',
      oddOneOutData: {
        groupLabel: 'Thú cưng',
        options: [
          { id: 'pets:dog', label: 'dog', emoji: '🐶', isOdd: false },
          { id: 'pets:cat', label: 'cat', emoji: '🐱', isOdd: false },
          { id: 'pets:bird', label: 'bird', emoji: '🐦', isOdd: false },
          { id: 'fruits:apple', label: 'apple', emoji: '🍎', isOdd: true },
        ],
      },
    };

    expect(
      gradeBossAnswer({
        item,
        rawInput: 'fruits:apple',
        usedHint: false,
        alreadyNearMiss: false,
        isTyping: false,
        isImageChoice: false,
      })
    ).toEqual({ status: 'correct', grade: 'self', points: 100, feedbackCode: 'exact' });

    expect(
      gradeBossAnswer({
        item,
        rawInput: 'pets:dog',
        usedHint: false,
        alreadyNearMiss: false,
        isTyping: false,
        isImageChoice: false,
      })
    ).toEqual({ status: 'wrong', grade: 'wrong', points: 0, feedbackCode: 'wrong' });
  });

  it('anagram: so sánh normalizeBossInput với acceptedAnswers (không kích hoạt near-miss)', () => {
    const item: BossQuestionItem = {
      ...baseItem,
      wordId: 't-home:lantern',
      word: 'lantern',
      acceptedAnswers: ['lantern'],
      kind: 'anagram',
      anagramLetters: ['n', 'l', 'a', 'r', 't', 'e', 'n'],
    };

    expect(
      gradeBossAnswer({
        item,
        rawInput: ' Lantern ',
        usedHint: false,
        alreadyNearMiss: false,
        isTyping: true,
        isImageChoice: false,
      })
    ).toEqual({ status: 'correct', grade: 'self', points: 100, feedbackCode: 'exact' });

    expect(
      gradeBossAnswer({
        item,
        rawInput: 'lanter',
        usedHint: false,
        alreadyNearMiss: false,
        isTyping: true,
        isImageChoice: false,
      })
    ).toEqual({ status: 'wrong', grade: 'wrong', points: 0, feedbackCode: 'wrong' });
  });

  it('pair-match & group-sort: luật đa bước mistakes:0/1/>=2 và usedHint', () => {
    for (const kind of ['pair-match', 'group-sort'] as const) {
      const item: BossQuestionItem = { ...baseItem, kind };

      // 0 lỗi, không gợi ý -> self (100đ)
      expect(
        gradeBossAnswer({
          item,
          rawInput: 'mistakes:0',
          usedHint: false,
          alreadyNearMiss: false,
          isTyping: false,
          isImageChoice: false,
        })
      ).toEqual({ status: 'correct', grade: 'self', points: 100, feedbackCode: 'exact' });

      // 0 lỗi, có gợi ý -> assisted (50đ)
      expect(
        gradeBossAnswer({
          item,
          rawInput: 'mistakes:0',
          usedHint: true,
          alreadyNearMiss: false,
          isTyping: false,
          isImageChoice: false,
        })
      ).toEqual({ status: 'correct', grade: 'assisted', points: 50, feedbackCode: 'assisted' });

      // 1 lỗi -> assisted (50đ)
      expect(
        gradeBossAnswer({
          item,
          rawInput: 'mistakes:1',
          usedHint: false,
          alreadyNearMiss: false,
          isTyping: false,
          isImageChoice: false,
        })
      ).toEqual({ status: 'correct', grade: 'assisted', points: 50, feedbackCode: 'assisted' });

      // >= 2 lỗi -> wrong (0đ)
      expect(
        gradeBossAnswer({
          item,
          rawInput: 'mistakes:2',
          usedHint: false,
          alreadyNearMiss: false,
          isTyping: false,
          isImageChoice: false,
        })
      ).toEqual({ status: 'wrong', grade: 'wrong', points: 0, feedbackCode: 'wrong' });

      expect(
        gradeBossAnswer({
          item,
          rawInput: 'mistakes:4',
          usedHint: false,
          alreadyNearMiss: false,
          isTyping: false,
          isImageChoice: false,
        })
      ).toEqual({ status: 'wrong', grade: 'wrong', points: 0, feedbackCode: 'wrong' });

      // Token không hợp lệ -> wrong (0đ)
      expect(
        gradeBossAnswer({
          item,
          rawInput: 'invalid',
          usedHint: false,
          alreadyNearMiss: false,
          isTyping: false,
          isImageChoice: false,
        })
      ).toEqual({ status: 'wrong', grade: 'wrong', points: 0, feedbackCode: 'wrong' });
    }
  });
});
