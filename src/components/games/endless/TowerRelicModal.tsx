'use client';

import React, { useEffect } from 'react';
import type {
  TowerRelicDef,
  TowerRelicRarity,
} from '@/lib/games/survivalTowerRelics';

export interface TowerRelicModalProps {
  open?: boolean;
  wave?: number;
  options: readonly TowerRelicDef[];
  onSelect: (relic: TowerRelicDef) => void;
  onSkip: () => void;
}

const RARITY_STYLE: Record<
  TowerRelicRarity,
  { label: string; badgeClass: string; cardBorder: string }
> = {
  common: {
    label: 'Phổ Thông',
    badgeClass: 'border-[#94a3b8] bg-[#1e293b] text-[#e2e8f0]',
    cardBorder: 'border-[#7c4f31] hover:border-[#cbd5e1]',
  },
  rare: {
    label: 'Hiếm',
    badgeClass: 'border-[#38bdf8] bg-[#0c4a6e] text-[#bae6fd]',
    cardBorder: 'border-[#0284c7] hover:border-[#7dd3fc]',
  },
  epic: {
    label: 'Sử Thi',
    badgeClass: 'border-[#c084fc] bg-[#4c1d95] text-[#f3e8ff]',
    cardBorder: 'border-[#a855f7] hover:border-[#e9d5ff]',
  },
};

export const TowerRelicModal: React.FC<TowerRelicModalProps> = ({
  open = true,
  wave,
  options,
  onSelect,
  onSkip,
}) => {
  useEffect(() => {
    if (!open || options.length === 0) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (event.key === '1' && options[0]) {
        event.preventDefault();
        onSelect(options[0]);
      } else if (event.key === '2' && options[1]) {
        event.preventDefault();
        onSelect(options[1]);
      } else if (event.key === '3' && options[2]) {
        event.preventDefault();
        onSelect(options[2]);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, options, onSelect]);

  if (!open || options.length === 0) return null;

  return (
    <div
      data-testid="tower-relic-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tower-relic-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
    >
      <div className="wb-wood-board w-full max-w-[780px] space-y-4 p-4 sm:p-6">
        <div className="text-center">
          <p className="text-xs font-black uppercase tracking-widest text-[#ffd46b]">
            {wave ? `🏆 Đánh bại Boss Tầng ${wave}` : '🏆 Kho Báu Cổ Vật'}
          </p>
          <h2
            id="tower-relic-modal-title"
            className="mt-1 text-xl font-black text-[#fff3de] sm:text-2xl"
          >
            Chọn 1 Cổ Vật Tăng Sức Mạnh
          </h2>
          <p className="mt-1 text-xs font-semibold text-[#d6bfa3] sm:text-sm">
            Nhấn phím <kbd className="rounded bg-[#24140a] px-1.5 py-0.5 font-mono text-[#ffd46b]">1</kbd>,{' '}
            <kbd className="rounded bg-[#24140a] px-1.5 py-0.5 font-mono text-[#ffd46b]">2</kbd> hoặc{' '}
            <kbd className="rounded bg-[#24140a] px-1.5 py-0.5 font-mono text-[#ffd46b]">3</kbd> để chọn nhanh.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {options.map((relic, idx) => {
            const rarity = RARITY_STYLE[relic.rarity];
            return (
              <button
                key={relic.id}
                type="button"
                data-testid={`tower-relic-card-${relic.id}`}
                onClick={() => onSelect(relic)}
                className={`group flex flex-col justify-between rounded-xl border-2 bg-[#2b180d]/95 p-4 text-left shadow-[0_6px_0_#1c1008] transition-all hover:-translate-y-1 hover:bg-[#382012] ${rarity.cardBorder}`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[10px] font-black uppercase tracking-wider ${rarity.badgeClass}`}
                    >
                      {rarity.label}
                    </span>
                    <kbd className="rounded border border-[#5c3a24] bg-[#1c1008] px-2 py-0.5 font-mono text-xs font-black text-[#ffd46b]">
                      {idx + 1}
                    </kbd>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <span
                      aria-hidden
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-[#1c1008] bg-[#432717] text-2xl transition-transform group-hover:scale-110"
                    >
                      {relic.icon}
                    </span>
                    <div>
                      <h3 className="text-sm font-black text-[#fff3de] sm:text-base">
                        {relic.name}
                      </h3>
                      <p className="text-xs font-bold text-[#ffd46b]">
                        {relic.shortDesc}
                      </p>
                    </div>
                  </div>

                  <p className="text-xs leading-relaxed text-[#d6bfa3]">
                    {relic.desc}
                  </p>
                </div>

                <div className="mt-4 w-full rounded-lg border border-[#5c3a24] bg-[#4a2d1b] py-1.5 text-center text-xs font-black text-[#fff3de] transition-colors group-hover:border-[#ffd46b] group-hover:bg-[#78350f] group-hover:text-[#ffd46b]">
                  Nhận Cổ Vật
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex justify-center pt-1">
          <button
            type="button"
            data-testid="tower-relic-skip-btn"
            onClick={onSkip}
            className="wb-btn px-4 py-1.5 text-xs text-[#d6bfa3] sm:text-sm"
          >
            Bỏ qua &amp; tiếp tục leo tháp
          </button>
        </div>
      </div>
    </div>
  );
};
