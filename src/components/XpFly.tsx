'use client';

import React, { useEffect, useRef, useState } from 'react';
import './xpfly.css';

/** Tên sự kiện do StorageService phát khi kiếm XP / đạt mốc combo */
export const XP_EVENT = 'mastervoca:xp';

export interface XpEventDetail {
  amount: number;
  combo?: number;
  /** Vị trí bay ra (px, theo cửa sổ); mặc định gần hàng phím phía dưới giữa màn hình */
  x?: number;
  y?: number;
}

interface Particle {
  id: number;
  amount: number;
  sx: number;
  sy: number;
  dx: number;
  dy: number;
}

const MAX_PARTICLES = 6;
export const COMBO_STEP = 10;

const reduceMotion = (): boolean => {
  try {
    return document.documentElement.dataset.reduceMotion === 'true' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
  } catch {
    return false;
  }
};

/** Đích bay: đảo động (nơi hiện XP) nếu đang có, không thì giữa đỉnh màn hình */
function target(): { x: number; y: number } {
  const el = document.querySelector('[data-testid="island"]');
  const r = el?.getBoundingClientRect();
  if (r && r.width > 0) return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  return { x: window.innerWidth / 2, y: 28 };
}

/**
 * Lớp phủ hiệu ứng: "+N XP" bay theo đường cong từ bàn phím lên đảo động, và nhãn "COMBO x10" rung khi đạt mốc 10, 20, 30...
 * Tôn trọng chế độ giảm chuyển động. Không chặn thao tác (pointer-events: none).
 */
export const XpFly: React.FC = () => {
  const [particles, setParticles] = useState<Particle[]>([]);
  const [combo, setCombo] = useState<{ id: number; n: number } | null>(null);
  const seq = useRef(0);

  useEffect(() => {
    const onXp = (e: Event) => {
      if (reduceMotion()) return;
      const d = (e as CustomEvent<XpEventDetail>).detail;
      if (!d || !(d.amount > 0)) return;
      const to = target();
      const sx = d.x ?? window.innerWidth / 2;
      const sy = d.y ?? window.innerHeight * 0.72;
      seq.current += 1;
      const id = seq.current;
      setParticles((cur) => [...cur.slice(-(MAX_PARTICLES - 1)), { id, amount: Math.round(d.amount), sx, sy, dx: to.x - sx, dy: to.y - sy }]);
      if (d.combo && d.combo >= COMBO_STEP && d.combo % COMBO_STEP === 0) setCombo({ id, n: d.combo });
    };
    window.addEventListener(XP_EVENT, onXp);
    return () => window.removeEventListener(XP_EVENT, onXp);
  }, []);

  return (
    <div aria-hidden className="xpfly-layer" data-testid="xpfly">
      {particles.map((p) => (
        <span key={p.id} className="xpfly-x" style={{ left: p.sx, top: p.sy, '--dx': `${p.dx}px` } as React.CSSProperties} onAnimationEnd={() => setParticles((cur) => cur.filter((x) => x.id !== p.id))}>
          <span data-testid="xpfly-chip" className="xpfly-y" style={{ '--dy': `${p.dy}px` } as React.CSSProperties}>
            +{p.amount} XP
          </span>
        </span>
      ))}
      {combo && (
        <span key={combo.id} data-testid="combo-badge" className="xpfly-combo" onAnimationEnd={() => setCombo((c) => (c?.id === combo.id ? null : c))}>
          COMBO x{combo.n}!
        </span>
      )}
    </div>
  );
};
