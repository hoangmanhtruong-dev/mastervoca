'use client';

import React from 'react';
import './gamekit.css';
import { useLocale } from '@/i18n/LocaleProvider';
import { formatInt } from '@/lib/core/format';
import { ArrowLeft, Play, Trophy } from 'lucide-react';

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
      className="absolute inset-0 z-30 flex items-center justify-center bg-[#0f172a]/35 p-4 backdrop-blur-[2px]"
    >
      <div className="gk-panel relative w-full max-w-md p-6 text-center">
        <button
          type="button"
          onClick={onExit}
          aria-label={t('Quay lại')}
          className="absolute left-4 top-4 inline-flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#1e3a8a]/20 bg-[#eef4ff] text-[#1e3a8a] transition hover:bg-[#dbeafe] active:scale-95"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>

        {badge && (
          <span className="inline-flex items-center rounded-full bg-[#fff4d6] px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[#b45309] ring-1 ring-[#f59e0b]/40">
            {badge}
          </span>
        )}

        <div className="mx-auto mt-2 flex h-16 w-16 items-center justify-center rounded-[22px] border-[3px] border-[#1e3a8a] bg-[#e8f4ff] text-3xl shadow-[0_5px_0_#1e3a8a]">
          {icon}
        </div>

        <h2 className="mt-3 text-2xl font-black tracking-tight text-[#1e3a8a] sm:text-[26px]">
          {title}
        </h2>
        {subtitle && <p className="mt-1 text-xs font-semibold text-[#1e3a8a]/70">{subtitle}</p>}

        {/* Luật chơi 3 dòng */}
        <ul className="mt-4 space-y-1.5 rounded-2xl bg-[#f3f7ff] p-3.5 text-left text-[13px] font-bold text-[#1e3a8a]">
          {rules.slice(0, 3).map((r, i) => (
            <li key={i} className="flex items-start gap-2">
              <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#1e3a8a] text-[11px] font-black text-white">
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
        <div className="mt-4 flex items-center justify-between px-1 text-xs font-extrabold text-[#1e3a8a]/80">
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <Trophy className="h-4 w-4 text-[#f59e0b]" />
            {bestScore && bestScore > 0
              ? t('Kỷ lục: {n}', { n: formatInt(bestScore, locale) })
              : t('Chưa có kỷ lục')}
          </span>
          {metaLabel && <span className="truncate max-w-[55%]">{metaLabel}</span>}
        </div>

        <button
          type="button"
          data-testid="gk-start-btn"
          onClick={onStart}
          className="gk-btn gk-btn-go mt-4 inline-flex w-full items-center justify-center gap-2 py-3.5 text-base tracking-wide"
        >
          <Play className="h-5 w-5 fill-current" />
          {t('Bắt đầu')}
        </button>
      </div>
    </div>
  );
};
