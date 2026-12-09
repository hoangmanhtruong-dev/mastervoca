'use client';

import React from 'react';
import { Crown, Heart, Shield } from 'lucide-react';
import type { Locale } from '@/i18n/LocaleProvider';
import { formatInt } from '@/lib/core/format';
import type { TowerRunMode } from '@/lib/games/survivalTower';
import {
  TOWER_RELIC_BY_ID,
  type TowerRelicId,
} from '@/lib/games/survivalTowerRelics';
import {
  getTowerBiomeForWave,
  type TowerBiomeTheme,
} from '@/lib/games/towerBiomes';

export interface TowerTopHudProps {
  wave: number;
  hearts: number;
  maxHearts: number;
  combo: number;
  comboMult?: number;
  score: number;
  locale?: Locale;
  biome?: TowerBiomeTheme;
  shieldActive?: boolean;
  ownedRelics?: readonly TowerRelicId[];
  mode?: TowerRunMode;
  exitLabel?: string;
  onExit: () => void;
}

export const TowerTopHud: React.FC<TowerTopHudProps> = ({
  wave,
  hearts,
  maxHearts,
  combo,
  comboMult = 1,
  score,
  locale = 'vi',
  biome,
  shieldActive = false,
  ownedRelics = [],
  mode = 'endless',
  exitLabel = '← Sảnh Đấu',
  onExit,
}) => {
  const activeBiome = biome ?? getTowerBiomeForWave(wave);
  const safeWave = Math.max(1, Math.floor(wave));
  const safeMaxHearts = Math.max(1, Math.floor(maxHearts));
  const safeHearts = Math.max(0, Math.min(safeMaxHearts, Math.floor(hearts)));
  const cycleStep = ((safeWave - 1) % 5) + 1;
  const isBossStep = cycleStep === 5;

  return (
    <header
      data-testid="tower-top-hud"
      className="wb-wood-header flex flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-4 sm:py-2.5"
      style={
        {
          '--tower-accent': activeBiome.accent,
        } as React.CSSProperties
      }
    >
      {/* Left: Exit + Biome Pill + 5-Step Boss Pips */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          data-testid="endless-back-lobby-btn"
          onClick={onExit}
          className="wb-btn px-2.5 py-1 text-xs sm:px-3 sm:py-1.5 sm:text-sm"
        >
          {exitLabel}
        </button>

        {/* Biome Pill */}
        <span
          data-testid="tower-biome-pill"
          className="inline-flex items-center gap-1.5 rounded-lg border-2 px-2.5 py-1 text-xs font-black tracking-wide text-[#fff3de] sm:text-sm"
          style={{
            backgroundColor: activeBiome.pillBg,
            borderColor: 'var(--tower-accent)',
            boxShadow: `0 0 12px -4px ${activeBiome.glow}`,
          }}
          title={activeBiome.subtitle}
        >
          <span aria-hidden>{activeBiome.emoji}</span>
          <span>{activeBiome.name}</span>
        </span>

        {/* 5-step Boss Progress Pips (1..4 + Boss Crown) */}
        <div
          data-testid="tower-boss-pips"
          aria-label={`Tiến độ Boss: bước ${cycleStep} trên 5`}
          className="wb-row-box hidden items-center gap-1 px-2 py-1 sm:inline-flex"
        >
          {[1, 2, 3, 4].map((step) => {
            const reached = cycleStep >= step;
            const current = cycleStep === step;
            return (
              <span
                key={step}
                className={`h-2.5 w-2.5 rounded-sm border transition-all ${
                  current
                    ? 'scale-110 border-[#fff3de]'
                    : reached
                      ? 'border-[#1c1008]'
                      : 'border-[#3a2213] bg-[#23140b]'
                }`}
                style={
                  reached
                    ? {
                        backgroundColor: 'var(--tower-accent)',
                        boxShadow: current
                          ? `0 0 8px ${activeBiome.glow}`
                          : undefined,
                      }
                    : undefined
                }
              />
            );
          })}
          <span
            aria-label="Tầng Boss"
            className={`ml-0.5 inline-flex items-center justify-center rounded px-1 text-xs font-black transition-transform ${
              isBossStep
                ? 'scale-110 bg-[#7c2d12]/90 text-[#fde047] ring-1 ring-[#fbbf24]'
                : 'text-[#a38b70] opacity-70'
            }`}
          >
            <Crown className="mr-0.5 h-3 w-3" aria-hidden />
            <span aria-hidden>👑</span>
          </span>
        </div>
      </div>

      {/* Right: Hearts, Shield, Wave, Combo, Score, Active Relics */}
      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2.5">
        {/* Hearts + Optional Shield */}
        <div className="flex items-center gap-1.5">
          <div
            data-testid="endless-hearts"
            aria-label={`Còn ${safeHearts} trên ${safeMaxHearts} tim`}
            className="wb-row-box flex items-center gap-1 px-2 py-1"
          >
            {Array.from({ length: safeMaxHearts }, (_, idx) => (
              <Heart
                key={idx}
                className={`h-4 w-4 transition-transform ${
                  idx < safeHearts
                    ? 'fill-[#fb7185] text-[#fb7185]'
                    : 'fill-transparent text-[#574133]'
                }`}
              />
            ))}
          </div>

          {shieldActive && (
            <span
              data-testid="tower-shield-indicator"
              title="Khiên Aegis đang bảo vệ (chặn 1 lần mất Tim)"
              className="inline-flex items-center gap-1 rounded-lg border-2 border-[#38bdf8] bg-[#0c4a6e]/85 px-2 py-1 text-xs font-black text-[#bae6fd] shadow-[0_0_12px_rgba(56,189,248,0.45)]"
            >
              <Shield className="h-3.5 w-3.5 text-[#38bdf8]" aria-hidden />
              <span aria-hidden>🛡️</span>
            </span>
          )}
        </div>

        {/* Wave / Floor (exact textContent "Tầng {wave}" preserved for tests) */}
        <div className="wb-row-box flex items-center gap-1 px-2.5 py-1 font-mono text-xs font-black sm:text-sm">
          <span data-testid="endless-wave" className="text-[#ffd46b]">
            Tầng {safeWave}
          </span>
          {mode === 'sprint-15' && (
            <span className="text-[11px] font-bold text-[#d6bfa3]">/15</span>
          )}
        </div>

        {/* Combo */}
        <span
          data-testid="endless-combo"
          className={`rounded-lg border-2 px-2.5 py-1 font-mono text-xs font-black sm:text-sm ${
            combo >= 6
              ? 'border-[#38bdf8] bg-[#0c4a6e]/75 text-[#7dd3fc]'
              : combo >= 3
                ? 'border-[#ffd46b] bg-[#78350f]/75 text-[#ffd46b]'
                : 'wb-row-box text-[#d6bfa3]'
          }`}
        >
          🔥 x{combo}
          {comboMult > 1 ? ` (×${comboMult})` : ''}
        </span>

        {/* Score */}
        <span
          data-testid="endless-score"
          className="wb-row-highlight px-2.5 py-1 font-mono text-xs font-black text-[#fff3de] tabular-nums sm:px-3 sm:text-sm"
        >
          {formatInt(score, locale)} điểm
        </span>

        {/* Compact Active Relic Chips */}
        {ownedRelics.length > 0 && (
          <div
            data-testid="tower-hud-relics"
            aria-label="Cổ vật đang kích hoạt"
            className="wb-row-box flex items-center gap-1 px-1.5 py-0.5"
          >
            {ownedRelics.map((relicId) => {
              const relic = TOWER_RELIC_BY_ID[relicId];
              if (!relic) return null;
              return (
                <span
                  key={relicId}
                  data-testid={`tower-hud-relic-${relicId}`}
                  title={`${relic.name}: ${relic.shortDesc}`}
                  className="inline-flex h-6 w-6 items-center justify-center rounded border border-[#7c4f31] bg-[#2a180d] text-xs"
                >
                  {relic.icon}
                </span>
              );
            })}
          </div>
        )}
      </div>
    </header>
  );
};
