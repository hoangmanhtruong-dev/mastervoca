'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './bossLeaderboard.css';
import type { VocabWord, UserStats } from '@/types/vocab';
import { StorageService } from '@/services/storageService';
import { soundService } from '@/services/soundService';
import { seededRng, shuffle } from '@/lib/core/rng';
import { buildWeeklyLeaderboard } from '@/lib/games/weeklyBossArena';
import {
  WeeklyBossService,
  type BossServiceResult,
  type RemoteLeaderboardEntry,
  type WeeklyBossLeaderboardResponse,
} from '@/services/weeklyBossService';

export const LEADERBOARD_POLL_MS = 45_000;
export const LEADERBOARD_SWR_MS = 15_000;

type AvatarKey = 'may' | 'linhchi' | 'kai' | 'you';

export interface FamilyLeaderboardEntry {
  rank: number;
  profileId: string;
  name: string;
  avatar: string;
  score: number;
  wins: number;
  bossId: string;
  isCurrentProfile: boolean;
}

export interface BossLeaderboardPanelProps {
  weekKey: string;
  weekNum: number;
  words: readonly VocabWord[];
  userBestRanked: number;
  onRecordRankedScore: (score: number) => void;
  onResetRankedScore: () => void;
  onStatsUpdate: (stats: UserStats) => void;
  /** Bật chế độ BXH thật từ Supabase (Đợt 3 & 4) */
  isOnlineMode?: boolean;
  /** True khi người dùng đang đứng ở tab BXH (dùng để kiểm soát polling 45s) */
  isVisibleTab?: boolean;
  /** Mở trận Ranked 8 câu thật thay vì Thử thách nhanh 3 câu cục bộ */
  onStartRankedRun?: () => void;
  /** Tăng giá trị này sau finish_boss_run để ép làm mới BXH ngay lập tức */
  refreshTrigger?: number;
  /** BXH Gia đình / Nhiều hồ sơ trên cùng 1 máy */
  familyEntries?: FamilyLeaderboardEntry[];
  /** Inject hàm lấy BXH trong test */
  fetchLeaderboard?: (
    weekKey: 'current' | 'previous',
    limit?: number,
    offset?: number
  ) => Promise<BossServiceResult<WeeklyBossLeaderboardResponse>>;
}

interface QuickQuizItem {
  wordId: string;
  word: string;
  ipa: string;
  pos: string;
  options: string[];
  correctIndex: number;
}

interface DisplayLeaderboardRow {
  key: string;
  rank: number;
  name: string;
  score: number;
  isUser: boolean;
}

