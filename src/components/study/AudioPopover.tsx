'use client';

import React, { useEffect, useRef, useState } from 'react';
import type { UserStats } from '@/types/vocab';
import { StorageService } from '@/services/storageService';
import { soundService } from '@/services/soundService';
import { useLocale } from '@/i18n/LocaleProvider';
import { Square, Volume2, X } from 'lucide-react';

export interface AudioPopoverProps {
  stats: UserStats;
  onStatsUpdate: (stats: UserStats) => void;
  sampleText: string;
  onClose: () => void;
}

const RATES = [0.75, 0.9, 1, 1.1] as const;

export const AudioPopover: React.FC<AudioPopoverProps> = ({
  stats,
  onStatsUpdate,
  sampleText,
  onClose,
}) => {
  const { t } = useLocale();
  const panelRef = useRef<HTMLDivElement>(null);
  const accent: 'en-US' | 'en-GB' = stats.voiceAccent ?? 'en-US';
  const rate: number = stats.speechRate ?? 1;
  const autoSpeak: boolean = stats.autoSpeak !== false;

  const [testing, setTesting] = useState(false);
  const [audioErr, setAudioErr] = useState(false);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [onClose]);

  const updateAudioPrefs = (patch: Partial<Pick<UserStats, 'voiceAccent' | 'speechRate' | 'autoSpeak'>>) => {
    const next: UserStats = { ...stats, ...patch };
    soundService.setVoicePrefs(next.voiceAccent ?? 'en-US', next.speechRate ?? 1);
    StorageService.saveStats(next);
    onStatsUpdate(next);
  };

  const handleTestPlay = () => {
    if (testing) {
      soundService.stopSpeaking();
      setTesting(false);
      return;
    }
    setAudioErr(false);
    soundService.speakWord(sampleText || 'hello', accent, rate, {
      onStart: () => setTesting(true),
      onEnd: () => setTesting(false),
      onError: () => {
        setTesting(false);
        setAudioErr(true);
      },
    });
  };

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-label={t('Tùy chọn âm thanh')}
      data-testid="study-audio-popover"
      className="fc-glass absolute right-0 top-full z-40 mt-2 w-[300px] rounded-[20px] p-4 text-ink shadow-2xl"
    >
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-line">
        <span className="text-[13px] font-bold">{t('Tùy chọn âm thanh')}</span>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('Đóng')}
          className="flex h-7 w-7 items-center justify-center rounded-full text-muted transition hover:bg-soft hover:text-ink"
        >
          <X aria-hidden className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-3 space-y-3.5">
        {/* Giọng đọc US / UK */}
        <div>
          <p className="mb-1.5 text-[12px] font-semibold text-muted">{t('Giọng đọc')}</p>
          <div role="group" aria-label={t('Giọng đọc')} className="fc-seg grid grid-cols-2 gap-1 rounded-full p-1">
            {(['en-US', 'en-GB'] as const).map((a) => (
              <button
                key={a}
                type="button"
                aria-pressed={accent === a}
                onClick={() => updateAudioPrefs({ voiceAccent: a })}
                className={`h-8 rounded-full text-[12px] font-bold transition ${
                  accent === a
                    ? 'bg-[#2B5CFF] text-white shadow-sm'
                    : 'text-muted hover:text-ink'
                }`}
              >
                {a === 'en-US' ? 'US (Anh-Mỹ)' : 'UK (Anh-Anh)'}
              </button>
            ))}
          </div>
        </div>

        {/* Tốc độ đọc */}
        <div>
          <p className="mb-1.5 text-[12px] font-semibold text-muted">{t('Tốc độ đọc')}</p>
          <div role="group" aria-label={t('Tốc độ đọc')} className="fc-seg grid grid-cols-4 gap-1 rounded-full p-1">
            {RATES.map((r) => (
              <button
                key={r}
                type="button"
                aria-pressed={Math.abs(rate - r) < 0.01}
                onClick={() => updateAudioPrefs({ speechRate: r })}
                className={`h-8 rounded-full text-[12px] font-bold tabular-nums transition ${
                  Math.abs(rate - r) < 0.01
                    ? 'bg-[#2B5CFF] text-white shadow-sm'
                    : 'text-muted hover:text-ink'
                }`}
              >
                {r === 1 ? '1.0x' : `${r}x`}
              </button>
            ))}
          </div>
        </div>

        {/* Tự động phát âm */}
        <div className="flex items-center justify-between gap-3 pt-1">
          <span className="text-[13px] font-semibold">{t('Tự động phát âm')}</span>
          <button
            type="button"
            role="switch"
            aria-checked={autoSpeak}
            aria-label={t('Tự động phát âm')}
            onClick={() => updateAudioPrefs({ autoSpeak: !autoSpeak })}
            className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
              autoSpeak ? 'bg-[#30D158]' : 'bg-line'
            }`}
          >
            <span
              className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform ${
                autoSpeak ? 'translate-x-[22px]' : 'translate-x-0.5'
              }`}
            />
          </button>
        </div>

        {/* Nghe thử */}
        <div className="pt-1">
          <button
            type="button"
            onClick={handleTestPlay}
            className="fc-btn flex h-9 w-full items-center justify-center gap-2 rounded-full text-[13px] font-semibold transition active:scale-[0.98]"
          >
            {testing ? <Square aria-hidden className="h-3.5 w-3.5 fill-current" /> : <Volume2 aria-hidden className="h-4 w-4" />}
            {testing ? t('Dừng nghe thử') : t('Nghe thử')}
          </button>
          {audioErr && (
            <p role="alert" className="mt-1.5 text-center text-[11px] font-medium text-bad">
              {t('Chưa phát được âm thanh · Thử lại')}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
