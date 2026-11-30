'use client';

import React from 'react';
import type { Topic } from '@/types/vocab';
import { useDialog } from '@/hooks/useDialog';
import { useLocale } from '@/i18n/LocaleProvider';
import { BAND_COLOR, BAND_LABEL } from '@/config/bandColors';
import { Bar } from '@/components/widgets/primitives';
import { goalTitleKey } from '@/components/roadmap/GoalSetupModal';
import { targetText } from '@/lib/exam/target';
import type { LearningGoal, RoadmapPlan } from '@/lib/roadmap';
import { ArrowRight, Flag, Lock, X } from 'lucide-react';

/** Số tuần hiển thị tối đa; phần còn lại gộp thành một dòng tóm tắt */
const WEEKS_SHOWN = 8;

interface RoadmapModalProps {
  goal: LearningGoal;
  plan: RoadmapPlan;
  onStudy: (topic: Topic) => void;
  onEdit: () => void;
  onRemove: () => void;
  onClose: () => void;
}

const fmtDate = (ymd: string, locale: string) => new Date(`${ymd}T12:00:00`).toLocaleDateString(locale === 'en' ? 'en-US' : 'vi-VN', { day: 'numeric', month: 'short' });

/** Lộ trình theo tuần: các chặng, ngày dự kiến xong, đếm ngược tới hạn chót */
export const RoadmapModal: React.FC<RoadmapModalProps> = ({ goal, plan, onStudy, onEdit, onRemove, onClose }) => {
  const { t, locale } = useLocale();
  const dialogRef = useDialog(onClose);
  const shown = plan.weeks.slice(0, WEEKS_SHOWN);
  const hidden = plan.weeks.slice(WEEKS_SHOWN);
  const hiddenWords = hidden.reduce((n, w) => n + w.words, 0);
  const ghost = 'inline-flex h-11 items-center justify-center gap-2 rounded-full px-5 text-[14px] font-semibold transition active:scale-95';

  return (
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={t('Lộ trình học')} tabIndex={-1} className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm outline-none sm:items-center sm:p-4">
      <div className="flex max-h-[94vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-[36px] bg-bg text-ink shadow-2xl sm:rounded-[36px]">
        <div className="flex items-start justify-between gap-3 px-6 pb-3 pt-6 sm:px-8 sm:pt-8">
          <div className="min-w-0">
            <p className="widget-label">{t('Lộ trình học')}</p>
            <h2 className="mt-1 text-[30px] font-extrabold leading-tight tracking-[-0.03em]">{t(goalTitleKey(goal))}</h2>
            <p className="mt-1.5 flex flex-wrap items-center gap-2 text-[13px] font-semibold text-muted">
              {goal.pack ? (
                targetText(goal, t) && <span className="rounded-full bg-[#2B5CFF] px-2.5 py-0.5 text-[11px] font-bold text-white">{t('Mục tiêu {v}', { v: targetText(goal, t)! })}</span>
              ) : (
                <>
              <span className="rounded-full px-2.5 py-0.5 text-[11px] font-bold" style={{ background: BAND_COLOR[goal.start], color: 'var(--on-band)' }}>{BAND_LABEL[goal.start]}</span>
              <ArrowRight aria-hidden className="h-3.5 w-3.5" />
              <span className="rounded-full px-2.5 py-0.5 text-[11px] font-bold" style={{ background: BAND_COLOR[goal.target], color: 'var(--on-band)' }}>{BAND_LABEL[goal.target]}</span>
                </>
              )}
              <span>· {t('{n} phút/ngày', { n: goal.minutes })}</span>
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label={t('Đóng')} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface transition hover:bg-soft active:scale-95">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto px-6 pb-6 pt-2 sm:px-8 sm:pb-8">
          <div data-testid="roadmap-summary" className="rounded-[26px] bg-surface p-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <p className="flex items-baseline gap-2">
                <span className="widget-num text-[44px]">{plan.pct}%</span>
                <span className="text-[14px] font-semibold text-muted">{t('{a}/{b} từ', { a: plan.done, b: plan.total })}</span>
              </p>
              <div className="text-right text-[13px] font-semibold text-muted">
                {plan.finishDate ? <p data-testid="finish-date">{t('Dự kiến xong: {date}', { date: fmtDate(plan.finishDate, locale) })}</p> : <p>{t('Bạn đã học hết lộ trình này!')}</p>}
                {plan.daysLeft !== null && goal.examDate && (
                  <p data-testid="countdown">{t('Còn {n} ngày tới {date}', { n: plan.daysLeft, date: fmtDate(goal.examDate, locale) })}</p>
                )}
              </div>
            </div>
            <Bar pct={plan.pct} color="var(--accent)" className="mt-3" label={t('Tiến độ lộ trình')} />
            {plan.remaining > 0 && <p className="mt-3 text-[13px] font-medium text-muted">{t('Mỗi ngày: {n} từ mới', { n: plan.daily })}</p>}
            {plan.behind && (
              <p data-testid="roadmap-behind" className="mt-2 text-[13px] font-semibold text-bad">
                {t('Với {m} phút/ngày bạn chưa kịp hạn chót. Hãy tăng thời gian học hoặc lùi hạn.', { m: goal.minutes })}
              </p>
            )}
            {plan.lockedTopics > 0 && (
              <p className="mt-2 flex items-center gap-1.5 text-[13px] font-medium text-muted">
                <Lock aria-hidden className="h-3.5 w-3.5" />
                {t('{n} chủ đề trên đường đi thuộc gói Pro.', { n: plan.lockedTopics })}
              </p>
            )}
          </div>

          <ol className="mt-5 space-y-3" aria-label={t('Các chặng theo tuần')}>
            {shown.map((w) => (
              <li key={w.week} data-testid="milestone" className="rounded-[26px] bg-surface p-5">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex items-center gap-2 text-[16px] font-extrabold tracking-[-0.02em]">
                    <Flag aria-hidden className="h-4 w-4 text-accent" />
                    {t('Tuần {n}', { n: w.week })}
                  </p>
                  <p className="text-[12px] font-semibold text-muted">
                    {fmtDate(w.startDate, locale)} – {fmtDate(w.endDate, locale)} · {t('{n} từ', { n: w.words })}
                  </p>
                </div>
                <ul className="mt-3 flex flex-wrap gap-2">
                  {w.topics.map((m) => (
                    <li key={m.topic.id}>
                      <button
                        type="button"
                        disabled={m.locked}
                        onClick={() => onStudy(m.topic)}
                        title={m.locked ? t('Chủ đề này thuộc gói Pro') : undefined}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full bg-soft px-3.5 text-[12px] font-semibold transition hover:brightness-110 active:scale-95 disabled:opacity-50"
                      >
                        {m.locked && <Lock aria-hidden className="h-3 w-3" />}
                        {m.topic.title}
                        <span className="text-muted">{m.remaining === m.total ? m.total : `${m.total - m.remaining}/${m.total}`}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
            {hidden.length > 0 && (
              <li className="rounded-[26px] bg-surface p-5 text-[14px] font-semibold text-muted" data-testid="milestone-more">
                {t('… và {n} tuần nữa ({w} từ)', { n: hidden.length, w: hiddenWords })}
              </li>
            )}
          </ol>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-2">
              <button type="button" onClick={onEdit} className={`${ghost} bg-surface`}>
                {t('Đổi mục tiêu')}
              </button>
              <button type="button" onClick={onRemove} data-testid="remove-goal" className={`${ghost} text-muted hover:text-ink`}>
                {t('Xoá lộ trình')}
              </button>
            </div>
            {plan.nextTopic && (
              <button type="button" data-testid="study-next" onClick={() => onStudy(plan.nextTopic!)} className={`${ghost} h-12 bg-[#2B5CFF] px-6 text-[15px] font-bold text-white shadow-[0_8px_22px_-8px_rgba(43,92,255,0.8)] hover:brightness-110`}>
                {t('Học tiếp: {topic}', { topic: plan.nextTopic.title })}
                <ArrowRight aria-hidden className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
