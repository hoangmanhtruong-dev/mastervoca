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

  return (
    <div
      data-testid="gk-countdown"
      aria-live="assertive"
      className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-[#0f172a]/25 backdrop-blur-[1px]"
    >
      <div
        key={idx}
        className="gk-pop select-none font-black tracking-tight text-white"
        style={{
          fontSize: step === 0 ? 'clamp(76px, 14vw, 128px)' : 'clamp(96px, 18vw, 154px)',
          textShadow: '0 8px 0 #1e3a8a, 0 16px 32px rgba(15,23,42,0.45)',
          color: step === 0 ? '#ffd43b' : '#ffffff',
        }}
      >
        {label}
      </div>
    </div>
  );
};
