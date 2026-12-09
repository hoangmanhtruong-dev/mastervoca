import { useEffect, useState } from 'react';
import type { GraphicsQuality } from '@/types/vocab';

export type ResolvedGraphicsTier = 'high' | 'medium' | 'eco';

export interface GraphicsProfile {
  tier: ResolvedGraphicsTier;
  /** Hệ số số hạt hiệu ứng (0 = tắt hạt, 0.5 = vừa, 1 = đầy đủ) */
  particleScale: number;
  /** Số đám mây / lớp nền động */
  cloudCount: number;
  /** Bật bóng đổ canvas (shadowBlur) */
  shadows: boolean;
  /** Bật rung màn hình khi va chạm */
  shake: boolean;
  /** Giới hạn devicePixelRatio để giảm tải GPU */
  dprCap: number;
  /** Giới hạn FPS cho hiệu ứng nền */
  fpsCap: number;
}

const PROFILES: Record<ResolvedGraphicsTier, GraphicsProfile> = {
  high: {
    tier: 'high',
    particleScale: 1,
    cloudCount: 6,
    shadows: true,
    shake: true,
    dprCap: 2,
    fpsCap: 60,
  },
  medium: {
    tier: 'medium',
    particleScale: 0.65,
    cloudCount: 3,
    shadows: true,
    shake: true,
    dprCap: 1.5,
    fpsCap: 60,
  },
  eco: {
    tier: 'eco',
    particleScale: 0,
    cloudCount: 0,
    shadows: false,
    shake: false,
    dprCap: 1,
    fpsCap: 30,
  },
};

export function resolveGraphicsTier(
  setting: GraphicsQuality | undefined,
  opts?: { reduceMotion?: boolean; onBattery?: boolean }
): ResolvedGraphicsTier {
  if (opts?.reduceMotion) return 'eco';
  if (setting === 'eco') return 'eco';
  if (setting === 'high') return 'high';
  // 'auto' hoặc chưa đặt: đang chạy pin thì tự hạ về eco để mát máy, ngược lại medium cân bằng
  return opts?.onBattery ? 'eco' : 'medium';
}

export function getGraphicsProfile(tier: ResolvedGraphicsTier): GraphicsProfile {
  return PROFILES[tier];
}

export function readDomGraphicsSetting(): { setting: GraphicsQuality; reduceMotion: boolean } {
  if (typeof document === 'undefined') return { setting: 'auto', reduceMotion: false };
  const raw = document.documentElement.dataset.graphicsQuality;
  const setting: GraphicsQuality = raw === 'high' || raw === 'eco' ? raw : 'auto';
  const reduceMotion =
    document.documentElement.dataset.reduceMotion === 'true' ||
    (typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  return { setting, reduceMotion };
}

interface BatteryManagerLike {
  charging: boolean;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

/**
 * Theo dõi cài đặt chất lượng đồ hoạ + giảm chuyển động + trạng thái pin (nếu trình duyệt hỗ trợ).
 * Trả về cấu hình hiệu ứng cụ thể cho từng game.
 */
export function useGraphicsQuality(explicitSetting?: GraphicsQuality, explicitReduceMotion?: boolean): GraphicsProfile {
  const [onBattery, setOnBattery] = useState(false);
  const [domState, setDomState] = useState(() => readDomGraphicsSetting());

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const syncDom = () => setDomState(readDomGraphicsSetting());
    syncDom();

    let observer: MutationObserver | null = null;
    if (typeof MutationObserver !== 'undefined') {
      observer = new MutationObserver(syncDom);
      observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-graphics-quality', 'data-reduce-motion'],
      });
    }

    let battery: BatteryManagerLike | null = null;
    const onBatteryChange = () => {
      if (battery) setOnBattery(!battery.charging);
    };
    const nav = navigator as Navigator & { getBattery?: () => Promise<BatteryManagerLike> };
    if (typeof nav?.getBattery === 'function') {
      nav
        .getBattery()
        .then((b) => {
          battery = b;
          setOnBattery(!b.charging);
          b.addEventListener?.('chargingchange', onBatteryChange);
        })
        .catch(() => {});
    }

    return () => {
      observer?.disconnect();
      battery?.removeEventListener?.('chargingchange', onBatteryChange);
    };
  }, []);

  const setting = explicitSetting ?? domState.setting;
  const reduceMotion = explicitReduceMotion ?? domState.reduceMotion;
  const tier = resolveGraphicsTier(setting, { reduceMotion, onBattery });
  return getGraphicsProfile(tier);
}
