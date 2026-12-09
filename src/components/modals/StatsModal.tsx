'use client';

import React, { useMemo } from 'react';
import { Topic, UserStats } from '@/types/vocab';
import { StorageService } from '@/services/storageService';
import { learnedCount } from '@/lib/learning/learned';
import { formatInt } from '@/lib/core/format';
import { useDialog } from '@/hooks/useDialog';
import { useLocale } from '@/i18n/LocaleProvider';
import { X } from 'lucide-react';

interface StatsModalProps {
  stats: UserStats;
  topics: Topic[];
  onClose: () => void;
}

const DAYS = 14;
const BOX_LABELS = ['1d', '3d', '7d', '14d', '30d'];

/** Thống kê học tập (hộp thoại): 6 chỉ số lớn, biểu đồ 14 ngày ghi ngày thật, phân bố hộp ôn tập, từ hay sai nhất */
export const StatsModal: React.FC<StatsModalProps> = ({ stats, topics, onClose }) => {
  const { t, locale } = useLocale();
  const dialogRef = useDialog(onClose);

  const data = useMemo(() => {
    const today = StorageService.getToday();
    const [y, m, d] = today.split('-').map(Number);
    const base = Date.UTC(y, m - 1, d);
    const days = Array.from({ length: DAYS }, (_, i) => {
      const dt = new Date(base - (DAYS - 1 - i) * 86400000);
      const key = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
      return { key, label: String(dt.getUTCDate()).padStart(2, '0'), isToday: key === today, ...(stats.history?.[key] ?? { words: 0, keys: 0, correct: 0, xp: 0, ms: 0 }) };
    });
    const week = days.slice(-7);
    const keys = week.reduce((a, x) => a + x.keys, 0);
    const correct = week.reduce((a, x) => a + x.correct, 0);
    const ms = week.reduce((a, x) => a + x.ms, 0);
    const accuracy = keys > 0 ? Math.round((correct / keys) * 100) : null;
    const wpm = ms > 60000 ? Math.round(correct / 5 / (ms / 60000)) : null;
    const goal = stats.daily?.goal ?? 20;
    const maxWords = Math.max(1, goal, ...days.map((x) => x.words));

    const wordMap = new Map(topics.flatMap((tp) => tp.words).map((w) => [w.id, w]));
    const hardest = Object.entries(stats.srs ?? {})
      .filter(([id, e]) => e.wrong > 0 && wordMap.has(id))
      .sort((a, b) => b[1].wrong - a[1].wrong)
      .slice(0, 8)
      .map(([id, e]) => ({ word: wordMap.get(id)!, wrong: e.wrong }));

    const boxes = [0, 0, 0, 0, 0];
    for (const e of Object.values(stats.srs ?? {})) if (e.box >= 1) boxes[e.box - 1] += 1;
    const maxBox = Math.max(1, ...boxes);
    return { days, accuracy, wpm, goal, maxWords, hardest, boxes, maxBox };
  }, [stats, topics]);

  const cards = [
    { label: t('Từ đã thuộc'), value: learnedCount(stats.completedWordIds) },
    { label: t('Tổng XP'), value: formatInt(stats.xp, locale) },
    { label: t('Combo cao nhất'), value: `x${stats.highestCombo}` },
    { label: t('Chuỗi ngày'), value: stats.streak },
    { label: t('Chính xác (7 ngày)'), value: data.accuracy === null ? '—' : `${data.accuracy}%` },
    { label: t('Tốc độ gõ (WPM)'), value: data.wpm ?? '—' },
  ];

  return (
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={t('Thống kê học tập')} tabIndex={-1} className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 outline-none backdrop-blur-sm">
      <div className="relative flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-[36px] bg-surface text-ink shadow-2xl">
        <div className="flex items-start justify-between gap-3 px-7 pb-2 pt-7">
          <div>
            <p className="widget-label">{t('Thống kê')}</p>
            <h2 className="mt-1 text-[30px] font-extrabold leading-tight tracking-[-0.03em]">{t('Thống kê học tập')}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label={t('Đóng')} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-soft transition hover:brightness-110 active:scale-95">
            <X aria-hidden className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto px-7 pb-7 pt-3">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {cards.map((c) => (
              <div key={c.label} data-testid="stat-card" className="rounded-[26px] bg-soft p-5">
                <p className="widget-num text-[36px]">{c.value}</p>
                <p className="mt-2 text-[12px] font-semibold text-muted">{c.label}</p>
              </div>
            ))}
          </div>

          <div className="rounded-[26px] bg-soft p-5">
            <div className="flex items-start justify-between gap-3">
              <p className="widget-label">{t('Từ hạ được mỗi ngày (14 ngày)')}</p>
              <span className="text-[12px] font-semibold text-muted">{t('Mục tiêu {n}', { n: data.goal })}</span>
            </div>
            <div className="relative mt-4 h-36" role="img" aria-label={t('Biểu đồ số từ mỗi ngày')}>
              <div className="absolute inset-x-0 border-t-2 border-dashed border-[var(--accent)]/50" style={{ bottom: `calc(1.25rem + (100% - 1.25rem) * ${data.goal / data.maxWords})` }} data-testid="stats-goal-line" />
              <div className="relative flex h-full items-end gap-1.5">
                {data.days.map((d, i) => (
                  <div key={d.key} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${d.key}: ${d.words}`}>
                    <div className="flex w-full flex-1 items-end justify-center">
                      <div
                        data-testid="day-bar"
                        data-words={d.words}
                        className="bar-y w-full max-w-7 rounded-t-xl"
                        style={{ height: `${d.words === 0 ? 3 : Math.max(8, (d.words / data.maxWords) * 100)}%`, background: d.isToday ? 'var(--accent)' : d.words === 0 ? 'var(--line)' : 'color-mix(in srgb, var(--accent) 45%, transparent)', '--j': i } as React.CSSProperties}
                      />
                    </div>
                    <span className={`h-4 text-[10px] font-semibold tabular-nums ${d.isToday ? 'text-ink' : 'text-muted'}`}>{d.label}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-[26px] bg-soft p-5">
              <p className="widget-label">{t('Phân bố hộp ôn tập')}</p>
              <div className="mt-4 space-y-3">
                {data.boxes.map((n, i) => (
                  <div key={i} className="flex items-center gap-3 text-[12px]">
                    <span className="w-20 shrink-0 font-semibold text-muted">
                      {t('Hộp {n}', { n: i + 1 })} · {BOX_LABELS[i]}
                    </span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--muted)_25%,transparent)]">
                      <div className="bar-x h-full rounded-full bg-ok" style={{ width: `${(n / data.maxBox) * 100}%`, '--i': i } as React.CSSProperties} />
                    </div>
                    <span className="w-8 text-right font-bold tabular-nums">{n}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-[26px] bg-soft p-5">
              <p className="widget-label">{t('Từ hay sai nhất')}</p>
              {data.hardest.length === 0 ? (
                <p className="mt-4 text-[14px] font-medium text-muted">{t('Chưa có dữ liệu. Chơi vài vòng nhé!')}</p>
              ) : (
                <ul className="mt-4 space-y-2.5">
                  {data.hardest.map(({ word, wrong }) => (
                    <li key={word.id} className="flex items-baseline justify-between gap-2 text-[14px]">
                      <span className="truncate font-bold" title={word.word}>
                        {word.word}
                      </span>
                      <span className="shrink-0 rounded-full bg-[color-mix(in_srgb,var(--bad)_16%,transparent)] px-2.5 py-0.5 text-[12px] font-bold tabular-nums text-bad">×{wrong}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
