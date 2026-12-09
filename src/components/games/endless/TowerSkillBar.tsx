'use client';

import React, { useEffect } from 'react';
import {
  canCastSkill,
  getEffectiveSkillCost,
  TOWER_SKILLS,
  type SkillCastContext,
  type TowerSkillId,
} from '@/lib/games/survivalTowerRelics';

export interface TowerSkillBarProps {
  energy: number;
  maxEnergy?: number;
  disabled?: boolean;
  freezeActive?: boolean;
  shieldActive?: boolean;
  hintUsed?: boolean;
  freeHintAvailable?: boolean;
  isBossFloor?: boolean;
  onCastSkill: (skillId: TowerSkillId) => void;
}

const SKILL_DISPLAY: Record<
  TowerSkillId,
  { label: string; keycap: 'F1' | 'F2' | 'F3' | 'F4'; readyBorder: string }
> = {
  freeze: {
    label: 'Đóng Băng',
    keycap: 'F1',
    readyBorder: 'border-[#38bdf8] shadow-[0_0_14px_-4px_rgba(56,189,248,0.65)]',
  },
  shield: {
    label: 'Khiên Thành',
    keycap: 'F2',
    readyBorder: 'border-[#34d399] shadow-[0_0_14px_-4px_rgba(52,211,153,0.65)]',
  },
  lightning: {
    label: 'Sấm Sét',
    keycap: 'F3',
    readyBorder: 'border-[#fbbf24] shadow-[0_0_14px_-4px_rgba(251,191,36,0.7)]',
  },
  hint: {
    label: 'Gợi ý 50/50',
    keycap: 'F4',
    readyBorder: 'border-[#c084fc] shadow-[0_0_14px_-4px_rgba(192,132,252,0.65)]',
  },
};

const HOTKEY_TO_SKILL: Record<string, TowerSkillId> = {
  F1: 'freeze',
  F2: 'shield',
  F3: 'lightning',
  F4: 'hint',
};

const ENERGY_SEGMENTS = 10;

export const TowerSkillBar: React.FC<TowerSkillBarProps> = ({
  energy,
  maxEnergy = 100,
  disabled = false,
  freezeActive = false,
  shieldActive = false,
  hintUsed = false,
  freeHintAvailable = false,
  isBossFloor = false,
  onCastSkill,
}) => {
  const safeMax = Math.max(1, maxEnergy);
  const clampedEnergy = Math.max(0, Math.min(safeMax, Math.floor(energy)));
  const filledSegments = Math.round((clampedEnergy / safeMax) * ENERGY_SEGMENTS);

  const castCtx: SkillCastContext = {
    freezeActive,
    shieldActive,
    hintUsed,
    freeHintAvailable,
    isBossFloor,
    locked: disabled,
  };

  useEffect(() => {
    if (disabled) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      const skillId = HOTKEY_TO_SKILL[event.key];
      if (!skillId) return;

      // Prevent browser F1 Help / F3 Find while active in tower combat
      event.preventDefault();
      if (
        canCastSkill(skillId, clampedEnergy, {
          freezeActive,
          shieldActive,
          hintUsed,
          freeHintAvailable,
          isBossFloor,
          locked: disabled,
        })
      ) {
        onCastSkill(skillId);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    disabled,
    clampedEnergy,
    freezeActive,
    shieldActive,
    hintUsed,
    freeHintAvailable,
    isBossFloor,
    onCastSkill,
  ]);

  return (
    <section
      data-testid="tower-skill-bar"
      aria-label="Thanh kỹ năng chiến thuật"
      className="wb-row-box space-y-2.5 p-3 sm:p-3.5"
    >
      {/* Segmented Combo Energy Bar */}
      <div className="flex items-center gap-2.5">
        <div className="flex shrink-0 items-center gap-1 font-mono text-xs font-black text-[#fde047]">
          <span aria-hidden>⚡</span>
          <span>Năng lượng</span>
        </div>

        <div
          data-testid="tower-energy-meter"
          role="progressbar"
          aria-valuenow={clampedEnergy}
          aria-valuemin={0}
          aria-valuemax={safeMax}
          aria-label={`Năng lượng kỹ năng ${clampedEnergy} trên ${safeMax}`}
          className="grid flex-1 grid-cols-10 gap-1 rounded-md border-2 border-[#1c1008] bg-[#23140b] p-1"
        >
          {Array.from({ length: ENERGY_SEGMENTS }, (_, idx) => {
            const active = idx < filledSegments;
            const isFull = clampedEnergy >= safeMax;
            return (
              <div
                key={idx}
                className={`h-2.5 rounded-[2px] transition-all duration-150 ${
                  active
                    ? isFull
                      ? 'bg-[#38bdf8] shadow-[0_0_8px_rgba(56,189,248,0.85)]'
                      : 'bg-gradient-to-t from-[#f59e0b] to-[#fde047]'
                    : 'bg-[#362216]'
                }`}
              />
            );
          })}
        </div>

        <span
          data-testid="tower-energy-value"
          className="w-14 shrink-0 text-right font-mono text-xs font-black text-[#fff3de] tabular-nums"
        >
          {clampedEnergy}/{safeMax}
        </span>
      </div>

      {/* 4 Tactile Skill Buttons */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {TOWER_SKILLS.map((skill) => {
          const display = SKILL_DISPLAY[skill.id];
          const cost = getEffectiveSkillCost(skill.id, castCtx);
          const ready = canCastSkill(skill.id, clampedEnergy, castCtx);
          const isActiveEffect =
            (skill.id === 'freeze' && freezeActive) ||
            (skill.id === 'shield' && shieldActive);

          return (
            <button
              key={skill.id}
              type="button"
              data-testid={`tower-skill-${skill.id}`}
              data-ready={ready ? 'true' : 'false'}
              disabled={!ready}
              onClick={() => onCastSkill(skill.id)}
              title={`${skill.name}: ${skill.desc} (${display.keycap})`}
              className={`wb-btn relative flex flex-col items-start gap-1 px-2.5 py-2 text-left transition-all ${
                ready
                  ? `${display.readyBorder} cursor-pointer opacity-100 hover:-translate-y-0.5`
                  : 'cursor-not-allowed opacity-50 grayscale-[35%]'
              }`}
            >
              <div className="flex w-full items-center justify-between gap-1">
                <span className="inline-flex items-center gap-1 text-xs font-black text-[#fff3de] sm:text-sm">
                  <span aria-hidden>{skill.icon}</span>
                  <span className="truncate">{display.label}</span>
                </span>
                <kbd className="rounded border border-[#1c1008] bg-[#24140a] px-1.5 py-0.5 font-mono text-[10px] font-black text-[#d6bfa3]">
                  {display.keycap}
                </kbd>
              </div>

              <div className="flex w-full items-center justify-between gap-1 text-[11px]">
                <span className="truncate font-semibold text-[#d6bfa3]">
                  {isActiveEffect ? 'Đang kích hoạt' : skill.shortDesc}
                </span>
                <span
                  className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-black ${
                    cost === 0
                      ? 'bg-[#065f46] text-[#a7f3d0]'
                      : ready
                        ? 'bg-[#78350f] text-[#fde047]'
                        : 'bg-[#2a180d] text-[#a38b70]'
                  }`}
                >
                  {cost === 0 ? 'Miễn phí' : `${cost}⚡`}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
};
