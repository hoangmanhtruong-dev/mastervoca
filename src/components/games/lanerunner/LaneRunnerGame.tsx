'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameProps } from '@/games/types';
import type { VocabWord } from '@/types/vocab';
import { useLocale } from '@/i18n/LocaleProvider';
import { formatInt } from '@/lib/core/format';
import { prioritizeWords } from '@/lib/learning/questions';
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
import {
  CHECKPOINT_INTERVAL_M,
  getLaneBiome,
  getNextCheckpointM,
} from '@/lib/games/laneBiomes';
import {
  LANE_POWERUP_BY_ID,
  buildHardWordsLanePool,
  buildLaneGateV2,
  canUsePowerup,
  computeCarUpgradeModifiers,
  draftCarUpgrades,
  type CarUpgradeDef,
  type CarUpgradeId,
  type LaneGateType,
  type LaneGateV2,
  type LanePowerupContext,
  type LanePowerupId,
  type LaneRaceMode,
} from '@/lib/games/laneRunnerV2';
import { PixelArenaShell, type PixelArenaTab } from '@/components/games/pixelarena/PixelArenaShell';
import { PixelArenaLeaderboard } from '@/components/games/pixelarena/PixelArenaLeaderboard';
import { LanePixelCanvas, type LaneCharacterId } from '@/components/games/pixelarena/LanePixelCanvas';
import { TavernBoard } from '@/components/games/weeklyboss/TavernFrame';
import { LaneModeSelector } from './LaneModeSelector';
import { LaneTopHud } from './LaneTopHud';
import { LanePowerupBar } from './LanePowerupBar';
import { LaneGateStage } from './LaneGateStage';
import { LanePitStopModal } from './LanePitStopModal';
import {
  ArrowLeft,
  Award,
  Check,
  ChevronLeft,
  ChevronRight,
  Lock,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import './lanerunner.css';

const BASE_MAX_LIVES = 3;
const TICK_MS = 50;
const RESULT_PAUSE_MS = 650;
const INITIAL_ENERGY = 50;
const BASE_ENERGY_GAIN = 20;
const NITRO_DURATION_MS = 6000;
const BRAKE_DURATION_MS = 5000;
const GRAND_PRIX_TARGET_M = 1500;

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

interface RaceSummary {
  score: number;
  distanceM: number;
  correct: number;
  total: number;
  livesLeft: number;
  maxLives: number;
  bestCombo: number;
  isVictory: boolean;
  isNewBest: boolean;
  newlyUnlockedBadges: string[];
  ownedUpgrades: CarUpgradeId[];
  srs: { self: number; assisted: number; wrong: number };
}

function countActualHardWords(words: readonly VocabWord[], stats: GameProps['stats']): number {
  const mistypedSet = new Set(stats.mistypedWordIds ?? []);
  const srs = stats.srs ?? {};
  const weeklyMissedIds = new Set<string>();
  if (stats.weeklyMisses) {
    for (const weekRecord of Object.values(stats.weeklyMisses)) {
      for (const [wordId, misses] of Object.entries(weekRecord)) {
        if (misses > 0) weeklyMissedIds.add(wordId);
      }
    }
  }

  let count = 0;
  for (const w of words) {
    if (mistypedSet.has(w.id) || weeklyMissedIds.has(w.id)) {
      count += 1;
      continue;
    }
    const entry = srs[w.id];
    if (entry && (entry.wrong > 0 || entry.box <= 2)) {
      count += 1;
    }
  }
  return count;
}

function buildInitialGatesV2(
  ageGroup: PixelArenaAgeGroup,
  words: readonly VocabWord[],
  stats: GameProps['stats'],
  raceMode: LaneRaceMode,
  getMeaning: (w: VocabWord) => string
): { gates: LaneGateV2[]; pool: VocabWord[]; varietyEnabled: boolean } {
  const varietyEnabled = words.length > 4;
  const maxGates = ageGroup === 0 ? 10 : ageGroup === 1 ? 12 : 15;

  const activePool: VocabWord[] =
    raceMode === 'hard-words'
      ? buildHardWordsLanePool(words, stats, Math.min(maxGates, Math.max(8, words.length)))
      : prioritizeWords(words, stats);

  const gateCount =
    ageGroup === 0
      ? Math.min(10, Math.max(4, activePool.length || 10))
      : !varietyEnabled
      ? Math.max(1, Math.min(words.length, maxGates))
      : raceMode === 'endless'
      ? Math.max(maxGates, activePool.length)
      : Math.min(maxGates, Math.max(1, activePool.length));

  const gates: LaneGateV2[] = [];
  let lastType: LaneGateType | null = null;

  for (let i = 0; i < gateCount; i++) {
    const targetWord = activePool.length > 0 ? activePool[i % activePool.length] : undefined;
    const gate = buildLaneGateV2({
      words: activePool.length > 0 ? activePool : words,
      ageGroup,
      gateIndex: i,
      targetWord: ageGroup === 0 ? undefined : targetWord,
      lastType,
      varietyEnabled,
      getMeaning,
    });
    gates.push(gate);
    lastType = gate.type;
  }

  return { gates, pool: activePool.length > 0 ? activePool : [...words], varietyEnabled };
}

function computeGateTravelMs(
  ageGroup: PixelArenaAgeGroup,
  gateIndex: number,
  combo: number,
  travelTimeMult = 1
): number {
  let baseMs: number;
  if (ageGroup === 0) baseMs = 9000;
  else if (ageGroup === 1) baseMs = Math.max(4800, 7200 - gateIndex * 160);
  else baseMs = Math.max(2600, 6200 - gateIndex * 180 - combo * 260);
  return Math.round(baseMs * Math.max(0.5, travelTimeMult));
}

function evaluateUnlockedBadges(
  distanceM: number,
  livesLeft: number,
  maxLives: number,
  correct: number,
  total: number
): string[] {
  const ids: string[] = [];
  if (distanceM >= 500) ids.push('lane-500m');
  if (distanceM >= 1500) ids.push('lane-1500m');
  if (distanceM >= 3000) ids.push('lane-3000m');
  if (total > 0 && livesLeft >= Math.min(BASE_MAX_LIVES, maxLives) && correct >= total) {
    ids.push('lane-champion');
  }
  return ids;
}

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
  const [raceMode, setRaceMode] = useState<LaneRaceMode>('grand-prix-1500');
  const [character, setCharacter] = useState<LaneCharacterId>('fox');
  const [soundOn, setSoundOn] = useState<boolean>(() => soundService.isSoundEnabled());

  // Trạng thái màn đua v2
  const [gates, setGates] = useState<LaneGateV2[]>([]);
  const [activeWordPool, setActiveWordPool] = useState<VocabWord[]>([]);
  const [varietyEnabled, setVarietyEnabled] = useState(true);
  const [gateIdx, setGateIdx] = useState(0);
  const [selectedLane, setSelectedLane] = useState(1);
  const [gateProgress, setGateProgress] = useState(0);
  const [lives, setLives] = useState(BASE_MAX_LIVES);
  const [score, setScore] = useState(0);
  const [distanceM, setDistanceM] = useState(0);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [resolvedCount, setResolvedCount] = useState(0);
  const [phase, setPhase] = useState<'approach' | 'feedback'>('approach');
  const [feedback, setFeedback] = useState<'ok' | 'bad' | null>(null);
  const [pickedLane, setPickedLane] = useState<number | null>(null);
  const [usedHint, setUsedHint] = useState(false);
  const [summary, setSummary] = useState<RaceSummary | null>(null);

  // Power-ups & Energy
  const [energy, setEnergy] = useState(INITIAL_ENERGY);
  const [nitroRemainingMs, setNitroRemainingMs] = useState(0);
  const [brakeRemainingMs, setBrakeRemainingMs] = useState(0);
  const [hasShield, setHasShield] = useState(false);
  const [magnetActive, setMagnetActive] = useState(false);

  // Checkpoint Sprint & Pit-Stop Upgrades
  const [nextCheckpointTargetM, setNextCheckpointTargetM] = useState(CHECKPOINT_INTERVAL_M);
  const [checkpointGate, setCheckpointGate] = useState<LaneGateV2 | null>(null);
  const [checkpointStep, setCheckpointStep] = useState(0);
  const [checkpointResults, setCheckpointResults] = useState<('ok' | 'bad' | null)[]>([]);
  const [pitStopOpen, setPitStopOpen] = useState(false);
  const [pitStopCheckpointM, setPitStopCheckpointM] = useState(CHECKPOINT_INTERVAL_M);
  const [pitStopDraft, setPitStopDraft] = useState<CarUpgradeDef[]>([]);
  const [ownedUpgrades, setOwnedUpgrades] = useState<CarUpgradeId[]>([]);

  const ageGroup = meta.ageGroup;
  const modifiers = useMemo(() => computeCarUpgradeModifiers(ownedUpgrades), [ownedUpgrades]);
  const maxLives = BASE_MAX_LIVES + modifiers.bonusMaxLives;
  const currentBiome = useMemo(() => getLaneBiome(distanceM), [distanceM]);
  const nextCheckpointM = useMemo(() => getNextCheckpointM(distanceM), [distanceM]);
  const hardWordsCount = useMemo(() => countActualHardWords(words, stats), [words, stats]);

  const nitroActive = nitroRemainingMs > 0;
  const brakeActive = brakeRemainingMs > 0;
  const isCheckpointActive = Boolean(checkpointGate);
  const currentGate: LaneGateV2 | null = checkpointGate ?? gates[gateIdx] ?? null;

  const activeCheckpointPrompt =
    checkpointGate?.checkpointPrompts?.[
      Math.min(checkpointStep, (checkpointGate.checkpointPrompts.length || 1) - 1)
    ] ?? null;

  const activeLaneCount: 2 | 3 = activeCheckpointPrompt
    ? activeCheckpointPrompt.laneCount
    : currentGate
    ? currentGate.laneCount
    : ageGroup === 0
    ? 2
    : 3;

  // Refs đồng bộ cho timer & phím tắt không bị stale closure
  const onStatsUpdateRef = useRef(onStatsUpdate);
  const pausedRef = useRef(paused);
  const meaningRef = useRef(meaning);
  const srsCountsRef = useRef({ self: 0, assisted: 0, wrong: 0 });
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resolvingRef = useRef(false);

  const raceStateRef = useRef({
    gates,
    activeWordPool,
    varietyEnabled,
    raceMode,
    gateIdx,
    selectedLane,
    gateProgress,
    lives,
    maxLives,
    score,
    distanceM,
    combo,
    bestCombo,
    correctCount,
    resolvedCount,
    phase,
    usedHint,
    ageGroup,
    activeLaneCount,
    energy,
    nitroActive,
    brakeActive,
    hasShield,
    magnetActive,
    nextCheckpointTargetM,
    checkpointGate,
    checkpointStep,
    checkpointResults,
    pitStopOpen,
    ownedUpgrades,
    modifiers,
  });

  useEffect(() => {
    onStatsUpdateRef.current = onStatsUpdate;
    pausedRef.current = paused;
    meaningRef.current = meaning;
  });

  useEffect(() => {
    raceStateRef.current = {
      gates,
      activeWordPool,
      varietyEnabled,
      raceMode,
      gateIdx,
      selectedLane,
      gateProgress,
      lives,
      maxLives,
      score,
      distanceM,
      combo,
      bestCombo,
      correctCount,
      resolvedCount,
      phase,
      usedHint,
      ageGroup,
      activeLaneCount,
      energy,
      nitroActive,
      brakeActive,
      hasShield,
      magnetActive,
      nextCheckpointTargetM,
      checkpointGate,
      checkpointStep,
      checkpointResults,
      pitStopOpen,
      ownedUpgrades,
      modifiers,
    };
  }, [
    gates,
    activeWordPool,
    varietyEnabled,
    raceMode,
    gateIdx,
    selectedLane,
    gateProgress,
    lives,
    maxLives,
    score,
    distanceM,
    combo,
    bestCombo,
    correctCount,
    resolvedCount,
    phase,
    usedHint,
    ageGroup,
    activeLaneCount,
    energy,
    nitroActive,
    brakeActive,
    hasShield,
    magnetActive,
    nextCheckpointTargetM,
    checkpointGate,
    checkpointStep,
    checkpointResults,
    pitStopOpen,
    ownedUpgrades,
    modifiers,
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
    (
      finalScore: number,
      finalDistance: number,
      finalCorrect: number,
      finalTotal: number,
      finalLives: number,
      finalMaxLives: number,
      finalBestCombo: number,
      finalUpgrades: CarUpgradeId[]
    ) => {
      if (feedbackTimerRef.current) {
        clearTimeout(feedbackTimerRef.current);
        feedbackTimerRef.current = null;
      }
      const unlocked = evaluateUnlockedBadges(
        finalDistance,
        finalLives,
        finalMaxLives,
        finalCorrect,
        finalTotal
      );
      const res = recordArenaRun({
        arenaId: 'lane-runner',
        score: finalScore,
        metricValue: finalDistance,
        badgeIdsUnlocked: unlocked,
      });
      setMeta(res.meta);
      setPitStopOpen(false);
      setCheckpointGate(null);
      setSummary({
        score: finalScore,
        distanceM: finalDistance,
        correct: finalCorrect,
        total: finalTotal,
        livesLeft: finalLives,
        maxLives: finalMaxLives,
        bestCombo: finalBestCombo,
        isVictory: finalLives > 0,
        isNewBest: res.isNewBest,
        newlyUnlockedBadges: res.newlyUnlockedBadges,
        ownedUpgrades: [...finalUpgrades],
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
    const { gates: built, pool, varietyEnabled: variety } = buildInitialGatesV2(
      ageGroup,
      words,
      stats,
      raceMode,
      meaning
    );
    const firstLaneCount = built[0]?.laneCount ?? (ageGroup === 0 ? 2 : 3);
    const startLane = firstLaneCount === 2 ? 0 : 1;
    srsCountsRef.current = { self: 0, assisted: 0, wrong: 0 };
    resolvingRef.current = false;

    setGates(built);
    setActiveWordPool(pool);
    setVarietyEnabled(variety);
    setGateIdx(0);
    setSelectedLane(startLane);
    setGateProgress(0);
    setLives(BASE_MAX_LIVES);
    setScore(0);
    setDistanceM(0);
    setCombo(0);
    setBestCombo(0);
    setCorrectCount(0);
    setResolvedCount(0);
    setPhase('approach');
    setFeedback(null);
    setPickedLane(null);
    setUsedHint(false);
    setSummary(null);

    // Reset v2 power-ups, checkpoints & upgrades
    setEnergy(INITIAL_ENERGY);
    setNitroRemainingMs(0);
    setBrakeRemainingMs(0);
    setHasShield(false);
    setMagnetActive(false);
    setNextCheckpointTargetM(CHECKPOINT_INTERVAL_M);
    setCheckpointGate(null);
    setCheckpointStep(0);
    setCheckpointResults([]);
    setPitStopOpen(false);
    setPitStopCheckpointM(CHECKPOINT_INTERVAL_M);
    setPitStopDraft([]);
    setOwnedUpgrades([]);

    setMode('playing');
  }, [ageGroup, words, stats, raceMode, meaning]);

  // Tự động phát âm khi cổng yêu cầu (0-3 tuổi, listen-picture, hoặc câu nghe ẩn chữ)
  useEffect(() => {
    if (mode !== 'playing' || paused || pitStopOpen || phase !== 'approach' || !currentGate) return;
    if (checkpointGate && activeCheckpointPrompt) {
      if (ageGroup === 0) {
        soundService.speakWord(activeCheckpointPrompt.word);
      }
      return;
    }
    if (currentGate.autoSpeak || currentGate.promptMode === 'kids-audio' || currentGate.promptMode === 'listen') {
      soundService.speakWord(currentGate.word);
    }
  }, [mode, paused, pitStopOpen, phase, gateIdx, checkpointStep, currentGate, checkpointGate, activeCheckpointPrompt, ageGroup]);

  const advanceToNextNormalGate = useCallback((nextIdx: number, st: typeof raceStateRef.current) => {
    let nextGates = st.gates;
    if (st.raceMode === 'endless' && nextIdx >= nextGates.length) {
      const lastGate = nextGates[nextGates.length - 1];
      const targetWord =
        st.activeWordPool.length > 0
          ? st.activeWordPool[nextIdx % st.activeWordPool.length]
          : undefined;
      const extraGate = buildLaneGateV2({
        words: st.activeWordPool,
        ageGroup: st.ageGroup,
        gateIndex: nextIdx,
        targetWord: st.ageGroup === 0 ? undefined : targetWord,
        lastType: lastGate?.type ?? null,
        varietyEnabled: st.varietyEnabled,
        getMeaning: meaningRef.current,
      });
      nextGates = [...nextGates, extraGate];
      setGates(nextGates);
    }

    const upcoming = nextGates[nextIdx];
    const nextLaneCount = upcoming?.laneCount ?? (st.ageGroup === 0 ? 2 : 3);
    setGateIdx(nextIdx);
    setSelectedLane((prev) => (nextLaneCount === 2 ? Math.min(1, prev) : Math.min(2, prev)));
    setGateProgress(0);
    setPhase('approach');
    setFeedback(null);
    setPickedLane(null);
    setUsedHint(false);
    setMagnetActive(false);
  }, []);

  const resolveGateOutcome = useCallback(
    (isCorrect: boolean, laneIndex: number, isQuickLock: boolean) => {
      if (resolvingRef.current || pausedRef.current) return;
      const st = raceStateRef.current;
      if (st.phase !== 'approach' || st.pitStopOpen) return;

      const activeGate = st.checkpointGate ?? st.gates[st.gateIdx];
      if (!activeGate) return;

      const cpPrompt =
        st.checkpointGate?.checkpointPrompts?.[
          Math.min(st.checkpointStep, (st.checkpointGate.checkpointPrompts.length || 1) - 1)
        ] ?? null;

      const activeWordId = cpPrompt ? cpPrompt.wordId : activeGate.wordId;
      const clampedLane = Math.max(0, Math.min(st.activeLaneCount - 1, laneIndex));

      resolvingRef.current = true;
      setSelectedLane(clampedLane);
      setPickedLane(clampedLane);
      setPhase('feedback');
      setFeedback(isCorrect ? 'ok' : 'bad');

      let nextScore = st.score;
      let nextDistance = st.distanceM;
      let nextLives = st.lives;
      let nextCombo = st.combo;
      let nextBestCombo = st.bestCombo;
      let nextCorrect = st.correctCount;
      const nextResolved = st.resolvedCount + 1;
      let nextEnergy = st.energy;
      let nextHasShield = st.hasShield;

      const nitroMult = st.nitroActive ? 2 : 1;

      if (isCorrect) {
        nextCombo = st.combo + 1;
        nextBestCombo = Math.max(st.bestCombo, nextCombo);
        nextCorrect = st.correctCount + 1;

        const speedBonus = isQuickLock && st.gateProgress < 0.7 ? 35 : 0;
        const basePoints = 100 + Math.min(nextCombo, 10) * 15 + speedBonus;
        const hintPenalty = st.usedHint && !st.modifiers.freeHintPerGate;
        const afterHintPoints = hintPenalty ? Math.max(50, Math.round(basePoints * 0.6)) : basePoints;
        const earnedPoints = Math.round(afterHintPoints * st.modifiers.scoreMult * nitroMult);

        const baseMeters = st.checkpointGate
          ? 85 + Math.min(nextCombo, 10) * 12
          : 220 + Math.min(nextCombo, 10) * 35 + (speedBonus > 0 ? 40 : 0);
        const gainedMeters = Math.round(baseMeters * st.modifiers.distanceMult * nitroMult);

        nextScore = st.score + earnedPoints;
        nextDistance = st.distanceM + gainedMeters;

        const gainedEnergy = Math.round(
          (BASE_ENERGY_GAIN + (speedBonus > 0 ? 5 : 0)) * st.modifiers.energyGainMult
        );
        nextEnergy = Math.min(100, st.energy + gainedEnergy);

        const grade = st.usedHint && !st.modifiers.freeHintPerGate ? 'assisted' : 'self';
        srsCountsRef.current[grade] += 1;
        onStatsUpdateRef.current(StorageService.recordBossWordOutcome(activeWordId, grade));

        soundService.playBossCorrectSound(nextCombo);
        if (nextCombo === 3 || nextCombo === 5 || nextCombo === 8) {
          soundService.playBossStreakFanfare(nextCombo);
        }
      } else {
        const dodgedByChassis =
          !st.hasShield && st.modifiers.dodgeChance > 0 && Math.random() < st.modifiers.dodgeChance;

        if (st.hasShield) {
          nextHasShield = false;
          setHasShield(false);
        } else if (!dodgedByChassis) {
          nextCombo = 0;
          nextLives = Math.max(0, st.lives - 1);
        }

        nextDistance = st.distanceM + 40;
        srsCountsRef.current.wrong += 1;
        onStatsUpdateRef.current(StorageService.recordBossWordOutcome(activeWordId, 'wrong'));
        soundService.playBossWrongSound(true);
      }

      setScore(nextScore);
      setDistanceM(nextDistance);
      setLives(nextLives);
      setCombo(nextCombo);
      setBestCombo(nextBestCombo);
      setCorrectCount(nextCorrect);
      setResolvedCount(nextResolved);
      setEnergy(nextEnergy);

      // Cập nhật kết quả từng bước nếu đang ở Checkpoint Sprint
      const nextCheckpointResults = st.checkpointGate
        ? st.checkpointResults.map((res, idx) =>
            idx === st.checkpointStep ? (isCorrect ? 'ok' : 'bad') : res
          )
        : st.checkpointResults;
      if (st.checkpointGate) {
        setCheckpointResults(nextCheckpointResults);
      }

      feedbackTimerRef.current = setTimeout(() => {
        feedbackTimerRef.current = null;
        resolvingRef.current = false;

        // Hết tim -> kết thúc ngay
        if (nextLives <= 0) {
          const totalGates =
            st.raceMode === 'endless' ? nextResolved : Math.max(nextResolved, st.gates.length);
          finishRace(
            nextScore,
            nextDistance,
            nextCorrect,
            totalGates,
            nextLives,
            st.maxLives,
            nextBestCombo,
            st.ownedUpgrades
          );
          return;
        }

        // Đang trong Checkpoint Sprint 3 câu
        if (st.checkpointGate) {
          const totalCpSteps = st.checkpointGate.checkpointPrompts?.length ?? 3;
          if (st.checkpointStep + 1 < totalCpSteps) {
            const nextStep = st.checkpointStep + 1;
            const upcomingPrompt = st.checkpointGate.checkpointPrompts?.[nextStep];
            const nextLaneCount = upcomingPrompt?.laneCount ?? (st.ageGroup === 0 ? 2 : 3);
            setCheckpointStep(nextStep);
            setSelectedLane((prev) => Math.min(nextLaneCount - 1, prev));
            setGateProgress(0);
            setPhase('approach');
            setFeedback(null);
            setPickedLane(null);
            setUsedHint(false);
            setMagnetActive(false);
            return;
          }

          // Vượt xong Checkpoint Sprint!
          const clearedCheckpointM = st.nextCheckpointTargetM;
          const upcomingCheckpointM = Math.max(
            clearedCheckpointM + CHECKPOINT_INTERVAL_M,
            getNextCheckpointM(nextDistance)
          );
          setNextCheckpointTargetM(upcomingCheckpointM);

          if (st.modifiers.autoShieldAtCheckpoint && !nextHasShield) {
            setHasShield(true);
          }

          const reachedGrandPrixGoal =
            st.raceMode === 'grand-prix-1500' && clearedCheckpointM >= GRAND_PRIX_TARGET_M;
          const hasMoreGates =
            st.raceMode === 'endless' ||
            (!reachedGrandPrixGoal && st.gateIdx + 1 < st.gates.length);

          if (hasMoreGates) {
            const drafted = draftCarUpgrades(st.ownedUpgrades, 3);
            setPitStopCheckpointM(clearedCheckpointM);
            setPitStopDraft(drafted);
            setPitStopOpen(true);
            setCheckpointGate(null);
            setCheckpointStep(0);
            setCheckpointResults([]);
            setGateProgress(0);
            setPhase('approach');
            setFeedback(null);
            setPickedLane(null);
            setUsedHint(false);
            setMagnetActive(false);
            return;
          }

          finishRace(
            nextScore,
            nextDistance,
            nextCorrect,
            nextResolved,
            nextLives,
            st.maxLives,
            nextBestCombo,
            st.ownedUpgrades
          );
          return;
        }

        // Cổng thường: kiểm tra xem có mở Checkpoint Sprint 500m không
        const hasMoreAfterNormal =
          st.raceMode === 'endless' || st.gateIdx + 1 < st.gates.length;

        if (
          st.varietyEnabled &&
          hasMoreAfterNormal &&
          nextDistance >= st.nextCheckpointTargetM
        ) {
          const cpGate = buildLaneGateV2({
            words: st.activeWordPool,
            ageGroup: st.ageGroup,
            gateIndex: st.gateIdx + 1,
            type: 'checkpoint-sprint',
            getMeaning: meaningRef.current,
          });
          const firstCpLaneCount = cpGate.checkpointPrompts?.[0]?.laneCount ?? cpGate.laneCount;
          setCheckpointGate(cpGate);
          setCheckpointStep(0);
          setCheckpointResults(
            Array.from({ length: cpGate.checkpointPrompts?.length ?? 3 }, () => null)
          );
          setSelectedLane(firstCpLaneCount === 2 ? 0 : 1);
          setGateProgress(0);
          setPhase('approach');
          setFeedback(null);
          setPickedLane(null);
          setUsedHint(false);
          setMagnetActive(false);
          return;
        }

        // Kiểm tra kết thúc màn đua
        if (!hasMoreAfterNormal) {
          finishRace(
            nextScore,
            nextDistance,
            nextCorrect,
            st.gates.length,
            nextLives,
            st.maxLives,
            nextBestCombo,
            st.ownedUpgrades
          );
          return;
        }

        // Chuyển sang cổng thường tiếp theo
        advanceToNextNormalGate(st.gateIdx + 1, st);
      }, RESULT_PAUSE_MS);
    },
    [advanceToNextNormalGate, finishRace]
  );

  const resolveCurrentGate = useCallback(
    (laneIndex: number, isQuickLock: boolean) => {
      const st = raceStateRef.current;
      const activeGate = st.checkpointGate ?? st.gates[st.gateIdx];
      if (!activeGate) return;
      const cpPrompt =
        st.checkpointGate?.checkpointPrompts?.[
          Math.min(st.checkpointStep, (st.checkpointGate.checkpointPrompts.length || 1) - 1)
        ] ?? null;
      const correctLane = cpPrompt ? cpPrompt.correctLane : activeGate.correctLane;
      const clamped = Math.max(0, Math.min(st.activeLaneCount - 1, laneIndex));
      const isCorrect = clamped === correctLane;
      resolveGateOutcome(isCorrect, clamped, isQuickLock);
    },
    [resolveGateOutcome]
  );

  const handleScrambleSubmit = useCallback(
    (_builtWord: string, isCorrect: boolean) => {
      const st = raceStateRef.current;
      const activeGate = st.checkpointGate ?? st.gates[st.gateIdx];
      if (!activeGate) return;
      const laneIdx = isCorrect
        ? activeGate.correctLane
        : activeGate.correctLane === 0
        ? 1
        : 0;
      resolveGateOutcome(isCorrect, laneIdx, true);
    },
    [resolveGateOutcome]
  );

  const handleActivatePowerup = useCallback((id: LanePowerupId) => {
    const st = raceStateRef.current;
    const baseCost = LANE_POWERUP_BY_ID[id].cost;
    const effectiveCost =
      id === 'nitro' && st.modifiers.nitroCostMult < 1
        ? Math.max(1, Math.round(baseCost * st.modifiers.nitroCostMult))
        : baseCost;
    const checkEnergy =
      id === 'nitro' && effectiveCost < baseCost && st.energy >= effectiveCost
        ? Math.max(st.energy, baseCost)
        : st.energy;

    const ctx: LanePowerupContext = {
      hasActiveShield: st.hasShield,
      nitroActive: st.nitroActive,
      brakeActive: st.brakeActive,
      magnetActive: st.magnetActive,
      laneCount: st.activeLaneCount,
      isCheckpoint: Boolean(st.checkpointGate),
      isPaused: pausedRef.current || st.pitStopOpen,
      phase: st.pitStopOpen ? 'pit-stop' : st.phase,
    };

    if (!canUsePowerup(id, checkEnergy, ctx)) return;

    setEnergy((prev) => Math.max(0, prev - effectiveCost));

    if (id === 'nitro') {
      setNitroRemainingMs(NITRO_DURATION_MS);
    } else if (id === 'shield') {
      setHasShield(true);
    } else if (id === 'magnet') {
      setMagnetActive(true);
      // Nếu đang đứng trên làn sắp bị Nam Châm loại bỏ (ở 3 làn), dịch sang làn hợp lệ
      const activeGate = st.checkpointGate ?? st.gates[st.gateIdx];
      const cpPrompt =
        st.checkpointGate?.checkpointPrompts?.[
          Math.min(st.checkpointStep, (st.checkpointGate.checkpointPrompts.length || 1) - 1)
        ] ?? null;
      const correctLane = cpPrompt ? cpPrompt.correctLane : activeGate?.correctLane ?? 0;
      if (st.activeLaneCount >= 3) {
        let eliminated = -1;
        for (let i = 0; i < st.activeLaneCount; i++) {
          if (i !== correctLane) {
            eliminated = i;
            break;
          }
        }
        if (eliminated === st.selectedLane) {
          setSelectedLane(correctLane);
        }
      }
    } else if (id === 'brake') {
      setBrakeRemainingMs(BRAKE_DURATION_MS);
    }
  }, []);

  const handleSelectUpgrade = useCallback(
    (id: CarUpgradeId) => {
      const st = raceStateRef.current;
      const nextOwned = st.ownedUpgrades.includes(id)
        ? st.ownedUpgrades
        : [...st.ownedUpgrades, id];
      setOwnedUpgrades(nextOwned);

      if (id === 'shock-bumper') {
        const nextMax = BASE_MAX_LIVES + 1;
        setLives((prev) => Math.min(nextMax, prev + 1));
        setHasShield(true);
      }

      setPitStopOpen(false);
      setPitStopDraft([]);
      advanceToNextNormalGate(st.gateIdx + 1, { ...st, ownedUpgrades: nextOwned });
    },
    [advanceToNextNormalGate]
  );

  const handleSkipPitStop = useCallback(() => {
    const st = raceStateRef.current;
    setPitStopOpen(false);
    setPitStopDraft([]);
    advanceToNextNormalGate(st.gateIdx + 1, st);
  }, [advanceToNextNormalGate]);

  // Vòng lặp tiến độ cổng lao tới, đếm ngược Nitro/Brake & tăng quãng đường chạy liên tục
  useEffect(() => {
    if (mode !== 'playing' || paused || pitStopOpen || phase !== 'approach') return;
    const id = setInterval(() => {
      if (pausedRef.current || resolvingRef.current) return;
      const st = raceStateRef.current;
      if (st.phase !== 'approach' || st.pitStopOpen) return;

      // Đếm ngược thời gian Nitro & Phanh Thời Gian
      setNitroRemainingMs((prev) => (prev > 0 ? Math.max(0, prev - TICK_MS) : 0));
      setBrakeRemainingMs((prev) => (prev > 0 ? Math.max(0, prev - TICK_MS) : 0));

      const baseTravelMs = computeGateTravelMs(
        st.ageGroup,
        st.gateIdx,
        st.combo,
        st.modifiers.travelTimeMult
      );
      const effectiveTravelMs = st.brakeActive ? baseTravelMs * 2 : baseTravelMs;
      const nextP = st.gateProgress + TICK_MS / effectiveTravelMs;

      const baseDistStep =
        st.ageGroup === 0 ? 1 : st.ageGroup === 1 ? 2 : 2 + Math.min(3, Math.floor(st.combo / 2));
      const distStep = Math.max(
        1,
        Math.round(baseDistStep * st.modifiers.distanceMult * (st.nitroActive ? 2 : 1))
      );

      if (nextP >= 1) {
        setGateProgress(1);
        const activeGate = st.checkpointGate ?? st.gates[st.gateIdx];
        if (activeGate?.type === 'turbo-scramble') {
          const wrongLane = activeGate.correctLane === 0 ? 1 : 0;
          resolveGateOutcome(false, wrongLane, false);
        } else {
          resolveCurrentGate(st.selectedLane, false);
        }
      } else {
        setGateProgress(nextP);
        setDistanceM((d) => d + distStep);
      }
    }, TICK_MS);

    return () => clearInterval(id);
  }, [mode, paused, pitStopOpen, phase, resolveCurrentGate, resolveGateOutcome]);

  // Phím tắt: ArrowLeft / ArrowRight chuyển làn, Enter / Space chốt nhanh
  useEffect(() => {
    if (mode !== 'playing') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (pausedRef.current) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const st = raceStateRef.current;
      if (st.phase !== 'approach' || st.pitStopOpen) return;

      const activeGate = st.checkpointGate ?? st.gates[st.gateIdx];
      if (!activeGate || activeGate.type === 'turbo-scramble') return;

      const key = e.key.toLowerCase();

      if (e.key === 'ArrowLeft' || key === 'a') {
        e.preventDefault();
        setSelectedLane((prev) => Math.max(0, prev - 1));
      } else if (e.key === 'ArrowRight' || key === 'd') {
        e.preventDefault();
        setSelectedLane((prev) => Math.min(st.activeLaneCount - 1, prev + 1));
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

  const powerupContext = useMemo<LanePowerupContext>(
    () => ({
      hasActiveShield: hasShield,
      nitroActive,
      brakeActive,
      magnetActive,
      laneCount: activeLaneCount,
      isCheckpoint: isCheckpointActive,
      isPaused: paused || pitStopOpen,
      phase: pitStopOpen ? 'pit-stop' : phase,
    }),
    [hasShield, nitroActive, brakeActive, magnetActive, activeLaneCount, isCheckpointActive, paused, pitStopOpen, phase]
  );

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
    const activeOptions = activeCheckpointPrompt
      ? activeCheckpointPrompt.options
      : currentGate?.options ?? [];
    const gateLabels =
      currentGate?.type === 'turbo-scramble'
        ? ['TURBO', 'SCRAMBLE', '⚡'].slice(0, activeLaneCount)
        : activeOptions.map((o) => o.label || o.word);
    const remainingPct = Math.max(0, Math.min(100, Math.round((1 - gateProgress) * 100)));
    const gateBadgeText = isCheckpointActive
      ? `🏁 Checkpoint ${checkpointStep + 1}/${checkpointGate?.checkpointPrompts?.length ?? 3}`
      : raceMode === 'endless'
      ? `Cổng ${gateIdx + 1} · ∞`
      : `Cổng ${Math.min(gates.length, gateIdx + 1)}/${gates.length}`;
    const gateKey = checkpointGate
      ? `cp-${checkpointGate.id}-step-${checkpointStep}`
      : currentGate
      ? `${currentGate.id}-${gateIdx}`
      : `empty-${gateIdx}`;
    const isScrambleGate = currentGate?.type === 'turbo-scramble';

    return (
      <div
        data-testid="lane-playing-view"
        data-age-group={ageGroup}
        data-lanes={activeLaneCount}
        data-lane-biome={currentBiome.id}
        data-race-mode={raceMode}
        className="wb-root min-h-[calc(100vh-4rem)] rounded-[24px] px-3 py-4 sm:px-6 sm:py-5 select-none"
      >
        {/* Thanh HUD Grand Prix v2 */}
        <LaneTopHud
          lives={lives}
          maxLives={maxLives}
          hasShield={hasShield}
          distanceM={distanceM}
          nextCheckpointM={nextCheckpointM}
          combo={combo}
          score={score}
          biome={currentBiome}
          ownedUpgrades={ownedUpgrades}
          gateBadgeText={gateBadgeText}
          onAbort={() => {
            if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
            resolvingRef.current = false;
            setPitStopOpen(false);
            setCheckpointGate(null);
            setMode('shell');
          }}
          soundOn={soundOn}
          onToggleSound={toggleSound}
          locale={locale}
        />

        <TavernBoard wrapperClassName="max-w-[920px]" showTorches={false}>
          <div className="relative space-y-3.5">
            {/* Thanh khoảng cách cổng & thông tin Biome */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] font-bold text-[#d6bfa3]">
                <span>
                  {AGE_GROUP_LABELS[ageGroup]} · {activeLaneCount} làn
                  {nitroActive ? ' · 🔥 NITRO x2' : ''}
                  {brakeActive ? ' · ⏱️ PHANH CHẬM' : ''}
                </span>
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

            {/* Canvas Pseudo-3D Pixel Road 5 Biomes */}
            <LanePixelCanvas
              laneCount={activeLaneCount}
              selectedLane={selectedLane}
              character={character}
              isPlaying={true}
              gateProgress={gateProgress}
              gateLabels={gateLabels}
              feedback={feedback}
              combo={combo}
              speedMultiplier={speedMultiplier}
              distanceM={distanceM}
              paused={paused || pitStopOpen}
              biomeId={currentBiome.id}
              nitroActive={nitroActive}
              shieldActive={hasShield}
              brakeActive={brakeActive}
              isCheckpoint={isCheckpointActive}
              hideOverlayBadges
              className="h-[195px] sm:h-[230px]"
            />

            {/* Sân khấu Cổng v2 (7 dạng thử thách) */}
            {currentGate && (
              <LaneGateStage
                key={gateKey}
                gate={currentGate}
                ageGroup={ageGroup}
                selectedLane={selectedLane}
                phase={phase}
                pickedLane={pickedLane}
                usedHint={usedHint}
                showHintBtn={modifiers.freeHintPerGate && currentGate.promptMode === 'listen'}
                magnetActive={magnetActive}
                disabled={paused || pitStopOpen}
                checkpointStep={checkpointStep}
                checkpointResults={checkpointResults}
                onSelectLane={(idx) => resolveCurrentGate(idx, true)}
                onScrambleSubmit={handleScrambleSubmit}
                onSpeak={(word) => soundService.speakWord(word)}
                onUseHint={() => setUsedHint(true)}
              />
            )}

            {/* Thanh Power-up 4 kỹ năng & Năng lượng */}
            <LanePowerupBar
              energy={energy}
              context={powerupContext}
              nitroCostMult={modifiers.nitroCostMult}
              disabled={paused || pitStopOpen || phase !== 'approach'}
              onActivate={handleActivatePowerup}
            />

            {/* Thanh điều khiển phụ cho điện thoại & gợi ý phím tắt */}
            {!isScrambleGate && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Sang trái"
                    disabled={paused || pitStopOpen || phase !== 'approach' || selectedLane <= 0}
                    onClick={() => setSelectedLane((p) => Math.max(0, p - 1))}
                    className="wb-btn inline-flex items-center gap-1 px-3 py-1.5 text-xs disabled:opacity-40"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    <span>Trái</span>
                  </button>
                  <button
                    type="button"
                    data-testid="lane-lock-btn"
                    disabled={paused || pitStopOpen || phase !== 'approach'}
                    onClick={() => resolveCurrentGate(selectedLane, true)}
                    className="wb-btn wb-btn-cta inline-flex items-center gap-1.5 px-4 py-1.5 text-xs"
                  >
                    <Check className="h-4 w-4" />
                    <span>Chốt làn</span>
                  </button>
                  <button
                    type="button"
                    aria-label="Sang phải"
                    disabled={
                      paused ||
                      pitStopOpen ||
                      phase !== 'approach' ||
                      selectedLane >= activeLaneCount - 1
                    }
                    onClick={() => setSelectedLane((p) => Math.min(activeLaneCount - 1, p + 1))}
                    className="wb-btn inline-flex items-center gap-1 px-3 py-1.5 text-xs disabled:opacity-40"
                  >
                    <span>Phải</span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
                <p className="text-[11px] font-semibold text-[#d6bfa3]">
                  Phím ← → chuyển làn · Enter / Space chốt nhanh · Phím 1–4 dùng Power-up
                </p>
              </div>
            )}

            {/* Trạm Pit-Stop nâng cấp xe sau mỗi Checkpoint 500m */}
            {pitStopOpen && (
              <LanePitStopModal
                checkpointM={pitStopCheckpointM}
                upgrades={pitStopDraft}
                onSelectUpgrade={handleSelectUpgrade}
                onSkip={handleSkipPitStop}
                disabled={paused}
                locale={locale}
              />
            )}

            {/* Màn phủ tạm dừng */}
            {paused && (
              <div
                data-testid="lane-paused-overlay"
                className="absolute inset-0 z-40 flex flex-col items-center justify-center rounded-xl bg-[#111524]/85 backdrop-blur-xs"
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
        subtitle="Grand Prix phản xạ từ vựng 5 chặng"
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
                {summary.livesLeft}/{summary.maxLives}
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
  const lobbyLaneCount: 2 | 3 = ageGroup === 0 ? 2 : 3;

  return (
    <PixelArenaShell
      arenaId="lane-runner"
      title="Đường Đua Pixel"
      subtitle="Grand Prix phản xạ từ vựng 5 chặng"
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
          <p className="font-extrabold text-[#ffd46b]">Chế độ Đường Đua Grand Prix Pixel theo nhóm tuổi:</p>
          <p>• <strong>0–3 tuổi:</strong> 2 làn rộng, hiện hình minh họa to + nghe phát âm tự động, xen kẽ ghép âm vị cơ bản.</p>
          <p>• <strong>4–6 tuổi:</strong> 3 làn tốc độ vừa, xen kẽ chọn nghĩa, âm vị, đúng/sai và ngữ cảnh.</p>
          <p>• <strong>7–10 tuổi:</strong> 3 làn tốc độ cao với 7 dạng cổng, 4 Power-up & Trạm nâng cấp Pit-Stop mỗi 500m.</p>
        </div>
      }
    >
      {activeTab === 'lobby' && (
        <div data-testid="lane-lobby" className="space-y-5">
          {/* Canvas Xem trước Đường Đua Pixel */}
          <LanePixelCanvas
            laneCount={lobbyLaneCount}
            selectedLane={lobbyLaneCount === 2 ? 0 : 1}
            character={character}
            isPlaying={false}
            combo={0}
            biomeId="neon"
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

          {/* Chọn 3 chế độ đường đua */}
          <LaneModeSelector
            mode={raceMode}
            onChange={setRaceMode}
            hardWordsCount={hardWordsCount}
          />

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
              {lobbyLaneCount} làn đua · Bấm phím ← → + Enter hoặc chạm trực tiếp vào làn.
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
