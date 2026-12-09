'use client';

import React, { useMemo, useState } from 'react';
import type { LevelBand, Topic, UserStats, VocabWord } from '@/types/vocab';
import type { GameDefinition } from '@/games/types';
import type { HomeRecommendation, Suggestion } from '@/lib/learning/suggest';
import { GAMES } from '@/games/registry';
import { StorageService } from '@/services/storageService';
import { soundService } from '@/services/soundService';
import { useLocale } from '@/i18n/LocaleProvider';
import { buildDashboardModel } from '@/lib/dashboard/dashboardModel';
import { BAND_COLOR, BAND_LABEL } from '@/config/bandColors';
import { FREE_RESCUE_PER_DAY, SHIELD_COST_XP } from '@/config/pricing';
import { TIER_NAMES, type LeagueData, zoneOf } from '@/services/leagueService';
import { TierBadge } from '@/components/modals/LeagueModal';
import { Mascot } from '@/components/widgets/Mascot';
import { fadingWordIds, memorySnapshot, rescueMinutes } from '@/lib/learning/memory';
import { buildRoadmap } from '@/lib/learning/roadmap';
import { EntitlementService } from '@/services/entitlementService';
import { isAuthFeatureEnabled, isProFeatureEnabled } from '@/config/features';
import { shopItem } from '@/config/shop';
import { WeeklyBossBanner } from '@/components/three/QuickPracticeShowcase';
import { classifySrsBucket, type SrsBucket } from '@/components/study/SrsDistributionChart';
import { Bar, CountUp, Widget, WidgetLabel } from '@/components/widgets/primitives';
import { useInstallPrompt } from '@/hooks/useInstallPrompt';
import { buildStoreUrl } from '@/config/site';
import { formatInt } from '@/lib/core/format';
import {
  ArrowRight,
  BarChart3,
  BookMarked,
  Brain,
  Check,
  Download,
  Flame,
  Lock,
  Map,
  Play,
  Plus,
  Share2,
  Shield,
  ShoppingBag,
  Sparkles,
  Trophy,
  Volume2,
  X,
} from 'lucide-react';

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
  /** Ảnh đại diện hoặc emoji của hồ sơ đang học */
  profileAvatar?: string;
  /** Mở không gian Bé Học (nếu có) */
  onOpenKids?: () => void;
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

const POS: Record<VocabWord['partOfSpeech'], string> = {
  noun: 'n.',
  verb: 'v.',
  adjective: 'adj.',
  adverb: 'adv.',
  phrase: 'phr.',
};
const DAY_KEYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

const compactPill =
  'inline-flex h-8 items-center justify-center gap-1.5 rounded-full px-3 text-[12px] font-bold transition active:scale-95';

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

