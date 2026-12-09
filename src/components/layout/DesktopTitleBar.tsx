'use client';

import React, { useEffect, useSyncExternalStore } from 'react';
import { useLocale } from '@/i18n/LocaleProvider';
import { closeWindow, isDesktop, minimizeWindow, toggleMaximizeWindow } from '@/services/desktopService';
import { BrandMark } from '@/components/layout/BrandMark';
import { Minus, Square, X } from 'lucide-react';

const noop = () => () => {};

/**
 * Thanh tiêu đề thay cho thanh mặc định của Windows (decorations: false), để tai thỏ nằm sát mép trên.
 * Vùng trống kéo được cửa sổ, bấm đúp để phóng to. Trên trình duyệt không hiện gì.
 */
export const DesktopTitleBar: React.FC = () => {
  const { t } = useLocale();
  const desktop = useSyncExternalStore(noop, isDesktop, () => false);

  useEffect(() => {
    if (!desktop) return;
    document.documentElement.dataset.titlebar = 'on';
    return () => {
      delete document.documentElement.dataset.titlebar;
    };
  }, [desktop]);

  if (!desktop) return null;
  return (
    <div data-testid="titlebar" className="desktop-titlebar" data-tauri-drag-region="">
      <span className="flex items-center gap-2 pl-3 text-[12px] font-bold" data-tauri-drag-region="">
        <BrandMark size={18} className="pointer-events-none" />
        MasterVoca
      </span>
      <span className="h-full flex-1" data-tauri-drag-region="" />
      <button type="button" aria-label={t('Thu nhỏ')} title={t('Thu nhỏ')} onClick={() => void minimizeWindow()}>
        <Minus aria-hidden className="h-4 w-4" />
      </button>
      <button type="button" aria-label={t('Phóng to hoặc khôi phục')} title={t('Phóng to hoặc khôi phục')} onClick={() => void toggleMaximizeWindow()}>
        <Square aria-hidden className="h-3 w-3" />
      </button>
      <button type="button" className="is-close" aria-label={t('Đóng')} title={t('Đóng')} onClick={() => void closeWindow()}>
        <X aria-hidden className="h-4 w-4" />
      </button>
    </div>
  );
};
