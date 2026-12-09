'use client';

import React, { useEffect, useRef, useState } from 'react';
import { animate } from 'framer-motion';
import { Zap } from 'lucide-react';
import { useLocale } from '@/i18n/LocaleProvider';
import { formatInt } from '@/lib/core/format';

/** Ví XP: thẻ bề mặt macOS gọn gàng; khi đổi số thì chạy số lùi/tiến */
export const Wallet: React.FC<{ value: number }> = ({ value }) => {
  const { t, locale } = useLocale();
  const [shown, setShown] = useState(value);
  const shownRef = useRef(value);
  useEffect(() => {
    if (shownRef.current === value) return;
    const c = animate(shownRef.current, value, {
      duration: 0.9,
      ease: 'easeOut',
      onUpdate: (v) => {
        shownRef.current = Math.round(v);
        setShown(shownRef.current);
      },
      onComplete: () => {
        shownRef.current = value;
        setShown(value);
      },
    });
    return () => c.stop();
  }, [value]);

  return (
    <div
      data-testid="shop-balance"
      role="status"
      aria-label={t('Số dư XP: {n}', { n: value })}
      className="inline-flex items-center gap-2.5 rounded-2xl border border-line bg-surface py-1.5 pl-2 pr-4 shadow-sm"
    >
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-400/20 text-amber-600 dark:bg-amber-400/15 dark:text-amber-300">
        <Zap aria-hidden className="h-5 w-5 fill-current" />
      </span>
      <span className="leading-tight">
        <span className="block text-[10px] font-bold uppercase tracking-[0.12em] text-muted">{t('Số dư XP')}</span>
        <span data-testid="shop-balance-value" className="block text-[22px] font-extrabold tabular-nums tracking-tight text-ink">
          {formatInt(shown, locale)}
        </span>
      </span>
    </div>
  );
};

interface ShopLayoutProps {
  balance: number;
  sidebar: React.ReactNode;
  preview: React.ReactNode;
  children: React.ReactNode;
}

/** Khung trang Cửa hàng: tiêu đề + ví (shrink-0), rồi danh mục | lưới vật phẩm (cuộn độc lập) | khu xem trước */
export const ShopLayout: React.FC<ShopLayoutProps> = ({ balance, sidebar, preview, children }) => {
  const { t } = useLocale();
  return (
    <section aria-label={t('Cửa hàng Voca')} data-testid="shop-page" className="flex h-full min-h-0 flex-col overflow-hidden">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-line pb-3 pt-1">
        <div className="min-w-0">
          <p className="widget-label">{t('Tiêu XP, đổi phong cách')}</p>
          <h1 className="mt-0.5 truncate text-[24px] font-extrabold leading-tight tracking-[-0.03em] sm:text-[28px]">{t('Cửa hàng Voca')}</h1>
        </div>
        <Wallet value={balance} />
      </header>
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] gap-4 pt-3 lg:grid-cols-[210px_minmax(0,1fr)_320px]">
        <aside className="min-h-0 shrink-0">{sidebar}</aside>
        <div className="min-h-0 min-w-0 overflow-y-auto pr-1">{children}</div>
        <aside className="min-h-0 shrink-0">{preview}</aside>
      </div>
    </section>
  );
};
