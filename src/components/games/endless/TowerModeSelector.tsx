'use client';

import React from 'react';
import type { TowerRunMode } from '@/lib/games/survivalTower';

export interface TowerModeSelectorProps {
  value: TowerRunMode;
  onChange: (mode: TowerRunMode) => void;
  hardWordsCount?: number;
  disabled?: boolean;
}

interface ModeCardDef {
  id: TowerRunMode;
  icon: string;
  title: string;
  badge: string;
  desc: string;
}

const MODE_CARDS: readonly ModeCardDef[] = [
  {
    id: 'endless',
    icon: '🏰',
    title: 'Leo Tháp Vô Tận',
    badge: 'Mặc định',
    desc: 'Vượt qua 5 vùng sinh thái, săn Cổ vật sau mỗi tầng Boss và lập kỷ lục tầng cao nhất.',
  },
  {
    id: 'sprint-15',
    icon: '⚔️',
    title: 'Thử Thách 15 Tầng',
    badge: 'Tốc chiến',
    desc: 'Chinh phục 15 tầng liên tiếp và hạ gục Đại Trùm Tầng 15 để giành cúp tốc độ.',
  },
  {
    id: 'hard-words',
    icon: '📓',
    title: 'Thanh Tẩy Sổ Tay',
    badge: 'Ôn từ khó',
    desc: 'Ưu tiên triệu hồi các từ hay gõ sai & từ yếu trong SRS để luyện phản xạ dứt điểm.',
  },
] as const;

export const TowerModeSelector: React.FC<TowerModeSelectorProps> = ({
  value,
  onChange,
  hardWordsCount = 0,
  disabled = false,
}) => {
  const safeHardCount = Math.max(0, Math.floor(hardWordsCount));

  return (
    <div
      data-testid="tower-mode-selector"
      role="radiogroup"
      aria-label="Chọn chế độ leo Tháp Sinh Tồn"
      className="grid grid-cols-1 gap-2.5 sm:grid-cols-3"
    >
      {MODE_CARDS.map((card) => {
        const selected = value === card.id;
        return (
          <button
            key={card.id}
            type="button"
            role="radio"
            aria-checked={selected}
            data-testid={`tower-mode-${card.id}`}
            data-selected={selected ? 'true' : 'false'}
            disabled={disabled}
            onClick={() => onChange(card.id)}
            className={`flex flex-col justify-between rounded-xl border-2 p-3 text-left transition-all ${
              selected
                ? 'border-[#ffd46b] bg-[#5c361c]/95 shadow-[0_0_20px_-6px_rgba(255,212,107,0.55)]'
                : 'border-[#2b180d] bg-[#2b180d]/85 hover:border-[#7c4f31] hover:bg-[#3a2213]'
            } ${disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-black text-[#fff3de]">
                  <span aria-hidden className="text-base">
                    {card.icon}
                  </span>
                  <span>{card.title}</span>
                </span>
                <span
                  className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-black ${
                    selected
                      ? 'bg-[#ffd46b] text-[#261408]'
                      : 'bg-[#1c1008] text-[#d6bfa3]'
                  }`}
                >
                  {card.badge}
                </span>
              </div>

              <p className="text-xs leading-relaxed text-[#d6bfa3]">
                {card.desc}
              </p>
            </div>

            {card.id === 'hard-words' && (
              <div
                data-testid="tower-hard-words-count"
                className={`mt-2 inline-flex w-fit items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px] font-black ${
                  safeHardCount > 0
                    ? 'border-[#fb7185]/70 bg-[#4c0519]/75 text-[#fecdd3]'
                    : 'border-[#574133] bg-[#1c1008]/75 text-[#d6bfa3]'
                }`}
              >
                <span>{safeHardCount} từ khó đang chờ ôn</span>
              </div>
            )}
          </button>
        );
      })}
    </div>
  );
};
