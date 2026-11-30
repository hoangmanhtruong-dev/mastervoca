'use client';

import React, { useCallback, useEffect, useLayoutEffect, useRef } from 'react';

/** Đặt viên nền trùng khít một nút (hoặc ẩn đi) */
function place(pill: HTMLElement | null, target: HTMLElement | null): boolean {
  if (!pill) return false;
  if (!target || target.offsetWidth === 0) {
    delete pill.dataset.on;
    return false;
  }
  pill.style.width = `${target.offsetWidth}px`;
  pill.style.height = `${target.offsetHeight}px`;
  pill.style.transform = `translate(${target.offsetLeft}px, ${target.offsetTop}px)`;
  pill.dataset.on = '';
  return true;
}

const buttonsOf = (nav: HTMLElement) => Array.from(nav.querySelectorAll<HTMLElement>(':scope > button'));

/**
 * Thanh điều hướng kiểu Dock macOS: viên nền sáng trượt theo chuột (và theo focus bàn phím), mục dưới chuột phóng to,
 * hai mục kề phóng nhẹ, nền của mục đang chọn trượt tới vị trí mới. Chỉ phóng bằng `scale` nên các mục không đẩy nhau.
 */
export const DockNav: React.FC<React.HTMLAttributes<HTMLElement>> = ({ className = '', children, ...rest }) => {
  const navRef = useRef<HTMLElement>(null);
  const activeRef = useRef<HTMLSpanElement>(null);
  const hoverRef = useRef<HTMLSpanElement>(null);

  const syncActive = useCallback(() => {
    const nav = navRef.current;
    if (!nav) return;
    const ok = place(activeRef.current, nav.querySelector<HTMLElement>(':scope > button[aria-current="page"]'));
    nav.toggleAttribute('data-ready', ok);
  }, []);

  useLayoutEffect(syncActive);

  // Đổi cỡ chữ, ngôn ngữ, cỡ cửa sổ làm nút đổi bề ngang thì đo lại
  useEffect(() => {
    const nav = navRef.current;
    if (!nav || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(syncActive);
    ro.observe(nav);
    buttonsOf(nav).forEach((b) => ro.observe(b));
    return () => ro.disconnect();
  }, [syncActive]);

  const highlight = (target: HTMLElement | null) => {
    const nav = navRef.current;
    if (!nav) return;
    const buttons = buttonsOf(nav);
    const at = target ? buttons.indexOf(target) : -1;
    buttons.forEach((b, i) => {
      if (at >= 0 && i === at) b.dataset.dock = 'self';
      else if (at >= 0 && Math.abs(i - at) === 1) b.dataset.dock = 'near';
      else delete b.dataset.dock;
    });
    // Mục đang chọn đã có viên nền riêng
    place(hoverRef.current, at >= 0 && target?.getAttribute('aria-current') !== 'page' ? target : null);
  };

  const buttonFrom = (node: EventTarget) => (node as Element).closest<HTMLElement>('button');

  return (
    <nav
      {...rest}
      ref={navRef}
      className={`dock-nav ${className}`}
      onPointerOver={(e) => {
        if (e.pointerType === 'touch') return;
        const b = buttonFrom(e.target);
        if (b) highlight(b);
      }}
      onPointerLeave={() => highlight(null)}
      onFocus={(e) => {
        if (e.target.matches(':focus-visible')) highlight(buttonFrom(e.target));
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) highlight(null);
      }}
    >
      <span ref={hoverRef} aria-hidden className="dock-pill dock-pill-hover" />
      <span ref={activeRef} aria-hidden className="dock-pill dock-pill-active" />
      {children}
    </nav>
  );
};
