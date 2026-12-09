'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Flame, Heart, Lightbulb, RotateCcw, Shield, Sparkles, Volume2, Zap } from 'lucide-react';
import { PixelArenaLeaderboard } from '@/components/games/pixelarena/PixelArenaLeaderboard';
import {
  PixelArenaShell,
  type PixelArenaTab,
} from '@/components/games/pixelarena/PixelArenaShell';
import { SurvivalTowerCanvas } from '@/components/games/pixelarena/SurvivalTowerCanvas';
import { KIDS_TOPICS, type KidsWord } from '@/data/kidsData';
import { useLocale } from '@/i18n/LocaleProvider';
import { formatInt } from '@/lib/core/format';
import {
  AGE_GROUP_LABELS,
  loadArenaMeta,
  recordArenaRun,
  saveArenaAgeGroup,
  type PixelArenaAgeGroup,
  type PixelArenaMeta,
} from '@/lib/games/pixelArenaMeta';
import { soundService } from '@/services/soundService';
import { StorageService } from '@/services/storageService';
import type { GameProps } from '@/games/types';

const MAX_HEARTS = 3;
const TICK_MS = 100;

export interface SurvivalBadgeDef {
  id: string;
  wave: number;
  title: string;
  desc: string;
  icon: string;
}

export const SURVIVAL_BADGES: readonly SurvivalBadgeDef[] = [
  {
    id: 'endless-wave-5',
    wave: 5,
    title: 'Thủ Thành Tầng 5',
    desc: 'Vượt qua Tầng 5 trong một lượt leo Tháp Sinh Tồn.',
    icon: '🛡️',
  },
  {
    id: 'endless-wave-15',
    wave: 15,
    title: 'Thủ Thành Tầng 15',
    desc: 'Vượt qua Tầng 15 và giữ vững bức tường thành.',
    icon: '⚔️',
  },
  {
    id: 'endless-wave-30',
    wave: 30,
    title: 'Thủ Thành Tầng 30',
    desc: 'Vượt qua Tầng 30 dưới cơn mưa thiên thạch từ vựng.',
    icon: '🔥',
  },
  {
    id: 'endless-wave-50',
    wave: 50,
    title: 'Thủ Thành Tầng 50',
    desc: 'Huyền thoại thủ thành đạt Tầng 50 trên Tháp Pixel.',
    icon: '👑',
  },
] as const;

const AGE_RULE_COPY: Record<
  PixelArenaAgeGroup,
  { badge: string; headline: string; summary: string; bullets: readonly string[] }
> = {
  0: {
    badge: '🐣 0–3 tuổi · Nghe & Chạm Hình',
    headline: 'Nghe phát âm tiếng Anh và chạm 1 trong 2 bức tranh quen thuộc.',
    summary: 'Tốc độ rơi rất êm, dùng kho hình ảnh thiếu nhi trực quan để bé phản xạ tự nhiên.',
    bullets: [
      'Tự động đọc to từ tiếng Anh kèm nút Nghe lại bất cứ lúc nào.',
      'Chạm đúng 1/2 hình để bắn tia năng lượng từ tháp canh.',
      'Chuỗi 3 câu đúng nhân x2 điểm, chuỗi 6 câu đúng nhân x3 điểm.',
    ],
  },
  1: {
    badge: '🦊 4–6 tuổi · Chọn 1/3 Từ',
    headline: 'Nhìn nghĩa tiếng Việt & hình gợi ý rồi chọn đúng 1 trong 3 từ tiếng Anh.',
    summary: 'Nhịp độ vừa phải, kết hợp nhìn – nghe – nhận diện mặt chữ cho bé mẫu giáo & lớp 1.',
    bullets: [
      'Chọn nhanh 1/3 đáp án tiếng Anh trước khi thiên thạch chạm tường.',
      'Mất 1 tim khi chọn nhầm hoặc hết giờ; hết 3 tim sẽ tổng kết điểm & ghi BXH.',
      'Mỗi câu đúng/sai tự động cập nhật lộ trình ôn SRS 3 mức.',
    ],
  },
  2: {
    badge: '⚔️ 7–10 tuổi · Gõ Chính Tả Tốc Độ',
    headline: 'Gõ trực tiếp từ tiếng Anh tương ứng với nghĩa Việt — tốc độ tăng dần theo từng Tầng.',
    summary: 'Thử thách chính tả tốc độ cao chuẩn Tiểu học, hỗ trợ nhấn Enter gửi nhanh & gợi ý chữ đầu.',
    bullets: [
      'Gõ từ tiếng Anh và nhấn Enter để khai hỏa tia năng lượng hạ thiên thạch.',
      'Càng lên Tầng cao, thời gian mỗi lượt càng gấp — giữ chuỗi Combo x3/x6 để bứt điểm.',
      'Dùng Gợi ý chữ đầu khi kẹt từ (SRS ghi nhận mức có gợi ý, không bị phạt vào Sổ tay từ khó).',
    ],
  },
};

