'use client';

import React, { useMemo, useState } from 'react';
import type { LevelBand, Topic, UserStats, VocabWord } from '@/types/vocab';
import type { GameDefinition } from '@/games/types';
import type { HomeRecommendation, Suggestion } from '@/lib/learning/suggest';
import { DAILY_BONUS_XP, StorageService } from '@/services/storageService';
import { soundService } from '@/services/soundService';
import { useLocale } from '@/i18n/LocaleProvider';
import { ACCURACY_MIN_KEYS, ACCURACY_TARGET } from '@/lib/dashboard/dashboardStats';
import { buildDashboardModel } from '@/lib/dashboard/dashboardModel';
import { BAND_COLOR, BAND_LABEL } from '@/config/bandColors';
import { FREE_DAILY_WORDS, FREE_RESCUE_PER_DAY, SHIELD_COST_XP } from '@/config/pricing';
import { TIER_NAMES, type LeagueData, zoneOf } from '@/services/leagueService';
import { TierBadge } from '@/components/modals/LeagueModal';
import { Mascot } from '@/components/widgets/Mascot';
import { fadingWordIds, forecastRemembered, memorySnapshot, rescueMinutes } from '@/lib/learning/memory';
import { buildRoadmap } from '@/lib/learning/roadmap';
import { EntitlementService } from '@/services/entitlementService';
import { isAuthFeatureEnabled, isProFeatureEnabled } from '@/config/features';
import { shopItem } from '@/config/shop';
import { goalTitleKey } from '@/components/roadmap/GoalSetupModal';
import { QuickGameGrid4, WeeklyBossBanner } from '@/components/three/QuickPracticeShowcase';
import { SrsDistributionChart, type SrsBucket } from '@/components/study/SrsDistributionChart';
import { Bar, CountUp, Widget, WidgetLabel } from '@/components/widgets/primitives';
import { useInstallPrompt } from '@/hooks/useInstallPrompt';
import { buildStoreUrl } from '@/config/site';
import { ArrowRight, BarChart3, BookMarked, Brain, Check, Clock, Download, Flame, Lock, Map, Play, Plus, RotateCcw, Share2, Shield, Sparkles, Target, Trophy, Volume2, X } from 'lucide-react';

export interface DashboardProps {
  stats: UserStats;
  topics: Topic[];
  isPro: boolean;
  remaining: number;
  dueCount: number;
  suggestion: Suggestion;
  /** Chủ đề học tiếp thống nhất giữa thẻ chính và Buổi học hôm nay */
  recommendedTopic?: HomeRecommendation['topic'];
  /** Cấp độ đang chọn (dùng làm dự phòng khi chưa có mục tiêu/lộ trình) */
  selectedBand?: LevelBand;
  gameOfDay?: GameDefinition;
  onStatsUpdate: (stats: UserStats) => void;
  onStudySuggestion: () => void;
  onReview: () => void;
  /** Bắt đầu phiên "Ôn 3 phút" (các từ sắp quên) */
  onRescue?: () => void;
  /** Mở báo cáo trí nhớ tuần (Pro; Free sẽ thấy hộp nâng cấp) */
  onOpenReport?: () => void;
  /** Mở hộp đặt / đổi mục tiêu học */
  onSetGoal?: () => void;
  /** Mở lộ trình theo tuần */
  onOpenRoadmap?: () => void;
  /** Học chủ đề nên học tiếp của lộ trình */
  onStudyTopic?: (topic: Topic) => void;
  onPlayGameOfDay: () => void;
  onOpenNotebook: () => void;
  onOpenStats: () => void;
  /** Mở hộp nạp từ riêng */
  onOpenCustomVocab: () => void;
  onOpenGame: (game: GameDefinition) => void;
  onOpenBand: (band: LevelBand) => void;
  onBrowseLevels: () => void;
  /** Mở trang Chơi (danh sách đủ các chế độ) */
  onOpenGames: () => void;
  onUpgrade: () => void;
  onOpenLeaderboard?: () => void;
  /** Tên hồ sơ đang học (hiện trong lời chào) */
  profileName?: string;
  /** Giải đấu tuần: 'off' (không có máy chủ / hồ sơ trẻ), 'signin' (chưa đăng nhập), 'ready' */
  leagueMode?: 'off' | 'signin' | 'ready';
  league?: LeagueData | null;
  onOpenLeague?: () => void;
  onSignIn?: () => void;
  /** Mua khiên giữ chuỗi bằng XP */
  onBuyShield?: () => void;
  /** Mở cửa hàng vật phẩm trang trí */
  onOpenShop?: () => void;
  /** Mở thẻ khoe thành tích (không có cho hồ sơ Bé học) */
  onShare?: () => void;
  /** Chưa có hồ sơ nào: mời tạo hồ sơ (chọn tên, độ tuổi) */
  showWelcome?: boolean;
  onOpenProfiles?: () => void;
}

const POS: Record<VocabWord['partOfSpeech'], string> = { noun: 'n.', verb: 'v.', adjective: 'adj.', adverb: 'adv.', phrase: 'phr.' };
const DAY_KEYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

const linkBtn = 'rounded-full px-1 text-[13px] font-semibold text-accent transition hover:underline';
const ghostPill = 'inline-flex h-10 items-center justify-center gap-1.5 rounded-full px-4 text-[13px] font-semibold transition active:scale-95';

const WEB_STORE_BANNER_KEY = 'mv_web_store_banner_v1';
const WEB_STORE_BANNER_COOLDOWN_MS = 14 * 24 * 60 * 60 * 1000;

function isWebStoreBannerDismissed(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.localStorage.getItem(WEB_STORE_BANNER_KEY);
    if (!raw) return false;
    const ts = Number(raw);
    return Number.isFinite(ts) && Date.now() - ts < WEB_STORE_BANNER_COOLDOWN_MS;
  } catch {
    return false;
  }
}

