'use client';

import React from 'react';
import { useDialog } from '@/hooks/useDialog';
import { useLocale } from '@/i18n/LocaleProvider';
import type { UserStats } from '@/types/vocab';
import { StorageService } from '@/services/storageService';
import { KIDS_LIMIT_OPTIONS, kidsReport } from '@/lib/learning/kids';
import { KidsPicture } from './KidsPicture';
import { LogOut, Printer, X } from 'lucide-react';

const PRINT_CSS = `@media print{body *{visibility:hidden!important}[data-print-parent],[data-print-parent] *{visibility:visible!important}[data-print-parent]{position:absolute!important;inset:0!important;background:#fff!important;max-height:none!important;overflow:visible!important}[data-no-print]{display:none!important}}`;

interface ParentPanelProps {
  stats: UserStats;
  onStatsUpdate: (stats: UserStats) => void;
  /** Thoát hẳn chế độ Bé học */
  onExitKids: () => void;
  onClose: () => void;
}

/** Bảng dành cho phụ huynh (sau cổng phép tính): báo cáo học tập, giới hạn thời gian chơi mỗi ngày, cho chơi thêm, thoát Bé học */
export const ParentPanel: React.FC<ParentPanelProps> = ({ stats, onStatsUpdate, onExitKids, onClose }) => {
  const { t } = useLocale();
  const dialogRef = useDialog(onClose);
  const today = StorageService.getToday();
  const report = kidsReport(stats, today);
  const limit = stats.kidsLearn?.dailyLimit ?? null;
  const maxWeek = Math.max(1, ...report.week.map((d) => d.minutes));

  const setLimit = (v: number | null) => onStatsUpdate(StorageService.setKidsDailyLimit(v));
  const addBonus = () => {
    onStatsUpdate(StorageService.addKidsBonusMinutes(15));
    onClose();
  };

  const chip = (active: boolean) =>
    `h-10 rounded-full px-4 text-sm font-bold transition active:scale-95 ${active ? 'bg-sky-600 text-white' : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50'}`;

  return (
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={t('Góc phụ huynh')} tabIndex={-1} data-print-parent className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-3 outline-none backdrop-blur-sm">
      <style>{PRINT_CSS}</style>
      <div className="relative flex max-h-[94vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl bg-slate-50 text-slate-800 shadow-2xl">
        <div className="flex items-center justify-between px-6 pb-2 pt-5">
          <h2 className="text-xl font-extrabold">{t('Góc phụ huynh')}</h2>
          <button onClick={onClose} aria-label={t('Đóng')} className="flex h-10 w-10 items-center justify-center rounded-full text-slate-500 hover:bg-slate-200">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-6 pb-6">
          <div data-testid="parent-summary-strip" className="flex items-center justify-between gap-3 rounded-2xl bg-sky-50 px-4 py-3 text-[13px] font-bold text-sky-900 ring-1 ring-sky-100">
            <span>⭐ {report.totalStars} · {report.known.length} từ đã biết · {report.minutesToday} phút hôm nay</span>
            <button type="button" data-no-print data-testid="parent-print" onClick={() => { try { window.print(); } catch { /* bỏ qua */ } }} aria-label="In báo cáo" className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-sky-700 transition active:scale-95">
              <Printer aria-hidden className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-2xl bg-white p-4 shadow-sm">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{t('Sao')}</p>
              <p data-testid="parent-stars" className="mt-1 text-2xl font-black">⭐ {report.totalStars}</p>
            </div>
            <div className="rounded-2xl bg-white p-4 shadow-sm">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{t('Từ đã biết')}</p>
              <p data-testid="parent-known" className="mt-1 text-2xl font-black">{report.known.length}</p>
            </div>
            <div className="rounded-2xl bg-white p-4 shadow-sm">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{t('Hôm nay')}</p>
              <p data-testid="parent-minutes" className="mt-1 text-2xl font-black">{t('{n} phút', { n: report.minutesToday })}</p>
            </div>
          </div>

          <div className="rounded-2xl bg-white p-4 shadow-sm">
            <p className="text-sm font-bold">{t('Thời gian chơi 7 ngày qua')}</p>
            <div className="mt-3 flex h-24 items-end gap-2" aria-hidden>
              {report.week.map((d) => (
                <div key={d.day} className="flex flex-1 flex-col items-center gap-1">
                  <div className="w-full rounded-t-lg bg-sky-400" style={{ height: `${Math.max(4, (d.minutes / maxWeek) * 80)}px` }} />
                  <span className="text-[10px] font-semibold text-slate-500">{d.day.slice(8)}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl bg-white p-4 shadow-sm">
            <p className="text-sm font-bold">{t('Giới hạn thời gian mỗi ngày')}</p>
            <p className="mt-0.5 text-xs text-slate-500">{t('Hết giờ, Bé học sẽ nhắc bé nghỉ và chỉ phụ huynh mới mở lại được.')}</p>
            <div role="group" aria-label={t('Giới hạn thời gian mỗi ngày')} className="mt-3 flex flex-wrap gap-2">
              <button type="button" aria-pressed={limit === null} onClick={() => setLimit(null)} className={chip(limit === null)}>
                {t('Không giới hạn')}
              </button>
              {KIDS_LIMIT_OPTIONS.map((m) => (
                <button key={m} type="button" aria-pressed={limit === m} onClick={() => setLimit(m)} className={chip(limit === m)}>
                  {t('{n} phút', { n: m })}
                </button>
              ))}
            </div>
            {limit !== null && (
              <button type="button" onClick={addBonus} className="mt-3 h-10 rounded-full bg-amber-100 px-4 text-sm font-bold text-amber-900 transition hover:bg-amber-200 active:scale-95">
                {t('Cho bé chơi thêm 15 phút hôm nay')}
              </button>
            )}
          </div>

          {report.practice.length > 0 && (
            <div className="rounded-2xl bg-white p-4 shadow-sm">
              <p className="text-sm font-bold">{t('Từ bé cần ôn thêm')}</p>
              <ul data-testid="parent-practice" className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-6">
                {report.practice.slice(0, 12).map((w) => (
                  <li key={w.slug} className="flex flex-col items-center gap-1 rounded-xl bg-rose-50 p-2">
                    <span className="h-10 w-10">
                      <KidsPicture word={w} />
                    </span>
                    <span className="text-xs font-bold">{w.word}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {report.known.length > 0 && (
            <div className="rounded-2xl bg-white p-4 shadow-sm">
              <p className="text-sm font-bold">{t('Từ bé đã biết')}</p>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{report.known.map((w) => w.word).join(', ')}</p>
            </div>
          )}

          <button type="button" onClick={onExitKids} className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-slate-800 text-sm font-bold text-white transition hover:bg-slate-700 active:scale-95">
            <LogOut className="h-4 w-4" />
            {t('Thoát chế độ Bé học')}
          </button>
        </div>
      </div>
    </div>
  );
};
