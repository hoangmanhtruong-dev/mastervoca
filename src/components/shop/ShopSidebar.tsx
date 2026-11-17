'use client';

import React from 'react';
import { motion } from 'framer-motion';
import { Mountain, Package, Shirt, Sparkles, Zap } from 'lucide-react';
import { useLocale } from '@/i18n/LocaleProvider';
import type { ShopTab } from '@/config/shop';

export const SHOP_TABS: { id: ShopTab; label: string; Icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }> }[] = [
  { id: 'featured', label: 'Đặc sắc', Icon: Sparkles },
  { id: 'cosmetics', label: 'Trang bị', Icon: Shirt },
  { id: 'spaces', label: 'Không gian', Icon: Mountain },
  { id: 'power', label: 'Bổ trợ', Icon: Zap },
  { id: 'packs', label: 'Kho nội dung', Icon: Package },
];

/** Điều hướng danh mục: thanh dọc trên máy tính, dải cuộn ngang trên điện thoại */
export const ShopSidebar: React.FC<{ tab: ShopTab; onChange: (t: ShopTab) => void }> = ({ tab, onChange }) => {
  const { t } = useLocale();
  return (
    <nav aria-label={t('Danh mục cửa hàng')} className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0">
      {SHOP_TABS.map(({ id, label, Icon }) => {
        const on = tab === id;
        return (
          <button
            key={id}
            type="button"
            data-testid={`shop-tab-${id}`}
            aria-current={on ? 'page' : undefined}
            onClick={() => onChange(id)}
            className={`relative flex h-12 shrink-0 items-center gap-2.5 whitespace-nowrap rounded-full px-4 text-[14px] font-bold transition-colors lg:w-full ${on ? 'text-[var(--pill-on-fg)]' : 'bg-surface text-muted hover:text-ink'}`}
          >
            {on && <motion.span layoutId="shop-tab-bg" aria-hidden className="absolute inset-0 rounded-full bg-[var(--pill-on-bg)]" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
            <Icon aria-hidden className="relative h-[18px] w-[18px]" />
            <span className="relative">{t(label)}</span>
          </button>
        );
      })}
    </nav>
  );
};
