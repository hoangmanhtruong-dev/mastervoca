'use client';

import React from 'react';
import type { TowerQuest } from '@/lib/games/survivalTower';

export interface TowerQuestBannerProps {
  quest: TowerQuest | null;
  current?: number;
  target?: number;
  completed?: boolean;
  failed?: boolean;
}

export const TowerQuestBanner: React.FC<TowerQuestBannerProps> = ({
  quest,
  current,
  target,
  completed = false,
  failed = false,
}) => {
  if (!quest) return null;

  const resolvedTarget = Math.max(1, target ?? quest.targetValue);
  const resolvedCurrent = Math.max(
    0,
    Math.min(resolvedTarget, current ?? (completed ? resolvedTarget : 0))
  );

  return (
    <div
      data-testid="tower-quest-banner"
      data-completed={completed ? 'true' : 'false'}
      data-failed={failed ? 'true' : 'false'}
      role="status"
      className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 px-3 py-1.5 text-xs font-bold transition-all sm:px-3.5 sm:py-2 ${
        completed
          ? 'animate-pulse border-[#34d399] bg-[#064e3b]/90 text-[#a7f3d0] shadow-[0_0_16px_-4px_rgba(52,211,153,0.65)]'
          : failed
            ? 'border-[#574133] bg-[#2a180d]/70 text-[#a38b70] line-through opacity-75'
            : 'border-[#d97706]/80 bg-[#2b180d]/90 text-[#fff3de]'
      }`}
    >
      <div className="flex min-w-0 items-center gap-2">
        <span aria-hidden className="shrink-0 text-sm">
          {completed ? '✅' : failed ? '❌' : '🎯'}
        </span>
        <span className="truncate font-black">
          {quest.title}
        </span>
        <span
          data-testid="tower-quest-progress"
          className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[11px] font-black tabular-nums ${
            completed
              ? 'bg-[#047857] text-[#ecfdf5]'
              : 'bg-[#1c1008] text-[#ffd46b]'
          }`}
        >
          {resolvedCurrent}/{resolvedTarget}
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-1.5 font-mono text-[11px] font-black">
        {completed ? (
          <span className="text-[#6ee7b7]">Hoàn thành!</span>
        ) : (
          <span className="hidden text-[#d6bfa3] sm:inline">Thưởng:</span>
        )}
        <span
          data-testid="tower-quest-reward"
          className={`rounded px-1.5 py-0.5 ${
            completed
              ? 'bg-[#065f46] text-[#fde047]'
              : 'bg-[#451a03] text-[#fde047]'
          }`}
        >
          +{quest.bonusScore}đ +{quest.bonusEnergy}⚡
        </span>
      </div>
    </div>
  );
};