interface TowerWordItem {
  id: string;
  word: string;
  vi: string;
  emoji: string;
  slug?: string;
}

interface ActiveQuestion {
  target: TowerWordItem;
  choices: TowerWordItem[];
  durationMs: number;
}

interface FeedbackState {
  kind: 'hit' | 'miss';
  text: string;
}

interface RunSummary {
  score: number;
  waveReached: number;
  maxCombo: number;
  correctCount: number;
  wrongCount: number;
  newlyUnlockedBadges: string[];
  isNewBest: boolean;
}

const ALL_KIDS_WORDS: KidsWord[] = KIDS_TOPICS.flatMap((topic) => topic.words);
const KIDS_BY_WORD = new Map<string, KidsWord>(
  ALL_KIDS_WORDS.map((k) => [k.word.trim().toLowerCase(), k])
);

function getComboMultiplier(combo: number): 1 | 2 | 3 {
  if (combo >= 6) return 3;
  if (combo >= 3) return 2;
  return 1;
}

function getWaveDurationMs(ageGroup: PixelArenaAgeGroup, wave: number): number {
  const step = Math.max(0, wave - 1);
  if (ageGroup === 0) return Math.max(11_000, 18_000 - step * 250);
  if (ageGroup === 1) return Math.max(7_000, 13_000 - step * 300);
  return Math.max(5_000, 12_000 - step * 350);
}

function pickRandomDistinct<T>(items: readonly T[], count: number, exclude?: T): T[] {
  const pool = exclude === undefined ? [...items] : items.filter((item) => item !== exclude);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}

function shuffleArray<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildQuestion(
  pool: readonly TowerWordItem[],
  ageGroup: PixelArenaAgeGroup,
  wave: number,
  lastWordId: string | null
): ActiveQuestion {
  const candidates =
    pool.length > 1 && lastWordId ? pool.filter((item) => item.id !== lastWordId) : pool;
  const target = candidates[Math.floor(Math.random() * candidates.length)] ?? pool[0];
  const choiceCount = ageGroup === 0 ? 2 : ageGroup === 1 ? 3 : 0;
  const distractors =
    choiceCount > 1 ? pickRandomDistinct(pool, choiceCount - 1, target) : [];
  const choices = choiceCount > 1 ? shuffleArray([target, ...distractors]) : [];
  return {
    target,
    choices,
    durationMs: getWaveDurationMs(ageGroup, wave),
  };
}

