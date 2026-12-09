'use client';

import React from 'react';
import './gamekit.css';
import { useLocale } from '@/i18n/LocaleProvider';
import { formatInt } from '@/lib/core/format';
import { ArrowLeft, Clock, Flame, Heart, Pause, Trophy, Volume2, VolumeX } from 'lucide-react';

export interface GameHudBarProps {
  /** Điểm hiện tại (hiển thị dạng tabular-nums) */
  score?: number;
  /** Chuỗi combo hiện tại */
  combo?: number;
  /** Số mạng hiện tại */
  lives?: number;
  /** Tổng số mạng tối đa (mặc định bằng lives hoặc 3) */
  maxLives?: number;
  /** Thời gian còn lại tính bằng giây */
  timeLeft?: number;
  /** Tiến độ 0..1 (nếu truyền vào sẽ hiển thị thanh tiến độ voxel) */
  progress?: number;
  /** Nội dung phụ tùy biến theo từng game (ví dụ Wave 3, 5/10...) */
  extra?: React.ReactNode;
  /** Trạng thái âm thanh */
  soundOn?: boolean;
  onToggleSound?: () => void;
  onPause?: () => void;
  onExit?: () => void;
  className?: string;
}

export const GameHudBar: React.FC<GameHudBarProps> = ({
  score,
  combo = 0,
  lives,
  maxLives,
  timeLeft,
  progress,
  extra,
  soundOn = true,
  onToggleSound,
  onPause,
  onExit,
  className = '',
}) => {
  const { t, locale } = useLocale();
  const totalLives = lives !== undefined ? Math.max(lives, maxLives ?? 3) : 0;
  const clampedProgress = progress !== undefined ? Math.max(0, Math.min(1, progress)) : undefined;
  const lowTime = timeLeft !== undefined && timeLeft <= 10;

  return (
    <div
      data-testid="gk-hud"
      className={`gk-hud flex w-full flex-col gap-2 px-3 py-2 ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Trái: Thoát + Mạng (Voxel Hearts) */}
        <div className="flex items-center gap-2">
          {onExit && (
            <button
              type="button"
              onClick={onExit}
              aria-label={t('Quay lại')}
              data-testid="gk-hud-exit"
              className="gk-btn gk-btn-alt inline-flex h-8 w-8 items-center justify-center p-0"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          )}

          {lives !== undefined && totalLives > 0 && (
            <div
              data-testid="gk-hud-lives"
              className="gk-subpanel inline-flex items-center gap-1 px-2 py-1"
              aria-label={`${lives}/${totalLives}`}
            >
              {Array.from({ length: totalLives }).map((_, i) => {
                const alive = i < lives;
                return (
                  <Heart
                    key={i}
                    className={`h-4 w-4 transition-transform ${
                      alive
                        ? 'fill-[#ef4444] text-[#991b1b] drop-shadow-[0_2px_0_rgba(127,29,29,0.55)]'
                        : 'fill-transparent text-[var(--gk-muted)] opacity-35'
                    }`}
                  />
                );
              })}
            </div>
          )}

          {extra && <div className="flex items-center gap-1.5 text-xs font-extrabold">{extra}</div>}
        </div>

        {/* Giữa: Điểm + Combo + Đồng hồ */}
        <div className="flex items-center gap-2">
          {score !== undefined && (
            <div
              data-testid="gk-hud-score"
              className="gk-subpanel inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-black tabular-nums"
              title={t('Điểm')}
            >
              <Trophy className="h-3.5 w-3.5 text-[#f59e0b]" />
              <span>{formatInt(score, locale)}</span>
            </div>
          )}

          {combo > 0 && (
            <div
              data-testid="gk-hud-combo"
              className={`inline-flex items-center gap-1 rounded-[10px] border-2 px-2.5 py-1 text-xs font-black tabular-nums ${
                combo >= 5
                  ? 'border-[#9a3412] bg-[#ff9600] text-white shadow-[0_3px_0_#9a3412]'
                  : 'border-[var(--gk-border)] bg-[var(--gk-chip-amber-bg)] text-[var(--gk-chip-amber-ink)]'
              }`}
              title={t('Combo')}
            >
              <Flame
                className={`h-3.5 w-3.5 ${combo >= 3 ? 'gk-flame-pulse fill-current' : 'fill-current'}`}
              />
              <span>×{combo}</span>
            </div>
          )}

          {timeLeft !== undefined && (
            <div
              data-testid="gk-hud-timer"
              className={`inline-flex items-center gap-1 rounded-[10px] border-2 px-2.5 py-1 text-xs font-black tabular-nums ${
                lowTime
                  ? 'border-[#991b1b] bg-[#ef4444] text-white shadow-[0_3px_0_#991b1b]'
                  : 'border-[var(--gk-border)] bg-[var(--gk-surface-soft)] text-[var(--gk-ink)]'
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              <span>{Math.max(0, Math.ceil(timeLeft))}s</span>
            </div>
          )}
        </div>

        {/* Phải: Âm thanh + Tạm dừng */}
        <div className="flex items-center gap-1.5">
          {onToggleSound && (
            <button
              type="button"
              onClick={onToggleSound}
              aria-pressed={soundOn}
              aria-label={soundOn ? t('Âm thanh') : t('Tắt tiếng')}
              data-testid="gk-hud-sound"
              className="gk-btn gk-btn-alt inline-flex h-8 w-8 items-center justify-center p-0"
            >
              {soundOn ? (
                <Volume2 className="h-4 w-4 text-[#58cc02]" />
              ) : (
                <VolumeX className="h-4 w-4 text-[#ef4444]" />
              )}
            </button>
          )}

          {onPause && (
            <button
              type="button"
              onClick={onPause}
              aria-label={t('Tạm dừng')}
              data-testid="gk-hud-pause"
              className="gk-btn gk-btn-alt inline-flex h-8 w-8 items-center justify-center p-0"
            >
              <Pause className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Thanh tiến độ Voxel tùy chọn */}
      {clampedProgress !== undefined && (
        <div
          data-testid="gk-hud-progress"
          className="h-3 w-full overflow-hidden rounded-[7px] border-2 border-[var(--gk-border)] bg-[var(--gk-surface-soft)]"
          role="progressbar"
          aria-valuenow={Math.round(clampedProgress * 100)}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className="h-full bg-[#58cc02] shadow-[inset_0_2px_0_rgba(255,255,255,0.38)] transition-[width] duration-200"
            style={{ width: `${Math.round(clampedProgress * 100)}%` }}
          />
        </div>
      )}
    </div>
  );
};
