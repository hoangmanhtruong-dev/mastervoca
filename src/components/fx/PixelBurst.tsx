'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import '../gamekit/gamekit.css';

export interface PixelBurstProps {
  /** Tăng số này (1, 2, 3...) để kích hoạt một đợt nổ pixel mới */
  trigger: number;
  /** Màu chính của các hạt voxel */
  color?: string;
  /** Nhãn nổi tùy chọn (ví dụ "+10 XP", "CRIT!") */
  label?: string;
  className?: string;
}

interface BurstVector {
  px: number;
  py: number;
  size: number;
  delay: number;
  shade?: string;
}

const PARTICLES: readonly BurstVector[] = [
  { px: -44, py: -32, size: 9, delay: 0 },
  { px: 46, py: -28, size: 8, delay: 20 },
  { px: -36, py: 26, size: 8, delay: 30 },
  { px: 38, py: 28, size: 9, delay: 10 },
  { px: 0, py: -50, size: 10, delay: 0, shade: '#ffd43b' },
  { px: -54, py: -4, size: 7, delay: 40 },
  { px: 54, py: 2, size: 7, delay: 35 },
  { px: -18, py: -42, size: 7, delay: 25, shade: '#ffffff' },
  { px: 20, py: -40, size: 7, delay: 15, shade: '#ffd43b' },
  { px: 0, py: 36, size: 7, delay: 45 },
];

function isReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return (
      document.documentElement.dataset.reduceMotion === 'true' ||
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
    );
  } catch {
    return false;
  }
}

/**
 * Hiệu ứng nổ 10 hạt voxel vuông + nhãn nổi tùy chọn.
 * Tự tôn trọng prefers-reduced-motion và data-reduce-motion="true".
 */
export const PixelBurst: React.FC<PixelBurstProps> = ({
  trigger,
  color = '#58cc02',
  label,
  className = '',
}) => {
  if (trigger <= 0 || isReducedMotion()) return null;

  return (
    <div
      key={trigger}
      aria-hidden="true"
      data-testid="fx-pixel-burst"
      className={`pointer-events-none absolute left-1/2 top-1/2 z-40 h-0 w-0 ${className}`}
    >
      {PARTICLES.map((p, idx) => (
        <span
          key={idx}
          className="gk-pixel-burst absolute left-0 top-0 block rounded-[2px] border border-[#0f172a]/50"
          style={
            {
              width: p.size,
              height: p.size,
              background: p.shade ?? color,
              animationDelay: `${p.delay}ms`,
              '--px': `${p.px}px`,
              '--py': `${p.py}px`,
            } as React.CSSProperties
          }
        />
      ))}

      {label && (
        <span
          data-testid="fx-pixel-burst-label"
          className="gk-float-up absolute left-0 top-0 whitespace-nowrap rounded-[8px] border-2 border-[#0f172a] px-2.5 py-0.5 text-xs font-black text-white shadow-[0_3px_0_#0f172a]"
          style={{ background: color }}
        >
          {label}
        </span>
      )}
    </div>
  );
};

export interface UseHitShakeResult {
  shaking: boolean;
  shakeClass: string;
  triggerShake: () => void;
}

/**
 * Hook tạo hiệu ứng rung ngắn khi trúng đòn / trả lời sai.
 * Tự bỏ qua khi người dùng bật Giảm chuyển động.
 */
export function useHitShake(durationMs = 280): UseHitShakeResult {
  const [shaking, setShaking] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  const triggerShake = useCallback(() => {
    if (isReducedMotion()) return;
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
    }
    setShaking(true);
    timerRef.current = setTimeout(() => {
      setShaking(false);
      timerRef.current = null;
    }, durationMs);
  }, [durationMs]);

  return {
    shaking,
    shakeClass: shaking ? 'gk-shake' : '',
    triggerShake,
  };
}
