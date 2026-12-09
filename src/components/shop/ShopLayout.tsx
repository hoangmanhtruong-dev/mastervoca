'use client';

import React, { useEffect, useRef, useState } from 'react';
import { animate } from 'framer-motion';
import { Zap } from 'lucide-react';
import { useLocale } from '@/i18n/LocaleProvider';
import { formatInt } from '@/lib/core/format';

/** Ví XP: số dư có hiệu ứng glow; khi đổi số thì chạy số lùi/tiến */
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
      className="inline-flex items-center gap-3 rounded-full bg-surface py-2 pl-2 pr-5"
      style={{ boxShadow: '0 0 28px -4px rgba(255,214,10,0.45), inset 0 0 0 1px rgba(255,214,10,0.35)' }}
    >
      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#FFD60A]" style={{ boxShadow: '0 0 18px rgba(255,214,10,0.7)' }}>
        <Zap aria-hidden className="h-6 w-6 fill-[#1C1400] text-[#1C1400]" />
      </span>
      <span className="leading-tight">
        <span className="block text-[11px] font-bold uppercase tracking-[0.12em] text-muted">{t('Số dư XP')}</span>
        <span data-testid="shop-balance-value" className="block text-[26px] font-extrabold tabular-nums tracking-tight">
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

/** Khung trang Cửa hàng: tiêu đề + ví, rồi danh mục | lưới vật phẩm | khu xem trước */
export const ShopLayout: React.FC<ShopLayoutProps> = ({ balance, sidebar, preview, children }) => {
  const { t } = useLocale();
  return (
    <section aria-label={t('Cửa hàng Voca')} data-testid="shop-page" className="pb-6">
      <header className="flex flex-wrap items-end justify-between gap-4 pb-6 pt-2">
        <div>
          <p className="widget-label">{t('Tiêu XP, đổi phong cách')}</p>
          <h1 className="mt-1 text-[clamp(32px,5vw,48px)] font-extrabold leading-[1.05] tracking-[-0.035em]">{t('Cửa hàng Voca')}</h1>
        </div>
        <Wallet value={balance} />
      </header>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[210px_minmax(0,1fr)_330px]">
        <aside className="lg:sticky lg:top-24 lg:self-start">{sidebar}</aside>
        <div className="min-w-0 lg:order-none">{children}</div>
        <aside className="lg:sticky lg:top-24 lg:self-start">{preview}</aside>
      </div>
    </section>
  );
};
