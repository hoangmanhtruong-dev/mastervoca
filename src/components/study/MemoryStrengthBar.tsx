'use client';

import React from 'react';
import type { SrsEntry } from '@/types/vocab';
import { FORGOT_BELOW, REMEMBER_AT, retention } from '@/lib/learning/memory';
import { localDateString } from '@/lib/core/dates';

export interface MemoryStrengthBarProps {
  srsEntry?: SrsEntry;
  /** Truyền trực tiếp độ nhớ 0..1 (hoặc null nếu chưa học) để bỏ qua tính từ srsEntry */
  retentionScore?: number | null;
  /** Ngày tham chiếu YYYY-MM-DD (mặc định là ngày hiện tại của máy) */
  today?: string;
  /** Chế độ gọn cho dòng từ trong danh sách */
  compact?: boolean;
  /** Hiển thị phần trăm cạnh nhãn */
  showPercent?: boolean;
  className?: string;
}

export type MemoryStrengthTone = 'unseen' | 'forgot' | 'fading' | 'strong';

export interface MemoryStrengthMeta {
  tone: MemoryStrengthTone;
  label: string;
  shortLabel: string;
  percent: number;
  barClass: string;
  textClass: string;
  badgeClass: string;
}

export function getMemoryStrengthMeta(score: number | null): MemoryStrengthMeta {
  if (score === null || Number.isNaN(score)) {
    return {
      tone: 'unseen',
      label: 'Chưa học',
      shortLabel: 'Mới',
      percent: 0,
      barClass: 'bg-muted/30',
      textClass: 'text-muted',
      badgeClass: 'bg-soft text-muted',
    };
  }

  const clamped = Math.max(0, Math.min(1, score));
  const percent = Math.round(clamped * 100);

  if (clamped < FORGOT_BELOW) {
    return {
      tone: 'forgot',
      label: 'Sắp quên / Quên',
      shortLabel: 'Sắp quên',
      percent,
      barClass: 'bg-bad',
      textClass: 'text-bad',
      badgeClass: 'bg-bad/15 text-bad',
    };
  }

  if (clamped < REMEMBER_AT) {
    return {
      tone: 'fading',
      label: 'Đang nhớ',
      shortLabel: 'Đang nhớ',
      percent,
      barClass: 'bg-[#F59E0B]',
      textClass: 'text-sun-ink',
      badgeClass: 'bg-sun/20 text-sun-ink',
    };
  }

  return {
    tone: 'strong',
    label: 'Nhớ sâu',
    shortLabel: 'Nhớ sâu',
    percent,
    barClass: 'bg-ok',
    textClass: 'text-ok',
    badgeClass: 'bg-ok/15 text-ok',
  };
}

export const MemoryStrengthBar: React.FC<MemoryStrengthBarProps> = ({
  srsEntry,
  retentionScore,
  today,
  compact = false,
  showPercent = true,
  className = '',
}) => {
  const effectiveToday = today ?? localDateString();
  const computedScore =
    retentionScore !== undefined
      ? retentionScore
      : srsEntry
        ? retention(srsEntry, effectiveToday)
        : null;

  const meta = getMemoryStrengthMeta(computedScore);
  const ariaLabel = `Độ nhớ: ${meta.label}${computedScore !== null ? ` (${meta.percent}%)` : ''}`;

  if (compact) {
    return (
      <div
        data-testid="memory-strength-bar"
        data-tone={meta.tone}
        className={`inline-flex items-center gap-2 ${className}`}
      >
        <div
          role="progressbar"
          aria-label={ariaLabel}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={meta.percent}
          className="h-1.5 w-14 overflow-hidden rounded-full bg-soft"
        >
          <div
            className={`h-full rounded-full transition-[width,background-color] duration-300 ${meta.barClass}`}
            style={{ width: `${meta.percent}%` }}
          />
        </div>
        <span className={`text-[11px] font-bold leading-none whitespace-nowrap ${meta.textClass}`}>
          {meta.shortLabel}
          {showPercent && computedScore !== null ? ` · ${meta.percent}%` : ''}
        </span>
      </div>
    );
  }

  return (
    <div
      data-testid="memory-strength-bar"
      data-tone={meta.tone}
      className={`w-full space-y-1.5 ${className}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${meta.badgeClass}`}>
          <span aria-hidden className={`h-2 w-2 rounded-full ${meta.barClass}`} />
          {meta.label}
        </span>
        {showPercent && (
          <span className={`text-[12px] font-extrabold tabular-nums ${meta.textClass}`}>
            {computedScore === null ? '—' : `${meta.percent}%`}
          </span>
        )}
      </div>
      <div
        role="progressbar"
        aria-label={ariaLabel}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={meta.percent}
        className="h-2.5 w-full overflow-hidden rounded-full bg-soft"
      >
        <div
          className={`h-full rounded-full transition-[width,background-color] duration-300 ${meta.barClass}`}
          style={{ width: `${meta.percent}%` }}
        />
      </div>
    </div>
  );
};
