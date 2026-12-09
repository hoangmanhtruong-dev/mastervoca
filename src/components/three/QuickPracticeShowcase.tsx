'use client';

import React, { useMemo, useRef, useSyncExternalStore } from 'react';
import dynamic from 'next/dynamic';
import type { UserStats } from '@/types/vocab';
import type { GameDefinition } from '@/games/types';
import { GAMES } from '@/games/registry';
import { BOSS_HP, bossFor } from '@/lib/games/boss';
import { isoWeekKey, localDateString } from '@/lib/core/dates';
import { formatInt } from '@/lib/core/format';
import { useLocale } from '@/i18n/LocaleProvider';
import type { PointerOffset, Preview3DKind } from '@/components/three/GamePreview3D';
import { triggerPreviewWake } from '@/lib/core/webglManager';
import { ValleyDragonCanvas } from '@/components/games/weeklyboss/ValleyDragonCanvas';
import { SurvivalTowerCanvas } from '@/components/games/pixelarena/SurvivalTowerCanvas';
import { LanePixelCanvas } from '@/components/games/pixelarena/LanePixelCanvas';
import { CipherTempleCanvas } from '@/components/games/pixelarena/CipherTempleCanvas';
import { DEFAULT_ARENA_STORE, getCommunityEnergy, loadArenaStore, weekDateRange, weekNumberOf } from '@/lib/games/weeklyBossArena';
import { bossForWeek } from '@/lib/games/weeklyBossMeta';
import { createDefaultArenaMeta, loadArenaMeta, type PixelArenaId, type PixelArenaMeta } from '@/lib/games/pixelArenaMeta';
import { ArrowRight, CheckCircle2, Clock, Flame, Grid3x3, Lock, Play, Sparkles, Swords, Trophy } from 'lucide-react';

const GamePreview3D = dynamic(
  () => import('@/components/three/GamePreview3D').then((m) => ({ default: m.GamePreview3D })),
  { ssr: false }
);

interface QuickPracticeShowcaseProps {
  stats: UserStats;
  isPro: boolean;
  gameOfDay?: GameDefinition;
  onPlayGameOfDay?: () => void;
  onOpenGame: (game: GameDefinition) => void;
  onOpenGames?: () => void;
  onOpenLeaderboard?: () => void;
  /** 'home' renders inside Home's w-quick widget; 'launcher' renders at the top of Luyện tập tab */
  variant?: 'home' | 'launcher';
}

function weekCountdown(now: Date): { days: number; hours: number } {
  const day = now.getDay(); // 0 = Sun, 1 = Mon ... 6 = Sat
  const daysToSun = day === 0 ? 0 : 7 - day;
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysToSun, 23, 59, 59);
  const diffMs = Math.max(0, end.getTime() - now.getTime());
  const totalHours = Math.floor(diffMs / 3600000);
  return { days: Math.floor(totalHours / 24), hours: totalHours % 24 };
}

interface DemoCardConfig {
  id: string;
  kind: Preview3DKind;
  accent: string;
  glow: string;
  taglineKey: string;
  ctaKey: string;
}

const DEMO_CARDS: readonly DemoCardConfig[] = [
  {
    id: 'adventure',
    kind: 'adventure',
    accent: '#5AA2FF',
    glow: 'from-[#2B5CFF]/25 via-[#182852]/30 to-transparent',
    taglineKey: 'Chinh phục quần đảo 3D theo từng chặng từ vựng',
    ctaKey: 'Vào bản đồ',
  },
  {
    id: 'garden',
    kind: 'garden',
    accent: '#30D158',
    glow: 'from-[#30D158]/22 via-[#0F3320]/30 to-transparent',
    taglineKey: 'Tưới cây mỗi ngày để giữ từ vựng xanh tốt',
    ctaKey: 'Thăm vườn',
  },
  {
    id: 'endless',
    kind: 'endless',
    accent: '#C98BFF',
    glow: 'from-[#AF52DE]/25 via-[#2B1540]/35 to-transparent',
    taglineKey: 'Phản xạ tốc độ cao, phá kỷ lục sinh tồn',
    ctaKey: 'Thử sức',
  },
];

function usePointerParallax() {
  const ref = useRef<PointerOffset>({ x: 0, y: 0, hovered: false });
  const onPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    ref.current.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    ref.current.y = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    const wasHovered = ref.current.hovered;
    ref.current.hovered = true;
    if (!wasHovered) triggerPreviewWake(ref.current);
  };
  const onPointerLeave = () => {
    ref.current.x = 0;
    ref.current.y = 0;
    ref.current.hovered = false;
  };
  return { ref, onPointerMove, onPointerLeave };
}

