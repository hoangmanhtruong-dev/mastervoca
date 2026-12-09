'use client';

import React from 'react';
import './gamekit.css';
import { useLocale } from '@/i18n/LocaleProvider';
import { formatInt } from '@/lib/core/format';
import { ArrowLeft, Play, Trophy } from 'lucide-react';
import { VoxelButton } from './VoxelButton';

export interface DifficultyOption {
  id: string;
  label: string;
  hint?: string;
}

export interface GameLobbyProps {
  title: string;
  subtitle?: string;
  badge?: string;
  icon: React.ReactNode;
  rules: string[];
  difficulties?: DifficultyOption[];
  difficulty?: string;
  onDifficultyChange?: (id: string) => void;
  bestScore?: number;
  metaLabel?: string;
  onStart: () => void;
  onExit: () => void;
}

export const GameLobby: React.FC<GameLobbyProps> = ({
  title,
  subtitle,
  badge,
  icon,
  rules,
  difficulties,
  difficulty,
  onDifficultyChange,
  bestScore,
  metaLabel,
  onStart,
  onExit,
}) => {
  const { t, locale } = useLocale();

  return (
    <div
      data-testid="gk-lobby"
      className="absolute inset-0 z-30 flex items-center justify-center p-4 backdrop-blur-[2px]"
      style={{ background: 'var(--gk-scrim)' }}
    >
      <div className="gk-panel relative w-full max-w-md p-6 text-center">
        <button
          type="button"
          onClick={onExit}
          aria-label={t('Quay lại')}
          className="gk-btn gk-btn-alt absolute left-4 top-4 inline-flex h-9 w-9 items-center justify-center p-0"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>

        {badge && (
          <span
            className="inline-flex items-center rounded-[8px] border-2 px-3 py-0.5 text-[11px] font-black uppercase tracking-wider"
            style={{
              background: 'var(--gk-chip-amber-bg)',
              color: 'var(--gk-chip-amber-ink)',
              borderColor: 'var(--gk-border)',
            }}
          >
            {badge}
          </span>
        )}

        <div
          className="mx-auto mt-2 flex h-16 w-16 items-center justify-center rounded-[14px] border-[3px] text-3xl"
          style={{
            background: 'var(--gk-surface-soft)',
            borderColor: 'var(--gk-border)',
            boxShadow: 'inset 0 3px 0 var(--gk-highlight), 0 5px 0 var(--gk-shadow)',
          }}
        >
          {icon}
        </div>

        <h2
          className="mt-3 text-2xl font-black tracking-tight sm:text-[26px]"
          style={{ color: 'var(--gk-ink)' }}
        >
          {title}
        </h2>
        {subtitle && (
          <p className="mt-1 text-xs font-bold" style={{ color: 'var(--gk-muted)' }}>
            {subtitle}
          </p>
        )}

        {/* Luật chơi 3 dòng */}
        <ul className="gk-subpanel mt-4 space-y-1.5 p-3.5 text-left text-[13px] font-bold">
          {rules.slice(0, 3).map((r, i) => (
            <li key={i} className="flex items-start gap-2">
              <span
                className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] border border-[var(--gk-border)] bg-[#2b5cff] text-[11px] font-black text-white shadow-[0_2px_0_#16308f]"
              >
                {i + 1}
              </span>
              <span className="leading-snug">{r}</span>
            </li>
          ))}
        </ul>

        {/* Chọn độ khó */}
        {difficulties && difficulties.length > 0 && onDifficultyChange && (
          <div className="mt-4 flex justify-center gap-2" role="radiogroup" aria-label={t('Độ khó')}>
            {difficulties.map((d) => {
              const active = d.id === difficulty;
              return (
                <button
                  key={d.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  data-testid={`gk-diff-${d.id}`}
                  onClick={() => onDifficultyChange(d.id)}
                  className={`gk-btn flex-1 px-3 py-2 text-xs ${active ? 'gk-btn-warn' : 'gk-btn-alt'}`}
                >
                  {d.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Kỷ lục & thông tin bộ từ */}
        <div
          className="mt-4 flex items-center justify-between px-1 text-xs font-extrabold"
          style={{ color: 'var(--gk-muted)' }}
        >
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <Trophy className="h-4 w-4 text-[#f59e0b]" />
            {bestScore && bestScore > 0
              ? t('Kỷ lục: {n}', { n: formatInt(bestScore, locale) })
              : t('Chưa có kỷ lục')}
          </span>
          {metaLabel && <span className="max-w-[55%] truncate">{metaLabel}</span>}
        </div>

        <VoxelButton
          variant="go"
          size="lg"
          fullWidth
          data-testid="gk-start-btn"
          onClick={onStart}
          className="mt-4"
        >
          <Play className="h-5 w-5 fill-current" />
          {t('Bắt đầu')}
        </VoxelButton>
      </div>
    </div>
  );
};
