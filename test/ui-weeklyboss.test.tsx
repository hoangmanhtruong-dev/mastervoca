// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import WeeklyBossGame from '@/components/games/weeklyboss/WeeklyBossGame';
import {
  buildBossDeck,
  buildBossDeckWithOptions,
  buildWeeklyLeaderboard,
  calcRunPoints,
  computeBossHpState,
  deckLengthForAgeAndDuration,
  isSingleCharMissing,
  loadArenaStore,
  normalizeBossInput,
  resolveDefaultDuration,
  type BossQuestionItem,
} from '@/lib/games/weeklyBossArena';
import {
  bossForWeek,
  createDefaultBossMetaStore,
  loadBossMetaStore,
  saveBossMetaStore,
} from '@/lib/games/weeklyBossMeta';
import { isoWeekKey, localDateString } from '@/lib/core/dates';
import { soundService, type SpeakCallbacks } from '@/services/soundService';
import { StorageService } from '@/services/storageService';
import { emptyStats, makeWord } from './helpers';

vi.mock('@/services/soundService', () => ({
  soundService: {
    playHitSound: vi.fn(),
    playBossCorrectSound: vi.fn(),
    playBossStreakFanfare: vi.fn(),
    playBossWrongSound: vi.fn(),
    playErrorSound: vi.fn(),
    playVictorySound: vi.fn(),
    playKeyClick: vi.fn(),
    playStarReveal: vi.fn(),
    speakWord: vi.fn(),
  },
}));