const DemoGameCard: React.FC<{
  cfg: DemoCardConfig;
  game: GameDefinition;
  locked: boolean;
  metaText?: string;
  variant: 'home' | 'launcher';
  onOpen: (g: GameDefinition) => void;
}> = ({ cfg, game, locked, metaText, variant, onOpen }) => {
  const { t } = useLocale();
  const ptr = usePointerParallax();

  return (
    <button
      type="button"
      data-testid={`demo-card-${game.id}`}
      onClick={() => onOpen(game)}
      onPointerMove={ptr.onPointerMove}
      onPointerLeave={ptr.onPointerLeave}
      aria-label={variant === 'launcher' ? `${t(cfg.ctaKey)} — ${t(game.nameKey)}` : t(game.nameKey)}
      className="group relative flex flex-col overflow-hidden rounded-[24px] border border-line/80 bg-soft/75 text-left transition duration-200 hover:-translate-y-1 hover:border-white/20 hover:bg-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] active:scale-[0.99]"
    >
      {/* 3D Live Stage */}
      <div className={`relative h-[126px] w-full overflow-hidden bg-gradient-to-b ${cfg.glow}`}>
        <GamePreview3D kind={cfg.kind} pointerRef={ptr.ref} className="h-full w-full" />
        <span
          aria-hidden
          className="pointer-events-none absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-black/45 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white/90 backdrop-blur-md"
        >
          <Sparkles className="h-3 w-3" style={{ color: cfg.accent }} />
          3D Live
        </span>
        {locked && (
          <span
            data-testid="pro-badge"
            data-locked="true"
            className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-black/75 px-2.5 py-0.5 text-[10px] font-bold text-[#FFD60A] backdrop-blur-md"
          >
            <Lock aria-hidden className="h-3 w-3" />
            PRO
          </span>
        )}
      </div>

      {/* Info footer */}
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-[16px] font-extrabold tracking-[-0.02em] text-ink">{t(game.nameKey)}</span>
          <ArrowRight aria-hidden className="h-4 w-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-ink" />
        </div>
        <p className="mt-1 line-clamp-2 text-[12px] font-medium leading-snug text-muted">{t(cfg.taglineKey)}</p>
        <div className="mt-auto flex items-center justify-between gap-2 pt-3 text-[12px] font-bold">
          <span style={{ color: cfg.accent }}>{t(cfg.ctaKey)}</span>
          {metaText && <span className="truncate text-[11px] font-semibold tabular-nums text-muted">{metaText}</span>}
        </div>
      </div>
    </button>
  );
};

export const WeeklyBossBanner: React.FC<{
  stats: UserStats;
  isPro: boolean;
  onOpenGame: (game: GameDefinition) => void;
  onOpenLeaderboard?: () => void;
  onOpenGames?: () => void;
  variant?: 'home' | 'launcher';
  compact?: boolean;
  ctaTestId?: string;
  showPixelArenaTag?: boolean;
}> = ({ stats, isPro, onOpenGame, onOpenLeaderboard, onOpenGames, variant = 'home', compact = false, ctaTestId, showPixelArenaTag = false }) => {
  const { t, locale } = useLocale();
  const weekKey = useMemo(() => isoWeekKey(localDateString()), []);
  const weekNum = useMemo(() => weekNumberOf(weekKey), [weekKey]);
  const dateRange = useMemo(() => weekDateRange(), []);
  const weeklyBoss = useMemo(() => bossForWeek(weekKey), [weekKey]);
  const countdown = useMemo(() => weekCountdown(new Date()), []);
  const bossRecord = stats.boss?.[weekKey];
  const hydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
  const arenaStore = useMemo(() => (hydrated ? loadArenaStore() : DEFAULT_ARENA_STORE), [hydrated]);
  const community = useMemo(() => getCommunityEnergy(arenaStore.history, weekKey), [arenaStore.history, weekKey]);
  const resumeIdx = arenaStore.activeRun && !arenaStore.activeRun.done ? arenaStore.activeRun.index + 1 : null;
  const bossGame = useMemo(() => GAMES.find((g) => g.id === 'weekly-boss'), []);
  if (!bossGame) return null;
  const bossLocked = bossGame.access === 'pro' && !isPro;

  const bossHpPct = bossRecord?.defeated ? 100 : Math.max(8, community.pct);
  const ctaText = bossLocked
    ? t('Mở khóa & Khiêu chiến')
    : resumeIdx
    ? locale === 'en'
      ? `Resume Q${resumeIdx}`
      : `Tiếp tục câu ${resumeIdx}`
    : bossRecord?.defeated
    ? t('Đánh lại phá kỷ lục')
    : locale === 'en'
    ? '⚔️ Battle Boss Now'
    : '⚔️ Chiến Trùm Ngay';

  return (
    <div
      data-testid="weekly-boss-banner"
      data-boss-id={weeklyBoss.id}
      className={`group relative flex h-full flex-col justify-between overflow-hidden rounded-[26px] border-2 border-[#f5b349]/55 bg-gradient-to-br from-[#231936] via-[#1b1930] to-[#121121] text-[#fff5eb] shadow-[0_14px_36px_rgba(245,158,11,0.2)] transition hover:border-[#f5b349]/85 ${
        compact ? 'p-4 sm:p-5' : 'p-5 sm:p-6'
      }`}
    >
      {/* Ambient gold-amber radial glow */}
      <span
        aria-hidden
        className="pointer-events-none absolute -right-16 -top-16 h-60 w-60 rounded-full bg-[#f59e0b]/22 blur-3xl transition-opacity group-hover:opacity-100"
      />
      <span
        aria-hidden
        className="pointer-events-none absolute -bottom-20 left-1/4 h-48 w-48 rounded-full bg-[#f97316]/16 blur-3xl"
      />

      {/* Top status strip */}
      <div className="relative z-10 flex flex-wrap items-center gap-1.5">
        {showPixelArenaTag && (
          <span className="inline-flex items-center rounded-full bg-[#ffd46b] px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#1c1008]">
            Pixel Arena
          </span>
        )}
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f5b349]/20 px-2.5 py-1 text-[11px] font-extrabold leading-normal uppercase tracking-wide text-[#ffd580] ring-1 ring-[#f5b349]/50">
          <span aria-hidden className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#fbbf24]" />
          {t('Sự kiện tuần {n} · Đang diễn ra', { n: weekNum })}
        </span>
        <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-bold leading-normal text-white/90 tabular-nums">
          <Clock aria-hidden className="h-3 w-3 text-[#ffd580]" />
          {countdown.days > 0
            ? t('Còn {d} ngày {h} giờ', { d: countdown.days, h: countdown.hours })
            : t('Còn {h} giờ', { h: Math.max(1, countdown.hours) })}
        </span>
        {!compact && (
          <span className="hidden rounded-full bg-white/[0.07] px-2.5 py-0.5 text-[10.5px] font-semibold text-white/70 sm:inline-flex">
            {dateRange}
          </span>
        )}
        {bossRecord?.defeated && (
          <span className="inline-flex items-center gap-1 rounded-full bg-[#30D158]/20 px-2.5 py-0.5 text-[10.5px] font-bold text-[#30D158]">
            <CheckCircle2 aria-hidden className="h-3 w-3" />
            {t('Đã hạ gục tuần này')}
          </span>
        )}
        {bossLocked && (
          <span
            data-testid="pro-badge"
            data-locked="true"
            className="inline-flex items-center gap-1 rounded-full bg-[#FFD60A]/15 px-2.5 py-0.5 text-[10.5px] font-bold text-[#FFD60A]"
          >
            <Lock aria-hidden className="h-3 w-3" />
            PRO
          </span>
        )}
      </div>

      {/* Main Hero split: Boss info left + Pixel-art stage right */}
      <div className={`relative z-10 grid grid-cols-1 items-center ${compact ? 'my-3 gap-3.5 sm:grid-cols-12' : 'my-3.5 gap-5 lg:grid-cols-12'}`}>
        <div className={`min-w-0 ${compact ? 'sm:col-span-7' : 'lg:col-span-7'}`}>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h2 className={`font-black leading-[1.08] tracking-[-0.03em] ${compact ? 'text-[22px] sm:text-[26px]' : 'text-[26px] sm:text-[30px]'}`}>
              <span aria-hidden className="mr-1.5">{weeklyBoss.badgeEmoji}</span>
              {t('Trùm cuối tuần')}:{' '}
              <span style={{ color: weeklyBoss.accentColor }}>{weeklyBoss.name}</span>
            </h2>
            <span className="inline-flex items-center rounded-full border border-white/15 bg-white/10 px-2 py-0.5 text-[10.5px] font-bold text-white/90">
              {weeklyBoss.zone}
            </span>
          </div>

          <div className={`mt-2.5 flex items-start gap-2 rounded-2xl border border-[#f5b349]/25 bg-white/[0.06] px-3 py-2 text-[#fff3e9]/90 ${compact ? 'text-[12px] leading-snug' : 'max-w-xl text-[12.5px] leading-relaxed'}`}>
            <Sparkles aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#f5b349]" />
            <p className={compact ? 'line-clamp-2' : undefined}>
              <strong className="text-[#ffd580]">{weeklyBoss.skillName}:</strong> {weeklyBoss.skillDesc}
            </p>
          </div>

          {/* Boss HP & Weekly progress bar */}
          <div className="mt-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold">
              <span className="inline-flex items-center gap-1.5 text-[#ffd580] tabular-nums">
                <Flame aria-hidden className="h-3.5 w-3.5 text-[#fb923c]" />
                {bossRecord?.defeated
                  ? t('HP: 0/{max} (Đã hạ)', { max: formatInt(BOSS_HP, locale) })
                  : `${locale === 'en' ? 'Gate Energy' : 'Cổng thành'}: ${formatInt(community.total, locale)} / ${formatInt(community.target, locale)}`}
              </span>
              {bossRecord && bossRecord.best > 0 ? (
                <span className="inline-flex items-center gap-1 text-[#FFD60A] tabular-nums">
                  <Trophy aria-hidden className="h-3 w-3" />
                  {t('Kỷ lục tuần: {n} điểm', { n: formatInt(bossRecord.best, locale) })}
                </span>
              ) : (
                <span className="text-[10.5px] font-semibold text-white/65 tabular-nums">
                  HP {formatInt(BOSS_HP, locale)}
                </span>
              )}
            </div>
            <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-white/15" aria-hidden>
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${bossHpPct}%`,
                  background: bossRecord?.defeated
                    ? 'linear-gradient(90deg, #30D158, #34D399)'
                    : 'linear-gradient(90deg, #f59e0b, #fbbf24, #fb923c)',
                }}
              />
            </div>
          </div>
        </div>

        {/* Pixel-Art Stage */}
        <div className={compact ? 'sm:col-span-5' : 'lg:col-span-5'}>
          <div
            className={`relative w-full overflow-hidden rounded-[20px] border border-[#f5b349]/40 bg-[#17152a] shadow-[inset_0_0_28px_rgba(0,0,0,0.55)] ${
              compact ? 'h-[145px] sm:h-[172px]' : 'min-h-[170px] sm:min-h-[200px] lg:min-h-[215px]'
            }`}
          >
            <div className="pointer-events-none absolute inset-0">
              <ValleyDragonCanvas
                mode={arenaStore.mode}
                bossId="ash-dragon"
                className="h-full w-full"
              />
            </div>
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0"
              style={{
                background: 'radial-gradient(circle at 50% 45%, transparent 55%, rgba(19,18,34,0.55) 100%)',
              }}
            />
            <span
              aria-hidden
              className="pointer-events-none absolute bottom-2 right-2 rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-bold text-[#ffd580] backdrop-blur-sm"
            >
              {weeklyBoss.badgeEmoji} {weeklyBoss.name}
            </span>
          </div>
        </div>
      </div>

      {/* Action CTA Row */}
      <div className="relative z-10 flex flex-wrap items-center gap-2">
        <button
          type="button"
          data-testid={ctaTestId ?? 'weekly-boss-cta'}
          onClick={() => onOpenGame(bossGame)}
          aria-label={variant === 'launcher' ? `${t('Khiêu chiến ngay')} — ${weeklyBoss.name}` : t(bossGame.nameKey)}
          className="inline-flex h-10 items-center gap-2 rounded-full bg-gradient-to-r from-[#f59e0b] via-[#fbbf24] to-[#f97316] px-5 text-[13.5px] font-black text-[#1e1204] shadow-[0_0_24px_rgba(251,191,36,0.5)] transition hover:brightness-105 active:scale-95"
        >
          {bossLocked ? <Lock aria-hidden className="h-4 w-4" /> : null}
          <span>{ctaText}</span>
          <ArrowRight aria-hidden className="h-4 w-4" />
        </button>
        {onOpenLeaderboard && (
          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="inline-flex h-10 items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3.5 text-[12px] font-bold text-white/95 transition hover:bg-white/20 active:scale-95"
          >
            <Trophy aria-hidden className="h-3.5 w-3.5 text-[#FFD60A]" />
            <span>{compact ? (locale === 'en' ? '🏆 Ranks' : '🏆 BXH') : t('Bảng xếp hạng')}</span>
          </button>
        )}
        {onOpenGames && (
          <button
            type="button"
            onClick={onOpenGames}
            className="inline-flex h-10 items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3.5 text-[12px] font-bold text-white/95 transition hover:bg-white/20 active:scale-95"
          >
            <span>{locale === 'en' ? '🎮 Games' : '🎮 Kho Game'}</span>
          </button>
        )}
      </div>
    </div>
  );
};

interface FlagshipPixelCardSpec {
  id: PixelArenaId;
  titleKey: string;
  taglineKey: string;
  ctaKey: string;
  accent: string;
  stageBg: string;
  ctaBg: string;
  badgeText: string;
}

const FLAGSHIP_PIXEL_CARDS: readonly FlagshipPixelCardSpec[] = [
  {
    id: 'endless',
    titleKey: 'Tháp Sinh Tồn Pixel',
    taglineKey: 'Phản xạ tốc độ cao, phá kỷ lục sinh tồn',
    ctaKey: 'Chơi ngay',
    accent: '#C98BFF',
    stageBg: 'from-[#3B1764] via-[#21123B] to-[#12101F]',
    ctaBg: 'bg-[#9333EA] text-white hover:bg-[#A855F7]',
    badgeText: 'Pixel Arena',
  },
  {
    id: 'lane-runner',
    titleKey: 'Đường Đua Pixel',
    taglineKey: 'Lướt 3 làn tốc độ, né chướng ngại chọn đúng từ',
    ctaKey: 'Chơi ngay',
    accent: '#38BDF8',
    stageBg: 'from-[#0B3A63] via-[#102642] to-[#0B1526]',
    ctaBg: 'bg-[#0284C7] text-white hover:bg-[#0EA5E9]',
    badgeText: 'Pixel Arena',
  },
  {
    id: 'wordle',
    titleKey: 'Mật Mã Cổ Ngữ Pixel',
    taglineKey: 'Giải mã cổ ngữ 5 chữ cái, mở rương kho báu mỗi ngày',
    ctaKey: 'Chơi ngay',
    accent: '#FACC15',
    stageBg: 'from-[#47330A] via-[#2B1F0B] to-[#16120B]',
    ctaBg: 'bg-[#D97706] text-white hover:bg-[#F59E0B]',
    badgeText: 'Pixel Arena',
  },
];

/** 2x2 large banner grid for Home "Đấu Trường Từ Vựng": 3 Flagship Pixel Arenas + Bản đồ phiêu lưu 3D */
export const QuickGameGrid4: React.FC<{
  stats: UserStats;
  isPro: boolean;
  gameOfDay?: GameDefinition;
  onPlayGameOfDay?: () => void;
  onOpenGame: (game: GameDefinition) => void;
  onOpenGames?: () => void;
  onOpenLeaderboard?: () => void;
}> = ({ stats, isPro, gameOfDay, onPlayGameOfDay, onOpenGame, onOpenGames, onOpenLeaderboard }) => {
  const { t, locale } = useLocale();
  const adventurePtr = usePointerParallax();
  const hydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  const arenaMetas = useMemo<Record<PixelArenaId, PixelArenaMeta>>(() => {
    if (!hydrated) {
      return {
        'weekly-boss': createDefaultArenaMeta(),
        endless: createDefaultArenaMeta(),
        'lane-runner': createDefaultArenaMeta(),
        wordle: createDefaultArenaMeta(),
      };
    }
    return {
      'weekly-boss': loadArenaMeta('weekly-boss'),
      endless: loadArenaMeta('endless'),
      'lane-runner': loadArenaMeta('lane-runner'),
      wordle: loadArenaMeta('wordle'),
    };
  }, [hydrated]);

  const pixelCards = useMemo(
    () =>
      FLAGSHIP_PIXEL_CARDS.map((spec) => ({
        spec,
        game: GAMES.find((g) => g.id === spec.id),
      })).filter((x): x is { spec: FlagshipPixelCardSpec; game: GameDefinition } => !!x.game),
    []
  );

  const adventureCfg = DEMO_CARDS[0];
  const adventureGame = useMemo(() => GAMES.find((g) => g.id === 'adventure'), []);
  const adventureLocked = !!adventureGame && adventureGame.access === 'pro' && !isPro;
  const linkBtn = 'rounded-full px-1 text-[13px] font-semibold text-accent transition hover:underline';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-[19px] font-extrabold tracking-[-0.02em] text-ink sm:text-[21px]">
            {t('Đấu Trường Từ Vựng')}
          </h2>
          {gameOfDay && onPlayGameOfDay && (
            <button
              type="button"
              data-testid="game-of-day"
              onClick={onPlayGameOfDay}
              className="inline-flex h-8 items-center gap-1.5 rounded-full bg-soft px-3.5 text-[12px] font-bold text-ink transition hover:brightness-110 active:scale-95"
            >
              {gameOfDay.access === 'pro' && !isPro ? <Lock aria-hidden className="h-3.5 w-3.5 text-muted" /> : <Play aria-hidden className="h-3.5 w-3.5 text-accent" />}
              {t('Gợi ý hôm nay: {name}', { name: t(gameOfDay.nameKey) })}
            </button>
          )}
        </div>
        <span className="flex items-center gap-3">
          {onOpenLeaderboard && (
            <button type="button" onClick={onOpenLeaderboard} className={linkBtn}>
              {t('Bảng xếp hạng')} →
            </button>
          )}
          {onOpenGames && (
            <button type="button" onClick={onOpenGames} data-testid="all-modes" className={linkBtn}>
              {t('Tất cả {n} chế độ', { n: GAMES.length })} →
            </button>
          )}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {pixelCards.map(({ spec, game }) => {
          const locked = game.access === 'pro' && !isPro;
          const meta = arenaMetas[spec.id];
          const bestScore =
            spec.id === 'endless'
              ? Math.max(meta.bestScore, stats.bestEndless ?? 0)
              : meta.bestScore;
          const metaText =
            bestScore > 0
              ? t('Kỷ lục {n}', { n: formatInt(bestScore, locale) })
              : undefined;

          return (
            <button
              key={game.id}
              type="button"
              data-testid={`demo-card-${game.id}`}
              onClick={() => onOpenGame(game)}
              aria-label={t(spec.titleKey)}
              className="group relative flex flex-col overflow-hidden rounded-[24px] border border-line/85 bg-soft/80 text-left shadow-sm transition duration-200 hover:-translate-y-1 hover:border-line hover:bg-soft hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] active:scale-[0.99]"
            >
              <div className={`relative h-32 w-full overflow-hidden bg-gradient-to-br sm:h-36 ${spec.stageBg}`}>
                {spec.id === 'endless' && (
                  <SurvivalTowerCanvas
                    mode="lobby"
                    wave={1}
                    hearts={3}
                    combo={0}
                    reduceMotion
                    className="h-full w-full"
                  />
                )}
                {spec.id === 'lane-runner' && (
                  <LanePixelCanvas
                    laneCount={3}
                    selectedLane={1}
                    character="fox"
                    isPlaying={false}
                    paused
                    className="h-full w-full"
                  />
                )}
                {spec.id === 'wordle' && (
                  <CipherTempleCanvas
                    state="idle"
                    progress={2}
                    maxProgress={6}
                    streak={meta.bestMetric}
                    reduceMotion
                    className="h-full w-full"
                  />
                )}
                <span
                  aria-hidden
                  className="pointer-events-none absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-black/55 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white/95 backdrop-blur-md"
                >
                  <Sparkles className="h-3 w-3" style={{ color: spec.accent }} />
                  {spec.badgeText}
                </span>
                {locked && (
                  <span
                    data-testid="pro-badge"
                    data-locked="true"
                    className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-black/75 px-2.5 py-0.5 text-[10px] font-bold text-[#FFD60A] backdrop-blur-md"
                  >
                    <Lock aria-hidden className="h-3 w-3" />
                    PRO
                  </span>
                )}
              </div>

              <div className="flex flex-1 flex-col p-4 sm:p-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="block truncate text-[18px] font-extrabold tracking-[-0.02em] text-ink">
                      {t(spec.titleKey)}
                    </span>
                    <p className="mt-1 line-clamp-2 text-[13px] font-medium leading-snug text-muted">
                      {t(spec.taglineKey)}
                    </p>
                  </div>
                </div>
                <div className="mt-auto flex items-center justify-between gap-2 pt-3.5">
                  {metaText ? (
                    <span
                      data-testid={`arena-record-${game.id}`}
                      className="inline-flex items-center gap-1 truncate rounded-full bg-surface px-2.5 py-1 text-[11.5px] font-bold tabular-nums text-muted"
                    >
                      <Trophy aria-hidden className="h-3.5 w-3.5 text-[#F59E0B]" />
                      {metaText}
                    </span>
                  ) : (
                    <span className="text-[11.5px] font-semibold text-muted">{spec.badgeText}</span>
                  )}
                  <span
                    className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-4 text-[12.5px] font-extrabold transition group-hover:brightness-110 ${spec.ctaBg}`}
                  >
                    {t(spec.ctaKey)}
                    <ArrowRight aria-hidden className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </div>
              </div>
            </button>
          );
        })}

        {adventureGame && (
          <button
            type="button"
            data-testid={`demo-card-${adventureGame.id}`}
            onClick={() => onOpenGame(adventureGame)}
            onPointerMove={adventurePtr.onPointerMove}
            onPointerLeave={adventurePtr.onPointerLeave}
            aria-label={t(adventureGame.nameKey)}
            className="group relative flex flex-col overflow-hidden rounded-[24px] border border-line/85 bg-soft/80 text-left shadow-sm transition duration-200 hover:-translate-y-1 hover:border-line hover:bg-soft hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] active:scale-[0.99]"
          >
            <div className="relative h-32 w-full overflow-hidden bg-gradient-to-br from-[#1C3E8C] via-[#172857] to-[#0E162B] sm:h-36">
              <GamePreview3D kind={adventureCfg.kind} pointerRef={adventurePtr.ref} className="h-full w-full" />
              <span
                aria-hidden
                className="pointer-events-none absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-black/55 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white/95 backdrop-blur-md"
              >
                <Sparkles className="h-3 w-3" style={{ color: adventureCfg.accent }} />
                3D Voxel
              </span>
              {adventureLocked && (
                <span
                  data-testid="pro-badge"
                  data-locked="true"
                  className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-black/75 px-2.5 py-0.5 text-[10px] font-bold text-[#FFD60A] backdrop-blur-md"
                >
                  <Lock aria-hidden className="h-3 w-3" />
                  PRO
                </span>
              )}
            </div>

            <div className="flex flex-1 flex-col p-4 sm:p-5">
              <div className="min-w-0">
                <span className="block truncate text-[18px] font-extrabold tracking-[-0.02em] text-ink">
                  {t(adventureGame.nameKey)}
                </span>
                <p className="mt-1 line-clamp-2 text-[13px] font-medium leading-snug text-muted">
                  {t(adventureCfg.taglineKey)}
                </p>
              </div>
              <div className="mt-auto flex items-center justify-between gap-2 pt-3.5">
                <span className="text-[11.5px] font-semibold text-muted">3D Voxel</span>
                <span className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-[#2563EB] px-4 text-[12.5px] font-extrabold text-white transition group-hover:bg-[#3B82F6]">
                  {t('Chơi ngay')}
                  <ArrowRight aria-hidden className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </div>
            </div>
          </button>
        )}
      </div>
    </div>
  );
};

