'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameProps } from '@/games/types';
import type { VocabWord } from '@/types/vocab';
import { KIDS_TOPICS, type KidsWord } from '@/data/kidsData';
import { useLocale } from '@/i18n/LocaleProvider';
import { formatInt } from '@/lib/core/format';
import { buildOptions, prioritizeWords } from '@/lib/learning/questions';
import { shuffle } from '@/lib/core/rng';
import { StorageService } from '@/services/storageService';
import { soundService } from '@/services/soundService';
import {
  AGE_GROUP_LABELS,
  loadArenaMeta,
  recordArenaRun,
  saveArenaAgeGroup,
  type PixelArenaAgeGroup,
  type PixelArenaMeta,
} from '@/lib/games/pixelArenaMeta';
import { PixelArenaShell, type PixelArenaTab } from '@/components/games/pixelarena/PixelArenaShell';
import { PixelArenaLeaderboard } from '@/components/games/pixelarena/PixelArenaLeaderboard';
import { LanePixelCanvas, type LaneCharacterId } from '@/components/games/pixelarena/LanePixelCanvas';
import { TavernBoard } from '@/components/games/weeklyboss/TavernFrame';
import {
  ArrowLeft,
  Award,
  Check,
  ChevronLeft,
  ChevronRight,
  Flame,
  Gauge,
  Heart,
  HelpCircle,
  Lock,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';

const MAX_LIVES = 3;
const TICK_MS = 50;
const RESULT_PAUSE_MS = 650;

interface CharacterDef {
  id: LaneCharacterId;
  name: string;
  emoji: string;
  tagline: string;
}

const CHARACTERS: readonly CharacterDef[] = [
  { id: 'fox', name: 'Cáo Tia Chớp', emoji: '🦊', tagline: 'Bứt tốc cực nhanh' },
  { id: 'knight', name: 'Hiệp Sĩ Gỗ', emoji: '🛡️', tagline: 'Vững vàng qua cổng' },
  { id: 'dragon', name: 'Rồng Nhí', emoji: '🐉', tagline: 'Rực lửa chuỗi Combo' },
];

interface BadgeDef {
  id: string;
  title: string;
  desc: string;
  icon: string;
  targetText: string;
}

const LANE_BADGES: readonly BadgeDef[] = [
  {
    id: 'lane-500m',
    title: 'Tay Đua 500m',
    desc: 'Chạy đạt mốc 500m trong một lượt đua.',
    icon: '🥉',
    targetText: '500m',
  },
  {
    id: 'lane-1500m',
    title: 'Tay Đua 1.500m',
    desc: 'Vượt mốc 1.500m trên Đường Đua Pixel.',
    icon: '🥈',
    targetText: '1.500m',
  },
  {
    id: 'lane-3000m',
    title: 'Tay Đua 3.000m',
    desc: 'Bứt phá mốc 3.000m tốc độ cao.',
    icon: '🥇',
    targetText: '3.000m',
  },
  {
    id: 'lane-champion',
    title: 'Vô Địch',
    desc: 'Hoàn thành trọn vẹn đường đua không mất tim nào.',
    icon: '👑',
    targetText: '3/3 Tim',
  },
];

interface RaceOption {
  id: string;
  word: string;
  meaning: string;
  emoji?: string;
  slug?: string;
}

interface RaceGate {
  wordId: string;
  word: string;
  meaning: string;
  emoji?: string;
  slug?: string;
  promptMode: 'kids-audio' | 'meaning' | 'listen';
  options: RaceOption[];
  correctLane: number;
}

interface RaceSummary {
  score: number;
  distanceM: number;
  correct: number;
  total: number;
  livesLeft: number;
  bestCombo: number;
  isVictory: boolean;
  isNewBest: boolean;
  newlyUnlockedBadges: string[];
  srs: { self: number; assisted: number; wrong: number };
}

const ALL_KIDS_WORDS: KidsWord[] = KIDS_TOPICS.flatMap((topic) => topic.words);
const KIDS_BY_WORD = new Map<string, KidsWord>(
  ALL_KIDS_WORDS.map((kw) => [kw.word.trim().toLowerCase(), kw])
);

function fallbackEmojiForWord(word: VocabWord): string {
  const matched = KIDS_BY_WORD.get(word.word.trim().toLowerCase());
  if (matched) return matched.emoji;
  const topic = (word.topicId || '').toLowerCase();
  if (topic.includes('animal') || topic.includes('pet')) return '🐾';
  if (topic.includes('food') || topic.includes('fruit') || topic.includes('drink')) return '🍎';
  if (topic.includes('school') || topic.includes('study')) return '📚';
  if (topic.includes('nature') || topic.includes('weather')) return '🌿';
  if (topic.includes('travel') || topic.includes('transport')) return '🚀';
  if (topic.includes('family') || topic.includes('home')) return '🏡';
  return '✨';
}

function buildRaceGates(
  ageGroup: PixelArenaAgeGroup,
  words: readonly VocabWord[],
  stats: GameProps['stats'],
  getMeaning: (w: VocabWord) => string
): RaceGate[] {
  // Nhóm 0–3 tuổi: 2 làn rộng từ KIDS_TOPICS (hình + nghe từ)
  if (ageGroup === 0) {
    const pool = shuffle([...ALL_KIDS_WORDS]);
    const picked = pool.slice(0, Math.min(10, pool.length));
    return picked.map((target) => {
      const distractors = shuffle(pool.filter((w) => w.id !== target.id)).slice(0, 1);
      const rawOpts: RaceOption[] = [
        { id: target.id, word: target.word, meaning: target.vi, emoji: target.emoji, slug: target.slug },
        ...distractors.map((d) => ({
          id: d.id,
          word: d.word,
          meaning: d.vi,
          emoji: d.emoji,
          slug: d.slug,
        })),
      ];
      const shuffled = shuffle(rawOpts);
      return {
        wordId: target.id,
        word: target.word,
        meaning: target.vi,
        emoji: target.emoji,
        slug: target.slug,
        promptMode: 'kids-audio',
        options: shuffled,
        correctLane: shuffled.findIndex((o) => o.id === target.id),
      };
    });
  }

  // Nhóm 4–6 tuổi & 7–10 tuổi: 3 làn
  const laneCount = 3;
  const maxGates = ageGroup === 1 ? 12 : 15;

  if (words.length < 3) {
    // Fallback an toàn bằng KIDS_TOPICS khi danh sách từ quá ít
    const pool = shuffle([...ALL_KIDS_WORDS]);
    const picked = pool.slice(0, Math.min(maxGates, pool.length));
    return picked.map((target, idx) => {
      const distractors = shuffle(pool.filter((w) => w.id !== target.id)).slice(0, laneCount - 1);
      const rawOpts: RaceOption[] = [
        { id: target.id, word: target.word, meaning: target.vi, emoji: target.emoji, slug: target.slug },
        ...distractors.map((d) => ({
          id: d.id,
          word: d.word,
          meaning: d.vi,
          emoji: d.emoji,
          slug: d.slug,
        })),
      ];
      const shuffled = shuffle(rawOpts);
      return {
        wordId: target.id,
        word: target.word,
        meaning: target.vi,
        emoji: target.emoji,
        slug: target.slug,
        promptMode: ageGroup === 2 && idx % 2 === 1 ? 'listen' : 'meaning',
        options: shuffled,
        correctLane: shuffled.findIndex((o) => o.id === target.id),
      };
    });
  }

  const prioritized = prioritizeWords(words, stats).slice(0, maxGates);
  const gates: RaceGate[] = [];

  prioritized.forEach((word, idx) => {
    const opts = buildOptions(word, words, laneCount);
    if (opts.length < 2) return;
    const shuffled = shuffle(opts);
    const mappedOpts: RaceOption[] = shuffled.map((o) => {
      const kw = KIDS_BY_WORD.get(o.word.trim().toLowerCase());
      return {
        id: o.id,
        word: o.word,
        meaning: getMeaning(o),
        emoji: kw?.emoji ?? fallbackEmojiForWord(o),
        slug: kw?.slug,
      };
    });
    const kwTarget = KIDS_BY_WORD.get(word.word.trim().toLowerCase());
    gates.push({
      wordId: word.id,
      word: word.word,
      meaning: getMeaning(word),
      emoji: kwTarget?.emoji ?? fallbackEmojiForWord(word),
      slug: kwTarget?.slug,
      promptMode: ageGroup === 2 && idx % 2 === 1 ? 'listen' : 'meaning',
      options: mappedOpts,
      correctLane: mappedOpts.findIndex((o) => o.id === word.id),
    });
  });

  return gates;
}

function computeGateTravelMs(ageGroup: PixelArenaAgeGroup, gateIndex: number, combo: number): number {
  if (ageGroup === 0) return 9000;
  if (ageGroup === 1) return Math.max(4800, 7200 - gateIndex * 160);
  // 7–10 tuổi: tăng tốc theo cả cổng và chuỗi Combo
  return Math.max(2600, 6200 - gateIndex * 180 - combo * 260);
}

function evaluateUnlockedBadges(distanceM: number, livesLeft: number, correct: number, total: number): string[] {
  const ids: string[] = [];
  if (distanceM >= 500) ids.push('lane-500m');
  if (distanceM >= 1500) ids.push('lane-1500m');
  if (distanceM >= 3000) ids.push('lane-3000m');
  if (total > 0 && livesLeft === MAX_LIVES && correct >= total) {
    ids.push('lane-champion');
  }
  return ids;
}

const KidsVisualThumb: React.FC<{ slug?: string; emoji?: string; size?: 'md' | 'lg' }> = ({
  slug,
  emoji = '✨',
  size = 'md',
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const boxClass = size === 'lg' ? 'h-16 w-16 text-4xl' : 'h-11 w-11 text-2xl';

  if (slug && !imgFailed) {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-lg border-2 border-[#1c1008] bg-[#fff7e6] ${boxClass}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`/kids/${slug}.png`}
          alt=""
          className="h-full w-full object-contain p-1"
          onError={() => setImgFailed(true)}
        />
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-lg border-2 border-[#1c1008] bg-[#2a180d] ${boxClass}`}
    >
      {emoji}
    </span>
  );
};

const LaneRunnerGame: React.FC<GameProps> = ({
  words,
  stats,
  paused = false,
  onStatsUpdate,
  onExit,
}) => {
  const { locale, meaning } = useLocale();
  const [meta, setMeta] = useState<PixelArenaMeta>(() => loadArenaMeta('lane-runner'));
  const [activeTab, setActiveTab] = useState<PixelArenaTab>('lobby');
  const [mode, setMode] = useState<'shell' | 'playing' | 'result'>('shell');
  const [character, setCharacter] = useState<LaneCharacterId>('fox');
  const [soundOn, setSoundOn] = useState<boolean>(() => soundService.isSoundEnabled());

  // Trạng thái màn đua
  const [gates, setGates] = useState<RaceGate[]>([]);
  const [gateIdx, setGateIdx] = useState(0);
  const [selectedLane, setSelectedLane] = useState(1);
  const [gateProgress, setGateProgress] = useState(0);
  const [lives, setLives] = useState(MAX_LIVES);
  const [score, setScore] = useState(0);
  const [distanceM, setDistanceM] = useState(0);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [phase, setPhase] = useState<'approach' | 'feedback'>('approach');
  const [feedback, setFeedback] = useState<'ok' | 'bad' | null>(null);
  const [pickedLane, setPickedLane] = useState<number | null>(null);
  const [usedHint, setUsedHint] = useState(false);
  const [summary, setSummary] = useState<RaceSummary | null>(null);

  const ageGroup = meta.ageGroup;
  const laneCount: 2 | 3 = ageGroup === 0 ? 2 : 3;

  // Refs đồng bộ cho timer & phím tắt không bị stale closure
  const onStatsUpdateRef = useRef(onStatsUpdate);
  const pausedRef = useRef(paused);
  const srsCountsRef = useRef({ self: 0, assisted: 0, wrong: 0 });
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resolvingRef = useRef(false);

  const raceStateRef = useRef({
    gates,
    gateIdx,
    selectedLane,
    gateProgress,
    lives,
    score,
    distanceM,
    combo,
    bestCombo,
    correctCount,
    phase,
    usedHint,
    ageGroup,
    laneCount,
  });

  useEffect(() => {
    onStatsUpdateRef.current = onStatsUpdate;
    pausedRef.current = paused;
  });

  useEffect(() => {
    raceStateRef.current = {
      gates,
      gateIdx,
      selectedLane,
      gateProgress,
      lives,
      score,
      distanceM,
      combo,
      bestCombo,
      correctCount,
      phase,
      usedHint,
      ageGroup,
      laneCount,
    };
  }, [
    gates,
    gateIdx,
    selectedLane,
    gateProgress,
    lives,
    score,
    distanceM,
    combo,
    bestCombo,
    correctCount,
    phase,
    usedHint,
    ageGroup,
    laneCount,
  ]);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    };
  }, []);

  const handleAgeChange = useCallback((nextAge: PixelArenaAgeGroup) => {
    const updated = saveArenaAgeGroup('lane-runner', nextAge);
    setMeta(updated);
  }, []);

  const toggleSound = useCallback(() => {
    const next = !soundOn;
    setSoundOn(next);
    soundService.setSoundEnabled(next);
  }, [soundOn]);

  const finishRace = useCallback(
    (finalScore: number, finalDistance: number, finalCorrect: number, finalTotal: number, finalLives: number, finalBestCombo: number) => {
      if (feedbackTimerRef.current) {
        clearTimeout(feedbackTimerRef.current);
        feedbackTimerRef.current = null;
      }
      const unlocked = evaluateUnlockedBadges(finalDistance, finalLives, finalCorrect, finalTotal);
      const res = recordArenaRun({
        arenaId: 'lane-runner',
        score: finalScore,
        metricValue: finalDistance,
        badgeIdsUnlocked: unlocked,
      });
      setMeta(res.meta);
      setSummary({
        score: finalScore,
        distanceM: finalDistance,
        correct: finalCorrect,
        total: finalTotal,
        livesLeft: finalLives,
        bestCombo: finalBestCombo,
        isVictory: finalLives > 0,
        isNewBest: res.isNewBest,
        newlyUnlockedBadges: res.newlyUnlockedBadges,
        srs: { ...srsCountsRef.current },
      });
      setMode('result');
    },
    []
  );

  const startRace = useCallback(() => {
    if (feedbackTimerRef.current) {
      clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = null;
    }
    const built = buildRaceGates(ageGroup, words, stats, meaning);
    const startLane = ageGroup === 0 ? 0 : 1;
    srsCountsRef.current = { self: 0, assisted: 0, wrong: 0 };
    resolvingRef.current = false;

    setGates(built);
    setGateIdx(0);
    setSelectedLane(startLane);
    setGateProgress(0);
    setLives(MAX_LIVES);
    setScore(0);
    setDistanceM(0);
    setCombo(0);
    setBestCombo(0);
    setCorrectCount(0);
    setPhase('approach');
    setFeedback(null);
    setPickedLane(null);
    setUsedHint(false);
    setSummary(null);
    setMode('playing');
  }, [ageGroup, words, stats, meaning]);

  const currentGate = gates[gateIdx] ?? null;

  // Tự động đọc phát âm ở nhóm 0–3 tuổi hoặc câu nghe ẩn chữ (7–10 tuổi)
  useEffect(() => {
    if (mode !== 'playing' || paused || phase !== 'approach' || !currentGate) return;
    if (currentGate.promptMode === 'kids-audio' || currentGate.promptMode === 'listen') {
      soundService.speakWord(currentGate.word);
    }
  }, [mode, paused, phase, gateIdx, currentGate]);

  const resolveCurrentGate = useCallback(
    (laneIndex: number, isQuickLock: boolean) => {
      if (resolvingRef.current || pausedRef.current) return;
      const st = raceStateRef.current;
      if (st.phase !== 'approach') return;
      const gate = st.gates[st.gateIdx];
      if (!gate) return;

      resolvingRef.current = true;
      const clamped = Math.max(0, Math.min(st.laneCount - 1, laneIndex));
      const isCorrect = clamped === gate.correctLane;
      setSelectedLane(clamped);
      setPickedLane(clamped);
      setPhase('feedback');
      setFeedback(isCorrect ? 'ok' : 'bad');

      let nextScore = st.score;
      let nextDistance = st.distanceM;
      let nextLives = st.lives;
      let nextCombo = st.combo;
      let nextBestCombo = st.bestCombo;
      let nextCorrect = st.correctCount;

      if (isCorrect) {
        nextCombo = st.combo + 1;
        nextBestCombo = Math.max(st.bestCombo, nextCombo);
        nextCorrect = st.correctCount + 1;
        const speedBonus = isQuickLock && st.gateProgress < 0.7 ? 35 : 0;
        const basePoints = 100 + Math.min(nextCombo, 10) * 15 + speedBonus;
        const earnedPoints = st.usedHint ? Math.max(50, Math.round(basePoints * 0.6)) : basePoints;
        const gainedMeters = 220 + Math.min(nextCombo, 10) * 35 + (speedBonus > 0 ? 40 : 0);

        nextScore = st.score + earnedPoints;
        nextDistance = st.distanceM + gainedMeters;

        const grade = st.usedHint ? 'assisted' : 'self';
        srsCountsRef.current[grade] += 1;
        onStatsUpdateRef.current(StorageService.recordBossWordOutcome(gate.wordId, grade));

        soundService.playBossCorrectSound(nextCombo);
        if (nextCombo === 3 || nextCombo === 5 || nextCombo === 8) {
          soundService.playBossStreakFanfare(nextCombo);
        }
      } else {
        nextCombo = 0;
        nextLives = Math.max(0, st.lives - 1);
        nextDistance = st.distanceM + 40;
        srsCountsRef.current.wrong += 1;
        onStatsUpdateRef.current(StorageService.recordBossWordOutcome(gate.wordId, 'wrong'));
        soundService.playBossWrongSound(true);
      }

      setScore(nextScore);
      setDistanceM(nextDistance);
      setLives(nextLives);
      setCombo(nextCombo);
      setBestCombo(nextBestCombo);
      setCorrectCount(nextCorrect);

      feedbackTimerRef.current = setTimeout(() => {
        feedbackTimerRef.current = null;
        resolvingRef.current = false;
        const reachedEnd = nextLives <= 0 || st.gateIdx + 1 >= st.gates.length;
        if (reachedEnd) {
          finishRace(nextScore, nextDistance, nextCorrect, st.gates.length, nextLives, nextBestCombo);
          return;
        }
        setGateIdx(st.gateIdx + 1);
        setGateProgress(0);
        setPhase('approach');
        setFeedback(null);
        setPickedLane(null);
        setUsedHint(false);
      }, RESULT_PAUSE_MS);
    },
    [finishRace]
  );

  // Vòng lặp tiến độ cổng lao tới & tăng quãng đường chạy liên tục
  useEffect(() => {
    if (mode !== 'playing' || paused || phase !== 'approach') return;
    const id = setInterval(() => {
      if (pausedRef.current || resolvingRef.current) return;
      const st = raceStateRef.current;
      if (st.phase !== 'approach') return;
      const travelMs = computeGateTravelMs(st.ageGroup, st.gateIdx, st.combo);
      const nextP = st.gateProgress + TICK_MS / travelMs;
      const distStep = st.ageGroup === 0 ? 1 : st.ageGroup === 1 ? 2 : 2 + Math.min(3, Math.floor(st.combo / 2));

      if (nextP >= 1) {
        setGateProgress(1);
        resolveCurrentGate(st.selectedLane, false);
      } else {
        setGateProgress(nextP);
        setDistanceM((d) => d + distStep);
      }
    }, TICK_MS);

    return () => clearInterval(id);
  }, [mode, paused, phase, resolveCurrentGate]);

  // Phím tắt: ArrowLeft / ArrowRight chuyển làn, Enter / Space chốt nhanh
  useEffect(() => {
    if (mode !== 'playing') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (pausedRef.current) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const st = raceStateRef.current;
      if (st.phase !== 'approach') return;
      const key = e.key.toLowerCase();

      if (e.key === 'ArrowLeft' || key === 'a') {
        e.preventDefault();
        setSelectedLane((prev) => Math.max(0, prev - 1));
      } else if (e.key === 'ArrowRight' || key === 'd') {
        e.preventDefault();
        setSelectedLane((prev) => Math.min(st.laneCount - 1, prev + 1));
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        resolveCurrentGate(st.selectedLane, true);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, resolveCurrentGate]);

  const speedMultiplier = useMemo(() => {
    if (ageGroup === 0) return 0.75;
    if (ageGroup === 1) return 1.05;
    return 1.2 + Math.min(combo, 8) * 0.12;
  }, [ageGroup, combo]);

  const headerSoundToggle = (
    <button
      type="button"
      onClick={toggleSound}
      aria-label={soundOn ? 'Tắt âm thanh' : 'Bật âm thanh'}
      className="wb-btn inline-flex items-center justify-center px-2.5 py-1.5 text-xs"
    >
      {soundOn ? <Volume2 className="h-4 w-4 text-[#ffd46b]" /> : <VolumeX className="h-4 w-4 text-[#d6bfa3]" />}
    </button>
  );

  // ==================== CHẾ ĐỘ MÀN CHƠI (GAMEPLAY) ====================
  if (mode === 'playing') {
    const gateLabels = currentGate ? currentGate.options.map((o) => o.word) : [];
    const remainingPct = Math.max(0, Math.min(100, Math.round((1 - gateProgress) * 100)));

    return (
      <div
        data-testid="lane-playing-view"
        data-age-group={ageGroup}
        data-lanes={laneCount}
        className="wb-root min-h-[calc(100vh-4rem)] rounded-[24px] px-3 py-4 sm:px-6 sm:py-5 select-none"
      >
        {/* Thanh HUD Quán Trọ */}
        <header className="wb-wood-header mx-auto mb-4 flex max-w-[920px] flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="lane-abort-btn"
              onClick={() => {
                if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
                resolvingRef.current = false;
                setMode('shell');
              }}
              className="wb-btn inline-flex items-center gap-1 px-3 py-1.5 text-xs"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Sảnh Đấu</span>
            </button>
            <span className="rounded-md border-2 border-[#1c1008] bg-[#2a180d] px-2.5 py-1 font-mono text-xs font-extrabold text-[#ffd46b]">
              Cổng {Math.min(gates.length, gateIdx + 1)}/{gates.length}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Thanh 3 Tim */}
            <div
              data-testid="lane-lives"
              aria-label={`Còn ${lives} trên ${MAX_LIVES} tim`}
              className="flex items-center gap-1 rounded-md border-2 border-[#1c1008] bg-[#2a180d] px-2.5 py-1"
            >
              {Array.from({ length: MAX_LIVES }).map((_, i) => (
                <Heart
                  key={i}
                  className={`h-4 w-4 ${
                    i < lives ? 'fill-[#ef4444] text-[#ef4444]' : 'text-[#5c4033]'
                  }`}
                />
              ))}
            </div>

            {/* Quãng đường (m) */}
            <div
              data-testid="lane-distance"
              className="flex items-center gap-1 rounded-md border-2 border-[#1c1008] bg-[#2a180d] px-2.5 py-1 font-mono text-xs font-black text-[#38bdf8] tabular-nums"
            >
              <Gauge className="h-3.5 w-3.5" />
              <span>{formatInt(distanceM, locale)}m</span>
            </div>

            {/* Chuỗi Combo */}
            <div
              data-testid="lane-combo"
              className="flex items-center gap-1 rounded-md border-2 border-[#1c1008] bg-[#2a180d] px-2.5 py-1 font-mono text-xs font-black text-[#ffd46b] tabular-nums"
            >
              <Flame className="h-3.5 w-3.5 text-[#f59e0b]" />
              <span>×{combo}</span>
            </div>

            {/* Điểm */}
            <div
              data-testid="lane-score"
              className="rounded-md border-2 border-[#1c1008] bg-[#2a180d] px-2.5 py-1 font-mono text-xs font-black text-[#fff3de] tabular-nums"
            >
              {formatInt(score, locale)} điểm
            </div>

            {headerSoundToggle}
          </div>
        </header>

        <TavernBoard wrapperClassName="max-w-[920px]" showTorches={false}>
          <div className="relative space-y-4">
            {/* Khung câu hỏi thích ứng 3 nhóm tuổi */}
            {currentGate && (
              <div
                data-testid="lane-prompt-card"
                data-prompt-mode={currentGate.promptMode}
                className="wb-row-highlight flex flex-wrap items-center justify-between gap-3 px-4 py-3"
              >
                <div className="flex min-w-0 items-center gap-3">
                  {(ageGroup === 0 || ageGroup === 1) && (
                    <KidsVisualThumb
                      slug={currentGate.slug}
                      emoji={currentGate.emoji}
                      size={ageGroup === 0 ? 'lg' : 'md'}
                    />
                  )}
                  <div className="min-w-0">
                    <p className="font-mono text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#ffd46b]">
                      {currentGate.promptMode === 'kids-audio'
                        ? 'Nghe & chạm đúng hình'
                        : currentGate.promptMode === 'listen'
                        ? 'Câu nghe ẩn chữ — chọn đúng làn!'
                        : 'Chọn làn có từ đúng với nghĩa'}
                    </p>
                    {currentGate.promptMode === 'listen' && !usedHint ? (
                      <p className="mt-0.5 text-lg font-black text-[#fff3de] sm:text-xl">
                        🎧 Nghe phát âm để chọn từ đúng
                      </p>
                    ) : (
                      <p className="mt-0.5 truncate text-lg font-black text-[#fff3de] sm:text-2xl">
                        {currentGate.meaning}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    data-testid="lane-speak-btn"
                    onClick={() => soundService.speakWord(currentGate.word)}
                    className="wb-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
                  >
                    <Volume2 className="h-4 w-4 text-[#ffd46b]" />
                    <span>Nghe lại</span>
                  </button>
                  {currentGate.promptMode === 'listen' && !usedHint && phase === 'approach' && (
                    <button
                      type="button"
                      data-testid="lane-hint-btn"
                      onClick={() => setUsedHint(true)}
                      className="wb-btn inline-flex items-center gap-1 px-3 py-1.5 text-xs"
                    >
                      <HelpCircle className="h-3.5 w-3.5 text-[#38bdf8]" />
                      <span>Gợi ý nghĩa</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Thanh khoảng cách cổng */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] font-bold text-[#d6bfa3]">
                <span>{AGE_GROUP_LABELS[ageGroup]} · {laneCount} làn</span>
                <span>Thời gian tới cổng: {remainingPct}%</span>
              </div>
              <div
                role="progressbar"
                aria-label="Khoảng cách tới cổng"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={remainingPct}
                className="wb-track"
              >
                <i style={{ width: `${remainingPct}%` }} />
              </div>
            </div>

            {/* Canvas Pseudo-3D Pixel Road */}
            <LanePixelCanvas
              laneCount={laneCount}
              selectedLane={selectedLane}
              character={character}
              isPlaying={true}
              gateProgress={gateProgress}
              gateLabels={gateLabels}
              feedback={feedback}
              combo={combo}
              speedMultiplier={speedMultiplier}
              distanceM={distanceM}
              paused={paused}
              className="h-[200px] sm:h-[235px]"
            />

            {/* Các thẻ chọn làn (chạm/bấm trực tiếp hoặc dùng ArrowLeft/ArrowRight + Enter/Space) */}
            {currentGate && (
              <div
                className={`grid gap-2.5 sm:gap-3 ${
                  laneCount === 2 ? 'grid-cols-2' : 'grid-cols-3'
                }`}
              >
                {currentGate.options.map((opt, idx) => {
                  const isSelected = selectedLane === idx;
                  const isCorrectOpt = phase === 'feedback' && idx === currentGate.correctLane;
                  const isWrongPicked =
                    phase === 'feedback' && idx === pickedLane && idx !== currentGate.correctLane;

                  const cardStyle = isCorrectOpt
                    ? 'border-[#22c55e] bg-[#14532d]/85 ring-2 ring-[#4ade80]'
                    : isWrongPicked
                    ? 'border-[#ef4444] bg-[#7f1d1d]/85 ring-2 ring-[#f87171]'
                    : isSelected
                    ? 'wb-row-highlight ring-2 ring-[#ffd46b]'
                    : 'wb-row-box hover:brightness-110';

                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`lane-opt-${idx}`}
                      data-selected={isSelected ? 'true' : 'false'}
                      disabled={paused || phase !== 'approach'}
                      onClick={() => resolveCurrentGate(idx, true)}
                      className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border-2 px-3 py-3.5 text-center transition active:scale-[0.98] ${cardStyle}`}
                    >
                      <span className="font-mono text-[10px] font-extrabold uppercase tracking-wider text-[#d6bfa3]">
                        Làn {idx + 1}
                      </span>
                      {ageGroup === 0 && (
                        <KidsVisualThumb slug={opt.slug} emoji={opt.emoji} size="md" />
                      )}
                      <span className="text-base font-black text-[#fff3de] sm:text-lg">
                        {opt.word}
                      </span>
                      {isSelected && phase === 'approach' && (
                        <span className="rounded-full bg-[#ffd46b] px-2 py-0.5 text-[10px] font-black text-[#1c1008]">
                          Đang chọn
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Thanh điều khiển phụ cho điện thoại & gợi ý phím tắt */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Sang trái"
                  disabled={paused || phase !== 'approach' || selectedLane <= 0}
                  onClick={() => setSelectedLane((p) => Math.max(0, p - 1))}
                  className="wb-btn inline-flex items-center gap-1 px-3 py-1.5 text-xs disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span>Trái</span>
                </button>
                <button
                  type="button"
                  data-testid="lane-lock-btn"
                  disabled={paused || phase !== 'approach'}
                  onClick={() => resolveCurrentGate(selectedLane, true)}
                  className="wb-btn wb-btn-cta inline-flex items-center gap-1.5 px-4 py-1.5 text-xs"
                >
                  <Check className="h-4 w-4" />
                  <span>Chốt làn</span>
                </button>
                <button
                  type="button"
                  aria-label="Sang phải"
                  disabled={paused || phase !== 'approach' || selectedLane >= laneCount - 1}
                  onClick={() => setSelectedLane((p) => Math.min(laneCount - 1, p + 1))}
                  className="wb-btn inline-flex items-center gap-1 px-3 py-1.5 text-xs disabled:opacity-40"
                >
                  <span>Phải</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
              <p className="text-[11px] font-semibold text-[#d6bfa3]">
                Phím ← → chuyển làn · Enter / Space chốt nhanh · Hoặc chạm thẳng vào thẻ làn
              </p>
            </div>

            {/* Màn phủ tạm dừng */}
            {paused && (
              <div
                data-testid="lane-paused-overlay"
                className="absolute inset-0 z-20 flex flex-col items-center justify-center rounded-xl bg-[#111524]/85 backdrop-blur-xs"
              >
                <p className="text-xl font-black text-[#fff3de]">Đường đua đang tạm dừng</p>
                <p className="mt-1 text-xs font-semibold text-[#d6bfa3]">
                  Đóng hộp thoại để tiếp tục chạy nhé!
                </p>
              </div>
            )}
          </div>
        </TavernBoard>
      </div>
    );
  }

  // ==================== MÀN KẾT QUẢ (RESULT) ====================
  if (mode === 'result' && summary) {
    const accuracy = summary.total > 0 ? Math.round((summary.correct / summary.total) * 100) : 0;

    return (
      <PixelArenaShell
        arenaId="lane-runner"
        title="Đường Đua Pixel"
        subtitle="Phản xạ nghĩa & nghe tốc độ"
        badgeLetter="R"
        accentColor="#38bdf8"
        activeTab={activeTab}
        onTabChange={(tab) => {
          setActiveTab(tab);
          setMode('shell');
        }}
        ageGroup={ageGroup}
        onAgeChange={handleAgeChange}
        onExit={onExit}
        headerExtra={headerSoundToggle}
      >
        <div data-testid="lane-result" className="space-y-5 text-center">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#1c1008] bg-[#2a180d] px-3 py-1 font-mono text-xs font-black text-[#ffd46b]">
              <Trophy className="h-3.5 w-3.5" />
              <span>{summary.isNewBest ? 'Kỷ lục mới!' : 'Hoàn thành lượt đua'}</span>
            </span>
            <h2 className="text-2xl font-black text-[#fff3de] sm:text-3xl">
              {summary.isVictory ? '🏁 Về đích xuất sắc!' : '💥 Hết tim trên đường đua!'}
            </h2>
            <p className="text-xs font-semibold text-[#d6bfa3] sm:text-sm">
              Bạn đã vượt qua {summary.correct}/{summary.total} cổng ({accuracy}% chính xác).
            </p>
          </div>

          {/* 4 chỉ số chính */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="wb-row-highlight p-3">
              <p className="text-[11px] font-bold text-[#d6bfa3]">Quãng đường</p>
              <p data-testid="lane-result-distance" className="mt-1 font-mono text-xl font-black text-[#38bdf8]">
                {formatInt(summary.distanceM, locale)}m
              </p>
            </div>
            <div className="wb-row-highlight p-3">
              <p className="text-[11px] font-bold text-[#d6bfa3]">Tổng điểm</p>
              <p data-testid="lane-result-score" className="mt-1 font-mono text-xl font-black text-[#ffd46b]">
                {formatInt(summary.score, locale)}
              </p>
            </div>
            <div className="wb-row-box p-3">
              <p className="text-[11px] font-bold text-[#d6bfa3]">Combo cao nhất</p>
              <p className="mt-1 font-mono text-xl font-black text-[#fff3de]">×{summary.bestCombo}</p>
            </div>
            <div className="wb-row-box p-3">
              <p className="text-[11px] font-bold text-[#d6bfa3]">Tim còn lại</p>
              <p className="mt-1 font-mono text-xl font-black text-[#ef4444]">
                {summary.livesLeft}/{MAX_LIVES}
              </p>
            </div>
          </div>

          {/* Ghi nhận SRS 3 mức */}
          <div className="wb-row-box flex flex-wrap items-center justify-center gap-4 px-4 py-2.5 text-xs font-bold">
            <span className="text-[#4ade80]">Tự nhớ: {summary.srs.self}</span>
            <span className="text-[#ffd46b]">Có gợi ý: {summary.srs.assisted}</span>
            <span className="text-[#f87171]">Cần ôn lại: {summary.srs.wrong}</span>
          </div>

          {/* Huy hiệu mới mở khóa */}
          {summary.newlyUnlockedBadges.length > 0 && (
            <div className="wb-row-highlight space-y-2 p-3.5">
              <p className="inline-flex items-center gap-1.5 font-mono text-xs font-black uppercase text-[#ffd46b]">
                <Sparkles className="h-4 w-4" />
                <span>Huy hiệu mới mở khóa!</span>
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                {summary.newlyUnlockedBadges.map((id) => {
                  const def = LANE_BADGES.find((b) => b.id === id);
                  if (!def) return null;
                  return (
                    <span
                      key={id}
                      className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#1c1008] bg-[#2a180d] px-3 py-1 text-xs font-extrabold text-[#fff3de]"
                    >
                      <span>{def.icon}</span>
                      <span>{def.title}</span>
                    </span>
                  );
                })}
              </div>
            </div>
          )}

          {/* Nút Đua lại & Về Sảnh Đấu */}
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              data-testid="lane-retry-btn"
              onClick={startRace}
              className="wb-btn wb-btn-cta inline-flex items-center gap-2 px-5 py-2.5 text-sm"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Đua lại</span>
            </button>
            <button
              type="button"
              data-testid="lane-back-lobby-btn"
              onClick={() => {
                setActiveTab('lobby');
                setMode('shell');
              }}
              className="wb-btn inline-flex items-center gap-2 px-5 py-2.5 text-sm"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Về Sảnh Đấu</span>
            </button>
          </div>
        </div>
      </PixelArenaShell>
    );
  }

  // ==================== SẢNH ĐẤU / BXH / HUY HIỆU / TUỲ CHỈNH ====================
  const unlockedSet = new Set(meta.unlockedBadges);

  return (
    <PixelArenaShell
      arenaId="lane-runner"
      title="Đường Đua Pixel"
      subtitle="Phản xạ nghĩa & nghe tốc độ"
      badgeLetter="R"
      accentColor="#38bdf8"
      activeTab={activeTab}
      onTabChange={setActiveTab}
      ageGroup={ageGroup}
      onAgeChange={handleAgeChange}
      onExit={onExit}
      headerExtra={headerSoundToggle}
      settingsExtra={
        <div className="wb-row-box space-y-1.5 p-3.5 text-xs text-[#d6bfa3]">
          <p className="font-extrabold text-[#ffd46b]">Chế độ Đường Đua Pixel theo nhóm tuổi:</p>
          <p>• <strong>0–3 tuổi:</strong> 2 làn rộng, hiện hình minh họa to + nghe phát âm tự động, tốc độ êm.</p>
          <p>• <strong>4–6 tuổi:</strong> 3 làn tốc độ vừa, hiện nghĩa tiếng Việt kèm hình gợi ý.</p>
          <p>• <strong>7–10 tuổi:</strong> 3 làn tốc độ tăng dần theo Combo, xen kẽ câu nghĩa Việt & câu nghe ẩn chữ.</p>
        </div>
      }
    >
      {activeTab === 'lobby' && (
        <div data-testid="lane-lobby" className="space-y-5">
          {/* Canvas Xem trước Đường Đua Pixel */}
          <LanePixelCanvas
            laneCount={laneCount}
            selectedLane={laneCount === 2 ? 0 : 1}
            character={character}
            isPlaying={false}
            combo={0}
            className="h-[195px] sm:h-[225px]"
          />

          {/* Thống kê kỷ lục cá nhân */}
          <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
            <div className="wb-row-box p-3 text-center">
              <p className="text-[11px] font-bold text-[#d6bfa3]">Kỷ lục quãng đường</p>
              <p data-testid="lane-best-distance" className="mt-0.5 font-mono text-lg font-black text-[#38bdf8] sm:text-xl">
                {formatInt(meta.bestMetric, locale)}m
              </p>
            </div>
            <div className="wb-row-box p-3 text-center">
              <p className="text-[11px] font-bold text-[#d6bfa3]">Điểm cao nhất</p>
              <p data-testid="lane-best-score" className="mt-0.5 font-mono text-lg font-black text-[#ffd46b] sm:text-xl">
                {formatInt(meta.bestScore, locale)}
              </p>
            </div>
            <div className="wb-row-box p-3 text-center">
              <p className="text-[11px] font-bold text-[#d6bfa3]">Nhóm tuổi</p>
              <p data-testid="lane-age-badge" className="mt-0.5 font-mono text-sm font-black text-[#fff3de] sm:text-base">
                {AGE_GROUP_LABELS[ageGroup]}
              </p>
            </div>
          </div>

          {/* Chọn nhân vật pixel */}
          <div className="space-y-2">
            <p className="font-mono text-xs font-extrabold uppercase tracking-[0.12em] text-[#ffd46b]">
              Chọn tay đua Pixel
            </p>
            <div className="grid grid-cols-3 gap-2.5" role="radiogroup" aria-label="Chọn nhân vật pixel">
              {CHARACTERS.map((char) => {
                const active = character === char.id;
                return (
                  <button
                    key={char.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    data-testid={`lane-char-${char.id}`}
                    onClick={() => setCharacter(char.id)}
                    className={`flex flex-col items-center rounded-xl border-2 px-2.5 py-3 text-center transition ${
                      active ? 'wb-row-highlight ring-2 ring-[#ffd46b]' : 'wb-row-box hover:brightness-110'
                    }`}
                  >
                    <span className="text-2xl" aria-hidden="true">
                      {char.emoji}
                    </span>
                    <span className="mt-1 text-xs font-black text-[#fff3de] sm:text-sm">
                      {char.name}
                    </span>
                    <span className="mt-0.5 hidden text-[11px] font-semibold text-[#d6bfa3] sm:block">
                      {char.tagline}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* CTA Bắt đầu đua */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="text-xs font-semibold text-[#d6bfa3]">
              {laneCount} làn đua · Bấm phím ← → + Enter hoặc chạm trực tiếp vào làn.
            </p>
            <button
              type="button"
              data-testid="lane-start-btn"
              onClick={startRace}
              className="wb-btn wb-btn-cta inline-flex items-center gap-2 px-6 py-3 text-sm sm:text-base"
            >
              <span>Vào đường đua →</span>
            </button>
          </div>
        </div>
      )}

      {activeTab === 'rank' && (
        <PixelArenaLeaderboard
          arenaId="lane-runner"
          arenaTitle="Đường Đua Pixel"
          userScore={meta.bestScore}
          metricLabel="Quãng đường (m)"
          onPlayNow={startRace}
        />
      )}

      {activeTab === 'badges' && (
        <div data-testid="lane-badges-panel" className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="font-mono text-xs font-extrabold uppercase tracking-[0.14em] text-[#ffd46b]">
                Bộ sưu tập Huy hiệu
              </p>
              <h2 className="mt-0.5 text-xl font-black text-[#fff3de]">
                Huy hiệu Đường Đua Pixel ({meta.unlockedBadges.length}/{LANE_BADGES.length})
              </h2>
            </div>
            <Award className="h-7 w-7 text-[#ffd46b]" />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {LANE_BADGES.map((badge) => {
              const unlocked = unlockedSet.has(badge.id);
              return (
                <div
                  key={badge.id}
                  data-testid={`lane-badge-${badge.id}`}
                  data-unlocked={unlocked ? 'true' : 'false'}
                  className={`flex items-start gap-3 rounded-xl border-2 p-4 ${
                    unlocked ? 'wb-row-highlight' : 'wb-row-box opacity-75'
                  }`}
                >
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border-2 border-[#1c1008] bg-[#2a180d] text-2xl">
                    {unlocked ? badge.icon : <Lock className="h-5 w-5 text-[#9a7b61]" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-black text-[#fff3de]">{badge.title}</p>
                      <span
                        className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-black ${
                          unlocked
                            ? 'bg-[#ffd46b] text-[#1c1008]'
                            : 'bg-[#2a180d] text-[#d6bfa3]'
                        }`}
                      >
                        {unlocked ? 'Đã mở' : badge.targetText}
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-medium text-[#d6bfa3]">{badge.desc}</p>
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

export default LaneRunnerGame;
