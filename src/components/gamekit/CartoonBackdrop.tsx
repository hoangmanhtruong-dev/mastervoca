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
  'sky-city': 'linear-gradient(180deg, #38bdf8 0%, #93e5ff 62%, #fef08a 100%)',
  'sunset-city': 'linear-gradient(180deg, #fb7185 0%, #fb923c 55%, #fde047 100%)',
  'radar-night': 'linear-gradient(180deg, #0b132b 0%, #1c2541 60%, #273c66 100%)',
  'forest-valley': 'linear-gradient(180deg, #38bdf8 0%, #a7f3d0 64%, #86efac 100%)',
};

const CLOUDS = [
  { top: '8%', w: 116, h: 30, dur: 34, delay: -6 },
  { top: '16%', w: 144, h: 36, dur: 42, delay: -19 },
  { top: '26%', w: 96, h: 26, dur: 30, delay: -12 },
  { top: '12%', w: 128, h: 32, dur: 48, delay: -28 },
  { top: '33%', w: 88, h: 24, dur: 36, delay: -22 },
  { top: '21%', w: 136, h: 34, dur: 44, delay: -3 },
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
      {/* Voxel Sun / Moon (Minecraft-style square block) */}
      {isNight ? (
        <div
          className="absolute right-10 top-10 h-14 w-14 rounded-[6px] border-[3px] border-[#ca8a04]"
          style={{
            background: '#fef08a',
            boxShadow: graphics.shadows
              ? 'inset 0 4px 0 #fefce8, 0 5px 0 #a16207, 0 0 32px rgba(253, 224, 71, 0.4)'
              : 'inset 0 4px 0 #fefce8, 0 4px 0 #a16207',
          }}
        />
      ) : (
        <div
          className="absolute right-12 top-8 h-16 w-16 rounded-[8px] border-[3px] border-[#d97706]"
          style={{
            background: '#ffd43b',
            boxShadow: graphics.shadows
              ? 'inset 0 4px 0 #fff9db, 0 6px 0 #b45309, 0 0 36px rgba(255, 212, 59, 0.5)'
              : 'inset 0 4px 0 #fff9db, 0 5px 0 #b45309',
          }}
        />
      )}

      {/* Drifting Voxel Clouds */}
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

      {/* Voxel Valley / City Silhouette */}
      {theme === 'forest-valley' ? (
        <svg
          className="absolute bottom-0 left-0 h-28 w-full"
          viewBox="0 0 1200 120"
          preserveAspectRatio="none"
        >
          {/* Stepped voxel hills */}
          <path
            d="M0,84 H140 V62 H320 V78 H480 V48 H680 V72 H860 V54 H1040 V76 H1200 V120 H0 Z"
            fill="#4ade80"
          />
          <path
            d="M0,96 H180 V80 H380 V92 H600 V74 H820 V88 H1020 V80 H1200 V120 H0 Z"
            fill="#22c55e"
          />
          {/* Grass & dirt strip */}
          <rect y="102" width="1200" height="8" fill="#58cc02" />
          <rect y="110" width="1200" height="10" fill="#7c4a21" />
        </svg>
      ) : (
        <svg
          className="absolute bottom-0 left-0 h-24 w-full sm:h-28"
          viewBox="0 0 1200 120"
          preserveAspectRatio="none"
        >
          {/* Stepped back blocks */}
          <path
            d="M0,92 H160 V72 H340 V86 H540 V64 H760 V82 H960 V68 H1200 V120 H0 Z"
            fill={isNight ? '#132854' : theme === 'sunset-city' ? '#f97316' : '#60a5fa'}
          />
          {/* Crisp voxel towers */}
          <g fill={isNight ? '#1e3a73' : theme === 'sunset-city' ? '#c2410c' : '#3b82f6'}>
            <rect x="24" y="42" width="76" height="78" />
            <rect x="122" y="18" width="64" height="102" />
            <rect x="210" y="54" width="90" height="66" />
            <rect x="330" y="28" width="70" height="92" />
            <rect x="430" y="60" width="96" height="60" />
            <rect x="560" y="24" width="74" height="96" />
            <rect x="665" y="48" width="88" height="72" />
            <rect x="786" y="14" width="68" height="106" />
            <rect x="886" y="44" width="96" height="76" />
            <rect x="1012" y="26" width="74" height="94" />
            <rect x="1104" y="50" width="76" height="70" />
          </g>
          {/* Pixel windows */}
          <g fill={isNight ? '#fde047' : '#fef9c3'} opacity={isNight ? 0.9 : 0.72}>
            <rect x="40" y="56" width="12" height="12" />
            <rect x="64" y="56" width="12" height="12" />
            <rect x="140" y="34" width="12" height="12" />
            <rect x="160" y="58" width="12" height="12" />
            <rect x="350" y="44" width="12" height="12" />
            <rect x="372" y="68" width="12" height="12" />
            <rect x="580" y="40" width="12" height="12" />
            <rect x="806" y="32" width="12" height="12" />
            <rect x="828" y="56" width="12" height="12" />
            <rect x="1032" y="44" width="12" height="12" />
          </g>
          {/* Voxel ground strip */}
          <rect
            y="104"
            width="1200"
            height="16"
            fill={isNight ? '#0f2042' : theme === 'sunset-city' ? '#6d28d9' : '#58cc02'}
          />
        </svg>
      )}
    </div>
  );
};