const PixelAvatar: React.FC<{ kind: AvatarKey; className?: string }> = ({ kind, className = 'h-10 w-10' }) => {
  if (kind === 'may') {
    return (
      <svg viewBox="0 0 12 12" shapeRendering="crispEdges" className={className} aria-hidden="true">
        <rect width="12" height="12" fill="#261812" />
        <rect x="4" y="1" width="4" height="2" fill="#6b4fc4" />
        <rect x="2" y="3" width="8" height="1" fill="#ffd573" />
        <rect x="3" y="4" width="6" height="4" fill="#f7cfa6" />
        <rect x="4" y="5" width="1" height="1" fill="#120a07" />
        <rect x="7" y="5" width="1" height="1" fill="#120a07" />
        <rect x="2" y="8" width="8" height="4" fill="#51399e" />
        <rect x="5" y="8" width="2" height="3" fill="#ffd573" />
      </svg>
    );
  }
  if (kind === 'linhchi') {
    return (
      <svg viewBox="0 0 12 12" shapeRendering="crispEdges" className={className} aria-hidden="true">
        <rect width="12" height="12" fill="#261812" />
        <rect x="2" y="1" width="8" height="3" fill="#c95d47" />
        <rect x="2" y="4" width="1" height="5" fill="#c95d47" />
        <rect x="9" y="4" width="1" height="5" fill="#c95d47" />
        <rect x="3" y="4" width="6" height="4" fill="#f7cfa6" />
        <rect x="4" y="5" width="1" height="1" fill="#120a07" />
        <rect x="7" y="5" width="1" height="1" fill="#120a07" />
        <rect x="3" y="8" width="6" height="4" fill="#3b7a57" />
        <rect x="4" y="8" width="4" height="1" fill="#d9e3e8" />
      </svg>
    );
  }
  if (kind === 'kai') {
    return (
      <svg viewBox="0 0 12 12" shapeRendering="crispEdges" className={className} aria-hidden="true">
        <rect width="12" height="12" fill="#261812" />
        <rect x="3" y="1" width="6" height="3" fill="#3a4c6e" />
        <rect x="3" y="4" width="6" height="4" fill="#eab88e" />
        <rect x="4" y="5" width="1" height="1" fill="#120a07" />
        <rect x="7" y="5" width="1" height="1" fill="#120a07" />
        <rect x="2" y="8" width="8" height="4" fill="#8f4b2c" />
        <rect x="2" y="10" width="8" height="1" fill="#d98e3b" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 12 12" shapeRendering="crispEdges" className={className} aria-hidden="true">
      <rect width="12" height="12" fill="#382319" />
      <rect x="3" y="1" width="6" height="2" fill="#ffd573" />
      <rect x="2" y="3" width="8" height="1" fill="#f2a84b" />
      <rect x="3" y="4" width="6" height="4" fill="#f7cfa6" />
      <rect x="4" y="5" width="1" height="1" fill="#120a07" />
      <rect x="7" y="5" width="1" height="1" fill="#120a07" />
      <rect x="2" y="8" width="8" height="4" fill="#b84233" />
      <rect x="5" y="8" width="2" height="4" fill="#ffd573" />
    </svg>
  );
};

const PixelCrown: React.FC<{ className?: string }> = ({ className = 'h-6 w-7' }) => (
  <svg viewBox="0 0 12 10" shapeRendering="crispEdges" className={className} aria-hidden="true">
    <rect x="1" y="3" width="2" height="5" fill="#ffd573" />
    <rect x="5" y="1" width="2" height="7" fill="#ffd573" />
    <rect x="9" y="3" width="2" height="5" fill="#ffd573" />
    <rect x="1" y="5" width="10" height="4" fill="#f2a84b" />
    <rect x="2" y="7" width="8" height="1" fill="#e85642" />
  </svg>
);

const PixelMedal: React.FC<{ rank: number }> = ({ rank }) => {
  if (rank === 1) return <PixelCrown className="h-4 w-5 shrink-0" />;
  const fill = rank === 2 ? '#d9e3e8' : '#d48854';
  const rim = rank === 2 ? '#6b85a8' : '#8c4a27';
  return (
    <svg viewBox="0 0 12 12" shapeRendering="crispEdges" className="h-4 w-4 shrink-0" aria-hidden="true">
      <rect x="4" y="1" width="4" height="3" fill={rim} />
      <rect x="3" y="4" width="6" height="6" fill={fill} />
      <rect x="5" y="6" width="2" height="2" fill="#ffffff" />
    </svg>
  );
};

const WallTorch: React.FC = () => (
  <svg viewBox="0 0 10 20" shapeRendering="crispEdges" className="h-16 w-8" aria-hidden="true">
    <g className="px-torch-flicker">
      <rect x="4" y="1" width="2" height="3" fill="#ffd573" />
      <rect x="3" y="3" width="4" height="4" fill="#f2a84b" />
      <rect x="2" y="5" width="6" height="3" fill="#e85642" />
    </g>
    <rect x="2" y="8" width="6" height="2" fill="#6b4532" />
    <rect x="4" y="10" width="2" height="9" fill="#4e3224" />
    <rect x="3" y="12" width="4" height="2" fill="#d98e3b" />
  </svg>
);

function avatarForName(name: string, isUser: boolean): AvatarKey {
  if (isUser) return 'you';
  if (name.includes('Mây')) return 'may';
  if (name.includes('Linh')) return 'linhchi';
  const code = name.charCodeAt(0) || 0;
  if (code % 3 === 0) return 'may';
  if (code % 3 === 1) return 'linhchi';
  return 'kai';
}

export const BossLeaderboardPanel: React.FC<BossLeaderboardPanelProps> = ({
  weekKey,
  weekNum,
  words,
  userBestRanked,
  onRecordRankedScore,
  onResetRankedScore,
  onStatsUpdate,
  isOnlineMode = false,
  isVisibleTab = true,
  onStartRankedRun,
  refreshTrigger = 0,
  familyEntries,
  fetchLeaderboard,
}) => {
  const [weekTab, setWeekTab] = useState<'current' | 'previous' | 'family'>('current');
  const [showQuiz, setShowQuiz] = useState(false);
  const [quizItems, setQuizItems] = useState<QuickQuizItem[]>([]);
  const [qIdx, setQIdx] = useState(0);
  const [sessionPts, setSessionPts] = useState(0);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [quizDone, setQuizDone] = useState(false);

  // Remote leaderboard state (Đợt 3 & 4)
  const [remoteCache, setRemoteCache] = useState<
    Partial<Record<'current' | 'previous', { data: WeeklyBossLeaderboardResponse; fetchedAt: number }>>
  >({});
  const [remoteLoading, setRemoteLoading] = useState(false);
  const [remoteError, setRemoteError] = useState<string | null>(null);
  const cacheRef = useRef(remoteCache);
  useEffect(() => {
    cacheRef.current = remoteCache;
  }, [remoteCache]);

  const loader = useCallback(
    (tab: 'current' | 'previous') =>
      fetchLeaderboard ? fetchLeaderboard(tab, 50, 0) : WeeklyBossService.getLeaderboard(tab, 50, 0),
    [fetchLeaderboard]
  );

  const loadRemote = useCallback(
    async (tab: 'current' | 'previous', force = false) => {
      if (!isOnlineMode) return;
      const cached = cacheRef.current[tab];
      if (!force && cached && Date.now() - cached.fetchedAt < LEADERBOARD_SWR_MS) {
        return;
      }
      setRemoteLoading(true);
      try {
        const res = await loader(tab);
        if (res.ok && res.data) {
          setRemoteCache((prev) => ({
            ...prev,
            [tab]: { data: res.data!, fetchedAt: Date.now() },
          }));
          setRemoteError(null);
        } else {
          setRemoteError(res.error ?? 'unknown');
        }
      } catch {
        setRemoteError('offline');
      } finally {
        setRemoteLoading(false);
      }
    },
    [isOnlineMode, loader]
  );

  // Tải lần đầu / khi đổi tab Tuần này <-> Tuần trước / khi có refreshTrigger mới
  useEffect(() => {
    if (!isOnlineMode || !isVisibleTab || weekTab === 'family') return;
    const force = refreshTrigger > 0;
    const cached = cacheRef.current[weekTab];
    if (!force && cached && Date.now() - cached.fetchedAt < LEADERBOARD_SWR_MS) {
      return;
    }
    let cancelled = false;
    void loader(weekTab)
      .then((res) => {
        if (cancelled) return;
        if (res.ok && res.data) {
          setRemoteCache((prev) => ({
            ...prev,
            [weekTab]: { data: res.data!, fetchedAt: Date.now() },
          }));
          setRemoteError(null);
        } else {
          setRemoteError(res.error ?? 'unknown');
        }
      })
      .catch(() => {
        if (!cancelled) setRemoteError('offline');
      });
    return () => {
      cancelled = true;
    };
  }, [isOnlineMode, isVisibleTab, weekTab, refreshTrigger, loader]);

  // Polling 45s CHỈ khi đang online, ở tab BXH (isVisibleTab) & tab trình duyệt đang hiện (!document.hidden)
  useEffect(() => {
    if (!isOnlineMode || !isVisibleTab || weekTab === 'family') return;
    const intervalId = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      void loadRemote(weekTab, true);
    }, LEADERBOARD_POLL_MS);

    return () => {
      clearInterval(intervalId);
    };
  }, [isOnlineMode, isVisibleTab, weekTab, loadRemote]);

  const remoteData = isOnlineMode && weekTab !== 'family' ? remoteCache[weekTab]?.data ?? null : null;
  const usingRemote = Boolean(isOnlineMode && remoteData && !remoteError);

  const rows: DisplayLeaderboardRow[] = useMemo(() => {
    if (usingRemote && remoteData) {
      return remoteData.entries.map((entry, idx) => ({
        key: `${entry.user_id ?? entry.display_name}-${entry.rank}-${idx}`,
        rank: entry.rank,
        name: entry.display_name,
        score: entry.best_score,
        isUser: Boolean(entry.is_me),
      }));
    }
    if (weekTab === 'previous') {
      const prev = [
        { name: 'Linh Chi', score: 740, isUser: false },
        { name: 'Mây', score: 690, isUser: false },
        { name: 'Bạn', score: 620, isUser: true },
        { name: 'Kai', score: 580, isUser: false },
      ];
      return prev.map((r, i) => ({ ...r, rank: i + 1, key: `prev-${r.name}-${i + 1}` }));
    }
    return buildWeeklyLeaderboard(weekKey, 'current', userBestRanked, 'Bạn').map((r, i) => ({
      key: `local-${r.name}-${r.rank}-${i}`,
      rank: r.rank,
      name: r.name,
      score: r.score,
      isUser: r.isUser,
    }));
  }, [usingRemote, remoteData, weekKey, weekTab, userBestRanked]);

  // Ghim hạng cá nhân nếu người chơi nằm ngoài Top 50 trên BXH thật
  const pinnedMe: RemoteLeaderboardEntry | null = useMemo(() => {
    if (!usingRemote || !remoteData?.me) return null;
    const alreadyInTop = remoteData.entries.some(
      (e) => e.is_me || (remoteData.me?.user_id && e.user_id === remoteData.me.user_id)
    );
    return alreadyInTop ? null : remoteData.me;
  }, [usingRemote, remoteData]);

  const topScore = Math.max(
    700,
    ...rows.map((r) => r.score),
    pinnedMe ? pinnedMe.best_score : 0
  );
  const podium = [rows[1], rows[0], rows[2]].filter(Boolean);

  const familyList = useMemo(() => familyEntries ?? [], [familyEntries]);
  const familyTopScore = Math.max(700, ...familyList.map((e) => e.score));
  const familyPodium = [familyList[1], familyList[0], familyList[2]].filter(Boolean);

  // Mở Thử thách xếp hạng nhanh 3 câu lấy từ kho từ vựng thật MasterVoca (chế độ local/offline)
  const openQuickChallenge = () => {
    setWeekTab('current');
    const rng = seededRng(`bxh-sprint:${Date.now()}`);
    const preferred = words.filter((w) => w.band === '3.5-5.0');
    const pool = preferred.length >= 6 ? preferred : words;
    const picked = shuffle([...pool], rng).slice(0, 3);
    const items: QuickQuizItem[] = picked.map((w) => {
      const distractors = shuffle(
        words.filter((o) => o.id !== w.id && o.vietnamese !== w.vietnamese),
        rng
      )
        .slice(0, 3)
        .map((o) => o.vietnamese);
      const opts = shuffle([w.vietnamese, ...distractors], rng);
      return {
        wordId: w.id,
        word: w.word,
        ipa: w.ipa ?? '',
        pos: w.partOfSpeech ?? 'word',
        options: opts,
        correctIndex: opts.indexOf(w.vietnamese),
      };
    });
    if (items.length === 0) return;
    setQuizItems(items);
    setQIdx(0);
    setSessionPts(0);
    setFeedback(null);
    setQuizDone(false);
    setShowQuiz(true);
  };

  const handlePlayRankedClick = () => {
    if (isOnlineMode && onStartRankedRun) {
      onStartRankedRun();
      return;
    }
    openQuickChallenge();
  };

  const answerQuick = (optIdx: number) => {
    if (feedback) return;
    const cur = quizItems[qIdx];
    if (!cur) return;
    const ok = optIdx === cur.correctIndex;
    const delta = ok ? 250 : 80;
    const nextPts = sessionPts + delta;
    setSessionPts(nextPts);

    if (ok) {
      soundService.playHitSound(qIdx + 1);
      setFeedback({ ok: true, msg: 'Chính xác! +250 điểm' });
      onStatsUpdate(StorageService.recordWordSuccess(cur.wordId, qIdx + 1));
    } else {
      soundService.playErrorSound();
      setFeedback({ ok: false, msg: `Chưa đúng (+80 điểm nỗ lực) · Đáp án: ${cur.options[cur.correctIndex]}` });
      onStatsUpdate(StorageService.recordWordError(cur.wordId));
    }

    setTimeout(() => {
      if (qIdx + 1 >= quizItems.length) {
        setQuizDone(true);
        soundService.playVictorySound();
        onRecordRankedScore(nextPts);
      } else {
        setQIdx((i) => i + 1);
        setFeedback(null);
      }
    }, 850);
  };

  return (
    <div data-testid="tavern-leaderboard" className="tavern-wrap mx-auto max-w-[920px] px-4 py-6 sm:px-8 sm:py-8">
      {/* Tàn lửa bay */}
      <span className="px-ember bottom-8 left-[14%]" style={{ animationDelay: '0s' }} />
      <span className="px-ember bottom-12 left-[28%]" style={{ animationDelay: '1.1s' }} />
      <span className="px-ember bottom-10 right-[22%]" style={{ animationDelay: '0.6s' }} />
      <span className="px-ember bottom-6 right-[12%]" style={{ animationDelay: '1.9s' }} />

      {/* Header với lửa trại & kiếm 2 bên */}
      <div className="relative z-10 flex items-center justify-center gap-6">
        <div className="hidden lg:flex">
          <WallTorch />
        </div>
        <div className="text-center">
          <p className="inline-flex items-center gap-2 font-mono text-xs font-extrabold uppercase tracking-[0.16em] text-[#ffd573]">
            <span>🔥</span>
            THUNG LŨNG TRO TÀN · TUẦN {weekNum}
          </p>
          <h2 className="px-title-shadow mt-1 text-3xl font-black tracking-tight text-[#fff2d6] sm:text-4xl">
            ⚔ Bảng xếp hạng ⚔
          </h2>
        </div>
        <div className="hidden lg:flex">
          <WallTorch />
        </div>
      </div>

      {/* Bảng gỗ Guild có 4 đinh tán đồng */}
      <section className="px-board relative z-10 mt-6 p-5 sm:p-6">
        <span className="px-rivet left-2.5 top-2.5" aria-hidden="true" />
        <span className="px-rivet right-2.5 top-2.5" aria-hidden="true" />
        <span className="px-rivet bottom-2.5 left-2.5" aria-hidden="true" />
        <span className="px-rivet bottom-2.5 right-2.5" aria-hidden="true" />

        {/* Tab Tuần này / Tuần trước / Gia đình + Đặt lại (ẩn khi online) / Làm mới */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              data-testid="bxh-tab-current"
              onClick={() => setWeekTab('current')}
              className={`px-4 py-2 text-xs sm:text-sm ${weekTab === 'current' ? 'px-btn-gold' : 'px-btn'}`}
            >
              Tuần này
            </button>
            <button
              type="button"
              data-testid="bxh-tab-previous"
              onClick={() => setWeekTab('previous')}
              className={`px-4 py-2 text-xs sm:text-sm ${weekTab === 'previous' ? 'px-btn-gold' : 'px-btn'}`}
            >
              Tuần trước
            </button>
            {familyEntries !== undefined && (
              <button
                type="button"
                data-testid="bxh-tab-family"
                onClick={() => setWeekTab('family')}
                className={`px-4 py-2 text-xs sm:text-sm ${weekTab === 'family' ? 'px-btn-gold' : 'px-btn'}`}
              >
                Gia đình / Máy này
              </button>
            )}
          </div>

          {!isOnlineMode && weekTab === 'current' && userBestRanked > 0 && (
            <button
              type="button"
              data-testid="bxh-reset-score"
              onClick={onResetRankedScore}
              className="px-btn px-3 py-1.5 text-xs text-[#c9b095]"
            >
              Đặt lại điểm
            </button>
          )}

          {isOnlineMode && weekTab !== 'family' && (
            <button
              type="button"
              data-testid="bxh-refresh"
              disabled={remoteLoading}
              onClick={() => void loadRemote(weekTab, true)}
              className="px-btn px-3 py-1.5 text-xs text-[#c9b095]"
            >
              {remoteLoading ? 'Đang tải…' : 'Làm mới'}
            </button>
          )}
        </div>

        {/* Thanh mô tả lõm */}
        <div
          data-testid="bxh-status-banner"
          className="px-inset mt-4 flex items-center justify-between gap-2.5 px-3.5 py-2.5 text-xs font-bold text-[#c9b095]"
        >
          <div className="flex items-center gap-2.5">
            <span aria-hidden="true">{weekTab === 'family' ? '👨‍👩‍👧‍👦' : '🛡️'}</span>
            {weekTab === 'family' ? (
              <span>
                BXH Gia đình / Máy này · Điểm cao nhất tuần của các hồ sơ trên cùng thiết bị, bằng điểm đồng hạng.
              </span>
            ) : usingRemote && remoteData ? (
              <span>
                Bảng xếp hạng thật ({remoteData.week_key}) · Điểm cao nhất, bằng điểm đồng hạng ·{' '}
                {remoteData.total_players} người chơi.
              </span>
            ) : isOnlineMode && remoteError ? (
              <span>Bảng mẫu (ngoại tuyến) · Chưa tải được BXH máy chủ, đang hiển thị bản tạm.</span>
            ) : (
              <span>Bảng mẫu (ngoại tuyến) · Hạng B1 · Điểm cao nhất, bằng điểm đồng hạng.</span>
            )}
          </div>
        </div>

        {weekTab === 'family' ? (
          <>
            {/* Podium Gia đình Top 3 */}
            {familyPodium.length > 0 && (
              <div className="mt-6 grid grid-cols-3 items-end gap-2.5 text-center sm:gap-4" data-testid="bxh-podium">
                {familyPodium.map((entry, idx) => {
                  const isFirst = idx === 1 || (familyPodium.length === 1 && idx === 0);
                  const isSecond = familyPodium.length > 1 && idx === 0;
                  const pedestalStyle = isFirst
                    ? 'h-20 bg-gradient-to-b from-[#f2a84b] to-[#b86824] text-[#1b100b]'
                    : isSecond
                    ? 'h-14 bg-gradient-to-b from-[#9aa7b8] to-[#5e6a7a] text-[#120a07]'
                    : 'h-11 bg-gradient-to-b from-[#b87144] to-[#6e3d20] text-[#fff2d6]';

                  return (
                    <div key={`fam-pod-${entry.profileId}-${idx}`} className="flex flex-col items-center">
                      {isFirst && (
                        <div className="px-crown-bob mb-1">
                          <PixelCrown />
                        </div>
                      )}
                      <div
                        className={`flex items-center justify-center border-[3px] bg-[#261812] ${
                          isFirst
                            ? 'h-14 w-14 border-[#ffd573] text-2xl sm:h-16 sm:w-16 sm:text-3xl'
                            : 'h-12 w-12 border-[#120a07] text-xl sm:h-14 sm:w-14 sm:text-2xl'
                        }`}
                      >
                        <span aria-hidden="true">{entry.avatar || '👤'}</span>
                      </div>
                      <p className="mt-1.5 max-w-full truncate text-xs font-extrabold sm:text-sm">
                        {entry.name}
                      </p>
                      <p className="font-mono text-xs font-black text-[#ffd573] tabular-nums">
                        {entry.score}
                      </p>
                      <div
                        className={`mt-1.5 flex w-full items-center justify-center border-[3px] border-[#120a07] font-mono text-base font-black ${pedestalStyle}`}
                      >
                        #{entry.rank}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Danh sách xếp hạng Gia đình / Máy này */}
            <div className="mt-5 space-y-2" data-testid="bxh-list">
              {familyList.length === 0 ? (
                <div className="px-inset p-4 text-center text-xs font-semibold text-[#c9b095]">
                  Chưa có hồ sơ nào ghi điểm Trùm trên máy này trong tuần. Hãy hoàn thành 1 lượt đấu để mở bảng!
                </div>
              ) : (
                familyList.map((entry) => {
                  const pct = Math.min(100, Math.round((entry.score / familyTopScore) * 100));
                  const rowBg = entry.isCurrentProfile
                    ? 'bg-[#4e3224] border-[#ffd573]'
                    : entry.rank === 1
                    ? 'bg-[#3d291b] border-[#b86824]'
                    : 'bg-[#261812] border-[#120a07]';

                  return (
                    <div
                      key={`fam-${entry.profileId}`}
                      data-current-profile={entry.isCurrentProfile ? 'true' : 'false'}
                      className={`flex items-center gap-3 border-2 px-3 py-2.5 ${rowBg}`}
                    >
                      <div className="flex w-7 items-center justify-center">
                        {entry.isCurrentProfile ? (
                          <span className="px-cursor-blink font-mono text-sm font-black text-[#ffd573]">▶</span>
                        ) : (
                          <PixelMedal rank={entry.rank} />
                        )}
                      </div>

                      <span className="w-8 font-mono text-xs font-black text-[#ffd573]">#{entry.rank}</span>

                      <div className="flex h-9 w-9 shrink-0 items-center justify-center border-2 border-[#120a07] bg-[#1b120e] text-lg">
                        <span aria-hidden="true">{entry.avatar || '👤'}</span>
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-sm font-extrabold text-[#fff2d6]">{entry.name}</span>
                          {entry.isCurrentProfile && (
                            <span className="bg-[#ffd573] px-1.5 py-0.5 text-[10px] font-black uppercase text-[#1b100b]">
                              Hồ sơ hiện tại
                            </span>
                          )}
                          <span className="font-mono text-[11px] font-bold text-[#c9b095]">
                            🏆 {entry.wins} trận thắng
                          </span>
                        </div>
                        <div className="mt-1.5 h-2.5 w-full border border-[#120a07] bg-[#150c08]">
                          <div
                            className="h-full transition-all"
                            style={{
                              width: `${pct}%`,
                              background: entry.isCurrentProfile
                                ? '#ffd573'
                                : entry.rank === 1
                                ? '#f2a84b'
                                : '#9a7b61',
                            }}
                          />
                        </div>
                      </div>

                      <span className="font-mono text-sm font-black text-[#fff2d6] tabular-nums">
                        {entry.score}
                      </span>
                    </div>
                  );
                })
              )}
            </div>

            {/* Nhắc nhẹ thêm thành viên nếu mới có <= 1 hồ sơ */}
            {familyList.length <= 1 && (
              <div
                data-testid="bxh-family-hint"
                className="px-inset mt-4 flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-semibold text-[#ffe599]"
              >
                <span aria-hidden="true">💡</span>
                <span>
                  {familyList.length === 1
                    ? 'Hiện mới có 1 hồ sơ tham gia trên máy này. Bạn có thể thêm hồ sơ thành viên trong phần Hồ sơ để cùng thi đua!'
                    : 'Bạn có thể thêm nhiều hồ sơ thành viên trong phần Hồ sơ để cả nhà cùng thi đua trên cùng máy!'}
                </span>
              </div>
            )}
          </>
        ) : (
          <>
            {/* Podium Top 3 (#2 Trái · #1 Giữa · #3 Phải) */}
            {podium.length > 0 && (
              <div className="mt-6 grid grid-cols-3 items-end gap-2.5 text-center sm:gap-4" data-testid="bxh-podium">
                {podium.map((entry, idx) => {
                  const isFirst = idx === 1 || (podium.length === 1 && idx === 0);
                  const isSecond = podium.length > 1 && idx === 0;
                  const pedestalStyle = isFirst
                    ? 'h-20 bg-gradient-to-b from-[#f2a84b] to-[#b86824] text-[#1b100b]'
                    : isSecond
                    ? 'h-14 bg-gradient-to-b from-[#9aa7b8] to-[#5e6a7a] text-[#120a07]'
                    : 'h-11 bg-gradient-to-b from-[#b87144] to-[#6e3d20] text-[#fff2d6]';

                  return (
                    <div key={`${entry.key}-pod-${idx}`} className="flex flex-col items-center">
                      {isFirst && (
                        <div className="px-crown-bob mb-1">
                          <PixelCrown />
                        </div>
                      )}
                      <div
                        className={`border-[3px] p-0.5 ${
                          isFirst ? 'border-[#ffd573]' : 'border-[#120a07]'
                        }`}
                      >
                        <PixelAvatar
                          kind={avatarForName(entry.name, entry.isUser)}
                          className={isFirst ? 'h-12 w-12 sm:h-14 sm:w-14' : 'h-10 w-10 sm:h-12 sm:w-12'}
                        />
                      </div>
                      <p className="mt-1.5 max-w-full truncate text-xs font-extrabold sm:text-sm">
                        {entry.name}
                      </p>
                      <p className="font-mono text-xs font-black text-[#ffd573] tabular-nums">
                        {entry.score}
                      </p>
                      <div
                        className={`mt-1.5 flex w-full items-center justify-center border-[3px] border-[#120a07] font-mono text-base font-black ${pedestalStyle}`}
                      >
                        #{entry.rank}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Danh sách xếp hạng đầy đủ */}
            <div className="mt-5 space-y-2" data-testid="bxh-list">
              {rows.length === 0 ? (
                <div className="px-inset p-4 text-center text-xs font-semibold text-[#c9b095]">
                  Chưa có người chơi nào ghi điểm trong tuần này. Hãy là người đầu tiên!
                </div>
              ) : (
                rows.map((entry) => {
                  const pct = Math.min(100, Math.round((entry.score / topScore) * 100));
                  const rowBg = entry.isUser
                    ? 'bg-[#4e3224] border-[#ffd573]'
                    : entry.rank === 1
                    ? 'bg-[#3d291b] border-[#b86824]'
                    : 'bg-[#261812] border-[#120a07]';

                  return (
                    <div
                      key={entry.key}
                      className={`flex items-center gap-3 border-2 px-3 py-2.5 ${rowBg}`}
                    >
                      <div className="flex w-7 items-center justify-center">
                        {entry.isUser ? (
                          <span className="px-cursor-blink font-mono text-sm font-black text-[#ffd573]">▶</span>
                        ) : (
                          <PixelMedal rank={entry.rank} />
                        )}
                      </div>

                      <span className="w-8 font-mono text-xs font-black text-[#ffd573]">#{entry.rank}</span>

                      <div className="hidden border-2 border-[#120a07] sm:block">
                        <PixelAvatar kind={avatarForName(entry.name, entry.isUser)} className="h-8 w-8" />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-sm font-extrabold text-[#fff2d6]">{entry.name}</span>
                          {entry.isUser && (
                            <span className="bg-[#ffd573] px-1.5 py-0.5 text-[10px] font-black uppercase text-[#1b100b]">
                              Lượt của bạn
                            </span>
                          )}
                        </div>
                        <div className="mt-1.5 h-2.5 w-full border border-[#120a07] bg-[#150c08]">
                          <div
                            className="h-full transition-all"
                            style={{
                              width: `${pct}%`,
                              background: entry.isUser ? '#ffd573' : entry.rank === 1 ? '#f2a84b' : '#9a7b61',
                            }}
                          />
                        </div>
                      </div>

                      <span className="font-mono text-sm font-black text-[#fff2d6] tabular-nums">
                        {entry.score}
                      </span>
                    </div>
                  );
                })
              )}
            </div>

            {/* Ghim thanh "Hạng của bạn" nếu nằm ngoài Top 50 */}
            {pinnedMe && (
              <div
                data-testid="bxh-pinned-me"
                className="mt-4 flex items-center gap-3 border-2 border-[#ffd573] bg-[#4e3224] px-3 py-2.5"
              >
                <span className="px-cursor-blink font-mono text-sm font-black text-[#ffd573]">▶</span>
                <span className="w-10 font-mono text-xs font-black text-[#ffd573]">#{pinnedMe.rank}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-sm font-extrabold text-[#fff2d6]">
                      {pinnedMe.display_name}
                    </span>
                    <span className="bg-[#ffd573] px-1.5 py-0.5 text-[10px] font-black uppercase text-[#1b100b]">
                      Hạng của bạn
                    </span>
                  </div>
                </div>
                <span className="font-mono text-sm font-black text-[#fff2d6] tabular-nums">
                  {pinnedMe.best_score}
                </span>
              </div>
            )}
          </>
        )}

        {/* Thanh hành động cuối bảng */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t-2 border-[#4e3224] pt-4">
          <button
            type="button"
            data-testid="bxh-play-ranked"
            onClick={handlePlayRankedClick}
            className="px-btn-gold inline-flex items-center gap-2 px-5 py-3 text-sm"
          >
            <span>▶</span>
            Chơi lượt xếp hạng
          </button>
          <p className="text-xs font-semibold text-[#c9b095]">
            {isOnlineMode && onStartRankedRun
              ? 'Đấu trận xếp hạng 8 câu chấm điểm trực tiếp trên máy chủ!'
              : 'Thử thách nhanh 3 câu từ vựng thật để ghi điểm lên bảng!'}
          </p>
        </div>
      </section>

      {/* Modal Thử thách xếp hạng nhanh 3 câu (chế độ local/offline) */}
      {showQuiz && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-[#120a07]/80 p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-label="Thử thách xếp hạng nhanh"
            data-testid="bxh-challenge-modal"
            className="px-board relative w-full max-w-lg p-6 text-[#fff2d6]"
          >
            <span className="px-rivet left-2 top-2" aria-hidden="true" />
            <span className="px-rivet right-2 top-2" aria-hidden="true" />
            <span className="px-rivet bottom-2 left-2" aria-hidden="true" />
            <span className="px-rivet bottom-2 right-2" aria-hidden="true" />

            <div className="flex items-center justify-between gap-2">
              <p className="font-mono text-xs font-black uppercase text-[#ffd573]">
                THỬ THÁCH XẾP HẠNG · {quizDone ? 'HOÀN TẤT' : `CÂU ${qIdx + 1} / ${quizItems.length}`}
              </p>
              <button
                type="button"
                onClick={() => setShowQuiz(false)}
                aria-label="Đóng thử thách"
                className="px-btn px-2.5 py-1 font-mono text-xs"
              >
                X
              </button>
            </div>

            {quizDone ? (
              <div className="mt-5 text-center" data-testid="bxh-challenge-result">
                <p className="font-mono text-sm font-black text-[#ffd573]">HOÀN THÀNH LƯỢT ĐẤU!</p>
                <p className="mt-2 font-mono text-4xl font-black text-[#fff2d6] tabular-nums">
                  +{sessionPts}
                </p>
                <p className="mt-2 text-sm text-[#c9b095]">
                  Điểm cao nhất của bạn đã được cập nhật lên bảng xếp hạng tuần này.
                </p>
                <button
                  type="button"
                  data-testid="bxh-view-rank"
                  onClick={() => setShowQuiz(false)}
                  className="px-btn-gold mt-5 px-6 py-3 text-sm"
                >
                  Xem thứ hạng mới
                </button>
              </div>
            ) : quizItems[qIdx] ? (
              <div className="mt-4">
                <div className="px-inset p-4 text-center">
                  <p className="font-mono text-2xl font-black text-[#ffd573]">
                    {quizItems[qIdx].word}
                  </p>
                  <p className="mt-1 text-xs font-semibold text-[#c9b095]">
                    ({quizItems[qIdx].pos}) {quizItems[qIdx].ipa}
                  </p>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-2.5">
                  {quizItems[qIdx].options.map((opt, idx) => (
                    <button
                      key={idx}
                      type="button"
                      data-testid={`bxh-opt-${idx}`}
                      disabled={Boolean(feedback)}
                      onClick={() => answerQuick(idx)}
                      className="px-btn flex items-center gap-3 px-4 py-3 text-left text-sm"
                    >
                      <span className="font-mono text-xs text-[#ffd573]">
                        {String.fromCharCode(65 + idx)}.
                      </span>
                      <span>{opt}</span>
                    </button>
                  ))}
                </div>

                {feedback && (
                  <p
                    role="status"
                    className={`mt-3 text-center text-sm font-extrabold ${
                      feedback.ok ? 'text-[#ffd573]' : 'text-[#e85642]'
                    }`}
                  >
                    {feedback.msg}
                  </p>
                )}
              </div>
            ) : null}
          </section>
        </div>
      )}
    </div>
  );
};
