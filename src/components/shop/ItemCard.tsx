'use client';

import React from 'react';
import { motion } from 'framer-motion';
import { Check, Lock, Zap } from 'lucide-react';
import { useLocale } from '@/i18n/LocaleProvider';
import { AvatarFrame } from '@/components/widgets/AvatarFrame';
import { priceOf, type Rarity, type ShopItem } from '@/config/shop';
import { formatInt } from '@/lib/core/format';

export const RARITY: Record<Rarity, { label: string; color: string; badgeBg: string }> = {
  common: { label: 'Phổ thông', color: '#6b7280', badgeBg: '#4b5563' },
  rare: { label: 'Hiếm', color: '#22c55e', badgeBg: '#15803d' },
  epic: { label: 'Sử thi', color: '#a855f7', badgeBg: '#7e22ce' },
  legendary: { label: 'Huyền thoại', color: '#f59e0b', badgeBg: '#b45309' },
};

/** Trạng thái của một vật phẩm đối với người chơi (do ShopPage tính) */
export type ItemState =
  | { kind: 'soon' }
  | { kind: 'buy' }
  | { kind: 'owned' }
  | { kind: 'equipped'; removable: boolean }
  /** Bổ trợ không mua thêm được (đã đầy) */
  | { kind: 'maxed' }
  /** Bộ từ đã mở (mua bằng XP hoặc có Pro) */
  | { kind: 'unlocked'; viaPro: boolean };

interface ItemCardProps {
  item: ShopItem;
  state: ItemState;
  balance: number;
  selected: boolean;
  /** Đang chớp sáng sau khi mua thành công */
  flash: boolean;
  /** Dòng phụ, ví dụ "Đang có 1/3" hoặc "Còn 42 phút" */
  note?: string;
  /** Ảnh đại diện hiện tại (để xem trước khung) */
  avatar: string;
  index: number;
  onSelect: () => void;
  onBuy: () => void;
  onEquip: () => void;
  onUnequip: () => void;
  /** Mở trang Luyện thi để học bộ từ đã mở */
  onOpenPack?: () => void;
}

/** Hình minh hoạ của vật phẩm */
export const ItemVisual: React.FC<{ item: ShopItem; avatar: string; large?: boolean }> = ({ item, avatar, large }) => {
  const box = large ? 'h-36' : 'h-28';
  if (item.category === 'accent')
    return <div aria-hidden className={`${box} w-full rounded-[18px]`} style={{ background: `linear-gradient(135deg, ${item.light} 50%, ${item.dark} 50%)` }} />;
  if (item.category === 'card' && item.card)
    return <div aria-hidden className={`${box} w-full rounded-[18px]`} style={{ background: `linear-gradient(135deg, ${item.card.from}, ${item.card.mid} 55%, ${item.card.to})` }} />;
  if (item.category === 'scene' && item.scene) return <div aria-hidden className={`${box} w-full rounded-[18px]`} style={{ background: item.scene.swatch }} />;
  if (item.category === 'frame')
    return (
      <div aria-hidden className={`${box} flex w-full items-center justify-center rounded-[18px] bg-soft`}>
        <AvatarFrame frameId={item.id} size={large ? 88 : 72}>
          <span className="flex h-full w-full items-center justify-center rounded-full bg-surface text-[34px]">{avatar}</span>
        </AvatarFrame>
      </div>
    );
  return (
    <div aria-hidden className={`${box} flex w-full items-center justify-center rounded-[18px] bg-soft ${item.category === 'title' ? 'px-3' : ''}`}>
      {item.category === 'title' ? (
        <span className="rounded-full bg-surface px-3 py-1.5 text-[13px] font-extrabold">
          {item.emoji} <span className="align-middle">★</span>
        </span>
      ) : (
        <span className="text-[52px] leading-none">{item.emoji}</span>
      )}
    </div>
  );
};

