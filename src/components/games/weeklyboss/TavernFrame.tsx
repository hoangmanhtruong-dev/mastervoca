'use client';

import React from 'react';

const SideWallTorch: React.FC<{ side: 'left' | 'right' }> = ({ side }) => (
  <div
    aria-hidden="true"
    className={`pointer-events-none absolute top-1/3 z-0 hidden md:block ${
      side === 'left' ? '-left-11' : '-right-11'
    }`}
  >
    {/* Warm torch halo */}
    <span
      className="absolute -top-6 left-1/2 h-24 w-24 -translate-x-1/2 rounded-full blur-2xl"
      style={{ background: 'rgba(255, 168, 52, 0.35)' }}
    />
    <svg viewBox="0 0 14 26" shapeRendering="crispEdges" className="relative h-20 w-10">
      <g className="wb-torch-flame">
        <rect x="6" y="1" width="2" height="3" fill="#fff3b0" />
        <rect x="5" y="3" width="4" height="4" fill="#ffd46b" />
        <rect x="4" y="5" width="6" height="4" fill="#f58220" />
        <rect x="5" y="7" width="4" height="3" fill="#e84a27" />
      </g>
      {/* Iron bracket */}
      <rect x="3" y="10" width="8" height="2" fill="#475569" />
      <rect x="5" y="12" width="4" height="9" fill="#6b452b" />
      <rect x="4" y="14" width="6" height="2" fill="#94a3b8" />
      <rect x={side === 'left' ? '9' : '0'} y="15" width="5" height="2" fill="#334155" />
    </svg>
  </div>
);

export const CornerVine: React.FC<{ pos: 'tr' | 'bl' }> = ({ pos }) => (
  <svg
    viewBox="0 0 24 24"
    shapeRendering="crispEdges"
    aria-hidden="true"
    className={`pointer-events-none absolute z-10 h-10 w-10 ${
      pos === 'tr' ? '-right-1.5 -top-1.5' : '-bottom-1.5 -left-1.5 rotate-180'
    }`}
  >
    <rect x="10" y="2" width="4" height="3" fill="#2f7d32" />
    <rect x="14" y="3" width="4" height="3" fill="#4caf50" />
    <rect x="16" y="6" width="4" height="4" fill="#2f7d32" />
    <rect x="18" y="10" width="3" height="5" fill="#4caf50" />
    <rect x="15" y="12" width="3" height="3" fill="#1b5e20" />
    <rect x="19" y="15" width="3" height="4" fill="#2f7d32" />
  </svg>
);

const MapParchmentPeek: React.FC = () => (
  <>
    <div
      aria-hidden="true"
      className="pointer-events-none absolute -top-4 right-10 z-0 hidden h-14 w-28 rotate-[-8deg] border-2 border-[#3a2213] bg-[#d9b98b] opacity-85 shadow-md sm:block"
      style={{
        backgroundImage: 'repeating-linear-gradient(45deg, rgba(90,56,34,0.12) 0 2px, transparent 2px 8px)',
      }}
    />
    <div
      aria-hidden="true"
      className="pointer-events-none absolute -bottom-4 right-12 z-0 hidden h-14 w-24 rotate-[10deg] border-2 border-[#3a2213] bg-[#cfa976] opacity-85 shadow-md sm:block"
      style={{
        backgroundImage: 'repeating-linear-gradient(-45deg, rgba(90,56,34,0.14) 0 2px, transparent 2px 8px)',
      }}
    />
  </>
);

/** Khung Bảng Gỗ Quán Trọ chuẩn cho mọi màn hình Trùm cuối tuần */
export const TavernBoard: React.FC<{
  children: React.ReactNode;
  className?: string;
  wrapperClassName?: string;
  showTorches?: boolean;
}> = ({ children, className = '', wrapperClassName = 'max-w-[820px]', showTorches = true }) => (
  <div className={`relative mx-auto w-full ${wrapperClassName}`}>
    {showTorches && (
      <>
        <SideWallTorch side="left" />
        <SideWallTorch side="right" />
        <span className="wb-ember -left-8 top-1/4" style={{ animationDelay: '0s' }} />
        <span className="wb-ember -right-8 top-1/3" style={{ animationDelay: '1.1s' }} />
      </>
    )}
    <MapParchmentPeek />
    <section className={`wb-wood-board relative z-10 p-5 sm:p-7 ${className}`}>
      <span className="wb-rivet left-2 top-2" aria-hidden="true" />
      <span className="wb-rivet right-2 top-2" aria-hidden="true" />
      <span className="wb-rivet bottom-2 left-2" aria-hidden="true" />
      <span className="wb-rivet bottom-2 right-2" aria-hidden="true" />
      <CornerVine pos="tr" />
      <CornerVine pos="bl" />
      {children}
    </section>
  </div>
);

export const ChainDivider: React.FC<{ className?: string }> = ({ className = 'my-4' }) => (
  <div aria-hidden="true" className={`wb-chain ${className}`} />
);

