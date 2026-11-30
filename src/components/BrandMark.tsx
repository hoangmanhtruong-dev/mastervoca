import React, { useId } from 'react';

/** Logo MasterVoca (MTD Studio), bản không chữ. Nguồn và bản có chữ: assets/brand/logo.html */
export const BrandMark: React.FC<{ size?: number; className?: string }> = ({ size = 40, className }) => {
  const id = useId();
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 1024 1024" className={className}>
      <defs>
        <linearGradient id={`${id}-bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#4A78FF" />
          <stop offset="1" stopColor="#1B37C4" />
        </linearGradient>
      </defs>
      <rect width="1024" height="1024" rx="232" fill={`url(#${id}-bg)`} />
      <path d="M304 0H332V28A28 28 0 0 0 304 0Z" fill="#07070C" />
      <path d="M720 0H692V28A28 28 0 0 1 720 0Z" fill="#07070C" />
      <rect x="332" y="-60" width="360" height="160" rx="50" fill="#07070C" />
      <g fill="#FFD60A">
        <rect x="446" y="38" width="18" height="36" rx="9" />
        <rect x="476" y="26" width="18" height="60" rx="9" />
        <rect x="506" y="16" width="18" height="80" rx="9" fill="#FFFFFF" />
        <rect x="536" y="26" width="18" height="60" rx="9" />
        <rect x="566" y="38" width="18" height="36" rx="9" />
      </g>
      <path d="M272 772V384L512 620L752 384V772" fill="none" stroke="#FFFFFF" strokeWidth="132" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
};
