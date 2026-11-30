'use client';

import React, { useState } from 'react';
import type { LevelBand, Topic, UserStats, VocabWord } from '@/types/vocab';
import type { GameDefinition } from '@/games/types';
import type { Suggestion } from '@/lib/suggest';
import { GAMES } from '@/games/registry';
import { DAILY_BONUS_XP, StorageService } from '@/services/storageService';
import { soundService } from '@/services/soundService';
import { useLocale } from '@/i18n/LocaleProvider';
import { ACCURACY_TARGET } from '@/lib/dashboardStats';
import { formatInt } from '@/lib/format';
import { buildDashboardModel, dashboardHeadline } from '@/lib/dashboardModel';
import { BAND_COLOR, BAND_LABEL } from '@/config/bandColors';
import { FREE_DAILY_WORDS, FREE_RESCUE_PER_DAY, SHIELD_COST_XP } from '@/config/pricing';
import { TIER_NAMES, type LeagueData, zoneOf } from '@/services/leagueService';
import { TierBadge } from '@/components/LeagueModal';
import { Mascot } from '@/components/Mascot';
import { fadingWordIds, forecastRemembered, memorySnapshot, rescueMinutes } from '@/lib/memory';
import { buildRoadmap, todayPlan } from '@/lib/roadmap';
import { EntitlementService } from '@/services/entitlementService';
import { shopItem } from '@/config/shop';
import { TodayPlanCard } from '@/components/roadmap/TodayPlanCard';
import { ExamGoalCard } from '@/components/examroom/ExamGoalCard';
import { Bar, CountUp, Ring, Widget, WidgetLabel } from '@/components/widgets/primitives';
import { ArrowRight, Brain, Check, Flame, Lock, Play, Plus, Share2, Shield, Trophy, Volume2 } from 'lucide-react';

export interface DashboardProps {
  stats: UserStats;
  topics: Topic[];
  isPro: boolean;
  remaining: number;
  dueCount: number;
  suggestion: Suggestion;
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
  /** Mở Phòng thi (thẻ luyện thi cho người ôn TOEIC, VSTEP) */
  onOpenExamRoom?: () => void;
}

/** Game không gắn với chủ đề: bấm là chơi ngay. Màu đặc, icon trắng (trừ vàng dùng icon tối) */
const QUICK_GAMES: { id: string; color: string; ink: string }[] = [
  { id: 'adventure', color: '#2B5CFF', ink: '#fff' },
  { id: 'weekly-boss', color: '#FF453A', ink: '#fff' },
  { id: 'wordle', color: '#FFD60A', ink: '#1C1400' },
  { id: 'garden', color: '#30D158', ink: '#04210F' },
  { id: 'endless', color: '#AF52DE', ink: '#fff' },
];

const POS: Record<VocabWord['partOfSpeech'], string> = { noun: 'n.', verb: 'v.', adjective: 'adj.', adverb: 'adv.', phrase: 'phr.' };
const DAY_KEYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

const linkBtn = 'rounded-full px-1 text-[13px] font-semibold text-accent transition hover:underline';
const ghostPill = 'inline-flex h-11 items-center justify-center gap-1.5 rounded-full px-5 text-[14px] font-semibold transition active:scale-95';

