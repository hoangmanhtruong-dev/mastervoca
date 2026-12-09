'use client';

import React, { useEffect } from 'react';
import './gamekit.css';
import { useLocale } from '@/i18n/LocaleProvider';
import { LogOut, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';

export interface PauseOverlayProps {
  /** true khi bị tạm dừng từ ngoài (ví dụ đang mở modal khác) — ẩn nút Tiếp tục */
  externalLocked?: boolean;
  soundOn: boolean;
  onResume: () => void;
  onRestart?: () => void;
  onToggleSound: () => void;
  onExit: () => void;
}

/** Tự tạm dừng game khi người dùng chuyển tab hoặc cửa sổ mất focus */
export function useAutoPauseOnBlur(active: boolean, onPause: () => void) {
  useEffect(() => {
    if (!active || typeof window === 'undefined') return;
    const handleVisibility = () => {
      if (document.hidden) onPause();
    };
    const handleBlur = () => {
      onPause();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', handleBlur);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', handleBlur);
    };
  }, [active, onPause]);
}

export const PauseOverlay: React.FC<PauseOverlayProps> = ({
  externalLocked = false,
  soundOn,
  onResume,
  onRestart,
  onToggleSound,
  onExit,
}) => {
  const { t } = useLocale();

  return (
    <div
      data-testid="gk-pause"
      className="absolute inset-0 z-30 flex items-center justify-center bg-[#0f172a]/55 p-4 backdrop-blur-sm"
    >
      <div className="gk-panel flex w-full max-w-xs flex-col items-center gap-3 p-6 text-center">
        <h2 className="text-2xl font-black text-[#1e3a8a]">{t('Tạm dừng')}</h2>

        <div className="mt-1 flex w-full flex-col gap-2.5">
          {!externalLocked && (
            <button
              type="button"
              data-testid="gk-resume-btn"
              onClick={onResume}
              className="gk-btn gk-btn-go inline-flex w-full items-center justify-center gap-2 py-3 text-sm"
            >
              <Play className="h-4 w-4 fill-current" />
              {t('Tiếp tục')}
            </button>
          )}

          {onRestart && !externalLocked && (
            <button
              type="button"
              data-testid="gk-restart-btn"
              onClick={onRestart}
              className="gk-btn gk-btn-alt inline-flex w-full items-center justify-center gap-2 py-2.5 text-sm"
            >
              <RotateCcw className="h-4 w-4" />
              {t('Chơi lại')}
            </button>
          )}

          <div className="flex gap-2">
            <button
              type="button"
              onClick={onToggleSound}
              aria-pressed={soundOn}
              className="gk-btn gk-btn-alt inline-flex flex-1 items-center justify-center gap-1.5 py-2.5 text-xs"
            >
              {soundOn ? <Volume2 className="h-4 w-4 text-[#58cc02]" /> : <VolumeX className="h-4 w-4 text-[#ef4444]" />}
              {soundOn ? t('Âm thanh') : t('Tắt tiếng')}
            </button>

            <button
              type="button"
              onClick={onExit}
              className="gk-btn gk-btn-alt inline-flex flex-1 items-center justify-center gap-1.5 py-2.5 text-xs text-[#dc2626]"
            >
              <LogOut className="h-4 w-4" />
              {t('Thoát')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
