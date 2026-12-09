'use client';

import React from 'react';
import './gamekit.css';
import type { GraphicsProfile } from '@/lib/core/graphicsQuality';

export type CartoonTheme = 'sky-city' | 'sunset-city' | 'radar-night' | 'forest-valley';

interface CartoonBackdropProps {
  theme?: CartoonTheme;
  graphics: GraphicsProfile;
  className?: string;
}

const SKY_GRADIENTS: Record<CartoonTheme, string> = {
  'sky-city': 'linear-gradient(180deg, #49beff 0%, #a8e4ff 62%, #ffeaa7 100%)',
  'sunset-city': 'linear-gradient(180deg, #ff7e5f 0%, #feb47b 58%, #ffe39f 100%)',
  'radar-night': 'linear-gradient(180deg, #0d1b3d 0%, #163063 60%, #1f4c7a 100%)',
  'forest-valley': 'linear-gradient(180deg, #5ec8ff 0%, #c8f5e3 64%, #b5ef9c 100%)',
};

const CLOUDS = [
  { top: '8%', w: 112, h: 32, dur: 34, delay: -6 },
  { top: '16%', w: 140, h: 38, dur: 42, delay: -19 },
  { top: '26%', w: 96, h: 28, dur: 30, delay: -12 },
  { top: '12%', w: 124, h: 34, dur: 48, delay: -28 },
  { top: '33%', w: 88, h: 26, dur: 36, delay: -22 },
  { top: '21%', w: 132, h: 36, dur: 44, delay: -3 },
];

export const CartoonBackdrop: React.FC<CartoonBackdropProps> = ({
  theme = 'sky-city',
  graphics,
  className = '',
}) => {
  const clouds = CLOUDS.slice(0, graphics.cloudCount);
  const isNight = theme === 'radar-night';

  return (
    <div
      aria-hidden="true"
      data-testid="gk-backdrop"
      data-tier={graphics.tier}
      className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}
      style={{ background: SKY_GRADIENTS[theme] }}
    >
      {/* Sun / Moon */}
      {isNight ? (
        <div
          className="absolute right-10 top-10 h-16 w-16 rounded-full"
          style={{
            background: 'radial-gradient(circle at 35% 35%, #fef9c3, #fde047)',
            boxShadow: graphics.shadows ? '0 0 36px rgba(253, 224, 71, 0.45)' : undefined,
          }}
        />
      ) : (
        <div
          className="absolute right-12 top-8 h-20 w-20 rounded-full"
          style={{
            background: 'radial-gradient(circle at 35% 35%, #fff9db, #ffd43b)',
            boxShadow: graphics.shadows ? '0 0 42px rgba(255, 212, 59, 0.55)' : undefined,
          }}
        />
      )}

      {/* Drifting Cartoon Clouds */}
      {!isNight &&
        clouds.map((c, idx) => (
          <div
            key={idx}
            className="gk-cloud"
            style={{
              top: c.top,
              width: c.w,
              height: c.h,
              animationDuration: `${c.dur}s`,
              animationDelay: `${c.delay}s`,
            }}
          />
        ))}

      {/* City / Valley Silhouette */}
      {theme === 'forest-valley' ? (
        <svg
          className="absolute bottom-0 left-0 h-28 w-full"
          viewBox="0 0 1200 120"
          preserveAspectRatio="none"
        >
          <path d="M0,90 Q180,25 380,82 T780,72 T1200,88 L1200,120 L0,120 Z" fill="#63d471" />
          <path d="M0,104 Q240,55 520,98 T1020,86 T1200,98 L1200,120 L0,120 Z" fill="#3bb24a" />
          <rect y="106" width="1200" height="14" fill="#2e8b3c" />
        </svg>
      ) : (
        <svg
          className="absolute bottom-0 left-0 h-24 w-full sm:h-28"
          viewBox="0 0 1200 120"
          preserveAspectRatio="none"
        >
          {/* Back hills */}
          <path
            d="M0,96 Q200,48 440,86 T920,76 T1200,90 L1200,120 L0,120 Z"
            fill={isNight ? '#132854' : theme === 'sunset-city' ? '#f59e6c' : '#8cb8ff'}
          />
          {/* Cartoon buildings */}
          <g fill={isNight ? '#1b3870' : theme === 'sunset-city' ? '#d96b43' : '#6f9bff'}>
            <rect x="24" y="42" width="76" height="78" rx="8" />
            <rect x="122" y="18" width="64" height="102" rx="8" />
            <rect x="210" y="54" width="90" height="66" rx="8" />
            <rect x="330" y="28" width="70" height="92" rx="8" />
            <rect x="430" y="60" width="96" height="60" rx="8" />
            <rect x="560" y="24" width="74" height="96" rx="8" />
            <rect x="665" y="48" width="88" height="72" rx="8" />
            <rect x="786" y="14" width="68" height="106" rx="8" />
            <rect x="886" y="44" width="96" height="76" rx="8" />
            <rect x="1012" y="26" width="74" height="94" rx="8" />
            <rect x="1104" y="50" width="76" height="70" rx="8" />
          </g>
          {/* Lit windows */}
          <g fill={isNight ? '#fde047' : '#fff7d6'} opacity={isNight ? 0.85 : 0.65}>
            <rect x="40" y="56" width="12" height="14" rx="2" />
            <rect x="64" y="56" width="12" height="14" rx="2" />
            <rect x="140" y="34" width="12" height="14" rx="2" />
            <rect x="160" y="58" width="12" height="14" rx="2" />
            <rect x="350" y="44" width="12" height="14" rx="2" />
            <rect x="372" y="68" width="12" height="14" rx="2" />
            <rect x="580" y="40" width="12" height="14" rx="2" />
            <rect x="806" y="32" width="12" height="14" rx="2" />
            <rect x="828" y="56" width="12" height="14" rx="2" />
            <rect x="1032" y="44" width="12" height="14" rx="2" />
          </g>
          {/* Grass / Ground strip */}
          <rect
            y="104"
            width="1200"
            height="16"
            fill={isNight ? '#0f2042' : theme === 'sunset-city' ? '#7c3aed' : '#58cc02'}
          />
        </svg>
      )}
    </div>
  );
};
