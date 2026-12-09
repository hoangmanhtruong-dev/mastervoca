'use client';

import React, { useEffect, useRef } from 'react';

export type LaneCharacterId = 'fox' | 'knight' | 'dragon';

export interface LanePixelCanvasProps {
  /** Số làn đua: 2 làn (0–3 tuổi) hoặc 3 làn (4–10 tuổi) */
  laneCount: 2 | 3;
  /** Làn hiện tại nhân vật đang chọn (0..laneCount-1) */
  selectedLane: number;
  /** Nhân vật pixel đang chọn */
  character: LaneCharacterId;
  /** Đang chạy màn đua (true) hay đang xem trước ở Sảnh Đấu (false) */
  isPlaying?: boolean;
  /** Tiến độ cổng lao tới 0 (chân trời) -> 1 (chạm nhân vật) */
  gateProgress?: number;
  /** Nhãn rút gọn trên các biển cổng tương ứng từng làn */
  gateLabels?: readonly string[];
  /** Phản hồi vừa qua cổng */
  feedback?: 'ok' | 'bad' | null;
  /** Chuỗi Combo hiện tại (tạo tia lửa & vệt tăng tốc) */
  combo?: number;
  /** Hệ số tốc độ cuộn đường (mặc định 1) */
  speedMultiplier?: number;
  /** Quãng đường hiện tại (m) */
  distanceM?: number;
  /** Tạm dừng animation */
  paused?: boolean;
  className?: string;
}

const LOGICAL_W = 480;
const LOGICAL_H = 220;

const LANE_BANNER_COLORS = ['#38bdf8', '#f59e0b', '#f472b6'] as const;

function prefersReducedMotion(): boolean {
  try {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/** Vẽ một ô pixel theo lưới px */
function pxRect(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  gx: number,
  gy: number,
  gw: number,
  gh: number,
  unit: number,
  color: string
) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(ox + gx * unit), Math.round(oy + gy * unit), Math.ceil(gw * unit), Math.ceil(gh * unit));
}

