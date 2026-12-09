'use client';

import React, { useEffect } from 'react';
import './gamekit.css';
import { useLocale } from '@/i18n/LocaleProvider';
import { formatInt } from '@/lib/core/format';
import { soundService } from '@/services/soundService';
import { RotateCcw, Sparkles, Star } from 'lucide-react';
import { VoxelButton } from './VoxelButton';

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
    stars >= 3
      ? t('Tuyệt vời!')
      : stars === 2
        ? t('Làm tốt lắm!')
        : stars === 1
          ? t('Khá lắm!')
          : t('Cố lên nhé!');

  return (
    <div
      data-testid="gk-result"
      className="absolute inset-0 z-30 flex items-center justify-center p-4 backdrop-blur-sm"
      style={{ background: 'var(--gk-scrim)' }}
    >
      <div className="gk-panel w-full max-w-md p-6 text-center">
        {isNewBest && (
          <span
            className="inline-flex items-center gap-1 rounded-[8px] border-2 px-3 py-0.5 text-xs font-black"
            style={{
              background: 'var(--gk-chip-amber-bg)',
              color: 'var(--gk-chip-amber-ink)',
              borderColor: 'var(--gk-border)',
            }}
          >
            <Sparkles className="h-3.5 w-3.5 text-[#f59e0b]" />
            {t('Kỷ lục mới!')}
          </span>
        )}

        <h2 className="mt-2 text-2xl font-black sm:text-3xl" style={{ color: 'var(--gk-ink)' }}>
          {headline}
        </h2>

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
                      ? 'fill-[#ffd43b] text-[#b45309] drop-shadow-[0_4px_0_rgba(180,83,9,0.55)]'
                      : 'fill-[var(--gk-star-off-fill)] text-[var(--gk-star-off-stroke)]'
                  }`}
                />
              </div>
            );
          })}
        </div>

        {/* Thống kê */}
        <div className="mt-4 grid grid-cols-3 gap-2 text-xs font-bold">
          <div
            className="rounded-[12px] border-2 px-2 py-2.5"
            style={{
              background: 'var(--gk-chip-blue-bg)',
              color: 'var(--gk-chip-blue-ink)',
              borderColor: 'var(--gk-border)',
            }}
          >
            <div className="text-[11px] opacity-80">{t('Điểm')}</div>
            <div className="mt-0.5 text-xl font-black tabular-nums">{formatInt(score, locale)}</div>
          </div>
          <div
            className="rounded-[12px] border-2 px-2 py-2.5"
            style={{
              background: 'var(--gk-chip-amber-bg)',
              color: 'var(--gk-chip-amber-ink)',
              borderColor: 'var(--gk-border)',
            }}
          >
            <div className="text-[11px] opacity-80">XP</div>
            <div className="mt-0.5 text-xl font-black tabular-nums">+{formatInt(xp, locale)}</div>
          </div>
          <div
            className="rounded-[12px] border-2 px-2 py-2.5"
            style={{
              background: 'var(--gk-chip-rose-bg)',
              color: 'var(--gk-chip-rose-ink)',
              borderColor: 'var(--gk-border)',
            }}
          >
            <div className="text-[11px] opacity-80">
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
            className="gk-subpanel mt-4 p-3 text-left text-xs font-bold"
          >
            <div className="text-[11px]" style={{ color: 'var(--gk-muted)' }}>
              {t('Ghi nhớ SRS (3 mức)')}
            </div>
            <div className="mt-1.5 grid grid-cols-3 gap-1.5 text-center">
              <div
                className="rounded-[9px] border px-2 py-1.5"
                style={{
                  background: 'var(--gk-chip-green-bg)',
                  color: 'var(--gk-chip-green-ink)',
                  borderColor: 'var(--gk-border)',
                }}
              >
                <div className="text-[10px] opacity-85">{t('Tự nhớ')}</div>
                <div className="text-sm font-black tabular-nums">{srsSummary.self}</div>
              </div>
              <div
                className="rounded-[9px] border px-2 py-1.5"
                style={{
                  background: 'var(--gk-chip-amber-bg)',
                  color: 'var(--gk-chip-amber-ink)',
                  borderColor: 'var(--gk-border)',
                }}
              >
                <div className="text-[10px] opacity-85">{t('Có gợi ý')}</div>
                <div className="text-sm font-black tabular-nums">{srsSummary.assisted}</div>
              </div>
              <div
                className="rounded-[9px] border px-2 py-1.5"
                style={{
                  background: 'var(--gk-chip-rose-bg)',
                  color: 'var(--gk-chip-rose-ink)',
                  borderColor: 'var(--gk-border)',
                }}
              >
                <div className="text-[10px] opacity-85">{t('Cần ôn')}</div>
                <div className="text-sm font-black tabular-nums">{srsSummary.wrong}</div>
              </div>
            </div>
          </div>
        )}

        {/* Từ sai đã lưu vào Sổ tay */}
        {missedWords.length > 0 && (
          <div className="gk-subpanel mt-4 p-3 text-left text-xs font-bold">
            <div className="text-[11px]" style={{ color: 'var(--gk-muted)' }}>
              {t('Từ cần ôn (đã thêm vào Sổ tay):')}
            </div>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {missedWords.slice(0, 8).map((w) => (
                <span
                  key={w}
                  className="rounded-[8px] border-2 px-2.5 py-0.5 text-xs font-extrabold"
                  style={{
                    background: 'var(--gk-surface)',
                    color: 'var(--gk-ink)',
                    borderColor: 'var(--gk-border)',
                  }}
                >
                  {w}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="mt-5 flex gap-2.5">
          <VoxelButton
            variant="go"
            size="md"
            data-testid="gk-replay-btn"
            onClick={onReplay}
            className="flex-1"
          >
            <RotateCcw className="h-4 w-4" />
            {t('Chơi lại')}
          </VoxelButton>
          <VoxelButton
            variant="alt"
            size="md"
            data-testid="gk-exit-btn"
            onClick={onExit}
            className="flex-1"
          >
            {t('Game khác')}
          </VoxelButton>
        </div>
      </div>
    </div>
  );
};
