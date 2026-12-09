'use client';

import React, { useMemo } from 'react';
import type { UserStats, VocabWord } from '@/types/vocab';
import { useDialog } from '@/hooks/useDialog';
import { useLocale } from '@/i18n/LocaleProvider';
import { buildWeeklyReport } from '@/lib/learning/memoryReport';
import { todayLocal } from '@/lib/dashboard/reportDate';
import { kidsReport } from '@/lib/learning/kids';
import { Download, Printer, ArrowDown, ArrowUp, Minus, Play, X } from 'lucide-react';

const PRINT_CSS = `@media print{body *{visibility:hidden!important}[data-print-report],[data-print-report] *{visibility:visible!important}[data-print-report]{position:absolute!important;inset:0!important;background:#fff!important;color:#000!important;max-height:none!important;overflow:visible!important}[data-no-print]{display:none!important}}`;

interface MemoryReportModalProps {
  stats: UserStats;
  /** Toàn bộ từ (để hiện chữ của các từ hay sai) */
  words: VocabWord[];
  onRescue?: () => void;
  onClose: () => void;
}

const DAY = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

/** Chênh lệch so với kỳ trước, kèm mũi tên */
const Trend: React.FC<{ now: number; before: number; unit?: string }> = ({ now, before, unit = '' }) => {
  const d = now - before;
  const Icon = d > 0 ? ArrowUp : d < 0 ? ArrowDown : Minus;
  return (
    <span className={`inline-flex items-center gap-0.5 text-[12px] font-bold tabular-nums ${d > 0 ? 'text-ok' : d < 0 ? 'text-bad' : 'text-muted'}`}>
      <Icon aria-hidden className="h-3 w-3" />
      {Math.abs(d)}
      {unit}
    </span>
  );
};

