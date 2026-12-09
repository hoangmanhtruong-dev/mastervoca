'use client';

import React, { useEffect } from 'react';
import { Wrench } from 'lucide-react';
import { formatInt } from '@/lib/core/format';
import type { CarUpgradeDef, CarUpgradeId, CarUpgradeRarity } from '@/lib/games/laneRunnerV2';

export interface LanePitStopModalProps {
  checkpointM: number;
  upgrades: readonly CarUpgradeDef[];
  onSelectUpgrade: (id: CarUpgradeId) => void;
  onSkip: () => void;
  disabled?: boolean;
  locale?: 'vi' | 'en';
}

const RARITY_STYLE: Record<
  CarUpgradeRarity,
  { label: string; badgeClass: string; borderClass: string }
> = {
  common: {
    label: 'Phổ Thông',
    badgeClass: 'bg-[#38bdf8]/20 text-[#7dd3fc] border-[#38bdf8]/60',
    borderClass: 'border-[#38bdf8]/70 hover:border-[#38bdf8]',
  },
  rare: {
    label: 'Hiếm',
    badgeClass: 'bg-[#c084fc]/20 text-[#e9d5ff] border-[#c084fc]/70',
    borderClass: 'border-[#c084fc]/80 hover:border-[#d8b4fe]',
  },
  epic: {
    label: 'Sử Thi',
    badgeClass: 'bg-[#facc15]/20 text-[#fef08a] border-[#facc15]/80',
    borderClass: 'border-[#facc15] hover:border-[#fef08a] shadow-[0_0_16px_rgba(250,204,21,0.3)]',
  },
};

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

export const LanePitStopModal: React.FC<LanePitStopModalProps> = ({
  checkpointM,
  upgrades,
  onSelectUpgrade,
  onSkip,
  disabled = false,
  locale = 'vi',
}) => {
  useEffect(() => {
    if (disabled) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === '1' || e.key === '2' || e.key === '3') {
        const idx = Number(e.key) - 1;
        const chosen = upgrades[idx];
        if (chosen) {
          e.preventDefault();
          onSelectUpgrade(chosen.id);
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onSkip();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [disabled, upgrades, onSelectUpgrade, onSkip]);

  return (
    <div
      data-testid="lane-pitstop-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Trạm Pit-Stop nâng cấp xe đua"
      className="absolute inset-0 z-30 flex items-center justify-center rounded-xl bg-[#0d1021]/92 p-3 backdrop-blur-xs sm:p-5"
    >
      <div className="wb-row-box w-full max-w-[780px] space-y-4 rounded-2xl border-2 border-[#ffd46b] bg-[#1e120a] p-4 shadow-2xl sm:p-5">
        {/* Tiêu đề trạm Pit-Stop */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-[#1c1008] bg-[#ffd46b] text-[#1c1008]">
              <Wrench className="h-5 w-5" />
            </span>
            <div>
              <p className="font-mono text-[11px] font-black uppercase tracking-[0.14em] text-[#ffd46b]">
                🏁 Vượt Checkpoint {formatInt(checkpointM, locale)}m
              </p>
              <h3 className="text-lg font-black text-[#fff3de] sm:text-xl">
                Trạm Pit-Stop — Chọn 1 Nâng Cấp Xe
              </h3>
            </div>
          </div>

          <span className="rounded-full border border-[#5c4033] bg-[#2a180d] px-2.5 py-1 font-mono text-[11px] font-bold text-[#d6bfa3]">
            Phím 1 · 2 · 3 để chọn nhanh
          </span>
        </div>

        {/* 3 thẻ nâng cấp xe */}
        {upgrades.length > 0 ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {upgrades.slice(0, 3).map((upgrade, idx) => {
              const rarity = RARITY_STYLE[upgrade.rarity];
              return (
                <button
                  key={upgrade.id}
                  type="button"
                  data-testid={`lane-upgrade-card-${upgrade.id}`}
                  disabled={disabled}
                  onClick={() => onSelectUpgrade(upgrade.id)}
                  className={`flex flex-col justify-between gap-2.5 rounded-xl border-2 bg-[#2a180d] p-3.5 text-left transition hover:-translate-y-0.5 hover:brightness-110 active:scale-[0.98] disabled:opacity-50 ${rarity.borderClass}`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex h-11 w-11 items-center justify-center rounded-lg border-2 border-[#1c1008] bg-[#1a0f08] text-2xl">
                        {upgrade.icon}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-black uppercase ${rarity.badgeClass}`}
                        >
                          {rarity.label}
                        </span>
                        <kbd className="rounded border border-[#1c1008] bg-[#1a0f08] px-1.5 py-0.5 font-mono text-[11px] font-black text-[#ffd46b]">
                          {idx + 1}
                        </kbd>
                      </div>
                    </div>

                    <div>
                      <p className="text-sm font-black text-[#fff3de] sm:text-base">
                        {upgrade.name}
                      </p>
                      <p className="mt-0.5 text-xs font-extrabold text-[#ffd46b]">
                        {upgrade.shortDesc}
                      </p>
                    </div>
                  </div>

                  <p className="text-[11px] font-medium leading-relaxed text-[#d6bfa3]">
                    {upgrade.desc}
                  </p>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="rounded-xl border-2 border-[#5c4033] bg-[#2a180d] p-4 text-center text-sm font-bold text-[#d6bfa3]">
            Xe của bạn đã lắp đủ toàn bộ nâng cấp tối thượng!
          </div>
        )}

        {/* Nút bỏ qua */}
        <div className="flex items-center justify-end pt-1">
          <button
            type="button"
            data-testid="lane-pitstop-skip-btn"
            disabled={disabled}
            onClick={onSkip}
            className="wb-btn px-4 py-2 text-xs font-extrabold text-[#d6bfa3]"
          >
            Bỏ qua & Tiếp tục đua →
          </button>
        </div>
      </div>
    </div>
  );
};

export default LanePitStopModal;
