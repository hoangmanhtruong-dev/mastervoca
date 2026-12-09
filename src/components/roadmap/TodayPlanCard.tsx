'use client';

import React from 'react';
import { useLocale } from '@/i18n/LocaleProvider';
import { Bar, Widget, WidgetLabel } from '@/components/widgets/primitives';
import { goalTitleKey } from '@/components/roadmap/GoalSetupModal';
import type { LearningGoal, PlanItem, RoadmapPlan } from '@/lib/learning/roadmap';
import { ArrowRight, Check, Gamepad2, GraduationCap, Map, RotateCcw, Target } from 'lucide-react';

interface TodayPlanCardProps {
  goal?: LearningGoal;
  plan?: RoadmapPlan;
  items: PlanItem[];
  allDone: boolean;
  topicTitle?: string;
  /** Số phút đã học hôm nay (từ thời gian chơi đã ghi) */
  minutesToday?: number;
  onSetGoal?: () => void;
  onOpenRoadmap?: () => void;
  onReview?: () => void;
  onLearn?: () => void;
  onPlay?: () => void;
  i?: number;
}

const pill = 'inline-flex h-11 items-center justify-center gap-2 rounded-full px-5 text-[14px] font-semibold transition active:scale-95 disabled:opacity-40';

/** "Kế hoạch hôm nay" từ lộ trình: ôn từ sắp quên, học từ mới, chơi một trò. Chưa có mục tiêu thì mời đặt mục tiêu */
export const TodayPlanCard: React.FC<TodayPlanCardProps> = ({ goal, plan, items, allDone, topicTitle, minutesToday = 0, onSetGoal, onOpenRoadmap, onReview, onLearn, onPlay, i = 4 }) => {
  const { t } = useLocale();

  if (!goal || !plan) {
    return (
      <Widget className="c4" i={i} label={t('Lộ trình học')} testId="w-plan">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <WidgetLabel>
              <Target aria-hidden className="mr-1.5 inline h-4 w-4 align-[-2px]" />
              {t('Lộ trình theo mục tiêu')}
            </WidgetLabel>
            <h2 className="mt-2 text-[24px] font-extrabold leading-tight tracking-[-0.03em]">{t('Học có đích đến: IELTS, giao tiếp hay nền tảng?')}</h2>
            <p className="mt-1 text-[14px] font-medium text-muted">{t('Trả lời 3 câu hỏi, app lên kế hoạch từng ngày cho bạn.')}</p>
          </div>
          <button type="button" data-testid="set-goal" onClick={onSetGoal} disabled={!onSetGoal} className={`${pill} h-12 bg-[var(--pill-on-bg)] px-6 text-[15px] font-bold text-[var(--pill-on-fg)]`}>
            {t('Đặt mục tiêu')}
            <ArrowRight aria-hidden className="h-4 w-4" />
          </button>
        </div>
      </Widget>
    );
  }

  const meta: Record<PlanItem['id'], { icon: React.ReactNode; title: string; status: string; action?: () => void; actionLabel: string }> = {
    review: {
      icon: <RotateCcw aria-hidden className="h-5 w-5" />,
      title: t('Ôn từ sắp quên'),
      status: items[0].done ? t('Không còn từ nào sắp quên') : t('{n} từ cần ôn', { n: items[0].value }),
      action: onReview,
      actionLabel: t('Ôn ngay'),
    },
    learn: {
      icon: <GraduationCap aria-hidden className="h-5 w-5" />,
      title: t('Học từ mới'),
      status: plan.remaining === 0 ? t('Đã học hết lộ trình') : `${items[1].value}/${items[1].target} ${t('từ')}${topicTitle ? ` · ${topicTitle}` : ''}`,
      action: onLearn,
      actionLabel: t('Học ngay'),
    },
    play: {
      icon: <Gamepad2 aria-hidden className="h-5 w-5" />,
      title: t('Chơi một trò'),
      status: items[2].done ? t('Đã chơi hôm nay') : t('Luyện lại bằng trò chơi'),
      action: onPlay,
      actionLabel: t('Chơi'),
    },
  };

  return (
    <Widget className="c4" i={i} label={t('Kế hoạch hôm nay')} testId="w-plan">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <WidgetLabel>{t('Kế hoạch hôm nay')}</WidgetLabel>
          <h2 className="mt-1.5 text-[24px] font-extrabold leading-tight tracking-[-0.03em]" data-testid="plan-title">
            {allDone ? t('Hôm nay xong rồi. Giỏi lắm!') : t(goalTitleKey(goal))}
          </h2>
          <p className="mt-1 text-[13px] font-medium text-muted">
            {plan.pct}% {t('lộ trình')}
            {plan.daysLeft !== null ? ` · ${t('còn {n} ngày', { n: plan.daysLeft })}` : ''}
            {plan.behind ? ` · ${t('đang trễ kế hoạch')}` : ''}
          </p>
        </div>
        <button type="button" data-testid="open-roadmap" onClick={onOpenRoadmap} disabled={!onOpenRoadmap} className={`${pill} bg-soft text-ink`}>
          <Map aria-hidden className="h-4 w-4" />
          {t('Xem lộ trình')}
        </button>
      </div>
      <Bar pct={plan.pct} color="var(--accent)" className="mt-3" label={t('Tiến độ lộ trình')} />
      <div data-testid="plan-minutes" className="mt-3 flex items-center gap-3">
        <span className="text-[13px] font-bold tabular-nums">{t('Hôm nay {a}/{b} phút', { a: Math.min(minutesToday, 999), b: goal.minutes })}</span>
        <Bar pct={(minutesToday / goal.minutes) * 100} color={minutesToday >= goal.minutes ? 'var(--ok)' : 'var(--accent)'} className="max-w-48" label={t('Phút học hôm nay')} />
        {minutesToday >= goal.minutes && <Check aria-hidden className="h-4 w-4 text-ok" />}
      </div>
      <ul className="mt-4 grid gap-3 md:grid-cols-3">
        {items.map((it) => {
          const m = meta[it.id];
          return (
            <li key={it.id} data-testid="plan-item" data-id={it.id} data-done={it.done} className="flex flex-col justify-between gap-3 rounded-[26px] bg-soft p-5">
              <div>
                <p className={`flex items-center gap-2 text-[15px] font-extrabold ${it.done ? 'text-ok' : 'text-ink'}`}>
                  {it.done ? <Check aria-hidden className="h-5 w-5" /> : m.icon}
                  {m.title}
                </p>
                <p className="mt-1 text-[13px] font-medium leading-snug text-muted">{m.status}</p>
              </div>
              {!it.done && (
                <button type="button" onClick={m.action} disabled={!m.action} className={`${pill} h-10 self-start bg-[var(--pill-on-bg)] text-[var(--pill-on-fg)]`}>
                  {m.actionLabel}
                  <ArrowRight aria-hidden className="h-4 w-4" />
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </Widget>
  );
};
