'use client';

import React, { Suspense, useState, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import dynamic from 'next/dynamic';
import { LevelBand, Topic, VocabWord, UserStats, StudyMode, RoundResult } from '@/types/vocab';
import { VOCABULARY_TOPICS } from '@/data/vocabData';
import { StorageService } from '@/services/storageService';
import { fadingWordIds } from '@/lib/learning/memory';
import { applyAccent, applyScene } from '@/lib/core/accent';
import { shopItem } from '@/config/shop';
import { soundService } from '@/services/soundService';
import { useKeySound } from '@/hooks/useKeySound';
import { registerStoreProvider } from '@/services/storeService';
import { clipboardQuery } from '@/lib/learning/miniQuiz';
import { isDesktop, readClipboardOnce, registerHotkey, showMainWindow } from '@/services/desktopService';
import { XpFly } from '@/components/fx/XpFly';
import { useLeague } from '@/hooks/useLeague';
import { useReminders } from '@/hooks/useReminders';
import { buildRoadmap } from '@/lib/learning/roadmap';
import { buildGoal, SKIP_ANSWERS } from '@/lib/learning/onboarding';
import { Onboarding, type OnboardingResult } from '@/components/onboarding/Onboarding';
import { FREE_RESCUE_PER_DAY } from '@/config/pricing';
import { AppShell } from '@/components/layout/AppShell';
import { DEFAULT_LEARN_STATE, LearnWorkspace, type LearnViewState } from '@/components/learn/LearnWorkspace';
import { FlashcardScreen } from '@/components/study/FlashcardScreen';
import { GameLauncher } from '@/components/games/GameLauncher';
import type { AppView } from '@/components/layout/ViewTabs';
import { BottomNav } from '@/components/layout/BottomNav';
import type { SettingsSection } from '@/components/modals/SettingsModal';
import { Dashboard, type DashboardProps } from '@/components/dashboard/Dashboard';
import { PracticeModal } from '@/components/modals/PracticeModal';
import { resolveHomeRecommendation, suggestGameOfDay } from '@/lib/learning/suggest';
import { watchSystemTheme } from '@/lib/core/theme';
import { DEFAULT_SPEECH_RATE } from '@/lib/core/prefs';
import { DEFAULT_GAME, GAMES, getGame } from '@/games/registry';
import type { GameDefinition, GameId } from '@/games/types';
import { PaywallModal, PaywallReason } from '@/components/modals/PaywallModal';
import { useAuth } from '@/hooks/useAuth';
import type { AuthState } from '@/services/authService';
import { addProfile, getActiveProfileId, getProfiles, OWNER_ID, removeProfile, setActiveProfile, setProfileAvatar, worldDefaults, type Profile } from '@/lib/core/profiles';
import { useCloudSync } from '@/hooks/useCloudSync';
import { getSupabase, isBackendConfigured } from '@/lib/core/supabase';
import { SyncService } from '@/services/syncService';
import { createSupabaseTransport } from '@/services/supabaseTransport';
import { useEntitlement } from '@/hooks/useEntitlement';
import { EntitlementService } from '@/services/entitlementService';
import { isAuthFeatureEnabled, isProFeatureEnabled } from '@/config/features';
import { useLocale } from '@/i18n/LocaleProvider';
import { ResultScreen } from '@/components/study/ResultScreen';
import { NotebookWorkspace, type DrillMode } from '@/components/notebook/NotebookWorkspace';
import { hardWordsOf } from '@/lib/learning/notebook';
import { decodeChallengeFromUrl, type ChallengeGame, type ChallengePayloadV1 } from '@/lib/viral/challengeLink';
import { ChallengeLandingModal } from '@/components/viral/ChallengeLandingModal';
import { InstallNudgeBar } from '@/components/viral/InstallNudgeBar';
import { markReviewPromptShown, shouldShowReviewPrompt } from '@/lib/core/reviewPrompt';
import { emitAppNotice } from '@/lib/core/appEvents';
import { ParentReviewModal } from '@/components/modals/ParentReviewModal';

// Tải lười các màn hình & modal nặng ít mở ngay để giảm First Load JS
const KidsMode = dynamic(() => import('@/components/kids/KidsMode').then((m) => ({ default: m.KidsMode })), { ssr: false });
const ShopPage = dynamic(() => import('@/components/shop/ShopPage').then((m) => ({ default: m.ShopPage })), { ssr: false });
const SettingsModal = dynamic(() => import('@/components/modals/SettingsModal').then((m) => ({ default: m.SettingsModal })), { ssr: false });
const MemoryReportModal = dynamic(() => import('@/components/modals/MemoryReportModal').then((m) => ({ default: m.MemoryReportModal })), { ssr: false });
const DictionaryPalette = dynamic(() => import('@/components/modals/DictionaryPalette').then((m) => ({ default: m.DictionaryPalette })), { ssr: false });
const DataBackupModal = dynamic(() => import('@/components/modals/DataBackupModal').then((m) => ({ default: m.DataBackupModal })), { ssr: false });
const CustomVocabModal = dynamic(() => import('@/components/modals/CustomVocabModal').then((m) => ({ default: m.CustomVocabModal })), { ssr: false });
const LeagueModal = dynamic(() => import('@/components/modals/LeagueModal').then((m) => ({ default: m.LeagueModal })), { ssr: false });
const ShareCardModal = dynamic(() => import('@/components/modals/ShareCardModal').then((m) => ({ default: m.ShareCardModal })), { ssr: false });
const StatsModal = dynamic(() => import('@/components/modals/StatsModal').then((m) => ({ default: m.StatsModal })), { ssr: false });
const LeaderboardModal = dynamic(() => import('@/components/modals/LeaderboardModal').then((m) => ({ default: m.LeaderboardModal })), { ssr: false });
const GoalSetupModal = dynamic(() => import('@/components/roadmap/GoalSetupModal').then((m) => ({ default: m.GoalSetupModal })), { ssr: false });
const RoadmapModal = dynamic(() => import('@/components/roadmap/RoadmapModal').then((m) => ({ default: m.RoadmapModal })), { ssr: false });
const ProfileModal = dynamic(() => import('@/components/profile/ProfileModal').then((m) => ({ default: m.ProfileModal })), { ssr: false });
const MiniWidget = dynamic(() => import('@/components/layout/MiniWidget').then((m) => ({ default: m.MiniWidget })), { ssr: false });

/** Hồ sơ của trẻ luôn là khách: không đăng nhập, không đồng bộ, không bảng xếp hạng */
const GUEST_AUTH: AuthState = { status: 'guest' };

const CHALLENGE_GAME_MAP: Record<ChallengeGame, GameId> = {
  wb: 'weekly-boss',
  wd: 'wordle',
  en: 'endless',
  lr: 'lane-runner',
};

function stripChallengeParamFromUrl(): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    let changed = false;
    if (url.searchParams.has('c')) {
      url.searchParams.delete('c');
      changed = true;
    }
    if (url.hash && /(?:^#|\?|&)c=/.test(url.hash)) {
      const raw = url.hash.slice(1);
      const qIdx = raw.indexOf('?');
      if (qIdx >= 0) {
        const params = new URLSearchParams(raw.slice(qIdx + 1));
        if (params.has('c')) {
          params.delete('c');
          const rest = params.toString();
          const prefix = raw.slice(0, qIdx);
          url.hash = rest ? `#${prefix}?${rest}` : prefix ? `#${prefix}` : '';
          changed = true;
        }
      } else {
        const params = new URLSearchParams(raw);
        if (params.has('c')) {
          params.delete('c');
          const rest = params.toString();
          url.hash = rest ? `#${rest}` : '';
          changed = true;
        }
      }
    }
    if (changed) {
      window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
    }
  } catch {
    // bỏ qua khi URL/history không khả dụng
  }
}

