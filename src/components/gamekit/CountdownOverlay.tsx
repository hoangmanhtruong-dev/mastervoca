'use client';

import React, { useEffect, useState } from 'react';
import './gamekit.css';
import { soundService } from '@/services/soundService';

export interface CountdownOverlayProps {
  /** Gọi khi đếm xong 3-2-1-GO */
  onDone: () => void;
  /** Nếu bật giảm chuyển động / eco thì đếm nhanh hơn */
  fast?: boolean;
}

const STEPS: readonly (3 | 2 | 1 | 0)[] = [3, 2, 1, 0];

export const CountdownOverlay: React.FC<CountdownOverlayProps> = ({ onDone, fast = false }) => {
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    const step = STEPS[idx];
    if (step !== undefined) {
      soundService.playCountdownTick?.(step);
    }
    const stepMs = fast ? 360 : idx === STEPS.length - 1 ? 520 : 680;
    const timer = setTimeout(() => {
      if (idx + 1 >= STEPS.length) {
        onDone();
      } else {
        setIdx((i) => i + 1);
      }
    }, stepMs);
    return () => clearTimeout(timer);
  }, [idx, fast, onDone]);

  const step = STEPS[idx] ?? 0;
  const label = step === 0 ? 'GO!' : String(step);
  const isGo = step === 0;

  return (
    <div
      data-testid="gk-countdown"
      aria-live="assertive"
      className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center backdrop-blur-[1px]"
      style={{ background: 'var(--gk-scrim)' }}
    >
      <div
        key={idx}
        className="gk-pop flex min-w-[132px] select-none items-center justify-center rounded-[20px] border-[4px] px-8 py-3 font-black tracking-tight"
        style={{
          fontSize: isGo ? 'clamp(64px, 13vw, 112px)' : 'clamp(84px, 16vw, 136px)',
          lineHeight: 1.05,
          background: isGo ? '#58cc02' : 'var(--gk-surface)',
          color: isGo ? '#ffffff' : 'var(--gk-ink)',
          borderColor: isGo ? '#2c6e00' : 'var(--gk-border)',
          boxShadow: isGo
            ? 'inset 0 5px 0 rgba(255,255,255,0.35), 0 10px 0 #3d9900, 0 20px 38px rgba(2,6,23,0.45)'
            : 'inset 0 5px 0 var(--gk-highlight), 0 10px 0 var(--gk-shadow), 0 20px 38px rgba(2,6,23,0.45)',
          textShadow: isGo ? '0 4px 0 #2c6e00' : '0 4px 0 rgba(15, 23, 42, 0.25)',
        }}
      >
        {label}
      </div>
    </div>
  );
};
