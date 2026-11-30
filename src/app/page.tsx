'use client';

import React, { Suspense, useState, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { LevelBand, Topic, VocabWord, UserStats, StudyMode, RoundResult } from '@/types/vocab';
import { VOCABULARY_TOPICS } from '@/data/vocabData';
import { StorageService } from '@/services/storageService';
import { fadingWordIds } from '@/lib/memory';
import { EXAM_TOPICS } from '@/data/exam';
import { ExamWorkspace } from '@/components/ExamWorkspace';
import { ExamRoom, type ExamStart } from '@/components/examroom/ExamRoom';
import { ExamRunner } from '@/components/examroom/ExamRunner';
import { VSTEP_BAND_SCORE } from '@/lib/exam/progress';
import { SkillsHub } from '@/components/skills/SkillsHub';
import { addRound, countsTowardLimit } from '@/lib/exam/access';
import { examOfGoal, targetText } from '@/lib/exam/target';
import { MemoryReportModal } from '@/components/MemoryReportModal';
import { DictionaryPalette } from '@/components/DictionaryPalette';
import { LeagueModal } from '@/components/LeagueModal';
import { ShareCardModal } from '@/components/ShareCardModal';
import { ShopPage } from '@/components/shop/ShopPage';
import { applyAccent, applyScene } from '@/lib/accent';
import { shopItem } from '@/config/shop';
import { soundService } from '@/services/soundService';
import { useKeySound } from '@/hooks/useKeySound';
import { registerStoreProvider } from '@/services/storeService';
import { MiniWidget } from '@/components/MiniWidget';
import { clipboardQuery } from '@/lib/miniQuiz';
import { isDesktop, readClipboardOnce, registerHotkey, showMainWindow } from '@/services/desktopService';
import { XpFly } from '@/components/XpFly';
import { useLeague } from '@/hooks/useLeague';
import { useReminders } from '@/hooks/useReminders';
import { buildRoadmap } from '@/lib/roadmap';
import { GoalSetupModal } from '@/components/roadmap/GoalSetupModal';
import { buildGoal, SKIP_ANSWERS } from '@/lib/onboarding';
import { RoadmapModal } from '@/components/roadmap/RoadmapModal';
import { Onboarding, type OnboardingResult } from '@/components/onboarding/Onboarding';
import { FREE_RESCUE_PER_DAY } from '@/config/pricing';
import { AppShell } from '@/components/AppShell';
import { LearnWorkspace } from '@/components/LearnWorkspace';
import { FlashcardScreen } from '@/components/FlashcardScreen';
import { GameLauncher } from '@/components/GameLauncher';
import type { AppView } from '@/components/ViewTabs';
import { BottomNav } from '@/components/BottomNav';
import { SettingsModal, type SettingsSection } from '@/components/SettingsModal';
import { KidsMode } from '@/components/kids/KidsMode';
import { Dashboard, type DashboardProps } from '@/components/Dashboard';
import { PracticeModal } from '@/components/PracticeModal';
import { suggestGameOfDay, suggestNext } from '@/lib/suggest';
import { watchSystemTheme } from '@/lib/theme';
import { DEFAULT_SPEECH_RATE } from '@/lib/prefs';
import { DEFAULT_GAME, GAMES, getGame } from '@/games/registry';
import type { GameDefinition, GameId } from '@/games/types';
import { StatsModal } from '@/components/StatsModal';
import { PaywallModal, PaywallReason } from '@/components/PaywallModal';
import { LeaderboardModal } from '@/components/LeaderboardModal';
import { useAuth } from '@/hooks/useAuth';
import type { AuthState } from '@/services/authService';
import { addProfile, getActiveProfileId, getProfiles, OWNER_ID, removeProfile, setActiveProfile, setProfileAvatar, worldDefaults, type Profile } from '@/lib/profiles';
import { ProfileModal } from '@/components/profile/ProfileModal';
import { useCloudSync } from '@/hooks/useCloudSync';
import { getSupabase, isBackendConfigured } from '@/lib/supabase';
import { SyncService } from '@/services/syncService';
import { createSupabaseTransport } from '@/services/supabaseTransport';
import { useEntitlement } from '@/hooks/useEntitlement';
import { EntitlementService } from '@/services/entitlementService';
import { useLocale } from '@/i18n/LocaleProvider';
import { ResultScreen } from '@/components/ResultScreen';
import { NotebookWorkspace, type DrillMode } from '@/components/NotebookWorkspace';
import { hardWordsOf } from '@/lib/notebook';
import { DataBackupModal } from '@/components/DataBackupModal';
import { CustomVocabModal } from '@/components/CustomVocabModal';

/** Hồ sơ của trẻ luôn là khách: không đăng nhập, không đồng bộ, không bảng xếp hạng */
const GUEST_AUTH: AuthState = { status: 'guest' };

export default function Home() {
  const { t } = useLocale();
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
    setSettingsSection(section);
    setShowSettings(true);
  };
  const setShowAccount = (open: boolean) => (open ? openSettings('account') : setShowSettings(false));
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

  // Nạp dữ liệu từ LocalStorage sau hydration (chỉ khả dụng ở client)
  const loadPersistedData = React.useCallback(() => {
    const loaded = StorageService.getStats();
    setStats(loaded);
    soundService.setSoundEnabled(loaded.soundEnabled);
    setCustomTopics(StorageService.getCustomTopics());
    setProfiles(getProfiles());
    setActiveProfileId(getActiveProfileId());
    setProfilesLoaded(true);
    setIslandEpoch((n) => n + 1);
  }, []);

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
    void registerStoreProvider((p) => EntitlementService.registerPurchaseProvider(p)).then((ok) => {
      if (ok) void EntitlementService.restorePurchases();
    });
  }, []);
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
  const leagueAllowed = isBackendConfigured && isOwner && (!activeProfile || activeProfile.world === 'warrior');
  const leagueApi = useLeague(leagueAllowed && authReal.status === 'signedIn' ? authReal.userId : undefined, stats.xp - (stats.boostXp ?? 0));
  useReminders(stats, isPro, !activeProfile || activeProfile.world === 'warrior', (key, vars) => t(key, vars));

  const inGameRef = React.useRef(false);
  // Đang làm đề ở Phòng thi: toàn màn hình như khi chơi
  const [examRun, setExamRun] = useState<ExamStart | null>(null);

  // Giọng đọc, tốc độ đọc và giảm chuyển động theo Cài đặt
  useEffect(() => {
    soundService.setVoicePrefs(stats.voiceAccent ?? 'en-US', stats.speechRate ?? DEFAULT_SPEECH_RATE);
    document.documentElement.dataset.reduceMotion = stats.reduceMotion ? 'true' : 'false';
  }, [stats.voiceAccent, stats.speechRate, stats.reduceMotion]);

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
  const isModalOpen = showPreStudy || showBackup || showCustomVocab || showStats || showProfiles || showReport || showDict || showLeagueTable || showShare || showGoalSetup || showRoadmap || paywall !== null || showLeaderboard || showSettings || practiceTopic !== null;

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
  const poolTopics = useMemo(() => [...allTopics, ...EXAM_TOPICS], [allTopics]);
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
    setStats(StorageService.recordGamePlay(game));
    setActiveGame(game);
    setActiveWords(Number.isFinite(remaining) ? words.slice(0, remaining) : words);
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

  // Gợi ý "học gì tiếp" và game của ngày cho trang Học
  const suggestion = useMemo(
    () => suggestNext({ topics: allTopics, band: selectedBand, completedWordIds: stats.completedWordIds, dueCount: dueWords.length, lockedTopicIds }),
    [allTopics, selectedBand, stats.completedWordIds, dueWords.length, lockedTopicIds]
  );
  const gameOfDay = useMemo(() => suggestGameOfDay(GAMES, isPro, StorageService.getToday()), [isPro]);

  // Lộ trình theo mục tiêu (tính lại từ tiến độ thật)
  const roadmap = useMemo(
    () => (stats.goal ? buildRoadmap(poolTopics, stats.goal, stats.completedWordIds, StorageService.getToday(), lockedTopicIds) : null),
    [stats.goal, poolTopics, stats.completedWordIds, lockedTopicIds]
  );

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
    const pool = learned.length >= 10 ? learned : all.filter((w) => w.band === selectedBand);
    if (pool.length === 0) return;
    setCurrentTopic(null);
    if (game.access === 'pro' && !isPro) {
      setPaywall('endless');
      return;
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
    if (auth.status === 'signedIn' && auth.userId) {
      const sb = getSupabase();
      const ranked = result.rankedGame ?? (result.endless ? 'endless' : undefined);
      if (sb && ranked && (result.score ?? 0) > 0) {
        void SyncService.submitScore(createSupabaseTransport(sb, auth.userId), ranked, result.score ?? 0);
      }
      void cloud.syncNow();
    }
    setVictoryResult(result);
    setStudyMode('summary');
  };

  // Thoát về trang chính
  const handleGoHome = () => {
    setStudyMode('browse');
    setCurrentTopic(null);
    setVictoryResult(null);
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
    const p = addProfile({ name: r.name, world: r.world });
    if (!p) return;
    setActiveProfile(p.id);
    loadPersistedData();
    handleGoHome();
    setView('dashboard');
    if (r.world === 'kid') {
      if (r.kidsLimit) setStats(StorageService.setKidsDailyLimit(r.kidsLimit));
      setShowKids(true);
      return;
    }
    if (!r.goal) return;
    const saved = StorageService.setGoal(r.goal);
    setStats(saved);
    if (r.placementTest) {
      // Thoát đề hoặc làm xong thì về Phòng thi
      setView('exam');
      setExamRun(r.placementTest);
      return;
    }
    // Vào học ngay bài đầu tiên của lộ trình
    const first = buildRoadmap(poolTopics, r.goal, saved.completedWordIds, StorageService.getToday(), lockedTopicIds).nextTopic;
    if (first) handleStartStudy(first);
  };
  const handleSkipOnboarding = () => {
    const p = addProfile({ name: t('Tôi'), world: 'warrior' });
    if (!p) return;
    setActiveProfile(p.id);
    loadPersistedData();
    const goal = buildGoal(SKIP_ANSWERS, StorageService.getToday());
    if (goal) setStats(StorageService.setGoal(goal));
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
    const bandTopics = currentTopic.exam ? EXAM_TOPICS.filter((t) => t.exam === currentTopic.exam) : allTopics.filter((t) => t.band === currentTopic.band);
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
  const [examHistory, setExamHistory] = useState(0);
  // Người dùng mới hoàn toàn (chưa có hồ sơ, chưa có tiến độ) đi qua onboarding; người cũ chưa có hồ sơ vẫn thấy lời mời ở Tổng quan
  const onboarding = profilesLoaded && profiles.length === 0 && stats.xp === 0 && stats.completedWordIds.length === 0 && !showKids;
  useEffect(() => {
    inGameRef.current = inGame || showKids || onboarding || !!examRun;
  });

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
    onShare: activeProfile?.world === 'kid' ? undefined : () => setShowShare(true),
    onOpenShop: () => handleChangeView('shop'),
    onBuyShield: () => {
      const s = StorageService.buyShield(isPro);
      if (s) setStats(s);
    },
    onOpenReport: () => (isPro ? setShowReport(true) : setPaywall('report')),
    onSetGoal: () => setShowGoalSetup(true),
    onOpenRoadmap: () => setShowRoadmap(true),
    onOpenExamRoom: activeProfile?.world === 'kid' ? undefined : () => handleChangeView('exam'),
    onStudyTopic: (topic) => handleStartStudy(topic),
    onPlayGameOfDay: () => {
      if (!gameOfDay) return;
      if (gameOfDay.access === 'pro' && !isPro) return setPaywall('game');
      if (suggestion && (suggestion.kind === 'continue' || suggestion.kind === 'start')) handlePractice(suggestion.topic);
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
    profileName: profiles.find((p) => p.id === activeProfileId)?.name,
    showWelcome: profilesLoaded && profiles.length === 0,
    onOpenProfiles: () => setShowProfiles(true),
    onOpenLeaderboard: isBackendConfigured && isOwner ? () => { setLeaderboardGame('endless'); setShowLeaderboard(true); } : undefined,
  };

  return (
    <>
      {onboarding ? (
        <Onboarding topics={poolTopics} lockedTopicIds={lockedTopicIds} onFinish={handleOnboarded} onSkip={handleSkipOnboarding} />
      ) : showKids ? (
        <KidsMode stats={stats} onStatsUpdate={setStats} onExit={() => setShowKids(false)} />
      ) : examRun ? (
        <ExamRunner
          key={`${examRun.entry.path}-${examRun.mode}-${examRun.partId ?? ''}-${examRun.resume ? 'resume' : 'new'}`}
          {...examRun}
          onBegin={() => {
            if (countsTowardLimit(examRun.paper, examRun.partId, isPro)) addRound();
          }}
          onExit={() => setExamRun(null)}
          onSaved={() => setExamHistory((n) => n + 1)}
          onStatsUpdate={setStats}
        />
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
        <FlashcardScreen topic={currentTopic} stats={stats} onStatsUpdate={setStats} familyPool={allWords} onStartShooting={handleStartShootingFromPreStudy} onClose={() => setShowPreStudy(false)} />
      ) : studyMode === 'summary' && victoryResult ? (
        // Kết quả sau ván: một trang lưới widget (không phải hộp thoại)
        <ResultScreen
          result={victoryResult}
          stats={stats}
          gameName={t(getGame(activeGame).nameKey)}
          totalWords={activeWords.length}
          limitReached={!isPro && remaining <= 0}
          onOpenLeaderboard={isBackendConfigured && isOwner ? () => { setLeaderboardGame(victoryResult?.rankedGame ?? 'endless'); handleGoHome(); setShowLeaderboard(true); } : undefined}
          signInHint={isBackendConfigured && isOwner && auth.status === 'guest'}
          onSignIn={() => { handleGoHome(); setShowAccount(true); }}
          onUpgrade={() => setPaywall('daily')}
          onNextRound={handleNextRound}
          onReplay={handleReplay}
          onGoHome={handleGoHome}
          onOtherGame={() => { setVictoryResult(null); handleChangeView('games'); }}
        />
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
        >
          {view === 'shop' ? (
            <ShopPage
              stats={stats}
              avatar={activeProfile?.avatar ?? null}
              profileName={activeProfile?.name ?? ''}
              isPro={isPro}
              onStatsUpdate={setStats}
              onOpenPack={() => handleChangeView('exam')}
              onEquipAvatar={(emoji) => {
                if (setProfileAvatar(activeProfileId, emoji)) setProfiles(getProfiles());
              }}
            />
          ) : view === 'notebook' ? (
            <NotebookWorkspace words={allWords} stats={stats} isPro={isPro} onStatsUpdate={setStats} onStartDrill={handleDrill} />
          ) : view === 'exam' ? (
            <ExamRoom
              isPro={isPro}
              onStart={setExamRun}
              onUpgrade={() => setPaywall('manual')}
              refreshKey={examHistory}
              initialExam={examOfGoal(stats.goal) ?? 'toeic'}
              target={(() => {
                const exam = examOfGoal(stats.goal);
                const text = stats.goal ? targetText(stats.goal, t) : null;
                const value = exam === 'toeic' ? stats.goal?.targetScore : stats.goal?.targetLevel ? VSTEP_BAND_SCORE[stats.goal.targetLevel] : undefined;
                return exam && text ? { exam, text, value } : undefined;
              })()}
              vocab={
                <ExamWorkspace
                  topics={EXAM_TOPICS}
                  completedWordIds={stats.completedWordIds}
                  lockedTopicIds={lockedTopicIds}
                  isPro={isPro}
                  onStartStudy={handleStartStudy}
                  onPractice={handlePractice}
                  onLockedClick={() => setPaywall('topic')}
                  onUpgrade={() => setPaywall('manual')}
                  onStatsUpdate={setStats}
                />
              }
            />
          ) : view === 'skills' ? (
            <SkillsHub words={allWords} />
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
              onStartStudy={handleStartStudy}
              onPractice={handlePractice}
              onLockedClick={() => setPaywall('topic')}
              preferredGameName={preferredGame ? t(getGame(preferredGame).nameKey) : undefined}
              onClearPreferred={() => setPreferredGame(null)}
            />
          )}
        </AppShell>
      )}

      {!onboarding && !examRun && !inGame && !showKids && !showPreStudy && !(studyMode === 'summary' && victoryResult) && (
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

      {showLeagueTable && <LeagueModal league={leagueApi.league} status={leagueApi.status} onRefresh={() => void leagueApi.refresh()} onClose={() => setShowLeagueTable(false)} />}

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
          onUpgrade={() => setPaywall('profiles')}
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

      {showLeaderboard && (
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

      {paywall && (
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
    </>
  );
}
