'use client';

import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Flame, Play } from 'lucide-react';
import { useLocale } from '@/i18n/LocaleProvider';
import { AvatarFrame } from '@/components/widgets/AvatarFrame';
import { RARITY } from '@/components/shop/ItemCard';
import { shopItem, type ShopItem } from '@/config/shop';
import { soundService } from '@/services/soundService';

interface ItemPreviewProps {
  item: ShopItem | null;
  profileName: string;
  avatar: string;
  /** Khung và nhạc đang dùng (để xem trước đúng bối cảnh và khôi phục sau khi nghe thử) */
  equippedFrame?: string;
  equippedMusic?: string;
  soundOn: boolean;
}

const PREVIEW_MS = 6000;

/** Khu xem trước: một bản mô phỏng nhỏ giao diện sẽ trông thế nào khi dùng vật phẩm */
export const ItemPreview: React.FC<ItemPreviewProps> = ({ item, profileName, avatar, equippedFrame, equippedMusic, soundOn }) => {
  const { t } = useLocale();
  const [playing, setPlaying] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const restoreMusic = () => {
    const m = shopItem(equippedMusic)?.music;
    if (m) soundService.startAmbient(m);
    else soundService.stopAmbient();
  };
  const stopSample = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setPlaying(false);
  };
  // Rời món khác hoặc đóng trang thì dừng bản nghe thử và trả nhạc đang dùng
  useEffect(() => {
    return () => {
      if (timer.current) {
        clearTimeout(timer.current);
        timer.current = null;
        const m = shopItem(equippedMusic)?.music;
        if (m) soundService.startAmbient(m);
        else soundService.stopAmbient();
      }
    };
  }, [item?.id, equippedMusic]);

  const sample = () => {
    if (!item?.music) return;
    stopSample();
    soundService.startAmbient(item.music);
    setPlaying(true);
    timer.current = setTimeout(() => {
      timer.current = null;
      setPlaying(false);
      restoreMusic();
    }, PREVIEW_MS);
  };

  const shell = 'rounded-[28px] bg-surface p-4';
  if (!item) {
    return (
      <div data-testid="shop-preview" className={`${shell} text-center`}>
        <p className="widget-label">{t('Xem trước')}</p>
        <p className="mt-3 text-[14px] font-medium text-muted">{t('Bấm vào một vật phẩm để xem trước.')}</p>
      </div>
    );
  }

  const rarity = RARITY[item.rarity];
  const frameId = item.category === 'frame' ? item.id : equippedFrame;
  const name = profileName || 'Voca';

  let demo: React.ReactNode;
  if (item.category === 'accent') {
    const vars = { '--pv-l': item.light, '--pv-d': item.dark } as React.CSSProperties;
    demo = (
      <div style={vars} className="space-y-3 rounded-[20px] bg-bg p-4">
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-soft">
          <div className="h-full w-2/3 rounded-full bg-[var(--pv-l)] dark:bg-[var(--pv-d)]" />
        </div>
        <button type="button" tabIndex={-1} className="h-10 w-full rounded-full bg-[var(--pv-l)] text-[14px] font-extrabold text-white dark:bg-[var(--pv-d)] dark:text-black">
          {t('Bắt đầu học')}
        </button>
        <p className="text-[13px] font-bold text-[var(--pv-l)] dark:text-[var(--pv-d)]">{t('Đã thuộc 24 từ')} →</p>
      </div>
    );
  } else if (item.category === 'avatar') {
    demo = (
      <div className="flex items-center gap-3 rounded-[20px] bg-bg p-4">
        <AvatarFrame frameId={equippedFrame} size={64}>
          <span className="flex h-full w-full items-center justify-center rounded-full bg-soft text-[34px]">{item.emoji}</span>
        </AvatarFrame>
        <div className="leading-tight">
          <p className="text-[16px] font-extrabold">{name}</p>
          <p className="text-[12px] font-semibold text-muted">Lv.7 · 1.250 XP</p>
        </div>
      </div>
    );
  } else if (item.category === 'frame') {
    demo = (
      <div className="flex items-center gap-3 rounded-[20px] bg-bg p-4">
        <AvatarFrame frameId={frameId} size={72}>
          <span className="flex h-full w-full items-center justify-center rounded-full bg-soft text-[38px]">{avatar}</span>
        </AvatarFrame>
        <div className="leading-tight">
          <p className="text-[16px] font-extrabold">{name}</p>
          <p className="text-[12px] font-semibold text-muted">Lv.7 · 1.250 XP</p>
        </div>
      </div>
    );
  } else if (item.category === 'title') {
    demo = (
      <div className="rounded-[20px] bg-bg p-4">
        <p className="widget-label">
          {t('Chào {name}', { name })} · {item.emoji} {t(item.nameKey)}
        </p>
        <p className="mt-2 text-[22px] font-extrabold leading-tight tracking-tight">{t('Còn 12 từ nữa là xong hôm nay.')}</p>
      </div>
    );
  } else if (item.category === 'card' && item.card) {
    demo = (
      <div className="rounded-[20px] p-4" style={{ background: `linear-gradient(135deg, ${item.card.from}, ${item.card.mid} 55%, ${item.card.to})` }}>
        <p className="flex items-center gap-1 text-[13px] font-extrabold text-[#111113]">
          <Flame aria-hidden className="h-4 w-4 fill-[#FF9F0A] text-[#FFD60A]" /> 7 {t('ngày liên tiếp')}
        </p>
        <p className="mt-6 text-[20px] font-extrabold text-[#111113]">{name}</p>
        <p className="text-[12px] font-semibold text-[#3a3a3f]">{t('Học từ vựng cùng MasterVoca')}</p>
      </div>
    );
  } else if (item.category === 'scene' && item.scene) {
    const vars = { '--pv-l': item.scene.light, '--pv-d': item.scene.dark } as React.CSSProperties;
    demo = (
      <div style={vars} className="h-40 rounded-[20px] p-4 [background-image:var(--pv-l)] dark:[background-image:var(--pv-d)]">
        <div className="w-3/4 rounded-[16px] bg-surface/90 p-3 backdrop-blur-sm">
          <p className="text-[13px] font-extrabold">{t('Hôm nay')}</p>
          <div className="mt-2 h-2 rounded-full bg-soft">
            <div className="h-full w-1/2 rounded-full bg-[var(--accent)]" />
          </div>
        </div>
      </div>
    );
  } else if (item.category === 'music') {
    demo = (
      <div className="rounded-[20px] bg-bg p-4 text-center">
        <p className="text-[44px] leading-none">{item.emoji}</p>
        <button type="button" data-testid="preview-sample" onClick={playing ? () => { stopSample(); restoreMusic(); } : sample} disabled={!soundOn} className="mt-3 inline-flex h-10 items-center gap-2 rounded-full bg-[var(--accent)] px-5 text-[14px] font-extrabold text-white disabled:opacity-40">
          <Play aria-hidden className="h-4 w-4 fill-current" />
          {playing ? t('Dừng nghe thử') : t('Nghe thử 6 giây')}
        </button>
        {!soundOn && <p className="mt-2 text-[12px] font-semibold text-muted">{t('Âm thanh đang tắt trong Cài đặt.')}</p>}
      </div>
    );
  } else {
    demo = (
      <div className="rounded-[20px] bg-bg p-5 text-center">
        <p className="text-[56px] leading-none">{item.emoji}</p>
      </div>
    );
  }

  return (
    <motion.div key={item.id} data-testid="shop-preview" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }} className={shell}>
      <div className="flex items-center justify-between">
        <p className="widget-label">{t('Xem trước')}</p>
        <span className="rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-black" style={{ background: rarity.color }}>
          {t(rarity.label)}
        </span>
      </div>
      <h2 data-testid="preview-name" className="mt-2 text-[20px] font-extrabold leading-tight tracking-[-0.02em]">
        {t(item.nameKey)}
      </h2>
      <p className="mt-1 text-[13px] font-medium leading-snug text-muted">{t(item.descKey)}</p>
      <div className="mt-4">{demo}</div>
    </motion.div>
  );
};
