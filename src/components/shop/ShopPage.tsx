'use client';

import React, { useEffect, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { MotionConfig, motion } from 'framer-motion';
import type { UserStats } from '@/types/vocab';
import { useLocale } from '@/i18n/LocaleProvider';
import { StorageService } from '@/services/storageService';
import { isAuthFeatureEnabled, isProFeatureEnabled } from '@/config/features';
import { BOOST_HOUR_MS, BOOST_MAX_MS, DEFAULT_ACCENT_ID, DEFAULT_CARD_ID, isEquippable, shopItem, itemsInTab, type ShopCategory, type ShopItem, type ShopTab } from '@/config/shop';
import { RARITY, ItemCard, type ItemState } from '@/components/shop/ItemCard';
import { ItemPreview } from '@/components/shop/ItemPreview';
import { PurchaseModal } from '@/components/shop/PurchaseModal';
import { ShopLayout } from '@/components/shop/ShopLayout';
import { ShopSidebar } from '@/components/shop/ShopSidebar';

interface ShopPageProps {
  stats: UserStats;
  /** Ảnh đại diện của hồ sơ đang dùng (null nếu chưa có hồ sơ) */
  avatar: string | null;
  profileName: string;
  isPro: boolean;
  onStatsUpdate: (s: UserStats) => void;
  onEquipAvatar: (emoji: string) => void;
  /** Chuyển tới trang Luyện thi để học bộ từ chuyên ngành đã mở */
  onOpenPack?: () => void;
}

const GROUPS: Record<ShopTab, { cat: ShopCategory | null; title: string }[]> = {
  featured: [{ cat: null, title: 'Ưu đãi và nổi bật' }],
  cosmetics: [
    { cat: 'accent', title: 'Màu giao diện' },
    { cat: 'avatar', title: 'Ảnh đại diện' },
    { cat: 'frame', title: 'Khung ảnh đại diện' },
    { cat: 'title', title: 'Danh hiệu' },
    { cat: 'card', title: 'Nền thẻ thành tích' },
  ],
  spaces: [
    { cat: 'scene', title: 'Hình nền học tập' },
    { cat: 'music', title: 'Nhạc nền' },
  ],
  power: [{ cat: null, title: 'Vật phẩm dùng một lần' }],
  packs: [{ cat: null, title: 'Bộ từ vựng ngách' }],
};

const reduce = (stats: UserStats): boolean => {
  if (stats.reduceMotion) return true;
  try {
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
  } catch {
    return false;
  }
};

/** Trang Cửa hàng (toàn trang): danh mục, lưới vật phẩm, xem trước, xác nhận mua, hiệu ứng khi mua thành công */
export const ShopPage: React.FC<ShopPageProps> = ({ stats, avatar, profileName, isPro, onStatsUpdate, onEquipAvatar, onOpenPack }) => {
  const { t } = useLocale();
  const proEnabled = isProFeatureEnabled();
  const authEnabled = isAuthFeatureEnabled();
  const [tab, setTab] = useState<ShopTab>('featured');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pending, setPending] = useState<ShopItem | null>(null);
  const [flashId, setFlashId] = useState<string | null>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [notice, setNotice] = useState('');
  const shownAvatar = avatar ?? '🦊';

  const balance = StorageService.spendable(stats);
  const owned = new Set(stats.owned ?? []);
  // Giờ hiện tại để tính thời gian x2 XP còn lại; làm mới mỗi 30 giây và sau mỗi lần mua
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  const boostLeft = Math.max(0, (stats.xpBoostUntil ?? 0) - now);

  const equippedId = (c: ShopCategory): string | undefined => {
    if (c === 'accent') return stats.equipped?.accent ?? DEFAULT_ACCENT_ID;
    if (c === 'card') return stats.equipped?.card ?? DEFAULT_CARD_ID;
    if (isEquippable(c)) return stats.equipped?.[c];
    return undefined;
  };

  const stateOf = (i: ShopItem): ItemState => {
    if (i.soon) return { kind: 'soon' };
    if (i.category === 'pack') return isPro || !proEnabled || owned.has(i.id) ? { kind: 'unlocked', viaPro: proEnabled && isPro && !owned.has(i.id) } : { kind: 'buy' };
    if (i.category === 'power') {
      if (i.power === 'freeze') return (stats.shields ?? 0) >= StorageService.maxShields(isPro) ? { kind: 'maxed' } : { kind: 'buy' };
      return boostLeft + BOOST_HOUR_MS > BOOST_MAX_MS ? { kind: 'maxed' } : { kind: 'buy' };
    }
    if (i.category === 'avatar') {
      if (avatar && avatar === i.emoji) return { kind: 'equipped', removable: false };
      return i.price === 0 || owned.has(i.id) ? { kind: 'owned' } : { kind: 'buy' };
    }
    const have = i.price === 0 || owned.has(i.id);
    if (!have) return { kind: 'buy' };
    if (equippedId(i.category) === i.id) return { kind: 'equipped', removable: i.category !== 'accent' && i.category !== 'card' };
    return { kind: 'owned' };
  };

  const noteOf = (i: ShopItem): string | undefined => {
    if (i.power === 'freeze') return t('Đang có {n}/{max}', { n: stats.shields ?? 0, max: StorageService.maxShields(isPro) });
    if (i.power === 'boost' && boostLeft > 0) return t('Còn {n} phút', { n: Math.ceil(boostLeft / 60_000) });
    return undefined;
  };

  const celebrate = (item: ShopItem) => {
    setFlashId(item.id);
    if (flashTimer.current) clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlashId(null), 1300);
    if (reduce(stats)) return;
    const el = document.querySelector<HTMLElement>(`[data-shop-card="${item.id}"]`);
    const r = el?.getBoundingClientRect();
    const color = RARITY[item.rarity].color;
    try {
      void confetti({
        particleCount: item.rarity === 'legendary' ? 160 : item.rarity === 'epic' ? 110 : 70,
        spread: 75,
        startVelocity: 32,
        origin: r ? { x: (r.left + r.width / 2) / window.innerWidth, y: (r.top + r.height / 2) / window.innerHeight } : { x: 0.5, y: 0.6 },
        colors: [color, '#FFD60A', '#ffffff'],
        disableForReducedMotion: true,
      });
    } catch {
      // canvas không có thì bỏ qua hiệu ứng
    }
  };

  const confirmBuy = () => {
    const item = pending;
    setPending(null);
    if (!item) return;
    const s = StorageService.buyItem(item.id, isPro);
    if (!s) {
      setNotice(t('Không mua được vật phẩm này.'));
      return;
    }
    setNotice('');
    setNow(Date.now());
    onStatsUpdate(s);
    setSelectedId(item.id);
    celebrate(item);
  };

  const equip = (i: ShopItem) => {
    if (i.category === 'avatar') return onEquipAvatar(i.emoji ?? '');
    const s = StorageService.equipItem(i.id);
    if (s) onStatsUpdate(s);
  };
  const unequip = (i: ShopItem) => {
    if (isEquippable(i.category)) onStatsUpdate(StorageService.unequipCategory(i.category));
  };

  const selected = shopItem(selectedId ?? undefined) ?? null;
  const items = itemsInTab(tab);

  const grid = (list: ShopItem[], offset: number) => (
    <ul className="grid grid-cols-1 gap-3 min-[460px]:grid-cols-2 md:grid-cols-3">
      {list.map((i, n) => {
        const st = stateOf(i);
        return (
          <ItemCard
            key={i.id}
            item={i}
            state={st}
            balance={balance}
            selected={selectedId === i.id}
            flash={flashId === i.id}
            note={noteOf(i)}
            avatar={shownAvatar}
            index={offset + n}
            onSelect={() => setSelectedId(i.id)}
            onBuy={() => {
              setSelectedId(i.id);
              setPending(i);
            }}
            onEquip={() => equip(i)}
            onUnequip={() => unequip(i)}
            onOpenPack={onOpenPack}
          />
        );
      })}
    </ul>
  );

  // Số thứ tự liên tục giữa các nhóm để hiệu ứng xuất hiện nối tiếp nhau
  const groups = GROUPS[tab].map((g) => ({ ...g, list: g.cat ? items.filter((i) => i.category === g.cat) : items }));
  const starts = groups.map((_, n) => groups.slice(0, n).reduce((sum, g) => sum + g.list.length, 0));
  return (
    <MotionConfig reducedMotion={stats.reduceMotion ? 'always' : 'user'}>
      <ShopLayout
        balance={balance}
        sidebar={<ShopSidebar tab={tab} onChange={setTab} />}
        preview={<ItemPreview item={selected} profileName={profileName} avatar={shownAvatar} equippedFrame={stats.equipped?.frame} equippedMusic={stats.equipped?.music} soundOn={stats.soundEnabled} />}
      >
        <motion.div key={tab} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.25 }} data-testid={`shop-panel-${tab}`}>
          <p role="status" className="min-h-0 text-[13px] font-bold text-[#FF453A]">
            {notice}
          </p>
          {groups.map((g, gi) => {
            const { list } = g;
            if (list.length === 0) return null;
            const start = starts[gi];
            return (
              <section key={g.title} aria-label={t(g.title)} className="mb-7">
                <h2 className="mb-3 text-[18px] font-extrabold tracking-[-0.02em]">{t(g.title)}</h2>
                {tab === 'packs' && (
                  <p className="-mt-2 mb-3 text-[13px] font-medium text-muted">
                    {proEnabled
                      ? t('Mua một lần bằng XP để mở toàn bộ bộ từ, hoặc dùng gói Pro. Học ở trang Luyện thi.')
                      : t('Toàn bộ bộ từ chuyên ngành đã được mở miễn phí. Học ở trang Học.')}
                  </p>
                )}
                {tab === 'power' && authEnabled && <p className="-mt-2 mb-3 text-[13px] font-medium text-muted">{t('Bổ trợ không tính vào giải đấu tuần, nên giải đấu luôn công bằng.')}</p>}
                {grid(list, start)}
              </section>
            );
          })}
        </motion.div>
      </ShopLayout>

      {pending && <PurchaseModal item={pending} balance={balance} avatar={shownAvatar} onConfirm={confirmBuy} onCancel={() => setPending(null)} />}
    </MotionConfig>
  );
};