/** Vẽ nhân vật pixel (Cáo Tia Chớp · Hiệp Sĩ Gỗ · Rồng Nhí) */
function drawPixelCharacter(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  character: LaneCharacterId,
  stepPhase: number
) {
  const unit = 3;
  const bob = Math.round(Math.sin(stepPhase) * 2);
  const legShift = Math.sin(stepPhase) > 0 ? 1 : -1;
  const ox = cx - 6 * unit;
  const oy = cy - 11 * unit + bob;

  // Bóng đổ dưới chân
  ctx.fillStyle = 'rgba(10, 8, 22, 0.55)';
  ctx.fillRect(Math.round(cx - 16), Math.round(cy + 8), 32, 6);

  if (character === 'fox') {
    // Đuôi cáo trắng-cam vẫy nhẹ
    pxRect(ctx, ox, oy, -2, 6 + (legShift > 0 ? 0 : 1), 3, 3, unit, '#f97316');
    pxRect(ctx, ox, oy, -3, 6 + (legShift > 0 ? 0 : 1), 2, 2, unit, '#fff7ed');
    // Tai nhọn
    pxRect(ctx, ox, oy, 2, 0, 2, 2, unit, '#ea580c');
    pxRect(ctx, ox, oy, 8, 0, 2, 2, unit, '#ea580c');
    pxRect(ctx, ox, oy, 3, 1, 1, 1, unit, '#fed7aa');
    pxRect(ctx, ox, oy, 8, 1, 1, 1, unit, '#fed7aa');
    // Đầu cáo
    pxRect(ctx, ox, oy, 2, 2, 8, 4, unit, '#f97316');
    pxRect(ctx, ox, oy, 3, 4, 6, 2, unit, '#fff7ed');
    // Mắt
    pxRect(ctx, ox, oy, 3, 3, 1, 1, unit, '#1c1008');
    pxRect(ctx, ox, oy, 8, 3, 1, 1, unit, '#1c1008');
    // Khăn tia chớp vàng
    pxRect(ctx, ox, oy, 2, 6, 8, 1, unit, '#facc15');
    pxRect(ctx, ox, oy, 9, 6, 2, 2, unit, '#fde047');
    // Thân
    pxRect(ctx, ox, oy, 3, 7, 6, 4, unit, '#ea580c');
    pxRect(ctx, ox, oy, 5, 7, 2, 3, unit, '#fff7ed');
    // Chân chạy
    pxRect(ctx, ox, oy, 3, 11 + (legShift > 0 ? 0 : 1), 2, 2, unit, '#431407');
    pxRect(ctx, ox, oy, 7, 11 + (legShift > 0 ? 1 : 0), 2, 2, unit, '#431407');
    return;
  }

  if (character === 'knight') {
    // Mào mũ đỏ
    pxRect(ctx, ox, oy, 5, 0, 2, 2, unit, '#ef4444');
    // Mũ giáp sắt
    pxRect(ctx, ox, oy, 2, 2, 8, 4, unit, '#94a3b8');
    pxRect(ctx, ox, oy, 3, 3, 6, 2, unit, '#1e293b');
    pxRect(ctx, ox, oy, 4, 3, 1, 1, unit, '#38bdf8');
    pxRect(ctx, ox, oy, 7, 3, 1, 1, unit, '#38bdf8');
    // Áo giáp gỗ + viền đồng
    pxRect(ctx, ox, oy, 2, 6, 8, 5, unit, '#8b5a3c');
    pxRect(ctx, ox, oy, 3, 7, 6, 3, unit, '#6d452b');
    pxRect(ctx, ox, oy, 5, 6, 2, 5, unit, '#f59e0b');
    // Khiên vàng bên phải
    pxRect(ctx, ox, oy, 10, 6, 3, 4, unit, '#ffd46b');
    pxRect(ctx, ox, oy, 11, 7, 1, 2, unit, '#b45309');
    // Giày sắt
    pxRect(ctx, ox, oy, 3, 11 + (legShift > 0 ? 0 : 1), 2, 2, unit, '#475569');
    pxRect(ctx, ox, oy, 7, 11 + (legShift > 0 ? 1 : 0), 2, 2, unit, '#475569');
    return;
  }

  // Rồng Nhí (dragon)
  const wingUp = legShift > 0 ? -1 : 0;
  // Cánh xanh-vàng
  pxRect(ctx, ox, oy, 0, 5 + wingUp, 2, 3, unit, '#10b981');
  pxRect(ctx, ox, oy, 10, 5 + wingUp, 2, 3, unit, '#10b981');
  pxRect(ctx, ox, oy, 0, 5 + wingUp, 1, 1, unit, '#fde047');
  pxRect(ctx, ox, oy, 11, 5 + wingUp, 1, 1, unit, '#fde047');
  // Sừng vàng
  pxRect(ctx, ox, oy, 3, 0, 1, 2, unit, '#facc15');
  pxRect(ctx, ox, oy, 8, 0, 1, 2, unit, '#facc15');
  // Đầu rồng
  pxRect(ctx, ox, oy, 2, 2, 8, 4, unit, '#059669');
  pxRect(ctx, ox, oy, 3, 3, 1, 1, unit, '#fef08a');
  pxRect(ctx, ox, oy, 8, 3, 1, 1, unit, '#fef08a');
  // Thân & bụng vàng
  pxRect(ctx, ox, oy, 3, 6, 6, 5, unit, '#10b981');
  pxRect(ctx, ox, oy, 4, 7, 4, 3, unit, '#fde68a');
  // Chân
  pxRect(ctx, ox, oy, 3, 11 + (legShift > 0 ? 0 : 1), 2, 2, unit, '#065f46');
  pxRect(ctx, ox, oy, 7, 11 + (legShift > 0 ? 1 : 0), 2, 2, unit, '#065f46');
}

