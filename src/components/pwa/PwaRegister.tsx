'use client';

import { useEffect } from 'react';

export function isTauriEnvironment(win: Window): boolean {
  return '__TAURI_INTERNALS__' in win || '__TAURI__' in win;
}

export function PwaRegister() {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!('serviceWorker' in navigator)) return;
    if (isTauriEnvironment(window)) return;

    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
      // Ignore registration errors (e.g., unsupported or blocked context)
    });
  }, []);

  return null;
}