/** Bộ icon Pixel-Art sắc nét dùng trong Thông báo, Chuẩn bị, Hồ sơ tuần, Cổng thành */
export const PixelIcon: React.FC<{
  kind: 'dragon' | 'castle' | 'sword-scroll' | 'trophy' | 'crystal' | 'swords' | 'scroll' | 'book' | 'shield';
  className?: string;
}> = ({ kind, className = 'h-7 w-7 shrink-0' }) => {
  switch (kind) {
    case 'dragon':
      return (
        <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={className} aria-hidden="true">
          <rect x="4" y="2" width="2" height="3" fill="#ffd46b" />
          <rect x="9" y="2" width="2" height="3" fill="#ffd46b" />
          <rect x="3" y="4" width="9" height="7" fill="#3b334c" />
          <rect x="2" y="6" width="3" height="4" fill="#272034" />
          <rect x="6" y="6" width="2" height="2" fill="#ffd46b" />
          <rect x="10" y="6" width="2" height="2" fill="#ff5e57" />
          <rect x="4" y="11" width="8" height="3" fill="#272034" />
        </svg>
      );
    case 'castle':
      return (
        <svg viewBox="0 0 20 16" shapeRendering="crispEdges" className={className} aria-hidden="true">
          <rect x="2" y="2" width="4" height="12" fill="#94a3b8" />
          <rect x="14" y="2" width="4" height="12" fill="#94a3b8" />
          <rect x="6" y="5" width="8" height="9" fill="#cbd5e1" />
          <rect x="8" y="8" width="4" height="6" fill="#4a2b17" />
          <rect x="3" y="5" width="2" height="3" fill="#f59e0b" />
          <rect x="15" y="5" width="2" height="3" fill="#f59e0b" />
        </svg>
      );
    case 'sword-scroll':
      return (
        <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={className} aria-hidden="true">
          <rect x="3" y="4" width="9" height="10" fill="#e6cfa3" />
          <rect x="5" y="6" width="5" height="1" fill="#8b5a3c" />
          <rect x="5" y="9" width="4" height="1" fill="#8b5a3c" />
          <rect x="10" y="2" width="3" height="3" fill="#cbd5e1" />
          <rect x="8" y="4" width="3" height="3" fill="#94a3b8" />
          <rect x="6" y="6" width="3" height="3" fill="#cbd5e1" />
          <rect x="4" y="9" width="3" height="2" fill="#f5b349" />
        </svg>
      );
    case 'trophy':
      return (
        <svg viewBox="0 0 14 14" shapeRendering="crispEdges" className={className} aria-hidden="true">
          <rect x="3" y="2" width="8" height="5" fill="#ffd46b" />
          <rect x="1" y="3" width="2" height="3" fill="#f5a638" />
          <rect x="11" y="3" width="2" height="3" fill="#f5a638" />
          <rect x="5" y="7" width="4" height="2" fill="#de8624" />
          <rect x="4" y="9" width="6" height="2" fill="#ffd46b" />
          <rect x="3" y="11" width="8" height="2" fill="#8b5a3c" />
        </svg>
      );
    case 'crystal':
      return (
        <svg viewBox="0 0 14 14" shapeRendering="crispEdges" className={className} aria-hidden="true">
          <rect x="6" y="1" width="2" height="2" fill="#bae6fd" />
          <rect x="4" y="3" width="6" height="4" fill="#38bdf8" />
          <rect x="5" y="3" width="2" height="4" fill="#e0f2fe" />
          <rect x="4" y="7" width="6" height="3" fill="#0284c7" />
          <rect x="6" y="10" width="2" height="3" fill="#0369a1" />
        </svg>
      );
    case 'swords':
      return (
        <svg viewBox="0 0 14 14" shapeRendering="crispEdges" className={className} aria-hidden="true">
          <rect x="2" y="2" width="2" height="2" fill="#e2e8f0" />
          <rect x="4" y="4" width="2" height="2" fill="#cbd5e1" />
          <rect x="6" y="6" width="2" height="2" fill="#94a3b8" />
          <rect x="8" y="8" width="2" height="2" fill="#f5b349" />
          <rect x="10" y="2" width="2" height="2" fill="#e2e8f0" />
          <rect x="8" y="4" width="2" height="2" fill="#cbd5e1" />
          <rect x="4" y="8" width="2" height="2" fill="#f5b349" />
        </svg>
      );
    case 'scroll':
      return (
        <svg viewBox="0 0 14 14" shapeRendering="crispEdges" className={className} aria-hidden="true">
          <rect x="2" y="2" width="10" height="2" fill="#cfa976" />
          <rect x="3" y="4" width="8" height="6" fill="#f3dfc1" />
          <rect x="4" y="6" width="6" height="1" fill="#8b5a3c" />
          <rect x="4" y="8" width="4" height="1" fill="#8b5a3c" />
          <rect x="2" y="10" width="10" height="2" fill="#cfa976" />
        </svg>
      );
    case 'book':
      return (
        <svg viewBox="0 0 14 14" shapeRendering="crispEdges" className={className} aria-hidden="true">
          <rect x="2" y="2" width="10" height="10" fill="#7c2d12" />
          <rect x="3" y="3" width="8" height="8" fill="#9a3412" />
          <rect x="5" y="5" width="4" height="2" fill="#ffd46b" />
          <rect x="2" y="2" width="2" height="10" fill="#451a03" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 14 14" shapeRendering="crispEdges" className={className} aria-hidden="true">
          <rect x="3" y="2" width="8" height="6" fill="#94a3b8" />
          <rect x="4" y="3" width="6" height="4" fill="#cbd5e1" />
          <rect x="4" y="8" width="6" height="2" fill="#64748b" />
          <rect x="5" y="10" width="4" height="2" fill="#475569" />
          <rect x="6" y="4" width="2" height="4" fill="#f5b349" />
        </svg>
      );
  }
};
