'use client';

import React, { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { useInstallPrompt } from '@/hooks/useInstallPrompt';

export const INSTALL_NUDGE_STORAGE_KEY = 'mastervoca_install_nudge_dismissed_v1';
export const INSTALL_NUDGE_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;
export const WINDOWS_STORE_CHALLENGE_URL =
  'https://apps.microsoft.com/detail/9NNJ9VXMGX2B?hl=vi-vn&gl=VN&cid=web_challenge_postgame';

export interface InstallNudgeBarProps {
  className?: string;
  onDismiss?: () => void;
}

function isWithinDismissCooldown(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.localStorage.getItem(INSTALL_NUDGE_STORAGE_KEY);
    if (!raw) return false;
    const ts = Number(raw);
    if (!Number.isFinite(ts)) return false;
    return Date.now() - ts < INSTALL_NUDGE_COOLDOWN_MS;
  } catch {
    return false;
  }
}

function saveDismissTimestamp(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(INSTALL_NUDGE_STORAGE_KEY, String(Date.now()));
  } catch {
    // bỏ qua khi storage bị khoá
  }
}

/**
 * Thanh gợi ý cài đặt nhỏ gọn sau màn chơi (tự ẩn theo thời gian chờ trong localStorage):
 * - Android/Chrome: cài PWA 1 chạm
 * - iOS Safari: hướng dẫn 2 bước thêm ra Màn hình chính
 * - Windows Web: nút tải bản Windows chính thức trên Microsoft Store
 */
export const InstallNudgeBar: React.FC<InstallNudgeBarProps> = ({ className = '', onDismiss }) => {
  const { canInstallPwa, isIosSafari, isWindowsWeb, isInstalled, triggerPwaInstall } =
    useInstallPrompt();
  const [dismissed, setDismissed] = useState<boolean>(() => isWithinDismissCooldown());
  const [installing, setInstalling] = useState(false);

  if (dismissed || isInstalled) return null;
  if (!canInstallPwa && !isIosSafari && !isWindowsWeb) return null;

  const handleDismiss = () => {
    saveDismissTimestamp();
    setDismissed(true);
    onDismiss?.();
  };

  const handlePwaInstall = async () => {
    setInstalling(true);
    try {
      const accepted = await triggerPwaInstall();
      if (accepted) {
        setDismissed(true);
      }
    } finally {
      setInstalling(false);
    }
  };

  return (
    <aside
      role="region"
      aria-label="Cài đặt MasterVoca"
      data-testid="install-nudge-bar"
      className={`flex flex-wrap items-center justify-between gap-3 rounded-[22px] border border-black/10 bg-surface px-4 py-3 text-ink shadow-sm dark:border-white/10 ${className}`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#2B5CFF]/15 text-[#2B5CFF]">
          {isIosSafari ? (
            <Share aria-hidden className="h-5 w-5" />
          ) : canInstallPwa ? (
            <Smartphone aria-hidden className="h-5 w-5" />
          ) : (
            <Download aria-hidden className="h-5 w-5" />
          )}
        </div>

        <div className="min-w-0">
          {canInstallPwa ? (
            <>
              <p className="truncate text-[14px] font-extrabold">Cài MasterVoca về máy</p>
              <p className="text-[12px] font-medium text-muted">
                Mở nhanh 1 chạm, chơi mượt ngay cả khi mất mạng.
              </p>
            </>
          ) : isIosSafari ? (
            <>
              <p className="truncate text-[14px] font-extrabold">Thêm ra Màn hình chính (iOS)</p>
              <p className="text-[12px] font-medium text-muted">
                1. Bấm nút <strong>Chia sẻ</strong> ở thanh dưới → 2. Chọn{' '}
                <strong>Thêm vào MH chính</strong>.
              </p>
            </>
          ) : (
            <>
              <p className="truncate text-[14px] font-extrabold">Tải bản Windows chính thức</p>
              <p className="text-[12px] font-medium text-muted">
                100% Miễn phí • Chạy Offline hoàn toàn trên Microsoft Store.
              </p>
            </>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {canInstallPwa && (
          <button
            type="button"
            disabled={installing}
            data-testid="install-nudge-pwa-btn"
            onClick={() => void handlePwaInstall()}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#2B5CFF] px-4 text-[13px] font-bold text-white shadow-sm transition hover:brightness-110 active:scale-95 disabled:opacity-60"
          >
            <Download aria-hidden className="h-3.5 w-3.5" />
            <span>{installing ? 'Đang cài...' : 'Cài ngay'}</span>
          </button>
        )}

        {!canInstallPwa && !isIosSafari && isWindowsWeb && (
          <a
            href={WINDOWS_STORE_CHALLENGE_URL}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="install-nudge-store-link"
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#2B5CFF] px-4 text-[13px] font-bold text-white shadow-sm transition hover:brightness-110 active:scale-95"
          >
            <Download aria-hidden className="h-3.5 w-3.5" />
            <span>Tải trên Microsoft Store</span>
          </a>
        )}

        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Ẩn gợi ý cài đặt"
          data-testid="install-nudge-dismiss"
          className="flex h-8 w-8 items-center justify-center rounded-full bg-bg text-muted transition hover:text-ink active:scale-95"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </aside>
  );
};
