'use client';

import React, { useEffect } from 'react';
import {
  canUsePowerup,
  LANE_POWERUP_BY_ID,
  type LanePowerupContext,
  type LanePowerupId,
} from '@/lib/games/laneRunnerV2';

export interface LanePowerupBarProps {
  energy: number;
  context?: LanePowerupContext;
  nitroCostMult?: number;
  disabled?: boolean;
  onActivate: (id: LanePowerupId) => void;
}

interface PowerupButtonMeta {
  id: LanePowerupId;
  icon: string;
  label: string;
  hotkey: string;
}

const POWERUP_BUTTONS: readonly PowerupButtonMeta[] = [
  { id: 'nitro', icon: '🚀', label: 'Nitro x2', hotkey: '1' },
  { id: 'shield', icon: '🛡️', label: 'Giáp Xe', hotkey: '2' },
  { id: 'magnet', icon: '🧲', label: 'Nam Châm', hotkey: '3' },
  { id: 'brake', icon: '⏱️', label: 'Phanh Chậm', hotkey: '4' },
] as const;

const ENERGY_SEGMENTS = 10;

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  ) {
    return true;
  }
  return target.isContentEditable;
}

export const LanePowerupBar: React.FC<LanePowerupBarProps> = ({
  energy,
  context,
  nitroCostMult = 1,
  disabled = false,
  onActivate,
}) => {
  const safeEnergy = Number.isFinite(energy) ? Math.max(0, Math.min(100, Math.round(energy))) : 0;
  const filledSegments = Math.floor((safeEnergy / 100) * ENERGY_SEGMENTS);

  const getEffectiveCost = (id: LanePowerupId): number => {
    const baseCost = LANE_POWERUP_BY_ID[id].cost;
    if (id === 'nitro' && nitroCostMult > 0 && nitroCostMult < 1) {
      return Math.max(1, Math.round(baseCost * nitroCostMult));
    }
    return baseCost;
  };

  const isPowerupUsable = (id: LanePowerupId): boolean => {
    if (disabled) return false;
    const baseCost = LANE_POWERUP_BY_ID[id].cost;
    const effectiveCost = getEffectiveCost(id);
    const checkEnergy =
      id === 'nitro' && effectiveCost < baseCost && safeEnergy >= effectiveCost
        ? Math.max(safeEnergy, baseCost)
        : safeEnergy;
    return canUsePowerup(id, checkEnergy, context);
  };

  const isPowerupActive = (id: LanePowerupId): boolean => {
    if (!context) return false;
    if (id === 'nitro') return Boolean(context.nitroActive);
    if (id === 'shield') return Boolean(context.hasActiveShield);
    if (id === 'magnet') return Boolean(context.magnetActive);
    if (id === 'brake') return Boolean(context.brakeActive);
    return false;
  };

  useEffect(() => {
    if (disabled) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const matched = POWERUP_BUTTONS.find((btn) => btn.hotkey === e.key);
      if (!matched) return;

      const baseCost = LANE_POWERUP_BY_ID[matched.id].cost;
      const effectiveCost =
        matched.id === 'nitro' && nitroCostMult > 0 && nitroCostMult < 1
          ? Math.max(1, Math.round(baseCost * nitroCostMult))
          : baseCost;
      const checkEnergy =
        matched.id === 'nitro' && effectiveCost < baseCost && safeEnergy >= effectiveCost
          ? Math.max(safeEnergy, baseCost)
          : safeEnergy;

      if (canUsePowerup(matched.id, checkEnergy, context)) {
        e.preventDefault();
        onActivate(matched.id);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [disabled, safeEnergy, context, nitroCostMult, onActivate]);

  return (
    <div
      data-testid="lane-powerup-bar"
      className="wb-row-box flex flex-col gap-2.5 rounded-xl border-2 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between"
    >
      {/* Thanh Năng Lượng phân đoạn (0–100) */}
      <div className="flex items-center gap-2.5 sm:min-w-[175px]">
        <div className="flex flex-col">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] font-extrabold uppercase tracking-wider text-[#ffd46b]">
              ⚡ Năng lượng
            </span>
            <span
              data-testid="lane-energy-value"
              className="font-mono text-xs font-black text-[#38bdf8] tabular-nums"
            >
              {safeEnergy}/100
            </span>
          </div>
          <div
            role="progressbar"
            aria-label="Năng lượng kỹ năng"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={safeEnergy}
            className="mt-1 flex items-center gap-1"
          >
            {Array.from({ length: ENERGY_SEGMENTS }).map((_, idx) => {
              const filled = idx < filledSegments;
              return (
                <span
                  key={idx}
                  className={`h-2.5 w-3 rounded-[3px] border border-[#1c1008] transition-colors ${
                    filled
                      ? safeEnergy >= 80
                        ? 'bg-[#fde047] shadow-[0_0_6px_rgba(253,224,71,0.7)]'
                        : 'bg-[#38bdf8]'
                      : 'bg-[#2a180d]'
                  }`}
                />
              );
            })}
          </div>
        </div>
      </div>

      {/* 4 nút Power-up xúc giác với phím tắt [1]-[4] */}
      <div className="grid flex-1 grid-cols-2 gap-1.5 sm:grid-cols-4 sm:gap-2">
        {POWERUP_BUTTONS.map((btn) => {
          const def = LANE_POWERUP_BY_ID[btn.id];
          const cost = getEffectiveCost(btn.id);
          const usable = isPowerupUsable(btn.id);
          const active = isPowerupActive(btn.id);

          return (
            <button
              key={btn.id}
              type="button"
              data-testid={`lane-powerup-${btn.id}`}
              data-active={active ? 'true' : 'false'}
              disabled={!usable}
              title={`${btn.label} (${cost} năng lượng) — ${def.shortDesc}`}
              onClick={() => onActivate(btn.id)}
              className={`relative flex items-center justify-between gap-1.5 rounded-lg border-2 px-2.5 py-1.5 text-left transition active:scale-[0.97] ${
                active
                  ? 'border-[#4ade80] bg-[#14532d]/85 text-[#fff3de] ring-1 ring-[#4ade80]'
                  : usable
                  ? 'border-[#ffd46b] bg-[#3b2111] text-[#fff3de] hover:brightness-110'
                  : 'border-[#1c1008] bg-[#21130a] text-[#8d725b] opacity-65'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1 truncate text-xs font-black">
                  <span aria-hidden="true">{btn.icon}</span>
                  <span className="truncate">{btn.label}</span>
                </div>
                <div className="mt-0.5 font-mono text-[10px] font-bold text-[#d6bfa3]">
                  {active ? 'Đang bật' : `⚡${cost}`}
                </div>
              </div>
              <kbd className="shrink-0 rounded border border-[#1c1008] bg-[#1a0f08] px-1.5 py-0.5 font-mono text-[10px] font-black text-[#ffd46b]">
                {btn.hotkey}
              </kbd>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default LanePowerupBar;
