import React from 'react';
import type { PlantState } from '@/lib/garden';

interface PlantIconProps {
  /** 1..5 theo hộp ôn tập: mầm -> cây non -> bụi -> cây nhỏ -> cây ra hoa */
  stage: number;
  state: PlantState;
  className?: string;
}

const PALETTE: Record<PlantState, { leaf: string; leaf2: string; stem: string; pot: string }> = {
  healthy: { leaf: '#34a853', leaf2: '#7bd389', stem: '#2f7d3b', pot: '#c2703d' },
  thirsty: { leaf: '#a8b83a', leaf2: '#d4d96b', stem: '#7d8a2f', pot: '#c2703d' },
  wilted: { leaf: '#9a7b4f', leaf2: '#b89a6a', stem: '#7a6040', pot: '#8a6a50' },
};

/** Cây SVG tự vẽ. Trạng thái héo: thân cong xuống và màu nâu úa; khát: màu vàng úa kèm giọt nước. */
export const PlantIcon: React.FC<PlantIconProps> = ({ stage, state, className = 'h-16 w-16' }) => {
  const c = PALETTE[state];
  const lean = state === 'wilted' ? 14 : 0;
  const s = Math.min(5, Math.max(1, stage));

  return (
    <svg viewBox="0 0 64 72" className={className} role="img" aria-hidden="true">
      {/* chậu */}
      <path d="M18 52 h28 l-3 14 a3 3 0 0 1 -3 2 h-16 a3 3 0 0 1 -3 -2 z" fill={c.pot} />
      <rect x="16" y="48" width="32" height="6" rx="2" fill={c.pot} opacity="0.85" />
      <ellipse cx="32" cy="48.5" rx="14" ry="2.5" fill="#5b3a29" opacity="0.55" />

      <g transform={`rotate(${lean} 32 48)`}>
        {s === 1 && (
          <>
            <path d="M32 48 V40" stroke={c.stem} strokeWidth="2.5" strokeLinecap="round" fill="none" />
            <ellipse cx="28" cy="38" rx="5" ry="3" fill={c.leaf} transform="rotate(-25 28 38)" />
            <ellipse cx="36" cy="38" rx="5" ry="3" fill={c.leaf2} transform="rotate(25 36 38)" />
          </>
        )}
        {s === 2 && (
          <>
            <path d="M32 48 V30" stroke={c.stem} strokeWidth="2.8" strokeLinecap="round" fill="none" />
            <ellipse cx="26" cy="40" rx="6" ry="3.2" fill={c.leaf} transform="rotate(-30 26 40)" />
            <ellipse cx="38" cy="36" rx="6" ry="3.2" fill={c.leaf2} transform="rotate(30 38 36)" />
            <ellipse cx="27" cy="31" rx="5.5" ry="3" fill={c.leaf2} transform="rotate(-30 27 31)" />
            <ellipse cx="37" cy="28" rx="5.5" ry="3" fill={c.leaf} transform="rotate(30 37 28)" />
          </>
        )}
        {s === 3 && (
          <>
            <path d="M32 48 V34" stroke={c.stem} strokeWidth="3" strokeLinecap="round" fill="none" />
            <circle cx="24" cy="34" r="9" fill={c.leaf} />
            <circle cx="40" cy="34" r="9" fill={c.leaf2} />
            <circle cx="32" cy="26" r="10" fill={c.leaf} />
            <circle cx="32" cy="35" r="8" fill={c.leaf2} opacity="0.9" />
          </>
        )}
        {s >= 4 && (
          <>
            <path d="M32 50 V28" stroke={c.stem} strokeWidth="4" strokeLinecap="round" fill="none" />
            <path d="M32 40 l-8 -6 M32 36 l8 -6" stroke={c.stem} strokeWidth="2.4" strokeLinecap="round" fill="none" />
            <circle cx="22" cy="26" r="10" fill={c.leaf} />
            <circle cx="42" cy="26" r="10" fill={c.leaf2} />
            <circle cx="32" cy="18" r="12" fill={c.leaf} />
            <circle cx="32" cy="28" r="9" fill={c.leaf2} opacity="0.9" />
          </>
        )}
        {s === 5 && state !== 'wilted' && (
          <>
            <circle cx="24" cy="18" r="2.6" fill="#ff6b9a" />
            <circle cx="40" cy="20" r="2.6" fill="#ffc817" />
            <circle cx="32" cy="11" r="2.6" fill="#ff6b9a" />
            <circle cx="18" cy="28" r="2.2" fill="#ffc817" />
            <circle cx="46" cy="29" r="2.2" fill="#ff6b9a" />
            <circle cx="32" cy="24" r="2.2" fill="#ffffff" />
          </>
        )}
      </g>

      {state === 'thirsty' && <path d="M52 8 c3 5 5 8 5 11 a5 5 0 0 1 -10 0 c0 -3 2 -6 5 -11 z" fill="#4fb3ff" stroke="#1e64a5" strokeWidth="1" />}
      {state === 'wilted' && <path d="M50 10 l8 8 m0 -8 l-8 8" stroke="#8a6a50" strokeWidth="2.4" strokeLinecap="round" />}
    </svg>
  );
};
