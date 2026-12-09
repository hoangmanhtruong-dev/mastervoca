'use client';

import React from 'react';
import { ArrowLeft, Flag, Flame, Gauge, Heart, Volume2, VolumeX } from 'lucide-react';
import { formatInt } from '@/lib/core/format';
import type { LaneBiomeTheme } from '@/lib/games/laneBiomes';
import { CAR_UPGRADE_BY_ID, type CarUpgradeId } from '@/lib/games/laneRunnerV2';

export interface LaneTopHudProps {
  lives: number;
  maxLives: number;
  hasShield?: boolean;
  distanceM: number;
  nextCheckpointM: number;
  combo: number;
  score: number;
  biome: LaneBiomeTheme;
  ownedUpgrades: readonly CarUpgradeId[];
  gateBadgeText?: string;
  onAbort: () => void;
  soundOn?: boolean;
  onToggleSound?: () => void;
  locale?: 'vi' | 'en';
}

export const LaneTopHud: React.FC<LaneTopHudProps> = ({
  lives,
  maxLives,
  hasShield = false,
  distanceM,
  nextCheckpointM,
  combo,
  score,
  biome,
  ownedUpgrades,
  gateBadgeText,
  onAbort,
  soundOn,
  onToggleSound,
  locale = 'vi',
}) => {
  const safeMaxLives = Math.max(1, Math.floor(maxLives));
  const safeLives = Math.max(0, Math.min(safeMaxLives, Math.floor(lives)));
  const biomeStyle = {
    '--lane-accent': biome.accent,
    borderColor: 'var(--lane-accent)',
    backgroundColor: biome.pillBg,
  } as React.CSSProperties;

  return (
    <header className="wb-wood-header mx-auto mb-3.5 flex max-w-[920px] flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-3.5 sm:py-2.5">
      {/* Trái: Nút về Sảnh, Pill Chặng đường (Biome), & Số cổng */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          data-testid="lane-abort-btn"
          onClick={onAbort}
          className="wb-btn inline-flex items-center gap-1 px-2.5 py-1.5 text-xs"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Sảnh Đấu</span>
        </button>

        <span
          data-testid="lane-biome-pill"
          style={biomeStyle}
          className="inline-flex items-center gap-1.5 rounded-full border-2 px-2.5 py-0.5 font-mono text-[11px] font-black text-[#fff3de] shadow-xs"
        >
          <span aria-hidden="true">{biome.emoji}</span>
          <span>{biome.name}</span>
        </span>

        {gateBadgeText && (
          <span className="rounded-md border-2 border-[#1c1008] bg-[#2a180d] px-2 py-0.5 font-mono text-[11px] font-extrabold text-[#ffd46b]">
            {gateBadgeText}
          </span>
        )}
      </div>

      {/* Phải: Tim + Khiên, Quãng đường, Checkpoint, Combo, Điểm, Nâng cấp & Âm thanh */}
      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
        {/* Thanh Tim + chỉ báo Khiên */}
        <div
          data-testid="lane-lives"
          aria-label={`Còn ${safeLives} trên ${safeMaxLives} tim${hasShield ? ', có khiên bảo vệ' : ''}`}
          className="flex items-center gap-1 rounded-md border-2 border-[#1c1008] bg-[#2a180d] px-2 py-1"
        >
          {Array.from({ length: safeMaxLives }).map((_, i) => (
            <Heart
              key={i}
              className={`h-3.5 w-3.5 sm:h-4 sm:w-4 ${
                i < safeLives ? 'fill-[#ef4444] text-[#ef4444]' : 'text-[#5c4033]'
              }`}
            />
          ))}
          {hasShield && (
            <span
              data-testid="lane-shield-indicator"
              title="Khiên Năng Lượng đang kích hoạt"
              className="ml-0.5 text-xs leading-none"
            >
              🛡️
            </span>
          )}
        </div>

        {/* Quãng đường (m) */}
        <div
          data-testid="lane-distance"
          className="flex items-center gap-1 rounded-md border-2 border-[#1c1008] bg-[#2a180d] px-2 py-1 font-mono text-xs font-black text-[#38bdf8] tabular-nums"
        >
          <Gauge className="h-3.5 w-3.5" />
          <span>{formatInt(distanceM, locale)}m</span>
        </div>

        {/* Tiến độ tới mốc Checkpoint */}
        <div
          data-testid="lane-checkpoint-indicator"
          title="Quãng đường tới Checkpoint tiếp theo"
          className="hidden items-center gap-1 rounded-md border-2 border-[#1c1008] bg-[#2a180d] px-2 py-1 font-mono text-[11px] font-extrabold text-[#fde047] tabular-nums sm:flex"
        >
          <Flag className="h-3 w-3" />
          <span>
            {formatInt(distanceM, locale)}/{formatInt(nextCheckpointM, locale)}m
          </span>
        </div>

        {/* Chuỗi Combo */}
        <div
          data-testid="lane-combo"
          className="flex items-center gap-1 rounded-md border-2 border-[#1c1008] bg-[#2a180d] px-2 py-1 font-mono text-xs font-black text-[#ffd46b] tabular-nums"
        >
          <Flame className="h-3.5 w-3.5 text-[#f59e0b]" />
          <span>×{combo}</span>
        </div>

        {/* Điểm */}
        <div
          data-testid="lane-score"
          className="rounded-md border-2 border-[#1c1008] bg-[#2a180d] px-2 py-1 font-mono text-xs font-black text-[#fff3de] tabular-nums"
        >
          {formatInt(score, locale)} điểm
        </div>

        {/* Chip nâng cấp xe đã sở hữu */}
        {ownedUpgrades.length > 0 && (
          <div className="flex items-center gap-1" aria-label="Nâng cấp xe đang sở hữu">
            {ownedUpgrades.map((id) => {
              const def = CAR_UPGRADE_BY_ID[id];
              if (!def) return null;
              return (
                <span
                  key={id}
                  data-testid={`lane-hud-upgrade-${id}`}
                  title={`${def.name}: ${def.shortDesc}`}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md border-2 border-[#ffd46b]/70 bg-[#2a180d] text-xs shadow-xs"
                >
                  {def.icon}
                </span>
              );
            })}
          </div>
        )}

        {/* Nút bật/tắt âm thanh (tùy chọn) */}
        {onToggleSound && typeof soundOn === 'boolean' && (
          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundOn ? 'Tắt âm thanh' : 'Bật âm thanh'}
            className="wb-btn inline-flex items-center justify-center px-2 py-1.5 text-xs"
          >
            {soundOn ? (
              <Volume2 className="h-4 w-4 text-[#ffd46b]" />
            ) : (
              <VolumeX className="h-4 w-4 text-[#d6bfa3]" />
            )}
          </button>
        )}
      </div>
    </header>
  );
};

export default LaneTopHud;
