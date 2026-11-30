'use client';

import React from 'react';
import { useLocale } from '@/i18n/LocaleProvider';
import { EXAM_PARTS } from '@/lib/exam/catalog';
import { VSTEP_BAND_SCORE } from '@/lib/exam/progress';
import { VSTEP_BANDS } from '@/lib/exam/vstep';
import { BookOpenText, Headphones } from 'lucide-react';

const CEFR: Record<3 | 4 | 5, string> = { 3: 'B1', 4: 'B2', 5: 'C1' };

/** Sảnh VSTEP: cấu trúc phần Nghe, Đọc của kỳ thi thật và các mốc điểm theo bậc */
export const VstepOverview: React.FC = () => {
  const { t, locale } = useLocale();
  const num = (v: number) => v.toLocaleString(locale === 'en' ? 'en-US' : 'vi-VN', { minimumFractionDigits: 1 });
  const skills = (['listening', 'reading'] as const).map((id) => ({ id, parts: EXAM_PARTS.vstep.filter((p) => p.section === id) }));
  return (
    <section data-testid="vstep-overview" aria-label={t('Cấu trúc đề VSTEP')} className="mt-8">
      <h2 className="mb-3 text-[20px] font-extrabold tracking-[-0.02em]">{t('Cấu trúc đề VSTEP')}</h2>
      <div className="grid gap-3 lg:grid-cols-3">
        {skills.map(({ id, parts }) => {
          const Icon = id === 'listening' ? Headphones : BookOpenText;
          return (
            <div key={id} className="rounded-[26px] bg-surface p-5">
              <p className="flex items-center gap-2 text-[16px] font-extrabold">
                <Icon aria-hidden className="h-4 w-4" />
                {id === 'listening' ? t('Nghe') : t('Đọc')}
              </p>
              <p className="mt-1 text-[13px] font-semibold text-muted">
                {t('{n} câu', { n: parts.reduce((n, p) => n + p.official, 0) })} · {id === 'listening' ? t('khoảng {m} phút', { m: 40 }) : t('{n} phút', { n: 60 })}
              </p>
              <ul className="mt-3 space-y-1.5 text-[13px] font-medium">
                {parts.map((p) => (
                  <li key={p.id} className="flex justify-between gap-2">
                    <span>{t(p.title)}</span>
                    <span className="tabular-nums text-muted">{t('{n} câu', { n: p.official })}</span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
        <div className="rounded-[26px] bg-surface p-5">
          <p className="text-[16px] font-extrabold">{t('Mốc bậc (thang 10)')}</p>
          <table className="mt-3 w-full text-left text-[13px]">
            <tbody>
              {VSTEP_BANDS.map((b, i) => (
                <tr key={b} className="border-t border-line first:border-0">
                  <th scope="row" className="py-1.5 font-bold">{t('Bậc {n}', { n: b })} · {CEFR[b]}</th>
                  <td className="py-1.5 text-right font-semibold tabular-nums">
                    {num(VSTEP_BAND_SCORE[b])}–{num(i + 1 < VSTEP_BANDS.length ? VSTEP_BAND_SCORE[VSTEP_BANDS[i + 1]] - 0.5 : 10)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-[12px] font-medium text-muted">{t('Bậc chính thức tính trên cả Nghe, Nói, Đọc, Viết. Phòng thi này chỉ có Nghe và Đọc.')}</p>
        </div>
      </div>
      <p className="mt-2 text-[12px] font-medium text-muted">{t('Thời gian trên là của kỳ thi thật; bài nghe của đề thử nghiệm hiện ngắn hơn.')}</p>
    </section>
  );
};
