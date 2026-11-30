'use client';

import React, { useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';

const noop = () => () => {};

/**
 * Đưa đảo ra thẳng <body> để luôn dính mép trên màn hình. Cần portal vì nhiều khung cha có transform
 * (animate-fade-in) làm position: fixed bị tính theo khung đó.
 */
export const IslandDock: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const client = useSyncExternalStore(noop, () => true, () => false);
  return client ? createPortal(<div className="island-dock">{children}</div>, document.body) : null;
};

export type IslandShellProps = React.HTMLAttributes<HTMLDivElement> & {
  width: number;
  height: number;
  radius: number;
  /** Bong bóng phụ tách ra bên phải (hoạt động thứ hai) */
  aside?: React.ReactNode;
  ref?: React.Ref<HTMLDivElement>;
} & { [key: `data-${string}`]: string | undefined };

/** Khung tai thỏ dùng chung: mép trên phẳng dính màn hình, hai góc lõm nối vào mép, đáy bo tròn */
export const IslandShell: React.FC<IslandShellProps> = ({ width, height, radius, aside, className = '', style, children, ref, ...rest }) => (
  <div className="island-notch">
    <div
      {...rest}
      ref={ref}
      className={`island relative ${className}`}
      style={{ width, height, borderRadius: `0 0 ${radius}px ${radius}px`, maxWidth: 'calc(100vw - 32px)', ...style }}
    >
      {children}
    </div>
    {aside && <div className="island-aside">{aside}</div>}
  </div>
);
