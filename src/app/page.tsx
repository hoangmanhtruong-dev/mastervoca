'use client';

import React, { Suspense, useState, useEffect, useMemo } from 'react';
import { LevelBand, Topic, VocabWord, UserStats, StudyMode, RoundResult } from '@/types/vocab';
import { VOCABULARY_TOPICS } from '@/data/vocabData';
import { StorageService } from '@/services/storageService';
import { soundService } from '@/services/soundService';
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
  const [showStats, setShowStats] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [settingsSection, setSettingsSection] = useState<SettingsSection>('appearance');
  const openSettings = (section: SettingsSection) => {
    setSettingsSection(section);
    setShowSettings(true);
  };
  const setShowAccount = (open: boolean) => (open ? openSettings('account') : setShowSettings(false));
  const [showKids, setShowKids] = useState(false);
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
    setIslandEpoch((n) => n + 1);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- đồng bộ từ localStorage (external system) sau hydration
    loadPersistedData();
  }, [loadPersistedData]);

  // Tài khoản + đồng bộ đám mây (tuỳ chọn; app dùng đầy đủ khi không đăng nhập)
  const auth = useAuth();
  const cloud = useCloudSync(auth, loadPersistedData);

  const inGameRef = React.useRef(false);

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
  const isModalOpen = showPreStudy || showBackup || showCustomVocab || showStats || paywall !== null || showLeaderboard || showSettings || practiceTopic !== null;

  // Tổng hợp topics hệ thống + topics người dùng tự thêm
  const allTopics = useMemo(() => {
    return [...VOCABULARY_TOPICS, ...customTopics];
  }, [customTopics]);
  const allWords = useMemo(() => allTopics.flatMap((tp) => tp.words), [allTopics]);
  // Số từ trong Sổ tay: một nguồn duy nhất cho huy hiệu thanh trái, thanh dưới, Tổng quan và trang Sổ tay
  const hardCount = useMemo(() => hardWordsOf(allWords, stats).length, [allWords, stats]);

  // Giới hạn gói Free: chủ đề bị khoá và số từ còn lại hôm nay
  const lockedTopicIds = useMemo(() => EntitlementService.getLockedTopicIds(allTopics, isPro), [allTopics, isPro]);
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
  const dueWords = useMemo(() => StorageService.getDueWords(stats, allTopics), [stats, allTopics]);

  // Gợi ý "học gì tiếp" và game của ngày cho trang Học
  const suggestion = useMemo(
    () => suggestNext({ topics: allTopics, band: selectedBand, completedWordIds: stats.completedWordIds, dueCount: dueWords.length, lockedTopicIds }),
    [allTopics, selectedBand, stats.completedWordIds, dueWords.length, lockedTopicIds]
  );
  const gameOfDay = useMemo(() => suggestGameOfDay(GAMES, isPro, StorageService.getToday()), [isPro]);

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
  useEffect(() => {
    inGameRef.current = inGame || showKids;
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
    onOpenLeaderboard: isBackendConfigured ? () => { setLeaderboardGame('endless'); setShowLeaderboard(true); } : undefined,
  };

  return (
    <>
      {showKids ? (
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
        <FlashcardScreen topic={currentTopic} stats={stats} onStatsUpdate={setStats} familyPool={allWords} onStartShooting={handleStartShootingFromPreStudy} onClose={() => setShowPreStudy(false)} />
      ) : studyMode === 'summary' && victoryResult ? (
        // Kết quả sau ván: một trang lưới widget (không phải hộp thoại)
        <ResultScreen
          result={victoryResult}
          stats={stats}
          gameName={t(getGame(activeGame).nameKey)}
          totalWords={activeWords.length}
          limitReached={!isPro && remaining <= 0}
          onOpenLeaderboard={isBackendConfigured ? () => { setLeaderboardGame(victoryResult?.rankedGame ?? 'endless'); handleGoHome(); setShowLeaderboard(true); } : undefined}
          signInHint={isBackendConfigured && auth.status === 'guest'}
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
          onOpenStats={() => setShowStats(true)}
          onOpenSettings={() => openSettings('appearance')}
          onOpenPaywall={() => setPaywall('manual')}
          onOpenAccount={() => setShowAccount(true)}
          onOpenKids={() => setShowKids(true)}
          islandEpoch={islandEpoch}
          onContinueToday={handleContinueToday}
        >
          {view === 'notebook' ? (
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
              onStartStudy={handleStartStudy}
              onPractice={handlePractice}
              onLockedClick={() => setPaywall('topic')}
              preferredGameName={preferredGame ? t(getGame(preferredGame).nameKey) : undefined}
              onClearPreferred={() => setPreferredGame(null)}
            />
          )}
        </AppShell>
      )}

      {!inGame && !showKids && !showPreStudy && !(studyMode === 'summary' && victoryResult) && (
        <BottomNav
          view={view}
          onChangeView={handleChangeView}
          onOpenSettings={() => openSettings('appearance')}
          onOpenKids={() => setShowKids(true)}
          hardWordCount={hardCount}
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
