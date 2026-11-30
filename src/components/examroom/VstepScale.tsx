'use client';

import React from 'react';
import { useLocale } from '@/i18n/LocaleProvider';
import { VSTEP_BAND_SCORE } from '@/lib/exam/progress';
import { vstepBand, type Tally } from '@/lib/exam/scoring';
import { nextBand, VSTEP_BANDS } from '@/lib/exam/vstep';

export interface VstepSkill {
  id: 'listening' | 'reading';
  score: number;
  tally: Tally;
}

/** Điểm từng kỹ năng trên thang 10 có mốc bậc, kèm số câu còn thiếu để lên bậc. Dùng trên nền xanh đậm */
export const VstepScale: React.FC<{ skills: VstepSkill[] }> = ({ skills }) => {
  const { t, locale } = useLocale();
  const num = (v: number) => v.toLocaleString(locale === 'en' ? 'en-US' : 'vi-VN');
  return (
    <ul className="space-y-5" data-testid="exam-vstep-scores">
      {skills.map((s) => {
        const band = vstepBand(s.score);
        const next = nextBand(s.tally.correct, s.tally.total);
        const label = s.id === 'listening' ? t('Nghe') : t('Đọc');
        return (
          <li key={s.id}>
            <p className="flex flex-wrap items-baseline gap-x-3">
              <span className="min-w-14 text-[15px] font-bold text-white/85">{label}</span>
              <span className="text-[40px] font-extrabold leading-none tabular-nums">{num(s.score)}</span>
              <span className="rounded-full bg-white/18 px-3 py-0.5 text-[13px] font-bold">{band ? t('Bậc {n}', { n: band }) : t('Chưa đạt bậc 3')}</span>
              <span className="ml-auto text-[13px] font-semibold tabular-nums text-white/75">{t('{c}/{n} câu đúng', { c: s.tally.correct, n: s.tally.total })}</span>
            </p>
            <div role="img" aria-label={t('{skill}: {score} trên thang 10', { skill: label, score: num(s.score) })} className="relative mt-3 h-2.5 rounded-full bg-white/22">
              <div className="h-full rounded-full bg-white" style={{ width: `${s.score * 10}%` }} />
              {VSTEP_BANDS.map((b) => (
                <i key={b} aria-hidden className="absolute -top-1 h-[18px] w-0.5 bg-[#FFD60A]" style={{ left: `${VSTEP_BAND_SCORE[b] * 10}%` }} />
              ))}
            </div>
            <div aria-hidden className="relative mt-2 h-4 text-[11px] font-bold text-white/75">
              {VSTEP_BANDS.map((b) => (
                <span key={b} className="absolute -translate-x-1/2 whitespace-nowrap tabular-nums" style={{ left: `${VSTEP_BAND_SCORE[b] * 10}%` }}>
                  {t('B{n}', { n: b })} · {num(VSTEP_BAND_SCORE[b])}
                </span>
              ))}
            </div>
            <p className="mt-1 text-[13px] font-semibold text-white/85">{next ? t('Đúng thêm {m} câu nữa là đạt bậc {n}.', { m: next.more, n: next.band }) : t('Đã đạt mức cao nhất của bài thi này.')}</p>
          </li>
        );
      })}
    </ul>
  );
};
