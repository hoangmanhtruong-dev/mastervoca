'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Flame, RotateCcw, Shield, Sparkles, Trophy } from 'lucide-react';
import { PixelArenaLeaderboard } from '@/components/games/pixelarena/PixelArenaLeaderboard';
import {
  PixelArenaShell,
  type PixelArenaTab,
} from '@/components/games/pixelarena/PixelArenaShell';
import { SurvivalTowerCanvas } from '@/components/games/pixelarena/SurvivalTowerCanvas';
import { TowerBossStage } from '@/components/games/endless/TowerBossStage';
import { TowerModeSelector } from '@/components/games/endless/TowerModeSelector';
import { TowerQuestBanner } from '@/components/games/endless/TowerQuestBanner';
import {
  TowerQuestionStage,
  type TowerQuestionAnswerDetail,
} from '@/components/games/endless/TowerQuestionStage';
import { TowerRelicModal } from '@/components/games/endless/TowerRelicModal';
import { TowerSkillBar } from '@/components/games/endless/TowerSkillBar';
import { TowerTopHud } from '@/components/games/endless/TowerTopHud';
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
import {
  buildBossShieldPrompts,
  buildHardWordsPool,
  buildTowerQuestion,
  buildTowerWordPool,
  getEffectiveDurationMs,
  isBossFloor,
  rollFloorQuest,
  type TowerBossPrompt,
  type TowerQuest,
  type TowerQuestion,
  type TowerQuestionType,
  type TowerRunMode,
  type TowerWordItem,
} from '@/lib/games/survivalTower';
import {
  canCastSkill,
  computeRelicModifiers,
  draftRelics,
  getEffectiveSkillCost,
  type TowerRelicDef,
  type TowerRelicId,
  type TowerSkillId,
} from '@/lib/games/survivalTowerRelics';
import { getTowerBiomeForWave } from '@/lib/games/towerBiomes';
import { loadBandEnrichment } from '@/lib/learning/vocabLoader';
import { soundService } from '@/services/soundService';
import { StorageService } from '@/services/storageService';
import type { GameProps } from '@/games/types';
import type { LevelBand, WordEnrichment } from '@/types/vocab';

const BASE_MAX_HEARTS = 3;
const TICK_MS = 100;
const MAX_ENERGY = 100;
const STARTING_ENERGY = 50;
const BASE_ENERGY_GAIN = 15;
const FREEZE_DURATION_MS = 5_000;
const HARD_WORDS_TARGET_FLOORS = 10;
const SPRINT_TARGET_FLOORS = 15;

export interface SurvivalBadgeDef {
  id: string;
  wave: number;
  title: string;
  desc: string;
  icon: string;
  requirementLabel?: string;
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
  {
    id: 'endless-boss-slayer',
    wave: 5,
    title: 'Dũng Sĩ Phá Khiên',
    desc: 'Đánh bại ít nhất 1 Mini-Boss tầng 5, 10 hoặc 15.',
    icon: '💥',
    requirementLabel: 'Hạ 1 Mini-Boss',
  },
  {
    id: 'endless-sprint-15',
    wave: 15,
    title: 'Chinh Phục 15 Tầng',
    desc: 'Hoàn thành chế độ Thử Thách 15 Tầng và hạ Đại Trùm Tầng 15.',
    icon: '🏆',
    requirementLabel: 'Thắng Sprint 15',
  },
  {
    id: 'endless-relic-master',
    wave: 15,
    title: 'Bậc Thầy Cổ Vật',
    desc: 'Thu thập từ 3 Cổ Vật trở lên trong cùng một lượt leo tháp.',
    icon: '💎',
    requirementLabel: 'Đủ 3 Cổ Vật',
  },
  {
    id: 'endless-hard-cleanser',
    wave: 10,
    title: 'Thanh Tẩy Sổ Tay',
    desc: 'Hoàn thành 10 tầng trong chế độ Thanh Tẩy Sổ Tay từ khó.',
    icon: '📓',
    requirementLabel: 'Thắng Sổ Tay 10',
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
      'Chạm đúng 1/2 hình hoặc điền chữ đầu để bắn tia năng lượng từ tháp canh.',
      'Chuỗi 3 câu đúng nhân x2 điểm, chuỗi 6 câu đúng nhân x3 điểm.',
    ],
  },
  1: {
    badge: '🦊 4–6 tuổi · Chọn 1/3 Từ & Ghép Vui',
    headline: 'Nhìn nghĩa tiếng Việt & hình gợi ý rồi chọn từ, ghép chữ hoặc nối cặp nhanh.',
    summary: 'Nhịp độ vừa phải, kết hợp nhìn – nghe – nhận diện mặt chữ cho bé mẫu giáo & lớp 1.',
    bullets: [
      'Xoay vòng nhiều dạng bài trực quan, gặp Mini-Boss mỗi 5 tầng để nhận Cổ Vật.',
      'Mất 1 tim khi chọn nhầm hoặc hết giờ; dùng Khiên Thành & Đóng Băng để cứu nguy.',
      'Mỗi câu đúng/sai tự động cập nhật lộ trình ôn SRS 3 mức.',
    ],
  },
  2: {
    badge: '⚔️ 7–10 tuổi · Leo Tháp 8 Dạng Bài & Boss',
    headline: 'Chinh phục 5 vùng sinh thái với 8 dạng bài tốc độ, Mini-Boss phá khiên & Cổ Vật.',
    summary: 'Thử thách phản xạ & chính tả toàn diện chuẩn Tiểu học, hỗ trợ phím tắt F1–F4 & 1–4.',
    bullets: [
      'Gõ từ, điền câu ngữ cảnh, ghép chữ, nối cặp và phán xét đúng/sai trước khi thiên thạch rơi.',
      'Mỗi 5 tầng đối đầu Mini-Boss phá khiên để chọn 1 trong 3 Cổ Vật tăng sức mạnh.',
      'Sạc Năng lượng để tung Đóng Băng, Khiên Thành, Sấm Sét và Gợi ý 50/50.',
    ],
  },
};

interface FeedbackState {
  kind: 'hit' | 'miss' | 'info';
  text: string;
}

