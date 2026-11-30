'use client';

import { useEffect } from 'react';

const GLOW = '.fx-glow, #main .widget, #main button[class*="bg-[#2B5CFF]"]';

/** Ghi toạ độ con trỏ vào phần tử đang rê (--mx, --my) để CSS vẽ vệt sáng. Một người nghe cho cả app */
export function PointerGlow() {
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const el = (e.target as Element | null)?.closest?.<HTMLElement>(GLOW);
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', `${e.clientX - r.left}px`);
      el.style.setProperty('--my', `${e.clientY - r.top}px`);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);
  return null;
}
