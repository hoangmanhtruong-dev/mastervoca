'use client';

import React from 'react';
import { motion } from 'framer-motion';
import { Zap } from 'lucide-react';
import { useDialog } from '@/hooks/useDialog';
import { useLocale } from '@/i18n/LocaleProvider';
import { formatInt } from '@/lib/core/format';
import { priceOf, type ShopItem } from '@/config/shop';
import { ItemVisual } from '@/components/shop/ItemCard';

interface PurchaseModalProps {
  item: ShopItem;
  balance: number;
  avatar: string;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Hộp xác nhận mua: "Bạn có chắc muốn dùng 500 XP mua Khung Lửa?" kèm số dư sau khi mua */
export const PurchaseModal: React.FC<PurchaseModalProps> = ({ item, balance, avatar, onConfirm, onCancel }) => {
  const { t, locale } = useLocale();
  const dialogRef = useDialog(onCancel);
  const price = priceOf(item);
  const name = t(item.nameKey);

  return (
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={t('Xác nhận mua')} tabIndex={-1} className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4 outline-none backdrop-blur-sm">
      <motion.div initial={{ opacity: 0, scale: 0.92, y: 12 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 380, damping: 26 }} className="w-full max-w-sm rounded-[32px] bg-bg p-6 text-ink shadow-2xl">
        <div className="mx-auto w-40">
          <ItemVisual item={item} avatar={avatar} />
        </div>
        <h2 className="mt-4 text-center text-[20px] font-extrabold leading-snug tracking-[-0.02em]">{t('Bạn có chắc muốn dùng {price} XP mua {name}?', { price: formatInt(price, locale), name })}</h2>
        <p className="mt-2 flex items-center justify-center gap-1.5 text-center text-[13px] font-semibold text-muted">
          <Zap aria-hidden className="h-4 w-4 fill-[#FFD60A] text-[#FFD60A]" />
          <span data-testid="purchase-after">{t('Số dư sau khi mua: {n} XP', { n: formatInt(balance - price, locale) })}</span>
        </p>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <button type="button" data-testid="purchase-cancel" onClick={onCancel} className="h-12 rounded-full bg-surface text-[15px] font-bold transition hover:bg-soft active:scale-95">
            {t('Huỷ')}
          </button>
          <motion.button type="button" data-testid="purchase-confirm" onClick={onConfirm} whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.95 }} className="h-12 rounded-full bg-[var(--accent)] text-[15px] font-extrabold text-white shadow-[0_8px_22px_-10px_var(--accent)]">
            {t('Xác nhận mua')}
          </motion.button>
        </div>
      </motion.div>
    </div>
  );
};