export const QuickPracticeShowcase: React.FC<QuickPracticeShowcaseProps> = ({
  stats,
  isPro,
  gameOfDay,
  onPlayGameOfDay,
  onOpenGame,
  onOpenGames,
  onOpenLeaderboard,
  variant = 'home',
}) => {
  const { t, locale } = useLocale();
  const bossPtr = usePointerParallax();

  const weekKey = useMemo(() => isoWeekKey(localDateString()), []);
  const bossLook = useMemo(() => bossFor(weekKey), [weekKey]);
  const countdown = useMemo(() => weekCountdown(new Date()), []);
  const bossRecord = stats.boss?.[weekKey];
  const weekMisses = Object.keys(stats.weeklyMisses?.[weekKey] ?? {}).length;

  const bossGame = useMemo(() => GAMES.find((g) => g.id === 'weekly-boss'), []);
  const wordleGame = useMemo(() => GAMES.find((g) => g.id === 'wordle'), []);
  const demoCards = useMemo(
    () =>
      DEMO_CARDS.map((cfg) => ({ cfg, game: GAMES.find((g) => g.id === cfg.id) })).filter(
        (x): x is { cfg: DemoCardConfig; game: GameDefinition } => !!x.game
      ),
    []
  );

  const bossLocked = !!bossGame && bossGame.access === 'pro' && !isPro;
  const linkBtn = 'rounded-full px-1 text-[13px] font-semibold text-accent transition hover:underline';

  return (
    <div className="space-y-4">
      {/* Header row (shown on Home; Launcher has its own page header) */}
      {variant === 'home' && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <p className="widget-label">{t('Luyện nhanh')}</p>
            {gameOfDay && onPlayGameOfDay && (
              <button
                type="button"
                data-testid="game-of-day"
                onClick={onPlayGameOfDay}
                className="inline-flex h-8 items-center gap-1.5 rounded-full bg-soft px-3.5 text-[12px] font-bold text-ink transition hover:brightness-110 active:scale-95"
              >
                {gameOfDay.access === 'pro' && !isPro ? <Lock aria-hidden className="h-3.5 w-3.5 text-muted" /> : <Play aria-hidden className="h-3.5 w-3.5 text-accent" />}
                {t('Gợi ý hôm nay: {name}', { name: t(gameOfDay.nameKey) })}
              </button>
            )}
          </div>
          <span className="flex items-center gap-3">
            {onOpenLeaderboard && (
              <button type="button" onClick={onOpenLeaderboard} className={linkBtn}>
                {t('Bảng xếp hạng')} →
              </button>
            )}
            {onOpenGames && (
              <button type="button" onClick={onOpenGames} data-testid="all-modes" className={linkBtn}>
                {t('Tất cả {n} chế độ', { n: GAMES.length })} →
              </button>
            )}
          </span>
        </div>
      )}

      {/* 1. Banner Sự kiện đặc biệt: Trùm cuối tuần với mô hình 3D Three.js */}
      {bossGame && (
        <div
          data-testid="weekly-boss-banner"
          onPointerMove={bossPtr.onPointerMove}
          onPointerLeave={bossPtr.onPointerLeave}
          className="group relative overflow-hidden rounded-[26px] border border-[#FF453A]/35 bg-gradient-to-br from-[#2B0C14] via-[#1B0E18] to-[#12121A] p-5 text-white shadow-[0_14px_36px_-18px_rgba(255,69,58,0.55)] transition hover:border-[#FF453A]/60"
        >
          {/* Ambient radial glow */}
          <span
            aria-hidden
            className="pointer-events-none absolute -right-12 -top-12 h-56 w-56 rounded-full bg-[#FF453A]/20 blur-3xl transition-opacity group-hover:opacity-90"
          />
          <span
            aria-hidden
            className="pointer-events-none absolute -bottom-16 left-1/3 h-44 w-44 rounded-full bg-[#FF9F0A]/15 blur-3xl"
          />

          <div className="relative grid grid-cols-1 items-center gap-4 md:grid-cols-[1fr_210px]">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FF453A]/20 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[#FF6961] ring-1 ring-[#FF453A]/40">
                  <span aria-hidden className="h-2 w-2 animate-pulse rounded-full bg-[#FF453A]" />
                  {t('Sự kiện tuần này')}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-bold text-white/85 tabular-nums">
                  <Clock aria-hidden className="h-3.5 w-3.5 text-[#FFD60A]" />
                  {countdown.days > 0
                    ? t('Còn {d} ngày {h} giờ', { d: countdown.days, h: countdown.hours })
                    : t('Còn {h} giờ', { h: Math.max(1, countdown.hours) })}
                </span>
                {bossLocked && (
                  <span
                    data-testid="pro-badge"
                    data-locked="true"
                    className="inline-flex items-center gap-1 rounded-full bg-[#FFD60A]/15 px-2.5 py-1 text-[11px] font-bold text-[#FFD60A]"
                  >
                    <Lock aria-hidden className="h-3 w-3" />
                    PRO
                  </span>
                )}
              </div>

              <div className="mt-2.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h3 className="text-[22px] font-extrabold leading-tight tracking-[-0.02em] sm:text-[26px]">
                  {t('Trùm cuối tuần')}: <span className="text-[#FFD60A]">{bossLook.name}</span>
                </h3>
                {bossRecord?.defeated && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#30D158]/20 px-2.5 py-0.5 text-[11px] font-bold text-[#30D158]">
                    <CheckCircle2 aria-hidden className="h-3.5 w-3.5" />
                    {t('Đã hạ gục tuần này')}
                  </span>
                )}
              </div>

              <p className="mt-1.5 max-w-xl text-[13px] font-medium text-white/75">
                {weekMisses > 0
                  ? t('Gồm {n} từ bạn hay nhầm trong tuần này. Trả lời đúng liên tiếp để tăng sát thương combo và hạ gục trùm.', { n: weekMisses })
                  : t('Đấu trùm theo tuần bằng các từ hay sai nhất của bạn. Combo càng dài, sát thương càng lớn.')}
              </p>

              {/* HP Bar & Record */}
              <div className="mt-3 max-w-md">
                <div className="flex items-center justify-between text-[11px] font-bold">
                  <span className="inline-flex items-center gap-1 text-[#FF6961]">
                    <Flame aria-hidden className="h-3.5 w-3.5" />
                    {bossRecord?.defeated ? t('HP: 0/{max} (Đã hạ)', { max: formatInt(BOSS_HP, locale) }) : t('HP Trùm: {max}', { max: formatInt(BOSS_HP, locale) })}
                  </span>
                  {bossRecord && bossRecord.best > 0 && (
                    <span className="inline-flex items-center gap-1 text-[#FFD60A] tabular-nums">
                      <Trophy aria-hidden className="h-3.5 w-3.5" />
                      {t('Kỷ lục tuần: {n} điểm', { n: formatInt(bossRecord.best, locale) })}
                    </span>
                  )}
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-white/15" aria-hidden>
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: bossRecord?.defeated ? '100%' : '100%',
                      background: bossRecord?.defeated ? 'linear-gradient(90deg,#30D158,#34D399)' : 'linear-gradient(90deg,#FF453A,#FF9F0A)',
                    }}
                  />
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  data-testid="weekly-boss-cta"
                  onClick={() => onOpenGame(bossGame)}
                  aria-label={variant === 'launcher' ? `${t('Khiêu chiến ngay')} — ${bossLook.name}` : t(bossGame.nameKey)}
                  className="inline-flex h-10 items-center gap-2 rounded-full bg-gradient-to-r from-[#FF453A] to-[#FF6B35] px-5 text-[13px] font-extrabold text-white shadow-[0_8px_20px_-6px_rgba(255,69,58,0.85)] transition hover:brightness-110 active:scale-95"
                >
                  {bossLocked ? <Lock aria-hidden className="h-4 w-4" /> : <Swords aria-hidden className="h-4 w-4" />}
                  {bossLocked
                    ? t('Mở khóa & Khiêu chiến')
                    : bossRecord?.defeated
                    ? t('Đánh lại phá kỷ lục')
                    : t('Khiêu chiến ngay')}
                  <ArrowRight aria-hidden className="h-4 w-4" />
                </button>
                {onOpenLeaderboard && (
                  <button
                    type="button"
                    onClick={onOpenLeaderboard}
                    className="inline-flex h-10 items-center gap-1.5 rounded-full bg-white/10 px-4 text-[12px] font-bold text-white/90 transition hover:bg-white/20 active:scale-95"
                  >
                    <Trophy aria-hidden className="h-3.5 w-3.5 text-[#FFD60A]" />
                    {t('Bảng xếp hạng')}
                  </button>
                )}
              </div>
            </div>

            {/* 3D Live Boss Monster */}
            <div className="relative mx-auto flex h-[150px] w-[200px] items-center justify-center md:h-[168px] md:w-[210px]">
              <GamePreview3D kind="boss" bossLook={bossLook} pointerRef={bossPtr.ref} className="h-full w-full" />
            </div>
          </div>
        </div>
      )}

      {/* 2. Hàng 3 thẻ demo Three.js 3D: Bản đồ phiêu lưu · Vườn từ vựng · Sinh tồn vô tận */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
        {demoCards.map(({ cfg, game }) => {
          const locked = game.access === 'pro' && !isPro;
          const metaText =
            game.id === 'endless' && (stats.bestEndless ?? 0) > 0
              ? t('Kỷ lục {n}', { n: formatInt(stats.bestEndless ?? 0, locale) })
              : undefined;
          return <DemoGameCard key={game.id} cfg={cfg} game={game} locked={locked} metaText={metaText} variant={variant} onOpen={onOpenGame} />;
        })}
      </div>

      {/* 3. Lối tắt phụ gọn cho Đoán từ mỗi ngày (giữ đủ 5 chế độ nhanh) */}
      {wordleGame && variant === 'home' && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[20px] bg-soft/60 px-4 py-2.5">
          <div className="flex items-center gap-2.5 text-[13px]">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FFD60A] text-[#1C1400]">
              <Grid3x3 aria-hidden className="h-4 w-4" />
            </span>
            <div>
              <span className="font-bold text-ink">{t(wordleGame.nameKey)}</span>
              <span className="ml-2 hidden text-[12px] font-medium text-muted sm:inline">
                {t('Thử thách đoán từ 5 chữ cái mỗi ngày')}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onOpenGame(wordleGame)}
            aria-label={t(wordleGame.nameKey)}
            className="inline-flex h-8 items-center gap-1 rounded-full bg-surface px-3.5 text-[12px] font-bold text-ink transition hover:brightness-110 active:scale-95"
          >
            {t('Chơi hôm nay')}
            <ArrowRight aria-hidden className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
