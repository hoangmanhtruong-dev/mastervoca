'use client';

import React from 'react';
import type { VocabWord } from '@/types/vocab';
import type { SessionSummaryData } from '@/lib/learning/studySession';
import { useLocale } from '@/i18n/LocaleProvider';
import { soundService } from '@/services/soundService';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Crosshair,
  RotateCcw,
  Sparkles,
  Star,
  Target,
  Trophy,
  Volume2,
  Zap,
} from 'lucide-react';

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

  // Tính số sao (1-3 sao) dựa trên độ hoàn thành và tỷ lệ đúng lần đầu
  const earnedStars = (() => {
    if (summary.hasSelfTestActivity) {
      if (!hasReview && summary.answeredCount >= summary.totalWords && summary.totalWords > 0) return 3;
      if (summary.firstTryCount > 0 || summary.answeredCount >= Math.ceil(summary.totalWords / 2)) return 2;
      return 1;
    }
    if (summary.totalWords > 0 && summary.viewedCount >= summary.totalWords) return 2;
    return 1;
  })();

  return (
    <section
      data-testid="study-summary"
      aria-label={t('Tổng kết phiên học')}
      className="fc-bento-card fc-swap mx-auto w-full max-w-[820px] overflow-hidden rounded-[30px]"
    >
      {/* Celebratory 3-Star Trophy Banner */}
      <div className="fc-hero-strip px-6 py-6 sm:px-8 sm:py-7">
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[20px] border-2 border-b-4 border-amber-300/60 bg-amber-400/25 text-amber-200 shadow-lg">
              {summary.hasSelfTestActivity ? (
                <Trophy aria-hidden className="h-7 w-7" />
              ) : (
                <Sparkles aria-hidden className="h-7 w-7" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[12px] font-bold text-white/80">
                {topicTitle}
                {topicTitleVi && topicTitleVi !== topicTitle ? ` · ${topicTitleVi}` : ''}
              </p>
              <h2 className="mt-1 text-[24px] font-extrabold tracking-tight text-white sm:text-[28px]">
                {summary.hasSelfTestActivity
                  ? t('Tổng kết phiên học')
                  : t('Đã xem {n} từ', { n: summary.viewedCount })}
              </h2>
              <p className="mt-1 text-[14px] font-medium text-white/90">
                {summary.hasSelfTestActivity
                  ? hasReview
                    ? t('Bạn còn {n} từ cần chú ý — ôn lại ngay để nhớ chắc hơn.', { n: summary.reviewWords.length })
                    : t('Làm tốt lắm! Bạn đã hoàn thành lượt tự kiểm tra cho bộ từ này.')
                  : t('Bạn vừa xem qua bộ từ này. Chuyển sang Tự kiểm tra để kiểm chứng trí nhớ và nhận XP.')}
              </p>
            </div>
          </div>

          {/* 3-Star Trophy Display */}
          <div
            aria-hidden
            className="flex shrink-0 items-center gap-1.5 rounded-2xl border border-white/25 bg-white/15 px-3.5 py-2 backdrop-blur-xs"
          >
            {[1, 2, 3].map((starIdx) => {
              const lit = starIdx <= earnedStars;
              return (
                <Star
                  key={starIdx}
                  className={`h-6 w-6 transition-transform ${
                    lit
                      ? 'scale-105 fill-amber-300 text-amber-200 drop-shadow-xs'
                      : 'text-white/35'
                  }`}
                />
              );
            })}
          </div>
        </div>
      </div>

      <div className="p-6 sm:p-8">
        {/* 4 Vibrant Bento 3D Stat Tiles */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="fc-bento-tile rounded-[22px] p-4">
            <div className="flex items-center gap-1.5 text-[12px] font-bold text-sky-600 dark:text-sky-400">
              <BookOpen aria-hidden className="h-3.5 w-3.5" />
              <span>{t('Từ đã xem')}</span>
            </div>
            <p data-testid="summary-viewed" className="mt-2 text-[24px] font-extrabold tabular-nums text-ink">
              {summary.viewedCount}
              <span className="text-[14px] font-bold text-muted">/{summary.totalWords}</span>
            </p>
          </div>

          <div className="fc-bento-tile rounded-[22px] p-4">
            <div className="flex items-center gap-1.5 text-[12px] font-bold text-violet-600 dark:text-violet-400">
              <Target aria-hidden className="h-3.5 w-3.5" />
              <span>{t('Số câu đã làm')}</span>
            </div>
            <p data-testid="summary-answered" className="mt-2 text-[24px] font-extrabold tabular-nums text-ink">
              {summary.answeredCount}
              <span className="text-[14px] font-bold text-muted">/{summary.totalWords}</span>
            </p>
          </div>

          <div className="fc-bento-tile rounded-[22px] p-4">
            <div className="flex items-center gap-1.5 text-[12px] font-bold text-ok">
              <CheckCircle2 aria-hidden className="h-3.5 w-3.5" />
              <span>{t('Đúng lần đầu')}</span>
            </div>
            <p data-testid="summary-first-try" className="mt-2 text-[24px] font-extrabold tabular-nums text-ok">
              {summary.firstTryCount}
            </p>
          </div>

          <div className="fc-bento-tile rounded-[22px] p-4">
            <div className="flex items-center gap-1.5 text-[12px] font-bold text-amber-600 dark:text-amber-400">
              <Zap aria-hidden className="h-3.5 w-3.5" />
              <span>{t('XP thực nhận')}</span>
            </div>
            <p data-testid="summary-xp" className="mt-2 text-[24px] font-extrabold tabular-nums text-[#2B5CFF] dark:text-[#60A5FA]">
              +{summary.xpEarned} XP
            </p>
          </div>
        </div>

        {/* Hard-words recap chips with tap-to-speak audio */}
        {hasReview && (
          <div className="mt-5 rounded-[22px] border-2 border-b-4 border-bad/30 bg-bad/5 p-4">
            <p className="text-[12px] font-extrabold uppercase tracking-wider text-bad">
              {t('Từ cần ôn lại ({n})', { n: summary.reviewWords.length })}
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {summary.reviewWords.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => soundService.speakWord(w.word)}
                  aria-label={t('Nghe phát âm của từ')}
                  className="fc-bento-3d-btn inline-flex items-center gap-1.5 rounded-full border-2 border-b-4 border-bad/25 bg-surface px-3.5 py-1.5 text-[13px] font-bold text-ink transition hover:border-bad/50"
                >
                  <Volume2 aria-hidden className="h-3.5 w-3.5 text-bad" />
                  <span>{w.word}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 3D CTA Bar */}
        <div className="mt-7 flex flex-wrap items-center gap-3">
          {hasReview ? (
            <button
              type="button"
              data-testid="summary-review-missed"
              onClick={() => onReviewMissed(summary.reviewWords)}
              className="fc-bento-3d-btn inline-flex h-12 items-center justify-center gap-2 rounded-2xl border-2 border-[#1d4ed8] border-b-[#1e3a8a] bg-[#2B5CFF] px-6 text-[14px] font-extrabold text-white shadow-md hover:brightness-110"
            >
              <Target aria-hidden className="h-4 w-4" />
              {t('Ôn lại {n} từ cần chú ý', { n: summary.reviewWords.length })}
            </button>
          ) : !summary.hasSelfTestActivity ? (
            <button
              type="button"
              data-testid="summary-start-test"
              onClick={onStartSelfTest}
              className="fc-bento-3d-btn inline-flex h-12 items-center justify-center gap-2 rounded-2xl border-2 border-[#1d4ed8] border-b-[#1e3a8a] bg-[#2B5CFF] px-6 text-[14px] font-extrabold text-white shadow-md hover:brightness-110"
            >
              <Target aria-hidden className="h-4 w-4" />
              {t('Bắt đầu Tự kiểm tra')}
            </button>
          ) : null}

          <button
            type="button"
            data-testid="summary-practice"
            onClick={onPractice}
            className={`fc-bento-3d-btn inline-flex h-12 items-center justify-center gap-2 rounded-2xl border-2 px-5 text-[14px] font-extrabold ${
              !hasReview && summary.hasSelfTestActivity
                ? 'border-[#1d4ed8] border-b-[#1e3a8a] bg-[#2B5CFF] text-white shadow-md hover:brightness-110'
                : 'border-line border-b-line bg-soft text-ink hover:brightness-105'
            }`}
          >
            <Crosshair aria-hidden className="h-4 w-4" />
            {t('Luyện phản xạ với bộ từ này')}
          </button>

          <button
            type="button"
            data-testid="summary-back"
            onClick={onBackToRoadmap}
            className="fc-bento-3d-btn inline-flex h-12 items-center justify-center gap-2 rounded-2xl border-2 border-line bg-surface px-5 text-[14px] font-bold text-ink hover:bg-soft"
          >
            <ArrowLeft aria-hidden className="h-4 w-4" />
            {t('Về lộ trình')}
          </button>

          <button
            type="button"
            onClick={onRestart}
            className="ml-auto inline-flex h-10 items-center justify-center gap-1.5 rounded-full px-3.5 text-[12px] font-bold text-muted transition hover:bg-soft hover:text-ink"
          >
            <RotateCcw aria-hidden className="h-3.5 w-3.5" />
            {t('Học lại từ đầu')}
          </button>
        </div>
      </div>
    </section>
  );
};