beforeEach(() => {
  localStorage.clear();
  HTMLCanvasElement.prototype.getContext = vi.fn().mockReturnValue({
    createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    fillRect: vi.fn(),
    beginPath: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    fillStyle: '',
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const WORDS = [
  makeWord('w1', 'shelter', { vietnamese: 'nơi trú ẩn', example: 'We found shelter under a bridge.' }),
  makeWord('w2', 'borrow', { vietnamese: 'mượn', example: 'May I borrow your pen?' }),
  makeWord('w3', 'glimpse', { vietnamese: 'cái nhìn thoáng qua', example: 'I caught a glimpse of the fox.' }),
  makeWord('w4', 'ancient', { vietnamese: 'cổ xưa', example: 'The temple is ancient.' }),
  makeWord('w5', 'retreat', { vietnamese: 'rút lui', example: 'The scouts had to retreat safely.' }),
  makeWord('w6', 'resilient', { vietnamese: 'kiên cường', example: 'She was resilient after setbacks.' }),
  makeWord('w7', 'conquer', { vietnamese: 'chinh phục', example: 'He trained to conquer his fear.' }),
  makeWord('w8', 'lantern', { vietnamese: 'đèn lồng', example: 'She lit a lantern in the dark.' }),
];

const wrap = (ui: React.ReactNode) => render(<LocaleProvider>{ui}</LocaleProvider>);

function answerFightItem(item: BossQuestionItem, mode: 'correct' | 'wrong' = 'correct') {
  const kind = screen.getByTestId('wb-fight').getAttribute('data-question-kind') ?? item.kind;

  if (kind === 'mystery-box') {
    const openBtn = screen.queryByTestId('wb-mystery-open');
    if (openBtn) fireEvent.click(openBtn);
  }

  if (kind === 'audio-image' || kind === 'reading-image' || kind === 'mystery-box' || kind === 'feed-dragon') {
    if (mode === 'correct') {
      fireEvent.click(screen.getByTestId(`wb-opt-${item.wordId}`));
    } else {
      const wrongOpt = item.imageOptions?.find((o) => o.wordId !== item.wordId);
      fireEvent.click(screen.getByTestId(`wb-opt-${wrongOpt!.wordId}`));
    }
    return;
  }

  if (kind === 'phonics-missing' && item.missingLetterData) {
    const targetChar =
      mode === 'correct'
        ? item.missingLetterData.missingChar
        : item.missingLetterData.letterChoices.find((c) => c !== item.missingLetterData!.missingChar)!;
    fireEvent.click(screen.getByTestId(`wb-letter-${targetChar}`));
    return;
  }

  if (kind === 'pair-match' && item.pairMatchData) {
    const pairs = item.pairMatchData.pairs;
    if (mode === 'wrong' && pairs.length >= 2) {
      for (let m = 0; m < 2; m += 1) {
        fireEvent.click(screen.getByTestId(`wb-pair-left-${pairs[0].id}`));
        fireEvent.click(screen.getByTestId(`wb-pair-right-${pairs[1].id}`));
      }
    }
    for (const pair of pairs) {
      fireEvent.click(screen.getByTestId(`wb-pair-left-${pair.id}`));
      fireEvent.click(screen.getByTestId(`wb-pair-right-${pair.id}`));
    }
    return;
  }

  if (kind === 'group-sort' && item.groupSortData) {
    const { buckets, cards } = item.groupSortData;
    for (let idx = 0; idx < cards.length; idx += 1) {
      const card = cards[idx];
      const rightIdx = buckets.findIndex((b) => b.id === card.bucketId);
      const wrongIdx = rightIdx === 0 ? 1 : 0;
      if (mode === 'wrong' && idx === 0) {
        fireEvent.click(screen.getByTestId(`wb-bucket-${wrongIdx}`));
        fireEvent.click(screen.getByTestId(`wb-bucket-${wrongIdx}`));
      }
      fireEvent.click(screen.getByTestId(`wb-bucket-${rightIdx}`));
    }
    return;
  }

  if (kind === 'odd-one-out' && item.oddOneOutData) {
    const target =
      mode === 'correct'
        ? item.oddOneOutData.options.find((o) => o.isOdd)!
        : item.oddOneOutData.options.find((o) => !o.isOdd)!;
    fireEvent.click(screen.getByTestId(`wb-odd-${target.id}`));
    return;
  }

  if (kind === 'anagram' && item.anagramLetters) {
    if (mode === 'correct') {
      const used = new Set<number>();
      for (const ch of normalizeBossInput(item.word)) {
        const tileIdx = item.anagramLetters.findIndex((l, idx) => l === ch && !used.has(idx));
        used.add(tileIdx);
        fireEvent.click(screen.getByTestId(`wb-anagram-tile-${tileIdx}`));
      }
    } else {
      for (let idx = 0; idx < item.anagramLetters.length; idx += 1) {
        fireEvent.click(screen.getByTestId(`wb-anagram-tile-${idx}`));
      }
    }
    fireEvent.click(screen.getByTestId('wb-anagram-submit'));
    return;
  }

  if (kind === 'listen-meaning') {
    const val = mode === 'correct' ? item.meaning : item.distractorMeanings?.[0] ?? item.distractors[0];
    fireEvent.click(screen.getByTestId(`wb-opt-${val}`));
    return;
  }

  if (kind === 'sentence-chips' && item.sentenceChunks) {
    const chips = screen.getAllByTestId(/^wb-chip-/);
    if (mode === 'correct') {
      const used = new Set<number>();
      for (const chunk of item.sentenceChunks) {
        const idx = chips.findIndex((btn, i) => !used.has(i) && btn.textContent === chunk);
        if (idx >= 0) {
          used.add(idx);
          fireEvent.click(chips[idx]);
        }
      }
    } else {
      fireEvent.click(chips[0]);
    }
    fireEvent.click(screen.getByTestId('wb-chips-submit'));
    return;
  }

  if (kind === 'context-typing') {
    const input = screen.getByLabelText('Từ còn thiếu');
    fireEvent.change(input, { target: { value: mode === 'correct' ? item.word : 'wronganswer' } });
    fireEvent.click(screen.getByTestId('wb-submit-typing'));
    return;
  }

  const val = mode === 'correct' ? item.word : item.distractors[0];
  fireEvent.click(screen.getByTestId(`wb-opt-${val}`));
}

describe('weeklyBossArena engine (real data)', () => {
  it('chuẩn hoá đáp án gõ và bắt lỗi Gần đúng (thiếu 1 chữ cái)', () => {
    expect(normalizeBossInput('  Shelter! ')).toBe('shelter');
    expect(isSingleCharMissing('conqur', 'conquer')).toBe(true);
    expect(isSingleCharMissing('conquer', 'conquer')).toBe(false);
    expect(isSingleCharMissing('conq', 'conquer')).toBe(false);
  });

  it('đổ dữ liệu thật theo công thức 4 vừa học · 3 ôn/hay sai · 1 ngữ cảnh mới và kho Bé học cho nhóm 2–5', () => {
    const stats = emptyStats({
      completedWordIds: ['w1', 'w2', 'w3', 'w4', 'w8'],
      mistypedWordIds: ['w5', 'w6', 'w7'],
    });
    const adult = buildBossDeck(WORDS, stats, 2, '2026-W49', 42);
    expect(adult.deck).toHaveLength(8);
    expect(adult.insufficientPersonalWords).toBe(false);
    expect(adult.deck.every((q) => q.sentence.includes('___'))).toBe(true);

    const kid = buildBossDeck(WORDS, stats, 0, '2026-W49', 42);
    expect(kid.deck).toHaveLength(3);
    expect(kid.deck.every((q) => Boolean(q.emoji && q.distractorEmoji))).toBe(true);
  });

  it('tính điểm 100 tự nhớ / 50 có gợi ý / 0 sai và xếp đồng hạng BXH', () => {
    expect(
      calcRunPoints({
        answers: [
          { ok: true, usedHint: false, usedAltReading: false, value: 'a' },
          { ok: true, usedHint: true, usedAltReading: false, value: 'b' },
          { ok: false, usedHint: false, usedAltReading: false, value: 'c' },
        ],
      })
    ).toBe(150);

    const lb = buildWeeklyLeaderboard('2026-W49', 'current', 650, 'Bạn');
    const tied = lb.filter((r) => r.score === 650);
    expect(tied.every((r) => r.rank === 2)).toBe(true);
  });
});

describe('WeeklyBossGame UI — Thung lũng Tro Tàn', () => {
  it('hiện Sảnh Đấu trường, đổi phong cách Khám phá / Tối giản và lưu tiến trình khi rời trận', () => {
    const stats = emptyStats({
      completedWordIds: ['w1', 'w2', 'w3', 'w4', 'w5', 'w6', 'w7', 'w8'],
    });
    StorageService.saveStats(stats);
    const onStatsUpdate = vi.fn();

    wrap(
      <WeeklyBossGame
        words={WORDS}
        stats={stats}
        onStatsUpdate={onStatsUpdate}
        onFinishRound={vi.fn()}
        onExit={vi.fn()}
      />
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Trùm cuối tuần' })).toBeTruthy();
    expect(screen.getByText('Ba chặng qua thung lũng')).toBeTruthy();

    // Đổi sang nhóm tuổi 2-5 (phong cách Khám phá)
    fireEvent.click(screen.getByTestId('wb-nav-settings'));
    fireEvent.click(screen.getByTestId('wb-age-0'));
    expect(screen.getByTestId('weekly-boss-arena').getAttribute('data-mode')).toBe('0');
    fireEvent.click(screen.getByText('Xong'));
    expect(screen.getByText(/Dẫn rồng con về tổ/)).toBeTruthy();

    // Vào chuẩn bị -> bắt đầu 8 câu (nhóm 0–5 tuổi, 10 phút)
    fireEvent.click(screen.getByTestId('wb-enter-arena'));
    fireEvent.click(screen.getByTestId('wb-begin-btn'));
    expect(screen.getByTestId('wb-fight')).toBeTruthy();
    expect(screen.getByText('Câu 1 / 8')).toBeTruthy();

    // Bấm rời sang Sảnh -> hỏi "Lưu và rời trận?" -> nút Sảnh hiện "Tiếp tục câu 1"
    fireEvent.click(screen.getByTestId('wb-nav-home'));
    expect(screen.getByTestId('wb-modal-leave')).toBeTruthy();
    fireEvent.click(screen.getByTestId('wb-modal-confirm'));
    expect(screen.getByTestId('wb-resume-hero').textContent).toContain('Tiếp tục câu 1');
  });

  it('hoàn thành đủ 3 câu, nhận tinh thể đúng 1 lần (cộng XP) và mở Ôn từ sau trận', () => {
    const stats = emptyStats({
      xp: 100,
      completedWordIds: ['w1', 'w2', 'w3', 'w4'],
    });
    StorageService.saveStats(stats);
    const onStatsUpdate = vi.fn();

    wrap(
      <WeeklyBossGame
        words={WORDS}
        stats={stats}
        onStatsUpdate={onStatsUpdate}
        onFinishRound={vi.fn()}
        onExit={vi.fn()}
      />
    );

    // Chuyển sang nhóm 2-5 (3 câu nhanh)
    fireEvent.click(screen.getByTestId('wb-nav-settings'));
    fireEvent.click(screen.getByTestId('wb-age-0'));
    fireEvent.click(screen.getByText('Xong'));
    fireEvent.click(screen.getByTestId('wb-enter-arena'));
    fireEvent.click(screen.getByTestId('wb-begin-btn'));

    // Trả lời hết 8 câu (nhóm 0–3 tuổi, 10 phút — xen kẽ audio-image, mystery-box, feed-dragon)
    const deck = loadArenaStore().activeRun!.deck;
    for (let i = 0; i < deck.length; i++) {
      answerFightItem(deck[i], 'correct');
      expect(screen.getByTestId('wb-feedback')).toBeTruthy();
      fireEvent.click(screen.getByTestId('wb-next-btn'));
    }

    // Màn kết quả + nhận tinh thể
    expect(screen.getByTestId('wb-result')).toBeTruthy();
    fireEvent.click(screen.getByTestId('wb-claim-btn'));
    expect(screen.getByTestId('wb-modal-reward')).toBeTruthy();
    fireEvent.click(screen.getByTestId('wb-modal-confirm'));
    expect(screen.getByTestId('wb-claimed-badge')).toBeTruthy();
    expect(StorageService.getStats().xp).toBeGreaterThan(100);

    // Mở Ôn từ sau trận & Thử nhớ lại
    fireEvent.click(screen.getByTestId('wb-open-review'));
    expect(screen.getByTestId('wb-review')).toBeTruthy();
    fireEvent.click(screen.getByTestId('wb-review-retry'));
    expect(screen.getByLabelText('Đáp án ôn tập')).toBeTruthy();
  });

  it('tab BXH hiển thị Bảng gỗ Pixel-Art 2D, Podium Top 3, chuyển Tuần trước và mở Thử thách nhanh 3 câu', () => {
    const stats = emptyStats({ completedWordIds: ['w1', 'w2', 'w3', 'w4'] });
    StorageService.saveStats(stats);
    wrap(
      <WeeklyBossGame
        words={WORDS}
        stats={stats}
        onStatsUpdate={vi.fn()}
        onFinishRound={vi.fn()}
        onExit={vi.fn()}
      />
    );

    fireEvent.click(screen.getByTestId('wb-nav-rank'));
    expect(screen.getByTestId('tavern-leaderboard')).toBeTruthy();
    expect(screen.getByTestId('bxh-podium')).toBeTruthy();
    expect(screen.getByTestId('bxh-list').textContent).toContain('Lượt của bạn');

    fireEvent.click(screen.getByTestId('bxh-tab-previous'));
    expect(screen.getByTestId('bxh-list').textContent).toContain('740');

    fireEvent.click(screen.getByTestId('bxh-play-ranked'));
    expect(screen.getByTestId('bxh-challenge-modal')).toBeTruthy();
    expect(screen.getByTestId('bxh-opt-0')).toBeTruthy();
  });

  it('ghi ngược SRS 3 mức (self / assisted / wrong) qua UI và đánh dấu srsSynced', () => {
    const stats = emptyStats({
      completedWordIds: ['w1', 'w2', 'w3', 'w4', 'w5', 'w6', 'w7', 'w8'],
      srs: {
        w1: { box: 2, due: '2020-01-01', wrong: 0, seen: 2, last: '2020-01-01' },
        w2: { box: 2, due: '2020-01-01', wrong: 0, seen: 2, last: '2020-01-01' },
        w3: { box: 3, due: '2099-01-01', wrong: 0, seen: 3, last: '2020-01-01' },
      },
    });
    StorageService.saveStats(stats);

    wrap(
      <WeeklyBossGame
        words={WORDS}
        stats={stats}
        onStatsUpdate={vi.fn()}
        onFinishRound={vi.fn()}
        onExit={vi.fn()}
      />
    );

    fireEvent.click(screen.getByTestId('wb-enter-arena'));
    fireEvent.click(screen.getByTestId('wb-begin-btn'));
    expect(screen.getByText('Câu 1 / 8')).toBeTruthy();

    const deck = loadArenaStore().activeRun!.deck;
    const q0 = deck[0];
    const q1 = deck[1];
    const q2 = deck[2];

    // Câu 1: Tự nhớ đúng -> grade = 'self', tăng hộp SRS, không vào mistypedWordIds
    const prevBox0 = StorageService.getStats().srs?.[q0.wordId]?.box ?? 0;
    answerFightItem(q0, 'correct');
    expect(screen.getByTestId('wb-feedback').getAttribute('data-grade')).toBe('self');
    expect(StorageService.getStats().srs?.[q0.wordId]?.box).toBe(Math.min(5, prevBox0 + 1));
    expect(StorageService.getStats().mistypedWordIds).not.toContain(q0.wordId);
    fireEvent.click(screen.getByTestId('wb-next-btn'));

    // Câu 2: Mở gợi ý rồi trả lời đúng -> grade = 'assisted', giữ hộp & không vào mistypedWordIds
    const prevBox1 = StorageService.getStats().srs?.[q1.wordId]?.box ?? 0;
    fireEvent.click(screen.getByTestId('wb-hint-btn'));
    fireEvent.click(screen.getByTestId('wb-modal-confirm'));
    answerFightItem(q1, 'correct');
    expect(screen.getByTestId('wb-feedback').getAttribute('data-grade')).toBe('assisted');
    expect(StorageService.getStats().srs?.[q1.wordId]?.box).toBe(Math.max(1, prevBox1));
    expect(StorageService.getStats().mistypedWordIds).not.toContain(q1.wordId);
    fireEvent.click(screen.getByTestId('wb-next-btn'));

    // Câu 3: Trả lời sai -> grade = 'wrong', rớt về hộp 1 & thêm vào mistypedWordIds
    answerFightItem(q2, 'wrong');
    expect(screen.getByTestId('wb-feedback').getAttribute('data-grade')).toBe('wrong');
    expect(StorageService.getStats().srs?.[q2.wordId]?.box).toBe(1);
    expect(StorageService.getStats().mistypedWordIds).toContain(q2.wordId);

    // Tất cả câu đã trả lời đều đánh dấu srsSynced = true
    const savedAnswers = loadArenaStore().activeRun!.answers;
    expect(savedAnswers).toHaveLength(3);
    expect(savedAnswers.every((a) => a.srsSynced === true)).toBe(true);
  });

  it('Chặng 3 tự gõ hỗ trợ near-miss (thiếu 1 chữ cho thử lại 1 lần -> assisted 50đ)', () => {
    const stats = emptyStats({
      completedWordIds: ['w1', 'w2', 'w3', 'w4', 'w5', 'w6', 'w7', 'w8'],
    });
    StorageService.saveStats(stats);

    wrap(
      <WeeklyBossGame
        words={WORDS}
        stats={stats}
        onStatsUpdate={vi.fn()}
        onFinishRound={vi.fn()}
        onExit={vi.fn()}
      />
    );

    fireEvent.click(screen.getByTestId('wb-enter-arena'));
    fireEvent.click(screen.getByTestId('wb-begin-btn'));
    const deck = loadArenaStore().activeRun!.deck;

    // Trả lời nhanh 6 câu đầu (Chặng 1 & Chặng 2)
    for (let i = 0; i < 6; i++) {
      answerFightItem(deck[i], 'correct');
      fireEvent.click(screen.getByTestId('wb-next-btn'));
    }

    // Câu 7 (Chặng 3: context-typing)
    expect(screen.getByText('Câu 7 / 8')).toBeTruthy();
    expect(screen.getByTestId('wb-fight').getAttribute('data-question-kind')).toBe('context-typing');
    const q6 = deck[6];
    const missingOneChar = q6.word.slice(0, -1);

    const input = screen.getByLabelText('Từ còn thiếu');
    fireEvent.change(input, { target: { value: missingOneChar } });
    fireEvent.click(screen.getByTestId('wb-submit-typing'));

    // Chưa chốt câu, bật gợi ý Gần đúng
    expect(screen.queryByTestId('wb-feedback')).toBeNull();
    expect(screen.getByTestId('wb-hint-box').textContent).toContain('Gần đúng! Kiểm tra chữ cái còn thiếu.');

    // Lần 2 sửa đúng -> chốt 'assisted' (+50đ, không vào mistypedWordIds)
    fireEvent.change(input, { target: { value: q6.word } });
    fireEvent.click(screen.getByTestId('wb-submit-typing'));
    const fb = screen.getByTestId('wb-feedback');
    expect(fb.getAttribute('data-grade')).toBe('assisted');
    expect(loadArenaStore().activeRun!.answers[6].usedNearMiss).toBe(true);
    expect(StorageService.getStats().mistypedWordIds).not.toContain(q6.wordId);
  });

  it('fallback lỗi âm thanh TTS qua onError và Watchdog 2000ms chuyển sang reading-image không trừ điểm', () => {
    const stats = emptyStats({ completedWordIds: ['w1', 'w2', 'w3', 'w4'] });
    StorageService.saveStats(stats);

    const origSpeech = (window as unknown as { speechSynthesis?: unknown }).speechSynthesis;
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: { cancel: vi.fn(), speak: vi.fn(), getVoices: () => [] },
    });

    try {
      // Trường hợp 1: onError gọi ngay -> mở modal audio -> chuyển sang reading-image -> chọn đúng vẫn 100đ (self)
      vi.mocked(soundService.speakWord).mockImplementationOnce(
        (_text: string, _accent?: 'en-US' | 'en-GB', _rate?: number, callbacks?: SpeakCallbacks) => {
          callbacks?.onError?.('synthesis-failed');
        }
      );

      wrap(
        <WeeklyBossGame
          words={WORDS}
          stats={stats}
          onStatsUpdate={vi.fn()}
          onFinishRound={vi.fn()}
          onExit={vi.fn()}
        />
      );

      fireEvent.click(screen.getByTestId('wb-nav-settings'));
      fireEvent.click(screen.getByTestId('wb-age-0'));
      fireEvent.click(screen.getByText('Xong'));
      fireEvent.click(screen.getByTestId('wb-enter-arena'));
      fireEvent.click(screen.getByTestId('wb-begin-btn'));

      fireEvent.click(screen.getByTestId('wb-speak-btn'));
      expect(screen.getByTestId('wb-modal-audio')).toBeTruthy();
      fireEvent.click(screen.getByTestId('wb-modal-confirm'));
      expect(screen.getByTestId('wb-fight').getAttribute('data-question-kind')).toBe('reading-image');

      const q0 = loadArenaStore().activeRun!.deck[0];
      fireEvent.click(screen.getByTestId(`wb-opt-${q0.wordId}`));
      expect(screen.getByTestId('wb-feedback').getAttribute('data-grade')).toBe('self');
      expect(loadArenaStore().activeRun!.answers[0].usedAltReading).toBe(true);
      expect(calcRunPoints(loadArenaStore().activeRun!)).toBe(100);

      // Trường hợp 2: Watchdog 2000ms tự mở modal audio khi TTS im lặng không gọi onStart (ở câu 2: mystery-box)
      fireEvent.click(screen.getByTestId('wb-next-btn'));
      vi.useFakeTimers();
      vi.mocked(soundService.speakWord).mockImplementationOnce(() => {
        // Giả lập trình duyệt treo không bắn onStart/onError
      });
      const triggerBtn = screen.queryByTestId('wb-speak-btn') ?? screen.getByTestId('wb-mystery-open');
      fireEvent.click(triggerBtn);
      act(() => {
        vi.advanceTimersByTime(1900);
      });
      expect(screen.queryByTestId('wb-modal-audio')).toBeNull();
      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(screen.getByTestId('wb-modal-audio')).toBeTruthy();
      vi.useRealTimers();
    } finally {
      vi.useRealTimers();
      if (origSpeech === undefined) {
        delete (window as unknown as { speechSynthesis?: unknown }).speechSynthesis;
      } else {
        Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: origSpeech });
      }
    }
  });

  it('nhóm 0–5 tuổi dùng ảnh /kids/<slug>.png fallback emoji, Review chạm hình ẩn chữ & lưu reviewPassed không nâng SRS', () => {
    const stats = emptyStats({ completedWordIds: ['w1', 'w2', 'w3', 'w4'] });
    StorageService.saveStats(stats);

    wrap(
      <WeeklyBossGame
        words={WORDS}
        stats={stats}
        onStatsUpdate={vi.fn()}
        onFinishRound={vi.fn()}
        onExit={vi.fn()}
      />
    );

    fireEvent.click(screen.getByTestId('wb-nav-settings'));
    fireEvent.click(screen.getByTestId('wb-age-0'));
    fireEvent.click(screen.getByText('Xong'));
    fireEvent.click(screen.getByTestId('wb-enter-arena'));
    fireEvent.click(screen.getByTestId('wb-begin-btn'));

    // Kiểm tra ảnh /kids/<slug>.png và fallback emoji khi onError
    const firstImg = document.querySelector('img[src^="/kids/"]') as HTMLImageElement | null;
    expect(firstImg).toBeTruthy();
    fireEvent.error(firstImg!);
    expect(screen.getAllByRole('img').length).toBeGreaterThan(0);

    // Hoàn thành hết 8 câu (câu 1 chọn sai để chắc chắn xuất hiện đầu tiên ở Review)
    const deck = loadArenaStore().activeRun!.deck;
    answerFightItem(deck[0], 'wrong');
    fireEvent.click(screen.getByTestId('wb-next-btn'));

    for (let i = 1; i < deck.length; i += 1) {
      answerFightItem(deck[i], 'correct');
      fireEvent.click(screen.getByTestId('wb-next-btn'));
    }

    const srsBeforeReview = JSON.stringify(StorageService.getStats().srs ?? {});

    // Mở Review -> Thử nhớ lại: chạm hình, ẩn chữ cho đến khi chạm đúng
    fireEvent.click(screen.getByTestId('wb-open-review'));
    fireEvent.click(screen.getByTestId('wb-review-retry'));
    expect(screen.getByTestId('wb-review-image-options')).toBeTruthy();
    expect(screen.queryByTestId('wb-review-revealed-word')).toBeNull();

    fireEvent.click(screen.getByTestId(`wb-review-opt-${deck[0].wordId}`));
    expect(screen.getByTestId('wb-review-revealed-word').textContent).toContain(deck[0].word);

    // Lưu reviewPassed = true trong store nhưng KHÔNG nâng hộp SRS giả
    expect(loadArenaStore().history[0].answers[0].reviewPassed).toBe(true);
    expect(JSON.stringify(StorageService.getStats().srs ?? {})).toBe(srsBeforeReview);
  });

  it('nhóm 4–6 tuổi phân hóa đa dạng 7 dạng câu mới (audio-image, phonics-missing, image-word, pair-match, odd-one-out, anagram, group-sort)', () => {
    const stats = emptyStats({ completedWordIds: ['w1', 'w2', 'w3', 'w4'] });
    StorageService.saveStats(stats);

    wrap(
      <WeeklyBossGame
        words={WORDS}
        stats={stats}
        onStatsUpdate={vi.fn()}
        onFinishRound={vi.fn()}
        onExit={vi.fn()}
      />
    );

    fireEvent.click(screen.getByTestId('wb-nav-settings'));
    fireEvent.click(screen.getByTestId('wb-age-1'));
    fireEvent.click(screen.getByText('Xong'));
    fireEvent.click(screen.getByTestId('wb-enter-arena'));
    fireEvent.click(screen.getByTestId('wb-begin-btn'));

    const deck = loadArenaStore().activeRun!.deck;
    expect(deck).toHaveLength(15);

    // Chặng 1 (câu 1..5): audio-image (3 hình) xen kẽ phonics-missing
    expect(screen.getByTestId('wb-fight').getAttribute('data-question-kind')).toBe('audio-image');
    expect(screen.getAllByTestId(/^wb-opt-/)).toHaveLength(3);
    expect(deck.slice(0, 5).some((d) => d.kind === 'phonics-missing')).toBe(true);
    for (let i = 0; i < 5; i += 1) {
      answerFightItem(deck[i], 'correct');
      fireEvent.click(screen.getByTestId('wb-next-btn'));
    }

    // Màn Vượt Chặng 1 -> Checkpoint
    expect(screen.getByTestId('wb-stage-clear')).toBeTruthy();
    fireEvent.click(screen.getByTestId('wb-stage-continue-btn'));

    // Chặng 2 (câu 6..10): image-word, pair-match, odd-one-out
    expect(screen.getByTestId('wb-fight').getAttribute('data-question-kind')).toBe('image-word');
    expect(deck.slice(5, 10).some((d) => d.kind === 'pair-match')).toBe(true);
    expect(deck.slice(5, 10).some((d) => d.kind === 'odd-one-out')).toBe(true);
    for (let i = 5; i < 10; i += 1) {
      answerFightItem(deck[i], 'correct');
      fireEvent.click(screen.getByTestId('wb-next-btn'));
    }

    // Màn Vượt Chặng 2 -> Checkpoint
    expect(screen.getByTestId('wb-stage-clear')).toBeTruthy();
    fireEvent.click(screen.getByTestId('wb-stage-continue-btn'));

    // Chặng 3 (câu 11..15): anagram & group-sort
    expect(deck.slice(10).some((d) => d.kind === 'anagram')).toBe(true);
    expect(deck.slice(10).some((d) => d.kind === 'group-sort')).toBe(true);
    for (let i = 10; i < 15; i += 1) {
      answerFightItem(deck[i], 'correct');
      fireEvent.click(screen.getByTestId('wb-next-btn'));
    }
    expect(screen.getByTestId('wb-result')).toBeTruthy();
  });

  it('hỗ trợ thời lượng 10p / 20p / 30p theo mục tiêu học, độ khó 3 tầng (4 lựa chọn, listen-meaning, sentence-chips) & Thanh HP Hắc Long', () => {
    // 1. Kiểm tra map thời lượng mặc định từ stats.goal.minutes
    expect(resolveDefaultDuration(emptyStats())).toBe(10);
    expect(resolveDefaultDuration({ goal: { minutes: 20 } as unknown as ReturnType<typeof emptyStats>['goal'] })).toBe(20);
    expect(resolveDefaultDuration({ goal: { minutes: 30 } as unknown as ReturnType<typeof emptyStats>['goal'] })).toBe(30);
    expect(deckLengthForAgeAndDuration(2, 10)).toBe(18);
    expect(deckLengthForAgeAndDuration(2, 20)).toBe(30);
    expect(deckLengthForAgeAndDuration(2, 30)).toBe(42);

    // 2. Tạo kho 24 từ để kiểm chứng bộ đề 18 câu (10p) cho nhóm 8–10 tuổi
    const bigWords = Array.from({ length: 24 }, (_, i) =>
      makeWord(`bw${i + 1}`, `word${i + 1}`, {
        vietnamese: `nghĩa ${i + 1}`,
        example: `This is a simple sentence with word${i + 1} today.`,
        exampleVi: `Đây là câu ví dụ cho nghĩa ${i + 1}.`,
      })
    );
    const stats = emptyStats({ completedWordIds: bigWords.slice(0, 12).map((w) => w.id) });
    const built = buildBossDeckWithOptions(bigWords, stats, 2, {
      weekKey: '2026-W50',
      seed: 42,
      durationMinutes: 10,
    });
    expect(built.deck).toHaveLength(18);
    // Chặng 1 có 3 nhiễu (4 phương án) và có dạng listen-meaning
    expect(built.deck[0].distractors).toHaveLength(3);
    expect(built.deck.slice(0, 6).some((q) => q.kind === 'listen-meaning')).toBe(true);
    // Chặng 2 có dạng sentence-chips
    expect(built.deck.slice(6, 12).some((q) => q.kind === 'sentence-chips')).toBe(true);
    // Chặng 3 100% context-typing
    expect(built.deck.slice(12).every((q) => q.kind === 'context-typing')).toBe(true);

    // 3. Thanh HP Hắc Long: chuỗi đúng gây crit, sai 2 câu liên tiếp Boss hồi +35 giáp
    const hpAfterStreak = computeBossHpState({
      deck: built.deck,
      answers: [
        { ok: true, grade: 'self', usedHint: false, usedAltReading: false, value: 'a' },
        { ok: true, grade: 'self', usedHint: false, usedAltReading: false, value: 'b' },
      ],
    });
    expect(hpAfterStreak.lastHitCrit).toBe(true);
    expect(hpAfterStreak.lastHitDamage).toBe(125);
    expect(hpAfterStreak.hp).toBe(1800 - 100 - 125);

    const hpAfterTwoMisses = computeBossHpState({
      deck: built.deck,
      answers: [
        { ok: true, grade: 'self', usedHint: false, usedAltReading: false, value: 'a' },
        { ok: false, grade: 'wrong', usedHint: false, usedAltReading: false, value: 'x' },
        { ok: false, grade: 'wrong', usedHint: false, usedAltReading: false, value: 'y' },
      ],
    });
    expect(hpAfterTwoMisses.bossHealed).toBe(true);
    expect(hpAfterTwoMisses.hp).toBe(1800 - 100 + 35);
  });

  it('hiển thị Sảnh Đấu, điểm hiện tại trong modal Mở gợi ý, chuỗi đúng x3 + âm thanh và hiệu ứng rung khi sai', () => {
    const stats = emptyStats({ completedWordIds: ['w1', 'w2', 'w3', 'w4'] });
    StorageService.saveStats(stats);

    const correctSpy = vi.spyOn(soundService, 'playBossCorrectSound');
    const fanfareSpy = vi.spyOn(soundService, 'playBossStreakFanfare');
    const wrongSpy = vi.spyOn(soundService, 'playBossWrongSound');

    wrap(
      <WeeklyBossGame
        words={WORDS}
        stats={stats}
        onStatsUpdate={vi.fn()}
        onFinishRound={vi.fn()}
        onExit={vi.fn()}
      />
    );

    // 1. Tab đổi thành "Sảnh Đấu"
    expect(screen.getByTestId('wb-nav-home').textContent).toContain('Sảnh Đấu');

    fireEvent.click(screen.getByTestId('wb-enter-arena'));
    fireEvent.click(screen.getByTestId('wb-begin-btn'));

    const deck = loadArenaStore().activeRun!.deck;

    // 2. Câu 1 đúng -> 100 điểm, gọi playBossCorrectSound(1), hiện +100đ
    answerFightItem(deck[0], 'correct');
    expect(correctSpy).toHaveBeenCalledWith(1);
    expect(screen.getByTestId('wb-float-score').textContent).toBe('+100đ');
    fireEvent.click(screen.getByTestId('wb-next-btn'));

    // 3. Câu 2: Mở modal "Mở gợi ý" -> hiển thị điểm hiện tại 100 điểm và so sánh +100đ / +50đ
    fireEvent.click(screen.getByTestId('wb-hint-btn'));
    const scoreBox = screen.getByTestId('wb-hint-score-box');
    expect(scoreBox.textContent).toContain('100 điểm');
    expect(scoreBox.textContent).toContain('+100đ → 200 điểm');
    expect(scoreBox.textContent).toContain('+50đ → 150 điểm');
    fireEvent.click(screen.getByTestId('wb-modal-cancel'));

    // Trả lời đúng câu 2 -> chuỗi x2
    answerFightItem(deck[1], 'correct');
    expect(correctSpy).toHaveBeenCalledWith(2);
    expect(screen.getByTestId('wb-streak-badge').textContent).toContain('Chuỗi x2');
    fireEvent.click(screen.getByTestId('wb-next-btn'));

    // Trả lời đúng câu 3 -> chuỗi x3 + fanfare + milestone banner
    answerFightItem(deck[2], 'correct');
    expect(correctSpy).toHaveBeenCalledWith(3);
    expect(fanfareSpy).toHaveBeenCalledWith(3);
    expect(screen.getByTestId('wb-streak-milestone').textContent).toContain('Chuỗi x3');
    fireEvent.click(screen.getByTestId('wb-next-btn'));

    // Câu 4 trả lời sai -> rung khung (data-fx="wrong") + gọi playBossWrongSound + hiện đáp án đúng
    const wrongChoice = deck[3].distractors[0];
    answerFightItem(deck[3], 'wrong');
    expect(wrongSpy).toHaveBeenCalledWith(true);
    expect(screen.getByTestId('wb-battle-card').getAttribute('data-fx')).toBe('wrong');
    expect(screen.getByTestId('wb-feedback').textContent).toContain(`Bạn chọn: ${wrongChoice}`);
    expect(screen.getByTestId('wb-feedback').textContent).toContain(`Đáp án đúng: ${deck[3].word}`);

    correctSpy.mockRestore();
    fanfareSpy.mockRestore();
    wrongSpy.mockRestore();
  });

  it('hiển thị 4 Trùm xoay vòng theo tuần ISO, Bộ sưu tập Huy hiệu & cho phép Đấu lại Trùm đã gặp', () => {
    const stats = emptyStats({ completedWordIds: ['w1', 'w2', 'w3', 'w4', 'w5', 'w6', 'w7', 'w8'] });
    StorageService.saveStats(stats);

    const seededMeta = createDefaultBossMetaStore();
    seededMeta.encounteredBosses = ['frost-serpent'];
    seededMeta.defeatedBosses['frost-serpent'] = { wins: 1, bestScore: 700, lastWonAt: '2026-12-01T00:00:00Z' };
    saveBossMetaStore(seededMeta);

    wrap(
      <WeeklyBossGame
        words={WORDS}
        stats={stats}
        onStatsUpdate={vi.fn()}
        onFinishRound={vi.fn()}
        onExit={vi.fn()}
      />
    );

    const currentWeekBoss = bossForWeek(isoWeekKey(localDateString()));
    expect(screen.getByTestId('wb-active-boss-badge').textContent).toContain(currentWeekBoss.name);
    expect(screen.getByTestId('wb-boss-skill-card').textContent).toContain(currentWeekBoss.skillName);

    // Mở Hồ sơ tuần -> kiểm tra Bộ sưu tập 4 Huy hiệu Trùm
    fireEvent.click(screen.getByTestId('wb-nav-history'));
    expect(screen.getByTestId('wb-boss-collection')).toBeTruthy();
    expect(screen.getByTestId('wb-boss-badge-ash-dragon')).toBeTruthy();
    expect(screen.getByTestId('wb-boss-badge-frost-serpent').textContent).toContain('Thắng 1 trận');
    expect(screen.getByTestId('wb-boss-badge-stone-golem')).toBeTruthy();
    expect(screen.getByTestId('wb-boss-badge-thunder-phoenix')).toBeTruthy();

    // Bấm Đấu lại Băng Xà Cực Bắc -> sang màn Chuẩn bị đúng Trùm đã chọn
    fireEvent.click(screen.getByTestId('wb-rematch-frost-serpent'));
    expect(screen.getByText('Băng Xà Cực Bắc')).toBeTruthy();
    expect(screen.getByText(/Đỉnh Băng Giá/)).toBeTruthy();
  });

  it('mua vật phẩm & danh hiệu trong Cửa hàng Tinh thể, dùng Gương Soi 50/50 trong trận vẫn giữ nguyên 100đ', () => {
    const stats = emptyStats({ completedWordIds: ['w1', 'w2', 'w3', 'w4', 'w5', 'w6', 'w7', 'w8'] });
    StorageService.saveStats(stats);

    const seededMeta = createDefaultBossMetaStore();
    seededMeta.crystals = 120;
    saveBossMetaStore(seededMeta);

    wrap(
      <WeeklyBossGame
        words={WORDS}
        stats={stats}
        onStatsUpdate={vi.fn()}
        onFinishRound={vi.fn()}
        onExit={vi.fn()}
      />
    );

    // Vào Hồ sơ tuần -> Cửa hàng Tinh thể -> mua Gương Soi 50/50 (25) & danh hiệu Thợ Săn Tro Tàn (60)
    fireEvent.click(screen.getByTestId('wb-nav-history'));
    expect(screen.getByTestId('wb-crystal-shop')).toBeTruthy();
    fireEvent.click(screen.getByTestId('wb-buy-item-mirror-5050'));
    expect(screen.getByTestId('wb-inv-mirror-5050').textContent).toBe('×1');
    fireEvent.click(screen.getByTestId('wb-buy-title-title-ash-hunter'));
    fireEvent.click(screen.getByTestId('wb-equip-title-title-ash-hunter'));
    expect(screen.getByTestId('wb-equipped-title').textContent).toContain('Thợ Săn Tro Tàn');
    expect(loadBossMetaStore().crystals).toBe(35);

    // Vào trận -> dùng Gương Soi 50/50 -> ẩn 2 đáp án sai -> chọn đúng vẫn +100đ (self)
    fireEvent.click(screen.getByText('Chơi ngay'));
    fireEvent.click(screen.getByTestId('wb-begin-btn'));

    const deck = loadArenaStore().activeRun!.deck;
    const beforeCount = screen.getAllByTestId(/^wb-opt-/).length;
    expect(beforeCount).toBeGreaterThanOrEqual(3);

    fireEvent.click(screen.getByTestId('wb-use-item-mirror-5050'));
    const afterCount = screen.getAllByTestId(/^wb-opt-/).length;
    expect(afterCount).toBe(beforeCount - 2);
    expect(loadBossMetaStore().inventory['mirror-5050']).toBe(0);

    fireEvent.click(screen.getByTestId(`wb-opt-${deck[0].word}`));
    expect(screen.getByTestId('wb-feedback').getAttribute('data-grade')).toBe('self');
    expect(calcRunPoints(loadArenaStore().activeRun!)).toBe(100);
  });

  it('hiển thị Phân tích 3 chặng sau trận, mở Modal Chứng nhận hạ Trùm và ghi nhận vào BXH Gia đình (bxh-tab-family)', () => {
    const stats = emptyStats({ completedWordIds: ['w1', 'w2', 'w3', 'w4', 'w5', 'w6', 'w7', 'w8'] });
    StorageService.saveStats(stats);

    wrap(
      <WeeklyBossGame
        words={WORDS}
        stats={stats}
        onStatsUpdate={vi.fn()}
        onFinishRound={vi.fn()}
        onExit={vi.fn()}
      />
    );

    // Chơi nhanh nhóm 0-5 tuổi để hoàn tất trận 8 câu
    fireEvent.click(screen.getByTestId('wb-nav-settings'));
    fireEvent.click(screen.getByTestId('wb-age-0'));
    fireEvent.click(screen.getByText('Xong'));
    fireEvent.click(screen.getByTestId('wb-enter-arena'));
    fireEvent.click(screen.getByTestId('wb-begin-btn'));

    const deck = loadArenaStore().activeRun!.deck;
    for (let i = 0; i < deck.length; i += 1) {
      answerFightItem(deck[i], 'correct');
      fireEvent.click(screen.getByTestId('wb-next-btn'));
    }

    // 1. Màn kết quả có Phân tích 3 chặng & coachingTip
    expect(screen.getByTestId('wb-stage-analysis')).toBeTruthy();
    expect(screen.getByTestId('wb-stage-bar-0')).toBeTruthy();
    expect(screen.getByTestId('wb-stage-bar-1')).toBeTruthy();
    expect(screen.getByTestId('wb-stage-bar-2')).toBeTruthy();
    expect(screen.getByTestId('wb-coaching-tip').textContent).toContain('100%');

    // 2. Mở Modal Chứng nhận hạ Trùm
    fireEvent.click(screen.getByTestId('wb-open-cert-btn'));
    expect(screen.getByTestId('boss-cert-player')).toBeTruthy();
    expect(screen.getByTestId('boss-cert-score').textContent).toBe('800');
    expect(screen.getByTestId('boss-cert-download')).toBeTruthy();
    fireEvent.click(screen.getByTestId('boss-cert-close'));

    // 3. Chuyển sang tab BXH -> tab Gia đình / Máy này (bxh-tab-family) hiển thị điểm vừa đạt
    fireEvent.click(screen.getByTestId('wb-nav-rank'));
    fireEvent.click(screen.getByTestId('bxh-tab-family'));
    expect(screen.getByTestId('tavern-leaderboard').textContent).toContain('800');
  });

  it('hiển thị đúng 3 nhãn 0–3 tuổi / 4–6 tuổi / 7–10 tuổi, chơi thử mystery-box & feed-dragon và phản hồi sai pair-match thân thiện', () => {
    const stats = emptyStats({ completedWordIds: ['w1', 'w2', 'w3', 'w4', 'w5', 'w6', 'w7', 'w8'] });
    StorageService.saveStats(stats);

    wrap(
      <WeeklyBossGame
        words={WORDS}
        stats={stats}
        onStatsUpdate={vi.fn()}
        onFinishRound={vi.fn()}
        onExit={vi.fn()}
      />
    );

    // 1. Kiểm tra 3 nhãn nhóm tuổi ở màn Tuỳ chỉnh
    fireEvent.click(screen.getByTestId('wb-nav-settings'));
    expect(screen.getByTestId('wb-age-0').textContent).toBe('0–3 tuổi');
    expect(screen.getByTestId('wb-age-1').textContent).toBe('4–6 tuổi');
    expect(screen.getByTestId('wb-age-2').textContent).toBe('7–10 tuổi');

    // 2. Chọn 0–3 tuổi -> kiểm tra audio-image -> mystery-box -> feed-dragon
    fireEvent.click(screen.getByTestId('wb-age-0'));
    fireEvent.click(screen.getByText('Xong'));
    fireEvent.click(screen.getByTestId('wb-enter-arena'));
    fireEvent.click(screen.getByTestId('wb-begin-btn'));

    const kidDeck = loadArenaStore().activeRun!.deck;
    expect(screen.getByTestId('wb-fight').getAttribute('data-question-kind')).toBe('audio-image');
    answerFightItem(kidDeck[0], 'correct');
    fireEvent.click(screen.getByTestId('wb-next-btn'));

    // Câu 2: mystery-box -> có nút mở hộp wb-mystery-open
    expect(screen.getByTestId('wb-fight').getAttribute('data-question-kind')).toBe('mystery-box');
    expect(screen.getByTestId('wb-mystery-open')).toBeTruthy();
    answerFightItem(kidDeck[1], 'correct');
    expect(screen.getByTestId('wb-feedback').getAttribute('data-grade')).toBe('self');
    fireEvent.click(screen.getByTestId('wb-next-btn'));

    // Câu 3: feed-dragon -> cho Rồng ăn
    expect(screen.getByTestId('wb-fight').getAttribute('data-question-kind')).toBe('feed-dragon');
    expect(screen.getByText(/đang đói bụng/)).toBeTruthy();
    answerFightItem(kidDeck[2], 'correct');
    expect(screen.getByTestId('wb-feedback').getAttribute('data-grade')).toBe('self');

    // 3. Kiểm tra phản hồi sai của pair-match (ở nhóm 7–10 tuổi, câu 3) không lộ "mistakes:2"
    cleanup();
    localStorage.clear();
    StorageService.saveStats(stats);
    wrap(
      <WeeklyBossGame
        words={WORDS}
        stats={stats}
        onStatsUpdate={vi.fn()}
        onFinishRound={vi.fn()}
        onExit={vi.fn()}
      />
    );
    fireEvent.click(screen.getByTestId('wb-enter-arena'));
    fireEvent.click(screen.getByTestId('wb-begin-btn'));
    const deck710 = loadArenaStore().activeRun!.deck;
    answerFightItem(deck710[0], 'correct');
    fireEvent.click(screen.getByTestId('wb-next-btn'));
    answerFightItem(deck710[1], 'correct');
    fireEvent.click(screen.getByTestId('wb-next-btn'));

    expect(screen.getByTestId('wb-fight').getAttribute('data-question-kind')).toBe('pair-match');
    answerFightItem(deck710[2], 'wrong');
    const fb = screen.getByTestId('wb-feedback');
    expect(fb.getAttribute('data-grade')).toBe('wrong');
    expect(fb.textContent).toContain('Cửa ải nhiều hơn 1 lỗi — cùng ôn lại nhé');
    expect(fb.textContent).not.toContain('mistakes:');
  });
});