interface RunSummary {
  outcome: 'gameover' | 'victory';
  mode: TowerRunMode;
  score: number;
  waveReached: number;
  maxCombo: number;
  correctCount: number;
  wrongCount: number;
  bossesDefeated: number;
  ownedRelics: TowerRelicId[];
  newlyUnlockedBadges: string[];
  isNewBest: boolean;
}

function getComboMultiplier(
  combo: number,
  tier2At = 3,
  tier3At = 6
): 1 | 2 | 3 {
  if (combo >= tier3At) return 3;
  if (combo >= tier2At) return 2;
  return 1;
}

const EndlessGame: React.FC<GameProps> = ({
  words,
  band,
  stats,
  paused = false,
  onStatsUpdate,
  onExit,
}) => {
  const { locale } = useLocale();

  const [meta, setMeta] = useState<PixelArenaMeta>(() => loadArenaMeta('endless'));
  const [activeTab, setActiveTab] = useState<PixelArenaTab>('lobby');
  const [phase, setPhase] = useState<'shell' | 'playing' | 'gameover' | 'victory'>('shell');

  // Lobby options
  const [runMode, setRunMode] = useState<TowerRunMode>('endless');
  const [varietyEnabled, setVarietyEnabled] = useState<boolean>(() => words.length >= 8);

  // Lazy-loaded enrichment map for context-cloze & reverse-recall mnemonics
  const [enrichmentMap, setEnrichmentMap] = useState<Record<string, WordEnrichment>>({});
  const loadedBandsRef = useRef<Set<LevelBand>>(new Set());

  useEffect(() => {
    const targetBands = new Set<LevelBand>();
    if (band) targetBands.add(band);
    for (const w of words) {
      if (w.band) targetBands.add(w.band);
    }

    let cancelled = false;
    for (const b of targetBands) {
      if (loadedBandsRef.current.has(b)) continue;
      loadedBandsRef.current.add(b);
      loadBandEnrichment(b)
        .then((data) => {
          if (!cancelled && data) {
            setEnrichmentMap((prev) => ({ ...prev, ...data }));
          }
        })
        .catch(() => {
          loadedBandsRef.current.delete(b);
        });
    }

    return () => {
      cancelled = true;
    };
  }, [words, band]);

  // Gameplay core state
  const [hearts, setHearts] = useState(BASE_MAX_HEARTS);
  const [wave, setWave] = useState(1);
  const [floorsCleared, setFloorsCleared] = useState(0);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [wrongCount, setWrongCount] = useState(0);
  const [question, setQuestion] = useState<TowerQuestion | null>(null);
  const [questionKey, setQuestionKey] = useState(0);
  const [durationMs, setDurationMs] = useState(12_000);
  const [remainingMs, setRemainingMs] = useState(12_000);
  const [usedHint, setUsedHint] = useState(false);
  const [freeHintUsedThisFloor, setFreeHintUsedThisFloor] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);
  const [hitSeq, setHitSeq] = useState(0);
  const [damageSeq, setDamageSeq] = useState(0);
  const [summary, setSummary] = useState<RunSummary | null>(null);

  // Expanded Wave 2+ state: Skills, Relics, Boss, Floor Quests
  const [energy, setEnergy] = useState(STARTING_ENERGY);
  const [freezeRemainingMs, setFreezeRemainingMs] = useState(0);
  const [shieldActive, setShieldActive] = useState(false);
  const [ownedRelics, setOwnedRelics] = useState<TowerRelicId[]>([]);
  const [relicDraftOptions, setRelicDraftOptions] = useState<TowerRelicDef[]>([]);
  const [bossPrompts, setBossPrompts] = useState<TowerBossPrompt[]>([]);
  const [bossPromptIndex, setBossPromptIndex] = useState(0);
  const [bossShieldsLeft, setBossShieldsLeft] = useState(0);
  const [bossDamaged, setBossDamaged] = useState(false);
  const [bossesDefeated, setBossesDefeated] = useState(0);
  const [floorQuest, setFloorQuest] = useState<TowerQuest | null>(null);
  const [questStatus, setQuestStatus] = useState<'active' | 'completed' | 'failed'>('active');

  const transitionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const questionLockRef = useRef(false);
  const lastTypeRef = useRef<TowerQuestionType | null>(null);
  const lastWordIdRef = useRef<string | null>(null);
  const runPoolRef = useRef<TowerWordItem[]>([]);

  const relicMods = useMemo(() => computeRelicModifiers(ownedRelics), [ownedRelics]);
  const maxHearts = BASE_MAX_HEARTS + relicMods.bonusMaxHearts;

  const hardWordsCount = useMemo(() => {
    const mistypedSet = new Set(stats.mistypedWordIds ?? []);
    const srs = stats.srs ?? {};
    let count = 0;
    const seen = new Set<string>();
    for (const w of words) {
      if (seen.has(w.id)) continue;
      seen.add(w.id);
      const entry = srs[w.id];
      if (mistypedSet.has(w.id) || (entry && (entry.box <= 2 || entry.wrong > 0))) {
        count += 1;
      }
    }
    return count;
  }, [words, stats]);

  const activePool = useMemo<TowerWordItem[]>(() => {
    const sourceWords =
      runMode === 'hard-words' ? buildHardWordsPool(words, stats, 8) : words;
    return buildTowerWordPool(sourceWords, meta.ageGroup, enrichmentMap);
  }, [words, stats, runMode, meta.ageGroup, enrichmentMap]);

  const clearPendingTransition = useCallback(() => {
    if (transitionTimerRef.current !== null) {
      clearTimeout(transitionTimerRef.current);
      transitionTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearPendingTransition, [clearPendingTransition]);

  const speakTarget = useCallback((word: string, age: PixelArenaAgeGroup) => {
    soundService.speakWord(word, undefined, age === 0 ? 0.84 : 0.95);
  }, []);

  const loadFloor = useCallback(
    (
      nextWave: number,
      age: PixelArenaAgeGroup,
      pool: readonly TowerWordItem[],
      mode: TowerRunMode,
      isVariety: boolean,
      relics: readonly TowerRelicId[]
    ) => {
      const mods = computeRelicModifiers(relics);
      questionLockRef.current = false;
      setUsedHint(false);
      setFreeHintUsedThisFloor(false);
      setFreezeRemainingMs(0);
      setFeedback(null);

      // Auto-shield relic trigger every 5 floors (on floor 6, 11, 16...)
      if (mods.autoShieldEveryFloors > 0 && nextWave > 1 && (nextWave - 1) % mods.autoShieldEveryFloors === 0) {
        setShieldActive(true);
      }

      if (isVariety) {
        const nextQuest = rollFloorQuest(nextWave, age);
        setFloorQuest(nextQuest);
        setQuestStatus('active');
      } else {
        setFloorQuest(null);
        setQuestStatus('active');
      }

      if (isVariety && isBossFloor(nextWave, mode)) {
        const prompts = buildBossShieldPrompts({
          pool,
          ageGroup: age,
          wave: nextWave,
          mode,
          enrichmentMap,
        });
        const strikeDur = getEffectiveDurationMs(
          age,
          nextWave,
          'pick-word',
          mods.durationMult * 1.15
        );
        setQuestion(null);
        setBossPrompts(prompts);
        setBossPromptIndex(0);
        setBossShieldsLeft(prompts.length);
        setBossDamaged(false);
        setDurationMs(strikeDur);
        setRemainingMs(strikeDur);
        if (age === 0 && prompts[0]) {
          speakTarget(prompts[0].target.word, age);
        }
        return;
      }

      const q = buildTowerQuestion({
        pool,
        ageGroup: age,
        wave: nextWave,
        lastWordId: lastWordIdRef.current,
        lastType: lastTypeRef.current,
        varietyEnabled: isVariety,
        durationMult: mods.durationMult,
        enrichmentMap,
      });
      lastWordIdRef.current = q.target.id;
      lastTypeRef.current = q.type;

      setBossPrompts([]);
      setBossPromptIndex(0);
      setBossShieldsLeft(0);
      setBossDamaged(false);
      setQuestion(q);
      setQuestionKey((k) => k + 1);
      setDurationMs(q.durationMs);
      setRemainingMs(q.durationMs);

      if (age === 0 || q.type === 'listen-picture') {
        speakTarget(q.target.word, age);
      }
    },
    [enrichmentMap, speakTarget]
  );

  const handleAgeChange = useCallback((nextAge: PixelArenaAgeGroup) => {
    const updated = saveArenaAgeGroup('endless', nextAge);
    setMeta(updated);
  }, []);

  const startGame = useCallback(() => {
    clearPendingTransition();
    const age = meta.ageGroup;
    const pool = activePool;
    runPoolRef.current = pool;
    lastTypeRef.current = null;
    lastWordIdRef.current = null;

    setHearts(BASE_MAX_HEARTS);
    setWave(1);
    setFloorsCleared(0);
    setScore(0);
    setCombo(0);
    setMaxCombo(0);
    setCorrectCount(0);
    setWrongCount(0);
    setEnergy(STARTING_ENERGY);
    setFreezeRemainingMs(0);
    setShieldActive(false);
    setOwnedRelics([]);
    setRelicDraftOptions([]);
    setBossPrompts([]);
    setBossPromptIndex(0);
    setBossShieldsLeft(0);
    setBossDamaged(false);
    setBossesDefeated(0);
    setSummary(null);
    setHitSeq(0);
    setDamageSeq(0);
    setPhase('playing');

    loadFloor(1, age, pool, runMode, varietyEnabled, []);
  }, [clearPendingTransition, meta.ageGroup, activePool, runMode, varietyEnabled, loadFloor]);

  const finishRun = useCallback(
    (params: {
      outcome: 'gameover' | 'victory';
      finalScore: number;
      finalFloors: number;
      finalMaxCombo: number;
      finalCorrect: number;
      finalWrong: number;
      finalBosses: number;
      finalRelics: TowerRelicId[];
    }) => {
      clearPendingTransition();
      const {
        outcome,
        finalScore,
        finalFloors,
        finalMaxCombo,
        finalCorrect,
        finalWrong,
        finalBosses,
        finalRelics,
      } = params;

      const badgeIdsUnlocked: string[] = [];
      for (const b of SURVIVAL_BADGES) {
        if (b.id === 'endless-boss-slayer') {
          if (finalBosses >= 1) badgeIdsUnlocked.push(b.id);
        } else if (b.id === 'endless-sprint-15') {
          if (outcome === 'victory' && runMode === 'sprint-15') badgeIdsUnlocked.push(b.id);
        } else if (b.id === 'endless-relic-master') {
          if (finalRelics.length >= 3) badgeIdsUnlocked.push(b.id);
        } else if (b.id === 'endless-hard-cleanser') {
          if (outcome === 'victory' && runMode === 'hard-words') badgeIdsUnlocked.push(b.id);
        } else if (finalFloors >= b.wave) {
          badgeIdsUnlocked.push(b.id);
        }
      }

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
        outcome,
        mode: runMode,
        score: finalScore,
        waveReached: finalFloors,
        maxCombo: finalMaxCombo,
        correctCount: finalCorrect,
        wrongCount: finalWrong,
        bossesDefeated: finalBosses,
        ownedRelics: finalRelics,
        newlyUnlockedBadges: runResult.newlyUnlockedBadges,
        isNewBest: runResult.isNewBest,
      });
      setPhase(outcome);
    },
    [clearPendingTransition, onStatsUpdate, runMode]
  );

  const isBossMode = bossPrompts.length > 0;
  const isActiveBoss = isBossMode && bossShieldsLeft > 0;
  const activeBossPrompt = isActiveBoss ? bossPrompts[bossPromptIndex] : undefined;

  const evaluateNormalQuest = useCallback(
    (assisted: boolean): { bonusScore: number; bonusEnergy: number } => {
      if (!floorQuest || questStatus !== 'active') {
        return { bonusScore: 0, bonusEnergy: 0 };
      }
      let completed = false;
      if (floorQuest.kind === 'fast-answer') {
        completed = durationMs > 0 && remainingMs / durationMs > 0.5;
      } else if (floorQuest.kind === 'no-hint') {
        completed = !assisted && !usedHint;
      } else if (floorQuest.kind === 'keep-combo') {
        completed = true;
      }

      if (completed) {
        setQuestStatus('completed');
        return {
          bonusScore: floorQuest.bonusScore,
          bonusEnergy: floorQuest.bonusEnergy,
        };
      }
      setQuestStatus('failed');
      return { bonusScore: 0, bonusEnergy: 0 };
    },
    [floorQuest, questStatus, durationMs, remainingMs, usedHint]
  );

  const handleCorrectNormal = useCallback(
    (item: TowerWordItem, assisted: boolean) => {
      if (questionLockRef.current || phase !== 'playing' || !question) return;
      questionLockRef.current = true;

      const nextCombo = combo + 1;
      const nextMaxCombo = Math.max(maxCombo, nextCombo);
      const mult = getComboMultiplier(nextCombo, relicMods.comboTier2At, relicMods.comboTier3At);
      const speedBonus = Math.round((Math.max(0, remainingMs) / Math.max(1, durationMs)) * 25);
      const questBonus = evaluateNormalQuest(assisted);
      const gained =
        Math.round((100 * mult + speedBonus) * relicMods.scoreMult) + questBonus.bonusScore;
      const nextScore = score + gained;
      const nextFloors = floorsCleared + 1;
      const nextWave = wave + 1;
      const nextCorrect = correctCount + 1;
      const energyGain =
        Math.round(BASE_ENERGY_GAIN * relicMods.energyGainMult) + questBonus.bonusEnergy;

      setCombo(nextCombo);
      setMaxCombo(nextMaxCombo);
      setScore(nextScore);
      setFloorsCleared(nextFloors);
      setWave(nextWave);
      setCorrectCount(nextCorrect);
      setEnergy((e) => Math.min(MAX_ENERGY, e + energyGain));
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
        assisted || usedHint ? 'assisted' : 'self'
      );
      onStatsUpdate(updatedStats);

      const isVictoryNow =
        (runMode === 'sprint-15' && nextFloors >= SPRINT_TARGET_FLOORS) ||
        (runMode === 'hard-words' && nextFloors >= HARD_WORDS_TARGET_FLOORS);

      clearPendingTransition();
      if (isVictoryNow) {
        transitionTimerRef.current = setTimeout(() => {
          finishRun({
            outcome: 'victory',
            finalScore: nextScore,
            finalFloors: nextFloors,
            finalMaxCombo: nextMaxCombo,
            finalCorrect: nextCorrect,
            finalWrong: wrongCount,
            finalBosses: bossesDefeated,
            finalRelics: ownedRelics,
          });
        }, 420);
        return;
      }

      transitionTimerRef.current = setTimeout(() => {
        const pool = runPoolRef.current.length > 0 ? runPoolRef.current : activePool;
        loadFloor(nextWave, meta.ageGroup, pool, runMode, varietyEnabled, ownedRelics);
      }, 420);
    },
    [
      phase,
      question,
      combo,
      maxCombo,
      relicMods,
      remainingMs,
      durationMs,
      evaluateNormalQuest,
      score,
      floorsCleared,
      wave,
      correctCount,
      usedHint,
      onStatsUpdate,
      runMode,
      clearPendingTransition,
      finishRun,
      wrongCount,
      bossesDefeated,
      ownedRelics,
      activePool,
      loadFloor,
      meta.ageGroup,
      varietyEnabled,
    ]
  );

  const handleMiss = useCallback(
    (item: TowerWordItem, reason: 'wrong' | 'timeout', isBoss: boolean) => {
      if (questionLockRef.current || phase !== 'playing') return;
      questionLockRef.current = true;

      const updatedStats = StorageService.recordBossWordOutcome(item.id, 'wrong');
      onStatsUpdate(updatedStats);

      // 1. Aegis Shield blocks damage without losing heart or combo
      if (shieldActive) {
        setShieldActive(false);
        setDamageSeq((n) => n + 1);
        setFeedback({
          kind: 'info',
          text: `🛡️ Khiên Thành đã đỡ đòn! Đáp án: "${item.word}"`,
        });
        soundService.playBossWrongSound(false);

        clearPendingTransition();
        transitionTimerRef.current = setTimeout(() => {
          if (isBoss) {
            const strikeDur = getEffectiveDurationMs(
              meta.ageGroup,
              wave,
              'pick-word',
              relicMods.durationMult * 1.15
            );
            questionLockRef.current = false;
            setFeedback(null);
            setDurationMs(strikeDur);
            setRemainingMs(strikeDur);
          } else {
            const pool = runPoolRef.current.length > 0 ? runPoolRef.current : activePool;
            loadFloor(wave, meta.ageGroup, pool, runMode, varietyEnabled, ownedRelics);
          }
        }, 650);
        return;
      }

      // 2. Lucky Clover 25% dodge chance
      if (relicMods.dodgeChance > 0 && Math.random() < relicMods.dodgeChance) {
        setDamageSeq((n) => n + 1);
        setFeedback({
          kind: 'info',
          text: `🍀 Cỏ Bốn Lá đã giúp bạn né mất Tim! Đáp án: "${item.word}"`,
        });
        soundService.playBossWrongSound(false);

        clearPendingTransition();
        transitionTimerRef.current = setTimeout(() => {
          if (isBoss) {
            const strikeDur = getEffectiveDurationMs(
              meta.ageGroup,
              wave,
              'pick-word',
              relicMods.durationMult * 1.15
            );
            questionLockRef.current = false;
            setFeedback(null);
            setDurationMs(strikeDur);
            setRemainingMs(strikeDur);
          } else {
            const pool = runPoolRef.current.length > 0 ? runPoolRef.current : activePool;
            loadFloor(wave, meta.ageGroup, pool, runMode, varietyEnabled, ownedRelics);
          }
        }, 650);
        return;
      }

      // 3. Take 1 heart of damage
      const nextHearts = Math.max(0, hearts - 1);
      const nextWrong = wrongCount + 1;

      setHearts(nextHearts);
      setCombo(0);
      setWrongCount(nextWrong);
      setDamageSeq((n) => n + 1);
      if (isBoss) {
        setBossDamaged(true);
      }
      if (floorQuest && questStatus === 'active') {
        setQuestStatus('failed');
      }
      setFeedback({
        kind: 'miss',
        text:
          reason === 'timeout'
            ? `💥 Hết giờ! Đáp án: "${item.word}" (${item.vi})`
            : `💔 Chưa đúng! Đáp án: "${item.word}"`,
      });

      soundService.playBossWrongSound(true);

      clearPendingTransition();
      if (nextHearts <= 0) {
        transitionTimerRef.current = setTimeout(() => {
          finishRun({
            outcome: 'gameover',
            finalScore: score,
            finalFloors: floorsCleared,
            finalMaxCombo: maxCombo,
            finalCorrect: correctCount,
            finalWrong: nextWrong,
            finalBosses: bossesDefeated,
            finalRelics: ownedRelics,
          });
        }, 500);
      } else {
        transitionTimerRef.current = setTimeout(() => {
          if (isBoss) {
            const strikeDur = getEffectiveDurationMs(
              meta.ageGroup,
              wave,
              'pick-word',
              relicMods.durationMult * 1.15
            );
            questionLockRef.current = false;
            setFeedback(null);
            setDurationMs(strikeDur);
            setRemainingMs(strikeDur);
          } else {
            const pool = runPoolRef.current.length > 0 ? runPoolRef.current : activePool;
            loadFloor(wave, meta.ageGroup, pool, runMode, varietyEnabled, ownedRelics);
          }
        }, 700);
      }
    },
    [
      phase,
      onStatsUpdate,
      shieldActive,
      clearPendingTransition,
      meta.ageGroup,
      wave,
      relicMods.durationMult,
      relicMods.dodgeChance,
      activePool,
      loadFloor,
      runMode,
      varietyEnabled,
      ownedRelics,
      hearts,
      wrongCount,
      floorQuest,
      questStatus,
      finishRun,
      score,
      floorsCleared,
      maxCombo,
      correctCount,
      bossesDefeated,
    ]
  );

  const handleBossStrike = useCallback(
    (correct: boolean, assistedOverride = false) => {
      if (questionLockRef.current || phase !== 'playing' || !activeBossPrompt) return;

      if (!correct) {
        handleMiss(activeBossPrompt.target, 'wrong', true);
        return;
      }

      questionLockRef.current = true;
      const nextCombo = combo + 1;
      const nextMaxCombo = Math.max(maxCombo, nextCombo);
      const mult = getComboMultiplier(nextCombo, relicMods.comboTier2At, relicMods.comboTier3At);
      const speedBonus = Math.round((Math.max(0, remainingMs) / Math.max(1, durationMs)) * 25);
      const strikeScore = Math.round((100 * mult + speedBonus) * relicMods.scoreMult);
      const nextShields = Math.max(0, bossShieldsLeft - 1);
      const nextCorrect = correctCount + 1;
      const isAssisted = assistedOverride || usedHint;

      const updatedStats = StorageService.recordBossWordOutcome(
        activeBossPrompt.target.id,
        isAssisted ? 'assisted' : 'self'
      );
      onStatsUpdate(updatedStats);

      soundService.playBossCorrectSound(nextCombo);
      setCombo(nextCombo);
      setMaxCombo(nextMaxCombo);
      setCorrectCount(nextCorrect);
      setBossShieldsLeft(nextShields);
      setHitSeq((n) => n + 1);

      if (nextShields > 0) {
        const energyGain = Math.round(BASE_ENERGY_GAIN * relicMods.energyGainMult);
        setScore((s) => s + strikeScore);
        setEnergy((e) => Math.min(MAX_ENERGY, e + energyGain));
        setFeedback({
          kind: 'hit',
          text: `💥 Vỡ 1 khiên Boss! Còn ${nextShields} khiên (+${strikeScore} điểm)`,
        });

        clearPendingTransition();
        transitionTimerRef.current = setTimeout(() => {
          const nextIdx = (bossPromptIndex + 1) % bossPrompts.length;
          const strikeDur = getEffectiveDurationMs(
            meta.ageGroup,
            wave,
            'pick-word',
            relicMods.durationMult * 1.15
          );
          questionLockRef.current = false;
          setBossPromptIndex(nextIdx);
          setUsedHint(false);
          setFeedback(null);
          setDurationMs(strikeDur);
          setRemainingMs(strikeDur);
          if (meta.ageGroup === 0 && bossPrompts[nextIdx]) {
            speakTarget(bossPrompts[nextIdx].target.word, 0);
          }
        }, 380);
        return;
      }

      // Boss defeated!
      let bossCleanScore = 0;
      let bossCleanEnergy = 0;
      if (floorQuest && floorQuest.kind === 'boss-clean' && questStatus === 'active') {
        if (!bossDamaged) {
          setQuestStatus('completed');
          bossCleanScore = floorQuest.bonusScore;
          bossCleanEnergy = floorQuest.bonusEnergy;
        } else {
          setQuestStatus('failed');
        }
      }

      const totalBossBonus = 250 + bossCleanScore;
      const nextScore = score + strikeScore + totalBossBonus;
      const nextFloors = floorsCleared + 1;
      const nextBosses = bossesDefeated + 1;
      const energyGain =
        Math.round((BASE_ENERGY_GAIN + 20) * relicMods.energyGainMult) + bossCleanEnergy;

      setScore(nextScore);
      setFloorsCleared(nextFloors);
      setBossesDefeated(nextBosses);
      setEnergy((e) => Math.min(MAX_ENERGY, e + energyGain));
      setFeedback({
        kind: 'hit',
        text: `👑 Hạ gục Mini-Boss Tầng ${wave}! +${strikeScore + totalBossBonus} điểm`,
      });
      soundService.playBossStreakFanfare(6);

      const isVictoryNow =
        (runMode === 'sprint-15' && wave >= SPRINT_TARGET_FLOORS) ||
        (runMode === 'hard-words' && wave >= HARD_WORDS_TARGET_FLOORS);

      clearPendingTransition();
      if (isVictoryNow) {
        transitionTimerRef.current = setTimeout(() => {
          finishRun({
            outcome: 'victory',
            finalScore: nextScore,
            finalFloors: nextFloors,
            finalMaxCombo: nextMaxCombo,
            finalCorrect: nextCorrect,
            finalWrong: wrongCount,
            finalBosses: nextBosses,
            finalRelics: ownedRelics,
          });
        }, 500);
        return;
      }

      const drafted = draftRelics(ownedRelics, 3);
      transitionTimerRef.current = setTimeout(() => {
        if (drafted.length > 0) {
          setRelicDraftOptions(drafted);
          setFeedback(null);
        } else {
          const nextWave = wave + 1;
          setWave(nextWave);
          const pool = runPoolRef.current.length > 0 ? runPoolRef.current : activePool;
          loadFloor(nextWave, meta.ageGroup, pool, runMode, varietyEnabled, ownedRelics);
        }
      }, 450);
    },
    [
      phase,
      activeBossPrompt,
      handleMiss,
      combo,
      maxCombo,
      relicMods,
      remainingMs,
      durationMs,
      bossShieldsLeft,
      correctCount,
      usedHint,
      onStatsUpdate,
      clearPendingTransition,
      bossPromptIndex,
      bossPrompts,
      meta.ageGroup,
      wave,
      speakTarget,
      floorQuest,
      questStatus,
      bossDamaged,
      score,
      floorsCleared,
      bossesDefeated,
      runMode,
      finishRun,
      wrongCount,
      ownedRelics,
      activePool,
      loadFloor,
      varietyEnabled,
    ]
  );

  const handleSelectRelic = useCallback(
    (relic: TowerRelicDef) => {
      const nextRelics = ownedRelics.includes(relic.id)
        ? ownedRelics
        : [...ownedRelics, relic.id];
      setOwnedRelics(nextRelics);
      setRelicDraftOptions([]);

      if (relic.id === 'crystal-heart') {
        const nextMax = BASE_MAX_HEARTS + computeRelicModifiers(nextRelics).bonusMaxHearts;
        setHearts((h) => Math.min(nextMax, h + 1));
      } else if (relic.id === 'aegis-regen') {
        setShieldActive(true);
      }

      const nextWave = wave + 1;
      setWave(nextWave);
      const pool = runPoolRef.current.length > 0 ? runPoolRef.current : activePool;
      loadFloor(nextWave, meta.ageGroup, pool, runMode, varietyEnabled, nextRelics);
    },
    [ownedRelics, wave, activePool, loadFloor, meta.ageGroup, runMode, varietyEnabled]
  );

  const handleSkipRelic = useCallback(() => {
    setRelicDraftOptions([]);
    const nextWave = wave + 1;
    setWave(nextWave);
    const pool = runPoolRef.current.length > 0 ? runPoolRef.current : activePool;
    loadFloor(nextWave, meta.ageGroup, pool, runMode, varietyEnabled, ownedRelics);
  }, [wave, activePool, loadFloor, meta.ageGroup, runMode, varietyEnabled, ownedRelics]);

  const handleQuestionAnswer = useCallback(
    (correct: boolean, detail?: TowerQuestionAnswerDetail) => {
      if (!question || paused || feedback !== null || relicDraftOptions.length > 0) return;
      if (correct) {
        handleCorrectNormal(question.target, Boolean(detail?.assisted));
      } else {
        handleMiss(question.target, 'wrong', false);
      }
    },
    [question, paused, feedback, relicDraftOptions.length, handleCorrectNormal, handleMiss]
  );

  const handleCastSkill = useCallback(
    (skillId: TowerSkillId) => {
      if (phase !== 'playing' || paused || feedback !== null || relicDraftOptions.length > 0) {
        return;
      }

      const freeHintAvailable = relicMods.freeHintPerFloor && !freeHintUsedThisFloor;
      const ctx = {
        freezeActive: freezeRemainingMs > 0,
        shieldActive,
        hintUsed: usedHint,
        freeHintAvailable,
        isBossFloor: isActiveBoss,
        locked: questionLockRef.current,
      };
      if (!canCastSkill(skillId, energy, ctx)) return;

      const cost = getEffectiveSkillCost(skillId, ctx);
      setEnergy((e) => Math.max(0, e - cost));

      if (skillId === 'freeze') {
        setFreezeRemainingMs(FREEZE_DURATION_MS);
        soundService.playBossCorrectSound(1);
        return;
      }

      if (skillId === 'shield') {
        setShieldActive(true);
        soundService.playBossCorrectSound(1);
        return;
      }

      if (skillId === 'hint') {
        setUsedHint(true);
        if (freeHintAvailable) {
          setFreeHintUsedThisFloor(true);
        }
        soundService.playBossCorrectSound(1);
        return;
      }

      if (skillId === 'lightning') {
        if (isActiveBoss && activeBossPrompt) {
          handleBossStrike(true, true);
        } else if (question) {
          handleCorrectNormal(question.target, true);
        }
      }
    },
    [
      phase,
      paused,
      feedback,
      relicDraftOptions.length,
      relicMods.freeHintPerFloor,
      freeHintUsedThisFloor,
      freezeRemainingMs,
      shieldActive,
      usedHint,
      isActiveBoss,
      energy,
      activeBossPrompt,
      handleBossStrike,
      question,
      handleCorrectNormal,
    ]
  );

  // Countdown + freeze timer while playing
  const isTimerFrozen = freezeRemainingMs > 0;
  const isModalOpen = relicDraftOptions.length > 0;

  const remainingMsRef = useRef(remainingMs);
  const timeoutHandlerRef = useRef<() => void>(() => {});

  useEffect(() => {
    remainingMsRef.current = remainingMs;
  }, [remainingMs]);

  useEffect(() => {
    timeoutHandlerRef.current = () => {
      if (isActiveBoss && activeBossPrompt) {
        handleMiss(activeBossPrompt.target, 'timeout', true);
      } else if (question) {
        handleMiss(question.target, 'timeout', false);
      }
    };
  }, [isActiveBoss, activeBossPrompt, question, handleMiss]);

  useEffect(() => {
    if (
      phase !== 'playing' ||
      paused ||
      isModalOpen ||
      feedback !== null ||
      (!question && !isActiveBoss)
    ) {
      return;
    }

    const timer = setInterval(() => {
      if (isTimerFrozen) {
        setFreezeRemainingMs((prev) => Math.max(0, prev - TICK_MS));
        return;
      }
      const next = Math.max(0, remainingMsRef.current - TICK_MS);
      remainingMsRef.current = next;
      setRemainingMs(next);
      if (next <= 0) {
        timeoutHandlerRef.current();
      }
    }, TICK_MS);

    return () => clearInterval(timer);
  }, [phase, paused, isModalOpen, feedback, question, isActiveBoss, isTimerFrozen]);

  const returnToLobby = useCallback(() => {
    clearPendingTransition();
    setRelicDraftOptions([]);
    setPhase('shell');
    setActiveTab('lobby');
  }, [clearPendingTransition]);

  const activeRule = AGE_RULE_COPY[meta.ageGroup];
  const currentBiome = getTowerBiomeForWave(wave);
  const dangerProgress =
    durationMs > 0 ? Math.max(0, Math.min(1, 1 - remainingMs / durationMs)) : 0;
  const comboMult = getComboMultiplier(combo, relicMods.comboTier2At, relicMods.comboTier3At);

  // ─── PLAYING PHASE ───
  if (phase === 'playing' && (question || isBossMode || isModalOpen)) {
    const targetBadge = isBossMode
      ? '👑 BOSS'
      : meta.ageGroup === 0
      ? '🔊 Nghe & Chạm'
      : question?.target.emoji;

    return (
      <div
        data-testid="endless-playing"
        data-biome={currentBiome.id}
        style={{ '--tower-accent': currentBiome.accent } as React.CSSProperties}
        className="wb-root min-h-[calc(100vh-4rem)] rounded-[24px] px-3 py-4 sm:px-6 sm:py-6"
      >
        <div className="mx-auto max-w-[920px] space-y-3.5">
          {/* Top Battle HUD */}
          <TowerTopHud
            wave={wave}
            hearts={hearts}
            maxHearts={maxHearts}
            combo={combo}
            comboMult={comboMult}
            score={score}
            locale={locale}
            biome={currentBiome}
            shieldActive={shieldActive}
            ownedRelics={ownedRelics}
            mode={runMode}
            onExit={returnToLobby}
          />

          {/* Floor Mini-Quest Banner */}
          {varietyEnabled && floorQuest && (
            <TowerQuestBanner
              quest={floorQuest}
              current={questStatus === 'completed' ? floorQuest.targetValue : 0}
              completed={questStatus === 'completed'}
              failed={questStatus === 'failed'}
            />
          )}

          {/* Main Tower Battle Board */}
          <div className="wb-wood-board space-y-3.5 p-4 sm:p-6">
            <SurvivalTowerCanvas
              mode="playing"
              wave={wave}
              hearts={hearts}
              maxHearts={maxHearts}
              combo={combo}
              dangerProgress={dangerProgress}
              targetBadge={targetBadge}
              hitSeq={hitSeq}
              damageSeq={damageSeq}
              biomeId={currentBiome.id}
              isBossFloor={isActiveBoss}
              bossShields={bossShieldsLeft}
              bossMaxShields={bossPrompts.length}
              shieldActive={shieldActive}
              freezeActive={isTimerFrozen}
              hideOverlayBadges
            />

            {/* Countdown Danger Bar */}
            <div>
              <div className="mb-1 flex items-center justify-between text-[11px] font-bold text-[#d6bfa3]">
                <span>
                  {isTimerFrozen
                    ? `❄️ Đang Đóng Băng · ${(freezeRemainingMs / 1000).toFixed(1)}s`
                    : `${AGE_GROUP_LABELS[meta.ageGroup]} · ${currentBiome.emoji} ${currentBiome.name}`}
                </span>
                <span className="font-mono tabular-nums">
                  {(remainingMs / 1000).toFixed(1)}s
                </span>
              </div>
              <div className="wb-track">
                <div
                  className="h-full transition-all duration-100"
                  style={{
                    width: `${Math.max(0, Math.min(100, (remainingMs / Math.max(1, durationMs)) * 100))}%`,
                    background: isTimerFrozen
                      ? '#38bdf8'
                      : dangerProgress > 0.72
                      ? '#f43f5e'
                      : combo >= 6
                      ? '#38bdf8'
                      : currentBiome.accent,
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
                className={`rounded-lg border-2 px-3.5 py-2 text-center text-sm font-black ${
                  feedback.kind === 'hit'
                    ? 'border-[#34d399] bg-[#064e3b]/80 text-[#a7f3d0]'
                    : feedback.kind === 'info'
                    ? 'border-[#38bdf8] bg-[#0c4a6e]/80 text-[#bae6fd]'
                    : 'border-[#fb7185] bg-[#881337]/80 text-[#fecdd3]'
                }`}
              >
                {feedback.text}
              </div>
            )}

            {/* Boss Stage OR 8-Mechanic Question Stage */}
            <div>
              {isBossMode ? (
                <TowerBossStage
                  wave={wave}
                  biomeName={currentBiome.name}
                  prompts={bossPrompts}
                  currentIndex={bossPromptIndex}
                  shieldsLeft={bossShieldsLeft}
                  maxShields={bossPrompts.length}
                  ageGroup={meta.ageGroup}
                  disabled={feedback !== null || paused || isModalOpen}
                  hintActive={usedHint}
                  onStrike={(ok) => handleBossStrike(ok, false)}
                  onSpeak={(w) => speakTarget(w, meta.ageGroup)}
                />
              ) : (
                question && (
                  <TowerQuestionStage
                    key={questionKey}
                    question={question}
                    ageGroup={meta.ageGroup}
                    disabled={feedback !== null || paused || isModalOpen}
                    hintActive={usedHint}
                    onAnswer={handleQuestionAnswer}
                    onSpeak={(w) => speakTarget(w, meta.ageGroup)}
                  />
                )
              )}
            </div>

            {/* Active Skill Bar */}
            {varietyEnabled && (
              <TowerSkillBar
                energy={energy}
                maxEnergy={MAX_ENERGY}
                disabled={feedback !== null || paused || isModalOpen}
                freezeActive={isTimerFrozen}
                shieldActive={shieldActive}
                hintUsed={usedHint}
                freeHintAvailable={relicMods.freeHintPerFloor && !freeHintUsedThisFloor}
                isBossFloor={isActiveBoss}
                onCastSkill={handleCastSkill}
              />
            )}
          </div>
        </div>

        {/* Post-Boss Relic Draft Modal */}
        <TowerRelicModal
          open={isModalOpen}
          wave={wave}
          options={relicDraftOptions}
          onSelect={handleSelectRelic}
          onSkip={handleSkipRelic}
        />
      </div>
    );
  }

  // ─── GAME OVER / VICTORY SUMMARY PHASE ───
  if ((phase === 'gameover' || phase === 'victory') && summary) {
    const isVictory = summary.outcome === 'victory';
    const summaryBiome = getTowerBiomeForWave(Math.max(1, summary.waveReached));
    const totalAnswered = summary.correctCount + summary.wrongCount;
    const accuracy =
      totalAnswered > 0 ? Math.round((summary.correctCount / totalAnswered) * 100) : 0;
    const unlockedBadgeObjects = SURVIVAL_BADGES.filter((b) =>
      summary.newlyUnlockedBadges.includes(b.id)
    );

    return (
      <div
        data-testid={isVictory ? 'endless-victory' : 'endless-gameover'}
        data-biome={summaryBiome.id}
        className="wb-root min-h-[calc(100vh-4rem)] rounded-[24px] px-3 py-4 sm:px-6 sm:py-6"
      >
        <div className="mx-auto max-w-[760px]">
          <div className="wb-wood-board space-y-5 p-5 sm:p-7">
            <div className="text-center">
              <p className="font-mono text-xs font-extrabold uppercase tracking-[0.16em] text-[#ffd46b]">
                Tháp Sinh Tồn Pixel · {isVictory ? 'Chiến Thắng' : 'Tổng Kết'}
              </p>
              <h2 className="mt-1 inline-flex items-center justify-center gap-2 text-2xl font-black text-[#fff3de] sm:text-3xl">
                {isVictory ? (
                  <>
                    <Trophy className="h-7 w-7 text-[#ffd46b]" />
                    <span>
                      {summary.mode === 'sprint-15'
                        ? 'Chinh Phục Đỉnh 15 Tầng!'
                        : 'Thanh Tẩy Sổ Tay Thành Công!'}
                    </span>
                  </>
                ) : (
                  <span>🏰 Tường thành đã hết tim!</span>
                )}
              </h2>
              {summary.isNewBest && summary.score > 0 && (
                <div className="mt-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ffd46b] px-3 py-1 text-xs font-black text-[#1c1008]">
                    <Sparkles className="h-3.5 w-3.5" />
                    Kỷ lục cá nhân mới!
                  </span>
                </div>
              )}
            </div>

            <SurvivalTowerCanvas
              mode={isVictory ? 'lobby' : 'gameover'}
              wave={Math.max(1, summary.waveReached)}
              hearts={isVictory ? Math.max(1, hearts) : 0}
              maxHearts={maxHearts}
              combo={isVictory ? summary.maxCombo : 0}
              biomeId={summaryBiome.id}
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
  const lobbyBiome = getTowerBiomeForWave(Math.max(1, meta.bestMetric));

  return (
    <PixelArenaShell
      arenaId="endless"
      title="Tháp Sinh Tồn Pixel"
      subtitle="5 Vùng Sinh Thái · 8 Dạng Bài · Mini-Boss & Cổ Vật"
      badgeLetter="S"
      accentColor="#f59e0b"
      activeTab={activeTab}
      onTabChange={setActiveTab}
      ageGroup={meta.ageGroup}
      onAgeChange={handleAgeChange}
      onExit={onExit}
      settingsExtra={
        <div className="wb-row-box p-4 text-xs font-semibold leading-relaxed text-[#d6bfa3]">
          <p className="font-black text-[#fff3de]">Cơ chế Tháp Sinh Tồn Pixel v2:</p>
          <p className="mt-1">
            Mỗi 5 tầng đổi 1 vùng sinh thái mới (Đá Cổ · Băng Giá · Dung Nham · Pháo Đài Mây · Đỉnh
            Vũ Trụ) và gặp Mini-Boss phá khiên để chọn Cổ Vật. Sạc Năng lượng để tung 4 kỹ năng chủ
            động (F1–F4).
          </p>
        </div>
      }
    >
      {activeTab === 'lobby' && (
        <div data-testid="endless-lobby" data-biome={lobbyBiome.id} className="space-y-5">
          <SurvivalTowerCanvas
            mode="lobby"
            wave={Math.max(1, meta.bestMetric)}
            hearts={BASE_MAX_HEARTS}
            maxHearts={BASE_MAX_HEARTS}
            combo={0}
            biomeId={lobbyBiome.id}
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

          {/* 3-Mode Selector */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-mono text-xs font-extrabold uppercase tracking-[0.14em] text-[#ffd46b]">
                Chọn chế độ leo tháp
              </p>
              <button
                type="button"
                data-testid="tower-variety-toggle"
                aria-pressed={varietyEnabled}
                onClick={() => setVarietyEnabled((v) => !v)}
                className={`rounded-lg border-2 px-3 py-1 text-xs font-black transition-all ${
                  varietyEnabled
                    ? 'border-[#ffd46b] bg-[#5c361c] text-[#ffd46b]'
                    : 'border-[#574133] bg-[#2a180d] text-[#d6bfa3]'
                }`}
              >
                {varietyEnabled ? '✨ Đa dạng 8 dạng bài' : '⌨️ Thuần gõ cổ điển'}
              </button>
            </div>
            <TowerModeSelector
              value={runMode}
              onChange={setRunMode}
              hardWordsCount={hardWordsCount}
            />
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
                        {unlocked
                          ? 'Đã mở khóa'
                          : badge.requirementLabel ?? `Mốc Tầng ${badge.wave}`}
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