const EndlessGame: React.FC<GameProps> = ({ words, paused = false, onStatsUpdate, onExit }) => {
  const { locale } = useLocale();

  const [meta, setMeta] = useState<PixelArenaMeta>(() => loadArenaMeta('endless'));
  const [activeTab, setActiveTab] = useState<PixelArenaTab>('lobby');
  const [phase, setPhase] = useState<'shell' | 'playing' | 'gameover'>('shell');

  // Gameplay state
  const [hearts, setHearts] = useState(MAX_HEARTS);
  const [wave, setWave] = useState(1);
  const [floorsCleared, setFloorsCleared] = useState(0);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [wrongCount, setWrongCount] = useState(0);
  const [question, setQuestion] = useState<ActiveQuestion | null>(null);
  const [remainingMs, setRemainingMs] = useState(12_000);
  const [typed, setTyped] = useState('');
  const [usedHint, setUsedHint] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);
  const [hitSeq, setHitSeq] = useState(0);
  const [damageSeq, setDamageSeq] = useState(0);
  const [summary, setSummary] = useState<RunSummary | null>(null);
  const [failedSlugs, setFailedSlugs] = useState<Record<string, boolean>>({});

  const inputRef = useRef<HTMLInputElement | null>(null);
  const transitionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const questionLockRef = useRef(false);

  // Build adaptive word pools
  const kidsPool = useMemo<TowerWordItem[]>(() => {
    const vocabByLower = new Map(words.map((w) => [w.word.trim().toLowerCase(), w]));
    return ALL_KIDS_WORDS.map((k) => {
      const matched = vocabByLower.get(k.word.trim().toLowerCase());
      return {
        id: matched?.id ?? k.id,
        word: k.word,
        vi: k.vi,
        emoji: k.emoji,
        slug: k.slug,
      };
    });
  }, [words]);

  const vocabPool = useMemo<TowerWordItem[]>(() => {
    if (words.length === 0) return kidsPool;
    return words.map((w) => {
      const matchedKid = KIDS_BY_WORD.get(w.word.trim().toLowerCase());
      return {
        id: w.id,
        word: w.word,
        vi: w.vietnamese,
        emoji: matchedKid?.emoji ?? '✨',
        slug: matchedKid?.slug,
      };
    });
  }, [words, kidsPool]);

  const activePool = useMemo<TowerWordItem[]>(() => {
    if (meta.ageGroup === 0) return kidsPool;
    if (meta.ageGroup === 1 && vocabPool.length < 3) return kidsPool;
    return vocabPool;
  }, [meta.ageGroup, kidsPool, vocabPool]);

  const clearPendingTransition = useCallback(() => {
    if (transitionTimerRef.current !== null) {
      clearTimeout(transitionTimerRef.current);
      transitionTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearPendingTransition, [clearPendingTransition]);

  const speakTarget = useCallback(
    (word: string, age: PixelArenaAgeGroup) => {
      soundService.speakWord(word, undefined, age === 0 ? 0.84 : 0.95);
    },
    []
  );

  const loadNextQuestion = useCallback(
    (nextWave: number, lastWordId: string | null, age: PixelArenaAgeGroup, pool: readonly TowerWordItem[]) => {
      const q = buildQuestion(pool, age, nextWave, lastWordId);
      questionLockRef.current = false;
      setQuestion(q);
      setRemainingMs(q.durationMs);
      setTyped('');
      setUsedHint(false);
      setFeedback(null);
      if (age === 0) {
        speakTarget(q.target.word, age);
      }
      if (age === 2) {
        setTimeout(() => inputRef.current?.focus(), 20);
      }
    },
    [speakTarget]
  );

  const handleAgeChange = useCallback((nextAge: PixelArenaAgeGroup) => {
    const updated = saveArenaAgeGroup('endless', nextAge);
    setMeta(updated);
  }, []);

  const startGame = useCallback(() => {
    clearPendingTransition();
    const age = meta.ageGroup;
    const pool = age === 0 ? kidsPool : age === 1 && vocabPool.length < 3 ? kidsPool : vocabPool;
    setHearts(MAX_HEARTS);
    setWave(1);
    setFloorsCleared(0);
    setScore(0);
    setCombo(0);
    setMaxCombo(0);
    setCorrectCount(0);
    setWrongCount(0);
    setSummary(null);
    setHitSeq(0);
    setDamageSeq(0);
    setPhase('playing');
    loadNextQuestion(1, null, age, pool);
  }, [clearPendingTransition, meta.ageGroup, kidsPool, vocabPool, loadNextQuestion]);

  const finishRun = useCallback(
    (
      finalScore: number,
      finalFloors: number,
      finalMaxCombo: number,
      finalCorrect: number,
      finalWrong: number
    ) => {
      clearPendingTransition();
      const badgeIdsUnlocked = SURVIVAL_BADGES.filter((b) => finalFloors >= b.wave).map((b) => b.id);
      const runResult = recordArenaRun({
        arenaId: 'endless',
        score: finalScore,
        metricValue: finalFloors,
        badgeIdsUnlocked,
      });
      StorageService.submitEndlessScore(finalScore);
      onStatsUpdate(StorageService.getStats());
      setMeta(runResult.meta);
      setSummary({
        score: finalScore,
        waveReached: finalFloors,
        maxCombo: finalMaxCombo,
        correctCount: finalCorrect,
        wrongCount: finalWrong,
        newlyUnlockedBadges: runResult.newlyUnlockedBadges,
        isNewBest: runResult.isNewBest,
      });
      setPhase('gameover');
    },
    [clearPendingTransition, onStatsUpdate]
  );

  const handleCorrect = useCallback(
    (item: TowerWordItem) => {
      if (questionLockRef.current || phase !== 'playing' || !question) return;
      questionLockRef.current = true;

      const nextCombo = combo + 1;
      const nextMaxCombo = Math.max(maxCombo, nextCombo);
      const mult = getComboMultiplier(nextCombo);
      const speedBonus = Math.round((Math.max(0, remainingMs) / question.durationMs) * 25);
      const gained = 100 * mult + speedBonus;
      const nextScore = score + gained;
      const nextFloors = floorsCleared + 1;
      const nextWave = wave + 1;

      setCombo(nextCombo);
      setMaxCombo(nextMaxCombo);
      setScore(nextScore);
      setFloorsCleared(nextFloors);
      setWave(nextWave);
      setCorrectCount((c) => c + 1);
      setHitSeq((n) => n + 1);
      setFeedback({
        kind: 'hit',
        text: `⚡ Chính xác! +${gained} điểm${mult > 1 ? ` (Combo x${mult})` : ''}`,
      });

      soundService.playBossCorrectSound(nextCombo);
      if (nextCombo === 3 || nextCombo === 6 || (nextCombo >= 9 && nextCombo % 3 === 0)) {
        soundService.playBossStreakFanfare(nextCombo);
      }

      const updatedStats = StorageService.recordBossWordOutcome(
        item.id,
        usedHint ? 'assisted' : 'self'
      );
      onStatsUpdate(updatedStats);

      clearPendingTransition();
      transitionTimerRef.current = setTimeout(() => {
        loadNextQuestion(nextWave, item.id, meta.ageGroup, activePool);
      }, 420);
    },
    [
      phase,
      question,
      combo,
      maxCombo,
      remainingMs,
      score,
      floorsCleared,
      wave,
      usedHint,
      onStatsUpdate,
      clearPendingTransition,
      loadNextQuestion,
      meta.ageGroup,
      activePool,
    ]
  );

  const handleMiss = useCallback(
    (item: TowerWordItem, reason: 'wrong' | 'timeout') => {
      if (questionLockRef.current || phase !== 'playing') return;
      questionLockRef.current = true;

      const nextHearts = Math.max(0, hearts - 1);
      const nextWrong = wrongCount + 1;

      setHearts(nextHearts);
      setCombo(0);
      setWrongCount(nextWrong);
      setDamageSeq((n) => n + 1);
      setFeedback({
        kind: 'miss',
        text:
          reason === 'timeout'
            ? `💥 Hết giờ! Đáp án: "${item.word}" (${item.vi})`
            : `💔 Chưa đúng! Đáp án: "${item.word}"`,
      });

      soundService.playBossWrongSound(true);
      const updatedStats = StorageService.recordBossWordOutcome(item.id, 'wrong');
      onStatsUpdate(updatedStats);

      clearPendingTransition();
      if (nextHearts <= 0) {
        transitionTimerRef.current = setTimeout(() => {
          finishRun(score, floorsCleared, maxCombo, correctCount, nextWrong);
        }, 500);
      } else {
        transitionTimerRef.current = setTimeout(() => {
          loadNextQuestion(wave, item.id, meta.ageGroup, activePool);
        }, 700);
      }
    },
    [
      phase,
      hearts,
      wrongCount,
      onStatsUpdate,
      clearPendingTransition,
      finishRun,
      score,
      floorsCleared,
      maxCombo,
      correctCount,
      loadNextQuestion,
      wave,
      meta.ageGroup,
      activePool,
    ]
  );

  // Countdown timer while playing
  useEffect(() => {
    if (phase !== 'playing' || paused || !question || feedback !== null) return;

    const timer = setInterval(() => {
      setRemainingMs((prev) => {
        const next = prev - TICK_MS;
        if (next <= 0) {
          return 0;
        }
        return next;
      });
    }, TICK_MS);

    return () => clearInterval(timer);
  }, [phase, paused, question, feedback]);

  // Trigger timeout when remainingMs hits 0
  useEffect(() => {
    if (phase === 'playing' && !paused && question && feedback === null && remainingMs <= 0) {
      handleMiss(question.target, 'timeout');
    }
  }, [phase, paused, question, feedback, remainingMs, handleMiss]);

  const handleChoiceSelect = useCallback(
    (chosen: TowerWordItem) => {
      if (!question || paused || feedback !== null) return;
      if (chosen.id === question.target.id) {
        handleCorrect(question.target);
      } else {
        handleMiss(question.target, 'wrong');
      }
    },
    [question, paused, feedback, handleCorrect, handleMiss]
  );

  const handleTypingSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (!question || paused || feedback !== null) return;
      const cleaned = typed.trim().toLowerCase();
      if (!cleaned) return;
      if (cleaned === question.target.word.trim().toLowerCase()) {
        handleCorrect(question.target);
      } else {
        handleMiss(question.target, 'wrong');
      }
    },
    [question, paused, feedback, typed, handleCorrect, handleMiss]
  );

  const returnToLobby = useCallback(() => {
    clearPendingTransition();
    setPhase('shell');
    setActiveTab('lobby');
  }, [clearPendingTransition]);

  const activeRule = AGE_RULE_COPY[meta.ageGroup];
  const dangerProgress = question
    ? Math.max(0, Math.min(1, 1 - remainingMs / question.durationMs))
    : 0;
  const comboMult = getComboMultiplier(combo);

  // ─── PLAYING PHASE ───
  if (phase === 'playing' && question) {
    return (
      <div
        data-testid="endless-playing"
        className="wb-root min-h-[calc(100vh-4rem)] rounded-[24px] px-3 py-4 sm:px-6 sm:py-6"
      >
        <div className="mx-auto max-w-[920px] space-y-4">
          {/* Top Battle HUD */}
          <header className="wb-wood-header flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5 sm:px-5">
            <button
              type="button"
              data-testid="endless-back-lobby-btn"
              onClick={returnToLobby}
              className="wb-btn px-3 py-1.5 text-xs sm:text-sm"
            >
              ← Sảnh Đấu
            </button>

            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              {/* 3 Hearts */}
              <div
                data-testid="endless-hearts"
                aria-label={`Còn ${hearts} trên ${MAX_HEARTS} tim`}
                className="wb-row-box flex items-center gap-1 px-2.5 py-1"
              >
                {Array.from({ length: MAX_HEARTS }, (_, idx) => (
                  <Heart
                    key={idx}
                    className={`h-4 w-4 ${
                      idx < hearts
                        ? 'fill-[#fb7185] text-[#fb7185]'
                        : 'fill-transparent text-[#574133]'
                    }`}
                  />
                ))}
              </div>

              {/* Wave / Floor */}
              <span
                data-testid="endless-wave"
                className="wb-row-box px-2.5 py-1 font-mono text-xs font-black text-[#ffd46b] sm:text-sm"
              >
                Tầng {wave}
              </span>

              {/* Combo */}
              <span
                data-testid="endless-combo"
                className={`rounded-lg border-2 px-2.5 py-1 font-mono text-xs font-black sm:text-sm ${
                  combo >= 6
                    ? 'border-[#38bdf8] bg-[#0c4a6e]/70 text-[#7dd3fc]'
                    : combo >= 3
                    ? 'border-[#ffd46b] bg-[#78350f]/70 text-[#ffd46b]'
                    : 'wb-row-box text-[#d6bfa3]'
                }`}
              >
                🔥 x{combo}
                {comboMult > 1 ? ` (×${comboMult})` : ''}
              </span>

              {/* Score */}
              <span
                data-testid="endless-score"
                className="wb-row-highlight px-3 py-1 font-mono text-xs font-black text-[#fff3de] tabular-nums sm:text-sm"
              >
                {formatInt(score, locale)} điểm
              </span>
            </div>
          </header>

          {/* Main Tower Battle Board */}
          <div className="wb-wood-board p-4 sm:p-6">
            <SurvivalTowerCanvas
              mode="playing"
              wave={wave}
              hearts={hearts}
              maxHearts={MAX_HEARTS}
              combo={combo}
              dangerProgress={dangerProgress}
              targetBadge={meta.ageGroup === 0 ? '🔊 Nghe & Chạm' : question.target.emoji}
              hitSeq={hitSeq}
              damageSeq={damageSeq}
            />

            {/* Countdown Danger Bar */}
            <div className="mt-3">
              <div className="mb-1 flex items-center justify-between text-[11px] font-bold text-[#d6bfa3]">
                <span>{AGE_GROUP_LABELS[meta.ageGroup]}</span>
                <span className="font-mono tabular-nums">
                  {(remainingMs / 1000).toFixed(1)}s
                </span>
              </div>
              <div className="wb-track">
                <div
                  className="h-full transition-all duration-100"
                  style={{
                    width: `${Math.max(0, Math.min(100, (remainingMs / question.durationMs) * 100))}%`,
                    background:
                      dangerProgress > 0.72
                        ? '#f43f5e'
                        : combo >= 6
                        ? '#38bdf8'
                        : '#f59e0b',
                  }}
                />
              </div>
            </div>

            {/* Feedback Banner */}
            {feedback && (
              <div
                role="status"
                data-testid="endless-feedback"
                data-kind={feedback.kind}
                className={`mt-3 rounded-lg border-2 px-3.5 py-2 text-center text-sm font-black ${
                  feedback.kind === 'hit'
                    ? 'border-[#34d399] bg-[#064e3b]/80 text-[#a7f3d0]'
                    : 'border-[#fb7185] bg-[#881337]/80 text-[#fecdd3]'
                }`}
              >
                {feedback.text}
              </div>
            )}

            {/* Age-Adaptive Interaction Panel */}
            <div className="mt-4">
              {meta.ageGroup === 0 ? (
                /* 0–3 tuổi: Listen & Tap 1 of 2 visual cards */
                <div data-testid="endless-mode-age-0" className="space-y-4">
                  <div className="wb-row-box flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-[#ffd46b]">
                        Nghe từ tiếng Anh & chạm đúng hình
                      </p>
                      <p className="mt-0.5 text-lg font-black text-[#fff3de]">
                        &ldquo;{question.target.word}&rdquo;
                      </p>
                    </div>
                    <button
                      type="button"
                      data-testid="endless-speak-btn"
                      onClick={() => speakTarget(question.target.word, 0)}
                      className="wb-btn wb-btn-cta inline-flex items-center gap-1.5 px-4 py-2 text-sm"
                    >
                      <Volume2 className="h-4 w-4" />
                      <span>Nghe lại</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3 sm:gap-4">
                    {question.choices.map((choice, idx) => {
                      const showImg = Boolean(choice.slug && !failedSlugs[choice.slug]);
                      return (
                        <button
                          key={choice.id}
                          type="button"
                          data-testid={`endless-choice-${idx}`}
                          data-word={choice.word}
                          disabled={feedback !== null}
                          onClick={() => handleChoiceSelect(choice)}
                          className="wb-btn flex flex-col items-center justify-center gap-2 p-4 text-center sm:p-6"
                        >
                          {showImg && choice.slug ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={`/kids/${choice.slug}.png`}
                              alt={choice.vi}
                              onError={() =>
                                setFailedSlugs((prev) => ({ ...prev, [choice.slug!]: true }))
                              }
                              className="h-20 w-20 rounded-xl border-2 border-[#1c1008] bg-[#2a180d] object-contain p-1 sm:h-24 sm:w-24"
                            />
                          ) : (
                            <span aria-hidden className="text-5xl sm:text-6xl">
                              {choice.emoji}
                            </span>
                          )}
                          <span className="text-base font-black text-[#fff3de] sm:text-lg">
                            {choice.vi}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : meta.ageGroup === 1 ? (
                /* 4–6 tuổi: Choose 1 of 3 English words by meaning/visual */
                <div data-testid="endless-mode-age-1" className="space-y-4">
                  <div className="wb-row-box flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
                    <div className="flex items-center gap-3">
                      <span aria-hidden className="text-4xl">
                        {question.target.emoji}
                      </span>
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-[#ffd46b]">
                          Chọn từ tiếng Anh đúng
                        </p>
                        <p className="mt-0.5 text-xl font-black text-[#fff3de]">
                          {question.target.vi}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      data-testid="endless-speak-btn"
                      onClick={() => speakTarget(question.target.word, 1)}
                      className="wb-btn inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm"
                    >
                      <Volume2 className="h-4 w-4" />
                      <span>Nghe gợi ý</span>
                    </button>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-3">
                    {question.choices.map((choice, idx) => (
                      <button
                        key={choice.id}
                        type="button"
                        data-testid={`endless-choice-${idx}`}
                        data-word={choice.word}
                        disabled={feedback !== null}
                        onClick={() => handleChoiceSelect(choice)}
                        className="wb-btn px-4 py-4 text-center text-lg font-black text-[#fff3de]"
                      >
                        {choice.word}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                /* 7–10 tuổi: Type the English word directly */
                <form
                  data-testid="endless-mode-age-2"
                  onSubmit={handleTypingSubmit}
                  className="space-y-4"
                >
                  <div className="wb-row-box flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-[#ffd46b]">
                        Gõ từ tiếng Anh để bắn hạ thiên thạch
                      </p>
                      <p
                        data-testid="endless-prompt-vi"
                        className="mt-1 text-xl font-black text-[#fff3de] sm:text-2xl"
                      >
                        {question.target.vi}
                      </p>
                      <p className="mt-1 font-mono text-xs font-bold text-[#d6bfa3]">
                        {question.target.word.length} chữ cái
                        {usedHint
                          ? ` · Gợi ý: "${question.target.word.slice(0, 2)}..."`
                          : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        data-testid="endless-speak-btn"
                        onClick={() => speakTarget(question.target.word, 2)}
                        className="wb-btn inline-flex items-center gap-1.5 px-3 py-2 text-xs"
                      >
                        <Volume2 className="h-4 w-4" />
                        <span>Nghe</span>
                      </button>
                      <button
                        type="button"
                        data-testid="endless-hint-btn"
                        disabled={usedHint || feedback !== null}
                        onClick={() => setUsedHint(true)}
                        className="wb-btn inline-flex items-center gap-1.5 px-3 py-2 text-xs disabled:opacity-50"
                      >
                        <Lightbulb className="h-4 w-4 text-[#ffd46b]" />
                        <span>Gợi ý</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2.5 sm:flex-row">
                    <input
                      ref={inputRef}
                      type="text"
                      autoComplete="off"
                      spellCheck={false}
                      data-testid="endless-type-input"
                      aria-label="Nhập từ tiếng Anh"
                      value={typed}
                      disabled={feedback !== null}
                      onChange={(e) => setTyped(e.target.value)}
                      placeholder="Gõ từ tiếng Anh rồi nhấn Enter..."
                      className="flex-1 rounded-xl border-[3px] border-[#1c1008] bg-[#25150b] px-4 py-3 font-mono text-base font-bold text-[#fff3de] placeholder-[#9c826b] focus:border-[#ffd46b] focus:outline-none"
                    />
                    <button
                      type="submit"
                      data-testid="endless-submit-btn"
                      disabled={feedback !== null || !typed.trim()}
                      className="wb-btn wb-btn-cta inline-flex items-center justify-center gap-1.5 px-6 py-3 text-sm sm:text-base disabled:opacity-50"
                    >
                      <Zap className="h-4 w-4" />
                      <span>Bắn tia</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ─── GAME OVER SUMMARY PHASE ───
  if (phase === 'gameover' && summary) {
    const totalAnswered = summary.correctCount + summary.wrongCount;
    const accuracy =
      totalAnswered > 0 ? Math.round((summary.correctCount / totalAnswered) * 100) : 0;
    const unlockedBadgeObjects = SURVIVAL_BADGES.filter((b) =>
      summary.newlyUnlockedBadges.includes(b.id)
    );

    return (
      <div
        data-testid="endless-gameover"
        className="wb-root min-h-[calc(100vh-4rem)] rounded-[24px] px-3 py-4 sm:px-6 sm:py-6"
      >
        <div className="mx-auto max-w-[760px]">
          <div className="wb-wood-board space-y-5 p-5 sm:p-7">
            <div className="text-center">
              <p className="font-mono text-xs font-extrabold uppercase tracking-[0.16em] text-[#ffd46b]">
                Tháp Sinh Tồn Pixel · Tổng Kết
              </p>
              <h2 className="mt-1 text-2xl font-black text-[#fff3de] sm:text-3xl">
                🏰 Tường thành đã hết tim!
              </h2>
              {summary.isNewBest && summary.score > 0 && (
                <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#ffd46b] px-3 py-1 text-xs font-black text-[#1c1008]">
                  <Sparkles className="h-3.5 w-3.5" />
                  Kỷ lục cá nhân mới!
                </span>
              )}
            </div>

            <SurvivalTowerCanvas
              mode="gameover"
              wave={Math.max(1, summary.waveReached)}
              hearts={0}
              maxHearts={MAX_HEARTS}
              combo={0}
            />

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="wb-row-highlight p-3 text-center">
                <p className="text-[11px] font-bold text-[#d6bfa3]">Điểm số</p>
                <p
                  data-testid="endless-summary-score"
                  className="mt-1 font-mono text-xl font-black text-[#ffd46b] tabular-nums"
                >
                  {formatInt(summary.score, locale)}
                </p>
              </div>
              <div className="wb-row-box p-3 text-center">
                <p className="text-[11px] font-bold text-[#d6bfa3]">Tầng vượt qua</p>
                <p
                  data-testid="endless-summary-wave"
                  className="mt-1 font-mono text-xl font-black text-[#fff3de] tabular-nums"
                >
                  {summary.waveReached}
                </p>
              </div>
              <div className="wb-row-box p-3 text-center">
                <p className="text-[11px] font-bold text-[#d6bfa3]">Chuỗi cao nhất</p>
                <p className="mt-1 font-mono text-xl font-black text-[#fff3de] tabular-nums">
                  🔥 x{summary.maxCombo}
                </p>
              </div>
              <div className="wb-row-box p-3 text-center">
                <p className="text-[11px] font-bold text-[#d6bfa3]">Chính xác</p>
                <p className="mt-1 font-mono text-xl font-black text-[#fff3de] tabular-nums">
                  {accuracy}%
                </p>
              </div>
            </div>

            {unlockedBadgeObjects.length > 0 && (
              <div
                data-testid="endless-new-badges"
                className="wb-row-highlight space-y-2 p-4"
              >
                <p className="text-xs font-black uppercase tracking-wider text-[#ffd46b]">
                  🏅 Huy hiệu mới mở khóa
                </p>
                <div className="flex flex-wrap gap-2">
                  {unlockedBadgeObjects.map((badge) => (
                    <span
                      key={badge.id}
                      className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#1c1008] bg-[#2a180d] px-3 py-1.5 text-xs font-extrabold text-[#fff3de]"
                    >
                      <span>{badge.icon}</span>
                      <span>{badge.title}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                data-testid="endless-replay-btn"
                onClick={startGame}
                className="wb-btn wb-btn-cta inline-flex items-center gap-2 px-6 py-3 text-sm sm:text-base"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Chơi lại</span>
              </button>
              <button
                type="button"
                data-testid="endless-lobby-btn"
                onClick={returnToLobby}
                className="wb-btn px-6 py-3 text-sm sm:text-base"
              >
                Về Sảnh Đấu
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ─── PIXEL ARENA SHELL (LOBBY / RANK / BADGES / SETTINGS) ───
  return (
    <PixelArenaShell
      arenaId="endless"
      title="Tháp Sinh Tồn Pixel"
      subtitle="Thủ thành từ vựng theo từng tầng Wave"
      badgeLetter="S"
      accentColor="#f59e0b"
      activeTab={activeTab}
      onTabChange={setActiveTab}
      ageGroup={meta.ageGroup}
      onAgeChange={handleAgeChange}
      onExit={onExit}
      settingsExtra={
        <div className="wb-row-box p-4 text-xs font-semibold leading-relaxed text-[#d6bfa3]">
          <p className="font-black text-[#fff3de]">Cơ chế tốc độ Tháp Sinh Tồn:</p>
          <p className="mt-1">
            Mỗi tầng Wave hoàn thành sẽ tăng nhẹ tốc độ rơi của thiên thạch. Nhóm 0–3 tuổi ưu tiên
            nghe & chạm hình, 4–6 tuổi chọn 1/3 từ, và 7–10 tuổi gõ chính tả trực tiếp.
          </p>
        </div>
      }
    >
      {activeTab === 'lobby' && (
        <div data-testid="endless-lobby" className="space-y-5">
          <SurvivalTowerCanvas
            mode="lobby"
            wave={Math.max(1, meta.bestMetric)}
            hearts={MAX_HEARTS}
            maxHearts={MAX_HEARTS}
            combo={0}
          />

          {/* Personal Records Strip */}
          <div className="grid grid-cols-3 gap-3">
            <div className="wb-row-highlight p-3 text-center">
              <p className="text-[11px] font-bold text-[#d6bfa3]">Kỷ lục điểm</p>
              <p
                data-testid="endless-best-score"
                className="mt-1 font-mono text-lg font-black text-[#ffd46b] tabular-nums sm:text-xl"
              >
                {formatInt(meta.bestScore, locale)}
              </p>
            </div>
            <div className="wb-row-box p-3 text-center">
              <p className="text-[11px] font-bold text-[#d6bfa3]">Tầng cao nhất</p>
              <p
                data-testid="endless-best-wave"
                className="mt-1 font-mono text-lg font-black text-[#fff3de] tabular-nums sm:text-xl"
              >
                Tầng {meta.bestMetric}
              </p>
            </div>
            <div className="wb-row-box p-3 text-center">
              <p className="text-[11px] font-bold text-[#d6bfa3]">Số lượt đấu</p>
              <p className="mt-1 font-mono text-lg font-black text-[#fff3de] tabular-nums sm:text-xl">
                {meta.plays}
              </p>
            </div>
          </div>

          {/* Age-Adapted Rules Card */}
          <div className="wb-row-box space-y-3 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                data-testid="endless-lobby-age-badge"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#ffd46b] px-3 py-1 text-xs font-black text-[#1c1008]"
              >
                {activeRule.badge}
              </span>
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className="text-xs font-bold text-[#ffd46b] underline-offset-2 hover:underline"
              >
                Đổi nhóm tuổi
              </button>
            </div>

            <h2 className="text-lg font-black text-[#fff3de] sm:text-xl">{activeRule.headline}</h2>
            <p className="text-xs font-medium text-[#d6bfa3] sm:text-sm">{activeRule.summary}</p>

            <ul className="space-y-1.5 pt-1 text-xs font-semibold text-[#f3e4cf] sm:text-sm">
              {activeRule.bullets.map((line) => (
                <li key={line} className="flex items-start gap-2">
                  <Flame className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#f59e0b]" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Primary Start CTA */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="text-xs font-semibold text-[#d6bfa3]">
              Kho từ sẵn sàng: <strong className="text-[#fff3de]">{activePool.length} từ</strong> ·
              Tự động đồng bộ SRS 3 mức
            </p>
            <button
              type="button"
              data-testid="endless-start-btn"
              onClick={startGame}
              className="wb-btn wb-btn-cta px-6 py-3 text-sm sm:text-base"
            >
              Bắt đầu leo tháp →
            </button>
          </div>
        </div>
      )}

      {activeTab === 'rank' && (
        <PixelArenaLeaderboard
          arenaId="endless"
          arenaTitle="Tháp Sinh Tồn Pixel"
          userScore={meta.bestScore}
          metricLabel="Tầng"
          onPlayNow={startGame}
        />
      )}

      {activeTab === 'badges' && (
        <div data-testid="endless-badges-panel" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-mono text-xs font-extrabold uppercase tracking-[0.14em] text-[#ffd46b]">
                Bộ Sưu Tập Thủ Thành
              </p>
              <h2 className="mt-1 text-xl font-black text-[#fff3de]">
                Huy hiệu Tháp Sinh Tồn ({meta.unlockedBadges.length}/{SURVIVAL_BADGES.length})
              </h2>
            </div>
            <span className="wb-row-box inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-black text-[#ffd46b]">
              <Shield className="h-4 w-4" />
              Kỷ lục: Tầng {meta.bestMetric}
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {SURVIVAL_BADGES.map((badge) => {
              const unlocked = meta.unlockedBadges.includes(badge.id);
              return (
                <div
                  key={badge.id}
                  data-testid={`endless-badge-${badge.id}`}
                  data-unlocked={unlocked ? 'true' : 'false'}
                  className={`flex items-start gap-3.5 p-4 ${
                    unlocked ? 'wb-row-highlight' : 'wb-row-box opacity-75'
                  }`}
                >
                  <div
                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 text-2xl ${
                      unlocked
                        ? 'border-[#ffd46b] bg-[#2a180d]'
                        : 'border-[#1c1008] bg-[#1e120a] grayscale'
                    }`}
                  >
                    <span aria-hidden>{badge.icon}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-black text-[#fff3de] sm:text-base">
                        {badge.title}
                      </h3>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${
                          unlocked
                            ? 'bg-[#ffd46b] text-[#1c1008]'
                            : 'bg-[#2a180d] text-[#d6bfa3]'
                        }`}
                      >
                        {unlocked ? 'Đã mở khóa' : `Mốc Tầng ${badge.wave}`}
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-medium leading-relaxed text-[#d6bfa3]">
                      {badge.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </PixelArenaShell>
  );
};

export default EndlessGame;