/** Trang Home 1-Screen Modern Bento: Header gọn + Hero Trùm Cuối Tuần (7/5) + Bento 3 cột dưới */
export const Dashboard: React.FC<DashboardProps> = (props) => {
  const {
    stats,
    topics,
    isPro,
    dueCount,
    suggestion,
    recommendedTopic,
    selectedBand,
    onStatsUpdate,
    onStudySuggestion,
    onReview,
    onRescue,
    onOpenReport,
    onSetGoal,
    onOpenRoadmap,
    onStudyTopic,
    onOpenNotebook,
    onOpenStats,
    onOpenCustomVocab,
    onOpenGame,
    onOpenBand,
    onBrowseLevels,
    onOpenGames,
    onOpenLeaderboard,
    profileName,
    profileAvatar,
    onOpenKids,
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

  // Trí nhớ & từ sắp quên
  const mem = memorySnapshot(stats.srs, m.today);
  const rescueCount = fadingWordIds(stats.srs, m.today).length;
  const rescueLeft = isPro ? Infinity : Math.max(0, FREE_RESCUE_PER_DAY - StorageService.getRescueToday(stats));

  // Lộ trình theo mục tiêu
  const plan = stats.goal
    ? buildRoadmap(topics, stats.goal, stats.completedWordIds, m.today, EntitlementService.getLockedTopicIds(topics, isPro))
    : undefined;

  const nextTopic: HomeRecommendation['topic'] =
    recommendedTopic !== undefined
      ? recommendedTopic
      : suggestion && (suggestion.kind === 'continue' || suggestion.kind === 'start')
      ? {
          kind: suggestion.kind,
          topic: suggestion.topic,
          done: suggestion.kind === 'continue' ? suggestion.done : 0,
          total: suggestion.total,
        }
      : null;

  const dateLabel = new Date(`${m.today}T12:00:00`).toLocaleDateString(locale === 'en' ? 'en-US' : 'vi-VN', {
    weekday: 'short',
    day: 'numeric',
    month: 'numeric',
  });

  // Trạng thái thẻ Bài học tiếp theo (w-continue)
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
    title = locale === 'en' ? suggestion.topic.title : (suggestion.topic.titleVi || suggestion.topic.title);
    subtitle = locale === 'en' ? suggestion.topic.titleVi : suggestion.topic.title;
    lessonProgress = { done: suggestion.done, total: suggestion.total };
    primary = {
      label: t('Tiếp tục bài đang học'),
      onClick: onStudyTopic ? () => onStudyTopic(suggestion.topic) : onStudySuggestion,
    };
  } else {
    eyebrow = m.goalReached ? t('Học thêm tự chọn') : plan ? t('Bài tiếp theo trong lộ trình') : t('Bắt đầu chủ đề mới');
    title = locale === 'en' ? suggestion.topic.title : (suggestion.topic.titleVi || suggestion.topic.title);
    subtitle = locale === 'en' ? suggestion.topic.titleVi : suggestion.topic.title;
    lessonProgress = { done: 0, total: suggestion.total };
    primary = {
      label:
        m.learned === 0
          ? t('Học {n} từ đầu tiên', { n: suggestion.total })
          : t('Bắt đầu học ({n} từ)', { n: suggestion.total }),
      onClick: onStudyTopic ? () => onStudyTopic(suggestion.topic) : onStudySuggestion,
    };
  }

  // Từ khó cần ôn
  const hard = m.hardWords;
  const hi = hard.length ? Math.min(hardIdx, hard.length - 1) : 0;
  const hw = hard[hi];
  const hwWrong = hw ? stats.srs?.[hw.id]?.wrong ?? 0 : 0;

  const titleItem = shopItem(stats.equipped?.title);
  const goalPct = m.goal ? Math.min(100, Math.round((m.kills / m.goal) * 100)) : 0;
  const extraWords = Math.max(0, m.kills - m.goal);
  const spendableXp = StorageService.spendable(stats);
  const maxShields = StorageService.maxShields(isPro);
  const shieldCount = stats.shields ?? 0;

  // Cấp độ hiện tại
  const currentBandId: LevelBand = nextTopic?.topic.band ?? stats.goal?.start ?? selectedBand ?? '0-3.0';
  const currentBand = m.bands.find((b) => b.band.id === currentBandId) ?? m.bands[0];

  // Phân bổ SRS gọn cho Col 1
  const srsSummary = useMemo(() => {
    const seen = new Set<string>();
    const counts: Record<SrsBucket, number> = { unseen: 0, new: 0, learning: 0, mastered: 0 };
    const srs = stats.srs ?? {};
    for (const tp of topics) {
      for (const w of tp.words) {
        if (seen.has(w.id)) continue;
        seen.add(w.id);
        counts[classifySrsBucket(srs[w.id]?.box)] += 1;
      }
    }
    const total = seen.size;
    const pct = (n: number) => (total > 0 ? Math.round((n / total) * 100) : 0);
    return {
      total,
      buckets: [
        {
          key: 'mastered' as SrsBucket,
          label: locale === 'en' ? 'Mastered' : 'Thành thạo',
          barClass: 'bg-ok',
          dotClass: 'bg-ok',
          count: counts.mastered,
          pct: pct(counts.mastered),
        },
        {
          key: 'learning' as SrsBucket,
          label: locale === 'en' ? 'Reviewing' : 'Đang ôn',
          barClass: 'bg-[#F59E0B]',
          dotClass: 'bg-[#F59E0B]',
          count: counts.learning,
          pct: pct(counts.learning),
        },
        {
          key: 'new' as SrsBucket,
          label: locale === 'en' ? 'New' : 'Mới học',
          barClass: 'bg-bad',
          dotClass: 'bg-bad',
          count: counts.new,
          pct: pct(counts.new),
        },
        {
          key: 'unseen' as SrsBucket,
          label: locale === 'en' ? 'Unseen' : 'Chưa học',
          barClass: 'bg-muted/35',
          dotClass: 'bg-muted/50',
          count: counts.unseen,
          pct: pct(counts.unseen),
        },
      ],
    };
  }, [topics, stats.srs, locale]);

  const handleSelectSrsBucket = (bucket: SrsBucket) => {
    if (bucket === 'unseen') {
      onBrowseLevels();
    } else {
      onOpenNotebook();
    }
  };

  const dayLabel = (ymd: string, idx: number) => {
    const dt = new Date(`${ymd}T12:00:00`);
    const wd = dt.getDay(); // 0=CN, 1=T2..6=T7
    const mapped = wd === 0 ? 6 : wd - 1;
    return t(DAY_KEYS[mapped] ?? DAY_KEYS[idx % 7]);
  };

  const isAvatarUrl = Boolean(profileAvatar && (profileAvatar.startsWith('http') || profileAvatar.startsWith('/')));

  return (
    <div className="space-y-3">
      {/* ROW 1: Compact Header Bar (~52px) */}
      <header className="flex flex-wrap items-center justify-between gap-2.5 rounded-[22px] border border-line/70 bg-surface/90 px-3.5 py-2 shadow-sm">
        {/* Left: Avatar + Greeting + Date */}
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-line/80 bg-soft text-[19px] font-bold">
            {profileAvatar ? (
              isAvatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={profileAvatar} alt={profileName ?? 'Avatar'} className="h-full w-full object-cover" />
              ) : (
                <span aria-hidden>{profileAvatar}</span>
              )
            ) : (
              <Mascot mood={m.claimed ? 'cheer' : m.todayWords > 0 ? 'happy' : 'sleep'} size={32} />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <h1 className="truncate text-[17px] font-extrabold leading-tight tracking-[-0.025em] text-ink sm:text-[19px]">
                {profileName ? t('Chào {name}', { name: profileName }) : t('Chào mừng trở lại')}
                <span className="ml-1.5 hidden text-[13px] font-semibold capitalize text-muted sm:inline">
                  · {dateLabel}
                </span>
              </h1>
              {profileName && titleItem && (
                <span className="inline-flex items-center gap-1 rounded-full border border-line/70 bg-soft px-2 py-0.5 text-[11px] font-bold text-ink">
                  <span aria-hidden>{titleItem.emoji}</span>
                  {t(titleItem.nameKey)}
                </span>
              )}
              {showWelcome && onOpenProfiles && (
                <span data-testid="welcome-card" className="inline-flex items-center">
                  <button
                    type="button"
                    data-testid="welcome-start"
                    onClick={onOpenProfiles}
                    className="inline-flex h-7 items-center gap-1 rounded-full bg-[var(--pill-on-bg)] px-2.5 text-[11px] font-bold text-[var(--pill-on-fg)] transition hover:brightness-110"
                  >
                    {t('Tạo hồ sơ học tập')}
                    <ArrowRight aria-hidden className="h-3 w-3" />
                  </button>
                </span>
              )}
            </div>
            <p className="text-[11px] font-semibold capitalize text-muted sm:hidden">{dateLabel}</p>
          </div>
        </div>

        {/* Right: Tactile Status & Action Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Streak Pill */}
          <section
            aria-label={t('Chuỗi ngày')}
            data-testid="w-streak"
            className="widget--yellow inline-flex h-9 items-center gap-1.5 rounded-full bg-[#FFD60A] px-3 text-[12px] font-extrabold text-[#1C1400] shadow-sm"
          >
            <Flame aria-hidden className="flame h-3.5 w-3.5 fill-[#FF9F0A] text-[#FF9F0A]" />
            <CountUp value={m.streak} className="tabular-nums" />
            <span className="hidden text-[11px] font-bold opacity-80 xl:inline">
              {locale === 'en' ? 'days' : 'ngày'}
            </span>
            <span
              className="inline-flex items-center gap-0.5 rounded-full bg-[#1C1400]/10 px-1.5 py-0.5 text-[10.5px] font-bold"
              title={t('Khiên tự giữ chuỗi khi bạn lỡ một ngày')}
            >
              <Shield aria-hidden className="h-2.5 w-2.5" />
              {shieldCount}/{maxShields}
            </span>
            {onBuyShield && (
              <button
                type="button"
                data-testid="buy-shield"
                onClick={onBuyShield}
                disabled={shieldCount >= maxShields || spendableXp < SHIELD_COST_XP}
                title={t('Mua ({n} XP)', { n: SHIELD_COST_XP })}
                className="inline-flex h-5 items-center gap-0.5 rounded-full border border-[#1C1400]/25 bg-[#1C1400]/15 px-1.5 text-[10px] font-black text-[#1C1400] transition hover:bg-[#1C1400]/25 disabled:opacity-55"
              >
                +🛡️
              </button>
            )}
            {stats.shieldUsed?.date === m.today && (
              <span data-testid="shield-used" className="sr-only">
                {t('Khiên đã giữ chuỗi giúp bạn hôm nay')}
              </span>
            )}
          </section>

          {/* Daily Goal Pill */}
          <section
            aria-label={t('Mục tiêu hôm nay')}
            data-testid="w-today"
            className="inline-flex h-9 items-center gap-2 rounded-full border border-line/80 bg-soft/80 px-3 text-[12px] font-bold text-ink"
          >
            <span className="h-2 w-10 overflow-hidden rounded-full bg-line/70" aria-hidden>
              <span
                className="block h-full rounded-full transition-all"
                style={{
                  width: `${goalPct}%`,
                  background: m.goalReached ? 'var(--ok)' : 'var(--accent)',
                }}
              />
            </span>
            <span data-testid="daily-goal-text" className="tabular-nums">
              {t('Đã học {done}/{goal} từ', { done: m.kills, goal: m.goal })}
            </span>
            {m.goalReached && (
              <span
                data-testid="goal-reached-badge"
                className="inline-flex items-center gap-0.5 rounded-full bg-ok/15 px-1.5 py-0.5 text-[10px] font-extrabold text-ok tabular-nums"
              >
                <Check aria-hidden className="h-3 w-3" />
                {m.kills}/{m.goal}
              </span>
            )}
            {m.goalExceeded && (
              <span
                data-testid="goal-exceeded"
                className="inline-flex rounded-full bg-ok/15 px-1.5 py-0.5 text-[10px] font-extrabold text-ok tabular-nums"
              >
                +{extraWords}
              </span>
            )}
          </section>

          {/* XP Pill */}
          <span
            className="inline-flex h-9 items-center gap-1 rounded-full border border-line/80 bg-soft/80 px-2.5 text-[12px] font-extrabold tabular-nums text-ink"
            title="XP"
          >
            <Sparkles aria-hidden className="h-3.5 w-3.5 text-[#F59E0B]" />
            {formatInt(spendableXp, locale)} XP
          </span>

          {/* Share Button */}
          {onShare && (
            <button
              type="button"
              data-testid="share-open"
              onClick={onShare}
              aria-label={t('Chia sẻ thành tích')}
              title={t('Chia sẻ thành tích')}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-line/80 bg-soft/80 text-ink transition hover:brightness-110 active:scale-95"
            >
              <Share2 aria-hidden className="h-3.5 w-3.5" />
            </button>
          )}

          {/* Shop Button */}
          {onOpenShop && (
            <button
              type="button"
              data-testid="shop-open"
              onClick={onOpenShop}
              aria-label={t('Cửa hàng')}
              title={t('Cửa hàng')}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line/80 bg-soft/80 px-3 text-[12px] font-bold text-ink transition hover:brightness-110 active:scale-95"
            >
              <ShoppingBag aria-hidden className="h-3.5 w-3.5 text-accent" />
              <span className="hidden xl:inline">{t('Cửa hàng')}</span>
            </button>
          )}

          {/* Optional Windows Store Slim Badge */}
          {showWindowsStoreBanner && (
            <aside
              role="region"
              aria-label={locale === 'en' ? 'Download MasterVoca for Windows' : 'Tải MasterVoca cho Windows'}
              data-testid="windows-store-web-banner"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#2B5CFF]/35 bg-[#2B5CFF]/12 pl-2.5 pr-1 text-[11.5px] font-bold text-[#2B5CFF]"
            >
              <a
                href={buildStoreUrl('web_dashboard_banner')}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="windows-store-banner-link"
                className="inline-flex items-center gap-1 hover:underline"
              >
                <Download aria-hidden className="h-3 w-3" />
                <span>Windows App</span>
              </a>
              <button
                type="button"
                onClick={handleDismissStoreBanner}
                aria-label={t('Đóng')}
                data-testid="windows-store-banner-dismiss"
                className="flex h-6 w-6 items-center justify-center rounded-full text-muted transition hover:bg-soft hover:text-ink"
              >
                <X className="h-3 w-3" />
              </button>
            </aside>
          )}
        </div>
      </header>

      {/* ROW 2: Hero Split (7 cols Weekly Boss | 5 cols Hard Words + Next Lesson) */}
      <div className="grid grid-cols-1 items-stretch gap-3 lg:grid-cols-12">
        {/* Left 7 cols: TRÙM CUỐI TUẦN Hero Centerpiece */}
        <div className="flex flex-col lg:col-span-7">
          <WeeklyBossBanner
            stats={stats}
            isPro={isPro}
            onOpenGame={onOpenGame}
            onOpenLeaderboard={onOpenLeaderboard}
            onOpenGames={onOpenGames}
            variant="home"
            compact
          />
        </div>

        {/* Right 5 cols: Stacked Từ khó cần ôn + Bài học tiếp theo */}
        <div className="flex h-full flex-col gap-3 lg:col-span-5">
          {/* Top: Từ khó cần ôn (w-hard) */}
          {hw ? (
            <Widget className="flex flex-1 flex-col justify-between p-3.5!" i={1} label={t('Từ khó cần ôn')} testId="w-hard">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <WidgetLabel className="flex items-center gap-1.5">
                    <span aria-hidden className="h-2 w-2 rounded-full bg-bad" />
                    {t('Từ khó cần ôn')} · {hard.length} {t('từ')}
                  </WidgetLabel>
                  <div className="flex items-center gap-1.5">
                    {onRescue && rescueCount > 0 && (
                      <button
                        type="button"
                        data-testid="rescue"
                        onClick={onRescue}
                        className="inline-flex h-7 items-center gap-1 rounded-full bg-bad/15 px-2.5 text-[11px] font-extrabold text-bad transition hover:bg-bad/25 active:scale-95"
                        title={t('Ôn {m} phút · {n} từ', { m: rescueMinutes(rescueCount), n: rescueCount })}
                      >
                        {rescueLeft === 0 ? <Lock aria-hidden className="h-3 w-3" /> : <Play aria-hidden className="h-3 w-3" />}
                        {locale === 'en' ? `Review ${rescueMinutes(rescueCount)}m` : `Ôn ${rescueMinutes(rescueCount)}p`}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onOpenCustomVocab}
                      aria-label={t('Thêm từ riêng')}
                      title={t('Thêm từ riêng')}
                      className="flex h-7 w-7 items-center justify-center rounded-full bg-soft text-accent transition hover:brightness-110 active:scale-95"
                    >
                      <Plus aria-hidden className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div data-testid="hard-word" className="mt-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                        <span className="truncate text-[20px] font-extrabold leading-tight tracking-[-0.025em]" title={hw.word}>
                          {hw.word}
                        </span>
                        <span className="text-[11.5px] font-medium text-muted">{hw.ipa}</span>
                        <span className="rounded-full bg-soft px-1.5 py-0.5 text-[10px] font-bold text-muted">
                          {POS[hw.partOfSpeech]}
                        </span>
                      </p>
                      <p className="mt-0.5 truncate text-[13.5px] font-bold text-[var(--meaning)]" title={meaning(hw)}>
                        {meaning(hw)}
                      </p>
                    </div>
                    <span
                      data-testid="severity"
                      data-severity={hwWrong >= 3 ? 'high' : 'mid'}
                      className="shrink-0 rounded-full bg-[#FF453A]/15 px-2 py-0.5 text-[10.5px] font-bold text-bad"
                    >
                      {t('Sai {n} lần', { n: hwWrong })}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => soundService.speakWord(hw.word)}
                  aria-label={t('Nghe phát âm {w}', { w: hw.word })}
                  title={t('Nghe phát âm {w}', { w: hw.word })}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-soft text-ink transition hover:brightness-110 active:scale-95"
                >
                  <Volume2 aria-hidden className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onStatsUpdate(StorageService.removeMistypedWord(hw.id))}
                  className={`${compactPill} bg-[var(--pill-on-bg)] text-[var(--pill-on-fg)] hover:brightness-110`}
                >
                  {t('Đánh dấu đã thuộc')}
                </button>
                <button
                  type="button"
                  onClick={() => setHardIdx((hi + 1) % hard.length)}
                  disabled={hard.length < 2}
                  className={`${compactPill} bg-soft text-ink hover:brightness-110 disabled:opacity-40`}
                >
                  {t('Từ tiếp theo')}
                </button>
                <span className="ml-auto flex gap-1" aria-hidden>
                  {hard.slice(0, 5).map((w, n) => (
                    <span
                      key={w.id}
                      className={`h-1.5 rounded-full transition-all ${n === hi % 5 ? 'w-4 bg-ink' : 'w-1.5 bg-muted/45'}`}
                    />
                  ))}
                </span>
              </div>
            </Widget>
          ) : (
            <Widget className="flex flex-1 flex-col justify-between p-3.5!" i={1} label={t('Sổ tay từ khó')} testId="w-hard">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <WidgetLabel className="flex items-center gap-1.5">
                    <span aria-hidden className="h-2 w-2 rounded-full bg-bad" />
                    {t('Sổ tay từ khó')}
                  </WidgetLabel>
                  <div className="flex items-center gap-1.5">
                    {onRescue && rescueCount > 0 && (
                      <button
                        type="button"
                        data-testid="rescue"
                        onClick={onRescue}
                        className="inline-flex h-7 items-center gap-1 rounded-full bg-bad/15 px-2.5 text-[11px] font-extrabold text-bad transition hover:bg-bad/25 active:scale-95"
                      >
                        {rescueLeft === 0 ? <Lock aria-hidden className="h-3 w-3" /> : <Play aria-hidden className="h-3 w-3" />}
                        {locale === 'en' ? `Review ${rescueMinutes(rescueCount)}m` : `Ôn ${rescueMinutes(rescueCount)}p`}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onOpenCustomVocab}
                      aria-label={t('Thêm từ riêng')}
                      title={t('Thêm từ riêng')}
                      className="flex h-7 w-7 items-center justify-center rounded-full bg-soft text-accent transition hover:brightness-110 active:scale-95"
                    >
                      <Plus aria-hidden className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <p className="mt-2 text-[12.5px] font-medium leading-snug text-muted">
                  {t('Chưa có từ hay sai. Những từ bạn gõ sai sẽ lưu vào Sổ tay để ôn lại.')}
                </p>
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={onOpenCustomVocab}
                  className={`${compactPill} border border-line/80 bg-soft text-ink hover:border-accent/50 hover:brightness-110`}
                >
                  <Plus aria-hidden className="h-3.5 w-3.5 text-accent" />
                  {t('Thêm từ riêng')}
                </button>
                <button
                  type="button"
                  onClick={onOpenNotebook}
                  className={`${compactPill} border border-line/60 bg-soft/60 text-muted hover:text-ink`}
                >
                  {t('Mở Sổ tay')}
                </button>
              </div>
            </Widget>
          )}

          {/* Bottom: Bài học tiếp theo (w-continue) */}
          <Widget tone="blue" className="flex flex-1 flex-col justify-between overflow-visible! p-3.5!" i={2} label={t('Gợi ý hôm nay')} testId="w-continue">
            <div className="flex items-start justify-between gap-2.5">
              <div className="min-w-0 flex-1">
                <WidgetLabel>{eyebrow}</WidgetLabel>
                <h2 className="mt-1 truncate text-[18px] font-extrabold leading-snug tracking-[-0.02em] sm:text-[19px]" title={title}>
                  {title}
                </h2>
                {subtitle && <p className="mt-0.5 truncate text-[12px] font-medium text-white/85">{subtitle}</p>}
              </div>
            </div>

            {lessonProgress && (
              <div className="mt-2">
                <div className="flex items-center justify-between text-[11px] font-semibold text-white/85" data-testid="lesson-progress">
                  <span>
                    {lessonProgress.done > 0
                      ? t('Đã thuộc {done}/{total} từ trong bài', { done: lessonProgress.done, total: lessonProgress.total })
                      : t('{total} từ trong bài', { total: lessonProgress.total })}
                  </span>
                  {lessonProgress.done > 0 && (
                    <span className="tabular-nums">
                      {Math.round((lessonProgress.done / Math.max(1, lessonProgress.total)) * 100)}%
                    </span>
                  )}
                </div>
                <div
                  className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/25"
                  role="progressbar"
                  aria-valuenow={lessonProgress.done}
                  aria-valuemin={0}
                  aria-valuemax={lessonProgress.total}
                  aria-label={t('Tiến độ bài học')}
                >
                  <div
                    className="h-full rounded-full bg-white transition-all"
                    style={{
                      width: `${Math.max(lessonProgress.done > 0 ? 6 : 0, Math.round((lessonProgress.done / Math.max(1, lessonProgress.total)) * 100))}%`,
                    }}
                  />
                </div>
              </div>
            )}

            <div className="mt-2.5">
              <button
                type="button"
                data-testid="hero-primary-btn"
                onClick={primary.onClick}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-4 text-[12.5px] font-extrabold text-[#1B3FD1] shadow-sm transition hover:bg-white/95 active:scale-95"
              >
                <Play aria-hidden className="h-3.5 w-3.5 fill-current" />
                {primary.label}
              </button>
            </div>
          </Widget>
        </div>
      </div>

      {/* ROW 3: Compact 3-Column Bento keeping classic Home features */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {/* Col 1: Trí nhớ & SRS */}
        <Widget className="flex flex-col justify-between p-3.5!" i={3} label={t('Trí nhớ')} testId="w-memory">
          <div>
            <div className="flex items-center justify-between gap-2">
              <WidgetLabel className="flex items-center gap-1.5">
                <Brain aria-hidden className="h-3.5 w-3.5 text-accent" />
                {locale === 'en' ? 'Memory & SRS' : 'Trí nhớ & SRS'}
              </WidgetLabel>
              <button
                type="button"
                data-testid="open-report"
                onClick={onOpenReport ?? onOpenStats}
                className="inline-flex items-center gap-1 rounded-full bg-soft px-2.5 py-1 text-[11px] font-bold text-accent transition hover:brightness-110"
              >
                <BarChart3 aria-hidden className="h-3 w-3" />
                {locale === 'en' ? 'Report' : 'Báo cáo'}
                {proEnabled && !isPro && onOpenReport ? ' · Pro' : ''}
              </button>
            </div>

            <div className="mt-1.5 flex items-baseline gap-1.5">
              <CountUp value={mem.remembered} className="widget-num text-[26px]" />
              <span className="text-[12.5px] font-bold text-muted">{t('từ')}</span>
              <span className="ml-auto truncate text-[11px] font-semibold text-muted" data-testid="memory-sub">
                {t('Đã học {n} từ · {m} từ sắp quên', { n: mem.total, m: mem.fading + mem.forgotten })}
              </span>
            </div>

            {/* Compact SRS Distribution Stacked Bar */}
            <div data-testid="srs-distribution-chart" className="mt-2.5">
              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-soft" aria-label="SRS">
                {srsSummary.buckets.map((b) =>
                  b.count > 0 ? (
                    <button
                      key={b.key}
                      type="button"
                      onClick={() => handleSelectSrsBucket(b.key)}
                      title={`${b.label}: ${b.count} (${b.pct}%)`}
                      className={`h-full transition-opacity hover:opacity-85 ${b.barClass}`}
                      style={{ width: `${Math.max(4, b.pct)}%` }}
                    />
                  ) : null
                )}
              </div>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                {srsSummary.buckets.map((b) => (
                  <button
                    key={b.key}
                    type="button"
                    data-testid={`srs-bucket-${b.key}`}
                    onClick={() => handleSelectSrsBucket(b.key)}
                    className="flex items-center justify-between rounded-xl bg-soft/75 px-2 py-1 text-left text-[11px] transition hover:bg-soft"
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${b.dotClass}`} />
                      <span className="truncate font-semibold text-muted">{b.label}</span>
                    </span>
                    <span className="ml-1 font-extrabold tabular-nums text-ink">{b.count}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </Widget>

        {/* Col 2: Cấp độ & Lộ trình */}
        {currentBand && (
          <Widget className="flex flex-col justify-between p-3.5!" i={4} label={t('Cấp độ hiện tại')} testId="w-current-band">
            <div>
              <div className="flex items-center justify-between gap-2">
                <WidgetLabel>{t('Cấp độ hiện tại')}</WidgetLabel>
                <span
                  className="inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-extrabold"
                  style={{
                    color: BAND_COLOR[currentBand.band.id],
                    background: `color-mix(in srgb, ${BAND_COLOR[currentBand.band.id]} 16%, transparent)`,
                  }}
                >
                  {BAND_LABEL[currentBand.band.id]}
                </span>
              </div>

              <p className="mt-1.5 truncate text-[16px] font-extrabold tracking-[-0.02em] text-ink">
                {t(currentBand.band.badge.replace(/\s*\(.*\)/, ''))}
              </p>
              <p className="mt-0.5 text-[11.5px] font-medium text-muted">
                {t('Đã thuộc {got}/{total} từ · {n} chủ đề ({pct}%)', {
                  got: currentBand.got,
                  total: currentBand.total,
                  n: currentBand.topics,
                  pct: currentBand.pct,
                })}
              </p>

              <Bar
                pct={currentBand.pct}
                color={BAND_COLOR[currentBand.band.id]}
                className="mt-2.5"
                label={t('Tiến độ cấp độ hiện tại')}
              />
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                data-testid="open-roadmap"
                onClick={onOpenRoadmap ?? onSetGoal ?? (() => onOpenBand(currentBand.band.id))}
                className={`${compactPill} border border-line/80 bg-soft text-ink hover:border-accent/50 hover:brightness-110`}
              >
                <Map aria-hidden className="h-3.5 w-3.5 text-accent" />
                {locale === 'en' ? 'Roadmap' : 'Lộ trình'}
              </button>
              <button
                type="button"
                data-testid="browse-levels"
                onClick={onBrowseLevels}
                className={`${compactPill} border border-line/60 bg-soft/60 text-muted hover:text-ink`}
              >
                {locale === 'en' ? 'Switch Level' : 'Đổi cấp độ'}
              </button>
              <button
                type="button"
                data-testid="open-current-band"
                onClick={() => onOpenBand(currentBand.band.id)}
                className={`${compactPill} border border-line/60 bg-soft/60 text-accent hover:brightness-110`}
              >
                {locale === 'en' ? 'Open' : 'Học ngay'} →
              </button>
            </div>
          </Widget>
        )}

        {/* Col 3: 7 ngày qua & Lối tắt */}
        <Widget className="flex flex-col justify-between p-3.5!" i={5} label={t('7 ngày qua')} testId="w-week">
          <div>
            <div className="flex items-center justify-between gap-2">
              <WidgetLabel>{t('7 ngày qua')}</WidgetLabel>
              <span className="text-[11px] font-bold tabular-nums text-muted">
                <strong className="text-ink">{m.weekTotal}</strong> {locale === 'en' ? 'words this week' : 'từ tuần này'}
                <span className="sr-only"> · {t('Mục tiêu {n}', { n: m.goal })}</span>
              </span>
            </div>

            {/* Mini 7-day bar chart */}
            <div className="relative mt-2 h-14">
              <div
                className="absolute inset-x-0 border-t border-dashed border-[var(--accent)]/50"
                style={{ bottom: `${(m.goal / m.chartMax) * 100}%` }}
                data-testid="goal-line"
              />
              <div className="relative flex h-full items-end gap-1.5">
                {m.week.map((d, i) => (
                  <div key={d.date} className="flex h-full flex-1 items-end justify-center">
                    <div
                      data-testid="week-bar"
                      data-words={d.words}
                      title={`${d.date.slice(8)}/${d.date.slice(5, 7)}: ${d.words}`}
                      className="bar-y w-full max-w-7 rounded-t-lg"
                      style={
                        {
                          height: `${d.words === 0 ? 8 : Math.max(14, (d.words / m.chartMax) * 100)}%`,
                          background:
                            d.date === m.today
                              ? 'var(--accent)'
                              : d.words === 0
                              ? 'var(--soft)'
                              : 'color-mix(in srgb, var(--accent) 45%, transparent)',
                          '--j': i,
                        } as React.CSSProperties
                      }
                    />
                  </div>
                ))}
              </div>
            </div>
            <div className="mt-1 flex gap-1.5">
              {m.week.map((d, i) => (
                <span
                  key={d.date}
                  className={`flex-1 text-center text-[10px] font-bold tabular-nums ${
                    d.date === m.today ? 'text-ink' : 'text-muted'
                  }`}
                >
                  {dayLabel(d.date, i)}
                </span>
              ))}
            </div>
          </div>

          {/* Quick Shortcuts (unified secondary style so Hero CTA stays dominant) */}
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-line/60 pt-2">
            <button
              type="button"
              data-testid="all-modes"
              onClick={onOpenGames}
              className={`${compactPill} border border-line/80 bg-soft text-ink hover:border-accent/50 hover:brightness-110`}
            >
              <span>🎮 {GAMES.length} {locale === 'en' ? 'Games' : 'Trò chơi'}</span>
            </button>
            <button
              type="button"
              onClick={onOpenNotebook}
              className={`${compactPill} border border-line/60 bg-soft/60 text-muted hover:text-ink`}
            >
              <BookMarked aria-hidden className="h-3.5 w-3.5 text-accent" />
              <span>{t('Sổ tay')}</span>
            </button>
            {onOpenKids && (
              <button
                type="button"
                onClick={onOpenKids}
                className={`${compactPill} border border-line/60 bg-soft/60 text-muted hover:text-ink`}
              >
                <span>🐣 {locale === 'en' ? 'Kids' : 'Bé Học'}</span>
              </button>
            )}
          </div>
        </Widget>
      </div>

      {/* Optional Slim Weekly League Strip (only when auth + league active) */}
      {authEnabled && leagueMode !== 'off' && (
        <Widget className="px-4! py-2.5!" i={6} label={t('Giải đấu tuần')} testId="w-league">
          {leagueMode === 'signin' || !league ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <Trophy aria-hidden className="h-4 w-4 shrink-0 text-[#F59E0B]" />
                <p className="truncate text-[13px] font-bold text-ink">
                  {t('Giải đấu tuần')} · <span className="font-medium text-muted">{t('Thi đua XP với khoảng 30 người cùng hạng')}</span>
                </p>
              </div>
              {leagueMode === 'signin' ? (
                <button
                  type="button"
                  data-testid="league-signin"
                  onClick={onSignIn}
                  className={`${compactPill} bg-[var(--pill-on-bg)] text-[var(--pill-on-fg)]`}
                >
                  {t('Đăng nhập để tham gia')}
                </button>
              ) : (
                <button type="button" data-testid="league-open" onClick={onOpenLeague} className={`${compactPill} bg-soft text-ink`}>
                  {t('Xem giải đấu')}
                </button>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <TierBadge tier={league.tier} />
                {league.joined && league.me ? (
                  <span
                    data-testid="league-rank"
                    data-zone={zoneOf(league.me.rank, league)}
                    className="text-[14px] font-extrabold tabular-nums text-ink"
                  >
                    {t('Hạng {r}/{n}', { r: league.me.rank, n: league.size })}
                  </span>
                ) : (
                  <span className="text-[13px] font-semibold text-muted">{t('Kiếm XP để vào giải đấu tuần này')}</span>
                )}
                {league.joined && league.me && (
                  <span className="text-[12px] font-medium text-muted">
                    {t('{xp} XP tuần này · {tier}', { xp: league.me.xp, tier: t(TIER_NAMES[league.tier]) })}
                  </span>
                )}
              </div>
              <button type="button" data-testid="league-open" onClick={onOpenLeague} className={`${compactPill} bg-soft text-ink`}>
                {t('Xem bảng xếp hạng')}
              </button>
            </div>
          )}
        </Widget>
      )}
    </div>
  );
};
