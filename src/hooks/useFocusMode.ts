'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { getFocus, setFocus, subscribeFocus } from '@/lib/core/focusMode';

/** Bật/tắt chế độ Focus; phím tắt Ctrl+Shift+F. Trạng thái nhớ lại ở lần mở sau */
export function useFocusMode(): [boolean, () => void] {
  const on = useSyncExternalStore(subscribeFocus, getFocus, () => false);

  useEffect(() => {
    document.documentElement.dataset.focus = getFocus() ? 'on' : 'off';
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setFocus(!getFocus());
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return [on, () => setFocus(!getFocus())];
}
