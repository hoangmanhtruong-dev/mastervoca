'use client';

import React, { useEffect } from 'react';
import './gamekit.css';
import { useLocale } from '@/i18n/LocaleProvider';
import { formatInt } from '@/lib/core/format';
import { soundService } from '@/services/soundService';
import { RotateCcw, Sparkles, Star } from 'lucide-react';

export interface ResultSrsSummary {
  self: number;
  assisted: number;
  wrong: number;
}

export interface ResultOverlayProps {
  score: number;
  xp: number;
  accuracy?: number;
  maxCombo?: number;
  /** 0..3 sao */
  stars: 0 | 1 | 2 | 3;
  isNewBest?: boolean;
  missedWords?: string[];
  /** Phát âm thanh chiến thắng / fanfare phong cách RPG */
  rpgSound?: boolean;
  /** Tóm tắt kết quả ghi SRS 3 mức (Tự nhớ / Có gợi ý / Cần ôn) cho Quick Games */
  srsSummary?: ResultSrsSummary;
  onReplay: () => void;
  onExit: () => void;
}

export const ResultOverlay: React.FC<ResultOverlayProps> = ({
  score,
  xp,
  accuracy,
  maxCombo,
  stars,
  isNewBest = false,
  missedWords = [],
  rpgSound = false,
  srsSummary,
  onReplay,
  onExit,
}) => {
  const { t, locale } = useLocale();

  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    if (rpgSound) {
      if (stars >= 2) {
        soundService.playBossStreakFanfare?.(stars >= 3 ? 8 : 5);
      } else if (stars >= 1) {
        soundService.playVictorySound?.();
      }
    }
    for (let i = 0; i < stars; i++) {
      timers.push(setTimeout(() => soundService.playStarReveal?.(i), 200 + i * 220));
    }
    return () => timers.forEach(clearTimeout);
  }, [stars, rpgSound]);

  const srsTotal = srsSummary ? srsSummary.self + srsSummary.assisted + srsSummary.wrong : 0;

  const headline =
    stars >= 3 ? t('Tuyệt vời!') : stars === 2 ? t('Làm tốt lắm!') : stars === 1 ? t('Khá lắm!') : t('Cố lên nhé!');

  return (
    <div
      data-testid="gk-result"
      className="absolute inset-0 z-30 flex items-center justify-center bg-[#0f172a]/55 p-4 backdrop-blur-sm"
    >
      <div className="gk-panel w-full max-w-md p-6 text-center">
        {isNewBest && (
          <span className="inline-flex items-center gap-1 rounded-full bg-[#fff4d6] px-3 py-1 text-xs font-extrabold text-[#b45309] ring-1 ring-[#f59e0b]/40">
            <Sparkles className="h-3.5 w-3.5 text-[#f59e0b]" />
            {t('Kỷ lục mới!')}
          </span>
        )}

        <h2 className="mt-2 text-2xl font-black text-[#1e3a8a] sm:text-3xl">{headline}</h2>

        {/* 1-3 sao */}
        <div className="mt-3 flex justify-center gap-3" aria-label={t('{n}/3 sao', { n: stars })}>
          {[0, 1, 2].map((i) => {
            const lit = i < stars;
            return (
              <div
                key={i}
                className={lit ? 'gk-star-in' : ''}
                style={{ animationDelay: `${180 + i * 200}ms` }}
              >
                <Star
                  className={`h-11 w-11 ${
                    lit
                      ? 'fill-[#ffd43b] text-[#d97706] drop-shadow-[0_4px_0_rgba(180,83,9,0.45)]'
                      : 'fill-[#e2e8f0] text-[#94a3b8]'
                  }`}
                />
              </div>
            );
          })}
        </div>

        {/* Thống kê */}
        <div className="mt-4 grid grid-cols-3 gap-2 text-xs font-bold">
          <div className="rounded-2xl bg-[#e8f1ff] px-2 py-2.5 text-[#1e3a8a]">
            <div className="text-[11px] opacity-75">{t('Điểm')}</div>
            <div className="mt-0.5 text-xl font-black tabular-nums">{formatInt(score, locale)}</div>
          </div>
          <div className="rounded-2xl bg-[#fff4d6] px-2 py-2.5 text-[#92400e]">
            <div className="text-[11px] opacity-75">XP</div>
            <div className="mt-0.5 text-xl font-black tabular-nums">+{formatInt(xp, locale)}</div>
          </div>
          <div className="rounded-2xl bg-[#ffe4e6] px-2 py-2.5 text-[#9f1239]">
            <div className="text-[11px] opacity-75">
              {accuracy !== undefined ? t('Chính xác') : t('Combo')}
            </div>
            <div className="mt-0.5 text-xl font-black tabular-nums">
              {accuracy !== undefined ? `${accuracy}%` : `×${maxCombo ?? 0}`}
            </div>
          </div>
        </div>

        {/* Tóm tắt ghi SRS 3 mức (Tự nhớ / Có gợi ý / Cần ôn) */}
        {srsSummary && srsTotal > 0 && (
          <div
            data-testid="gk-srs-summary"
            className="mt-4 rounded-2xl bg-[#f5f8ff] p-3 text-left text-xs font-bold text-[#1e3a8a]"
          >
            <div className="text-[11px] opacity-75">{t('Ghi nhớ SRS (3 mức)')}</div>
            <div className="mt-1.5 grid grid-cols-3 gap-1.5 text-center">
              <div className="rounded-xl bg-[#dcfce7] px-2 py-1.5 text-[#166534]">
                <div className="text-[10px] opacity-80">{t('Tự nhớ')}</div>
                <div className="text-sm font-black tabular-nums">{srsSummary.self}</div>
              </div>
              <div className="rounded-xl bg-[#fef3c7] px-2 py-1.5 text-[#92400e]">
                <div className="text-[10px] opacity-80">{t('Có gợi ý')}</div>
                <div className="text-sm font-black tabular-nums">{srsSummary.assisted}</div>
              </div>
              <div className="rounded-xl bg-[#ffe4e6] px-2 py-1.5 text-[#9f1239]">
                <div className="text-[10px] opacity-80">{t('Cần ôn')}</div>
                <div className="text-sm font-black tabular-nums">{srsSummary.wrong}</div>
              </div>
            </div>
          </div>
        )}

        {/* Từ sai đã lưu vào Sổ tay */}
        {missedWords.length > 0 && (
          <div className="mt-4 rounded-2xl bg-[#f5f8ff] p-3 text-left text-xs font-bold text-[#1e3a8a]">
            <div className="text-[11px] opacity-75">{t('Từ cần ôn (đã thêm vào Sổ tay):')}</div>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {missedWords.slice(0, 8).map((w) => (
                <span
                  key={w}
                  className="rounded-full border-2 border-[#1e3a8a]/25 bg-white px-2.5 py-0.5 text-xs font-extrabold"
                >
                  {w}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="mt-5 flex gap-2.5">
          <button
            type="button"
            data-testid="gk-replay-btn"
            onClick={onReplay}
            className="gk-btn gk-btn-go inline-flex flex-1 items-center justify-center gap-2 py-3 text-sm"
          >
            <RotateCcw className="h-4 w-4" />
            {t('Chơi lại')}
          </button>
          <button
            type="button"
            data-testid="gk-exit-btn"
            onClick={onExit}
            className="gk-btn gk-btn-alt flex-1 py-3 text-sm"
          >
            {t('Game khác')}
          </button>
        </div>
      </div>
    </div>
  );
};