export default function Home() {
  const { t } = useLocale();
  const proEnabled = isProFeatureEnabled();
  const authEnabled = isAuthFeatureEnabled();
  const { entitlement, isPro } = useEntitlement();
  const [paywall, setPaywall] = useState<PaywallReason | null>(null);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [leaderboardGame, setLeaderboardGame] = useState<'endless' | 'weekly-boss'>('endless');
  const [stats, setStats] = useState<UserStats>({
    xp: 0,
    streak: 1,
    lastActiveDate: '',
    completedWordIds: [],
    mistypedWordIds: [],
    highestCombo: 0,
    soundEnabled: true,
  });

  const [selectedBand, setSelectedBand] = useState<LevelBand>('0-3.0');
  const [learnState, setLearnState] = useState<LearnViewState>(DEFAULT_LEARN_STATE);
  const [currentTopic, setCurrentTopic] = useState<Topic | null>(null);
  const [activeWords, setActiveWords] = useState<VocabWord[]>([]);
  const [studyMode, setStudyMode] = useState<StudyMode>('browse');
  const [customTopics, setCustomTopics] = useState<Topic[]>([]);

  // Modals
  const [showPreStudy, setShowPreStudy] = useState(false);
  const [showBackup, setShowBackup] = useState(false);
  const [showCustomVocab, setShowCustomVocab] = useState(false);
  const [showGoalSetup, setShowGoalSetup] = useState(false);
  const [showRoadmap, setShowRoadmap] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [settingsSection, setSettingsSection] = useState<SettingsSection>('appearance');
  const openSettings = (section: SettingsSection) => {
    const resolved: SettingsSection =
      (section === 'account' && !authEnabled) || (section === 'pro' && !proEnabled)
        ? 'learning'
        : section;
    setSettingsSection(resolved);
    setShowSettings(true);
  };
  const setShowAccount = (open: boolean) => {
    if (!authEnabled) return setShowSettings(false);
    return open ? openSettings('account') : setShowSettings(false);
  };
  const [showKids, setShowKids] = useState(false);
  // Hồ sơ người học trên máy này (bố mẹ + con)
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [activeProfileId, setActiveProfileId] = useState(OWNER_ID);
  const [profilesLoaded, setProfilesLoaded] = useState(false);
  const [showProfiles, setShowProfiles] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [showDict, setShowDict] = useState(false);
  const [showLeagueTable, setShowLeagueTable] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [mini, setMini] = useState(false);
  const miniRef = useRef(false);
  const [hot, setHot] = useState<{ q: string; n: number } | null>(null);
  const desktop = useSyncExternalStore(
    () => () => {},
    isDesktop,
    () => false
  );
  const activeProfile = profiles.find((p) => p.id === activeProfileId);
  const [goalDefaults, setGoalDefaults] = useState<{ kind: 'basic' | 'talk' | 'ielts65'; minutes: 5 | 10 | 20 } | null>(null);
  // Tăng mỗi lần nạp lại dữ liệu (khởi động, khôi phục, đồng bộ) để đảo không báo sự kiện giả
  const [islandEpoch, setIslandEpoch] = useState(0);
  const [view, setView] = useState<AppView>('dashboard');
  const [selectedGame, setSelectedGame] = useState<GameId>(DEFAULT_GAME);
  // Game chọn trước ở trung tâm game, chờ người chơi chọn chủ đề (null = chưa chọn)
  const [preferredGame, setPreferredGame] = useState<GameId | null>(null);
  const [practiceTopic, setPracticeTopic] = useState<Topic | null>(null);
  const [activeGame, setActiveGame] = useState<GameId>(DEFAULT_GAME);
  const [victoryResult, setVictoryResult] = useState<RoundResult | null>(null);
  // Luồng thách đấu không cần đăng nhập (Zero-Login Viral Challenge) + gợi ý cài đặt + đánh giá Store
  const [pendingChallenge, setPendingChallenge] = useState<ChallengePayloadV1 | null>(() =>
    typeof window === 'undefined'
      ? null
      : decodeChallengeFromUrl(window.location.search, window.location.hash)
  );
  const [challengeBypassOnboarding, setChallengeBypassOnboarding] = useState<boolean>(() =>
    typeof window === 'undefined'
      ? false
      : decodeChallengeFromUrl(window.location.search, window.location.hash) !== null
  );
  const [hadInitialChallenge] = useState<boolean>(() =>
    typeof window === 'undefined'
      ? false
      : decodeChallengeFromUrl(window.location.search, window.location.hash) !== null
  );
  const [inChallengedRound, setInChallengedRound] = useState(false);
  const [showInstallNudge, setShowInstallNudge] = useState(false);
  const [showParentReview, setShowParentReview] = useState(false);
  const [reviewMilestoneLabel, setReviewMilestoneLabel] = useState<string | undefined>(undefined);

  // Xoá tham số ?c= / #c= khỏi thanh địa chỉ sau khi đã đọc lời thách đấu
  useEffect(() => {
    stripChallengeParamFromUrl();
  }, []);

  const maybeOpenReviewPrompt = React.useCallback((nextStats: UserStats, justWonBoss = false) => {
    const bossVictories = Object.values(nextStats.boss ?? {}).filter((b) => b.defeated).length;
    const streakDays = nextStats.streak ?? 0;
    if (shouldShowReviewPrompt({ bossVictories, hasBossVictory: justWonBoss || bossVictories > 0, streakDays })) {
      markReviewPromptShown();
      setReviewMilestoneLabel(
        justWonBoss || bossVictories > 0
          ? '🏆 Bé vừa chiến thắng Trùm Cuối Tuần!'
          : `🔥 Bé đã đạt chuỗi ${streakDays} ngày học liên tiếp!`
      );
      setShowParentReview(true);
    }
  }, []);

  // Nạp dữ liệu từ LocalStorage sau hydration (chỉ khả dụng ở client)
  const loadPersistedData = React.useCallback(() => {
    const loaded = StorageService.getStats();
    const loadedProfiles = getProfiles();
    setStats(loaded);
    soundService.setSoundEnabled(loaded.soundEnabled);
    setCustomTopics(StorageService.getCustomTopics());
    setProfiles(loadedProfiles);
    setActiveProfileId(getActiveProfileId());
    setProfilesLoaded(true);
    setIslandEpoch((n) => n + 1);
    if (loadedProfiles.length > 0 && !hadInitialChallenge) {
      maybeOpenReviewPrompt(loaded, false);
    }
  }, [hadInitialChallenge, maybeOpenReviewPrompt]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- đồng bộ từ localStorage (external system) sau hydration
    loadPersistedData();
  }, [loadPersistedData]);

  // Tài khoản + đồng bộ đám mây (tuỳ chọn; app dùng đầy đủ khi không đăng nhập)
  const authReal = useAuth();
  const isOwner = activeProfileId === OWNER_ID;
  const auth = isOwner ? authReal : GUEST_AUTH;
  const cloud = useCloudSync(auth, loadPersistedData);
  // Nhắc ôn từ sắp quên bằng thông báo; hồ sơ của trẻ (Bé học, Đấu trường dưới 15 tuổi) không nhận thông báo
  // Giải đấu tuần: chỉ hồ sơ người lớn (Chiến binh) của chủ máy đã đăng nhập; hồ sơ của trẻ không tham gia
  useEffect(() => applyAccent(stats.equipped?.accent), [stats.equipped?.accent]);
  useEffect(() => applyScene(stats.equipped?.scene), [stats.equipped?.scene]);
  useKeySound(stats.keySound);
  // Mua hàng Microsoft Store (chỉ app Windows đã điền Store ID): gắn nhà cung cấp rồi khôi phục giao dịch đã mua một lần lúc mở app
  useEffect(() => {
    if (!proEnabled) return;
    void registerStoreProvider((p) => EntitlementService.registerPurchaseProvider(p)).then((ok) => {
      if (ok) void EntitlementService.restorePurchases();
    });
  }, [proEnabled]);
  // Nhạc nền đã trang bị (mưa nhẹ / lofi): chỉ phát khi bật âm thanh; trình duyệt cần một lần bấm trước khi phát được
  useEffect(() => {
    const kind = shopItem(stats.equipped?.music)?.music;
    if (!kind || !stats.soundEnabled) {
      soundService.stopAmbient();
      return;
    }
    soundService.startAmbient(kind);
    const retry = () => {
      if (soundService.getAmbient() !== kind) soundService.startAmbient(kind);
    };
    window.addEventListener('pointerdown', retry, { once: true });
    return () => {
      window.removeEventListener('pointerdown', retry);
      soundService.stopAmbient();
    };
  }, [stats.equipped?.music, stats.soundEnabled]);
  useEffect(() => {
    miniRef.current = mini;
  }, [mini]);
  // Phím tắt toàn cục (Ctrl+Shift+E): đọc clipboard một lần rồi tra từ
  useEffect(() => {
    let off = () => {};
    let dead = false;
    void registerHotkey(async () => {
      await showMainWindow();
      const q = clipboardQuery(await readClipboardOnce());
      setHot({ q, n: Date.now() });
      if (!miniRef.current) setShowDict(true);
    }).then((fn) => {
      if (dead) fn();
      else off = fn;
    });
    return () => {
      dead = true;
      off();
    };
  }, []);
  const leagueAllowed = authEnabled && isBackendConfigured && isOwner && (!activeProfile || activeProfile.world === 'warrior');
  const leagueApi = useLeague(leagueAllowed && authReal.status === 'signedIn' ? authReal.userId : undefined, stats.xp - (stats.boostXp ?? 0));
  useReminders(stats, isPro, !activeProfile || activeProfile.world === 'warrior', (key, vars) => t(key, vars));

  const inGameRef = React.useRef(false);

  // Giọng đọc, tốc độ đọc, giảm chuyển động và chất lượng đồ hoạ theo Cài đặt
  useEffect(() => {
    soundService.setVoicePrefs(stats.voiceAccent ?? 'en-US', stats.speechRate ?? DEFAULT_SPEECH_RATE);
    document.documentElement.dataset.reduceMotion = stats.reduceMotion ? 'true' : 'false';
    document.documentElement.dataset.graphicsQuality = stats.graphicsQuality ?? 'auto';
  }, [stats.voiceAccent, stats.speechRate, stats.reduceMotion, stats.graphicsQuality]);

  // Chế độ "Theo hệ thống": đổi sáng/tối theo Windows ngay khi người dùng đổi
  useEffect(() => watchSystemTheme(), []);

  // Hỗ trợ F11 Fullscreen Arcade Mode cho Desktop App
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F11') {
        e.preventDefault();
        if (!document.fullscreenElement) {
          document.documentElement.requestFullscreen().catch(() => {});
        } else {
          document.exitFullscreen().catch(() => {});
        }
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, []);

  // Có modal đang mở => tạm dừng nhận phím trong arena
  const isModalOpen = showPreStudy || showBackup || showCustomVocab || showStats || showProfiles || showReport || showDict || showLeagueTable || showShare || showGoalSetup || showRoadmap || paywall !== null || showLeaderboard || showSettings || practiceTopic !== null || showParentReview || (profilesLoaded && pendingChallenge !== null);

  // Gói Pro: tặng khiên giữ chuỗi mỗi tháng (một lần mỗi tháng)
  useEffect(() => {
    if (!isPro) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- đồng bộ hồ sơ sau khi nhận khiên tặng (localStorage là hệ thống ngoài)
    setStats(StorageService.grantMonthlyShields(true));
  }, [isPro, activeProfileId]);

  // Tổng hợp topics hệ thống + topics người dùng tự thêm
  const allTopics = useMemo(() => {
    return [...VOCABULARY_TOPICS, ...customTopics];
  }, [customTopics]);
  // Bộ luyện thi tách riêng khỏi danh sách theo cấp độ, nhưng từ của chúng vẫn vào Sổ tay, ôn tập và độ nhớ
  const poolTopics = allTopics;
  const allWords = useMemo(() => poolTopics.flatMap((tp) => tp.words), [poolTopics]);
  // Số từ trong Sổ tay: một nguồn duy nhất cho huy hiệu thanh trái, thanh dưới, Tổng quan và trang Sổ tay
  const hardCount = useMemo(() => hardWordsOf(allWords, stats).length, [allWords, stats]);

  // Giới hạn gói Free: chủ đề bị khoá và số từ còn lại hôm nay
  // Bộ từ chuyên ngành đã mua bằng XP ở Cửa hàng (vật phẩm `pack-<id>`) được mở khoá toàn bộ
  const unlockedExams = useMemo(() => new Set((stats.owned ?? []).filter((id) => id.startsWith('pack-')).map((id) => id.slice(5))), [stats.owned]);
  const lockedTopicIds = useMemo(() => EntitlementService.getLockedTopicIds(poolTopics, isPro, unlockedExams), [poolTopics, isPro, unlockedExams]);
  const remaining = EntitlementService.remainingToday(stats.daily?.kills ?? 0, isPro);

  // Bắt đầu một vòng chơi, cắt số từ theo lượt còn lại của gói Free
  const beginRound = (words: VocabWord[], game: GameId = selectedGame): boolean => {
    if (getGame(game).access === 'pro' && !isPro) {
      setPaywall('game');
      return false;
    }
    if (remaining <= 0) {
      setPaywall('daily');
      return false;
    }
    const truncated = Number.isFinite(remaining) && remaining > 0 && remaining < words.length;
    const roundWords = truncated ? words.slice(0, remaining) : words;
    if (truncated) {
      emitAppNotice({
        id: 'quota-notice',
        kind: 'info',
        message: `Hôm nay còn ${remaining} lượt miễn phí — vòng chơi được rút gọn còn ${roundWords.length}/${words.length} từ.`,
      });
    }
    setStats(StorageService.recordGamePlay(game));
    setActiveGame(game);
    setActiveWords(roundWords);
    setStudyMode('typing-game');
    return true;
  };

  // Xử lý nạp thêm chủ đề tùy chỉnh
  const handleAddCustomTopic = (newTopic: Topic) => {
    const updated = [newTopic, ...customTopics];
    setCustomTopics(updated);
    StorageService.saveCustomTopics(updated);
  };

  // Ôn tập ngắt quãng: gom các từ đã đến hạn (tối đa 20)
  const dueWords = useMemo(() => StorageService.getDueWords(stats, poolTopics), [stats, poolTopics]);

  // Lộ trình theo mục tiêu (tính lại từ tiến độ thật)
  const roadmap = useMemo(
    () => (stats.goal ? buildRoadmap(poolTopics, stats.goal, stats.completedWordIds, StorageService.getToday(), lockedTopicIds) : null),
    [stats.goal, poolTopics, stats.completedWordIds, lockedTopicIds]
  );

  // Gợi ý thống nhất cho Home: thẻ chính và Buổi học hôm nay dùng chung một chủ đề
  const homeRec = useMemo(
    () =>
      resolveHomeRecommendation({
        topics: allTopics,
        band: selectedBand,
        completedWordIds: stats.completedWordIds,
        dueCount: dueWords.length,
        lockedTopicIds,
        roadmapTopic: roadmap?.nextTopic ?? null,
      }),
    [allTopics, selectedBand, stats.completedWordIds, dueWords.length, lockedTopicIds, roadmap]
  );
  const suggestion = homeRec.primary;
  const gameOfDay = useMemo(() => suggestGameOfDay(GAMES, isPro, StorageService.getToday()), [isPro]);

  // "Ôn 3 phút": cứu các từ sắp quên (Free 1 lần/ngày, Pro không giới hạn)
  const handleRescue = () => {
    const ids = new Set(fadingWordIds(stats.srs, StorageService.getToday()));
    const words = allWords.filter((w) => ids.has(w.id));
    if (words.length === 0) return;
    if (!isPro && StorageService.getRescueToday(stats) >= FREE_RESCUE_PER_DAY) return setPaywall('rescue');
    setStats(StorageService.recordRescueStart());
    setCurrentTopic(null);
    beginRound(words);
  };

  const handleReviewDue = () => {
    if (dueWords.length === 0) return;
    setCurrentTopic(null);
    beginRound(dueWords.slice(0, 20));
  };

  // Game tự lấy từ đã học (Sinh tồn vô tận): chưa đủ 10 từ thì lấy cả cấp độ đang chọn
  const handleStartLearnedGame = (game: GameDefinition) => {
    const all = allTopics.flatMap((tp) => tp.words);
    const learned = all.filter((w) => stats.completedWordIds.includes(w.id));
    const usingFallback = learned.length < 10;
    const pool = usingFallback ? all.filter((w) => w.band === selectedBand) : learned;
    if (pool.length === 0) return;
    setCurrentTopic(null);
    if (game.access === 'pro' && !isPro) {
      setPaywall('endless');
      return;
    }
    if (usingFallback) {
      emitAppNotice({
        id: 'learned-fallback',
        kind: 'info',
        message: `Chưa đủ 10 từ đã học — tạm dùng bộ từ cấp độ ${selectedBand} để bạn chơi ngay.`,
      });
    }
    beginRound(pool, game.id);
  };

  // Game độc lập (Wordle, Vườn): nhận toàn bộ từ, tự lo tiến trình, không bị giới hạn theo trần từ mỗi ngày
  const handleStartStandalone = (game: GameDefinition) => {
    setCurrentTopic(null);
    setStats(StorageService.recordGamePlay(game.id));
    setActiveGame(game.id);
    setActiveWords(allTopics.flatMap((tp) => tp.words));
    setStudyMode('typing-game');
  };

  // Chọn game ở trung tâm game
  const handleChooseGame = (game: GameDefinition) => {
    if (game.access === 'pro' && !isPro) {
      setPaywall('game');
      return;
    }
    if (game.source === 'learned') {
      handleStartLearnedGame(game);
      return;
    }
    if (game.source === 'standalone') {
      handleStartStandalone(game);
      return;
    }
    setSelectedGame(game.id);
    setPreferredGame(game.id);
    setView('learn');
    setTimeout(() => document.getElementById('levels')?.scrollIntoView({ behavior: 'smooth' }), 50);
  };

  // Đổi tab Học / Chơi (đang trong game thì thoát về trang chính)
  const handleChangeView = (next: AppView) => {
    handleGoHome();
    setView(next);
  };

  // Bắt đầu học trước với Flashcard
  const handleStartStudy = (topic: Topic) => {
    if (lockedTopicIds.has(topic.id)) {
      setPaywall('topic');
      return;
    }
    setCurrentTopic(topic);
    setShowPreStudy(true);
  };

  // Mở danh sách trò luyện tập của một chủ đề
  const handlePractice = (topic: Topic) => {
    if (lockedTopicIds.has(topic.id)) {
      setPaywall('topic');
      return;
    }
    setPracticeTopic(topic);
  };

  // Khởi chạy một game chọn chủ đề từ sảnh trò chơi với bộ từ đã chọn (topic = null: từ khó trong Sổ tay)
  const handleLaunch = (game: GameDefinition, words: VocabWord[], topic: Topic | null) => {
    if (game.access === 'pro' && !isPro) {
      setPaywall('game');
      return;
    }
    setPreferredGame(null);
    setSelectedGame(game.id);
    setCurrentTopic(topic);
    beginRound(words, game.id);
  };

  // Chọn một trò trong danh sách Practice
  const handlePlayPractice = (game: GameDefinition) => {
    const topic = practiceTopic;
    if (!topic) return;
    if (game.access === 'pro' && !isPro) {
      setPracticeTopic(null);
      setPaywall('game');
      return;
    }
    setPracticeTopic(null);
    setPreferredGame(null);
    setSelectedGame(game.id);
    setCurrentTopic(topic);
    beginRound(topic.words, game.id);
  };

  // Chuyển từ Flashcard sang Bắn chữ
  const handleStartShootingFromPreStudy = (words: VocabWord[]) => {
    setShowPreStudy(false);
    beginRound(words);
  };

  // Luyện các từ trong Sổ tay theo chế độ đã chọn
  const handleDrill = (mode: DrillMode, words: VocabWord[]) => {
    if (words.length === 0) return;
    if (mode === 'flashcard') {
      setCurrentTopic({ id: 'notebook-drill', band: selectedBand, title: t('Từ khó cần ôn'), titleVi: t('Từ khó cần ôn'), description: '', icon: 'BookMarked', words });
      setShowPreStudy(true);
      return;
    }
    const game = mode === 'spell' ? 'listen-shoot' : 'falling';
    if (getGame(game).access === 'pro' && !isPro) {
      setPaywall('game');
      return;
    }
    setCurrentTopic(null);
    setSelectedGame(game);
    beginRound(words, game);
  };

  // Kết thúc vòng bắn chữ
  const handleFinishRound = (result: RoundResult) => {
    if (result.keys) {
      StorageService.recordSession({ keys: result.keys, correct: result.correctKeys ?? 0, ms: result.durationMs ?? 0 });
    }
    if (result.endless) {
      result.newRecord = StorageService.submitEndlessScore(result.score ?? 0);
      result.bestScore = Math.max(result.score ?? 0, StorageService.getStats().bestEndless ?? 0);
    }
    setStats(StorageService.getStats());
    if (authEnabled && auth.status === 'signedIn' && auth.userId) {
      const sb = getSupabase();
      const ranked = result.rankedGame ?? (result.endless ? 'endless' : undefined);
      if (sb && ranked && (result.score ?? 0) > 0) {
        void SyncService.submitScore(createSupabaseTransport(sb, auth.userId), ranked, result.score ?? 0);
      }
      void cloud.syncNow();
    }
    setVictoryResult(result);
    setStudyMode('summary');
    if (inChallengedRound) {
      setInChallengedRound(false);
      setShowInstallNudge(true);
    }
  };

  // Thoát về trang chính
  const handleGoHome = () => {
    const wonBoss = Boolean(victoryResult?.bossDefeated);
    const wasChallenged = inChallengedRound;
    if (wasChallenged) {
      setInChallengedRound(false);
      setShowInstallNudge(true);
    }
    setStudyMode('browse');
    setCurrentTopic(null);
    setVictoryResult(null);
    if (!pendingChallenge && (wonBoss || profiles.length > 0)) {
      maybeOpenReviewPrompt(StorageService.getStats(), wonBoss);
    }
  };

  // Nhận lời thách đấu: tạo hồ sơ khách nhẹ nếu chưa có, bỏ qua onboarding và vào thẳng game tương ứng
  const handleAcceptChallenge = (nickname: string, challenge: ChallengePayloadV1) => {
    const targetBand: LevelBand = challenge.ag === 2 ? '3.5-5.0' : '0-3.0';
    setSelectedBand(targetBand);
    setChallengeBypassOnboarding(true);
    setPendingChallenge(null);

    if (getProfiles().length === 0) {
      const guest = addProfile({ name: nickname, world: challenge.ag === 0 ? 'kid' : 'arena' });
      if (guest) {
        setActiveProfile(guest.id);
        setProfiles(getProfiles());
        setActiveProfileId(guest.id);
      }
    }

    const gameId = CHALLENGE_GAME_MAP[challenge.g];
    const def = getGame(gameId);
    const all = allTopics.flatMap((tp) => tp.words);
    let words: VocabWord[] = all;
    let topic: Topic | null = null;

    if (def.source === 'learned') {
      const learned = all.filter((w) => stats.completedWordIds.includes(w.id));
      const bandPool = all.filter((w) => w.band === targetBand);
      words = learned.length >= 10 ? learned : bandPool.length > 0 ? bandPool : all;
    } else if (def.source === 'topic') {
      const matched =
        (challenge.b ? allTopics.find((tp) => tp.id === challenge.b) : undefined) ??
        allTopics.find((tp) => tp.band === targetBand && !tp.exam) ??
        allTopics[0] ??
        null;
      topic = matched;
      words = matched?.words.length ? matched.words : all.slice(0, 20);
    }

    if (words.length === 0) return;
    setInChallengedRound(true);
    setCurrentTopic(topic);
    setSelectedGame(gameId);
    setStats(StorageService.recordGamePlay(gameId));
    setActiveGame(gameId);
    setActiveWords(words);
    setStudyMode('typing-game');
  };

  const handleExploreFromChallenge = () => {
    setChallengeBypassOnboarding(true);
    setPendingChallenge(null);
  };

  // Hồ sơ: tạo (lần đầu là hồ sơ chính), đổi, xoá. Mỗi hồ sơ có tiến độ riêng; đổi hồ sơ nạp lại toàn bộ dữ liệu
  const handleCreateProfile = (input: { name: string; world: Profile['world'] }) => {
    const p = addProfile(input);
    if (!p) return;
    setActiveProfile(p.id);
    setShowProfiles(false);
    loadPersistedData();
    handleGoHome();
    setView('dashboard');
    const d = worldDefaults(p.world);
    if (d.startInKids) setShowKids(true);
    else {
      setShowKids(false);
      if (!StorageService.getStats().goal) {
        setGoalDefaults({ kind: d.goalKind, minutes: d.minutes });
        setShowGoalSetup(true);
      }
    }
  };
  const handleOnboarded = (r: OnboardingResult) => {
    const p = addProfile({ name: r.name, world: r.world, avatar: r.avatar });
    if (!p) return;
    setActiveProfile(p.id);
    loadPersistedData();
    setSelectedBand(r.band);
    let nextStats = StorageService.setGoal(r.goal);
    if (r.kidsLimit) {
      nextStats = StorageService.setKidsDailyLimit(r.kidsLimit);
    }
    setStats(nextStats);
    setShowKids(false);
    handleGoHome();
    setView('dashboard');
  };
  const handleSkipOnboarding = () => {
    const p = addProfile({ name: 'Bé', world: 'arena', avatar: '🦊' });
    if (!p) return;
    setActiveProfile(p.id);
    loadPersistedData();
    const goal = buildGoal(SKIP_ANSWERS, StorageService.getToday());
    setSelectedBand(goal.start);
    setStats(StorageService.setGoal(goal));
    setShowKids(false);
    handleGoHome();
    setView('dashboard');
  };
  const handleSwitchProfile = (id: string) => {
    if (!setActiveProfile(id)) return;
    setShowProfiles(false);
    loadPersistedData();
    handleGoHome();
    setView('dashboard');
    setShowKids(getProfiles().find((p) => p.id === id)?.world === 'kid');
  };
  const handleDeleteProfile = (id: string) => {
    removeProfile(id);
    loadPersistedData();
  };

  // Chơi lại bài vừa xong
  const handleReplay = () => {
    setVictoryResult(null);
    if (!beginRound(activeWords, activeGame)) handleGoHome();
  };

  // Chuyển sang bài tiếp theo
  const handleNextRound = () => {
    setVictoryResult(null);
    if (!currentTopic || getGame(activeGame).source === 'learned') {
      handleGoHome();
      return;
    }

    // Chủ đề kế tiếp: cùng kỳ thi (bộ luyện thi) hoặc cùng cấp độ
    const bandTopics = allTopics.filter((t) => t.band === currentTopic.band);
    const currentIndex = bandTopics.findIndex((t) => t.id === currentTopic.id);

    if (currentIndex >= 0 && currentIndex < bandTopics.length - 1) {
      const nextTopic = bandTopics[currentIndex + 1];
      if (lockedTopicIds.has(nextTopic.id)) {
        handleGoHome();
        setPaywall('topic');
        return;
      }
      setCurrentTopic(nextTopic);
      if (!beginRound(nextTopic.words, activeGame)) handleGoHome();
    } else {
      handleGoHome();
    }
  };

  const inGame = studyMode === 'typing-game' && activeWords.length > 0;
  // Người dùng mới hoàn toàn (chưa có hồ sơ, chưa có tiến độ) đi qua onboarding; người bấm link thách đấu bỏ qua tường onboarding
  const onboarding =
    profilesLoaded &&
    profiles.length === 0 &&
    stats.xp === 0 &&
    stats.completedWordIds.length === 0 &&
    !showKids &&
    !pendingChallenge &&
    !challengeBypassOnboarding;
  useEffect(() => {
    inGameRef.current = inGame || showKids || onboarding;
  });

  // Cảnh báo thoát trang chỉ khi đang chơi dở trong màn game
  useEffect(() => {
    if (!inGame) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [inGame]);

  // "Học nốt ngay" trong đảo: ôn từ đến hạn, hoặc học tiếp chủ đề đang gợi ý, hoặc mở trang Học
  const handleContinueToday = () => {
    if (suggestion && suggestion.kind === 'review') handleReviewDue();
    else if (suggestion) handleStartStudy(suggestion.topic);
    else handleChangeView('learn');
  };

  // Phím tắt: 1-5 chuyển trang (khi không gõ chữ, không có hộp thoại, không trong ván chơi hay chế độ Bé học)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || inGameRef.current || isModalOpen) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return;
      const map: Record<string, () => void> = {
        '1': () => handleChangeView('dashboard'),
        '2': () => handleChangeView('learn'),
        '3': () => handleChangeView('games'),
        '4': () => handleChangeView('notebook'),
        '5': () => setShowStats(true),
        '/': () => setShowDict(true),
      };
      const act = map[e.key];
      if (act) {
        e.preventDefault();
        act();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Dữ liệu và hành động của trang Tổng quan
  const dash: DashboardProps = {
    stats,
    topics: allTopics,
    isPro,
    remaining,
    dueCount: dueWords.length,
    suggestion,
    recommendedTopic: homeRec.topic,
    selectedBand,
    gameOfDay,
    onStatsUpdate: setStats,
    onStudySuggestion: () => {
      if (suggestion && (suggestion.kind === 'continue' || suggestion.kind === 'start')) handleStartStudy(suggestion.topic);
    },
    onReview: handleReviewDue,
    onRescue: handleRescue,
    leagueMode: !leagueAllowed ? ('off' as const) : authReal.status === 'signedIn' ? ('ready' as const) : authReal.status === 'guest' ? ('signin' as const) : ('off' as const),
    league: leagueApi.league,
    onOpenLeague: () => {
      setShowLeagueTable(true);
      void leagueApi.refresh();
    },
    onSignIn: () => setShowAccount(true),
    onShare: () => setShowShare(true),
    onOpenShop: () => handleChangeView('shop'),
    onBuyShield: () => {
      const s = StorageService.buyShield(isPro);
      if (s) setStats(s);
    },
    onOpenReport: () => (isPro || !proEnabled ? setShowReport(true) : setPaywall('report')),
    onSetGoal: () => setShowGoalSetup(true),
    onOpenRoadmap: () => setShowRoadmap(true),
    onStudyTopic: (topic) => handleStartStudy(topic),
    onPlayGameOfDay: () => {
      if (!gameOfDay) return;
      if (gameOfDay.access === 'pro' && !isPro) return setPaywall('game');
      if (homeRec.topic) handlePractice(homeRec.topic.topic);
      else handleChooseGame(gameOfDay);
    },
    onOpenNotebook: () => handleChangeView('notebook'),
    onOpenStats: () => setShowStats(true),
    onOpenCustomVocab: () => setShowCustomVocab(true),
    onOpenGame: handleChooseGame,
    onOpenBand: (band) => {
      setSelectedBand(band);
      setView('learn');
    },
    onBrowseLevels: () => setView('learn'),
    onOpenGames: () => handleChangeView('games'),
    onUpgrade: () => setPaywall('manual'),
    profileName: activeProfile?.name,
    profileAvatar: activeProfile?.avatar,
    onOpenKids: () => setShowKids(true),
    showWelcome: profilesLoaded && profiles.length === 0,
    onOpenProfiles: () => setShowProfiles(true),
    onOpenLeaderboard: authEnabled && isBackendConfigured && isOwner ? () => { setLeaderboardGame('endless'); setShowLeaderboard(true); } : undefined,
  };

  return (
    <>
      {onboarding ? (
        <Onboarding topics={poolTopics} lockedTopicIds={lockedTopicIds} onFinish={handleOnboarded} onSkip={handleSkipOnboarding} />
      ) : showKids ? (
        <KidsMode stats={stats} onStatsUpdate={setStats} onExit={() => setShowKids(false)} />
      ) : inGame ? (
        // Đang chơi: toàn màn hình, không có khung điều hướng
        <div className="flex min-h-screen flex-col bg-bg text-ink selection:bg-accent selection:text-white">
          <Suspense fallback={<div className="flex flex-1 items-center justify-center text-muted">{t('Đang tải…')}</div>}>
            {React.createElement(getGame(activeGame).Component, {
              words: activeWords,
              band: selectedBand,
              stats,
              paused: isModalOpen,
              onStatsUpdate: setStats,
              onFinishRound: handleFinishRound,
              onExit: handleGoHome,
            })}
          </Suspense>
        </div>
      ) : showPreStudy && currentTopic ? (
        // Học trước từ vựng: một trang lưới widget (không phải hộp thoại)
        <FlashcardScreen
          topic={currentTopic}
          stats={stats}
          onStatsUpdate={setStats}
          familyPool={allWords}
          defaultAgeMode={activeProfile?.world === 'kid' ? '0-6' : '7-10'}
          onStartShooting={handleStartShootingFromPreStudy}
          onClose={() => setShowPreStudy(false)}
          onOpenNotebook={() => {
            setShowPreStudy(false);
            handleChangeView('notebook');
          }}
          onPractice={() => {
            setShowPreStudy(false);
            handlePractice(currentTopic);
          }}
        />
      ) : studyMode === 'summary' && victoryResult ? (
        // Kết quả sau ván: một trang lưới widget (không phải hộp thoại)
        <>
          {showInstallNudge && (
            <div className="mx-auto w-full max-w-5xl px-4 pt-4">
              <InstallNudgeBar onDismiss={() => setShowInstallNudge(false)} />
            </div>
          )}
          <ResultScreen
            result={victoryResult}
            stats={stats}
            gameName={t(getGame(activeGame).nameKey)}
            totalWords={activeWords.length}
            limitReached={proEnabled && !isPro && remaining <= 0}
            onOpenLeaderboard={authEnabled && isBackendConfigured && isOwner ? () => { setLeaderboardGame(victoryResult?.rankedGame ?? 'endless'); handleGoHome(); setShowLeaderboard(true); } : undefined}
            signInHint={authEnabled && isBackendConfigured && isOwner && auth.status === 'guest'}
            onSignIn={() => { handleGoHome(); setShowAccount(true); }}
            onUpgrade={() => setPaywall('daily')}
            onNextRound={handleNextRound}
            onReplay={handleReplay}
            onGoHome={handleGoHome}
            onOtherGame={() => { setVictoryResult(null); handleChangeView('games'); }}
          />
        </>
      ) : (
        <AppShell
          view={view}
          onChangeView={handleChangeView}
          stats={stats}
          isPro={isPro}
          signedIn={auth.status === 'signedIn'}
          hardCount={hardCount}
          onOpenSettings={() => openSettings('appearance')}
          onOpenPaywall={() => setPaywall('manual')}
          onOpenAccount={() => setShowAccount(true)}
          profile={profiles.find((p) => p.id === activeProfileId) ?? null}
          onOpenProfiles={() => setShowProfiles(true)}
          onOpenDictionary={() => setShowDict(true)}
          onOpenKids={() => setShowKids(true)}
          islandEpoch={islandEpoch}
          onContinueToday={handleContinueToday}
          onRescue={activeProfile?.world === 'kid' ? undefined : handleRescue}
          onOpenShop={() => handleChangeView('shop')}
          onOpenMini={desktop && activeProfile?.world !== 'kid' ? () => setMini(true) : undefined}
          words={allWords}
          onStatsUpdate={setStats}
          fill={view === 'dashboard' || view === 'learn' || view === 'games' || view === 'notebook' || view === 'shop'}
        >
          {showInstallNudge && (
            <InstallNudgeBar className="mb-4" onDismiss={() => setShowInstallNudge(false)} />
          )}
          {view === 'shop' ? (
            <ShopPage
              stats={stats}
              avatar={activeProfile?.avatar ?? null}
              profileName={activeProfile?.name ?? ''}
              isPro={isPro}
              onStatsUpdate={setStats}
              onOpenPack={() => handleChangeView('learn')}
              onEquipAvatar={(emoji) => {
                if (setProfileAvatar(activeProfileId, emoji)) setProfiles(getProfiles());
              }}
            />
          ) : view === 'notebook' ? (
            <NotebookWorkspace words={allWords} stats={stats} isPro={isPro} onStatsUpdate={setStats} onStartDrill={handleDrill} />
          ) : view === 'games' ? (
            <GameLauncher
              selected={selectedGame}
              isPro={isPro}
              topics={allTopics}
              stats={stats}
              band={selectedBand}
              onSelectBand={setSelectedBand}
              lockedTopicIds={lockedTopicIds}
              onLaunch={handleLaunch}
              onLaunchSpecial={handleChooseGame}
              onLockedClick={() => setPaywall('topic')}
              onOpenLeaderboard={dash.onOpenLeaderboard}
            />
          ) : view === 'dashboard' ? (
            <Dashboard {...dash} />
          ) : (
            <LearnWorkspace
              band={selectedBand}
              onSelectBand={setSelectedBand}
              topics={allTopics}
              completedWordIds={stats.completedWordIds}
              lockedTopicIds={lockedTopicIds}
              savedWordIds={new Set(stats.mistypedWordIds)}
              onStartStudy={handleStartStudy}
              onPractice={handlePractice}
              onLockedClick={() => setPaywall('topic')}
              preferredGameName={preferredGame ? t(getGame(preferredGame).nameKey) : undefined}
              onClearPreferred={() => setPreferredGame(null)}
              savedState={learnState}
              onStateChange={setLearnState}
              stats={stats}
              onStatsUpdate={setStats}
            />
          )}
        </AppShell>
      )}

      {!onboarding && !inGame && !showKids && !showPreStudy && !(studyMode === 'summary' && victoryResult) && (
        <BottomNav
          view={view}
          onChangeView={handleChangeView}
          onOpenSettings={() => openSettings('appearance')}
          onOpenKids={() => setShowKids(true)}
          hardWordCount={hardCount}
        />
      )}

      {showShare && <ShareCardModal stats={stats} profile={activeProfile ?? null} onClose={() => setShowShare(false)} />}

      <XpFly />

      {authEnabled && showLeagueTable && <LeagueModal league={leagueApi.league} status={leagueApi.status} onRefresh={() => void leagueApi.refresh()} onClose={() => setShowLeagueTable(false)} />}

      {showDict && <DictionaryPalette key={hot?.n ?? 0} words={allWords} stats={stats} onStatsUpdate={setStats} initialQuery={hot?.q} onClose={() => { setShowDict(false); setHot(null); }} />}

      {mini && <MiniWidget key={hot?.n ?? 0} words={allWords} stats={stats} isPro={isPro} onStatsUpdate={setStats} initialQuery={hot?.q} onExit={() => { setMini(false); setHot(null); }} />}

      {showReport && (
        <MemoryReportModal
          stats={stats}
          words={allWords}
          onRescue={() => {
            setShowReport(false);
            handleRescue();
          }}
          onClose={() => setShowReport(false)}
        />
      )}

      {showProfiles && (
        <ProfileModal
          profiles={profiles}
          activeId={activeProfileId}
          welcome={profiles.length === 0}
          onSwitch={handleSwitchProfile}
          onCreate={handleCreateProfile}
          onDelete={handleDeleteProfile}
          maxProfiles={EntitlementService.maxProfiles(entitlement)}
          onUpgrade={proEnabled ? () => setPaywall('profiles') : undefined}
          onClose={() => setShowProfiles(false)}
        />
      )}

      {showGoalSetup && (
        <GoalSetupModal
          topics={poolTopics}
          completedWordIds={stats.completedWordIds}
          existing={stats.goal}
          initialKind={goalDefaults?.kind}
          initialMinutes={goalDefaults?.minutes}
          allowPacks={!activeProfile || activeProfile.world === 'warrior'}
          onSave={(goal) => {
            setStats(StorageService.setGoal(goal));
            setShowGoalSetup(false);
            setShowRoadmap(true);
          }}
          onClose={() => setShowGoalSetup(false)}
        />
      )}

      {showRoadmap && stats.goal && roadmap && (
        <RoadmapModal
          goal={stats.goal}
          plan={roadmap}
          onStudy={(topic) => {
            setShowRoadmap(false);
            handleStartStudy(topic);
          }}
          onEdit={() => {
            setShowRoadmap(false);
            setShowGoalSetup(true);
          }}
          onRemove={() => {
            setStats(StorageService.setGoal(null));
            setShowRoadmap(false);
          }}
          onClose={() => setShowRoadmap(false)}
        />
      )}

      {practiceTopic && (
        <PracticeModal topic={practiceTopic} isPro={isPro} preferredGame={preferredGame ?? undefined} onPlay={handlePlayPractice} onClose={() => setPracticeTopic(null)} />
      )}

      {showSettings && (
        <SettingsModal
          stats={stats}
          onStatsUpdate={setStats}
          onOpenBackup={() => setShowBackup(true)}
          onOpenCustomVocab={() => setShowCustomVocab(true)}
          onClose={() => setShowSettings(false)}
          initialSection={settingsSection}
          auth={auth}
          accountLocked={!isOwner}
          syncStatus={cloud.status}
          lastSyncedAt={cloud.lastSyncedAt}
          onSyncNow={cloud.syncNow}
          entitlement={entitlement}
          onOpenPaywall={() => setPaywall('manual')}
        />
      )}

      {authEnabled && showLeaderboard && (
        <LeaderboardModal
          game={leaderboardGame}
          stats={stats}
          signedIn={auth.status === 'signedIn'}
          onSignIn={() => {
            setShowLeaderboard(false);
            setShowAccount(true);
          }}
          onClose={() => setShowLeaderboard(false)}
        />
      )}

      {proEnabled && paywall && (
        <PaywallModal reason={paywall} entitlement={entitlement} isPro={isPro} onClose={() => setPaywall(null)} />
      )}

      {showStats && <StatsModal stats={stats} topics={allTopics} onClose={() => setShowStats(false)} />}

      {/* Data Backup Modal */}
      {showBackup && (
        <DataBackupModal
          onImported={loadPersistedData}
          onStatsUpdate={setStats}
          onClose={() => setShowBackup(false)}
        />
      )}

      {/* Custom Vocab Import Modal */}
      {showCustomVocab && (
        <CustomVocabModal
          onAddCustomTopic={handleAddCustomTopic}
          onClose={() => setShowCustomVocab(false)}
        />
      )}

      {/* Zero-Login Viral Challenge Landing Modal */}
      {profilesLoaded && pendingChallenge && (
        <ChallengeLandingModal
          challenge={pendingChallenge}
          defaultNickname={activeProfile?.name || 'Bé của bạn'}
          onAccept={handleAcceptChallenge}
          onExplore={handleExploreFromChallenge}
        />
      )}

      {/* Parent-Gated Microsoft Store Review Modal */}
      {showParentReview && !onboarding && !inGame && !showKids && !pendingChallenge && (
        <ParentReviewModal
          milestoneLabel={reviewMilestoneLabel}
          onClose={() => setShowParentReview(false)}
        />
      )}
    </>
  );
}
