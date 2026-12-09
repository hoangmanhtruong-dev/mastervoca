'use client';

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { Volume2, VolumeX } from 'lucide-react';

export interface SpeakWordButtonProps {
  word: string;
  label?: string;
  className?: string;
  size?: 'sm' | 'md';
}

const emptySubscribe = () => () => {};

function getSpeechSupportedSnapshot(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance !== 'undefined'
  );
}

function getSpeechServerSnapshot(): boolean {
  return true;
}

export function SpeakWordButton({
  word,
  label,
  className = '',
  size = 'md',
}: SpeakWordButtonProps) {
  const supported = useSyncExternalStore(
    emptySubscribe,
    getSpeechSupportedSnapshot,
    getSpeechServerSnapshot,
  );
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    return () => {
      if (getSpeechSupportedSnapshot()) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Ignore cleanup errors on restricted browsers
        }
      }
    };
  }, []);

  const handleSpeak = useCallback(() => {
    if (!getSpeechSupportedSnapshot()) {
      return;
    }

    try {
      const synth = window.speechSynthesis;
      synth.cancel();
      const utterance = new window.SpeechSynthesisUtterance(word);
      utterance.lang = 'en-US';
      utterance.rate = 0.9;
      utterance.onstart = () => setSpeaking(true);
      utterance.onend = () => setSpeaking(false);
      utterance.onerror = () => setSpeaking(false);
      setSpeaking(true);
      synth.speak(utterance);
    } catch {
      setSpeaking(false);
    }
  }, [word]);

  const sizeClass =
    size === 'sm'
      ? 'px-2.5 py-1.5 text-xs gap-1.5'
      : 'px-3.5 py-2 text-sm gap-2';

  const iconClass = size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4';

  return (
    <button
      type="button"
      onClick={handleSpeak}
      disabled={!supported}
      aria-label={
        supported
          ? `Nghe phát âm từ ${word}`
          : `Trình duyệt không hỗ trợ phát âm tự động cho từ ${word}`
      }
      title={
        supported
          ? `Nghe phát âm: ${word}`
          : 'Trình duyệt hiện tại không hỗ trợ Web Speech API'
      }
      className={`inline-flex items-center justify-center rounded-xl border border-line bg-surface font-semibold text-ink transition-colors hover:border-brand/50 hover:bg-soft disabled:cursor-not-allowed disabled:opacity-50 ${sizeClass} ${
        speaking ? 'border-brand text-brand' : ''
      } ${className}`}
    >
      {supported ? (
        <Volume2
          className={`${iconClass} ${speaking ? 'animate-pulse text-brand' : ''}`}
          aria-hidden="true"
        />
      ) : (
        <VolumeX className={iconClass} aria-hidden="true" />
      )}
      <span>
        {!supported
          ? 'Không hỗ trợ âm thanh'
          : speaking
            ? 'Đang đọc...'
            : (label ?? 'Nghe phát âm')}
      </span>
    </button>
  );
}
