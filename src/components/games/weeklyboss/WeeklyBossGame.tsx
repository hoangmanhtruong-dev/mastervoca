'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import './weeklyboss.css';
import type { GameProps } from '@/games/types';
import { StorageService } from '@/services/storageService';
import { soundService } from '@/services/soundService';
import { AuthService } from '@/services/authService';
import { isBackendConfigured } from '@/lib/core/supabase';
import { useLocale } from '@/i18n/LocaleProvider';
import { isoWeekKey, localDateString } from '@/lib/core/dates';
import { formatInt } from '@/lib/core/format';
import {
  AGE_LABELS,
  ARENA_PHASES,
  buildBossDeckWithOptions,
  buildReviewQueue,
  calcRunPoints,
  computeBossHpState,
  crystalReward,
  deckLengthForAgeAndDuration,
  DEFAULT_MODE_FOR_AGE,
  DURATION_LABELS,
  DURATION_OPTIONS,
  EXPLORE_PHASES,
  getCommunityEnergy,
  gradeBossAnswer,
  isRunWon,
  loadArenaStore,
  MODE_LABELS,
  phaseOfIndex,
  questionKindFor,
  resolveBossAnswerGrade,
  resolveDefaultDuration,
  saveArenaStore,
  weekDateRange,
  weekNumberOf,
  type BossAgeGroup,
  type BossAnswer,
  type BossArenaStore,
  type BossDisplayMode,
  type BossDurationMinutes,
  type BossImageOption,
  type BossQuestionItem,
  type BossRecallGrade,
  type BossRun,
  type BossRunType,
} from '@/lib/games/weeklyBossArena';
import {
  isClockSkewed,
  resolveBossExecutionMode,
  WeeklyBossService,
  type RemoteBossRun,
  type WeeklyBossStateResponse,
} from '@/services/weeklyBossService';
import { WeeklyBossRealtimeController, type BossScreenName } from '@/services/weeklyBossRealtime';
import {
  BossActionMutex,
  BossTabSync,
  enqueueOutboxItem,
  getClaimedReceiptCode,
  reconcileRankedRun,
  saveClaimedReceiptCode,
  shouldApplyTabSync,
} from '@/services/weeklyBossOutbox';
import {
  analyzeStagePerformance,
  BOSS_ITEMS,
  BOSS_TITLES,
  bossForWeek,
  buyBossItem,
  buyBossTitle,
  consumeBossItem,
  creditBossCrystals,
  equipBossTitle,
  getBossById,
  getBossTitle,
  grantCheckpointItem,
  loadBossMetaStore,
  loadFamilyBossLeaderboard,
  MAX_ITEMS_PER_RUN,
  recordBossEncounter,
  recordBossVictory,
  recordFamilyBossScore,
  saveBossMetaStore,
  WEEKLY_BOSS_ROSTER,
  type BossId,
  type BossItemDef,
  type BossItemId,
  type BossMetaStore,
} from '@/lib/games/weeklyBossMeta';
import { getActiveProfileId, getProfiles } from '@/lib/core/profiles';
import { ValleyDragonCanvas } from './ValleyDragonCanvas';
import { BossCertificateModal } from './BossCertificateModal';
import { BossLeaderboardPanel, type FamilyLeaderboardEntry } from './BossLeaderboardPanel';
import { ChainDivider, CornerVine, PixelIcon, TavernBoard } from './TavernFrame';
import {
  AnagramRound,
  FeedDragonRound,
  GroupSortRound,
  MysteryBoxRound,
  OddOneOutRound,
  PairMatchRound,
  PhonicsMissingRound,
} from './BossSpecialRounds';
import { ArrowLeft, ArrowRight, Award, Bell, Check, Flame, History, Pause, Settings2, Shield, ShoppingBag, Sparkles, Timer, Trophy, Volume2, WifiOff } from 'lucide-react';

type Screen = 'home' | 'prep' | 'fight' | 'result' | 'review' | 'rank' | 'community' | 'notes' | 'history' | 'settings';
type ModalKind =
  | ''
  | 'rules'
  | 'pause'
  | 'leave'
  | 'hint'
  | 'audio'
  | 'empty'
  | 'reward'
  | 'offline'
  | 'loadError'
  | 'duplicate'
  | 'expired'
  | 'rewardError'
  | 'timeout'
  | 'authExpired';

const TTS_WATCHDOG_MS = 2000;
const COUNTDOWN_SECONDS = 18;

interface BattleFeedbackFx {
  seq: number;
  kind: 'correct' | 'streak' | 'wrong';
  delta: number;
  streak: number;
  wrongValue?: string;
}

function computeCurrentStreak(answers: readonly BossAnswer[]): number {
  let streak = 0;
  for (let i = answers.length - 1; i >= 0; i -= 1) {
    if (answers[i]?.ok) streak += 1;
    else break;
  }
  return streak;
}

function streakMilestoneLabel(streak: number): string | null {
  if (streak >= 8) return `Toàn thắng! Chuỗi x${streak}`;
  if (streak === 5) return 'Phá giáp hoàn hảo! Chuỗi x5';
  if (streak === 3) return 'Bùng cháy! Chuỗi x3';
  return null;
}