/** Trang Home: 2 vùng đầu trang (bài học kế tiếp + mục tiêu/chuỗi ngày), Buổi học hôm nay, rồi thống kê có dữ liệu & Chơi nhanh */
export const Dashboard: React.FC<DashboardProps> = (props) => {
  const {
    stats,
    topics,
    isPro,
    remaining,
    dueCount,
    suggestion,
    recommendedTopic,
    selectedBand,
    gameOfDay,
    onStatsUpdate,
    onStudySuggestion,
    onReview,
    onRescue,
    onOpenReport,
    onSetGoal,
    onOpenRoadmap,
    onStudyTopic,
    onPlayGameOfDay,
    onOpenNotebook,
    onOpenStats,
    onOpenCustomVocab,
    onOpenGame,
    onOpenBand,
    onBrowseLevels,
    onOpenGames,
    onUpgrade,
    onOpenLeaderboard,
    profileName,
    showWelcome,
    onOpenProfiles,
    leagueMode = 'off',
    league,
    onOpenLeague,
    onSignIn,
    onBuyShield,
    onShare,
    onOpenShop,
  } = props;
  const { t, locale, meaning } = useLocale();
  const proEnabled = isProFeatureEnabled();
  const authEnabled = isAuthFeatureEnabled();
  const m = buildDashboardModel(stats, topics, dueCount);
  const [hardIdx, setHardIdx] = useState(0);
  const { isWindowsWeb } = useInstallPrompt();
  const [storeBannerDismissed, setStoreBannerDismissed] = useState<boolean>(() => isWebStoreBannerDismissed());
  const showWindowsStoreBanner = isWindowsWeb && !storeBannerDismissed;

  const handleDismissStoreBanner = () => {
    try {
      window.localStorage.setItem(WEB_STORE_BANNER_KEY, String(Date.now()));
    } catch {
      // bỏ qua khi storage bị khoá
    }
    setStoreBannerDismissed(true);
  };

  // Trí nhớ: số từ thực sự còn nhớ, từ sắp quên cần cứu
  const mem = memorySnapshot(stats.srs, m.today);
  const rescueCount = fadingWordIds(stats.srs, m.today).length;
  const rescueLeft = isPro ? Infinity : Math.max(0, FREE_RESCUE_PER_DAY - StorageService.getRescueToday(stats));
  const forecast7 = forecastRemembered(stats.srs, m.today, 7);

  // Lộ trình theo mục tiêu (nếu người học đã đặt mục tiêu)
  const plan = stats.goal ? buildRoadmap(topics, stats.goal, stats.completedWordIds, m.today, EntitlementService.getLockedTopicIds(topics, isPro)) : undefined;
  const minutesToday = Math.floor((stats.history?.[m.today]?.ms ?? 0) / 60000);

  // Chủ đề học tiếp dùng để xác định cấp độ hiện tại
  const nextTopic: HomeRecommendation['topic'] =
    recommendedTopic !== undefined
      ? recommendedTopic
      : suggestion && (suggestion.kind === 'continue' || suggestion.kind === 'start')
      ? { kind: suggestion.kind, topic: suggestion.topic, done: suggestion.kind === 'continue' ? suggestion.done : 0, total: suggestion.total }
      : null;

  const dateLabel = new Date(`${m.today}T12:00:00`).toLocaleDateString(locale === 'en' ? 'en-US' : 'vi-VN', { weekday: 'long', day: 'numeric', month: 'long' });

  // Thẻ chính (bên trái): 1 nút nổi bật duy nhất, nhãn mô tả đúng hành động từ dữ liệu thật
  let eyebrow: string;
  let title: string;
  let subtitle: string | null = null;
  let lessonProgress: { done: number; total: number } | null = null;
  let primary: { label: string; onClick: () => void };

  if (!suggestion) {
    eyebrow = m.goalReached ? t('Học thêm tự chọn') : t('Hôm nay');
    title = t('Bạn đã học hết các chủ đề đang mở!');
    subtitle = t('Hãy chơi game để giữ từ trong trí nhớ, hoặc chọn một cấp độ khác.');
    primary = { label: t('Xem các cấp độ'), onClick: onBrowseLevels };
  } else if (suggestion.kind === 'review') {
    eyebrow = t('Ôn tập ngắt quãng');
    title = t('{n} từ đến hạn ôn hôm nay', { n: suggestion.count });
    subtitle = t('Ôn đúng hạn giúp giữ từ lâu hơn trong trí nhớ.');
    primary = { label: t('Ôn {n} từ đến hạn', { n: suggestion.count }), onClick: onReview };
  } else if (suggestion.kind === 'continue') {
    eyebrow = m.goalReached ? t('Học thêm tự chọn') : t('Bài đang học dở');
    title = suggestion.topic.title;
    subtitle = suggestion.topic.titleVi;
    lessonProgress = { done: suggestion.done, total: suggestion.total };
    primary = { label: t('Tiếp tục bài đang học'), onClick: onStudyTopic ? () => onStudyTopic(suggestion.topic) : onStudySuggestion };
  } else {
    eyebrow = m.goalReached ? t('Học thêm tự chọn') : plan ? t('Bài tiếp theo trong lộ trình') : t('Bắt đầu chủ đề mới');
    title = suggestion.topic.title;
    subtitle = suggestion.topic.titleVi;
    lessonProgress = { done: 0, total: suggestion.total };
    primary = {
      label: m.learned === 0 ? t('Học {n} từ đầu tiên', { n: suggestion.total }) : t('Bắt đầu học ({n} từ)', { n: suggestion.total }),
      onClick: onStudyTopic ? () => onStudyTopic(suggestion.topic) : onStudySuggestion,
    };
  }

  // Từ khó: một thẻ mỗi lần, lật qua từng từ
  const hard = m.hardWords;
  const hi = hard.length ? Math.min(hardIdx, hard.length - 1) : 0;
  const hw = hard[hi];
  const hwWrong = hw ? stats.srs?.[hw.id]?.wrong ?? 0 : 0;

  const accQuest = m.quests.find((q) => q.id === 'accuracy')!;
  const allDone = m.goalReached && m.reviewState !== 'due' && accQuest.done;
  const titleItem = shopItem(stats.equipped?.title);
  const dayNum = (ymd: string) => ymd.slice(8);
  const goalPct = m.goal ? Math.min(100, Math.round((m.kills / m.goal) * 100)) : 0;
  const extraWords = Math.max(0, m.kills - m.goal);

  // Cấp độ hiện tại cho thẻ tóm tắt gọn (danh sách đầy đủ 4 cấp độ nằm ở trang Học)
  const currentBandId: LevelBand = nextTopic?.topic.band ?? stats.goal?.start ?? selectedBand ?? '0-3.0';
  const currentBand = m.bands.find((b) => b.band.id === currentBandId) ?? m.bands[0];

  // Biểu đồ 7 ngày chỉ hiện khi có dữ liệu học trong tuần
  const showWeek = m.weekTotal > 0;

  // Toàn bộ từ cho biểu đồ phân bổ SRS (khử trùng theo id)
  const srsWords = useMemo(() => {
    const seen = new Set<string>();
    const out: VocabWord[] = [];
    for (const tp of topics) {
      for (const w of tp.words) {
        if (!seen.has(w.id)) {
          seen.add(w.id);
          out.push(w);
        }
      }
    }
    return out;
  }, [topics]);

  const handleSelectSrsBucket = (bucket: SrsBucket) => {
    if (bucket === 'unseen') {
      onBrowseLevels();
    } else {
      onOpenNotebook();
    }
  };

  return (
    <div className="space-y-4">
      {/* 1. Header Greeting nổi bật */}
      <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1 pt-1">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-[26px] font-extrabold leading-[1.12] tracking-[-0.03em] text-ink sm:text-[32px]">
              {profileName ? `${t('Chào {name}', { name: profileName })} 👋` : `${t('Chào mừng trở lại')} 👋`}
            </h1>
            {profileName && titleItem && (
              <span className="inline-flex items-center gap-1 rounded-full border border-line/70 bg-soft px-2.5 py-0.5 text-[12px] font-bold text-ink">
                <span aria-hidden>{titleItem.emoji}</span>
                {t(titleItem.nameKey)}
              </span>
            )}
          </div>
          <p className="mt-0.5 text-[13px] font-semibold capitalize text-muted">{dateLabel}</p>
        </div>
      </header>

      {showWelcome && onOpenProfiles && (
        <div data-testid="welcome-card" className="flex flex-wrap items-center justify-between gap-3 rounded-[26px] bg-surface p-4">
          <div className="min-w-0">
            <p className="text-[15px] font-extrabold tracking-[-0.01em]">{t('Tạo hồ sơ học tập')}</p>
            <p className="mt-0.5 text-[13px] font-medium text-muted">{t('Cho mình biết tên và độ tuổi để chọn đúng cách học. Bố mẹ và con có thể dùng chung một máy.')}</p>
          </div>
          <button type="button" data-testid="welcome-start" onClick={onOpenProfiles} className={`${ghostPill} h-11 bg-[var(--pill-on-bg)] px-5 text-[14px] font-bold text-[var(--pill-on-fg)]`}>
            {t('Bắt đầu')}
            <ArrowRight aria-hidden className="h-4 w-4" />
          </button>
        </div>
      )}

      {showWindowsStoreBanner && (
        <aside
          role="region"
          aria-label={locale === 'en' ? 'Download MasterVoca for Windows' : 'Tải MasterVoca cho Windows'}
          data-testid="windows-store-web-banner"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[22px] border border-line bg-surface px-4 py-3 text-ink shadow-sm"
        >
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#2B5CFF]/15 text-[#2B5CFF]">
              <Download aria-hidden className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[14px] font-extrabold">
                {locale === 'en' ? 'Get the Official Windows App' : 'Tải bản MasterVoca cho Windows'}
              </p>
              <p className="text-[12px] font-medium text-muted">
                {locale === 'en'
                  ? '100% Free • Smooth offline desktop mode on Microsoft Store.'
                  : '100% Miễn phí • Chạy Offline mượt hơn, không quảng cáo trên Microsoft Store.'}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <a
              href={buildStoreUrl('web_dashboard_banner')}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="windows-store-banner-link"
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#2B5CFF] px-4 text-[13px] font-bold text-white shadow-sm transition hover:brightness-110 active:scale-95"
            >
              <Download aria-hidden className="h-3.5 w-3.5" />
              <span>Microsoft Store</span>
            </a>
            <button
              type="button"
              onClick={handleDismissStoreBanner}
              aria-label={t('Đóng')}
              data-testid="windows-store-banner-dismiss"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-soft text-muted transition hover:text-ink active:scale-95"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </aside>
      )}

      {/* 2. Thanh "Nhịp học hôm nay" siêu gọn — 1 hàng ngang 3 ô (Mục tiêu · Chuỗi ngày · Buổi học hôm nay) */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {/* Ô 1: Mục tiêu hôm nay */}
        <Widget className="flex flex-col justify-between !p-3.5" i={0} label={t('Mục tiêu hôm nay')} testId="w-today">
          <div>
            <div className="flex items-center justify-between gap-1.5">
              <WidgetLabel>{t('Mục tiêu hôm nay')}</WidgetLabel>
              {m.goalExceeded && (
                <span data-testid="goal-exceeded" className="inline-block rounded-full bg-ok/15 px-2 py-0.5 text-[10px] font-bold text-ok">
                  {t('Vượt +{n} từ', { n: extraWords })}
                </span>
              )}
            </div>
            <p className="mt-1.5 text-[18px] font-extrabold leading-tight tracking-[-0.03em] tabular-nums" data-testid="daily-goal-text">
              {t('Đã học {done}/{goal} từ', { done: m.kills, goal: m.goal })}
            </p>
            <Bar pct={goalPct} color={m.goalReached ? 'var(--ok)' : 'var(--accent)'} i={0} className="mt-2" label={t('Mục tiêu hôm nay')} />
          </div>
          <div className="mt-2 space-y-1">
            <p
              className={`text-[11px] font-semibold ${m.claimed ? 'text-ok' : 'text-muted'}`}
              data-testid="reward"
              data-state={m.claimed ? (allDone ? 'all' : 'claimed') : 'pending'}
            >
              {m.claimed ? t('Đã nhận +{xp} XP', { xp: DAILY_BONUS_XP }) : t('+{xp} XP khi đủ {goal} từ', { xp: DAILY_BONUS_XP, goal: m.goal })}
            </p>
            {proEnabled && !isPro && (
              <div className="flex flex-wrap items-center justify-between gap-1 border-t border-line pt-1 text-[10.5px] font-medium text-muted" data-testid="free-quota">
                <span>{t('Gói miễn phí: còn {n}/{max} từ hôm nay', { n: remaining, max: FREE_DAILY_WORDS })}</span>
                <button type="button" onClick={onUpgrade} className={linkBtn}>
                  {t('Nâng cấp')}
                </button>
              </div>
            )}
          </div>
        </Widget>

        {/* Ô 2: Chuỗi ngày (vàng) */}
        <Widget tone="yellow" className="flex flex-col justify-between !p-3.5" i={1} label={t('Chuỗi ngày')} testId="w-streak">
          <div>
            <div className="flex items-center justify-between gap-1">
              <WidgetLabel>{t('Chuỗi ngày')}</WidgetLabel>
              <span className="flex items-center gap-1">
                {onShare && (
                  <button
                    type="button"
                    data-testid="share-open"
                    onClick={onShare}
                    aria-label={t('Chia sẻ thành tích')}
                    title={t('Chia sẻ thành tích')}
                    className="flex h-6 w-6 items-center justify-center rounded-full bg-[#1C1400]/10 transition hover:bg-[#1C1400]/20 active:scale-95"
                  >
                    <Share2 aria-hidden className="h-3 w-3" />
                  </button>
                )}
                <Mascot mood={m.claimed ? 'cheer' : m.todayWords > 0 ? 'happy' : 'sleep'} size={22} />
                <Flame aria-hidden className="flame h-4 w-4 fill-[#FF9F0A] text-[#FF9F0A]" />
              </span>
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <CountUp value={m.streak} className="widget-num text-[28px]" />
              <span className="text-[11px] font-semibold opacity-75">{t('ngày liên tiếp')}</span>
            </div>
            <ul className="mt-1.5 flex items-center justify-between gap-0.5" aria-label={t('Các ngày đã học trong tuần')}>
              {m.dots.map((d, i) => (
                <li key={d.date} className="flex flex-col items-center gap-0.5">
                  <span
                    data-testid="week-dot"
                    data-active={d.active}
                    className={`flex h-3 w-3 items-center justify-center rounded-full ${d.active ? 'bg-[#1C1400]' : 'bg-[#1C1400]/20'} ${d.isToday ? 'ring-1 ring-[#1C1400]/70 ring-offset-1 ring-offset-[#FFD60A]' : ''}`}
                  >
                    {d.active && <Check aria-hidden className="h-2 w-2 text-[#FFD60A]" />}
                  </span>
                  <span className="text-[9px] font-semibold opacity-70">{t(DAY_KEYS[i])}</span>
                </li>
              ))}
            </ul>
          </div>

          <div data-testid="shield-row" className="mt-2 flex flex-wrap items-center justify-between gap-1 border-t border-[#1C1400]/12 pt-1.5 text-[10px] font-semibold">
            <span className="inline-flex items-center gap-1 opacity-80" title={t('Khiên tự giữ chuỗi khi bạn lỡ một ngày')}>
              <Shield aria-hidden className="h-3 w-3" />
              {t('Khiên {n}/{max}', { n: stats.shields ?? 0, max: StorageService.maxShields(isPro) })}
            </span>
            <span className="flex items-center gap-1">
              {onBuyShield && (
                <button
                  type="button"
                  data-testid="buy-shield"
                  onClick={onBuyShield}
                  disabled={(stats.shields ?? 0) >= StorageService.maxShields(isPro) || StorageService.spendable(stats) < SHIELD_COST_XP}
                  className="rounded-full px-1.5 py-0.5 text-[10px] font-semibold opacity-80 transition hover:bg-[#1C1400]/10 hover:opacity-100 disabled:opacity-35"
                >
                  {t('Mua ({n} XP)', { n: SHIELD_COST_XP })}
                </button>
              )}
              {onOpenShop && (
                <button
                  type="button"
                  data-testid="shop-open"
                  onClick={onOpenShop}
                  className="rounded-full px-1.5 py-0.5 text-[10px] font-semibold opacity-80 transition hover:bg-[#1C1400]/10 hover:opacity-100"
                >
                  {t('Cửa hàng')}
                </button>
              )}
            </span>
          </div>
          {stats.shieldUsed?.date === m.today && (
            <p data-testid="shield-used" className="mt-1 text-[10px] font-bold">
              {t('Khiên đã giữ chuỗi giúp bạn hôm nay')}
            </p>
          )}
        </Widget>

        {/* Ô 3: Buổi học hôm nay — 2 dòng mini gọn + nút Lộ trình */}
        <Widget className="flex flex-col justify-between !p-3.5" i={2} label={t('Buổi học hôm nay')} testId="w-session">
          <div className="flex items-center justify-between gap-1.5">
            <div className="min-w-0">
              <WidgetLabel>{t('Buổi học hôm nay')}</WidgetLabel>
              {stats.goal && plan && (
                <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[10.5px] font-medium text-muted">
                  <span className="truncate font-semibold text-ink">{t(goalTitleKey(stats.goal))}</span>
                  <span className="inline-flex items-center gap-0.5 tabular-nums" data-testid="session-minutes">
                    <Clock aria-hidden className="h-2.5 w-2.5" />
                    {t('Thời lượng: {a}/{b} phút', { a: Math.min(minutesToday, 999), b: stats.goal.minutes })}
                  </span>
                </p>
              )}
            </div>
            {stats.goal && plan && onOpenRoadmap ? (
              <button type="button" data-testid="open-roadmap" onClick={onOpenRoadmap} className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full bg-soft px-2.5 text-[11px] font-bold text-ink transition hover:brightness-110">
                <Map aria-hidden className="h-3 w-3" />
                {t('Xem lộ trình')}
              </button>
            ) : onSetGoal ? (
              <button type="button" data-testid="set-goal" onClick={onSetGoal} className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full bg-soft px-2.5 text-[11px] font-bold text-ink transition hover:brightness-110">
                <Target aria-hidden className="h-3 w-3" />
                {t('Đặt lộ trình')}
              </button>
            ) : (
              <button type="button" data-testid="open-roadmap" onClick={onBrowseLevels} className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full bg-soft px-2.5 text-[11px] font-bold text-ink transition hover:brightness-110">
                <Map aria-hidden className="h-3 w-3" />
                {t('Xem lộ trình')}
              </button>
            )}
          </div>

          <ul className="mt-2 flex flex-col gap-1.5">
            {/* 1. Ôn từ đến hạn */}
            <li data-testid="session-review" data-state={m.reviewState} className="flex items-center justify-between gap-2 rounded-[14px] bg-soft px-2.5 py-1.5">
              <div className="min-w-0">
                <p className={`flex items-center gap-1 text-[11.5px] font-extrabold ${m.reviewState === 'done' ? 'text-ok' : 'text-ink'}`}>
                  {m.reviewState === 'done' ? <Check aria-hidden className="h-3.5 w-3.5 shrink-0" /> : <RotateCcw aria-hidden className="h-3.5 w-3.5 shrink-0 text-accent" />}
                  <span className="truncate">{t('Ôn từ đến hạn')}</span>
                </p>
                <p className="truncate text-[11px] font-medium text-muted" data-testid="session-review-status">
                  {m.reviewState === 'due'
                    ? t('{n} từ đến hạn ôn hôm nay', { n: dueCount })
                    : m.reviewState === 'done'
                    ? t('Đã ôn hết hôm nay ({n} từ)', { n: m.reviewedToday })
                    : t('Chưa có từ đến hạn')}
                </p>
              </div>
              {m.reviewState === 'due' && (
                <button type="button" onClick={onReview} className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full bg-[var(--pill-on-bg)] px-2.5 text-[11px] font-bold text-[var(--pill-on-fg)]">
                  {t('Ôn {n} từ', { n: dueCount })}
                </button>
              )}
            </li>

            {/* 2. Độ chính xác hôm nay */}
            <li data-testid="session-accuracy" data-done={accQuest.done} className="flex flex-col gap-1 rounded-[14px] bg-soft px-2.5 py-1.5">
              <div className="flex items-center justify-between gap-1.5">
                <p className={`flex items-center gap-1 truncate text-[11.5px] font-extrabold ${accQuest.done ? 'text-ok' : 'text-ink'}`}>
                  {accQuest.done ? <Check aria-hidden className="h-3.5 w-3.5 shrink-0" /> : <Sparkles aria-hidden className="h-3.5 w-3.5 shrink-0 text-accent" />}
                  <span className="truncate">{t('Đạt độ chính xác {n}% hôm nay', { n: ACCURACY_TARGET })}</span>
                </p>
              </div>
              <p className="truncate text-[10.5px] font-medium text-muted">
                {accQuest.value === null
                  ? t('Cần ít nhất {min} lượt trả lời ({n}/{min})', { n: stats.history?.[m.today]?.keys ?? 0, min: ACCURACY_MIN_KEYS })
                  : accQuest.done
                  ? `${accQuest.value}% · ${t('Hoàn thành')}`
                  : `${accQuest.value}% · ${t('Mục tiêu {n}%', { n: ACCURACY_TARGET })}`}
              </p>
              <Bar pct={accQuest.pct} color={accQuest.done ? 'var(--ok)' : 'var(--accent)'} track="rgb(128 128 128 / 0.25)" label={t('Đạt độ chính xác {n}% hôm nay', { n: ACCURACY_TARGET })} />
            </li>
          </ul>
        </Widget>
      </div>

      {/* 3. Hàng 2 cột gọn ngang nhau: Trái (Bài học đang dở) · Phải (Từ khó cần ôn) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Trái (6/12): Bài học đang dở thu gọn 1/2 chiều cao */}
        <div className="flex flex-col lg:col-span-6">
          <Widget tone="blue" className="flex h-full flex-col justify-between !p-5" i={3} label={t('Gợi ý hôm nay')} testId="w-continue">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <WidgetLabel>{eyebrow}</WidgetLabel>
                {m.goalReached && (
                  <span data-testid="goal-reached-badge" className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-bold text-white">
                    <Check aria-hidden className="h-3.5 w-3.5" />
                    {m.goalExceeded ? t('Hôm nay {a}/{b} từ (+{extra})', { a: m.kills, b: m.goal, extra: extraWords }) : t('Hôm nay {a}/{b} từ', { a: m.kills, b: m.goal })}
                  </span>
                )}
              </div>

              <h2 className="mt-1.5 break-words text-[22px] font-extrabold leading-[1.12] tracking-[-0.03em] sm:text-[26px]" title={title}>
                {title}
              </h2>
              {subtitle && <p className="mt-1 text-[13.5px] font-medium text-white/85">{subtitle}</p>}

              {lessonProgress && (
                <div className="mt-2.5 max-w-sm">
                  <p className="text-[12.5px] font-semibold text-white/85" data-testid="lesson-progress">
                    {lessonProgress.done > 0
                      ? t('Đã thuộc {done}/{total} từ trong bài', { done: lessonProgress.done, total: lessonProgress.total })
                      : t('{total} từ trong bài', { total: lessonProgress.total })}
                  </p>
                  {lessonProgress.done > 0 && (
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/25" role="progressbar" aria-valuenow={lessonProgress.done} aria-valuemin={0} aria-valuemax={lessonProgress.total} aria-label={t('Tiến độ bài học')}>
                      <div className="h-full rounded-full bg-white transition-all" style={{ width: `${Math.round((lessonProgress.done / Math.max(1, lessonProgress.total)) * 100)}%` }} />
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="mt-4">
              <button type="button" data-testid="hero-primary-btn" onClick={primary.onClick} className={`${ghostPill} h-10 bg-white px-5 text-[14px] font-bold text-[#1B3FD1] shadow-sm hover:bg-white/95`}>
                {primary.label}
                <ArrowRight aria-hidden className="h-4 w-4" />
              </button>
            </div>
          </Widget>
        </div>

        {/* Phải (6/12): Từ khó cần ôn đưa lên top đầu ngang hàng Bài học đang dở */}
        <div className="flex flex-col lg:col-span-6">
          {hw ? (
            <Widget className="flex h-full flex-col justify-between !p-5" i={4} label={t('Từ khó cần ôn')} testId="w-hard">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <WidgetLabel>
                    {t('Từ khó cần ôn')} · {hard.length} {t('từ')}
                  </WidgetLabel>
                  <span className="flex items-center gap-2">
                    <button type="button" onClick={onOpenCustomVocab} aria-label={t('Thêm từ riêng')} title={t('Thêm từ riêng')} className="flex h-7 w-7 items-center justify-center rounded-full bg-soft text-accent transition hover:brightness-110">
                      <Plus aria-hidden className="h-3.5 w-3.5" />
                    </button>
                    <button type="button" onClick={onOpenNotebook} className={linkBtn}>
                      {t('Mở Sổ tay')} ({hard.length})
                    </button>
                  </span>
                </div>
                <div data-testid="hard-word" className="mt-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <span className="truncate text-[24px] font-extrabold leading-tight tracking-[-0.03em]" title={hw.word}>
                          {hw.word}
                        </span>
                        <span className="text-[12.5px] font-medium text-muted">{hw.ipa}</span>
                        <span className="rounded-full bg-soft px-2 py-0.5 text-[10.5px] font-bold text-muted">{POS[hw.partOfSpeech]}</span>
                      </p>
                      <p className="mt-0.5 truncate text-[14.5px] font-bold text-[var(--meaning)]" title={meaning(hw)}>
                        {meaning(hw)}
                      </p>
                    </div>
                    <span data-testid="severity" data-severity={hwWrong >= 3 ? 'high' : 'mid'} className="shrink-0 rounded-full bg-[#FF453A]/15 px-2.5 py-0.5 text-[11px] font-bold text-bad">
                      {t('Sai {n} lần', { n: hwWrong })}
                    </span>
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-[13px] font-medium leading-relaxed text-[var(--ink-soft)]" title={hw.example}>
                    {hw.example}
                  </p>
                  <div className="mt-3.5 flex flex-wrap items-center gap-2">
                    <button type="button" onClick={() => soundService.speakWord(hw.word)} aria-label={t('Nghe phát âm {w}', { w: hw.word })} title={t('Nghe phát âm {w}', { w: hw.word })} className="flex h-9 w-9 items-center justify-center rounded-full bg-soft text-ink transition hover:brightness-110 active:scale-95">
                      <Volume2 aria-hidden className="h-4 w-4" />
                    </button>
                    <button type="button" onClick={() => onStatsUpdate(StorageService.removeMistypedWord(hw.id))} className={`${ghostPill} h-9 bg-[var(--pill-on-bg)] px-3.5 text-[12.5px] text-[var(--pill-on-fg)]`}>
                      {t('Đánh dấu đã thuộc')}
                    </button>
                    <button type="button" onClick={() => setHardIdx((hi + 1) % hard.length)} disabled={hard.length < 2} className={`${ghostPill} h-9 bg-soft px-3.5 text-[12.5px] text-ink disabled:opacity-40`}>
                      {t('Từ tiếp theo')}
                    </button>
                    <span className="ml-auto flex gap-1.5" aria-hidden>
                      {hard.slice(0, 5).map((w, n) => (
                        <span key={w.id} className={`h-1.5 rounded-full transition-all ${n === hi % 5 ? 'w-5 bg-ink' : 'w-1.5 bg-muted/50'}`} />
                      ))}
                    </span>
                  </div>
                </div>
              </div>
            </Widget>
          ) : (
            <Widget className="flex h-full flex-col justify-between !p-5" i={4} label={t('Sổ tay từ khó')} testId="w-hard">
              <div className="flex items-center justify-between gap-2">
                <WidgetLabel>{t('Sổ tay từ khó')}</WidgetLabel>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-soft text-accent">
                  <BookMarked aria-hidden className="h-4 w-4" />
                </span>
              </div>
              <p className="my-3 text-[13.5px] font-medium leading-relaxed text-muted">
                {t('Chưa có từ hay sai. Những từ bạn gõ sai sẽ lưu vào Sổ tay để ôn lại.')}
              </p>
              <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
                <button type="button" onClick={onOpenCustomVocab} className={`${ghostPill} h-9 bg-[var(--pill-on-bg)] px-3.5 text-[12.5px] text-[var(--pill-on-fg)] hover:brightness-110`}>
                  <Plus aria-hidden className="h-3.5 w-3.5" />
                  {t('Thêm từ riêng')}
                </button>
                <button type="button" onClick={onOpenNotebook} className={`${ghostPill} h-9 bg-soft px-3.5 text-[12.5px] text-ink hover:brightness-110`}>
                  {t('Mở Sổ tay')}
                </button>
              </div>
            </Widget>
          )}
        </div>
      </div>

      {/* 4. Banner Sự kiện Trùm cuối tuần khổ lớn NỔI BẬT (Full-width) */}
      <WeeklyBossBanner
        stats={stats}
        isPro={isPro}
        onOpenGame={onOpenGame}
        onOpenLeaderboard={onOpenLeaderboard}
        variant="home"
      />

      {/* 5. Khu Đấu Trường Từ Vựng — Banner lớn 2×2 cho từng game */}
      <Widget i={5} label={t('Đấu Trường Từ Vựng')} testId="w-quick">
        <QuickGameGrid4
          stats={stats}
          isPro={isPro}
          gameOfDay={gameOfDay}
          onPlayGameOfDay={onPlayGameOfDay}
          onOpenGame={onOpenGame}
          onOpenGames={onOpenGames}
          onOpenLeaderboard={onOpenLeaderboard}
        />
      </Widget>

      {/* 6. Tầng cuối gọn nhẹ: Sức mạnh trí nhớ SRS + Cấp độ hiện tại (+ 7 ngày qua nếu có dữ liệu) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {srsWords.length > 0 && (
          <div className={`flex flex-col gap-4 ${currentBand || showWeek ? 'lg:col-span-7' : 'lg:col-span-12'}`}>
            <SrsDistributionChart
              words={srsWords}
              stats={stats}
              today={m.today}
              onSelectBucket={handleSelectSrsBucket}
              className={mem.total === 0 ? 'h-full' : undefined}
            />

            {mem.total > 0 && (
              <Widget className="!p-5" i={6} label={t('Trí nhớ')} testId="w-memory">
                <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
                  <div className="min-w-0">
                    <WidgetLabel>
                      <Brain aria-hidden className="mr-1.5 inline h-4 w-4 align-[-2px]" />
                      {t('Bạn đang thực sự nhớ')}
                    </WidgetLabel>
                    <p className="mt-1.5 flex items-baseline gap-2">
                      <CountUp value={mem.remembered} className="widget-num text-[36px]" />
                      <span className="text-[14px] font-bold text-muted">{t('từ')}</span>
                    </p>
                    <p className="mt-0.5 text-[12.5px] font-medium text-muted" data-testid="memory-sub">
                      {t('Đã học {n} từ · {m} từ sắp quên', { n: mem.total, m: mem.fading + mem.forgotten })}
                    </p>
                  </div>
                  <div className="flex min-w-0 flex-col items-start gap-2 sm:items-end">
                    {rescueCount > 0 ? (
                      <button
                        type="button"
                        data-testid="rescue"
                        onClick={onRescue}
                        disabled={!onRescue}
                        className={`${ghostPill} h-10 bg-[var(--pill-on-bg)] px-4 text-[13px] font-bold text-[var(--pill-on-fg)] disabled:opacity-40`}
                      >
                        {rescueLeft === 0 ? <Lock aria-hidden className="h-4 w-4" /> : <Play aria-hidden className="h-4 w-4" />}
                        {t('Ôn {m} phút · {n} từ', { m: rescueMinutes(rescueCount), n: rescueCount })}
                      </button>
                    ) : (
                      <p className="text-[13px] font-semibold text-ok" data-testid="rescue-empty">
                        {t('Chưa có từ sắp quên')}
                      </p>
                    )}
                    {onOpenReport && (
                      <button type="button" data-testid="open-report" onClick={onOpenReport} className={linkBtn}>
                        {isPro || !proEnabled ? t('Báo cáo tuần') : t('Báo cáo tuần (Pro)')} →
                      </button>
                    )}
                    <p className="text-[11.5px] font-medium text-muted" data-testid="memory-forecast">
                      {isPro || !proEnabled
                        ? t('Nếu nghỉ 7 ngày, bạn còn nhớ khoảng {n} từ', { n: forecast7 })
                        : rescueLeft === 0
                        ? t('Hôm nay bạn đã dùng lượt ôn miễn phí')
                        : t('Miễn phí: {n} lượt ôn mỗi ngày', { n: FREE_RESCUE_PER_DAY })}
                    </p>
                  </div>
                </div>
              </Widget>
            )}
          </div>
        )}

        {(currentBand || showWeek) && (
          <div className={`flex flex-col gap-4 ${srsWords.length > 0 ? 'lg:col-span-5' : 'lg:col-span-12'}`}>
            {currentBand && (
              <Widget className="flex h-full flex-col justify-between !p-5" i={7} label={t('Cấp độ hiện tại')} testId="w-current-band">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <WidgetLabel>{t('Cấp độ hiện tại')}</WidgetLabel>
                    <span
                      className="inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                      style={{ color: BAND_COLOR[currentBand.band.id], background: `color-mix(in srgb, ${BAND_COLOR[currentBand.band.id]} 16%, transparent)` }}
                    >
                      {BAND_LABEL[currentBand.band.id]}
                    </span>
                  </div>
                  <p className="mt-2 text-[17px] font-extrabold tracking-[-0.02em]">
                    {t(currentBand.band.badge.replace(/\s*\(.*\)/, ''))}
                  </p>
                  <p className="mt-0.5 text-[12px] font-medium text-muted">
                    {t('Đã thuộc {got}/{total} từ · {n} chủ đề ({pct}%)', { got: currentBand.got, total: currentBand.total, n: currentBand.topics, pct: currentBand.pct })}
                  </p>
                  <Bar pct={currentBand.pct} color={BAND_COLOR[currentBand.band.id]} className="mt-3" label={t('Tiến độ cấp độ hiện tại')} />
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <button type="button" data-testid="open-current-band" onClick={() => onOpenBand(currentBand.band.id)} className={`${ghostPill} h-9 bg-[var(--pill-on-bg)] px-3.5 text-[12.5px] text-[var(--pill-on-fg)] hover:brightness-110`}>
                    {t('Mở cấp độ này')}
                  </button>
                  <button type="button" data-testid="browse-levels" onClick={onBrowseLevels} className={`${ghostPill} h-9 bg-soft px-3.5 text-[12.5px] text-ink hover:brightness-110`}>
                    {t('Xem tất cả cấp độ')}
                  </button>
                  <button type="button" onClick={onOpenNotebook} className={`${ghostPill} h-9 bg-soft px-3.5 text-[12.5px] text-ink hover:brightness-110`}>
                    <BookMarked aria-hidden className="h-3.5 w-3.5 text-accent" />
                    {t('Sổ tay')}
                  </button>
                  <button type="button" data-testid="open-stats" onClick={onOpenStats} className={`${ghostPill} h-9 bg-soft px-3.5 text-[12.5px] text-ink hover:brightness-110`}>
                    <BarChart3 aria-hidden className="h-3.5 w-3.5 text-accent" />
                    {t('Thống kê chi tiết')}
                  </button>
                </div>
              </Widget>
            )}

            {showWeek && (
              <Widget className="!p-5" i={8} label={t('7 ngày qua')} testId="w-week">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <WidgetLabel>{t('7 ngày qua')}</WidgetLabel>
                    <p className="mt-1 flex items-baseline gap-2">
                      <CountUp value={m.weekTotal} className="widget-num text-[30px]" />
                      <span className="text-[12.5px] font-medium text-muted">{t('từ đã học')}</span>
                    </p>
                  </div>
                  <span className="text-[12px] font-semibold text-muted">{t('Mục tiêu {n}', { n: m.goal })}</span>
                </div>
                <div className="relative mt-3 h-20">
                  <div className="absolute inset-x-0 border-t-2 border-dashed border-[var(--accent)]/50" style={{ bottom: `${(m.goal / m.chartMax) * 100}%` }} data-testid="goal-line" />
                  <div className="relative flex h-full items-end gap-2">
                    {m.week.map((d, i) => (
                      <div key={d.date} className="flex h-full flex-1 items-end justify-center">
                        <div
                          data-testid="week-bar"
                          data-words={d.words}
                          title={`${d.date.slice(8)}/${d.date.slice(5, 7)}: ${d.words}`}
                          className="bar-y w-full max-w-9 rounded-t-xl"
                          style={{
                            height: `${d.words === 0 ? 4 : Math.max(10, (d.words / m.chartMax) * 100)}%`,
                            background: d.date === m.today ? 'var(--accent)' : d.words === 0 ? 'var(--soft)' : 'color-mix(in srgb, var(--accent) 45%, transparent)',
                            '--j': i,
                          } as React.CSSProperties}
                        />
                      </div>
                    ))}
                  </div>
                </div>
                <div className="mt-1.5 flex gap-2">
                  {m.week.map((d) => (
                    <span key={d.date} className={`flex-1 text-center text-[11px] font-semibold tabular-nums ${d.date === m.today ? 'text-ink' : 'text-muted'}`}>
                      {dayNum(d.date)}
                    </span>
                  ))}
                </div>
              </Widget>
            )}
          </div>
        )}
      </div>

      {/* Giải đấu tuần */}
      {authEnabled && leagueMode !== 'off' && (
        <Widget i={9} label={t('Giải đấu tuần')} testId="w-league">
          {leagueMode === 'signin' || !league ? (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex min-w-0 items-center gap-4">
                <Mascot mood="wave" size={56} />
                <div className="min-w-0">
                  <WidgetLabel>
                    <Trophy aria-hidden className="mr-1.5 inline h-4 w-4 align-[-2px]" />
                    {t('Giải đấu tuần')}
                  </WidgetLabel>
                  <p className="mt-1 text-[17px] font-extrabold tracking-[-0.02em]">{t('Thi đua XP với khoảng 30 người cùng hạng')}</p>
                  <p className="mt-0.5 text-[13px] font-medium text-muted">{t('Top đầu lên hạng: Đồng, Bạc, Vàng, Kim cương. Tự chốt mỗi tuần.')}</p>
                </div>
              </div>
              {leagueMode === 'signin' ? (
                <button type="button" data-testid="league-signin" onClick={onSignIn} className={`${ghostPill} h-11 bg-[var(--pill-on-bg)] px-5 text-[14px] font-bold text-[var(--pill-on-fg)]`}>
                  {t('Đăng nhập để tham gia')}
                </button>
              ) : (
                <button type="button" data-testid="league-open" onClick={onOpenLeague} className={`${ghostPill} bg-soft text-ink`}>
                  {t('Xem giải đấu')}
                </button>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="min-w-0">
                <WidgetLabel>
                  <Trophy aria-hidden className="mr-1.5 inline h-4 w-4 align-[-2px]" />
                  {t('Giải đấu tuần')}
                </WidgetLabel>
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <TierBadge tier={league.tier} />
                  {league.joined && league.me ? (
                    <span data-testid="league-rank" data-zone={zoneOf(league.me.rank, league)} className="text-[20px] font-extrabold tabular-nums tracking-[-0.02em]">
                      {t('Hạng {r}/{n}', { r: league.me.rank, n: league.size })}
                    </span>
                  ) : (
                    <span className="text-[14px] font-semibold text-muted">{t('Kiếm XP để vào giải đấu tuần này')}</span>
                  )}
                </div>
                {league.joined && league.me && <p className="mt-1 text-[12px] font-medium text-muted">{t('{xp} XP tuần này · {tier}', { xp: league.me.xp, tier: t(TIER_NAMES[league.tier]) })}</p>}
              </div>
              <button type="button" data-testid="league-open" onClick={onOpenLeague} className={`${ghostPill} bg-soft text-ink`}>
                {t('Xem bảng xếp hạng')}
              </button>
            </div>
          )}
        </Widget>
      )}

      {/* Các khối thống kê & Sổ tay từ khó ở bên dưới */}
    </div>
  );
};
