'use client';

import { useCallback, useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms?: string[];
  prompt: () => Promise<void>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export interface InstallPromptState {
  canInstallPwa: boolean;
  isIosSafari: boolean;
  isWindowsWeb: boolean;
  isInstalled: boolean;
  triggerPwaInstall: () => Promise<boolean>;
}

interface PlatformSnapshot {
  isTauri: boolean;
  isIosSafari: boolean;
  isWindowsWeb: boolean;
  isStandalone: boolean;
}

function detectPlatform(): PlatformSnapshot {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return { isTauri: false, isIosSafari: false, isWindowsWeb: false, isStandalone: false };
  }

  const win = window as unknown as Record<string, unknown>;
  const isTauri = '__TAURI_INTERNALS__' in win || '__TAURI__' in win;
  if (isTauri) {
    return { isTauri: true, isIosSafari: false, isWindowsWeb: false, isStandalone: false };
  }

  const ua = navigator.userAgent || '';
  const navWithStandalone = navigator as Navigator & { standalone?: boolean };
  const isStandalone =
    Boolean(window.matchMedia?.('(display-mode: standalone)').matches) ||
    Boolean(navWithStandalone.standalone);

  const isIos = /iPad|iPhone|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isSafari = /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|Chrome|Android/i.test(ua);
  const isIosSafari = isIos && isSafari && !isStandalone;

  const isWindowsWeb = /Windows/i.test(ua) && !isStandalone;

  return { isTauri: false, isIosSafari, isWindowsWeb, isStandalone };
}

/**
 * Bắt sự kiện `beforeinstallprompt` cho PWA và nhận diện nền tảng (iOS Safari / Windows Web).
 * Luôn trả về trạng thái rỗng/không hoạt động khi chạy bên trong app Desktop Tauri.
 */
export function useInstallPrompt(): InstallPromptState {
  const [platform] = useState<PlatformSnapshot>(() => detectPlatform());
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installedNow, setInstalledNow] = useState(false);

  useEffect(() => {
    if (platform.isTauri || typeof window === 'undefined') return;

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setInstalledNow(true);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, [platform.isTauri]);

  const triggerPwaInstall = useCallback(async (): Promise<boolean> => {
    if (platform.isTauri || !deferredPrompt) return false;
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      setDeferredPrompt(null);
      if (choice.outcome === 'accepted') {
        setInstalledNow(true);
        return true;
      }
      return false;
    } catch {
      setDeferredPrompt(null);
      return false;
    }
  }, [platform.isTauri, deferredPrompt]);

  if (platform.isTauri) {
    return {
      canInstallPwa: false,
      isIosSafari: false,
      isWindowsWeb: false,
      isInstalled: false,
      triggerPwaInstall,
    };
  }

  const isInstalled = platform.isStandalone || installedNow;

  return {
    canInstallPwa: !isInstalled && deferredPrompt !== null,
    isIosSafari: !isInstalled && platform.isIosSafari,
    isWindowsWeb: !isInstalled && platform.isWindowsWeb,
    isInstalled,
    triggerPwaInstall,
  };
}