/** Thẻ vật phẩm: hình, độ hiếm, tên + mô tả, nút hành động theo trạng thái */
export const ItemCard: React.FC<ItemCardProps> = ({ item, state, balance, selected, flash, note, avatar, index, onSelect, onBuy, onEquip, onUnequip, onOpenPack }) => {
  const { t, locale } = useLocale();
  const rarity = RARITY[item.rarity];
  const price = priceOf(item);
  const poor = state.kind === 'buy' && balance < price;
  const missing = price - balance;

  const xp = (n: number) => (
    <span className="inline-flex items-center gap-1 tabular-nums">
      <Zap aria-hidden className="h-4 w-4 fill-[#FFD60A] text-[#FFD60A]" />
      {formatInt(n, locale)} XP
    </span>
  );

  const action = () => {
    const base = 'flex h-11 w-full items-center justify-center gap-1.5 rounded-full px-4 text-[14px] font-extrabold';
    if (state.kind === 'soon')
      return (
        <button type="button" disabled data-testid={`shop-${item.id}`} className={`${base} bg-soft text-muted opacity-70`}>
          <Lock aria-hidden className="h-4 w-4" />
          {t('Sắp ra mắt')}
        </button>
      );
    if (state.kind === 'equipped')
      return (
        <div className="flex items-center gap-2">
          <button type="button" disabled aria-pressed data-testid={`shop-${item.id}`} className={`${base} flex-1 bg-[var(--accent)] text-white`}>
            <Check aria-hidden className="h-4 w-4" />
            {t('Đang dùng')}
          </button>
          {state.removable && (
            <button type="button" data-testid={`shop-unequip-${item.id}`} onClick={onUnequip} className="h-11 shrink-0 rounded-full px-3 text-[12px] font-bold text-muted hover:text-ink">
              {t('Gỡ')}
            </button>
          )}
        </div>
      );
    if (state.kind === 'owned')
      return (
        <motion.button type="button" data-testid={`shop-${item.id}`} onClick={onEquip} whileHover={{ scale: 1.05, y: -2 }} whileTap={{ scale: 0.95 }} transition={{ type: 'spring', stiffness: 500, damping: 12 }} className={`${base} border-2 border-[var(--accent)] text-[var(--accent)]`}>
          {t('Trang bị')}
        </motion.button>
      );
    if (state.kind === 'unlocked')
      return (
        <motion.button type="button" data-testid={`shop-${item.id}`} onClick={onOpenPack} whileHover={{ scale: 1.05, y: -2 }} whileTap={{ scale: 0.95 }} transition={{ type: 'spring', stiffness: 500, damping: 12 }} className={`${base} border-2 border-[var(--accent)] text-[var(--accent)]`}>
          <Check aria-hidden className="h-4 w-4" />
          {t('Mở bộ từ')}
        </motion.button>
      );
    if (state.kind === 'maxed')
      return (
        <button type="button" disabled data-testid={`shop-${item.id}`} className={`${base} bg-soft text-muted opacity-70`}>
          {t('Đã đầy')}
        </button>
      );
    // Chưa mua
    if (poor)
      return (
        <span className="group relative block">
          <button type="button" disabled data-testid={`shop-${item.id}`} aria-describedby={`tip-${item.id}`} className={`${base} bg-[var(--accent)] text-white opacity-40`}>
            {xp(price)}
          </button>
          <span id={`tip-${item.id}`} role="tooltip" className="pointer-events-none absolute -top-9 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full bg-ink px-3 py-1.5 text-[12px] font-bold text-bg opacity-0 shadow-lg transition group-hover:opacity-100">
            {t('Bạn cần cày thêm XP')} ({formatInt(missing, locale)})
          </span>
        </span>
      );
    return (
      <motion.button type="button" data-testid={`shop-${item.id}`} onClick={onBuy} whileHover={{ scale: 1.06, y: -3 }} whileTap={{ scale: 0.94 }} transition={{ type: 'spring', stiffness: 500, damping: 10 }} className={`${base} bg-[var(--accent)] text-white shadow-[0_8px_22px_-10px_var(--accent)]`}>
        {xp(price)}
      </motion.button>
    );
  };

  return (
    <motion.li
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index, 12) * 0.03, duration: 0.3 }}
      className="list-none"
    >
      <motion.div
        data-shop-card={item.id}
        data-flash={flash ? 'true' : undefined}
        animate={flash ? { boxShadow: [`0 0 0 0 ${rarity.color}00`, `0 0 0 6px ${rarity.color}aa`, `0 0 34px 8px ${rarity.color}66`, `0 0 0 0 ${rarity.color}00`] } : { boxShadow: `0 0 0 0 ${rarity.color}00` }}
        transition={{ duration: 1.1 }}
        className={`relative flex h-full flex-col gap-3 rounded-2xl border border-line bg-surface p-3 shadow-sm ${selected ? 'ring-2 ring-[var(--accent)]' : ''}`}
        style={{ borderTop: `3px solid ${rarity.color}` }}
      >
        <button type="button" onClick={onSelect} aria-label={`${t('Xem trước')}: ${t(item.nameKey)}`} aria-pressed={selected} data-testid={`shop-select-${item.id}`} className="block rounded-xl text-left outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]">
          <span className="relative block">
            <ItemVisual item={item} avatar={avatar} />
            <span data-testid={`rarity-${item.id}`} className="absolute left-2 top-2 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white shadow-sm" style={{ background: rarity.badgeBg }}>
              {t(rarity.label)}
            </span>
            {item.sale ? (
              <span className="absolute right-2 top-2 rounded-full bg-[#FF453A] px-2 py-0.5 text-[11px] font-extrabold text-white">-{item.sale}%</span>
            ) : null}
          </span>
          <span className="mt-3 block text-[15px] font-extrabold leading-tight">{t(item.nameKey)}</span>
          <span className="mt-1 block text-[12px] font-medium leading-snug text-muted">{t(item.descKey)}</span>
        </button>
        <div className="mt-auto space-y-1.5">
          {item.sale && state.kind === 'buy' ? (
            <p className="text-center text-[12px] font-semibold text-muted">
              <s>{formatInt(item.price, locale)} XP</s> · {t('Ưu đãi cuối năm')}
            </p>
          ) : null}
          {state.kind === 'unlocked' && state.viaPro ? <p className="text-center text-[12px] font-bold text-muted">{t('Đã mở nhờ gói Pro')}</p> : null}
          {note ? <p className="text-center text-[12px] font-bold text-muted">{note}</p> : null}
          {action()}
        </div>
      </motion.div>
    </motion.li>
  );
};
