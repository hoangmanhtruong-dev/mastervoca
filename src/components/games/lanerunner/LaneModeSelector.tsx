'use client';

import React from 'react';
import type { LaneRaceMode } from '@/lib/games/laneRunnerV2';

export interface LaneModeSelectorProps {
  mode: LaneRaceMode;
  onChange: (mode: LaneRaceMode) => void;
  hardWordsCount: number;
  disabled?: boolean;
}

interface ModeCardDef {
  id: LaneRaceMode;
  icon: string;
  title: string;
  desc: string;
  accentClass: string;
}

const MODE_CARDS: readonly ModeCardDef[] = [
  {
    id: 'grand-prix-1500',
    icon: '🏆',
    title: 'Grand Prix 1.500m',
    desc: 'Về đích 1.500m · 3 trạm nâng cấp',
    accentClass: 'text-[#ffd46b]',
  },
  {
    id: 'endless',
    icon: '♾️',
    title: 'Đua Vô Tận',
    desc: 'Chạy không giới hạn · Phá kỷ lục',
    accentClass: 'text-[#38bdf8]',
  },
  {
    id: 'hard-words',
    icon: '🎯',
    title: 'Ôn Từ Khó',
    desc: 'Tập trung từ hay sai & SRS yếu',
    accentClass: 'text-[#f472b6]',
  },
] as const;

export const LaneModeSelector: React.FC<LaneModeSelectorProps> = ({
  mode,
  onChange,
  hardWordsCount,
  disabled = false,
}) => {
  const safeHardCount = Math.max(0, Math.floor(hardWordsCount));

  return (
    <div data-testid="lane-mode-selector" className="space-y-2">
      <p className="font-mono text-xs font-extrabold uppercase tracking-[0.12em] text-[#ffd46b]">
        Chọn chế độ đường đua
      </p>
      <div
        role="radiogroup"
        aria-label="Chọn chế độ đường đua"
        className="grid grid-cols-1 gap-2 sm:grid-cols-3 sm:gap-2.5"
      >
        {MODE_CARDS.map((card) => {
          const active = mode === card.id;
          return (
            <button
              key={card.id}
              type="button"
              role="radio"
              aria-checked={active}
              data-testid={`lane-mode-${card.id}`}
              data-selected={active ? 'true' : 'false'}
              disabled={disabled}
              onClick={() => onChange(card.id)}
              className={`flex flex-col items-start justify-between gap-1.5 rounded-xl border-2 px-3 py-2.5 text-left transition active:scale-[0.98] disabled:opacity-50 ${
                active
                  ? 'wb-row-highlight ring-2 ring-[#ffd46b]'
                  : 'wb-row-box hover:brightness-110'
              }`}
            >
              <div className="flex w-full items-center justify-between gap-1.5">
                <span className="inline-flex items-center gap-1.5">
                  <span className="text-lg leading-none" aria-hidden="true">
                    {card.icon}
                  </span>
                  <span className={`text-xs font-black sm:text-sm ${active ? card.accentClass : 'text-[#fff3de]'}`}>
                    {card.title}
                  </span>
                </span>
                {card.id === 'hard-words' && (
                  <span
                    data-testid="lane-hard-words-count"
                    className={`shrink-0 rounded-full border border-[#1c1008] px-2 py-0.5 font-mono text-[10px] font-black tabular-nums ${
                      safeHardCount > 0
                        ? 'bg-[#f472b6] text-[#1c1008]'
                        : 'bg-[#2a180d] text-[#d6bfa3]'
                    }`}
                  >
                    {safeHardCount} từ
                  </span>
                )}
              </div>
              <p className="text-[11px] font-semibold leading-snug text-[#d6bfa3]">{card.desc}</p>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default LaneModeSelector;
