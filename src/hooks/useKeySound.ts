'use client';

import { useEffect } from 'react';
import { soundService, type KeySoundKind } from '@/services/soundService';

/** Âm gõ phím (êm / bàn phím cơ): phát một tiếng "tách" cho mỗi lần bấm phím chữ, số, dấu cách, xoá */
export function useKeySound(kind: KeySoundKind | undefined): void {
  useEffect(() => {
    if (!kind || kind === 'off') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key.length === 1 || e.key === 'Backspace' || e.key === 'Enter') soundService.playKeyClick(kind);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [kind]);
}