/** Tổng quan: lưới widget bento 4 cột, mỗi widget một con số hoặc một tiêu đề lớn */
export const Dashboard: React.FC<DashboardProps> = (props) => {
  const { stats, topics, isPro, remaining, dueCount, suggestion, gameOfDay, onStatsUpdate, onStudySuggestion, onReview, onRescue, onOpenReport, onSetGoal, onOpenRoadmap, onStudyTopic, onPlayGameOfDay, onOpenNotebook, onOpenCustomVocab, onOpenGame, onOpenBand, onBrowseLevels, onOpenGames, onUpgrade, onOpenLeaderboard, profileName, showWelcome, onOpenProfiles, leagueMode = 'off', league, onOpenLeague, onSignIn, onBuyShield, onShare, onOpenShop, onOpenExamRoom } = props;
  const { t, locale, meaning } = useLocale();
  const m = buildDashboardModel(stats, topics, dueCount);
  const [hardIdx, setHardIdx] = useState(0);

  // Trí nhớ: số từ thực sự còn nhớ (giảm dần theo thời gian), từ sắp quên cần cứu
  const mem = memorySnapshot(stats.srs, m.today);
  const rescueCount = fadingWordIds(stats.srs, m.today).length;
  const rescueLeft = isPro ? Infinity : Math.max(0, FREE_RESCUE_PER_DAY - StorageService.getRescueToday(stats));
  const forecast7 = forecastRemembered(stats.srs, m.today, 7);

  // Lộ trình theo mục tiêu: tính lại từ tiến độ thật mỗi lần mở
  const plan = stats.goal ? buildRoadmap(topics, stats.goal, stats.completedWordIds, m.today, EntitlementService.getLockedTopicIds(topics, isPro)) : undefined;
  const todayItems = todayPlan({ rescueCount, daily: plan?.daily ?? 0, killsToday: m.kills, keysToday: stats.history?.[m.today]?.keys ?? 0 });

  const head = dashboardHeadline(m, dueCount);
  const dateLabel = new Date(`${m.today}T12:00:00`).toLocaleDateString(locale === 'en' ? 'en-US' : 'vi-VN', { weekday: 'long', day: 'numeric', month: 'long' });
  const quickGames = QUICK_GAMES.map((q) => ({ ...q, game: GAMES.find((g) => g.id === q.id) })).filter((q): q is typeof q & { game: GameDefinition } => !!q.game);

  // Widget chính: gợi ý việc nên làm tiếp theo
  let eyebrow: string;
  let title: string;
  let subtitle: string | null = null;
  let ring: { done: number; total: number } | null = null;
  let primary: { label: string; onClick: () => void };
  if (!suggestion) {
    eyebrow = t('Hôm nay');
    title = t('Bạn đã học hết các chủ đề đang mở!');
    subtitle = t('Hãy chơi game để giữ từ trong trí nhớ, hoặc chọn một cấp độ khác.');
    primary = { label: t('Xem các cấp độ'), onClick: onBrowseLevels };
  } else if (suggestion.kind === 'review') {
    eyebrow = t('Ôn tập ngắt quãng');
    title = t('{n} từ đến hạn ôn hôm nay', { n: suggestion.count });
    subtitle = t('Ôn đúng hạn là cách nhớ lâu nhất. Chỉ mất vài phút.');
    primary = { label: t('Ôn ngay'), onClick: onReview };
  } else if (suggestion.kind === 'continue') {
    eyebrow = t('Tiếp tục học');
    title = suggestion.topic.title;
    subtitle = suggestion.topic.titleVi;
    ring = { done: suggestion.done, total: suggestion.total };
    primary = { label: t('Học tiếp'), onClick: onStudySuggestion };
  } else {
    eyebrow = t('Bắt đầu chủ đề mới');
    title = suggestion.topic.title;
    subtitle = suggestion.topic.titleVi;
    ring = { done: 0, total: suggestion.total };
    primary = { label: t('Bắt đầu học'), onClick: onStudySuggestion };
  }

  // Từ khó: một thẻ mỗi lần, lật qua từng từ
  const hard = m.hardWords;
  const hi = hard.length ? Math.min(hardIdx, hard.length - 1) : 0;
  const hw = hard[hi];
  const hwWrong = hw ? stats.srs?.[hw.id]?.wrong ?? 0 : 0;

  const questText = (q: (typeof m.quests)[number]) => {
    if (q.id === 'words') return { title: t('Hạ {goal} từ', { goal: m.goal }), status: `${q.value}/${q.target}` };
    if (q.id === 'review') return { title: t('Ôn các từ đến hạn'), status: q.done ? t('Hoàn thành') : t('Còn {n} từ', { n: q.value ?? 0 }) };
    return { title: t('Đạt độ chính xác {n}% hôm nay', { n: ACCURACY_TARGET }), status: q.value === null ? t('Cần thêm lượt chơi') : `${q.value}%` };
  };
  const allDone = m.quests.every((q) => q.done);
  const titleItem = shopItem(stats.equipped?.title);
  const dayNum = (ymd: string) => ymd.slice(8);

  return (
    <div>
      <div className="mb-7 mt-2">
        <p className="widget-label">{profileName ? `${t('Chào {name}', { name: profileName })}${titleItem ? ` · ${titleItem.emoji} ${t(titleItem.nameKey)}` : ''} · ${dateLabel}` : dateLabel}</p>
        <h1 className="mt-2 max-w-4xl text-[36px] font-extrabold leading-[1.08] tracking-[-0.03em] sm:text-[48px]">{t(head.key, head.vars)}</h1>
      </div>

      {showWelcome && onOpenProfiles && (
        <div data-testid="welcome-card" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-[26px] bg-surface p-5">
          <div className="min-w-0">
            <p className="text-[16px] font-extrabold tracking-[-0.01em]">{t('Tạo hồ sơ học tập')}</p>
            <p className="mt-0.5 text-[13px] font-medium text-muted">{t('Cho mình biết tên và độ tuổi để chọn đúng cách học. Bố mẹ và con có thể dùng chung một máy.')}</p>
          </div>
          <button type="button" data-testid="welcome-start" onClick={onOpenProfiles} className={`${ghostPill} h-12 bg-[var(--pill-on-bg)] px-6 text-[15px] font-bold text-[var(--pill-on-fg)]`}>
            {t('Bắt đầu')}
            <ArrowRight aria-hidden className="h-4 w-4" />
          </button>
        </div>
      )}

      {stats.goal && onOpenExamRoom && <ExamGoalCard goal={stats.goal} onOpen={onOpenExamRoom} />}

      <div className="bento">
        {/* Tiếp tục học (2×2, xanh chủ đạo) */}
        <Widget tone="blue" className="c2 r2 flex flex-col" i={0} label={t('Gợi ý hôm nay')} testId="w-continue">
          <span aria-hidden className="blob" style={{ width: 340, height: 340, right: -90, bottom: -130 }} />
          <span aria-hidden className="blob" style={{ width: 190, height: 190, left: -70, top: -70, animationDelay: '-7s' }} />
          <div className="relative flex flex-1 flex-col">
            <WidgetLabel>{eyebrow}</WidgetLabel>
            <div className="mt-4 flex items-start justify-between gap-5">
              <div className="min-w-0">
                <h2 className="break-words text-[34px] font-extrabold leading-[1.05] tracking-[-0.03em] sm:text-[44px]" title={title}>
                  {title}
                </h2>
                {subtitle && <p className="mt-2 text-[15px] font-medium text-white/80">{subtitle}</p>}
              </div>
              {ring && (
                <Ring value={ring.total ? ring.done / ring.total : 0} size={116} stroke={12} color="#fff" track="rgb(255 255 255 / 0.25)" i={1} label={t('Đã thuộc {done}/{total} từ', { done: ring.done, total: ring.total })}>
                  <span className="widget-num text-[26px]">
                    <CountUp value={ring.done} />
                    <span className="text-[15px] font-bold text-white/70">/{ring.total}</span>
                  </span>
                  <span className="text-[11px] font-semibold text-white/80">{t('đã thuộc')}</span>
                </Ring>
              )}
            </div>
            <div className="mt-auto flex flex-wrap gap-3 pt-8">
              <button type="button" onClick={primary.onClick} className={`${ghostPill} h-12 bg-white px-6 text-[15px] font-bold text-[#1B3FD1] hover:bg-white/90`}>
                {primary.label}
                <ArrowRight aria-hidden className="h-4 w-4" />
              </button>
              {gameOfDay && (
                <button type="button" onClick={onPlayGameOfDay} className={`${ghostPill} h-12 bg-white/20 text-white hover:bg-white/30`}>
                  {gameOfDay.access === 'pro' && !isPro ? <Lock aria-hidden className="h-4 w-4" /> : <Play aria-hidden className="h-4 w-4" />}
                  {t('Game hôm nay: {name}', { name: t(gameOfDay.nameKey) })}
                </button>
              )}
            </div>
          </div>
        </Widget>

        {/* Chuỗi ngày (1×1, vàng) */}
        <Widget tone="yellow" i={1} label={t('Chuỗi ngày')} testId="w-streak">
          <div className="flex items-center justify-between">
            <WidgetLabel>{t('Chuỗi ngày')}</WidgetLabel>
            <span className="flex items-center gap-1">
              {onShare && (
                <button type="button" data-testid="share-open" onClick={onShare} aria-label={t('Chia sẻ thành tích')} title={t('Chia sẻ thành tích')} className="flex h-7 w-7 items-center justify-center rounded-full bg-[#1C1400]/10 transition hover:bg-[#1C1400]/20 active:scale-95">
                  <Share2 aria-hidden className="h-3.5 w-3.5" />
                </button>
              )}
              <Mascot mood={m.claimed ? 'cheer' : m.todayWords > 0 ? 'happy' : 'sleep'} size={40} />
              <Flame aria-hidden className="flame h-6 w-6 fill-[#FF9F0A] text-[#FF9F0A]" />
            </span>
          </div>
          <div className="mt-4 flex items-end gap-2">
            <CountUp value={m.streak} className="widget-num text-[64px]" />
            <span className="pb-2 text-[13px] font-semibold opacity-70">{t('ngày liên tiếp')}</span>
          </div>
          <ul className="mt-5 flex justify-between" aria-label={t('Các ngày đã học trong tuần')}>
            {m.dots.map((d, i) => (
              <li key={d.date} className="flex flex-col items-center gap-1.5">
                <span
                  data-testid="week-dot"
                  data-active={d.active}
                  className={`flex h-3.5 w-3.5 items-center justify-center rounded-full ${d.active ? 'bg-[#1C1400]' : 'bg-[#1C1400]/20'} ${d.isToday ? 'ring-2 ring-[#1C1400]/60 ring-offset-2 ring-offset-[#FFD60A]' : ''}`}
                >
                  {d.active && <Check aria-hidden className="h-2 w-2 text-[#FFD60A]" />}
                </span>
                <span className="text-[10px] font-semibold opacity-70">{t(DAY_KEYS[i])}</span>
              </li>
            ))}
          </ul>
          <div data-testid="shield-row" className="mt-4 flex items-center justify-between gap-2 text-[12px] font-semibold">
            <span className="inline-flex items-center gap-1.5" title={t('Khiên tự giữ chuỗi khi bạn lỡ một ngày')}>
              <Shield aria-hidden className="h-4 w-4" />
              {t('Khiên {n}/{max}', { n: stats.shields ?? 0, max: StorageService.maxShields(isPro) })}
            </span>
            {onBuyShield && (
              <button
                type="button"
                data-testid="buy-shield"
                onClick={onBuyShield}
                disabled={(stats.shields ?? 0) >= StorageService.maxShields(isPro) || StorageService.spendable(stats) < SHIELD_COST_XP}
                className="rounded-full bg-[#1C1400]/10 px-2.5 py-1 text-[11px] font-bold transition hover:bg-[#1C1400]/20 disabled:opacity-40"
              >
                {t('Mua ({n} XP)', { n: SHIELD_COST_XP })}
              </button>
            )}
          </div>
          {onOpenShop && (
            <button type="button" data-testid="shop-open" onClick={onOpenShop} className="mt-3 w-full rounded-full bg-[#1C1400]/10 px-3 py-2 text-[12px] font-bold transition hover:bg-[#1C1400]/20 active:scale-[0.98]">
              {t('Cửa hàng')} · {t('{n} XP', { n: StorageService.spendable(stats) })}
            </button>
          )}
          {stats.shieldUsed?.date === m.today && (
            <p data-testid="shield-used" className="mt-2 text-[11px] font-bold">
              {t('Khiên đã giữ chuỗi giúp bạn hôm nay')}
            </p>
          )}
        </Widget>

        {/* Hôm nay (1×1) */}
        <Widget i={2} label={t('Hôm nay')} testId="w-today">
          <WidgetLabel>{t('Hôm nay')}</WidgetLabel>
          <div className="mt-4 flex items-center gap-4">
            <Ring value={m.goal ? m.kills / m.goal : 0} size={92} stroke={11} color="var(--ok)" i={2} label={t('Mục tiêu hôm nay')}>
              <span className="widget-num text-[20px]">{m.goal ? Math.round((m.kills / m.goal) * 100) : 0}%</span>
            </Ring>
            <div className="min-w-0">
              <p className="widget-num text-[32px]">
                <CountUp value={m.kills} />
                <span className="text-[16px] font-bold text-muted">/{m.goal}</span>
              </p>
              <p className="text-[13px] font-medium text-muted">{t('từ đã hạ')}</p>
            </div>
          </div>
          <p className={`mt-4 text-[13px] font-semibold ${m.claimed ? 'text-ok' : 'text-muted'}`} data-testid="reward" data-state={m.claimed ? (allDone ? 'all' : 'claimed') : 'pending'}>
            {m.claimed ? t('Đã nhận +{xp} XP', { xp: DAILY_BONUS_XP }) : t('+{xp} XP khi đủ {goal} từ', { xp: DAILY_BONUS_XP, goal: m.goal })}
          </p>
        </Widget>

        {/* Độ chính xác (1×1) */}
        <Widget i={3} label={t('Độ chính xác')} testId="w-accuracy">
          <WidgetLabel>{t('Độ chính xác')}</WidgetLabel>
          <p className="widget-num mt-4 text-[64px]">{m.acc.pct === null ? '—' : <CountUp value={m.acc.pct} format={(n) => `${n}%`} />}</p>
          <Bar pct={m.acc.pct ?? 0} color="var(--accent)" i={3} className="mt-4" label={t('Độ chính xác')} />
          <p className="mt-2.5 text-[12px] font-medium text-muted" title={m.acc.pct === null ? t('Chưa có dữ liệu. Chơi một ván để bắt đầu.') : t('{c}/{n} lượt đúng trong 7 ngày qua. Combo kỷ lục x{combo}.', { c: m.acc.correct, n: m.acc.keys, combo: stats.highestCombo })}>
            {m.acc.pct === null ? t('Chưa có dữ liệu') : m.todayAccuracy === null ? t('7 ngày qua') : t('7 ngày qua · hôm nay {n}%', { n: m.todayAccuracy })}
          </p>
        </Widget>

        {/* Từ đã thuộc (1×1) */}
        <Widget i={4} label={t('Từ đã thuộc')} testId="w-learned">
          <WidgetLabel>{t('Từ đã thuộc')}</WidgetLabel>
          <p className="widget-num mt-4 text-[56px]">
            <CountUp value={m.learned} />
            <span className="text-[18px] font-bold text-muted">/{formatInt(m.totalWords, locale)}</span>
          </p>
          <div className="mt-4 flex gap-1" aria-hidden>
            {m.bands.map((b, i) => (
              <Bar key={b.band.id} pct={b.pct} color={BAND_COLOR[b.band.id]} i={4 + i} className="flex-1" />
            ))}
          </div>
          <p className="mt-2.5 text-[12px] font-medium text-muted">{t('Đang ôn: {n} từ', { n: m.mastery.learning })}</p>
        </Widget>

        {/* Kế hoạch hôm nay từ lộ trình (4×1), hoặc lời mời đặt mục tiêu */}
        <TodayPlanCard
          goal={stats.goal}
          plan={plan}
          items={todayItems.items}
          allDone={todayItems.allDone}
          topicTitle={plan?.nextTopic?.title}
          minutesToday={Math.floor((stats.history?.[m.today]?.ms ?? 0) / 60000)}
          onSetGoal={onSetGoal}
          onOpenRoadmap={onOpenRoadmap}
          onReview={onRescue}
          onLearn={plan?.nextTopic && onStudyTopic ? () => onStudyTopic(plan.nextTopic!) : undefined}
          onPlay={onPlayGameOfDay}
          i={4}
        />

        {/* Trí nhớ (4×1): số từ đang thực sự nhớ, tụt dần nếu bỏ học */}
        <Widget className="c4" i={5} label={t('Trí nhớ')} testId="w-memory">
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
            <div className="min-w-0">
              <WidgetLabel>
                <Brain aria-hidden className="mr-1.5 inline h-4 w-4 align-[-2px]" />
                {t('Bạn đang thực sự nhớ')}
              </WidgetLabel>
              <p className="mt-2 flex items-baseline gap-2">
                <CountUp value={mem.remembered} className="widget-num text-[56px]" />
                <span className="text-[16px] font-bold text-muted">{t('từ')}</span>
              </p>
              <p className="mt-1 text-[13px] font-medium text-muted" data-testid="memory-sub">
                {mem.total === 0 ? t('Học vài từ để bắt đầu theo dõi độ nhớ.') : t('Đã học {n} từ · {m} từ sắp quên', { n: mem.total, m: mem.fading + mem.forgotten })}
              </p>
            </div>
            <div className="flex min-w-0 flex-col items-start gap-2 sm:items-end">
              <button
                type="button"
                data-testid="rescue"
                onClick={onRescue}
                disabled={!onRescue || rescueCount === 0}
                className={`${ghostPill} h-12 bg-[var(--pill-on-bg)] px-6 text-[15px] font-bold text-[var(--pill-on-fg)] disabled:opacity-40`}
              >
                {rescueLeft === 0 ? <Lock aria-hidden className="h-4 w-4" /> : <Play aria-hidden className="h-4 w-4" />}
                {rescueCount === 0 ? t('Chưa có từ sắp quên') : t('Ôn {m} phút · {n} từ', { m: rescueMinutes(rescueCount), n: rescueCount })}
              </button>
              {onOpenReport && mem.total > 0 && (
                <button type="button" data-testid="open-report" onClick={onOpenReport} className={linkBtn}>
                  {isPro ? t('Báo cáo tuần') : t('Báo cáo tuần (Pro)')} →
                </button>
              )}
              <p className="text-[12px] font-medium text-muted" data-testid="memory-forecast">
                {mem.total === 0
                  ? ''
                  : isPro
                  ? t('Nếu nghỉ 7 ngày, bạn còn nhớ khoảng {n} từ', { n: forecast7 })
                  : rescueLeft === 0
                  ? t('Hôm nay bạn đã dùng lượt ôn miễn phí')
                  : t('Miễn phí: {n} lượt ôn mỗi ngày', { n: FREE_RESCUE_PER_DAY })}
              </p>
            </div>
          </div>
        </Widget>

        {/* Giải đấu tuần (4×1) */}
        {leagueMode !== 'off' && (
          <Widget className="c4" i={6} label={t('Giải đấu tuần')} testId="w-league">
            {leagueMode === 'signin' || !league ? (
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex min-w-0 items-center gap-4">
                  <Mascot mood="wave" size={64} />
                  <div className="min-w-0">
                    <WidgetLabel>
                      <Trophy aria-hidden className="mr-1.5 inline h-4 w-4 align-[-2px]" />
                      {t('Giải đấu tuần')}
                    </WidgetLabel>
                    <p className="mt-1 text-[18px] font-extrabold tracking-[-0.02em]">{t('Thi đua XP với khoảng 30 người cùng hạng')}</p>
                    <p className="mt-0.5 text-[13px] font-medium text-muted">{t('Top đầu lên hạng: Đồng, Bạc, Vàng, Kim cương. Tự chốt mỗi tuần.')}</p>
                  </div>
                </div>
                {leagueMode === 'signin' ? (
                  <button type="button" data-testid="league-signin" onClick={onSignIn} className={`${ghostPill} h-12 bg-[var(--pill-on-bg)] px-6 text-[15px] font-bold text-[var(--pill-on-fg)]`}>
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
                      <span data-testid="league-rank" data-zone={zoneOf(league.me.rank, league)} className="text-[22px] font-extrabold tabular-nums tracking-[-0.02em]">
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

        {/* Từ khó cần ôn (2×1) */}
        <Widget className="c2" i={5} label={t('Từ khó cần ôn')} testId="w-hard">
          <div className="flex items-center justify-between gap-3">
            <WidgetLabel>
              {t('Từ khó cần ôn')} · {hard.length} {t('từ')}
            </WidgetLabel>
            <span className="flex items-center gap-1">
              <button type="button" onClick={onOpenCustomVocab} aria-label={t('Thêm từ riêng')} title={t('Thêm từ riêng')} className="flex h-8 w-8 items-center justify-center rounded-full bg-soft text-accent transition hover:brightness-110">
                <Plus aria-hidden className="h-4 w-4" />
              </button>
              <button type="button" onClick={onOpenNotebook} className={linkBtn}>
                {t('Mở Sổ tay')} ({hard.length})
              </button>
            </span>
          </div>
          {!hw ? (
            <p className="mt-5 max-w-md text-[15px] font-medium text-muted">{t('Chưa có từ khó nào. Những từ bạn gõ sai sẽ xuất hiện ở đây.')}</p>
          ) : (
            <div data-testid="hard-word" className="mt-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-baseline gap-x-3">
                    <span className="truncate text-[38px] font-extrabold leading-tight tracking-[-0.03em]" title={hw.word}>
                      {hw.word}
                    </span>
                    <span className="text-[14px] font-medium text-muted">{hw.ipa}</span>
                    <span className="rounded-full bg-soft px-2 py-0.5 text-[11px] font-bold text-muted">{POS[hw.partOfSpeech]}</span>
                  </p>
                  <p className="mt-0.5 truncate text-[17px] font-bold text-[var(--meaning)]" title={meaning(hw)}>
                    {meaning(hw)}
                  </p>
                </div>
                <span data-testid="severity" data-severity={hwWrong >= 3 ? 'high' : 'mid'} className="shrink-0 rounded-full bg-[#FF453A]/15 px-3 py-1 text-[12px] font-bold text-bad">
                  {t('Sai {n} lần', { n: hwWrong })}
                </span>
              </div>
              <p className="mt-1.5 line-clamp-2 text-[14px] font-medium text-[var(--ink-soft)]" title={hw.example}>
                {hw.example}
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => soundService.speakWord(hw.word)} aria-label={t('Nghe phát âm {w}', { w: hw.word })} className="flex h-11 w-11 items-center justify-center rounded-full bg-soft text-ink transition hover:brightness-110 active:scale-95">
                  <Volume2 aria-hidden className="h-5 w-5" />
                </button>
                <button type="button" onClick={() => onStatsUpdate(StorageService.removeMistypedWord(hw.id))} className={`${ghostPill} bg-[var(--pill-on-bg)] text-[var(--pill-on-fg)]`}>
                  {t('Đánh dấu đã thuộc')}
                </button>
                <button type="button" onClick={() => setHardIdx((hi + 1) % hard.length)} disabled={hard.length < 2} className={`${ghostPill} bg-soft text-ink disabled:opacity-40`}>
                  {t('Từ tiếp theo')}
                </button>
                <span className="ml-auto flex gap-1.5" aria-hidden>
                  {hard.slice(0, 5).map((w, n) => (
                    <span key={w.id} className={`h-1.5 rounded-full transition-all ${n === hi % 5 ? 'w-5 bg-ink' : 'w-1.5 bg-muted/50'}`} />
                  ))}
                </span>
              </div>
            </div>
          )}
        </Widget>

        {/* 7 ngày qua (2×1) */}
        <Widget className="c2" i={6} label={t('7 ngày qua')} testId="w-week">
          <div className="flex items-start justify-between gap-3">
            <div>
              <WidgetLabel>{t('7 ngày qua')}</WidgetLabel>
              <p className="mt-2 flex items-baseline gap-2">
                <CountUp value={m.weekTotal} className="widget-num text-[40px]" />
                <span className="text-[14px] font-medium text-muted">{t('từ đã hạ')}</span>
              </p>
            </div>
            <span className="text-[12px] font-semibold text-muted">{t('Mục tiêu {n}', { n: m.goal })}</span>
          </div>
          <div className="relative mt-3 h-24">
            <div className="absolute inset-x-0 border-t-2 border-dashed border-[var(--accent)]/50" style={{ bottom: `${(m.goal / m.chartMax) * 100}%` }} data-testid="goal-line" />
            <div className="relative flex h-full items-end gap-2">
              {m.week.map((d, i) => (
                <div key={d.date} className="flex h-full flex-1 items-end justify-center">
                  <div
                    data-testid="week-bar"
                    data-words={d.words}
                    title={`${d.date.slice(8)}/${d.date.slice(5, 7)}: ${d.words}`}
                    className="bar-y w-full max-w-9 rounded-t-xl"
                    style={{ height: `${d.words === 0 ? 4 : Math.max(10, (d.words / m.chartMax) * 100)}%`, background: d.date === m.today ? 'var(--accent)' : d.words === 0 ? 'var(--soft)' : 'color-mix(in srgb, var(--accent) 45%, transparent)', '--j': i } as React.CSSProperties}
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

        {/* Nhiệm vụ hôm nay (4×1) */}
        <Widget className="c4" i={7} label={t('Nhiệm vụ hôm nay')} testId="w-quests">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <WidgetLabel>{t('Nhiệm vụ hôm nay')}</WidgetLabel>
            {!isPro && (
              <span className="flex items-center gap-3 text-[13px] font-medium text-muted">
                {t('Gói miễn phí: còn {n}/{max} từ hôm nay', { n: remaining, max: FREE_DAILY_WORDS })}
                <button type="button" onClick={onUpgrade} className={linkBtn}>
                  {t('Nâng cấp')}
                </button>
              </span>
            )}
          </div>
          <ul className="mt-4 grid gap-4 md:grid-cols-3">
            {m.quests.map((q) => {
              const txt = questText(q);
              return (
                <li key={q.id} data-testid="quest" data-done={q.done} className="rounded-[26px] bg-soft p-5">
                  <p className={`flex items-center gap-1.5 text-[24px] font-extrabold leading-none tracking-[-0.03em] tabular-nums ${q.done ? 'text-ok' : 'text-ink'}`}>
                    {q.done && <Check aria-hidden className="h-5 w-5" />}
                    {txt.status}
                  </p>
                  <p className="mt-2 text-[14px] font-semibold leading-snug text-[var(--ink-soft)]">{txt.title}</p>
                  <Bar pct={q.pct} color={q.done ? 'var(--ok)' : 'var(--accent)'} track="rgb(128 128 128 / 0.25)" className="mt-4" label={txt.title} />
                </li>
              );
            })}
          </ul>
        </Widget>

        {/* Chơi nhanh (4×1): hàng icon kiểu app */}
        <Widget className="c4" i={8} label={t('Chơi nhanh')} testId="w-quick">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <WidgetLabel>{t('Chơi nhanh')}</WidgetLabel>
            <span className="flex items-center gap-3">
              {onOpenLeaderboard && (
                <button type="button" onClick={onOpenLeaderboard} className={linkBtn}>
                  {t('Bảng xếp hạng')} →
                </button>
              )}
              <button type="button" onClick={onOpenGames} data-testid="all-modes" className={linkBtn}>
                {t('Tất cả {n} chế độ', { n: GAMES.length })} →
              </button>
            </span>
          </div>
          <ul className="mt-5 grid grid-cols-5 gap-2 sm:gap-4">
            {quickGames.map(({ game: g, color, ink }) => {
              const locked = g.access === 'pro' && !isPro;
              return (
                <li key={g.id} className="flex justify-center">
                  <button type="button" onClick={() => onOpenGame(g)} aria-label={t(g.nameKey)} className="app-icon-btn flex w-full max-w-28 flex-col items-center gap-2.5 rounded-2xl p-1 text-center">
                    <span className="app-icon relative" style={{ background: color, color: ink }}>
                      <g.icon aria-hidden className="h-7 w-7" />
                      {locked && (
                        <span data-testid="pro-badge" data-locked className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black text-white">
                          <Lock aria-hidden className="h-3 w-3" />
                        </span>
                      )}
                    </span>
                    <span className="line-clamp-2 w-full break-words text-[12px] font-semibold leading-tight text-ink" title={t(g.nameKey)}>
                      {t(g.nameKey)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </Widget>

        {/* 4 widget cấp độ (1×1) */}
        {m.bands.map(({ band, total, got, topics: n, pct }, i) => (
          <Widget key={band.id} i={9 + i} onClick={() => onOpenBand(band.id)} label={`${band.title}: ${t(band.badge.replace(/\s*\(.*\)/, ''))}`} testId="w-band">
            <div className="flex h-full min-h-[140px] flex-col">
              <span className="inline-flex w-fit rounded-full px-3 py-1 text-[12px] font-bold" style={{ color: BAND_COLOR[band.id], background: `color-mix(in srgb, ${BAND_COLOR[band.id]} 16%, transparent)` }}>
                {BAND_LABEL[band.id]}
              </span>
              <p className="mt-3 text-[18px] font-bold leading-tight">{t(band.badge.replace(/\s*\(.*\)/, ''))}</p>
              <p className="mt-1 text-[12px] font-medium text-muted">
                {got}/{total} {t('từ')} · {n} {t('chủ đề')}
              </p>
              <p className="widget-num mt-auto pt-3 text-[48px]" style={{ color: BAND_COLOR[band.id] }}>
                {pct}
                <span className="text-[24px]">%</span>
              </p>
            </div>
          </Widget>
        ))}
      </div>
    </div>
  );
};
