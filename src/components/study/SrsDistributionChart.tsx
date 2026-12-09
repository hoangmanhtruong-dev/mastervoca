'use client';

import React, { useMemo } from 'react';
import type { UserStats, VocabWord } from '@/types/vocab';
import { FORGOT_BELOW, REMEMBER_AT, retention } from '@/lib/learning/memory';
import { localDateString } from '@/lib/core/dates';
import { MemoryStrengthBar } from './MemoryStrengthBar';

export type SrsBucket = 'unseen' | 'new' | 'learning' | 'mastered';

export interface SrsDistributionChartProps {
  words: VocabWord[];
  stats: UserStats;
  /** Ngày tham chiếu YYYY-MM-DD (mặc định là hôm nay) */
  today?: string;
  /** Cột đang được chọn lọc (nếu có) */
  activeBucket?: SrsBucket | null;
  /** Gọi khi người dùng bấm vào 1 trong 4 cột phân bổ SRS */
  onSelectBucket?: (bucket: SrsBucket) => void;
  className?: string;
}

interface BucketMeta {
  key: SrsBucket;
  label: string;
  sublabel: string;
  barClass: string;
  dotClass: string;
  count: number;
  percent: number;
}

export function classifySrsBucket(box: number | undefined): SrsBucket {
  if (!box || box < 1) return 'unseen';
  if (box === 1) return 'new';
  if (box <= 3) return 'learning';
  return 'mastered';
}

export const SrsDistributionChart: React.FC<SrsDistributionChartProps> = ({
  words,
  stats,
  today,
  activeBucket = null,
  onSelectBucket,
  className = '',
}) => {
  const effectiveToday = today ?? localDateString();

  const summary = useMemo(() => {
    const srs = stats.srs ?? {};
    const counts: Record<SrsBucket, number> = {
      unseen: 0,
      new: 0,
      learning: 0,
      mastered: 0,
    };

    let scoreSum = 0;
    let scoredCount = 0;
    let strongCount = 0;
    let fadingCount = 0;
    let forgotCount = 0;

    for (const w of words) {
      const entry = srs[w.id];
      const bucket = classifySrsBucket(entry?.box);
      counts[bucket] += 1;

      if (entry && entry.box >= 1) {
        const r = retention(entry, effectiveToday);
        if (r !== null) {
          scoreSum += r;
          scoredCount += 1;
          if (r >= REMEMBER_AT) strongCount += 1;
          else if (r >= FORGOT_BELOW) fadingCount += 1;
          else forgotCount += 1;
        }
      }
    }

    const total = words.length;
    const avgRetention = scoredCount > 0 ? scoreSum / scoredCount : null;
    const pct = (n: number) => (total > 0 ? Math.round((n / total) * 100) : 0);

    const buckets: BucketMeta[] = [
      {
        key: 'unseen',
        label: 'Chưa học',
        sublabel: 'Hộp 0',
        barClass: 'bg-muted/35',
        dotClass: 'bg-muted/50',
        count: counts.unseen,
        percent: pct(counts.unseen),
      },
      {
        key: 'new',
        label: 'Mới học',
        sublabel: 'Hộp 1',
        barClass: 'bg-bad',
        dotClass: 'bg-bad',
        count: counts.new,
        percent: pct(counts.new),
      },
      {
        key: 'learning',
        label: 'Đang ôn',
        sublabel: 'Hộp 2–3',
        barClass: 'bg-[#F59E0B]',
        dotClass: 'bg-[#F59E0B]',
        count: counts.learning,
        percent: pct(counts.learning),
      },
      {
        key: 'mastered',
        label: 'Thành thạo',
        sublabel: 'Hộp 4–5',
        barClass: 'bg-ok',
        dotClass: 'bg-ok',
        count: counts.mastered,
        percent: pct(counts.mastered),
      },
    ];

    const maxCount = Math.max(1, ...buckets.map((b) => b.count));

    return {
      total,
      scoredCount,
      avgRetention,
      strongCount,
      fadingCount,
      forgotCount,
      buckets,
      maxCount,
    };
  }, [words, stats.srs, effectiveToday]);

  return (
    <section
      aria-label="Phân bổ trí nhớ SRS"
      data-testid="srs-distribution-chart"
      className={`rounded-[28px] bg-surface p-5 text-ink shadow-[var(--shadow)] ring-1 ring-line/60 ${className}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold tracking-[0.12em] uppercase text-muted">
            Sức mạnh trí nhớ SRS
          </p>
          <h3 className="mt-0.5 text-[18px] font-extrabold tracking-tight text-ink">
            {summary.scoredCount}/{summary.total} từ đang hoạt động
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
          <span className="rounded-full bg-ok/15 px-2.5 py-1 text-ok">
            Nhớ sâu {summary.strongCount}
          </span>
          <span className="rounded-full bg-sun/20 px-2.5 py-1 text-sun-ink">
            Đang nhớ {summary.fadingCount}
          </span>
          <span className="rounded-full bg-bad/15 px-2.5 py-1 text-bad">
            Sắp quên {summary.forgotCount}
          </span>
        </div>
      </div>

      <div className="mt-4">
        <MemoryStrengthBar retentionScore={summary.avgRetention} />
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {summary.buckets.map((b) => {
          const isActive = activeBucket === b.key;
          const heightPercent = b.count === 0 ? 8 : Math.max(16, Math.round((b.count / summary.maxCount) * 100));
          const interactive = Boolean(onSelectBucket);

          return (
            <button
              key={b.key}
              type="button"
              data-testid={`srs-bucket-${b.key}`}
              aria-pressed={isActive}
              disabled={!interactive}
              onClick={() => onSelectBucket?.(b.key)}
              className={`group flex flex-col justify-between rounded-[20px] p-3 text-left transition ${
                isActive
                  ? 'bg-soft ring-2 ring-[var(--accent)]'
                  : 'bg-soft/75 hover:bg-soft'
              } ${interactive ? 'cursor-pointer active:scale-[0.98]' : 'cursor-default'}`}
            >
              <div className="flex items-baseline justify-between gap-1">
                <span className="text-[20px] font-extrabold tabular-nums text-ink">
                  {b.count}
                </span>
                <span className="text-[11px] font-bold tabular-nums text-muted">
                  {b.percent}%
                </span>
              </div>

              <div className="my-3 flex h-16 items-end rounded-[12px] bg-bg/80 p-1.5">
                <div
                  className={`w-full rounded-[8px] transition-[height,opacity] duration-300 ${b.barClass} ${
                    b.count === 0 ? 'opacity-30' : 'opacity-95 group-hover:opacity-100'
                  }`}
                  style={{ height: `${heightPercent}%` }}
                />
              </div>

              <div>
                <div className="flex items-center gap-1.5">
                  <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${b.dotClass}`} />
                  <span className="truncate text-[13px] font-bold text-ink">{b.label}</span>
                </div>
                <p className="mt-0.5 text-[11px] font-medium text-muted">{b.sublabel}</p>
              </div>
            </button>
          );
        })}
      </div>

      {onSelectBucket && (
        <p className="mt-3 text-[12px] font-medium text-muted">
          Bấm vào từng cột để lọc nhanh nhóm từ tương ứng và ôn tập ngay.
        </p>
      )}
    </section>
  );
};