/** Báo cáo trí nhớ 7 ngày: số từ đang nhớ tăng/giảm, thời gian học, độ chính xác, từ hay sai, dự báo */
export const MemoryReportModal: React.FC<MemoryReportModalProps> = ({ stats, words, onRescue, onClose }) => {
  const { t } = useLocale();
  const dialogRef = useDialog(onClose);
  const r = useMemo(() => buildWeeklyReport(stats, todayLocal()), [stats]);
  const byId = useMemo(() => new Map(words.map((w) => [w.id, w])), [words]);
  const max = Math.max(1, ...r.series.map((s) => s.remembered));
  const card = 'rounded-[22px] bg-surface p-4';
  const kids = useMemo(() => {
    try {
      const k = kidsReport(stats, todayLocal());
      return k.totalStars > 0 || k.known.length > 0 ? k : null;
    } catch {
      return null;
    }
  }, [stats]);

  const exportPng = () => {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 900;
      canvas.height = 520;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, 900, 520);
      ctx.fillStyle = '#0A84FF';
      ctx.fillRect(0, 0, 900, 96);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 34px sans-serif';
      ctx.fillText('MasterVoca · Báo cáo tuần', 40, 62);
      ctx.fillStyle = '#111827';
      ctx.font = 'bold 84px sans-serif';
      ctx.fillText(String(r.rememberedNow), 40, 210);
      ctx.font = '600 26px sans-serif';
      ctx.fillStyle = '#6B7280';
      ctx.fillText(`từ đang nhớ (${r.delta >= 0 ? '+' : '−'}${Math.abs(r.delta)} so với tuần trước)`, 40, 250);
      const rows: [string, string][] = [
        ['Từ đã học', String(r.wordsStudied)],
        ['Phút học', String(r.minutes)],
        ['Ngày có học', `${r.activeDays}/7`],
        ['Độ chính xác', r.accuracy === null ? '—' : `${r.accuracy}%`],
      ];
      rows.forEach(([label, val], i) => {
        const x = 40 + i * 210;
        ctx.fillStyle = '#F3F4F6';
        ctx.fillRect(x, 290, 190, 100);
        ctx.fillStyle = '#6B7280';
        ctx.font = '600 20px sans-serif';
        ctx.fillText(label, x + 14, 322);
        ctx.fillStyle = '#111827';
        ctx.font = 'bold 38px sans-serif';
        ctx.fillText(val, x + 14, 370);
      });
      const weak = r.hardest.slice(0, 5).map((h) => byId.get(h.id)?.word ?? h.id).join(', ');
      ctx.fillStyle = '#111827';
      ctx.font = '600 22px sans-serif';
      ctx.fillText(`Từ cần ôn: ${weak || 'không có'}`, 40, 430);
      ctx.fillStyle = '#9CA3AF';
      ctx.font = '18px sans-serif';
      ctx.fillText(`Cần ôn: ${r.needReview} từ · ${todayLocal()}`, 40, 480);
      const url = canvas.toDataURL('image/png');
      if (!url || url === 'data:,') return;
      const a = document.createElement('a');
      a.href = url;
      a.download = 'mastervoca-bao-cao-tuan.png';
      a.click();
    } catch {
      // jsdom / không có canvas: bỏ qua
    }
  };
  const printPdf = () => {
    try {
      window.print();
    } catch {
      // bỏ qua
    }
  };

  return (
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={t('Báo cáo trí nhớ tuần')} tabIndex={-1} data-print-report className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm outline-none sm:items-center sm:p-4">
      <style>{PRINT_CSS}</style>
      <div className="flex max-h-[94vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-[36px] bg-bg text-ink shadow-2xl sm:rounded-[36px]">
        <div className="flex items-start justify-between gap-3 px-6 pb-3 pt-6 sm:px-8 sm:pt-8">
          <div className="min-w-0">
            <p className="widget-label">{t('7 ngày qua')}</p>
            <h2 className="mt-1 text-[28px] font-extrabold leading-tight tracking-[-0.03em]">{t('Báo cáo trí nhớ tuần')}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label={t('Đóng')} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface transition hover:bg-soft active:scale-95">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-3 overflow-y-auto px-6 pb-6 pt-2 sm:px-8 sm:pb-8">
          <div data-no-print className="flex flex-wrap gap-2">
            <button type="button" data-testid="report-export-png" onClick={exportPng} className="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--pill-on-bg)] px-4 text-[13px] font-bold text-[var(--pill-on-fg)] transition active:scale-95">
              <Download aria-hidden className="h-4 w-4" />
              Tải ảnh gửi Zalo (PNG)
            </button>
            <button type="button" data-testid="report-print-pdf" onClick={printPdf} className="inline-flex h-10 items-center gap-2 rounded-full bg-surface px-4 text-[13px] font-bold transition hover:bg-soft active:scale-95">
              <Printer aria-hidden className="h-4 w-4" />
              In báo cáo (PDF)
            </button>
          </div>
          <div className="rounded-[26px] bg-surface p-5" data-testid="report-remember">
            <p className="text-[13px] font-semibold text-muted">{t('Bạn đang thực sự nhớ')}</p>
            <p className="mt-1 flex items-baseline gap-3">
              <span className="widget-num text-[56px]">{r.rememberedNow}</span>
              <span className="text-[16px] font-bold text-muted">{t('từ')}</span>
              <span data-testid="report-delta" className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[13px] font-bold ${r.delta > 0 ? 'bg-[#30D158]/15 text-ok' : r.delta < 0 ? 'bg-[#FF453A]/15 text-bad' : 'bg-soft text-muted'}`}>
                {r.delta > 0 ? '+' : r.delta < 0 ? '−' : ''}
                {Math.abs(r.delta)} {t('so với 7 ngày trước')}
              </span>
            </p>
            <div className="mt-4 flex h-20 items-end gap-2" role="img" aria-label={t('Số từ đang nhớ theo ngày')} data-testid="report-series">
              {r.series.map((s, i) => (
                <div key={s.date} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                  <div className="w-full max-w-9 rounded-t-xl" style={{ height: `${Math.max(6, (s.remembered / max) * 100)}%`, background: i === 6 ? 'var(--accent)' : 'color-mix(in srgb, var(--accent) 45%, transparent)' }} title={`${s.date}: ${s.remembered}`} />
                  <span className="text-[10px] font-semibold text-muted">{DAY[new Date(`${s.date}T12:00:00`).getDay()]}</span>
                </div>
              ))}
            </div>
          </div>

          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4" data-testid="report-stats">
            <li className={card}>
              <p className="text-[12px] font-semibold text-muted">{t('Từ đã học')}</p>
              <p className="mt-1 text-[26px] font-extrabold tabular-nums">{r.wordsStudied}</p>
              <Trend now={r.wordsStudied} before={r.prevWordsStudied} />
            </li>
            <li className={card}>
              <p className="text-[12px] font-semibold text-muted">{t('Thời gian học')}</p>
              <p className="mt-1 text-[26px] font-extrabold tabular-nums">
                {r.minutes}
                <span className="text-[13px] font-bold text-muted"> {t('phút')}</span>
              </p>
              <Trend now={r.minutes} before={r.prevMinutes} unit={` ${t('phút')}`} />
            </li>
            <li className={card}>
              <p className="text-[12px] font-semibold text-muted">{t('Ngày có học')}</p>
              <p className="mt-1 text-[26px] font-extrabold tabular-nums">{r.activeDays}/7</p>
            </li>
            <li className={card}>
              <p className="text-[12px] font-semibold text-muted">{t('Độ chính xác')}</p>
              <p className="mt-1 text-[26px] font-extrabold tabular-nums">{r.accuracy === null ? '—' : `${r.accuracy}%`}</p>
            </li>
          </ul>

          {r.bestDay && (
            <p className="rounded-[22px] bg-surface px-4 py-3 text-[13px] font-medium text-muted" data-testid="report-best">
              {t('Ngày học nhiều nhất: {d} ({n} từ)', { d: `${DAY[new Date(`${r.bestDay.date}T12:00:00`).getDay()]} ${r.bestDay.date.slice(8)}/${r.bestDay.date.slice(5, 7)}`, n: r.bestDay.words })}
            </p>
          )}

          <div className={card} data-testid="report-srs">
            <p className="text-[14px] font-extrabold">SRS</p>
            <p className="mt-1 text-[13px] font-medium text-muted">
              Đang nhớ: <b className="text-ink">{r.rememberedNow}</b> · Cần ôn: <b className="text-ink">{r.needReview}</b>
            </p>
          </div>

          {kids && (
            <div className={card} data-testid="report-kids">
              <p className="text-[14px] font-extrabold">Bé Học</p>
              <p className="mt-1 text-[13px] font-medium text-muted">
                ⭐ {kids.totalStars} · {kids.known.length} từ đã biết · {kids.minutesToday} phút hôm nay
              </p>
            </div>
          )}

          <div className={card} data-testid="report-hardest">
            <p className="text-[14px] font-extrabold">{t('Từ hay sai nhất tuần này')}</p>
            {r.hardest.length === 0 ? (
              <p className="mt-1 text-[13px] font-medium text-muted">{t('Tuần này bạn chưa sai từ nào. Tuyệt vời!')}</p>
            ) : (
              <ul className="mt-2 flex flex-wrap gap-2">
                {r.hardest.map((h) => {
                  const w = byId.get(h.id);
                  return (
                    <li key={h.id} className="rounded-full bg-soft px-3 py-1.5 text-[13px] font-semibold">
                      {w?.word ?? h.id} <span className="text-muted">× {h.misses}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[26px] bg-surface p-5" data-testid="report-forecast">
            <div className="min-w-0">
              <p className="text-[14px] font-extrabold">{t('Dự báo nếu nghỉ thêm 7 ngày')}</p>
              <p className="mt-0.5 text-[13px] font-medium text-muted">{t('Bạn còn nhớ khoảng {n} từ. Hiện có {m} từ cần ôn.', { n: r.forecast7, m: r.needReview })}</p>
            </div>
            {onRescue && r.needReview > 0 && (
              <button type="button" data-testid="report-rescue" onClick={onRescue} className="inline-flex h-11 items-center gap-2 rounded-full bg-[var(--pill-on-bg)] px-5 text-[14px] font-bold text-[var(--pill-on-fg)] transition active:scale-95">
                <Play aria-hidden className="h-4 w-4" />
                {t('Ôn ngay')}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
