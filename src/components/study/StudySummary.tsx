'use client';

import React from 'react';
import type { VocabWord } from '@/types/vocab';
import type { SessionSummaryData } from '@/lib/learning/studySession';
import { useLocale } from '@/i18n/LocaleProvider';
import { ArrowLeft, CheckCircle2, Crosshair, RotateCcw, Sparkles, Target } from 'lucide-react';

export interface StudySummaryProps {
  topicTitle: string;
  topicTitleVi: string;
  summary: SessionSummaryData;
  onReviewMissed: (words: VocabWord[]) => void;
  onStartSelfTest: () => void;
  onPractice: () => void;
  onBackToRoadmap: () => void;
  onRestart: () => void;
}

export const StudySummary: React.FC<StudySummaryProps> = ({
  topicTitle,
  topicTitleVi,
  summary,
  onReviewMissed,
  onStartSelfTest,
  onPractice,
  onBackToRoadmap,
  onRestart,
}) => {
  const { t } = useLocale();
  const hasReview = summary.reviewWords.length > 0;

  return (
    <section
      data-testid="study-summary"
      aria-label={t('Tổng kết phiên học')}
      className="fc-glass fc-swap mx-auto w-full max-w-[820px] rounded-[28px] p-6 sm:p-8"
    >
      <div className="flex items-start gap-4">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#2B5CFF]/15 text-[#2B5CFF]">
          {summary.hasSelfTestActivity ? (
            <CheckCircle2 aria-hidden className="h-6 w-6" />
          ) : (
            <Sparkles aria-hidden className="h-6 w-6" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[12px] font-semibold text-muted">
            {topicTitle}
            {topicTitleVi && topicTitleVi !== topicTitle ? ` · ${topicTitleVi}` : ''}
          </p>
          <h2 className="mt-1 text-[24px] font-extrabold tracking-tight sm:text-[28px]">
            {summary.hasSelfTestActivity
              ? t('Tổng kết phiên học')
              : t('Đã xem {n} từ', { n: summary.viewedCount })}
          </h2>
          <p className="mt-1 text-[14px] text-muted">
            {summary.hasSelfTestActivity
              ? hasReview
                ? t('Bạn còn {n} từ cần chú ý — ôn lại ngay để nhớ chắc hơn.', { n: summary.reviewWords.length })
                : t('Làm tốt lắm! Bạn đã hoàn thành lượt tự kiểm tra cho bộ từ này.')
              : t('Bạn vừa xem qua bộ từ này. Chuyển sang Tự kiểm tra để kiểm chứng trí nhớ và nhận XP.')}
          </p>
        </div>
      </div>

      {/* Số liệu thật của phiên */}
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="fc-inset rounded-[18px] p-4">
          <p className="text-[12px] font-semibold text-muted">{t('Từ đã xem')}</p>
          <p data-testid="summary-viewed" className="mt-1 text-[22px] font-extrabold tabular-nums">
            {summary.viewedCount}
            <span className="text-[14px] font-semibold text-muted">/{summary.totalWords}</span>
          </p>
        </div>

        <div className="fc-inset rounded-[18px] p-4">
          <p className="text-[12px] font-semibold text-muted">{t('Số câu đã làm')}</p>
          <p data-testid="summary-answered" className="mt-1 text-[22px] font-extrabold tabular-nums">
            {summary.answeredCount}
            <span className="text-[14px] font-semibold text-muted">/{summary.totalWords}</span>
          </p>
        </div>

        <div className="fc-inset rounded-[18px] p-4">
          <p className="text-[12px] font-semibold text-muted">{t('Đúng lần đầu')}</p>
          <p data-testid="summary-first-try" className="mt-1 text-[22px] font-extrabold tabular-nums text-ok">
            {summary.firstTryCount}
          </p>
        </div>

        <div className="fc-inset rounded-[18px] p-4">
          <p className="text-[12px] font-semibold text-muted">{t('XP thực nhận')}</p>
          <p data-testid="summary-xp" className="mt-1 text-[22px] font-extrabold tabular-nums text-[#2B5CFF]">
            +{summary.xpEarned} XP
          </p>
        </div>
      </div>

      {/* Danh sách từ cần chú ý nếu có */}
      {hasReview && (
        <div className="mt-5 rounded-[18px] border border-bad/25 bg-bad/5 p-4">
          <p className="text-[12px] font-bold text-bad">
            {t('Từ cần ôn lại ({n})', { n: summary.reviewWords.length })}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {summary.reviewWords.map((w) => (
              <span
                key={w.id}
                className="rounded-full bg-surface px-3 py-1 text-[12px] font-semibold text-ink shadow-xs"
              >
                {w.word}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Nút hành động */}
      <div className="mt-7 flex flex-wrap items-center gap-3">
        {hasReview ? (
          <button
            type="button"
            data-testid="summary-review-missed"
            onClick={() => onReviewMissed(summary.reviewWords)}
            className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[#2B5CFF] px-6 text-[14px] font-bold text-white shadow-[0_8px_22px_-8px_rgba(43,92,255,0.75)] transition hover:brightness-110 active:scale-95"
          >
            <Target aria-hidden className="h-4 w-4" />
            {t('Ôn lại {n} từ cần chú ý', { n: summary.reviewWords.length })}
          </button>
        ) : !summary.hasSelfTestActivity ? (
          <button
            type="button"
            data-testid="summary-start-test"
            onClick={onStartSelfTest}
            className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[#2B5CFF] px-6 text-[14px] font-bold text-white shadow-[0_8px_22px_-8px_rgba(43,92,255,0.75)] transition hover:brightness-110 active:scale-95"
          >
            <Target aria-hidden className="h-4 w-4" />
            {t('Bắt đầu Tự kiểm tra')}
          </button>
        ) : null}

        <button
          type="button"
          data-testid="summary-practice"
          onClick={onPractice}
          className={`inline-flex h-12 items-center justify-center gap-2 rounded-full px-5 text-[14px] font-bold transition active:scale-95 ${
            !hasReview && summary.hasSelfTestActivity
              ? 'bg-[#2B5CFF] text-white shadow-[0_8px_22px_-8px_rgba(43,92,255,0.75)] hover:brightness-110'
              : 'fc-btn'
          }`}
        >
          <Crosshair aria-hidden className="h-4 w-4" />
          {t('Luyện phản xạ với bộ từ này')}
        </button>

        <button
          type="button"
          data-testid="summary-back"
          onClick={onBackToRoadmap}
          className="fc-btn inline-flex h-12 items-center justify-center gap-2 rounded-full px-5 text-[14px] font-semibold transition active:scale-95"
        >
          <ArrowLeft aria-hidden className="h-4 w-4" />
          {t('Về lộ trình')}
        </button>

        <button
          type="button"
          onClick={onRestart}
          className="ml-auto inline-flex h-10 items-center justify-center gap-1.5 rounded-full px-3.5 text-[12px] font-semibold text-muted transition hover:bg-soft hover:text-ink"
        >
          <RotateCcw aria-hidden className="h-3.5 w-3.5" />
          {t('Học lại từ đầu')}
        </button>
      </div>
    </section>
  );
};