function shouldReduceMotion(): boolean {
  if (typeof window === 'undefined') return true;
  if (document.documentElement.dataset.reduceMotion === 'true') return true;
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

function fireStreakConfetti(streak: number) {
  if (shouldReduceMotion() || typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) return;
  void import('canvas-confetti')
    .then((mod) => {
      const confetti = mod.default;
      confetti?.({
        particleCount: streak >= 8 ? 55 : streak >= 5 ? 36 : 22,
        spread: streak >= 5 ? 70 : 52,
        origin: { y: 0.42 },
        colors: ['#ffd46b', '#f59e0b', '#fb7185', '#58cc02'],
        disableForReducedMotion: true,
      });
    })
    .catch(() => {
      // bỏ qua nếu môi trường không hỗ trợ canvas
    });
}

function mapScreenToRealtime(screen: Screen): BossScreenName {
  if (screen === 'home' || screen === 'community' || screen === 'fight' || screen === 'review' || screen === 'rank' || screen === 'history') {
    return screen;
  }
  return 'other';
}

function BossOptionImage({
  imageUrl,
  emoji,
  alt,
  className = 'h-16 w-16',
}: {
  imageUrl?: string;
  emoji?: string;
  alt: string;
  className?: string;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const failed = Boolean(imageUrl && failedUrl === imageUrl);

  if (imageUrl && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- Static /kids/*.png asset with immediate onError emoji fallback
      <img
        src={imageUrl}
        alt={alt}
        className={`${className} mx-auto rounded-md object-contain`}
        onError={() => setFailedUrl(imageUrl)}
      />
    );
  }
  return (
    <span className="text-4xl leading-none" role="img" aria-label={alt}>
      {emoji ?? '🌟'}
    </span>
  );
}

function getOrderedImageOptions(item: BossQuestionItem, idx: number): BossImageOption[] {
  const base: BossImageOption[] =
    Array.isArray(item.imageOptions) && item.imageOptions.length > 0
      ? item.imageOptions
      : [
          {
            wordId: item.wordId,
            word: item.word,
            meaning: item.meaning,
            emoji: item.emoji ?? '🍎',
            imageUrl: item.imageUrl,
          },
          {
            wordId: `${item.wordId}:d1`,
            word: item.distractors[0] ?? 'pear',
            meaning: item.distractorMeaning ?? '',
            emoji: item.distractorEmoji ?? '🍐',
          },
        ];

  if (Array.isArray(item.choiceOrder) && item.choiceOrder.length === base.length) {
    return item.choiceOrder.map((slot) => base[slot] ?? base[0]);
  }
  const rot = idx % base.length;
  return [...base.slice(rot), ...base.slice(0, rot)];
}

function getOrderedWordOptions(item: BossQuestionItem, idx: number): string[] {
  const base = [item.word, ...item.distractors.filter(Boolean)];
  if (Array.isArray(item.choiceOrder) && item.choiceOrder.length === base.length) {
    return item.choiceOrder.map((slot) => base[slot] ?? base[0]);
  }
  const rot = idx % base.length;
  return [...base.slice(rot), ...base.slice(0, rot)];
}

function getOrderedMeaningOptions(item: BossQuestionItem, idx: number): string[] {
  const distMeanings =
    Array.isArray(item.distractorMeanings) && item.distractorMeanings.length > 0
      ? item.distractorMeanings
      : item.distractors;
  const base = [item.meaning, ...distMeanings.filter(Boolean)];
  if (Array.isArray(item.choiceOrder) && item.choiceOrder.length === base.length) {
    return item.choiceOrder.map((slot) => base[slot] ?? base[0]);
  }
  const rot = idx % base.length;
  return [...base.slice(rot), ...base.slice(0, rot)];
}

function getShuffledSentenceChips(item: BossQuestionItem, idx: number): string[] {
  const chunks = item.sentenceChunks ?? [];
  if (chunks.length <= 1) return chunks;
  const indexed = chunks.map((text, i) => ({ text, key: (i * 7 + idx * 3 + 5) % chunks.length }));
  indexed.sort((a, b) => a.key - b.key);
  const out = indexed.map((x) => x.text);
  if (out.every((t, i) => t === chunks[i]) && out.length >= 2) {
    [out[0], out[1]] = [out[1], out[0]];
  }
  return out;
}

function hydrateRemoteBossRun(remote: RemoteBossRun): BossRun {
  const answers: BossAnswer[] = (remote.answers ?? [])
    .slice()
    .sort((a, b) => a.question_index - b.question_index)
    .map((a) => ({
      ok: a.is_correct,
      grade: a.grade,
      usedHint: a.used_hint,
      usedNearMiss: a.used_near_miss,
      usedAltReading: a.used_alt_reading,
      value: a.submitted_value,
      srsSynced: true,
    }));

  return {
    id: Date.parse(remote.started_at) || Date.now(),
    weekKey: remote.week_key,
    type: 'rank',
    small: remote.age_group < 2,
    ageGroup: (remote.age_group >= 0 && remote.age_group <= 2 ? remote.age_group : 2) as BossAgeGroup,
    deck: remote.deck,
    index: Math.min(remote.current_index, Math.max(0, remote.deck.length - 1)),
    answers,
    hintOpen: (remote.hint_indices ?? []).includes(remote.current_index),
    altReading: false,
    nearMiss: false,
    done: remote.status === 'completed' || remote.status === 'expired',
    claimed: Boolean(remote.reward_claimed || getClaimedReceiptCode(remote.id)),
    expired: remote.status === 'expired',
    startedAt: Date.parse(remote.started_at) || Date.now(),
  };
}

export default function WeeklyBossGame({ words, stats, onStatsUpdate, onExit }: GameProps) {
  const { locale, meaning } = useLocale();
  const authState = useSyncExternalStore(
    AuthService.subscribe,
    AuthService.getSnapshot,
    AuthService.getServerSnapshot
  );

  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine !== false
  );
  const [store, setStore] = useState<BossArenaStore>(() => loadArenaStore());
  const [metaStore, setMetaStore] = useState<BossMetaStore>(() => loadBossMetaStore());
  const [selectedBossId, setSelectedBossId] = useState<BossId | null>(null);
  const [screen, setScreen] = useState<Screen>('home');
  const [modal, setModal] = useState<ModalKind>('');
  const [certOpen, setCertOpen] = useState(false);
  const [pendingDest, setPendingDest] = useState<Screen>('home');
  const [draft, setDraft] = useState('');
  const [reviewIdx, setReviewIdx] = useState(0);
  const [reviewTest, setReviewTest] = useState(false);
  const [reviewInput, setReviewInput] = useState('');
  const [reviewMsg, setReviewMsg] = useState('');
  const [reviewRevealed, setReviewRevealed] = useState(false);
  const [viewingRun, setViewingRun] = useState<BossRun | null>(null);
  const [timedMode, setTimedMode] = useState(false);
  const [timerOptOut, setTimerOptOut] = useState(false);
  const [timeLeft, setTimeLeft] = useState(COUNTDOWN_SECONDS);
  const [stageClearPhase, setStageClearPhase] = useState<0 | 1 | null>(null);
  const [checkpointDrop, setCheckpointDrop] = useState<BossItemDef | null>(null);
  const [itemsUsedThisRun, setItemsUsedThisRun] = useState(0);
  const [shieldActive, setShieldActive] = useState(false);
  const [shieldBlockedCount, setShieldBlockedCount] = useState(0);
  const [eliminatedOptions, setEliminatedOptions] = useState<string[]>([]);
  const [mirrorHintText, setMirrorHintText] = useState<string | null>(null);
  const [familyVersion, setFamilyVersion] = useState(0);
  const [pickedChipIndices, setPickedChipIndices] = useState<number[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [feedbackFx, setFeedbackFx] = useState<BattleFeedbackFx | null>(null);
  const fxTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fxSeqRef = useRef(0);

  useEffect(() => {
    return () => {
      if (fxTimerRef.current) clearTimeout(fxTimerRef.current);
    };
  }, []);

  // Remote Ranked / Realtime / Outbox state (Đợt 3 & 4)
  const [remoteState, setRemoteState] = useState<WeeklyBossStateResponse | null>(null);
  const [remoteCommunity, setRemoteCommunity] = useState<{
    total: number;
    target: number;
    userContribution: number;
  } | null>(null);
  const [remoteRunId, setRemoteRunId] = useState<string | null>(null);
  const [remoteVersion, setRemoteVersion] = useState<number>(1);
  const [clockSkewed, setClockSkewed] = useState(false);
  const [leaderboardRefreshTrigger, setLeaderboardRefreshTrigger] = useState(0);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const ttsWatchdogRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mutexRef = useRef<BossActionMutex>(new BossActionMutex());
  const realtimeRef = useRef<WeeklyBossRealtimeController | null>(null);
  const tabSyncRef = useRef<BossTabSync | null>(null);
  const remoteRunIdRef = useRef<string | null>(remoteRunId);
  const remoteVersionRef = useRef<number>(remoteVersion);
  useEffect(() => {
    remoteRunIdRef.current = remoteRunId;
    remoteVersionRef.current = remoteVersion;
  }, [remoteRunId, remoteVersion]);

  const localWeekKey = useMemo(() => isoWeekKey(localDateString()), []);
  const weekKey = remoteState?.event?.week_key ?? localWeekKey;
  const weekNum = useMemo(() => weekNumberOf(weekKey), [weekKey]);
  const dateRange = useMemo(() => weekDateRange(), []);
  const weeklyBoss = useMemo(() => bossForWeek(weekKey), [weekKey]);
  const activeBoss = useMemo(
    () => (selectedBossId ? getBossById(selectedBossId) : weeklyBoss),
    [selectedBossId, weeklyBoss]
  );
  const bossTimerSec = activeBoss.timerSec;
  const equippedTitleDef = useMemo(() => getBossTitle(metaStore.equippedTitle), [metaStore.equippedTitle]);
  const familyEntries = useMemo<FamilyLeaderboardEntry[]>(() => {
    void familyVersion;
    return loadFamilyBossLeaderboard(weekKey).map((entry) => ({
      rank: entry.rank,
      profileId: entry.profileId,
      name: entry.profileName,
      avatar: entry.avatar,
      score: entry.bestScore,
      wins: entry.wins,
      bossId: entry.bossId,
      isCurrentProfile: entry.isCurrentProfile,
    }));
  }, [weekKey, familyVersion]);

  const isOnlineMode = isBackendConfigured && isOnline;
  const rankedModeResolution = useMemo(
    () =>
      resolveBossExecutionMode({
        runType: 'rank',
        ageGroup: store.age,
        authStatus: authState.status,
        isOnline,
      }),
    [store.age, authState.status, isOnline]
  );
  const isOnlineRankedEligible = rankedModeResolution.mode === 'ranked_remote';

  const updateStore = useCallback((updater: (prev: BossArenaStore) => BossArenaStore) => {
    setStore((prev) => {
      const next = updater(prev);
      saveArenaStore(next);
      return next;
    });
  }, []);

  const updateMetaStore = useCallback((updater: (prev: BossMetaStore) => BossMetaStore) => {
    setMetaStore((prev) => {
      const next = updater(prev);
      saveBossMetaStore(next);
      return next;
    });
  }, []);

  const activeRun = store.activeRun;
  const displayRun = viewingRun ?? activeRun;
  const isExplore = store.mode === 0;
  const phaseList = isExplore ? EXPLORE_PHASES : ARENA_PHASES;

  const recentRunWordIds = useMemo(
    () => store.history[0]?.deck.map((d) => d.wordId) ?? [],
    [store.history]
  );

  // Xem trước bộ từ thật cho màn Chuẩn bị (Đợt 2: buildBossDeckWithOptions + recentRunWordIds)
  const activeDuration: BossDurationMinutes = store.durationMinutes ?? resolveDefaultDuration(stats);

  const deckPreview = useMemo(
    () =>
      buildBossDeckWithOptions(words, stats, store.age, {
        weekKey,
        seed: 1,
        meaningOf: meaning,
        recentRunWordIds,
        durationMinutes: activeDuration,
      }),
    [words, stats, store.age, weekKey, meaning, recentRunWordIds, activeDuration]
  );

  const clearTtsWatchdog = useCallback(() => {
    if (ttsWatchdogRef.current !== null) {
      clearTimeout(ttsWatchdogRef.current);
      ttsWatchdogRef.current = null;
    }
  }, []);

  // Tải trạng thái sự kiện từ Supabase khi online & đã cấu hình backend
  const fetchRemoteState = useCallback(async () => {
    if (!isBackendConfigured || !isOnline) return;
    const res = await WeeklyBossService.getState();
    if (res.ok && res.data) {
      setRemoteState(res.data);
      setClockSkewed(isClockSkewed());
      setRemoteCommunity({
        total: res.data.community.total_energy,
        target: res.data.community.target,
        userContribution: res.data.community.my_week_contributions ?? 0,
      });
      realtimeRef.current?.seedFromServer(
        res.data.event.week_key,
        res.data.community.total_energy,
        res.data.community.target
      );
      if (res.data.me?.active_run && res.data.me.active_run.status === 'active') {
        setRemoteRunId(res.data.me.active_run.id);
        setRemoteVersion(res.data.me.active_run.version);
      }
      return;
    }
    if (res.error && res.error !== 'unconfigured') {
      setModal('loadError');
    }
  }, [isOnline]);

  // Theo dõi mạng online/offline + tự reconcile Outbox khi online trở lại
  const runReconciliation = useCallback(
    async (runId: string) => {
      const result = await reconcileRankedRun(runId);
      if (result.status === 'synced') {
        setModal((cur) => (cur === 'offline' ? '' : cur));
        if (result.shouldCreditLocalReward && result.claimResult?.receipt) {
          const cur = StorageService.getStats();
          const boosted = { ...cur, xp: cur.xp + result.claimResult.receipt.crystals_awarded };
          StorageService.saveStats(boosted);
          onStatsUpdate(boosted);
        }
        if (result.finishResult) {
          setLeaderboardRefreshTrigger((n) => n + 1);
        }
        if (result.flushedCount > 0) {
          setStatusBanner(`Đã đồng bộ ${result.flushedCount} thao tác lên máy chủ.`);
        }
        return result;
      }
      if (result.status === 'expired') {
        updateStore((prev) =>
          prev.activeRun ? { ...prev, activeRun: { ...prev.activeRun, expired: true } } : prev
        );
        setModal('expired');
      } else if (result.status === 'auth_expired') {
        setModal('authExpired');
      }
      return result;
    },
    [onStatsUpdate, updateStore]
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onOnline = () => {
      setIsOnline(true);
      if (isBackendConfigured) {
        void fetchRemoteState();
        if (remoteRunIdRef.current) {
          void runReconciliation(remoteRunIdRef.current);
        }
      }
    };
    const onOffline = () => {
      setIsOnline(false);
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [fetchRemoteState, runReconciliation]);

  // Tải trạng thái sự kiện lần đầu nếu có backend
  useEffect(() => {
    if (!isBackendConfigured || !isOnline) return;
    let cancelled = false;
    void WeeklyBossService.getState().then((res) => {
      if (cancelled) return;
      if (res.ok && res.data) {
        setRemoteState(res.data);
        setClockSkewed(isClockSkewed());
        setRemoteCommunity({
          total: res.data.community.total_energy,
          target: res.data.community.target,
          userContribution: res.data.community.my_week_contributions ?? 0,
        });
        realtimeRef.current?.seedFromServer(
          res.data.event.week_key,
          res.data.community.total_energy,
          res.data.community.target
        );
        if (res.data.me?.active_run && res.data.me.active_run.status === 'active') {
          setRemoteRunId(res.data.me.active_run.id);
          setRemoteVersion(res.data.me.active_run.version);
        }
      } else if (res.error && res.error !== 'unconfigured') {
        setModal('loadError');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isOnline]);

  // Khởi tạo Realtime Controller (chỉ khi backend đã cấu hình)
  useEffect(() => {
    if (!isBackendConfigured) return;
    const ctrl = new WeeklyBossRealtimeController({
      onEnergyUpdate: (update) => {
        setRemoteCommunity((prev) => ({
          total: update.totalEnergy,
          target: update.target,
          userContribution: prev?.userContribution ?? 0,
        }));
      },
    });
    realtimeRef.current = ctrl;
    return () => {
      ctrl.destroy();
      realtimeRef.current = null;
    };
  }, []);

  // Chỉ subscribe Realtime ở màn home/community; đóng ngay khi sang fight/rank/review/khác
  useEffect(() => {
    realtimeRef.current?.setContext(
      mapScreenToRealtime(screen),
      isOnlineMode ? weekKey : null
    );
  }, [screen, isOnlineMode, weekKey]);

  // Đồng bộ 2 tab cùng trình duyệt (BossTabSync)
  useEffect(() => {
    const sync = new BossTabSync();
    tabSyncRef.current = sync;
    const unsub = sync.subscribe((msg) => {
      if (!remoteRunIdRef.current || msg.runId !== remoteRunIdRef.current) return;
      if (!shouldApplyTabSync(remoteVersionRef.current, msg)) return;
      setRemoteVersion(msg.version);
      if (msg.type === 'ANSWER_COMMITTED' || msg.type === 'RUN_STARTED') {
        updateStore((prev) =>
          prev.activeRun
            ? {
                ...prev,
                activeRun: {
                  ...prev.activeRun,
                  index: Math.min(msg.currentIndex, Math.max(0, prev.activeRun.deck.length - 1)),
                  hintOpen: false,
                  nearMiss: false,
                },
              }
            : prev
        );
        setStatusBanner(`Tiến trình đã đồng bộ từ tab khác (Câu ${msg.currentIndex + 1}).`);
      } else if (msg.type === 'RUN_FINISHED') {
        updateStore((prev) =>
          prev.activeRun ? { ...prev, activeRun: { ...prev.activeRun, done: true } } : prev
        );
        setLeaderboardRefreshTrigger((n) => n + 1);
      } else if (msg.type === 'REWARD_CLAIMED') {
        if (msg.receiptCode) {
          saveClaimedReceiptCode(msg.runId, msg.receiptCode);
        }
        updateStore((prev) => ({
          ...prev,
          activeRun: prev.activeRun ? { ...prev.activeRun, claimed: true } : prev.activeRun,
        }));
      }
    });
    return () => {
      unsub();
      sync.close();
      tabSyncRef.current = null;
    };
  }, [updateStore]);

  // Cleanup watchdog TTS khi unmount hoặc đổi câu
  useEffect(() => {
    return () => clearTtsWatchdog();
  }, [clearTtsWatchdog, activeRun?.index, screen]);

  // Focus ô nhập ở câu tự gõ (`context-typing`)
  useEffect(() => {
    if (screen === 'fight' && !modal && activeRun && !activeRun.done) {
      const item = activeRun.deck[activeRun.index];
      if (!item) return;
      const kind = item.kind ?? questionKindFor(activeRun.ageGroup, activeRun.index, activeRun.deck.length, item.word);
      if (kind === 'context-typing' && activeRun.answers.length <= activeRun.index) {
        setTimeout(() => inputRef.current?.focus(), 40);
      }
    }
  }, [screen, modal, activeRun]);

  // Chuyển tab an toàn (nếu đang đánh dở thì hỏi "Lưu và rời trận?")
  const navigate = useCallback(
    (dest: Screen) => {
      if (screen === 'fight' && dest !== 'fight' && activeRun && !activeRun.done) {
        setPendingDest(dest);
        setModal('leave');
        return;
      }
      if (dest !== 'result' && dest !== 'review') setViewingRun(null);
      setScreen(dest);
      setModal('');
    },
    [screen, activeRun]
  );

  const selectAge = (nextAge: BossAgeGroup) => {
    if (activeRun && !activeRun.done) {
      setModal('pause');
      return;
    }
    updateStore((prev) => ({
      ...prev,
      age: nextAge,
      mode: DEFAULT_MODE_FOR_AGE[nextAge],
    }));
  };

  const selectMode = (nextMode: BossDisplayMode) => {
    updateStore((prev) => ({ ...prev, mode: nextMode }));
  };

  const selectDuration = (nextDuration: BossDurationMinutes) => {
    updateStore((prev) => ({ ...prev, durationMinutes: nextDuration }));
  };

  // Ghi ngược SRS 3 mức (chống ghi trùng qua srsSynced)
  const syncWordSrsOutcome = useCallback(
    (item: BossQuestionItem, grade: BossRecallGrade, runWeekKey: string) => {
      if (!item.wordId) return;
      if (item.pool === 'kids') {
        const nextStats = StorageService.recordKidsAnswer(item.wordId, grade !== 'wrong');
        onStatsUpdate(nextStats);
      } else {
        const nextStats = StorageService.recordBossWordOutcome(item.wordId, grade, {
          weekKey: runWeekKey,
        });
        onStatsUpdate(nextStats);
      }
    },
    [onStatsUpdate]
  );

  const startRun = async (type: BossRunType = 'solo', forceSample = false) => {
    if (type === 'rank' && store.age < 2) {
      navigate('community');
      return;
    }
    if (activeRun && !activeRun.done) {
      setViewingRun(null);
      setScreen('fight');
      setModal('');
      return;
    }
    // Nếu người học chưa đủ từ cá nhân ở nhóm 8-10 tuổi và chưa chọn trận làm quen -> nhắc nhẹ
    if (!forceSample && store.age >= 2 && deckPreview.insufficientPersonalWords && type === 'solo') {
      setModal('empty');
      return;
    }

    const built = buildBossDeckWithOptions(words, stats, store.age, {
      weekKey,
      seed: Date.now(),
      meaningOf: meaning,
      recentRunWordIds,
      durationMinutes: activeDuration,
    });

    const execMode = resolveBossExecutionMode({
      runType: forceSample ? 'sample' : type,
      ageGroup: store.age,
      authStatus: authState.status,
      isOnline,
    });

    if (execMode.mode === 'ranked_remote') {
      const guarded = await mutexRef.current.runExclusive('start_run', async () => {
        setSubmitting(true);
        try {
          return await WeeklyBossService.startRun({
            deck: built.deck,
            ageGroup: store.age,
          });
        } finally {
          setSubmitting(false);
        }
      });
      if (guarded.skipped) return;
      const res = guarded.value;
      if (res.ok && res.data?.run) {
        const hydrated = hydrateRemoteBossRun(res.data.run);
        setRemoteRunId(res.data.run.id);
        setRemoteVersion(res.data.run.version);
        tabSyncRef.current?.post({
          type: 'RUN_STARTED',
          runId: res.data.run.id,
          weekKey: res.data.run.week_key,
          version: res.data.run.version,
          currentIndex: res.data.run.current_index,
        });
        updateStore((prev) => ({ ...prev, activeRun: hydrated }));
        updateMetaStore((prev) => recordBossEncounter(prev, activeBoss.id));
        setViewingRun(null);
        setDraft('');
        setItemsUsedThisRun(0);
        setShieldActive(false);
        setShieldBlockedCount(0);
        setEliminatedOptions([]);
        setMirrorHintText(null);
        setCheckpointDrop(null);
        setTimeLeft(bossTimerSec);
        setModal('');
        setScreen('fight');
        return;
      }
      if (res.error === 'auth_expired') {
        setModal('authExpired');
        return;
      }
      setModal('offline');
      return;
    }

    // Local-First (Solo / Sample / Khách / Hồ sơ bé / Offline)
    setRemoteRunId(null);
    const run: BossRun = {
      id: Date.now(),
      weekKey,
      type: forceSample ? 'sample' : type,
      small: store.age < 2,
      ageGroup: store.age,
      durationMinutes: activeDuration,
      deck: built.deck,
      index: 0,
      answers: [],
      hintOpen: false,
      altReading: false,
      nearMiss: false,
      done: false,
      claimed: false,
      expired: false,
      startedAt: Date.now(),
    };
    updateStore((prev) => ({ ...prev, activeRun: run }));
    updateMetaStore((prev) => recordBossEncounter(prev, activeBoss.id));
    setViewingRun(null);
    setDraft('');
    setItemsUsedThisRun(0);
    setShieldActive(false);
    setShieldBlockedCount(0);
    setEliminatedOptions([]);
    setMirrorHintText(null);
    setCheckpointDrop(null);
    setTimeLeft(bossTimerSec);
    setModal('');
    setScreen('fight');
  };

  // Gửi đáp án câu hiện tại (chống bấm đúp qua mutex, near-miss thiếu 1 chữ, SRS 3 mức, Ranked remote + Outbox)
  const submitAnswer = useCallback(
    async (rawVal: string, timedOut = false) => {
      if (!activeRun || activeRun.done || activeRun.answers.length > activeRun.index) return;
      const idx = activeRun.index;
      const item = activeRun.deck[idx];
      if (!item) return;

      const baseKind = item.kind ?? questionKindFor(activeRun.ageGroup, idx, activeRun.deck.length, item.word);
      const effectiveKind =
        (baseKind === 'audio-image' || baseKind === 'mystery-box' || baseKind === 'feed-dragon') &&
        activeRun.altReading
          ? 'reading-image'
          : baseKind === 'listen-meaning' && activeRun.altReading
          ? 'meaning-choice'
          : baseKind;
      const isImageChoice =
        effectiveKind === 'audio-image' ||
        effectiveKind === 'reading-image' ||
        effectiveKind === 'mystery-box' ||
        effectiveKind === 'feed-dragon';
      const isTyping = effectiveKind === 'context-typing';

      if (!timedOut && !rawVal.trim()) return;

      const gradeRes = timedOut
        ? { status: 'wrong' as const, grade: 'wrong' as BossRecallGrade, points: 0, feedbackCode: 'wrong' as const }
        : gradeBossAnswer({
            item,
            rawInput: rawVal,
            usedHint: activeRun.hintOpen,
            alreadyNearMiss: activeRun.nearMiss,
            isTyping,
            isImageChoice,
          });

      // Gần đúng (near-miss): thiếu đúng 1 chữ cái ở bài tự gõ -> cho thử lại 1 lần & mở gợi ý
      if (gradeRes.status === 'near-miss') {
        soundService.playKeyClick?.('soft');
        if (remoteRunIdRef.current && activeRun.type === 'rank') {
          void WeeklyBossService.markHint(remoteRunIdRef.current, idx);
        }
        updateStore((prev) =>
          prev.activeRun
            ? { ...prev, activeRun: { ...prev.activeRun, nearMiss: true, hintOpen: true } }
            : prev
        );
        setDraft(rawVal);
        return;
      }

      const usedHint = activeRun.hintOpen;
      const usedNearMiss = activeRun.nearMiss;
      const usedAltReading = activeRun.altReading;
      let finalGrade: BossRecallGrade = gradeRes.grade ?? 'wrong';
      let ok = finalGrade !== 'wrong';

      // Nếu là trận Ranked remote, đồng bộ lên Supabase qua Mutex + Outbox
      const curRemoteRunId = activeRun.type === 'rank' ? remoteRunIdRef.current : null;
      if (curRemoteRunId && isBackendConfigured) {
        const lockKey = `${curRemoteRunId}:${idx}`;
        const clientAnswerId = mutexRef.current.getOrCreateAnswerId(curRemoteRunId, idx);
        const guarded = await mutexRef.current.runExclusive(lockKey, async () => {
          setSubmitting(true);
          try {
            return await WeeklyBossService.submitAnswer({
              runId: curRemoteRunId,
              expectedIndex: idx,
              wordId: item.wordId,
              submittedValue: rawVal,
              usedHint,
              usedNearMiss,
              usedAltReading,
              timedOut,
              clientAnswerId,
            });
          } finally {
            setSubmitting(false);
          }
        });
        if (guarded.skipped) return;
        const res = guarded.value;

        if (!res.ok || !res.data) {
          enqueueOutboxItem({
            type: 'submit_answer',
            runId: curRemoteRunId,
            weekKey: activeRun.weekKey,
            questionIndex: idx,
            wordId: item.wordId,
            submittedValue: rawVal,
            usedHint,
            usedNearMiss,
            usedAltReading,
            timedOut,
            clientAnswerId,
          });
          setModal(res.error === 'auth_expired' ? 'authExpired' : 'offline');
          return;
        }

        const payload = res.data;
        if (payload.status === 'event_expired') {
          updateStore((prev) =>
            prev.activeRun ? { ...prev, activeRun: { ...prev.activeRun, expired: true } } : prev
          );
          setModal('expired');
        } else if (payload.status === 'already_answered') {
          if (typeof payload.run_version === 'number') setRemoteVersion(payload.run_version);
          if (typeof payload.server_index === 'number') {
            updateStore((prev) =>
              prev.activeRun
                ? {
                    ...prev,
                    activeRun: {
                      ...prev.activeRun,
                      index: Math.min(payload.server_index!, Math.max(0, prev.activeRun.deck.length - 1)),
                    },
                  }
                : prev
            );
          }
          setModal('duplicate');
          return;
        } else if (payload.status === 'stale_state') {
          if (typeof payload.run_version === 'number') setRemoteVersion(payload.run_version);
          const syncedAnswers: BossAnswer[] | undefined = payload.answers
            ?.slice()
            .sort((a, b) => a.question_index - b.question_index)
            .map((a) => ({
              ok: a.is_correct,
              grade: a.grade,
              usedHint: a.used_hint,
              usedNearMiss: a.used_near_miss,
              usedAltReading: a.used_alt_reading,
              value: a.submitted_value,
              srsSynced: true,
            }));
          updateStore((prev) =>
            prev.activeRun
              ? {
                  ...prev,
                  activeRun: {
                    ...prev.activeRun,
                    index:
                      typeof payload.server_index === 'number'
                        ? Math.min(payload.server_index, Math.max(0, prev.activeRun.deck.length - 1))
                        : prev.activeRun.index,
                    answers: syncedAnswers ?? prev.activeRun.answers,
                    hintOpen: false,
                    nearMiss: false,
                  },
                }
              : prev
          );
          setStatusBanner(
            `Tiến trình đã đồng bộ từ thiết bị khác (Câu ${(payload.server_index ?? idx) + 1}/${activeRun.deck.length}).`
          );
          return;
        } else if (payload.status === 'ok') {
          if (payload.grade) {
            finalGrade = payload.grade;
            ok = finalGrade !== 'wrong';
          }
          if (typeof payload.run_version === 'number') {
            setRemoteVersion(payload.run_version);
            tabSyncRef.current?.post({
              type: 'ANSWER_COMMITTED',
              runId: curRemoteRunId,
              weekKey: activeRun.weekKey,
              version: payload.run_version,
              currentIndex: payload.server_index ?? idx + 1,
              score: payload.running_score,
            });
          }
          mutexRef.current.clearAnswerId(curRemoteRunId, idx);
        }
      }

      const prevStreak = computeCurrentStreak(activeRun.answers);
      const nextStreak = ok ? prevStreak + 1 : 0;
      const pointsDelta = ok ? (finalGrade === 'assisted' ? 50 : 100) : 0;
      const isMilestone = ok && (nextStreak === 3 || nextStreak === 5 || nextStreak === 8);

      if (ok) {
        soundService.playBossCorrectSound(nextStreak);
        if (isMilestone) {
          soundService.playBossStreakFanfare(nextStreak);
          fireStreakConfetti(nextStreak);
        }
        if (activeBoss.streakCrystalBonus > 0 && (nextStreak === 3 || nextStreak === 5)) {
          updateMetaStore((prev) => creditBossCrystals(prev, activeBoss.streakCrystalBonus));
          setStatusBanner(
            `${activeBoss.badgeEmoji} ${activeBoss.skillName}: +${activeBoss.streakCrystalBonus} Tinh thể ở mốc chuỗi x${nextStreak}!`
          );
        }
      } else {
        soundService.playBossWrongSound(store.mode !== 0);
        const prevAns = idx > 0 ? activeRun.answers[idx - 1] : undefined;
        if (prevAns && !prevAns.ok && shieldActive) {
          setShieldActive(false);
          setShieldBlockedCount((c) => c + 1);
          setStatusBanner('🛡️ Khiên Cổ Ngữ đã chặn 1 lần Trùm hồi giáp!');
        }
      }

      fxSeqRef.current += 1;
      setFeedbackFx({
        seq: fxSeqRef.current,
        kind: ok ? (nextStreak >= 2 ? 'streak' : 'correct') : 'wrong',
        delta: pointsDelta,
        streak: nextStreak,
        wrongValue: !ok && rawVal.trim() ? rawVal.trim() : undefined,
      });
      if (fxTimerRef.current) clearTimeout(fxTimerRef.current);
      fxTimerRef.current = setTimeout(() => {
        setFeedbackFx(null);
      }, 1200);

      // Ghi ngược SRS 3 mức (chống ghi trùng qua srsSynced)
      const existingAns = activeRun.answers[idx];
      if (!existingAns?.srsSynced) {
        syncWordSrsOutcome(item, finalGrade, activeRun.weekKey);
      }

      const committedAnswer: BossAnswer = {
        ok,
        grade: finalGrade,
        usedHint,
        usedNearMiss,
        usedAltReading,
        value: rawVal,
        srsSynced: true,
      };

      updateStore((prev) => {
        if (!prev.activeRun) return prev;
        return {
          ...prev,
          activeRun: {
            ...prev.activeRun,
            nearMiss: false,
            answers: [...prev.activeRun.answers, committedAnswer],
          },
        };
      });

      if (timedOut) {
        setModal('timeout');
      }
    },
    [activeBoss, activeRun, shieldActive, store.mode, syncWordSrsOutcome, updateMetaStore, updateStore]
  );

  // Chế độ đếm ngược (mặc định bật 18s ở Chặng 3 cho sự kiện 10–30p nhóm 8–10 tuổi, hoặc khi user tự bật)
  const stage3AutoTimer = Boolean(
    activeRun &&
      activeRun.ageGroup >= 2 &&
      activeRun.deck.length >= 12 &&
      phaseOfIndex(activeRun.index, activeRun.deck.length) === 2 &&
      !timerOptOut
  );
  const isTimerActive = timedMode || stage3AutoTimer;

  useEffect(() => {
    if (!isTimerActive || screen !== 'fight' || modal || stageClearPhase !== null || !activeRun || activeRun.done || activeRun.ageGroup < 2) {
      return;
    }
    if (activeRun.answers.length > activeRun.index || timeLeft <= 0) return;
    const timerId = setTimeout(() => {
      if (timeLeft <= 1) {
        setTimeLeft(0);
        void submitAnswer('', true);
      } else {
        setTimeLeft((t) => Math.max(0, t - 1));
      }
    }, 1000);
    return () => clearTimeout(timerId);
  }, [isTimerActive, screen, modal, stageClearPhase, activeRun, timeLeft, submitAnswer]);

  // Sang câu kế tiếp hoặc chốt kết quả trận
  const nextQuestion = async () => {
    if (!activeRun || activeRun.answers.length <= activeRun.index) return;
    if (activeRun.index + 1 >= activeRun.deck.length) {
      let finished: BossRun = { ...activeRun, done: true };
      const pts = calcRunPoints(finished);
      const won = isRunWon(finished);

      // Chốt trận Ranked remote nếu đang chạy phiên trên Supabase
      const curRemoteRunId = finished.type === 'rank' ? remoteRunIdRef.current : null;
      if (curRemoteRunId && isBackendConfigured && !finished.expired) {
        const guarded = await mutexRef.current.runExclusive(`finish:${curRemoteRunId}`, async () => {
          setSubmitting(true);
          try {
            return await WeeklyBossService.finishRun(curRemoteRunId);
          } finally {
            setSubmitting(false);
          }
        });
        if (!guarded.skipped) {
          const res = guarded.value;
          if (!res.ok || !res.data) {
            enqueueOutboxItem({
              type: 'finish_run',
              runId: curRemoteRunId,
              weekKey: finished.weekKey,
            });
            setModal(res.error === 'auth_expired' ? 'authExpired' : 'offline');
          } else if (res.data.status === 'event_expired') {
            finished = { ...finished, expired: true };
            setModal('expired');
          } else {
            if (typeof res.data.run_version === 'number') {
              setRemoteVersion(res.data.run_version);
            }
            tabSyncRef.current?.post({
              type: 'RUN_FINISHED',
              runId: curRemoteRunId,
              weekKey: finished.weekKey,
              version: res.data.run_version ?? remoteVersionRef.current + 1,
              currentIndex: finished.deck.length,
              score: res.data.score ?? pts,
            });
            setLeaderboardRefreshTrigger((n) => n + 1);
            if (res.data.contribution_status === 'contributed') {
              const target = remoteCommunity?.target ?? 1000;
              realtimeRef.current?.publishContribution(
                res.data.community_total ?? (remoteCommunity?.total ?? 0) + 1,
                target,
                res.data.server_now
              );
              setRemoteCommunity((prev) =>
                prev
                  ? {
                      total: Math.max(prev.total + 1, res.data?.community_total ?? 0),
                      target: prev.target,
                      userContribution: prev.userContribution + 1,
                    }
                  : prev
              );
            }
          }
        }
      }

      if (won) soundService.playVictorySound();

      // Ghi kỷ lục tuần vào MasterVoca StorageService
      const updatedStats = StorageService.recordBossResult(weekKey, pts, won);
      onStatsUpdate(updatedStats);

      // Mở khóa Huy hiệu Trùm khi thắng & ghi BXH Gia đình
      if (won) {
        updateMetaStore((prev) => recordBossVictory(prev, activeBoss.id, pts));
      }
      recordFamilyBossScore({
        weekKey,
        score: pts,
        bossId: activeBoss.id,
        won,
      });
      setFamilyVersion((v) => v + 1);

      updateStore((prev) => ({
        ...prev,
        activeRun: finished,
        history: [finished, ...prev.history.filter((h) => h.id !== finished.id)],
      }));
      setViewingRun(finished);
      setDraft('');
      setEliminatedOptions([]);
      setMirrorHintText(null);
      setScreen('result');
    } else {
      const prevPhase = phaseOfIndex(activeRun.index, activeRun.deck.length);
      const nextIdx = activeRun.index + 1;
      const nextPhase = phaseOfIndex(nextIdx, activeRun.deck.length);
      updateStore((prev) =>
        prev.activeRun
          ? {
              ...prev,
              activeRun: {
                ...prev.activeRun,
                index: nextIdx,
                hintOpen: false,
                altReading: false,
                nearMiss: false,
              },
            }
          : prev
      );
      setDraft('');
      setPickedChipIndices([]);
      setEliminatedOptions([]);
      setMirrorHintText(null);
      setTimeLeft(bossTimerSec);
      if (activeRun.deck.length >= 12 && nextPhase > prevPhase && (prevPhase === 0 || prevPhase === 1)) {
        const granted = grantCheckpointItem(metaStore);
        saveBossMetaStore(granted.store);
        setMetaStore(granted.store);
        setCheckpointDrop(granted.item);
        setStageClearPhase(prevPhase);
      }
    }
  };

  // Nhận thưởng Tinh thể (idempotent — mỗi mã trận chỉ cộng 1 lần, đồng thời cộng XP vào MasterVoca)
  const claimReward = async () => {
    const target = displayRun;
    if (!target || !target.done) return;

    const curRemoteRunId = target.type === 'rank' ? remoteRunIdRef.current : null;
    if (!target.claimed && curRemoteRunId && isBackendConfigured) {
      const guarded = await mutexRef.current.runExclusive(`claim:${curRemoteRunId}`, async () => {
        setSubmitting(true);
        try {
          return await WeeklyBossService.claimReward(curRemoteRunId);
        } finally {
          setSubmitting(false);
        }
      });
      if (guarded.skipped) return;
      const res = guarded.value;
      if (!res.ok || !res.data) {
        enqueueOutboxItem({
          type: 'claim_reward',
          runId: curRemoteRunId,
          weekKey: target.weekKey,
        });
        setModal('rewardError');
        return;
      }

      const existingReceipt = getClaimedReceiptCode(curRemoteRunId);
      const receiptCode = res.data.receipt?.receipt_code;
      if (receiptCode) {
        saveClaimedReceiptCode(curRemoteRunId, receiptCode);
      }
      if (!res.data.already_claimed && !existingReceipt) {
        const crystals = res.data.receipt?.crystals_awarded ?? crystalReward(target);
        const cur = StorageService.getStats();
        const boosted = { ...cur, xp: cur.xp + crystals };
        StorageService.saveStats(boosted);
        onStatsUpdate(boosted);
        updateMetaStore((prev) => creditBossCrystals(prev, crystals));
      }

      tabSyncRef.current?.post({
        type: 'REWARD_CLAIMED',
        runId: curRemoteRunId,
        weekKey: target.weekKey,
        version: remoteVersionRef.current + 1,
        currentIndex: target.deck.length,
        receiptCode,
      });

      const claimedRun: BossRun = { ...target, claimed: true };
      updateStore((prev) => ({
        ...prev,
        activeRun: prev.activeRun?.id === target.id ? claimedRun : prev.activeRun,
        history: prev.history.map((h) => (h.id === target.id ? claimedRun : h)),
      }));
      setViewingRun(claimedRun);
      soundService.playStarReveal?.(2);
      setModal('reward');
      return;
    }

    if (!target.claimed) {
      const crystals = crystalReward(target);
      const cur = StorageService.getStats();
      const boosted = { ...cur, xp: cur.xp + crystals };
      StorageService.saveStats(boosted);
      onStatsUpdate(boosted);
      updateMetaStore((prev) => creditBossCrystals(prev, crystals));

      const claimedRun: BossRun = { ...target, claimed: true };
      updateStore((prev) => ({
        ...prev,
        activeRun: prev.activeRun?.id === target.id ? claimedRun : prev.activeRun,
        history: prev.history.map((h) => (h.id === target.id ? claimedRun : h)),
      }));
      setViewingRun(claimedRun);
      soundService.playStarReveal?.(2);
    }
    setModal('reward');
  };

  // Phát âm từ với SpeakCallbacks.onError + Watchdog 2000ms tự mở modal đổi sang đọc
  const speakCurrentWord = useCallback(
    (word: string) => {
      clearTtsWatchdog();
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setModal('audio');
        return;
      }

      let settled = false;
      const triggerFallback = () => {
        if (settled) return;
        settled = true;
        clearTtsWatchdog();
        setModal('audio');
      };

      ttsWatchdogRef.current = setTimeout(triggerFallback, TTS_WATCHDOG_MS);

      try {
        soundService.speakWord(word, undefined, undefined, {
          onStart: () => {
            settled = true;
            clearTtsWatchdog();
          },
          onEnd: () => {
            settled = true;
            clearTtsWatchdog();
          },
          onError: () => {
            triggerFallback();
          },
        });
      } catch {
        triggerFallback();
      }
    },
    [clearTtsWatchdog]
  );

  // Danh sách từ ôn sau trận (Đợt 2: buildReviewQueue — wrong trước assisted, 0 từ vấp trả toàn bộ deck)
  const reviewIndices = useMemo(() => {
    if (!displayRun) return [];
    return buildReviewQueue(displayRun);
  }, [displayRun]);

  const openReview = () => {
    setReviewIdx(0);
    setReviewTest(false);
    setReviewInput('');
    setReviewMsg('');
    setReviewRevealed(false);
    setScreen('review');
  };

  const markReviewPassed = useCallback(
    (targetDeckIdx: number) => {
      if (!displayRun) return;
      const patchRun = (run: BossRun): BossRun => ({
        ...run,
        answers: run.answers.map((a, i) => (i === targetDeckIdx ? { ...a, reviewPassed: true } : a)),
      });
      const updated = patchRun(displayRun);
      setViewingRun(updated);
      updateStore((prev) => ({
        ...prev,
        activeRun: prev.activeRun?.id === displayRun.id ? patchRun(prev.activeRun) : prev.activeRun,
        history: prev.history.map((h) => (h.id === displayRun.id ? patchRun(h) : h)),
      }));
    },
    [displayRun, updateStore]
  );

  // Kiểm tra tự ôn (nhóm 1 & 2: gõ chữ, chấm qua gradeBossAnswer, đánh dấu reviewPassed — KHÔNG nâng hộp SRS giả)
  const checkReviewInput = () => {
    if (!displayRun || reviewIndices.length === 0) return;
    const deckIdx = reviewIndices[reviewIdx];
    const item = displayRun.deck[deckIdx];
    if (!item) return;
    const res = gradeBossAnswer({
      item,
      rawInput: reviewInput,
      usedHint: false,
      alreadyNearMiss: false,
      isTyping: true,
      isImageChoice: false,
    });
    if (res.status === 'correct') {
      soundService.playHitSound(2);
      setReviewMsg('✓ Đã nhớ đúng!');
      markReviewPassed(deckIdx);
    } else {
      soundService.playErrorSound();
      setReviewMsg(`Thử lại nhé. Chữ đầu là "${item.word[0]}", gồm ${item.word.length} chữ cái.`);
    }
  };

  // Kiểm tra tự ôn chạm hình cho nhóm 0 (0–5 tuổi): ẩn chữ cho đến khi chạm đúng hình
  const checkReviewImageTap = (pickedWordId: string) => {
    if (!displayRun || reviewIndices.length === 0) return;
    const deckIdx = reviewIndices[reviewIdx];
    const item = displayRun.deck[deckIdx];
    if (!item) return;
    if (pickedWordId === item.wordId) {
      soundService.playHitSound(2);
      setReviewRevealed(true);
      setReviewMsg(`✓ Đã nhớ đúng! (${item.word})`);
      markReviewPassed(deckIdx);
    } else {
      soundService.playErrorSound();
      setReviewMsg('Thử chạm lại hình nhé!');
    }
  };

  // Dữ liệu BXH, Cộng đồng, Hồ sơ tuần
  const bestRanked = useMemo(
    () =>
      Math.max(
        0,
        remoteState?.me?.best_score ?? 0,
        store.rankedBestByWeek?.[weekKey] ?? 0,
        ...store.history
          .filter((h) => h.type === 'rank' && h.weekKey === weekKey && !h.expired)
          .map(calcRunPoints)
      ),
    [remoteState?.me?.best_score, store.history, store.rankedBestByWeek, weekKey]
  );
  const bestSolo = useMemo(
    () => Math.max(0, ...store.history.filter((h) => h.type !== 'rank').map(calcRunPoints)),
    [store.history]
  );
  const totalCrystals = useMemo(
    () => store.history.reduce((sum, h) => sum + (h.claimed ? crystalReward(h) : 0), 0),
    [store.history]
  );
  const localCommunity = useMemo(() => getCommunityEnergy(store.history, weekKey), [store.history, weekKey]);
  const community = useMemo(() => {
    if (isOnlineMode && remoteCommunity) {
      const target = Math.max(1, remoteCommunity.target);
      const pct = Math.min(100, Math.round((remoteCommunity.total / target) * 100));
      return {
        total: remoteCommunity.total,
        target,
        pct,
        userContribution: remoteCommunity.userContribution,
        isRemote: true,
      };
    }
    return { ...localCommunity, isRemote: false };
  }, [isOnlineMode, remoteCommunity, localCommunity]);

  const confirmModal = () => {
    const cur = modal;
    setModal('');
    if (cur === 'leave') {
      setScreen(pendingDest);
    } else if (cur === 'hint') {
      if (remoteRunIdRef.current && activeRun?.type === 'rank') {
        void WeeklyBossService.markHint(remoteRunIdRef.current, activeRun.index);
      }
      updateStore((prev) =>
        prev.activeRun ? { ...prev, activeRun: { ...prev.activeRun, hintOpen: true } } : prev
      );
    } else if (cur === 'audio') {
      updateStore((prev) =>
        prev.activeRun ? { ...prev, activeRun: { ...prev.activeRun, altReading: true } } : prev
      );
    } else if (cur === 'empty') {
      void startRun('sample', true);
    } else if (cur === 'offline') {
      if (remoteRunIdRef.current) {
        void runReconciliation(remoteRunIdRef.current);
      } else {
        void fetchRemoteState();
      }
    } else if (cur === 'loadError') {
      void fetchRemoteState();
    } else if (cur === 'rewardError') {
      void claimReward();
    } else if (cur === 'authExpired') {
      // Chuyển sang chơi Cá nhân cục bộ để không gián đoạn học
      setRemoteRunId(null);
      updateStore((prev) =>
        prev.activeRun ? { ...prev, activeRun: { ...prev.activeRun, type: 'solo' } } : prev
      );
    }
  };

  const cancelModal = () => {
    const cur = modal;
    setModal('');
    if (cur === 'loadError' || cur === 'offline') {
      // Cho phép tiếp tục chế độ Cá nhân ngoại tuyến
      setRemoteRunId(null);
    }
  };

  const MODAL_COPY: Record<
    Exclude<ModalKind, ''>,
    { title: string; body: string; cta: string; cancel?: boolean; cancelLabel?: string }
  > = {
    rules: {
      title: 'Luật sự kiện',
      body: 'Mỗi câu tự nhớ được tính 100 điểm, có gợi ý tính 50. Đạt ít nhất một nửa số câu đúng để hoàn thành thử thách. Câu sai được giữ lại để ôn.',
      cta: 'Tiếp tục',
    },
    pause: {
      title: 'Đang tạm dừng',
      body: 'Câu hiện tại đã được lưu. Tiếp tục khi bạn sẵn sàng.',
      cta: 'Tiếp tục',
    },
    leave: {
      title: 'Lưu và rời trận?',
      body: 'Bạn có thể trở lại đúng câu này từ Sảnh Đấu.',
      cta: 'Lưu và rời',
      cancel: true,
    },
    hint: {
      title: 'Mở gợi ý',
      body: 'Gợi ý giúp bạn tiếp tục. Câu trả lời đúng sau gợi ý được ghi là “Cần gợi ý” (50 điểm).',
      cta: 'Dùng gợi ý',
      cancel: true,
    },
    audio: {
      title: 'Chuyển sang câu nhìn hình hoặc đọc',
      body: 'Âm thanh đang tạm gián đoạn. Câu thay thế giữ nguyên tiến trình và không trừ điểm.',
      cta: 'Đổi câu',
      cancel: true,
    },
    empty: {
      title: 'Chưa đủ từ trong tuần',
      body: 'Bạn mới học ít từ. Chơi ngay trận làm quen với bộ từ chọn lọc từ MasterVoca — điểm vẫn được lưu trong lịch sử cá nhân.',
      cta: 'Chơi trận làm quen',
      cancel: true,
    },
    reward: {
      title: 'Đã nhận tinh thể',
      body: 'Tinh thể đã xuất hiện trong Hồ sơ tuần và đã được quy đổi cộng vào XP của bạn.',
      cta: 'Tiếp tục',
    },
    offline: {
      title: 'Mất kết nối',
      body: 'Trận đang tạm dừng để bảo toàn tiến trình. Hãy kiểm tra mạng và bấm Kết nối lại.',
      cta: 'Kết nối lại',
      cancel: true,
      cancelLabel: 'Chơi cá nhân',
    },
    loadError: {
      title: 'Chưa tải được sự kiện',
      body: 'Không thể kết nối máy chủ sự kiện lúc này. Bạn có thể thử lại hoặc chơi chế độ Cá nhân ngoại tuyến.',
      cta: 'Thử lại',
      cancel: true,
      cancelLabel: 'Chơi Solo ngoại tuyến',
    },
    duplicate: {
      title: 'Đáp án đã được ghi',
      body: 'Câu này chỉ tính điểm một lần. Hệ thống đã đồng bộ tiến trình mới nhất.',
      cta: 'Tiếp tục',
    },
    expired: {
      title: 'Tuần đấu đã khép lại',
      body: 'Bạn vẫn có thể hoàn thành lượt cá nhân để ôn từ. Lượt này không ghi BXH tuần.',
      cta: 'Tiếp tục',
    },
    rewardError: {
      title: 'Chưa nhận được tinh thể',
      body: 'Kết nối bị gián đoạn khi nhận thưởng. Tinh thể của bạn vẫn được bảo toàn, hãy thử nhận lại.',
      cta: 'Nhận lại',
      cancel: true,
    },
    timeout: {
      title: 'Hết giờ thử thách',
      body: 'Câu này đã hết thời gian đếm ngược và được lưu lại để bạn ôn tập sau trận.',
      cta: 'Tiếp tục',
    },
    authExpired: {
      title: 'Phiên đăng nhập hết hạn',
      body: 'Phiên đăng nhập đã hết hạn. Bạn có thể chuyển sang tiếp tục chế độ Cá nhân mà không mất tiến trình.',
      cta: 'Tiếp tục Cá nhân',
      cancel: true,
    },
  };

  const navItems: { id: Screen; label: string; icon?: React.ReactNode }[] = [
    { id: 'home', label: 'Sảnh Đấu' },
    { id: 'rank', label: 'BXH', icon: <Trophy className="h-3.5 w-3.5" /> },
    { id: 'notes', label: 'Thông báo', icon: <Bell className="h-3.5 w-3.5" /> },
    { id: 'history', label: 'Hồ sơ tuần', icon: <History className="h-3.5 w-3.5" /> },
    { id: 'settings', label: 'Tuỳ chỉnh', icon: <Settings2 className="h-3.5 w-3.5" /> },
  ];

  const hasUnfinished = Boolean(activeRun && !activeRun.done);
  const remoteActiveRun = remoteState?.me?.active_run && remoteState.me.active_run.status === 'active'
    ? remoteState.me.active_run
    : null;

  // Derived view data for Fight screen (tránh IIFE trong JSX để không vi phạm react-hooks/refs)
  const fightIdx = activeRun?.index ?? 0;
  const fightItem = activeRun?.deck[fightIdx] ?? null;
  const fightPhase = activeRun ? phaseOfIndex(fightIdx, activeRun.deck.length) : 0;
  const fightAns = activeRun?.answers[fightIdx];
  const fightStreak = activeRun ? computeCurrentStreak(activeRun.answers) : 0;
  const fightMilestoneText = feedbackFx?.kind === 'streak' ? streakMilestoneLabel(feedbackFx.streak) : null;
  const currentRunPoints = activeRun ? calcRunPoints(activeRun) : 0;
  const rawBossHp = activeRun ? computeBossHpState(activeRun) : null;
  const bossHp = rawBossHp
    ? shieldBlockedCount > 0
      ? (() => {
          const adjHp = Math.max(0, rawBossHp.hp - shieldBlockedCount * 35);
          return {
            ...rawBossHp,
            hp: adjHp,
            hpPercent: rawBossHp.maxHp > 0 ? Math.round((adjHp / rawBossHp.maxHp) * 100) : 0,
            bossHealed: false,
          };
        })()
      : rawBossHp
    : null;
  const fightBaseKind =
    activeRun && fightItem
      ? fightItem.kind ?? questionKindFor(activeRun.ageGroup, fightIdx, activeRun.deck.length, fightItem.word)
      : 'meaning-choice';
  const fightEffectiveKind =
    (fightBaseKind === 'audio-image' || fightBaseKind === 'mystery-box' || fightBaseKind === 'feed-dragon') &&
    activeRun?.altReading
      ? 'reading-image'
      : fightBaseKind === 'listen-meaning' && activeRun?.altReading
      ? 'meaning-choice'
      : fightBaseKind;
  const fightIsMysteryBox = fightEffectiveKind === 'mystery-box';
  const fightIsFeedDragon = fightEffectiveKind === 'feed-dragon';
  const fightIsPhonicsMissing =
    fightEffectiveKind === 'phonics-missing' && Boolean(fightItem?.missingLetterData);
  const fightIsPairMatch =
    fightEffectiveKind === 'pair-match' && Boolean(fightItem?.pairMatchData);
  const fightIsGroupSort =
    fightEffectiveKind === 'group-sort' && Boolean(fightItem?.groupSortData);
  const fightIsOddOneOut =
    fightEffectiveKind === 'odd-one-out' && Boolean(fightItem?.oddOneOutData);
  const fightIsAnagram =
    fightEffectiveKind === 'anagram' && Boolean(fightItem?.anagramLetters);
  const fightIsSpecialRound =
    fightIsMysteryBox ||
    fightIsFeedDragon ||
    fightIsPhonicsMissing ||
    fightIsPairMatch ||
    fightIsGroupSort ||
    fightIsOddOneOut ||
    fightIsAnagram;
  const fightIsImageChoice =
    fightEffectiveKind === 'audio-image' || fightEffectiveKind === 'reading-image';
  const fightNeedsImageOptions = fightIsImageChoice || fightIsMysteryBox || fightIsFeedDragon;
  const fightIsImageWord = fightEffectiveKind === 'image-word';
  const fightIsListenMeaning = fightEffectiveKind === 'listen-meaning';
  const fightIsSentenceChips = fightEffectiveKind === 'sentence-chips';
  const fightTyping = fightEffectiveKind === 'context-typing';
  const fightStageTitle = phaseList[fightPhase].name;
  const fightQuestionText = fightItem
    ? fightEffectiveKind === 'audio-image'
      ? 'Nghe rồi chạm vào hình'
      : fightEffectiveKind === 'reading-image'
      ? `Chạm vào hình ${fightItem.meaning}`
      : fightEffectiveKind === 'mystery-box'
      ? 'Hộp bí mật: Mở hộp rồi chạm đúng hình!'
      : fightEffectiveKind === 'feed-dragon'
      ? 'Cho Rồng ăn đúng món nhé!'
      : fightEffectiveKind === 'phonics-missing'
      ? 'Điền chữ cái còn thiếu để hoàn thành từ'
      : fightEffectiveKind === 'pair-match'
      ? 'Ghép các cặp ăn khớp để dọn sạch bảng'
      : fightEffectiveKind === 'group-sort'
      ? 'Phân loại thẻ vào đúng rổ nhé!'
      : fightEffectiveKind === 'odd-one-out'
      ? 'Tìm 1 thẻ khác nhóm!'
      : fightEffectiveKind === 'anagram'
      ? 'Xếp các ô chữ cái thành từ tiếng Anh đúng'
      : fightEffectiveKind === 'image-word'
      ? `Hình này là từ nào? (${fightItem.meaning})`
      : fightEffectiveKind === 'listen-meaning'
      ? 'Nghe phát âm và chọn nghĩa tiếng Việt đúng'
      : fightEffectiveKind === 'sentence-chips'
      ? `Ghép câu tiếng Anh cho: “${fightItem.sentenceVi || fightItem.meaning}”`
      : fightEffectiveKind === 'meaning-choice'
      ? `Từ nào có nghĩa là “${fightItem.meaning}”?`
      : fightItem.pool === 'kids'
      ? `Gõ từ tiếng Anh cho “${fightItem.meaning}”`
      : fightItem.sentence
    : '';
  const fightImageOptions = fightItem && fightNeedsImageOptions ? getOrderedImageOptions(fightItem, fightIdx) : [];
  const fightMeaningOptions = fightItem && fightIsListenMeaning ? getOrderedMeaningOptions(fightItem, fightIdx) : [];
  const fightShuffledChips = fightItem && fightIsSentenceChips ? getShuffledSentenceChips(fightItem, fightIdx) : [];
  const fightWordOptions =
    fightItem &&
    !fightNeedsImageOptions &&
    !fightIsListenMeaning &&
    !fightIsSentenceChips &&
    !fightTyping &&
    !fightIsSpecialRound
      ? getOrderedWordOptions(fightItem, fightIdx)
      : [];
  const fightAnsGrade = fightAns ? resolveBossAnswerGrade(fightAns) : null;

  const visibleImageOptions = fightImageOptions.filter((opt) => !eliminatedOptions.includes(opt.wordId));
  const visibleMeaningOptions = fightMeaningOptions.filter((opt) => !eliminatedOptions.includes(opt));
  const visibleWordOptions = fightWordOptions.filter((opt) => !eliminatedOptions.includes(opt));

  // Dùng vật phẩm trợ chiến trong trận (tối đa MAX_ITEMS_PER_RUN = 2 lần/trận, giữ nguyên 100đ, KHÔNG bật hintOpen)
  const activateBattleItem = (itemId: BossItemId) => {
    if (!activeRun || !fightItem || fightAns || submitting) return;
    if (itemsUsedThisRun >= MAX_ITEMS_PER_RUN) return;
    if ((metaStore.inventory[itemId] ?? 0) <= 0) return;

    if (itemId === 'mirror-5050') {
      if (eliminatedOptions.length > 0 || mirrorHintText !== null) return;
      if (fightTyping) {
        const res = consumeBossItem(metaStore, itemId);
        if (!res.ok) return;
        saveBossMetaStore(res.store);
        setMetaStore(res.store);
        setItemsUsedThisRun((n) => n + 1);
        const prefix = fightItem.word.slice(0, Math.min(2, fightItem.word.length));
        setMirrorHintText(
          `🪞 Gương Soi 50/50: Bắt đầu bằng “${prefix}…” (${fightItem.word.length} chữ cái) — vẫn giữ nguyên 100đ!`
        );
        return;
      }
      const wrongKeys = fightIsListenMeaning
        ? fightMeaningOptions.filter((m) => m !== fightItem.meaning)
        : fightIsImageChoice
        ? fightImageOptions.filter((o) => o.wordId !== fightItem.wordId).map((o) => o.wordId)
        : fightWordOptions.filter((w) => w !== fightItem.word);
      if (wrongKeys.length < 2) return;
      const res = consumeBossItem(metaStore, itemId);
      if (!res.ok) return;
      saveBossMetaStore(res.store);
      setMetaStore(res.store);
      setItemsUsedThisRun((n) => n + 1);
      setEliminatedOptions(wrongKeys.slice(0, 2));
      return;
    }

    if (itemId === 'frost-clock') {
      if (!isTimerActive) return;
      const res = consumeBossItem(metaStore, itemId);
      if (!res.ok) return;
      saveBossMetaStore(res.store);
      setMetaStore(res.store);
      setItemsUsedThisRun((n) => n + 1);
      setTimeLeft((t) => t + 10);
      setStatusBanner('⏳ Đồng Hồ Băng: +10 giây cho câu hiện tại!');
      return;
    }

    if (itemId === 'rune-shield') {
      if (shieldActive) return;
      const res = consumeBossItem(metaStore, itemId);
      if (!res.ok) return;
      saveBossMetaStore(res.store);
      setMetaStore(res.store);
      setItemsUsedThisRun((n) => n + 1);
      setShieldActive(true);
      setStatusBanner('🛡️ Khiên Cổ Ngữ đã kích hoạt — chặn 1 lần Trùm hồi giáp!');
    }
  };

  const handleBuyItem = (itemId: BossItemId) => {
    const res = buyBossItem(metaStore, itemId);
    if (!res.ok) return;
    saveBossMetaStore(res.store);
    setMetaStore(res.store);
    soundService.playHitSound(1);
  };

  const handleBuyTitle = (titleId: string) => {
    const res = buyBossTitle(metaStore, titleId);
    if (!res.ok) return;
    saveBossMetaStore(res.store);
    setMetaStore(res.store);
    soundService.playStarReveal?.(1);
  };

  const handleToggleEquipTitle = (titleId: string) => {
    const nextId = metaStore.equippedTitle === titleId ? null : titleId;
    const res = equipBossTitle(metaStore, nextId);
    if (!res.ok) return;
    saveBossMetaStore(res.store);
    setMetaStore(res.store);
  };

  // Derived view data for Review screen
  const reviewDeckIdx = reviewIndices[reviewIdx] ?? 0;
  const reviewItem = displayRun && reviewIndices.length > 0 ? displayRun.deck[reviewDeckIdx] ?? null : null;
  const reviewAns = displayRun && reviewIndices.length > 0 ? displayRun.answers[reviewDeckIdx] : undefined;
  const reviewIsAge0 = displayRun?.ageGroup === 0;
  const reviewImgOptions =
    reviewItem && reviewIsAge0 ? getOrderedImageOptions(reviewItem, reviewDeckIdx) : [];

  return (
    <div
      data-testid="weekly-boss-arena"
      data-mode={store.mode}
      className="wb-root flex min-h-screen w-full flex-col"
    >
      {/* Thanh điều hướng nội bộ Trùm cuối tuần — Khung gỗ Quán Trọ */}
      <div className="mx-auto w-full max-w-[1040px] px-4 pt-3 sm:px-6">
        <header className="wb-wood-header flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-5">
          <span className="wb-rivet left-1.5 top-1.5" aria-hidden="true" />
          <span className="wb-rivet right-1.5 top-1.5" aria-hidden="true" />
          <span className="wb-rivet bottom-1.5 left-1.5" aria-hidden="true" />
          <span className="wb-rivet bottom-1.5 right-1.5" aria-hidden="true" />
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onExit}
              aria-label="Thoát Trùm cuối tuần"
              className="wb-btn inline-flex h-9 items-center gap-1.5 px-3 text-xs"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">MasterVoca</span>
            </button>
            <div className="flex items-center gap-2 font-extrabold tracking-tight">
              <span
                className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] border-2 border-[#1c1008] text-sm font-black shadow-inner"
                style={{ background: 'linear-gradient(180deg, #ffd46b 0%, #f5a638 100%)', color: '#261408' }}
              >
                W
              </span>
              <span className="text-[15px] text-[#fff3de]">Trùm cuối tuần</span>
            </div>
          </div>

          <nav aria-label="Điều hướng Trùm cuối tuần" className="flex flex-wrap items-center gap-1.5">
            {navItems.map((item) => {
              const active = screen === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`wb-nav-${item.id}`}
                  onClick={() => navigate(item.id)}
                  className={`wb-btn relative inline-flex items-center gap-1.5 px-3 py-1.5 text-xs sm:text-[13px] ${
                    active ? 'wb-btn-cta' : ''
                  }`}
                >
                  {item.icon}
                  {item.label}
                  {item.id === 'notes' && !store.readNotes && (
                    <span className="h-2 w-2 rounded-full bg-[#ff453a] shadow-[0_0_6px_#ff453a]" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </nav>
        </header>

        {/* Banner trạng thái đồng bộ / offline / lệch đồng hồ */}
        {(statusBanner || clockSkewed || (!isOnline && isBackendConfigured)) && (
          <div
            role="status"
            data-testid="wb-status-banner"
            className="wb-row-highlight mt-2 flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 text-xs font-bold text-[#ffd46b]"
          >
            <span className="inline-flex items-center gap-1.5">
              {!isOnline && <WifiOff className="h-3.5 w-3.5" />}
              {statusBanner ??
                (!isOnline
                  ? 'Đang ngoại tuyến — Chế độ Cá nhân luôn sẵn sàng.'
                  : 'Đang đồng bộ theo giờ máy chủ.')}
            </span>
            {statusBanner && (
              <button
                type="button"
                onClick={() => setStatusBanner(null)}
                className="underline opacity-80 hover:opacity-100"
              >
                Đóng
              </button>
            )}
          </div>
        )}
      </div>

      {/* Nội dung chính */}
      <main className="mx-auto w-full max-w-[1040px] flex-1 px-4 py-6 sm:px-6">
        {/* 1. SẢNH */}
        {screen === 'home' && (
          <div className="space-y-4">
            <section className="wb-hero">
              <div className="absolute inset-0 z-0">
                <ValleyDragonCanvas mode={store.mode} bossId={activeBoss.id} />
              </div>
              <div className="relative z-10 max-w-[600px] p-6 sm:p-8">
                <p
                  className="font-mono text-xs font-bold uppercase tracking-[0.14em]"
                  style={{ color: '#ffd09e' }}
                >
                  Sự kiện tuần {weekNum} &nbsp;/&nbsp; {dateRange}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span
                    data-testid="wb-active-boss-badge"
                    className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#1c1008] bg-[#24130a]/90 px-3 py-1 text-xs font-extrabold text-[#ffd46b] shadow"
                    style={{ borderColor: activeBoss.accentColor }}
                  >
                    <span aria-hidden="true">{activeBoss.badgeEmoji}</span>
                    {activeBoss.name} · {activeBoss.zone}
                  </span>
                  {selectedBossId && selectedBossId !== weeklyBoss.id && (
                    <button
                      type="button"
                      data-testid="wb-reset-weekly-boss"
                      onClick={() => setSelectedBossId(null)}
                      className="rounded-full border border-[#ffd46b]/50 bg-[#24130a]/80 px-2.5 py-1 text-[11px] font-bold text-[#ffe5b4] hover:bg-[#3a2213]"
                    >
                      Về Trùm tuần này
                    </button>
                  )}
                </div>
                <h1 className="mt-1.5 text-4xl font-black leading-[1.06] tracking-[-0.04em] sm:text-5xl">
                  Trùm cuối tuần
                </h1>
                <p className="mt-2.5 text-[15px] leading-relaxed text-[#fff3e9]/90">
                  {store.mode === 0
                    ? 'Dẫn rồng con về tổ bằng những từ em đã học.'
                    : store.mode === 2
                    ? 'Một trận ngắn để tìm ra những từ bạn thực sự nhớ.'
                    : `${activeBoss.name} thức giấc tại ${activeBoss.zone}. ${activeBoss.tagline}`}
                </p>
                <div
                  data-testid="wb-boss-skill-card"
                  className="mt-3 rounded-lg border border-[#ffd46b]/35 bg-[#1b0f08]/80 px-3.5 py-2 text-xs text-[#ffe8cc]"
                >
                  <strong className="text-[#ffd46b]">Kỹ năng · {activeBoss.skillName}:</strong>{' '}
                  {activeBoss.skillDesc}
                </div>
                <div className="mt-5 flex flex-wrap items-center gap-3">
                  {hasUnfinished ? (
                    <button
                      type="button"
                      data-testid="wb-resume-hero"
                      onClick={() => setScreen('fight')}
                      className="wb-btn wb-btn-cta inline-flex items-center gap-2 px-5 py-2.5 text-sm"
                    >
                      Tiếp tục câu {activeRun!.index + 1}
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  ) : remoteActiveRun && isOnlineRankedEligible ? (
                    <button
                      type="button"
                      data-testid="wb-resume-ranked"
                      onClick={() => {
                        const hydrated = hydrateRemoteBossRun(remoteActiveRun);
                        setRemoteRunId(remoteActiveRun.id);
                        setRemoteVersion(remoteActiveRun.version);
                        updateStore((prev) => ({ ...prev, activeRun: hydrated }));
                        setViewingRun(null);
                        setScreen('fight');
                      }}
                      className="wb-btn wb-btn-cta inline-flex items-center gap-2 px-5 py-2.5 text-sm"
                    >
                      Tiếp tục trận xếp hạng (Câu {remoteActiveRun.current_index + 1}/{remoteActiveRun.total_questions})
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      data-testid="wb-enter-arena"
                      onClick={() => setScreen('prep')}
                      className="wb-btn wb-btn-cta inline-flex items-center gap-2 px-5 py-2.5 text-sm"
                    >
                      Vào đấu trường
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    data-testid="wb-open-rules"
                    onClick={() => setModal('rules')}
                    className="wb-btn px-4 py-2.5 text-sm"
                  >
                    Luật chơi
                  </button>
                </div>
              </div>
            </section>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-[1.25fr_1fr]">
              <section className="wb-wood-board p-5 sm:p-6">
                <span className="wb-rivet left-2 top-2" aria-hidden="true" />
                <span className="wb-rivet right-2 top-2" aria-hidden="true" />
                <span className="wb-rivet bottom-2 left-2" aria-hidden="true" />
                <span className="wb-rivet bottom-2 right-2" aria-hidden="true" />
                <p className="font-mono text-xs font-bold uppercase tracking-[0.12em] text-[var(--wb-mut)]">
                  Hành trình tuần này
                </p>
                <h2 className="mt-1 text-xl font-extrabold tracking-tight">Ba chặng qua thung lũng</h2>
                <div className="mt-3 divide-y divide-[var(--wb-line)]">
                  {phaseList.map((ph) => (
                    <div key={ph.num} className="flex items-center justify-between py-2.5 text-sm">
                      <span>
                        <span className="mr-2 font-mono text-xs text-[var(--wb-mut)]">{ph.num}</span>
                        {ph.name}
                      </span>
                      <strong className="text-[var(--wb-ink)]">{ph.skill}</strong>
                    </div>
                  ))}
                </div>
              </section>

              <section className="wb-wood-board flex flex-col justify-between p-5 sm:p-6">
                <span className="wb-rivet left-2 top-2" aria-hidden="true" />
                <span className="wb-rivet right-2 top-2" aria-hidden="true" />
                <span className="wb-rivet bottom-2 left-2" aria-hidden="true" />
                <span className="wb-rivet bottom-2 right-2" aria-hidden="true" />
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-mono text-xs font-bold uppercase tracking-[0.12em] text-[var(--wb-mut)]">
                        Cộng đồng
                      </p>
                      <h2 className="mt-1 text-xl font-extrabold tracking-tight">Thắp sáng cổng thành</h2>
                    </div>
                    <PixelIcon kind="castle" className="h-10 w-12 shrink-0" />
                  </div>
                  <div className="wb-track mt-3">
                    <i style={{ width: `${community.pct}%` }} />
                  </div>
                  <p className="mt-2 text-sm text-[var(--wb-mut)] tabular-nums">
                    {formatInt(community.total, locale)} / {formatInt(community.target, locale)}{' '}
                    {community.isRemote ? 'viên năng lượng' : 'viên năng lượng mẫu'}
                  </p>
                </div>
                <div className="mt-4">
                  <button
                    type="button"
                    onClick={() => navigate('community')}
                    className="wb-btn inline-flex items-center gap-1.5 px-4 py-2 text-sm"
                  >
                    Xem mục tiêu
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </section>
            </div>
          </div>
        )}

        {/* 2. CHUẨN BỊ THÁCH ĐẤU */}
        {screen === 'prep' && (
          <div className="mx-auto max-w-[820px]">
            <p className="font-mono text-xs font-bold uppercase tracking-[0.14em] text-[var(--wb-mut)]">
              {activeBoss.zone} · Tuần {weekNum}
            </p>
            <h2 className="mt-1 text-3xl font-extrabold tracking-tight">Chuẩn bị thách đấu</h2>
            <div className="mt-5">
              <TavernBoard>
                <div className="divide-y divide-[var(--wb-line)] text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2 py-3">
                    <span className="inline-flex items-center gap-2 text-[var(--wb-mut)]">
                      Trùm thách đấu
                      <span aria-hidden="true" className="text-base">{activeBoss.badgeEmoji}</span>
                    </span>
                    <div className="text-right">
                      <strong className="text-[15px] text-[#ffd46b]">{activeBoss.name}</strong>
                      <p className="text-xs text-[var(--wb-mut)]">
                        {activeBoss.skillName}: {activeBoss.skillDesc}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between py-3">
                    <span className="inline-flex items-center gap-2 text-[var(--wb-mut)]">
                      Chế độ
                      <PixelIcon kind="swords" className="h-5 w-5" />
                    </span>
                    <strong className="text-[15px]">{isExplore ? 'Khám phá' : 'Săn trùm cá nhân'}</strong>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <span className="inline-flex items-center gap-2 text-[var(--wb-mut)]">
                      Thời lượng & Độ dài
                      <PixelIcon kind="scroll" className="h-5 w-5" />
                    </span>
                    <div className="flex flex-wrap items-center justify-end gap-1.5" data-testid="wb-duration-picker">
                      {DURATION_OPTIONS.map((mins) => {
                        const qCount = deckLengthForAgeAndDuration(store.age, mins);
                        const active = activeDuration === mins;
                        return (
                          <button
                            key={mins}
                            type="button"
                            data-testid={`wb-dur-${mins}`}
                            onClick={() => selectDuration(mins)}
                            className={`wb-btn px-2.5 py-1 text-xs ${active ? 'wb-btn-cta' : ''}`}
                          >
                            {DURATION_LABELS[mins]} · {qCount} câu
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-4 py-3">
                    <span className="inline-flex items-center gap-2 text-[var(--wb-mut)]">
                      Nguồn từ thật
                      <PixelIcon kind="book" className="h-5 w-5" />
                    </span>
                    <strong className="text-right text-[15px]">
                      {store.age < 2
                        ? 'Kho Bé học (Hình & âm thanh)'
                        : `${deckPreview.counts.recent} từ vừa học · ${deckPreview.counts.review} từ ôn · ${deckPreview.counts.context + deckPreview.counts.sample} ngữ cảnh mới`}
                    </strong>
                  </div>
                  <div className="flex items-center justify-between py-3">
                    <span className="inline-flex items-center gap-2 text-[var(--wb-mut)]">
                      Nhóm tuổi & phong cách
                      <PixelIcon kind="shield" className="h-5 w-5" />
                    </span>
                    <strong className="text-[15px]">
                      {AGE_LABELS[store.age]} · {MODE_LABELS[store.mode]}
                    </strong>
                  </div>
                </div>
                <p className="mt-4 text-sm text-[var(--wb-mut)]">
                  {store.age === 0
                    ? 'Người lớn có thể ngồi cùng và đọc từ cho bé.'
                    : 'Bạn có thể mở gợi ý ở từng câu. Trận tự động lưu nếu cần tạm dừng.'}
                </p>
                <div className="mt-5 flex flex-wrap gap-3">
                  <button
                    type="button"
                    data-testid="wb-begin-btn"
                    disabled={submitting}
                    onClick={() => void startRun('solo')}
                    className="wb-btn wb-btn-cta inline-flex items-center gap-2 px-5 py-2.5 text-sm disabled:opacity-60"
                  >
                    Bắt đầu
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  {isOnlineRankedEligible && (
                    <button
                      type="button"
                      data-testid="wb-begin-ranked-btn"
                      disabled={submitting}
                      onClick={() => void startRun('rank')}
                      className="wb-btn inline-flex items-center gap-2 px-4 py-2.5 text-sm disabled:opacity-60"
                    >
                      <Trophy className="h-4 w-4 text-[#ffd46b]" />
                      Đấu xếp hạng tuần
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setScreen('settings')}
                    className="wb-btn px-4 py-2.5 text-sm"
                  >
                    Chỉnh hồ sơ
                  </button>
                </div>
              </TavernBoard>
            </div>
          </div>
        )}

        {/* 3. ĐẤU TRƯỜNG 3 CHẶNG */}
        {screen === 'fight' && activeRun && fightItem && (
          <div className="mx-auto max-w-[820px]" data-testid="wb-fight" data-question-kind={fightEffectiveKind}>
            <p className="font-mono text-xs font-bold uppercase tracking-[0.14em] text-[var(--wb-mut)]">
              {activeBoss.zone} · Tuần {weekNum}
              {activeRun.type === 'rank' ? ' · Xếp hạng' : ''}
            </p>
            <h2 className="mt-1 text-3xl font-extrabold tracking-tight">{fightStageTitle}</h2>

            {stageClearPhase !== null && bossHp ? (
              <div className="mt-5" data-testid="wb-stage-clear">
                <TavernBoard>
                  <p className="font-mono text-xs font-bold uppercase tracking-[0.14em] text-[#ffd46b]">
                    Điểm lưu chặng · Checkpoint
                  </p>
                  <h3 className="mt-1 text-2xl font-extrabold">
                    Đã vượt Chặng {stageClearPhase + 1}: {phaseList[stageClearPhase].name}!
                  </h3>
                  <p className="mt-2 text-sm text-[var(--wb-mut)]">
                    Tiến trình trận đấu đã được lưu tự động. Bạn có thể nghỉ một nhịp rồi tiếp tục hoặc quay lại sau từ Sảnh Đấu.
                  </p>
                  {checkpointDrop && (
                    <div
                      data-testid="wb-checkpoint-drop"
                      className="wb-row-highlight mt-3 flex items-center gap-2.5 px-3.5 py-2.5 text-sm font-bold text-[#ffd46b]"
                    >
                      <span aria-hidden="true" className="text-lg">🎁</span>
                      <span>
                        Nhặt được vật phẩm trợ chiến:{' '}
                        <strong className="text-[#fff3de]">
                          {checkpointDrop.emoji} {checkpointDrop.name}
                        </strong>{' '}
                        <span className="text-xs font-normal text-[var(--wb-mut)]">
                          ({checkpointDrop.shortDesc})
                        </span>
                      </span>
                    </div>
                  )}
                  <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                    <div className="wb-row-box p-3 text-center">
                      <p className="text-xs text-[var(--wb-mut)]">Điểm hiện tại</p>
                      <p className="mt-1 text-xl font-black tabular-nums text-[#ffd46b]">{currentRunPoints}</p>
                    </div>
                    <div className="wb-row-box p-3 text-center">
                      <p className="text-xs text-[var(--wb-mut)]">HP {activeBoss.name} còn lại</p>
                      <p className="mt-1 text-xl font-black tabular-nums text-[#fca5a5]">
                        {bossHp.hp} / {bossHp.maxHp}
                      </p>
                    </div>
                    <div className="wb-row-box col-span-2 p-3 text-center sm:col-span-1">
                      <p className="text-xs text-[var(--wb-mut)]">Chặng tiếp theo</p>
                      <p className="mt-1 text-base font-extrabold text-[#fff3de]">
                        Chặng {stageClearPhase + 2}: {phaseList[stageClearPhase + 1].name}
                      </p>
                    </div>
                  </div>
                  <div className="mt-5 flex flex-wrap gap-3">
                    <button
                      type="button"
                      data-testid="wb-stage-continue-btn"
                      onClick={() => {
                        setStageClearPhase(null);
                        setCheckpointDrop(null);
                        setTimeLeft(bossTimerSec);
                      }}
                      className="wb-btn wb-btn-cta inline-flex items-center gap-2 px-5 py-2.5 text-sm"
                    >
                      Sang Chặng {stageClearPhase + 2}: {phaseList[stageClearPhase + 1].name}
                      <ArrowRight className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setStageClearPhase(null);
                        setScreen('home');
                      }}
                      className="wb-btn px-4 py-2.5 text-sm"
                    >
                      Tạm nghỉ (Về Sảnh Đấu)
                    </button>
                  </div>
                </TavernBoard>
              </div>
            ) : (
            <div
              className={`mt-5 rounded-[14px] transition-shadow ${
                feedbackFx?.kind === 'wrong'
                  ? 'wb-wrong-shake'
                  : feedbackFx
                  ? 'wb-correct-pulse'
                  : ''
              } ${fightStreak >= 2 && feedbackFx?.kind !== 'wrong' ? 'wb-streak-glow' : ''}`}
              data-testid="wb-battle-card"
              data-fx={feedbackFx?.kind ?? ''}
            >
              <TavernBoard>
                {/* Battlemap Pixel-Art + Thanh HP Trùm */}
                <div
                  className={`relative mb-4 overflow-hidden rounded-lg border-[3px] border-[#1c1008] shadow-inner ${
                    feedbackFx?.kind === 'wrong'
                      ? 'wb-dragon-counter'
                      : feedbackFx
                      ? 'wb-dragon-hit'
                      : ''
                  }`}
                  style={{ height: store.mode === 2 ? 64 : 118, background: '#332c46' }}
                >
                  <ValleyDragonCanvas mode={store.mode} bossId={activeBoss.id} />
                  <span
                    className="absolute left-3 top-2.5 rounded-md border border-[#1c1008] px-2.5 py-1 text-xs font-extrabold shadow"
                    style={{ background: 'rgba(34, 19, 10, 0.88)', color: '#fff3de' }}
                  >
                    {isExplore ? 'Rồng con' : `${activeBoss.badgeEmoji} ${activeBoss.name}`}
                  </span>
                  {bossHp && (
                    <div
                      data-testid="wb-boss-hp"
                      className="absolute bottom-2 left-3 right-3 rounded-md border border-[#1c1008] bg-[#1c1008]/85 px-2.5 py-1.5 backdrop-blur-[1px]"
                    >
                      <div className="flex items-center justify-between text-[11px] font-extrabold">
                        <span className="text-[#fca5a5]">
                          HP {activeBoss.name}: <span className="tabular-nums">{bossHp.hp}/{bossHp.maxHp}</span>
                        </span>
                        {bossHp.bossHealed ? (
                          <span className="text-[#c084fc]">🛡 {activeBoss.name} hồi +35 giáp!</span>
                        ) : bossHp.lastHitCrit && feedbackFx && feedbackFx.kind !== 'wrong' ? (
                          <span className="text-[#ffd46b]">⚡ CRIT -{bossHp.lastHitDamage} HP!</span>
                        ) : (
                          <span className="tabular-nums text-[var(--wb-mut)]">{bossHp.hpPercent}%</span>
                        )}
                      </div>
                      <div className="mt-1 h-2 w-full overflow-hidden rounded-full border border-[#1c1008] bg-[#2a150b]">
                        <div
                          className="h-full transition-all duration-300"
                          style={{
                            width: `${bossHp.hpPercent}%`,
                            background:
                              bossHp.hpPercent > 50
                                ? 'linear-gradient(90deg, #dc2626, #f97316)'
                                : bossHp.hpPercent > 20
                                ? 'linear-gradient(90deg, #ea580c, #facc15)'
                                : 'linear-gradient(90deg, #eab308, #fde047)',
                          }}
                        />
                      </div>
                    </div>
                  )}
                  {feedbackFx && feedbackFx.delta > 0 && (
                    <span
                      key={feedbackFx.seq}
                      data-testid="wb-float-score"
                      className="wb-float-score absolute left-1/2 top-1/2 z-10 rounded-full border-2 border-[#1c1008] bg-[#22c55e] px-3 py-0.5 text-sm font-black text-[#052e16] shadow-lg"
                    >
                      +{feedbackFx.delta}đ
                    </span>
                  )}
                  {fightMilestoneText && (
                    <span
                      key={`ms-${feedbackFx?.seq}`}
                      data-testid="wb-streak-milestone"
                      className="wb-streak-badge absolute right-3 top-2.5 z-10 inline-flex items-center gap-1 rounded-md border-2 border-[#1c1008] bg-gradient-to-r from-[#f59e0b] to-[#ffd46b] px-2.5 py-1 text-xs font-black text-[#2a1506] shadow-lg"
                    >
                      <Flame className="h-3.5 w-3.5" />
                      {fightMilestoneText}
                    </span>
                  )}
                </div>

                {/* Thanh tiến độ phân đoạn + chuỗi + điểm + đồng hồ (mặc định bật ở Chặng 3 cho 8–10t) */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <strong className="tabular-nums text-[var(--wb-ink)]">
                    Câu {fightIdx + 1} / {activeRun.deck.length}
                  </strong>
                  <div className="flex items-center gap-2">
                    {fightStreak >= 2 && (
                      <span
                        key={`st-${fightStreak}`}
                        data-testid="wb-streak-badge"
                        className="wb-streak-badge inline-flex items-center gap-1 rounded-md border-2 border-[#1c1008] bg-gradient-to-r from-[#b45309] to-[#f59e0b] px-2.5 py-0.5 text-xs font-black text-[#fff8e7] shadow"
                      >
                        <Flame className="h-3.5 w-3.5 text-[#fef08a]" />
                        Chuỗi x{fightStreak}
                      </span>
                    )}
                    {isTimerActive && activeRun.ageGroup >= 2 && !fightAns && (
                      <button
                        type="button"
                        data-testid="wb-timer"
                        title="Bấm để tắt đếm ngược ở chặng này"
                        onClick={() => {
                          setTimedMode(false);
                          setTimerOptOut(true);
                        }}
                        className={`inline-flex items-center gap-1 rounded-md border-2 border-[#1c1008] px-2.5 py-0.5 text-xs font-extrabold tabular-nums ${
                          timeLeft <= 5 ? 'bg-[#7f1d1d] text-[#fecaca]' : 'bg-[#23140b] text-[#ffd46b]'
                        }`}
                      >
                        <Timer className="h-3.5 w-3.5" />
                        {timeLeft}s
                      </button>
                    )}
                    <span className="rounded-md border-2 border-[#1c1008] bg-[#3a2213] px-3 py-0.5 text-xs font-extrabold tabular-nums text-[#ffd46b] shadow-inner">
                      {currentRunPoints} điểm
                    </span>
                  </div>
                </div>
                <div className="mt-2.5 grid gap-1" style={{ gridTemplateColumns: `repeat(${activeRun.deck.length}, minmax(0, 1fr))` }}>
                  {activeRun.deck.map((_, segIdx) => {
                    const answered = activeRun.answers[segIdx];
                    const isCurrent = segIdx === fightIdx;
                    const bg = answered
                      ? answered.ok
                        ? 'linear-gradient(90deg, #e07b24, #ffd46b)'
                        : 'linear-gradient(90deg, #b91c1c, #ef4444)'
                      : isCurrent
                      ? 'linear-gradient(90deg, #c97324, #f5b349)'
                      : '#23140b';
                    return (
                      <span
                        key={segIdx}
                        className="h-3 rounded-[4px] border-2 border-[#1c1008] transition-all"
                        style={{ background: bg }}
                      />
                    );
                  })}
                </div>

                {/* Hình minh họa cho dạng image-word hoặc short-typing nhóm 6–7 tuổi */}
                {(fightIsImageWord || (fightTyping && fightItem.pool === 'kids')) && (
                  <div className="wb-row-box mt-4 flex items-center justify-center gap-4 p-4">
                    <BossOptionImage
                      imageUrl={fightItem.imageUrl}
                      emoji={fightItem.emoji}
                      alt={fightItem.meaning}
                      className="h-20 w-20"
                    />
                  </div>
                )}

                {/* Câu hỏi */}
                <h3 className="mt-5 text-2xl font-extrabold leading-snug tracking-tight sm:text-[26px]">
                  {fightQuestionText}
                </h3>

                {/* Nút nghe cho dạng audio-image (nhóm 0–5 & câu 1–2 nhóm 6–7) hoặc listen-meaning (Chặng 1 nâng cao 8–10t) */}
                {(fightEffectiveKind === 'audio-image' || fightIsListenMeaning) && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      data-testid="wb-speak-btn"
                      onClick={() => speakCurrentWord(fightItem.word)}
                      className="wb-btn inline-flex items-center gap-1.5 px-4 py-2 text-sm"
                    >
                      <Volume2 className="h-4 w-4" />
                      Nghe từ
                    </button>
                    <button
                      type="button"
                      data-testid="wb-switch-reading-btn"
                      onClick={() => setModal('audio')}
                      className="wb-btn px-4 py-2 text-sm"
                    >
                      Đổi sang đọc
                    </button>
                  </div>
                )}

                {/* Khu vực trả lời HOẶC phản hồi */}
                {fightAns ? (
                  <div className="mt-4 space-y-4">
                    <div
                      data-testid="wb-feedback"
                      data-grade={fightAnsGrade ?? ''}
                      className="wb-row-box border-l-4 p-4"
                      style={{
                        borderLeftColor:
                          fightAnsGrade === 'self'
                            ? '#58cc02'
                            : fightAnsGrade === 'assisted'
                            ? '#f5b349'
                            : '#f87171',
                      }}
                    >
                      <p className="text-lg font-extrabold">
                        {fightAnsGrade === 'self'
                          ? 'Chính xác! (+100đ)'
                          : fightAnsGrade === 'assisted'
                          ? fightAns.usedNearMiss
                            ? 'Đúng sau khi sửa gần đúng (+50đ)'
                            : fightAns.usedHint
                            ? 'Đúng sau gợi ý (+50đ)'
                            : 'Hoàn thành với 1 lỗi nhỏ (+50đ)'
                          : 'Chưa đúng — Cùng nhớ lại nhé'}
                      </p>
                      {fightAnsGrade === 'wrong' && fightAns.value && (
                        <p className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
                          {fightEffectiveKind === 'pair-match' ||
                          fightEffectiveKind === 'group-sort' ||
                          /^mistakes:/i.test(fightAns.value) ? (
                            <span className="rounded border border-[#ef4444]/50 bg-[#7f1d1d]/40 px-2 py-0.5 font-semibold text-[#fecaca]">
                              Cửa ải nhiều hơn 1 lỗi — cùng ôn lại nhé
                            </span>
                          ) : (
                            <>
                              <span className="rounded border border-[#ef4444]/50 bg-[#7f1d1d]/40 px-2 py-0.5 font-semibold text-[#fecaca] line-through">
                                Bạn chọn: {fightAns.value}
                              </span>
                              <span className="rounded border border-[#22c55e]/50 bg-[#14532d]/45 px-2 py-0.5 font-bold text-[#bbf7d0]">
                                Đáp án đúng: {fightItem.word}
                              </span>
                            </>
                          )}
                        </p>
                      )}
                      <p className="mt-1 text-sm">
                        <strong>{fightItem.word}</strong>
                        {fightItem.ipa ? ` (${fightItem.ipa})` : ''} · {fightItem.meaning}
                      </p>
                      {fightItem.pool !== 'kids' && fightItem.fullSentence && (
                        <p className="mt-1 text-xs text-[var(--wb-mut)]">{fightItem.fullSentence}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      data-testid="wb-next-btn"
                      disabled={submitting}
                      onClick={() => void nextQuestion()}
                      className="wb-btn wb-btn-cta inline-flex items-center gap-2 px-5 py-2.5 text-sm disabled:opacity-60"
                    >
                      {fightIdx + 1 >= activeRun.deck.length ? 'Xem kết quả' : 'Câu tiếp theo'}
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <>
                    {fightIsMysteryBox ? (
                      <div className="mt-4">
                        <MysteryBoxRound
                          key={`${activeRun.id}-${fightIdx}-mystery`}
                          targetWord={fightItem.word}
                          targetMeaning={fightItem.meaning}
                          options={fightImageOptions}
                          disabled={submitting}
                          onSpeak={speakCurrentWord}
                          onSubmit={(val) => void submitAnswer(val)}
                        />
                      </div>
                    ) : fightIsFeedDragon ? (
                      <div className="mt-4">
                        <FeedDragonRound
                          key={`${activeRun.id}-${fightIdx}-dragon`}
                          dragonName={isExplore ? 'Rồng con' : activeBoss.name}
                          targetWord={fightItem.word}
                          targetMeaning={fightItem.meaning}
                          options={fightImageOptions}
                          disabled={submitting}
                          onSpeak={speakCurrentWord}
                          onSubmit={(val) => void submitAnswer(val)}
                        />
                      </div>
                    ) : fightIsPhonicsMissing && fightItem.missingLetterData ? (
                      <div className="mt-4">
                        <PhonicsMissingRound
                          key={`${activeRun.id}-${fightIdx}-phonics`}
                          word={fightItem.word}
                          meaning={fightItem.meaning}
                          emoji={fightItem.emoji}
                          imageUrl={fightItem.imageUrl}
                          maskedWord={fightItem.missingLetterData.maskedWord}
                          letterChoices={fightItem.missingLetterData.letterChoices}
                          disabled={submitting}
                          onSpeak={speakCurrentWord}
                          onSubmit={(c) => void submitAnswer(c)}
                        />
                      </div>
                    ) : fightIsPairMatch && fightItem.pairMatchData ? (
                      <div className="mt-4">
                        <PairMatchRound
                          key={`${activeRun.id}-${fightIdx}-pair`}
                          pairs={fightItem.pairMatchData.pairs}
                          disabled={submitting}
                          onSubmit={(tok) => void submitAnswer(tok)}
                        />
                      </div>
                    ) : fightIsGroupSort && fightItem.groupSortData ? (
                      <div className="mt-4">
                        <GroupSortRound
                          key={`${activeRun.id}-${fightIdx}-sort`}
                          buckets={fightItem.groupSortData.buckets}
                          cards={fightItem.groupSortData.cards}
                          disabled={submitting}
                          onSubmit={(tok) => void submitAnswer(tok)}
                        />
                      </div>
                    ) : fightIsOddOneOut && fightItem.oddOneOutData ? (
                      <div className="mt-4">
                        <OddOneOutRound
                          key={`${activeRun.id}-${fightIdx}-odd`}
                          groupLabel={fightItem.oddOneOutData.groupLabel}
                          options={fightItem.oddOneOutData.options}
                          disabled={submitting}
                          onSubmit={(id) => void submitAnswer(id)}
                        />
                      </div>
                    ) : fightIsAnagram && fightItem.anagramLetters ? (
                      <div className="mt-4">
                        <AnagramRound
                          key={`${activeRun.id}-${fightIdx}-anagram`}
                          meaning={fightItem.meaning}
                          emoji={fightItem.emoji}
                          imageUrl={fightItem.imageUrl}
                          letters={fightItem.anagramLetters}
                          disabled={submitting}
                          onSubmit={(w) => void submitAnswer(w)}
                        />
                      </div>
                    ) : fightTyping ? (
                      <form
                        className="mt-4 space-y-3"
                        onSubmit={(e) => {
                          e.preventDefault();
                          void submitAnswer(draft);
                        }}
                      >
                        <input
                          ref={inputRef}
                          type="text"
                          value={draft}
                          onChange={(e) => setDraft(e.target.value)}
                          autoComplete="off"
                          aria-label="Từ còn thiếu"
                          placeholder="Nhập từ còn thiếu..."
                          className="w-full rounded-lg border-2 border-[#1c1008] bg-[#23140b] px-4 py-3 text-base font-bold text-[#fff3de] outline-none placeholder:text-[#d6bfa3]/60 focus:ring-2 focus:ring-[#f6b447]"
                        />
                        <button
                          type="submit"
                          data-testid="wb-submit-typing"
                          disabled={submitting}
                          className="wb-btn wb-btn-cta px-5 py-2.5 text-sm disabled:opacity-60"
                        >
                          Gửi đáp án
                        </button>
                      </form>
                    ) : fightIsImageChoice ? (
                      <div
                        className={`mt-4 grid gap-3 ${
                          visibleImageOptions.length >= 3 ? 'grid-cols-3' : 'grid-cols-2'
                        }`}
                      >
                        {visibleImageOptions.map((opt) => (
                          <button
                            key={opt.wordId}
                            type="button"
                            data-testid={`wb-opt-${opt.wordId}`}
                            disabled={submitting}
                            onClick={() => void submitAnswer(opt.wordId)}
                            aria-label={opt.meaning || opt.word}
                            className="wb-btn flex min-h-[104px] flex-col items-center justify-center gap-2 px-4 py-3 disabled:opacity-60"
                          >
                            <BossOptionImage
                              imageUrl={opt.imageUrl}
                              emoji={opt.emoji}
                              alt={opt.meaning || opt.word}
                              className="h-16 w-16"
                            />
                          </button>
                        ))}
                      </div>
                    ) : fightIsListenMeaning ? (
                      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {visibleMeaningOptions.map((meaningOpt) => (
                          <button
                            key={meaningOpt}
                            type="button"
                            data-testid={`wb-opt-${meaningOpt}`}
                            disabled={submitting}
                            onClick={() => void submitAnswer(meaningOpt)}
                            className="wb-btn min-h-[58px] px-4 py-3 text-base disabled:opacity-60"
                          >
                            {meaningOpt}
                          </button>
                        ))}
                      </div>
                    ) : fightIsSentenceChips ? (
                      <div className="mt-4 space-y-3" data-testid="wb-sentence-chips">
                        <div className="wb-row-box flex min-h-[58px] flex-wrap items-center gap-2 p-3">
                          {pickedChipIndices.length === 0 ? (
                            <span className="text-xs text-[var(--wb-mut)]">
                              Chạm các mảnh từ bên dưới theo đúng thứ tự câu…
                            </span>
                          ) : (
                            pickedChipIndices.map((chipIdx, orderPos) => (
                              <button
                                key={`${chipIdx}-${orderPos}`}
                                type="button"
                                onClick={() =>
                                  setPickedChipIndices((prev) => prev.filter((_, p) => p !== orderPos))
                                }
                                className="wb-btn wb-btn-cta px-3 py-1.5 text-sm"
                              >
                                {fightShuffledChips[chipIdx]}
                              </button>
                            ))
                          )}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {fightShuffledChips.map((chip, chipIdx) => {
                            const used = pickedChipIndices.includes(chipIdx);
                            return (
                              <button
                                key={`${chip}-${chipIdx}`}
                                type="button"
                                data-testid={`wb-chip-${chipIdx}`}
                                disabled={used || submitting}
                                onClick={() => setPickedChipIndices((prev) => [...prev, chipIdx])}
                                className={`wb-btn px-3 py-1.5 text-sm ${used ? 'opacity-35' : ''}`}
                              >
                                {chip}
                              </button>
                            );
                          })}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            data-testid="wb-chips-submit"
                            disabled={submitting || pickedChipIndices.length === 0}
                            onClick={() =>
                              void submitAnswer(
                                pickedChipIndices.map((i) => fightShuffledChips[i]).join(' ')
                              )
                            }
                            className="wb-btn wb-btn-cta px-5 py-2 text-sm disabled:opacity-50"
                          >
                            Kiểm tra câu
                          </button>
                          {pickedChipIndices.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setPickedChipIndices([])}
                              className="wb-btn px-4 py-2 text-sm"
                            >
                              Xóa chọn
                            </button>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div
                        className={`mt-4 grid grid-cols-1 gap-3 ${
                          visibleWordOptions.length >= 4 ? 'sm:grid-cols-2' : 'sm:grid-cols-3'
                        }`}
                      >
                        {visibleWordOptions.map((wordOpt) => (
                          <button
                            key={wordOpt}
                            type="button"
                            data-testid={`wb-opt-${wordOpt}`}
                            disabled={submitting}
                            onClick={() => void submitAnswer(wordOpt)}
                            className="wb-btn min-h-[58px] px-4 py-3 text-base disabled:opacity-60"
                          >
                            {wordOpt}
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Gợi ý từ Gương Soi 50/50 (giữ nguyên 100đ) */}
                    {mirrorHintText && (
                      <div
                        data-testid="wb-mirror-hint"
                        className="wb-row-highlight mt-3 p-3 text-sm font-bold text-[#ffd46b]"
                      >
                        {mirrorHintText}
                      </div>
                    )}

                    {/* Gợi ý / Gần đúng */}
                    {activeRun.hintOpen && (
                      <div
                        data-testid="wb-hint-box"
                        className="wb-row-highlight mt-4 p-3 text-sm"
                      >
                        {activeRun.nearMiss ? (
                          <strong>Gần đúng! Kiểm tra chữ cái còn thiếu. </strong>
                        ) : (
                          <strong>Gợi ý · </strong>
                        )}
                        {fightIsImageChoice || fightIsMysteryBox || fightIsFeedDragon
                          ? fightItem.meaning
                          : `Bắt đầu bằng “${fightItem.word[0]}”, gồm ${fightItem.word.length} chữ cái.`}
                      </div>
                    )}

                    {/* Túi vật phẩm trợ chiến (tối đa 2 lượt/trận, giữ nguyên 100đ) */}
                    <div
                      data-testid="wb-item-bar"
                      className="wb-row-box mt-4 flex flex-wrap items-center justify-between gap-2 px-3 py-2"
                    >
                      <div className="flex items-center gap-2 text-xs font-bold text-[var(--wb-mut)]">
                        <Shield className="h-3.5 w-3.5 text-[#ffd46b]" />
                        <span>
                          Túi trợ chiến ({itemsUsedThisRun}/{MAX_ITEMS_PER_RUN})
                        </span>
                        {shieldActive && (
                          <span
                            data-testid="wb-shield-active"
                            className="rounded-full border border-[#38bdf8]/60 bg-[#0c4a6e]/70 px-2 py-0.5 text-[11px] font-extrabold text-[#bae6fd]"
                          >
                            🛡️ Khiên đang bật
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {BOSS_ITEMS.map((item) => {
                          const qty = metaStore.inventory[item.id] ?? 0;
                          const mirrorBlocked =
                            item.id === 'mirror-5050' &&
                            (fightIsSpecialRound ||
                              eliminatedOptions.length > 0 ||
                              mirrorHintText !== null ||
                              (!fightTyping &&
                                fightWordOptions.length < 3 &&
                                fightMeaningOptions.length < 3 &&
                                fightImageOptions.length < 3));
                          const clockBlocked = item.id === 'frost-clock' && !isTimerActive;
                          const shieldBlocked = item.id === 'rune-shield' && shieldActive;
                          const disabled =
                            submitting ||
                            qty <= 0 ||
                            itemsUsedThisRun >= MAX_ITEMS_PER_RUN ||
                            mirrorBlocked ||
                            clockBlocked ||
                            shieldBlocked;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              data-testid={`wb-use-item-${item.id}`}
                              disabled={disabled}
                              title={item.desc}
                              onClick={() => activateBattleItem(item.id)}
                              className="wb-btn inline-flex items-center gap-1 px-2.5 py-1 text-xs disabled:opacity-45"
                            >
                              <span aria-hidden="true">{item.emoji}</span>
                              <span>{item.name}</span>
                              <span className="font-mono text-[11px] text-[#ffd46b]">×{qty}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Nút trợ giúp & tạm dừng */}
                    <div className="mt-5 flex flex-wrap gap-2.5">
                      {!activeRun.hintOpen && (
                        <button
                          type="button"
                          data-testid="wb-hint-btn"
                          onClick={() => setModal('hint')}
                          className="wb-btn px-4 py-2 text-xs"
                        >
                          Gợi ý
                        </button>
                      )}
                      <button
                        type="button"
                        data-testid="wb-pause-btn"
                        onClick={() => setModal('pause')}
                        className="wb-btn inline-flex items-center gap-1.5 px-4 py-2 text-xs"
                      >
                        <Pause className="h-3.5 w-3.5" />
                        Tạm dừng
                      </button>
                    </div>
                  </>
                )}
              </TavernBoard>
            </div>
            )}
          </div>
        )}

        {/* 4. KẾT QUẢ */}
        {screen === 'result' && displayRun && (() => {
          const pts = calcRunPoints(displayRun);
          const won = isRunWon(displayRun);
          const selfCount = displayRun.answers.filter((a) => resolveBossAnswerGrade(a) === 'self').length;
          const assistedCount = displayRun.answers.filter((a) => resolveBossAnswerGrade(a) === 'assisted').length;
          const wrongCount = displayRun.answers.filter((a) => resolveBossAnswerGrade(a) === 'wrong').length;
          const weakCount = assistedCount + wrongCount;
          const reward = crystalReward(displayRun);
          const stageReport = analyzeStagePerformance(displayRun, isExplore);
          const profiles = getProfiles();
          const activePid = getActiveProfileId();
          const curProfile = profiles.find((p) => p.id === activePid) ?? profiles[0];
          const certPlayerName = curProfile?.name || 'Chiến binh MasterVoca';
          const certPlayerTitle = equippedTitleDef ? `${equippedTitleDef.emoji} ${equippedTitleDef.name}` : null;
          const certDateLabel = new Date().toLocaleDateString('vi-VN');

          return (
            <div className="mx-auto max-w-[820px]" data-testid="wb-result">
              <p className="font-mono text-xs font-bold uppercase tracking-[0.14em] text-[var(--wb-mut)]">
                {activeBoss.zone} · Tuần {weekNum}
                {displayRun.expired ? ' · Lượt cá nhân (Tuần đã khép lại)' : ''}
              </p>
              <h2 className="mt-1 text-3xl font-extrabold tracking-tight">
                {won ? 'Cổng thành đã mở!' : `Hẹn gặp lại ${activeBoss.name}`}
              </h2>
              <div className="mt-5">
                <TavernBoard>
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="font-mono text-xs font-bold uppercase tracking-[0.12em] text-[var(--wb-mut)]">
                        Kết quả lượt chơi · {activeBoss.badgeEmoji} {activeBoss.name}
                      </p>
                      <p className="mt-1 text-4xl font-black tabular-nums text-[#ffd46b]">{pts} điểm</p>
                    </div>
                    <PixelIcon kind={won ? 'trophy' : 'dragon'} className="h-12 w-12 shrink-0" />
                  </div>
                  <ChainDivider className="my-4" />
                  <div className="divide-y divide-[var(--wb-line)] text-sm">
                    <div className="flex items-center justify-between py-2.5">
                      <span>Tự nhớ được</span>
                      <strong className="tabular-nums text-[#a3e635]">{selfCount}</strong>
                    </div>
                    <div className="flex items-center justify-between py-2.5">
                      <span>Cần gợi ý</span>
                      <strong className="tabular-nums text-[#ffd46b]">{assistedCount}</strong>
                    </div>
                    <div className="flex items-center justify-between py-2.5">
                      <span>Cần ôn lại</span>
                      <strong className="tabular-nums text-[#fca5a5]">{wrongCount}</strong>
                    </div>
                  </div>

                  {/* Phân tích 3 chặng sau trận */}
                  <ChainDivider className="my-4" />
                  <div data-testid="wb-stage-analysis" className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-extrabold uppercase tracking-wide text-[#ffd46b]">
                        Phân tích 3 chặng
                      </h3>
                      <span className="font-mono text-xs text-[var(--wb-mut)]">
                        Chuỗi cao nhất: x{stageReport.maxStreak}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      {stageReport.stages.map((st) => (
                        <div
                          key={st.phase}
                          data-testid={`wb-stage-bar-${st.phase}`}
                          className="wb-row-box p-3"
                        >
                          <div className="flex items-center justify-between gap-1 text-xs font-extrabold">
                            <span className="truncate">{st.name}</span>
                            <span className="tabular-nums text-[#ffd46b]">{st.pct}%</span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-[var(--wb-mut)]">
                            {st.skill} · {st.correct}/{st.total} đúng
                          </p>
                          <div className="mt-2 h-2 w-full overflow-hidden rounded-full border border-[#1c1008] bg-[#23140b]">
                            <div
                              className="h-full transition-all"
                              style={{
                                width: `${st.pct}%`,
                                background:
                                  st.pct >= 80
                                    ? 'linear-gradient(90deg, #22c55e, #a3e635)'
                                    : st.pct >= 50
                                    ? 'linear-gradient(90deg, #f59e0b, #ffd46b)'
                                    : 'linear-gradient(90deg, #dc2626, #f87171)',
                              }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                    <p
                      data-testid="wb-coaching-tip"
                      className="wb-row-highlight px-3.5 py-2.5 text-xs leading-relaxed text-[#ffe8cc]"
                    >
                      💡 {stageReport.coachingTip}
                    </p>
                  </div>

                  <div className="mt-5 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      data-testid="wb-open-review"
                      onClick={openReview}
                      className="wb-btn wb-btn-cta px-5 py-2.5 text-sm"
                    >
                      {weakCount > 0 ? `Ôn ${weakCount} từ vừa vấp` : 'Xem lại từ'}
                    </button>
                    {displayRun.claimed ? (
                      <span
                        data-testid="wb-claimed-badge"
                        className="wb-row-box inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-bold text-[#a3e635]"
                      >
                        <Check className="h-4 w-4" />
                        Đã nhận tinh thể
                      </span>
                    ) : (
                      <button
                        type="button"
                        data-testid="wb-claim-btn"
                        disabled={submitting}
                        onClick={() => void claimReward()}
                        className="wb-btn inline-flex items-center gap-1.5 px-4 py-2.5 text-sm disabled:opacity-60"
                      >
                        <Sparkles className="h-4 w-4 text-[#ffd46b]" />
                        Nhận {reward} tinh thể
                      </button>
                    )}
                    <button
                      type="button"
                      data-testid="wb-open-cert-btn"
                      onClick={() => setCertOpen(true)}
                      className="wb-btn inline-flex items-center gap-1.5 px-4 py-2.5 text-sm"
                    >
                      <Award className="h-4 w-4 text-[#ffd46b]" />
                      Chứng nhận hạ Trùm
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('home')}
                      className="wb-btn px-4 py-2.5 text-sm"
                    >
                      Về Sảnh Đấu
                    </button>
                  </div>
                </TavernBoard>
              </div>
              <BossCertificateModal
                open={certOpen}
                bossName={activeBoss.name}
                bossZone={activeBoss.zone}
                bossEmoji={activeBoss.badgeEmoji}
                bossAccent={activeBoss.accentColor}
                playerName={certPlayerName}
                playerTitle={certPlayerTitle}
                score={pts}
                maxStreak={stageReport.maxStreak}
                weekNum={weekNum}
                dateLabel={certDateLabel}
                stages={stageReport.stages.map((s) => ({
                  name: s.name,
                  correct: s.correct,
                  total: s.total,
                  pct: s.pct,
                }))}
                onClose={() => setCertOpen(false)}
              />
            </div>
          );
        })()}

        {/* 5. ÔN TỪ SAU TRẬN + TỰ KIỂM TRA LẠI */}
        {screen === 'review' && displayRun && reviewItem && (
          <div className="mx-auto max-w-[820px]" data-testid="wb-review">
            <p className="font-mono text-xs font-bold uppercase tracking-[0.14em] text-[var(--wb-mut)]">
              Thẻ {reviewIdx + 1} / {reviewIndices.length}
              {reviewAns?.reviewPassed ? ' · ✓ Đã tự kiểm tra đúng' : ''}
            </p>
            <h2 className="mt-1 text-3xl font-extrabold tracking-tight">Ôn từ sau trận</h2>
            <div className="mt-5">
              <TavernBoard>
                {reviewTest ? (
                  reviewIsAge0 ? (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-2xl font-extrabold">
                          Chạm vào hình “{reviewItem.meaning}”
                        </h3>
                        <button
                          type="button"
                          onClick={() => speakCurrentWord(reviewItem.word)}
                          aria-label="Nghe phát âm"
                          className="wb-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
                        >
                          <Volume2 className="h-4 w-4" />
                          Nghe từ
                        </button>
                      </div>
                      <div
                        role="group"
                        aria-label="Đáp án ôn tập"
                        data-testid="wb-review-image-options"
                        className="grid grid-cols-2 gap-3"
                      >
                        {reviewImgOptions.map((opt) => (
                          <button
                            key={opt.wordId}
                            type="button"
                            data-testid={`wb-review-opt-${opt.wordId}`}
                            onClick={() => checkReviewImageTap(opt.wordId)}
                            aria-label={opt.meaning || opt.word}
                            className="wb-btn flex min-h-[104px] flex-col items-center justify-center gap-2 px-4 py-3"
                          >
                            <BossOptionImage
                              imageUrl={opt.imageUrl}
                              emoji={opt.emoji}
                              alt={opt.meaning || opt.word}
                              className="h-16 w-16"
                            />
                          </button>
                        ))}
                      </div>
                      {reviewRevealed && (
                        <p data-testid="wb-review-revealed-word" className="text-xl font-black text-[#a3e635]">
                          {reviewItem.word} · {reviewItem.meaning}
                        </p>
                      )}
                      <div className="flex flex-wrap gap-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            setReviewTest(false);
                            setReviewMsg('');
                            setReviewRevealed(false);
                          }}
                          className="wb-btn px-4 py-2.5 text-sm"
                        >
                          Xem lại thẻ
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <h3 className="text-2xl font-extrabold">
                        Từ nào nghĩa là “{reviewItem.meaning}”?
                      </h3>
                      <input
                        type="text"
                        value={reviewInput}
                        onChange={(e) => setReviewInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') checkReviewInput();
                        }}
                        aria-label="Đáp án ôn tập"
                        placeholder="Nhập từ tiếng Anh..."
                        className="w-full rounded-lg border-2 border-[#1c1008] bg-[#23140b] px-4 py-3 text-base font-bold text-[#fff3de] outline-none placeholder:text-[#d6bfa3]/60 focus:ring-2 focus:ring-[#f6b447]"
                      />
                      <div className="flex flex-wrap gap-2.5">
                        <button
                          type="button"
                          data-testid="wb-review-check"
                          onClick={checkReviewInput}
                          className="wb-btn wb-btn-cta px-5 py-2.5 text-sm"
                        >
                          Kiểm tra
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setReviewTest(false);
                            setReviewMsg('');
                          }}
                          className="wb-btn px-4 py-2.5 text-sm"
                        >
                          Xem lại thẻ
                        </button>
                      </div>
                    </div>
                  )
                ) : (
                  <div className="space-y-2">
                    {reviewItem.pool === 'kids' && (
                      <div className="mb-2 flex justify-start">
                        <BossOptionImage
                          imageUrl={reviewItem.imageUrl}
                          emoji={reviewItem.emoji}
                          alt={reviewItem.meaning}
                          className="h-16 w-16"
                        />
                      </div>
                    )}
                    <div className="flex items-center gap-3">
                      <h3 className="text-3xl font-black text-[#ffd46b]">{reviewItem.word}</h3>
                      <button
                        type="button"
                        onClick={() => speakCurrentWord(reviewItem.word)}
                        aria-label="Nghe phát âm"
                        className="wb-btn inline-flex h-9 w-9 items-center justify-center"
                      >
                        <Volume2 className="h-4 w-4" />
                      </button>
                    </div>
                    {reviewItem.ipa && <p className="font-mono text-sm text-[var(--wb-mut)]">{reviewItem.ipa}</p>}
                    <p className="text-lg font-bold">{reviewItem.meaning}</p>
                    <p className="text-sm text-[var(--wb-mut)]">{reviewItem.fullSentence}</p>
                    <div className="pt-2">
                      <button
                        type="button"
                        data-testid="wb-review-retry"
                        onClick={() => {
                          setReviewTest(true);
                          setReviewInput('');
                          setReviewMsg('');
                          setReviewRevealed(false);
                        }}
                        className="wb-btn wb-btn-cta px-5 py-2.5 text-sm"
                      >
                        Thử nhớ lại
                      </button>
                    </div>
                  </div>
                )}

                {reviewMsg && (
                  <p role="status" className="mt-3 text-sm font-bold text-[#ffd46b]">
                    {reviewMsg}
                  </p>
                )}

                <ChainDivider className="my-5" />
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      if (reviewIdx + 1 >= reviewIndices.length) {
                        setScreen('result');
                      } else {
                        setReviewIdx((i) => i + 1);
                        setReviewTest(false);
                        setReviewInput('');
                        setReviewMsg('');
                        setReviewRevealed(false);
                      }
                    }}
                    className="wb-btn inline-flex items-center gap-1.5 px-4 py-2 text-sm"
                  >
                    {reviewIdx + 1 < reviewIndices.length ? 'Thẻ tiếp' : 'Hoàn tất'}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </TavernBoard>
            </div>
          </div>
        )}

        {/* 6. BẢNG XẾP HẠNG (Pixel-Art 2D Ấm Cổ Điển + Online Supabase) */}
        {screen === 'rank' && (
          <BossLeaderboardPanel
            weekKey={weekKey}
            weekNum={weekNum}
            words={words}
            userBestRanked={bestRanked}
            isOnlineMode={isOnlineMode}
            isVisibleTab={screen === 'rank'}
            refreshTrigger={leaderboardRefreshTrigger}
            familyEntries={familyEntries}
            onStartRankedRun={isOnlineRankedEligible ? () => void startRun('rank') : undefined}
            onRecordRankedScore={(score) => {
              updateStore((prev) => ({
                ...prev,
                rankedBestByWeek: {
                  ...(prev.rankedBestByWeek ?? {}),
                  [weekKey]: Math.max(prev.rankedBestByWeek?.[weekKey] ?? 0, score),
                },
              }));
              const updated = StorageService.recordBossResult(weekKey, score, score >= 500);
              onStatsUpdate(updated);
              recordFamilyBossScore({
                weekKey,
                score,
                bossId: activeBoss.id,
                won: score >= 500,
              });
              setFamilyVersion((v) => v + 1);
            }}
            onResetRankedScore={() => {
              updateStore((prev) => ({
                ...prev,
                rankedBestByWeek: {
                  ...(prev.rankedBestByWeek ?? {}),
                  [weekKey]: 0,
                },
                history: prev.history.filter((h) => !(h.type === 'rank' && h.weekKey === weekKey)),
              }));
            }}
            onStatsUpdate={onStatsUpdate}
          />
        )}

        {/* 7. MỤC TIÊU CỘNG ĐỒNG */}
        {screen === 'community' && (
          <div className="mx-auto max-w-[820px]">
            <p className="font-mono text-xs font-bold uppercase tracking-[0.14em] text-[var(--wb-mut)]">
              Thung lũng Tro Tàn · Tuần {weekNum}
            </p>
            <h2 className="mt-1 text-3xl font-extrabold tracking-tight">Thắp sáng cổng thành</h2>
            <div className="mt-5">
              <TavernBoard>
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="font-mono text-xs font-bold uppercase tracking-[0.12em] text-[var(--wb-mut)]">
                      {community.isRemote ? 'Mục tiêu chung · Trực tuyến' : 'Mục tiêu chung · Dữ liệu mẫu'}
                    </p>
                    <p className="mt-1 text-4xl font-black tabular-nums sm:text-[42px]">
                      {formatInt(community.total, locale)} / {formatInt(community.target, locale)}
                    </p>
                  </div>
                  <PixelIcon kind="castle" className="h-14 w-16 shrink-0" />
                </div>
                <div className="wb-track mt-4">
                  <i style={{ width: `${community.pct}%` }} />
                </div>
                <p className="mt-2.5 text-sm text-[var(--wb-mut)]">
                  Mỗi trận hoàn thành góp một viên năng lượng (tối đa 5 viên/ngày).
                </p>
                <ChainDivider className="my-5" />
                <div className="flex items-center justify-between py-2 text-sm">
                  <span className="inline-flex items-center gap-2">
                    Bạn đã đóng góp
                    <PixelIcon kind="crystal" className="h-5 w-5" />
                  </span>
                  <strong className="text-base tabular-nums">{community.userContribution} viên</strong>
                </div>
                <button
                  type="button"
                  onClick={() => setScreen('prep')}
                  className="wb-btn wb-btn-cta mt-4 px-5 py-2.5 text-sm"
                >
                  Tham gia
                </button>
              </TavernBoard>
            </div>
          </div>
        )}

        {/* 8. THÔNG BÁO */}
        {screen === 'notes' && (
          <div className="mx-auto max-w-[820px]">
            <p className="font-mono text-xs font-bold uppercase tracking-[0.14em] text-[var(--wb-mut)]">
              Thung lũng Tro Tàn · Tuần {weekNum}
            </p>
            <h2 className="mt-1 text-3xl font-extrabold tracking-tight">Thông báo</h2>
            <div className="mt-5">
              <TavernBoard>
                <button
                  type="button"
                  onClick={() => updateStore((prev) => ({ ...prev, readNotes: true }))}
                  className={`wb-btn px-4 py-2 text-xs ${store.readNotes ? '' : 'wb-btn-crimson'}`}
                >
                  {store.readNotes ? 'Đã đọc hết' : 'Đánh dấu đã đọc'}
                </button>
                <div className="mt-4 space-y-1 text-sm">
                  <div className="wb-row-highlight flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                    <span className="inline-flex items-center gap-3 font-bold">
                      Hắc Long đã xuất hiện
                      <PixelIcon kind="dragon" className="h-8 w-8" />
                    </span>
                    <button
                      type="button"
                      onClick={() => setScreen('prep')}
                      className="wb-btn wb-btn-cta px-3.5 py-1.5 text-xs"
                    >
                      Vào sự kiện
                    </button>
                  </div>
                  <ChainDivider className="my-2" />
                  <div className="wb-row-box flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                    <span className="inline-flex items-center gap-3 font-bold">
                      Cổng thành đạt {community.pct}%
                      <PixelIcon kind="castle" className="h-8 w-10" />
                    </span>
                    <button
                      type="button"
                      onClick={() => setScreen('community')}
                      className="wb-btn px-3.5 py-1.5 text-xs"
                    >
                      Xem mục tiêu
                    </button>
                  </div>
                  {store.history.length > 0 && (
                    <>
                      <ChainDivider className="my-2" />
                      <div className="wb-row-box flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                        <span className="inline-flex items-center gap-3 font-bold">
                          Kết quả trận gần nhất ({calcRunPoints(store.history[0])} điểm)
                          <PixelIcon kind="sword-scroll" className="h-7 w-7" />
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setViewingRun(store.history[0]);
                            setScreen('result');
                          }}
                          className="wb-btn px-3.5 py-1.5 text-xs"
                        >
                          Chi tiết
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </TavernBoard>
            </div>
          </div>
        )}

        {/* 9. HỒ SƠ TUẦN & LỊCH SỬ */}
        {screen === 'history' && (
          <div className="mx-auto max-w-[820px] space-y-5">
            <div>
              <p className="font-mono text-xs font-bold uppercase tracking-[0.14em] text-[var(--wb-mut)]">
                {activeBoss.zone} · Tuần {weekNum}
              </p>
              <h2 className="mt-1 text-3xl font-extrabold tracking-tight">Hồ sơ tuần</h2>
            </div>

            <TavernBoard>
              <div className="divide-y divide-[var(--wb-line)] text-sm">
                <div className="flex items-center justify-between py-2.5">
                  <span className="inline-flex items-center gap-2.5 text-[var(--wb-mut)]">
                    <PixelIcon kind="trophy" className="h-5 w-5" />
                    Kỷ lục cá nhân
                  </span>
                  <strong className="text-base tabular-nums">{bestSolo} điểm</strong>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <span className="inline-flex items-center gap-2.5 text-[var(--wb-mut)]">
                    <PixelIcon kind="crystal" className="h-5 w-5" />
                    Tinh thể đã nhận / Khả dụng
                  </span>
                  <strong className="text-base tabular-nums">
                    {totalCrystals} ·{' '}
                    <span data-testid="wb-meta-crystals" className="text-[#ffd46b]">
                      {metaStore.crystals} 💎
                    </span>
                  </strong>
                </div>
                {equippedTitleDef && (
                  <div className="flex items-center justify-between py-2.5">
                    <span className="inline-flex items-center gap-2.5 text-[var(--wb-mut)]">
                      <Award className="h-5 w-5 text-[#ffd46b]" />
                      Danh hiệu đang đeo
                    </span>
                    <strong data-testid="wb-equipped-title" className="text-sm text-[#ffd46b]">
                      {equippedTitleDef.emoji} {equippedTitleDef.name}
                    </strong>
                  </div>
                )}
              </div>

              {/* Bộ sưu tập 4 Huy hiệu Trùm & Đấu lại */}
              <ChainDivider className="my-5" />
              <div data-testid="wb-boss-collection">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-lg font-extrabold">Bộ sưu tập Huy hiệu Trùm</h3>
                  <span className="font-mono text-xs text-[var(--wb-mut)]">
                    {WEEKLY_BOSS_ROSTER.filter((b) => metaStore.defeatedBosses[b.id]?.wins > 0).length} / {WEEKLY_BOSS_ROSTER.length} đã hạ
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {WEEKLY_BOSS_ROSTER.map((boss) => {
                    const rec = metaStore.defeatedBosses[boss.id];
                    const defeated = (rec?.wins ?? 0) > 0;
                    const encountered = metaStore.encounteredBosses.includes(boss.id) || defeated;
                    const isWeekly = boss.id === weeklyBoss.id;
                    return (
                      <div
                        key={boss.id}
                        data-testid={`wb-boss-badge-${boss.id}`}
                        className={`wb-row-box flex flex-col justify-between gap-2.5 p-3.5 ${
                          defeated ? 'border-[#ffd46b]/60' : ''
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <span
                              className="flex h-10 w-10 items-center justify-center rounded-lg border-2 bg-[#23140b] text-xl"
                              style={{ borderColor: defeated ? boss.accentColor : '#4a2e1b' }}
                              aria-hidden="true"
                            >
                              {boss.badgeEmoji}
                            </span>
                            <div>
                              <p className="text-sm font-extrabold text-[#fff3de]">
                                {boss.name}
                                {isWeekly && (
                                  <span className="ml-1.5 rounded bg-[#f5a638]/25 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#ffd46b]">
                                    Tuần này
                                  </span>
                                )}
                              </p>
                              <p className="text-xs text-[var(--wb-mut)]">{boss.zone}</p>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className={defeated ? 'font-bold text-[#a3e635]' : 'text-[var(--wb-mut)]'}>
                            {defeated
                              ? `Thắng ${rec.wins} trận · Kỷ lục ${rec.bestScore}đ`
                              : encountered
                              ? 'Đã chạm trán'
                              : 'Chưa gặp'}
                          </span>
                          {encountered && (
                            <button
                              type="button"
                              data-testid={`wb-rematch-${boss.id}`}
                              onClick={() => {
                                setSelectedBossId(boss.id);
                                setScreen('prep');
                              }}
                              className="wb-btn px-3 py-1 text-xs"
                            >
                              Đấu lại
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Cửa hàng Tinh thể: 3 Vật phẩm trợ chiến & 4 Danh hiệu */}
              <ChainDivider className="my-5" />
              <div data-testid="wb-crystal-shop" className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="inline-flex items-center gap-2 text-lg font-extrabold">
                    <ShoppingBag className="h-4 w-4 text-[#ffd46b]" />
                    Cửa hàng Tinh thể
                  </h3>
                  <span className="rounded-md border border-[#ffd46b]/40 bg-[#23140b] px-2.5 py-1 font-mono text-xs font-extrabold text-[#ffd46b]">
                    Số dư: {metaStore.crystals} 💎
                  </span>
                </div>

                <div>
                  <p className="font-mono text-xs font-bold uppercase tracking-wider text-[var(--wb-mut)]">
                    Vật phẩm trợ chiến (tối đa {MAX_ITEMS_PER_RUN} lượt/trận · giữ nguyên 100đ)
                  </p>
                  <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    {BOSS_ITEMS.map((item) => {
                      const qty = metaStore.inventory[item.id] ?? 0;
                      const canBuy = metaStore.crystals >= item.price;
                      return (
                        <div key={item.id} className="wb-row-box flex flex-col justify-between gap-2 p-3">
                          <div>
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-sm font-extrabold">
                                {item.emoji} {item.name}
                              </span>
                              <span
                                data-testid={`wb-inv-${item.id}`}
                                className="font-mono text-xs font-bold text-[#ffd46b]"
                              >
                                ×{qty}
                              </span>
                            </div>
                            <p className="mt-1 text-xs text-[var(--wb-mut)]">{item.shortDesc}</p>
                          </div>
                          <button
                            type="button"
                            data-testid={`wb-buy-item-${item.id}`}
                            disabled={!canBuy}
                            onClick={() => handleBuyItem(item.id)}
                            className="wb-btn wb-btn-cta w-full py-1.5 text-xs disabled:opacity-45"
                          >
                            Mua ({item.price} 💎)
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <p className="font-mono text-xs font-bold uppercase tracking-wider text-[var(--wb-mut)]">
                    Danh hiệu Trùm
                  </p>
                  <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {BOSS_TITLES.map((title) => {
                      const owned = metaStore.ownedTitles.includes(title.id);
                      const equipped = metaStore.equippedTitle === title.id;
                      const canBuy = metaStore.crystals >= title.price;
                      return (
                        <div
                          key={title.id}
                          className="wb-row-box flex items-center justify-between gap-2 p-3"
                        >
                          <div className="text-sm font-extrabold">
                            <span className="mr-1.5" aria-hidden="true">{title.emoji}</span>
                            {title.name}
                          </div>
                          {owned ? (
                            <button
                              type="button"
                              data-testid={`wb-equip-title-${title.id}`}
                              onClick={() => handleToggleEquipTitle(title.id)}
                              className={`wb-btn px-3 py-1 text-xs ${equipped ? 'wb-btn-cta' : ''}`}
                            >
                              {equipped ? 'Đang đeo' : 'Đeo'}
                            </button>
                          ) : (
                            <button
                              type="button"
                              data-testid={`wb-buy-title-${title.id}`}
                              disabled={!canBuy}
                              onClick={() => handleBuyTitle(title.id)}
                              className="wb-btn px-3 py-1 text-xs disabled:opacity-45"
                            >
                              Mua ({title.price} 💎)
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <ChainDivider className="my-5" />
              <h3 className="text-lg font-extrabold">Lịch sử trận</h3>
              {store.history.length > 0 ? (
                <div className="mt-2 divide-y divide-[var(--wb-line)] text-sm">
                  {store.history.map((h) => (
                    <div key={h.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                      <span>
                        <strong>{calcRunPoints(h)} điểm</strong> · {isRunWon(h) ? 'Thắng' : 'Hoàn thành'}
                        {!h.claimed && (
                          <span className="ml-2 rounded-full bg-[#f5a638]/25 px-2.5 py-0.5 text-[11px] font-bold text-[#ffd46b]">
                            Chờ nhận thưởng
                          </span>
                        )}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setViewingRun(h);
                          setScreen('result');
                        }}
                        className="wb-btn px-3.5 py-1.5 text-xs"
                      >
                        Chi tiết
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-sm text-[var(--wb-mut)]">
                  Chưa có trận. Thách đấu để ghi dấu tại thung lũng.
                </p>
              )}
              <button
                type="button"
                onClick={() => setScreen('prep')}
                className="wb-btn wb-btn-cta mt-5 px-5 py-2.5 text-sm"
              >
                Chơi ngay
              </button>
            </TavernBoard>
          </div>
        )}

        {/* 10. TUỲ CHỈNH (3 NHÓM TUỔI 0–3 / 4–6 / 7–10 & 3 PHONG CÁCH + ĐẾM NGƯỢC) */}
        {screen === 'settings' && (
          <div className="mx-auto max-w-[820px]">
            <p className="font-mono text-xs font-bold uppercase tracking-[0.14em] text-[var(--wb-mut)]">
              Cá nhân hoá
            </p>
            <h2 className="mt-1 text-3xl font-extrabold tracking-tight">Hồ sơ người chơi</h2>
            <div className="mt-5">
              <TavernBoard>
                <div>
                  <h3 className="text-lg font-extrabold">Nhóm tuổi</h3>
                  <p className="mt-0.5 text-sm text-[var(--wb-mut)]">
                    Chọn mặc định phù hợp cho bé 0–10 tuổi (0–3 tuổi: nghe & chạm hình · 4–6 tuổi: ghép âm & phân loại · 7–10 tuổi: 3 chặng thử thách).
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {AGE_LABELS.map((label, idx) => (
                      <button
                        key={label}
                        type="button"
                        data-testid={`wb-age-${idx}`}
                        onClick={() => selectAge(idx as BossAgeGroup)}
                        className={`wb-btn px-4 py-2 text-sm ${store.age === idx ? 'wb-btn-cta' : ''}`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <ChainDivider className="my-5" />

                <div>
                  <h3 className="text-lg font-extrabold">Phong cách hiển thị</h3>
                  <p className="mt-0.5 text-sm text-[var(--wb-mut)]">
                    Đổi phong cách độc lập với tuổi.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {MODE_LABELS.map((label, idx) => (
                      <button
                        key={label}
                        type="button"
                        data-testid={`wb-mode-${idx}`}
                        onClick={() => selectMode(idx as BossDisplayMode)}
                        className={`wb-btn px-4 py-2 text-sm ${store.mode === idx ? 'wb-btn-cta' : ''}`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {store.age >= 2 && (
                  <>
                    <ChainDivider className="my-5" />
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-lg font-extrabold">Chế độ đếm ngược (tuỳ chọn)</h3>
                        <p className="mt-0.5 text-sm text-[var(--wb-mut)]">
                          Giới hạn {bossTimerSec} giây cho mỗi câu ở nhóm 7–10 tuổi để tăng thử thách phản xạ.
                        </p>
                      </div>
                      <button
                        type="button"
                        data-testid="wb-toggle-timed"
                        onClick={() => setTimedMode((v) => !v)}
                        className={`wb-btn px-4 py-2 text-sm ${timedMode ? 'wb-btn-cta' : ''}`}
                      >
                        {timedMode ? `Đang bật (${bossTimerSec}s)` : 'Đang tắt'}
                      </button>
                    </div>
                  </>
                )}

                <div className="mt-6">
                  <button
                    type="button"
                    onClick={() => setScreen('home')}
                    className="wb-btn wb-btn-cta px-5 py-2.5 text-sm"
                  >
                    Xong
                  </button>
                </div>
              </TavernBoard>
            </div>
          </div>
        )}
      </main>

      {/* Modal hệ thống & ngoại lệ (Luật / Tạm dừng / Lưu & rời / Gợi ý / Âm thanh / Thiếu từ / Nhận thưởng / Mất mạng / Lỗi tải / Trùng đáp án / Hết tuần / Lỗi nhận thưởng / Hết giờ / Hết phiên) */}
      {modal && (() => {
        const cfg = MODAL_COPY[modal];
        return (
          <div className="fixed inset-0 z-50 grid place-items-center bg-[#0c0e1a]/80 p-4 backdrop-blur-[2px]">
            <section
              role="dialog"
              aria-modal="true"
              aria-label={cfg.title}
              data-testid={`wb-modal-${modal}`}
              className="wb-wood-board w-full max-w-[460px] p-6 shadow-2xl"
            >
              <span className="wb-rivet left-2 top-2" aria-hidden="true" />
              <span className="wb-rivet right-2 top-2" aria-hidden="true" />
              <span className="wb-rivet bottom-2 left-2" aria-hidden="true" />
              <span className="wb-rivet bottom-2 right-2" aria-hidden="true" />
              <CornerVine pos="tr" />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute right-5 top-5 h-10 w-12 rotate-[-6deg] border-2 border-[#3a2213] bg-[#d9b98b] opacity-90 shadow"
                style={{
                  backgroundImage:
                    'repeating-linear-gradient(45deg, rgba(90,56,34,0.16) 0 2px, transparent 2px 6px)',
                }}
              />
              <span className="wb-ember -left-3 bottom-6" style={{ animationDelay: '0.2s' }} />
              <span className="wb-ember -right-3 bottom-10" style={{ animationDelay: '1.4s' }} />
              <p className="font-mono text-xs font-bold uppercase tracking-[0.14em] text-[var(--wb-mut)]">
                Thung lũng Tro Tàn
              </p>
              <h3 className="mt-1 text-2xl font-extrabold">{cfg.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--wb-mut)]">{cfg.body}</p>
              {modal === 'hint' && activeRun && (
                <div
                  data-testid="wb-hint-score-box"
                  className="mt-3 rounded-lg border-2 border-[#1c1008] bg-[#2a170c]/90 p-3 text-xs"
                >
                  <div className="flex items-center justify-between border-b border-[#5a3822]/60 pb-2">
                    <span className="font-semibold text-[var(--wb-mut)]">Điểm hiện tại của bạn</span>
                    <strong className="text-sm font-black tabular-nums text-[#ffd46b]">
                      {currentRunPoints} điểm
                    </strong>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <div className="rounded-md border border-[#5a3822]/60 bg-[#3a2213]/70 p-2">
                      <p className="text-[11px] font-semibold text-[var(--wb-mut)]">Nếu tự nhớ</p>
                      <p className="mt-0.5 font-extrabold tabular-nums text-[#86efac]">
                        +100đ → {currentRunPoints + 100} điểm
                      </p>
                    </div>
                    <div className="rounded-md border border-[#f59e0b]/50 bg-[#45240e]/80 p-2">
                      <p className="text-[11px] font-semibold text-[#fde68a]">Nếu dùng gợi ý</p>
                      <p className="mt-0.5 font-extrabold tabular-nums text-[#ffd46b]">
                        +50đ → {currentRunPoints + 50} điểm
                      </p>
                    </div>
                  </div>
                </div>
              )}
              <div className="mt-5 flex flex-wrap gap-2.5">
                <button
                  type="button"
                  data-testid="wb-modal-confirm"
                  onClick={confirmModal}
                  className="wb-btn wb-btn-cta px-5 py-2.5 text-sm"
                >
                  {cfg.cta}
                </button>
                {cfg.cancel && (
                  <button
                    type="button"
                    data-testid="wb-modal-cancel"
                    onClick={cancelModal}
                    className="wb-btn px-4 py-2.5 text-sm"
                  >
                    {cfg.cancelLabel ?? 'Quay lại'}
                  </button>
                )}
              </div>
            </section>
          </div>
        );
      })()}
    </div>
  );
}
