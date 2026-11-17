'use client';

import React, { useEffect, useRef, useState } from 'react';

/** Mức hiệu ứng hiện tại: 'full' (lần mở đầu trong ngày), 'short', hoặc null (không hiệu ứng: người dùng giảm chuyển động / môi trường kiểm thử) */
export function motionLevel(): 'full' | 'short' | null {
  if (typeof document === 'undefined') return null;
  try {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return null;
  } catch {
    // bỏ qua
  }
  const m = document.documentElement.dataset.motion;
  return m === 'full' || m === 'short' ? m : null;
}

type Tone = 'surface' | 'blue' | 'yellow' | 'nested';

interface WidgetProps {
  tone?: Tone;
  /** Vị trí trong lưới: c2, c4, r2... */
  className?: string;
  /** Thứ tự xuất hiện (lệch nhau 70ms) */
  i?: number;
  label?: string;
  testId?: string;
  /** Có onClick thì cả widget là một nút thật */
  onClick?: () => void;
  /** Dùng làm tab: role="tab" + aria-selected */
  tabSelected?: boolean;
  style?: React.CSSProperties;
  /** Thuộc tính data-* (không kèm tiền tố) */
  dataset?: Record<string, string | number | boolean>;
  children: React.ReactNode;
}

const TONE: Record<Tone, string> = { surface: '', blue: 'widget--blue', yellow: 'widget--yellow', nested: 'widget--nested' };

const FOCUS_KEEP = new Set(['w-continue', 'w-today', 'w-plan']);

/** Một widget của lưới: bo 36px, màu đặc, không viền */
export const Widget: React.FC<WidgetProps> = ({ tone = 'surface', className = '', i = 0, label, testId, onClick, tabSelected, style: extraStyle, dataset, children }) => {
  // Chế độ Focus chỉ giữ nét các widget học chính
  const dim = testId && FOCUS_KEEP.has(testId) ? '' : 'focus-dim';
  const cls = `widget rise ${TONE[tone]} ${onClick ? 'cursor-pointer' : ''} ${dim} ${className}`;
  const style = { '--i': i, ...extraStyle } as React.CSSProperties;
  const data: Record<string, string> = {};
  for (const [k, v] of Object.entries(dataset ?? {})) data[`data-${k}`] = String(v);
  if (onClick) {
    const tab = tabSelected === undefined ? {} : { role: 'tab', 'aria-selected': tabSelected };
    return (
      <button type="button" onClick={onClick} aria-label={label} data-testid={testId} className={cls} style={style} {...tab} {...data}>
        {children}
      </button>
    );
  }
  return (
    <section aria-label={label} data-testid={testId} className={cls} style={style} {...data}>
      {children}
    </section>
  );
};

export const WidgetLabel: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = '' }) => <p className={`widget-label ${className}`}>{children}</p>;

interface RingProps {
  /** 0..1 */
  value: number;
  size?: number;
  stroke?: number;
  color?: string;
  track?: string;
  i?: number;
  children?: React.ReactNode;
  label?: string;
}

/** Vòng tròn tiến độ kiểu Activity ring; tự vẽ khi xuất hiện */
export const Ring: React.FC<RingProps> = ({ value, size = 96, stroke = 10, color = 'var(--ok)', track = 'rgb(128 128 128 / 0.22)', i = 0, children, label }) => {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <div role="img" aria-label={label} className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <circle
          className="ring-arc"
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v)}
          style={{ '--ring-full': c, '--i': i } as React.CSSProperties}
        />
      </svg>
      {children && <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>}
    </div>
  );
};

/** Thanh ngang 8px */
export const Bar: React.FC<{ pct: number; color?: string; track?: string; i?: number; label?: string; className?: string }> = ({ pct, color = 'var(--ok)', track = 'rgb(128 128 128 / 0.22)', i = 0, label, className = '' }) => {
  const v = Math.max(0, Math.min(100, pct));
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100} className={`h-2 w-full overflow-hidden rounded-full ${className}`} style={{ background: track }}>
      <div className="bar-x h-full rounded-full" style={{ width: `${v}%`, background: color, '--i': i } as React.CSSProperties} />
    </div>
  );
};

/** Số đếm từ giá trị trước lên giá trị mới (0.3s; lần mở đầu trong ngày 0.9s). Không hiệu ứng thì hiện thẳng giá trị. */
export const CountUp: React.FC<{ value: number; className?: string; format?: (n: number) => string }> = ({ value, className, format }) => {
  const [anim, setAnim] = useState<{ v: number } | null>(null);
  // Giá trị đã hiển thị xong lần gần nhất (ban đầu 0: lần hiện đầu tiên đếm từ 0)
  const settled = useRef(0);

  useEffect(() => {
    const mode = motionLevel();
    const from = settled.current;
    if (!mode || from === value || typeof requestAnimationFrame === 'undefined') {
      settled.current = value;
      return;
    }
    const dur = mode === 'full' ? 900 : 300;
    const start = performance.now();
    let raf = 0;
    setAnim({ v: from });
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / dur);
      if (p >= 1) {
        settled.current = value;
        setAnim(null);
      } else {
        const eased = 1 - Math.pow(1 - p, 3);
        setAnim({ v: Math.round(from + (value - from) * eased) });
        raf = requestAnimationFrame(tick);
      }
    };
    raf = requestAnimationFrame(tick);
    // Bị ngắt giữa chừng (đổi giá trị, StrictMode chạy lại hiệu ứng): bỏ đếm dở và hiện giá trị thật
    return () => {
      cancelAnimationFrame(raf);
      setAnim(null);
    };
  }, [value]);

  const shown = anim ? anim.v : value;
  return <span className={className}>{format ? format(shown) : shown}</span>;
};
