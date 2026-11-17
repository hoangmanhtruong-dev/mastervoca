import React from 'react';
import { shopItem } from '@/config/shop';

/** Khung viền chuyển sắc quanh ảnh đại diện (vật phẩm "Khung" của cửa hàng). Không có khung thì chỉ hiện ảnh */
export const AvatarFrame: React.FC<{ frameId?: string; size?: number; className?: string; children: React.ReactNode }> = ({ frameId, size, className = '', children }) => {
  const f = shopItem(frameId)?.frame;
  const style: React.CSSProperties = { ...(size ? { width: size, height: size } : {}), ...(f ? { background: `linear-gradient(135deg, ${f.from}, ${f.to})`, boxShadow: `0 0 14px -2px ${f.to}` } : {}) };
  return (
    <span data-frame={frameId ?? ''} style={style} className={`inline-flex shrink-0 items-center justify-center rounded-full ${f ? 'p-[3px]' : ''} ${className}`}>
      {children}
    </span>
  );
};
