'use client';

import React, { useMemo } from 'react';
import { useLocale } from '@/i18n/LocaleProvider';
import type { LearningGoal } from '@/lib/roadmap';
import { dayNumber, localDateString } from '@/lib/dates';
import { EXAM_INFO, EXAM_PARTS } from '@/lib/exam/catalog';
import { getAttempts } from '@/lib/exam/attempts';
import { latestScored, weakestPart } from '@/lib/exam/insights';
import { examOfGoal, targetText } from '@/lib/exam/target';
import { scoreText } from '@/components/examroom/ExamRoom';
import { ArrowRight, GraduationCap } from 'lucide-react';

/** Thẻ ở Tổng quan cho người ôn TOEIC hoặc VSTEP: còn bao lâu tới ngày thi, mục tiêu, kết quả gần nhất, phần yếu */
export const ExamGoalCard: React.FC<{ goal: LearningGoal; onOpen: () => void }> = ({ goal, onOpen }) => {
  const { t } = useLocale();
  const exam = examOfGoal(goal);
  const attempts = useMemo(() => getAttempts(), []);
  if (!exam) return null;
  const today = localDateString();
  const days = goal.examDate ? dayNumber(goal.examDate) - dayNumber(today) : null;
  const last = latestScored(attempts, exam) ?? attempts.find((a) => a.exam === exam);
  const weak = weakestPart(attempts, exam);
  const weakTitle = weak ? EXAM_PARTS[exam].find((p) => p.id === weak.partId)?.title : undefined;
  const target = targetText(goal, t);
  const cells: [string, string, string][] = [
    [t('Ngày thi'), days === null ? '—' : days > 0 ? t('Còn {n} ngày', { n: days }) : days === 0 ? t('Hôm nay') : t('Đã qua'), days === null ? t('Chưa đặt ngày thi') : (goal.examDate ?? '').split('-').reverse().join('/')],
    [t('Mục tiêu'), target ?? '—', target ? EXAM_INFO[exam].title : t('Chưa đặt điểm mục tiêu')],
    [t('Gần nhất'), last ? scoreText(last) : '—', last ? (last.estimate ? t('Điểm ước lượng') : t('Số câu đúng')) : t('Chưa làm đề nào')],
  ];
  return (
    <div data-testid="exam-goal-card" className="mb-5 rounded-[32px] bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-[16px] font-extrabold">
          <GraduationCap aria-hidden className="h-5 w-5 text-accent" />
          {t('Luyện thi {exam}', { exam: EXAM_INFO[exam].title })}
        </p>
        <button type="button" data-testid="exam-goal-open" onClick={onOpen} className="fx-lift inline-flex h-10 items-center gap-2 rounded-full bg-[#2B5CFF] px-4 text-[13px] font-bold text-white">
          {t('Vào phòng thi')}
          <ArrowRight aria-hidden className="h-4 w-4" />
        </button>
      </div>
      <dl className="mt-3 grid gap-2 sm:grid-cols-3">
        {cells.map(([label, value, hint]) => (
          <div key={label} className="rounded-[20px] bg-soft px-4 py-3">
            <dt className="widget-label">{label}</dt>
            <dd className="mt-1 text-[22px] font-extrabold tabular-nums">{value}</dd>
            <dd className="text-[12px] font-medium text-muted">{hint}</dd>
          </div>
        ))}
      </dl>
      {weak && weakTitle && <p className="mt-3 text-[13px] font-semibold text-muted">{t('Phần cần luyện thêm: {p} ({n}% đúng).', { p: t(weakTitle), n: weak.pct })}</p>}
    </div>
  );
};