export const LanePixelCanvas: React.FC<LanePixelCanvasProps> = ({
  laneCount,
  selectedLane,
  character,
  isPlaying = false,
  gateProgress = 0,
  gateLabels = [],
  feedback = null,
  combo = 0,
  speedMultiplier = 1,
  distanceM = 0,
  paused = false,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({
    laneCount,
    selectedLane,
    character,
    isPlaying,
    gateProgress,
    gateLabels,
    feedback,
    combo,
    speedMultiplier,
    distanceM,
    paused,
  });

  useEffect(() => {
    stateRef.current = {
      laneCount,
      selectedLane,
      character,
      isPlaying,
      gateProgress,
      gateLabels,
      feedback,
      combo,
      speedMultiplier,
      distanceM,
      paused,
    };
  }, [
    laneCount,
    selectedLane,
    character,
    isPlaying,
    gateProgress,
    gateLabels,
    feedback,
    combo,
    speedMultiplier,
    distanceM,
    paused,
  ]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext('2d');
    } catch {
      ctx = null;
    }
    if (!ctx) return;

    const reduce = prefersReducedMotion();
    let scrollTime = 0;
    let smoothLane = Math.max(0, Math.min(stateRef.current.laneCount - 1, stateRef.current.selectedLane));
    let rafId: number | null = null;
    let lastTs = 0;

    const drawFrame = (dt: number) => {
      if (!ctx) return;
      const st = stateRef.current;
      const clampedTarget = Math.max(0, Math.min(st.laneCount - 1, st.selectedLane));

      if (!st.paused) {
        const speed = (st.isPlaying ? 1.55 : 0.75) * Math.max(0.6, st.speedMultiplier) * (1 + Math.min(st.combo, 8) * 0.08);
        scrollTime += dt * speed;
      }
      if (reduce) {
        smoothLane = clampedTarget;
      } else {
        smoothLane += (clampedTarget - smoothLane) * Math.min(1, dt * 16 + 0.18);
      }

      const w = LOGICAL_W;
      const h = LOGICAL_H;
      const cx = w / 2;
      const horizon = Math.round(h * 0.28);
      const playerY = Math.round(h * 0.8);

      const halfAt = (y: number) => {
        const k = Math.max(0, Math.min(1.2, (y - horizon) / (h - horizon)));
        return w * 0.08 + (w * 0.44 - w * 0.08) * k;
      };

      const laneXAt = (laneF: number, y: number) =>
        cx + ((laneF - (st.laneCount - 1) / 2) * 2 * halfAt(y)) / st.laneCount;

      const gateYAt = (p: number) => horizon + (playerY - horizon) * Math.pow(Math.max(0, Math.min(1.08, p)), 1.65);

      ctx.imageSmoothingEnabled = false;

      // 1. Bầu trời pixel phân dải hoàng hôn Quán Trọ
      const skyBands = ['#141236', '#251a54', '#4d2369', '#8a3560', '#d96b43', '#f5b349'];
      const bandH = Math.ceil(horizon / skyBands.length);
      skyBands.forEach((col, i) => {
        ctx!.fillStyle = col;
        ctx!.fillRect(0, i * bandH, w, bandH + 1);
      });

      // Sao pixel
      ctx.fillStyle = '#fff3de';
      for (let i = 0; i < 18; i++) {
        const sx = (i * 97 + 17) % w;
        const sy = (i * 23 + 5) % Math.max(12, Math.floor(horizon * 0.62));
        ctx.fillRect(sx, sy, 2, 2);
      }

      // Mặt trời pixel
      ctx.fillStyle = '#ffd46b';
      ctx.fillRect(cx - 22, horizon - 18, 44, 18);
      ctx.fillStyle = '#fff3b0';
      ctx.fillRect(cx - 14, horizon - 14, 28, 14);

      // Rặng núi pixel xa
      ctx.fillStyle = '#2a183b';
      for (let i = 0; i < 16; i++) {
        const mx = i * 32;
        const mh = 8 + ((i * 19) % 14);
        ctx.fillRect(mx, horizon - mh, 34, mh);
      }

      // 2. Đồng cỏ pixel hai bên đường
      ctx.fillStyle = '#1b4d38';
      ctx.fillRect(0, horizon, w, h - horizon);

      const scroll = scrollTime % 1;

      // Dải cỏ ngang phối cảnh tạo cảm giác chiều sâu
      for (let k = 0; k < 10; k++) {
        const a = Math.pow((k + scroll) / 10, 1.75);
        const b = Math.pow((k + 0.5 + scroll) / 10, 1.75);
        const y1 = horizon + (h - horizon) * a;
        const y2 = horizon + (h - horizon) * Math.min(1, b);
        ctx.fillStyle = k % 2 === 0 ? '#163f2e' : '#215c43';
        ctx.fillRect(0, Math.round(y1), w, Math.max(2, Math.round(y2 - y1)));
      }

      // 3. Mặt đường đá pixel phối cảnh
      ctx.beginPath();
      ctx.moveTo(cx - halfAt(horizon), horizon);
      ctx.lineTo(cx + halfAt(horizon), horizon);
      ctx.lineTo(cx + halfAt(h), h);
      ctx.lineTo(cx - halfAt(h), h);
      ctx.closePath();
      ctx.fillStyle = '#2d314d';
      ctx.fill();

      // Làn đang chọn phát sáng nhẹ trên mặt đường
      const selLeftTop = laneXAt(clampedTarget - 0.48, horizon);
      const selRightTop = laneXAt(clampedTarget + 0.48, horizon);
      const selLeftBot = laneXAt(clampedTarget - 0.48, h);
      const selRightBot = laneXAt(clampedTarget + 0.48, h);
      ctx.beginPath();
      ctx.moveTo(selLeftTop, horizon);
      ctx.lineTo(selRightTop, horizon);
      ctx.lineTo(selRightBot, h);
      ctx.lineTo(selLeftBot, h);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255, 212, 107, 0.12)';
      ctx.fill();

      // Lề đường sọc đỏ-vàng pixel chạy lùi
      for (let k = 0; k < 12; k++) {
        const a = Math.pow((k + scroll) / 12, 1.7);
        const b = Math.pow((k + 1 + scroll) / 12, 1.7);
        const y1 = horizon + (h - horizon) * a;
        const y2 = horizon + (h - horizon) * Math.min(1.02, b);
        ctx.fillStyle = k % 2 === 0 ? '#e85642' : '#fff3de';
        for (const side of [-1, 1] as const) {
          const w1 = 4 + a * 8;
          const w2 = 4 + b * 8;
          ctx.beginPath();
          ctx.moveTo(cx + side * halfAt(y1), y1);
          ctx.lineTo(cx + side * (halfAt(y1) + w1), y1);
          ctx.lineTo(cx + side * (halfAt(y2) + w2), y2);
          ctx.lineTo(cx + side * halfAt(y2), y2);
          ctx.closePath();
          ctx.fill();
        }
      }

      // Vạch kẻ ngăn làn (2 làn = 1 vạch, 3 làn = 2 vạch)
      ctx.fillStyle = 'rgba(255, 243, 222, 0.72)';
      for (let laneDiv = 1; laneDiv < st.laneCount; laneDiv++) {
        for (let k = 0; k < 10; k++) {
          const a = Math.pow((k + scroll) / 10, 1.7);
          const b = Math.pow((k + 0.45 + scroll) / 10, 1.7);
          const y1 = horizon + (h - horizon) * a;
          const y2 = horizon + (h - horizon) * Math.min(1, b);
          const x1 = laneXAt(laneDiv - 0.5, y1);
          const thick = Math.max(2, Math.round(2 + a * 3));
          ctx.fillRect(Math.round(x1 - thick / 2), Math.round(y1), thick, Math.max(2, Math.round(y2 - y1)));
        }
      }

      // Cột mốc pixel & đuốc ven đường
      for (let k = 0; k < 6; k++) {
        const pp = Math.pow((k + scroll) / 6, 1.85);
        const ty = horizon + (h - horizon) * pp;
        const sc = 0.35 + pp * 1.15;
        for (const side of [-1, 1] as const) {
          const tx = cx + side * (halfAt(ty) + 18 * sc);
          // Thân cột gỗ
          ctx.fillStyle = '#5c3a24';
          ctx.fillRect(Math.round(tx - 3 * sc), Math.round(ty - 22 * sc), Math.ceil(6 * sc), Math.ceil(22 * sc));
          // Đầu cột vàng / đuốc cam
          ctx.fillStyle = k % 2 === 0 ? '#f59e0b' : '#ef4444';
          ctx.fillRect(Math.round(tx - 5 * sc), Math.round(ty - 28 * sc), Math.ceil(10 * sc), Math.ceil(7 * sc));
          ctx.fillStyle = '#fff3b0';
          ctx.fillRect(Math.round(tx - 2 * sc), Math.round(ty - 26 * sc), Math.ceil(4 * sc), Math.ceil(3 * sc));
        }
      }

      // 4. Cổng từ vựng pixel lao tới (khi đang chơi)
      if (st.isPlaying && st.gateLabels.length > 0) {
        const p = Math.max(0.05, Math.min(1, st.gateProgress));
        const gy = gateYAt(p);
        const s = 0.35 + 0.65 * p;
        const halfW = halfAt(gy);
        const laneW = ((2 * halfW) / st.laneCount) * 0.88;
        const postH = 54 * s;

        // Trụ gỗ hai bên & xà ngang
        ctx.fillStyle = '#4a2c1a';
        ctx.fillRect(Math.round(cx - halfW - 5 * s), Math.round(gy - postH), Math.ceil(8 * s), Math.ceil(postH));
        ctx.fillRect(Math.round(cx + halfW - 3 * s), Math.round(gy - postH), Math.ceil(8 * s), Math.ceil(postH));
        ctx.fillStyle = '#7a4e32';
        ctx.fillRect(Math.round(cx - halfW - 7 * s), Math.round(gy - postH - 6 * s), Math.ceil(2 * halfW + 14 * s), Math.ceil(9 * s));

        // Biển treo từng làn
        for (let i = 0; i < st.laneCount; i++) {
          const label = st.gateLabels[i] ?? '';
          const lx = laneXAt(i, gy);
          const bh = 26 * s;
          const top = gy - postH + 4 * s;
          const bannerColor = LANE_BANNER_COLORS[i % LANE_BANNER_COLORS.length];

          ctx.fillStyle = '#1c1008';
          ctx.fillRect(Math.round(lx - laneW / 2 - 2), Math.round(top - 2), Math.ceil(laneW + 4), Math.ceil(bh + 4));
          ctx.fillStyle = '#fff7e6';
          ctx.fillRect(Math.round(lx - laneW / 2), Math.round(top), Math.ceil(laneW), Math.ceil(bh));
          ctx.fillStyle = bannerColor;
          ctx.fillRect(Math.round(lx - laneW / 2), Math.round(top), Math.ceil(laneW), Math.max(3, Math.ceil(5 * s)));

          if (label && s > 0.45) {
            ctx.fillStyle = '#1c1008';
            ctx.font = `800 ${Math.max(9, Math.round(13 * s))}px ui-monospace, SFMono-Regular, monospace`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(label.slice(0, 12), lx, top + bh * 0.58, laneW * 0.9);
          }
        }
      }

      // 5. Hiệu ứng tăng tốc & tia lửa Combo (khi combo >= 2)
      if (st.combo >= 2 && !reduce) {
        const sparkCount = Math.min(12, st.combo * 2);
        for (let i = 0; i < sparkCount; i++) {
          const phase = (scrollTime * 3.2 + i * 0.37) % 1;
          const px = laneXAt(smoothLane, playerY) + Math.sin(i * 4.1 + scrollTime * 5) * (16 + phase * 18);
          const py = playerY + 4 + phase * 26;
          ctx.fillStyle = i % 2 === 0 ? '#ffd46b' : '#38bdf8';
          ctx.fillRect(Math.round(px), Math.round(py), 3, 3);
        }
        // Vệt gió tốc độ hai bên mép
        ctx.fillStyle = 'rgba(255, 212, 107, 0.35)';
        for (let i = 0; i < 4; i++) {
          const ly = horizon + ((scrollTime * 180 + i * 45) % (h - horizon));
          ctx.fillRect(6 + (i % 2) * 8, Math.round(ly), 3, 16);
          ctx.fillRect(w - 10 - (i % 2) * 8, Math.round(ly), 3, 16);
        }
      }

      // 6. Nhân vật pixel tại làn đang chọn
      const rx = laneXAt(smoothLane, playerY);
      drawPixelCharacter(ctx, rx, playerY, st.character, reduce ? 0 : scrollTime * 10);

      // 7. Vệt phản hồi đúng/sai
      if (st.feedback === 'ok') {
        ctx.fillStyle = 'rgba(34, 197, 94, 0.22)';
        ctx.fillRect(0, 0, w, h);
      } else if (st.feedback === 'bad') {
        ctx.fillStyle = 'rgba(239, 68, 68, 0.28)';
        ctx.fillRect(0, 0, w, h);
      }
    };

    // Vẽ khung hình đầu tiên ngay lập tức
    drawFrame(0);

    if (reduce || typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
      return;
    }

    const tick = (ts: number) => {
      const dt = lastTs ? Math.min(0.05, Math.max(0, (ts - lastTs) / 1000)) : 0.016;
      lastTs = ts;
      drawFrame(dt);
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);

    return () => {
      if (rafId !== null && typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [laneCount, selectedLane, character, isPlaying, feedback]);

  return (
    <div
      data-testid="lane-pixel-canvas-wrap"
      data-lanes={laneCount}
      data-character={character}
      className={`relative overflow-hidden rounded-xl border-[3px] border-[#1c1008] bg-[#141236] shadow-[inset_0_2px_8px_rgba(0,0,0,0.6)] ${className}`}
    >
      <canvas
        ref={canvasRef}
        width={LOGICAL_W}
        height={LOGICAL_H}
        data-testid="lane-pixel-canvas"
        aria-label={`Đường đua pixel ${laneCount} làn`}
        className="block h-full w-full [image-rendering:pixelated]"
      />
      {isPlaying && (
        <div className="pointer-events-none absolute right-2.5 top-2 rounded border-2 border-[#1c1008] bg-[#1c1008]/80 px-2 py-0.5 font-mono text-[11px] font-black text-[#ffd46b]">
          {distanceM}m
        </div>
      )}
    </div>
  );
};

export default LanePixelCanvas;
