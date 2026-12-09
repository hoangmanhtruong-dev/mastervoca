'use client';

import React, { useEffect, useRef } from 'react';

export type CipherTempleState = 'idle' | 'playing' | 'won' | 'lost';

export interface CipherTempleCanvasProps {
  /** Trạng thái giải mã: idle (sảnh), playing (đang giải), won (rương mở), lost (rương khoá) */
  state?: CipherTempleState;
  /** Số lượt đã đoán (0..maxProgress) để thắp sáng các viên cổ ngữ */
  progress?: number;
  /** Tổng số lượt tối đa (mặc định 6) */
  maxProgress?: number;
  /** Chuỗi ngày thắng hiện tại (tăng độ rực rỡ ngọn lửa đền đài) */
  streak?: number;
  /** Tôn trọng chế độ giảm chuyển động */
  reduceMotion?: boolean;
  className?: string;
}

const CANVAS_W = 480;
const CANVAS_H = 192;

// Pixel-art rương cổ ngữ đóng (16x11 grid, scale 4px)
const CHEST_CLOSED = [
  '  AAAAAAAAAAAA  ',
  ' ABBBBBBBBBBBBA ',
  'ABCCCCCCCCCCCCBA',
  'ABBBBBDDDDDBBBBA',
  'AAAAAAADDDAAAAAA',
  'ABBBBBDEEDDBBBBA',
  'ABBBBBDDDDDBBBBA',
  'ABCCCCCCCCCCCCBA',
  'ABBBBBBBBBBBBBBA',
  ' ABBBBBBBBBBBBA ',
  '  AAAAAAAAAAAA  ',
];

// Pixel-art rương cổ ngữ mở (16x13 grid, scale 4px)
const CHEST_OPEN = [
  '  AAAAAAAAAAAA  ',
  ' ABCCCCCCCCCCBA ',
  'ABDDDDDDDDDDDDBA',
  ' AAAAAAAAAAAAAA ',
  '  GGGGEEEEGGGG  ',
  ' AAEGGEEEEGGEAA ',
  'ABBBBBDDDDDBBBBA',
  'ABBBBBDEEDDBBBBA',
  'ABCCCCCCCCCCCCBA',
  'ABBBBBBBBBBBBBBA',
  ' ABBBBBBBBBBBBA ',
  '  AAAAAAAAAAAA  ',
];

function drawPixelGrid(
  ctx: CanvasRenderingContext2D,
  grid: readonly string[],
  palette: Record<string, string>,
  ox: number,
  oy: number,
  scale: number
) {
  for (let row = 0; row < grid.length; row++) {
    const line = grid[row];
    for (let col = 0; col < line.length; col++) {
      const color = palette[line[col]];
      if (color) {
        ctx.fillStyle = color;
        ctx.fillRect(ox + col * scale, oy + row * scale, scale, scale);
      }
    }
  }
}

function drawFlame(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  tick: number,
  variant: 'jade' | 'gold' | 'dim',
  intensity: number
) {
  const sway = Math.round(Math.sin(tick * 0.14 + cx) * 2);
  const heightBoost = Math.min(8, Math.floor(intensity * 2));
  const outer =
    variant === 'jade' ? '#10b981' : variant === 'gold' ? '#f59e0b' : '#475569';
  const mid =
    variant === 'jade' ? '#34d399' : variant === 'gold' ? '#fbbf24' : '#64748b';
  const core =
    variant === 'jade' ? '#d1fae5' : variant === 'gold' ? '#fef3c7' : '#94a3b8';

  // Quầng sáng cột lửa
  ctx.fillStyle =
    variant === 'jade'
      ? 'rgba(52, 211, 153, 0.16)'
      : variant === 'gold'
      ? 'rgba(251, 191, 36, 0.18)'
      : 'rgba(100, 116, 139, 0.08)';
  ctx.fillRect(cx - 18, baseY - 34 - heightBoost, 36, 36 + heightBoost);

  // Thân lửa pixel nhiều tầng
  ctx.fillStyle = outer;
  ctx.fillRect(cx - 10, baseY - 12, 20, 12);
  ctx.fillRect(cx - 8 + sway, baseY - 22 - heightBoost, 16, 12 + heightBoost);
  ctx.fillRect(cx - 4 + sway, baseY - 30 - heightBoost, 8, 8);

  ctx.fillStyle = mid;
  ctx.fillRect(cx - 6, baseY - 10, 12, 10);
  ctx.fillRect(cx - 4 + sway, baseY - 18 - Math.floor(heightBoost / 2), 8, 10);

  ctx.fillStyle = core;
  ctx.fillRect(cx - 2, baseY - 8, 4, 6);
}

function drawTempleScene(
  ctx: CanvasRenderingContext2D,
  state: CipherTempleState,
  progress: number,
  maxProgress: number,
  streak: number,
  tick: number
) {
  ctx.imageSmoothingEnabled = false;

  // 1. Nền trời đền đài cổ ngữ
  const skyGrad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
  if (state === 'won') {
    skyGrad.addColorStop(0, '#092428');
    skyGrad.addColorStop(1, '#144c47');
  } else if (state === 'lost') {
    skyGrad.addColorStop(0, '#1e111b');
    skyGrad.addColorStop(1, '#361a24');
  } else {
    skyGrad.addColorStop(0, '#0b1426');
    skyGrad.addColorStop(1, '#162c42');
  }
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // 2. Sao pixel & hạt cổ ngữ lơ lửng
  const starCoords: [number, number][] = [
    [32, 18],
    [76, 30],
    [130, 16],
    [194, 24],
    [248, 14],
    [304, 26],
    [364, 16],
    [418, 28],
    [454, 18],
  ];
  for (let i = 0; i < starCoords.length; i++) {
    const [sx, sy] = starCoords[i];
    const twinkle = ((tick >> 3) + i) % 3 !== 0;
    ctx.fillStyle =
      state === 'won'
        ? twinkle
          ? '#a7f3d0'
          : '#fde68a'
        : twinkle
        ? '#e2e8f0'
        : '#64748b';
    ctx.fillRect(sx, sy, 4, 4);
  }

  // 3. Mái bậc thang Đền Đài đá cổ ngữ phía sau
  ctx.fillStyle = '#1b2638';
  ctx.fillRect(108, 48, 264, 108);
  ctx.fillStyle = '#243248';
  ctx.fillRect(128, 34, 224, 18);
  ctx.fillRect(156, 20, 168, 16);
  // Viền đá sáng trên mái
  ctx.fillStyle = '#334663';
  ctx.fillRect(156, 20, 168, 4);
  ctx.fillRect(128, 34, 224, 4);
  ctx.fillRect(108, 48, 264, 4);

  // Vòm cổng tối giữa đền
  ctx.fillStyle = '#0e1726';
  ctx.fillRect(168, 66, 144, 90);
  ctx.fillStyle = '#152236';
  ctx.fillRect(176, 74, 128, 82);

  // Hào quang phát sáng khi rương mở
  if (state === 'won') {
    const pulse = 0.22 + 0.08 * Math.sin(tick * 0.12);
    ctx.fillStyle = `rgba(52, 211, 153, ${pulse.toFixed(2)})`;
    ctx.fillRect(192, 40, 96, 112);
    ctx.fillStyle = `rgba(253, 224, 71, ${(pulse * 0.85).toFixed(2)})`;
    ctx.fillRect(212, 28, 56, 124);
  }

  // 4. Hai cột đá cổ ngữ trái & phải
  const drawPillar = (x: number, runeColor: string) => {
    ctx.fillStyle = '#313d52';
    ctx.fillRect(x, 60, 36, 98);
    ctx.fillStyle = '#475569';
    ctx.fillRect(x - 4, 54, 44, 8);
    ctx.fillRect(x - 4, 152, 44, 8);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(x + 28, 62, 8, 90);

    // Ký tự cổ ngữ khắc dọc trên cột
    ctx.fillStyle = runeColor;
    ctx.fillRect(x + 12, 74, 8, 4);
    ctx.fillRect(x + 16, 78, 4, 8);
    ctx.fillRect(x + 12, 94, 10, 4);
    ctx.fillRect(x + 12, 102, 4, 8);
    ctx.fillRect(x + 16, 116, 8, 4);
    ctx.fillRect(x + 12, 124, 10, 4);
  };

  const leftRune = state === 'lost' ? '#64748b' : '#34d399';
  const rightRune = state === 'lost' ? '#64748b' : '#fbbf24';
  drawPillar(116, leftRune);
  drawPillar(328, rightRune);

  // 5. Hai đài lửa đá + Cột lửa xanh ngọc (trái) & vàng đồng (phải)
  const drawBrazier = (cx: number, variant: 'jade' | 'gold' | 'dim') => {
    // Bệ đá
    ctx.fillStyle = '#334155';
    ctx.fillRect(cx - 14, 124, 28, 34);
    ctx.fillStyle = '#475569';
    ctx.fillRect(cx - 18, 116, 36, 10);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(cx - 12, 112, 24, 4);
    drawFlame(ctx, cx, 114, tick, variant, Math.max(1, Math.min(4, streak)));
  };

  drawBrazier(64, state === 'lost' ? 'dim' : 'jade');
  drawBrazier(416, state === 'lost' ? 'dim' : 'gold');

  // 6. Sàn đá đền đài & Bục rương cổ ngữ
  ctx.fillStyle = '#263144';
  ctx.fillRect(0, 156, CANVAS_W, 36);
  ctx.fillStyle = '#384761';
  ctx.fillRect(0, 156, CANVAS_W, 4);
  // Gạch đá lát sàn
  ctx.fillStyle = '#1b2434';
  for (let gx = 0; gx < CANVAS_W; gx += 40) {
    ctx.fillRect(gx, 160, 2, 32);
  }

  // Bục trung tâm
  ctx.fillStyle = '#334155';
  ctx.fillRect(172, 144, 136, 16);
  ctx.fillStyle = '#475569';
  ctx.fillRect(164, 152, 152, 8);

  // 7. 6 ô đá cổ ngữ nhỏ trên bục thể hiện tiến độ lượt đoán
  const totalSlots = Math.max(1, Math.min(6, maxProgress));
  const slotGap = 18;
  const startX = Math.round(CANVAS_W / 2 - ((totalSlots - 1) * slotGap) / 2) - 5;
  for (let i = 0; i < totalSlots; i++) {
    const lit = i < progress;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(startX + i * slotGap - 2, 168, 14, 14);
    ctx.fillStyle =
      state === 'won'
        ? '#34d399'
        : state === 'lost'
        ? '#ef4444'
        : lit
        ? '#fbbf24'
        : '#334155';
    ctx.fillRect(startX + i * slotGap, 170, 10, 10);
  }

  // 8. Rương Cổ Ngữ ở trung tâm (đóng / mở theo trạng thái)
  const chestPalette: Record<string, string> =
    state === 'won'
      ? {
          A: '#1c1008',
          B: '#7c4a24',
          C: '#a16232',
          D: '#f5b349',
          E: '#34d399',
          G: '#fef08a',
        }
      : state === 'lost'
      ? {
          A: '#120d10',
          B: '#3f2e2b',
          C: '#52403c',
          D: '#64748b',
          E: '#ef4444',
          G: '#94a3b8',
        }
      : {
          A: '#1c1008',
          B: '#6a3e20',
          C: '#8c542c',
          D: '#eab308',
          E: '#2dd4bf',
          G: '#a7f3d0',
        };

  if (state === 'won') {
    const bob = Math.round(Math.sin(tick * 0.16) * 2);
    drawPixelGrid(ctx, CHEST_OPEN, chestPalette, 208, 96 + bob, 4);
    // Tia sáng ngọc bay lên từ rương
    const sparkY = 74 - ((tick >> 1) % 24);
    ctx.fillStyle = '#6ee7b7';
    ctx.fillRect(224, sparkY, 4, 4);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(252, sparkY + 6, 4, 4);
    ctx.fillStyle = '#a7f3d0';
    ctx.fillRect(238, sparkY - 8, 4, 4);
  } else {
    drawPixelGrid(ctx, CHEST_CLOSED, chestPalette, 208, 100, 4);
  }
}

/**
 * Canvas 2D Pixel vẽ Đền Đài Cổ Ngữ bằng đá, cột lửa xanh ngọc/vàng đồng
 * và rương cổ ngữ đóng/mở theo trạng thái giải mã.
 */
export const CipherTempleCanvas: React.FC<CipherTempleCanvasProps> = ({
  state = 'idle',
  progress = 0,
  maxProgress = 6,
  streak = 0,
  reduceMotion = false,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext('2d');
    } catch {
      return;
    }
    if (!ctx) return;

    canvas.width = CANVAS_W;
    canvas.height = CANVAS_H;

    const prefersReduced =
      reduceMotion ||
      (typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches);

    if (prefersReduced) {
      drawTempleScene(ctx, state, progress, maxProgress, streak, 0);
      return;
    }

    let frameId = 0;
    let tick = 0;
    const renderFrame = () => {
      if (!ctx) return;
      drawTempleScene(ctx, state, progress, maxProgress, streak, tick);
      tick += 1;
      frameId = window.requestAnimationFrame(renderFrame);
    };

    renderFrame();
    return () => {
      if (frameId) window.cancelAnimationFrame(frameId);
    };
  }, [state, progress, maxProgress, streak, reduceMotion]);

  return (
    <div
      data-testid="cipher-temple-wrap"
      data-state={state}
      className={`relative overflow-hidden rounded-xl border-[3px] border-[#1c1008] bg-[#0b1426] shadow-[inset_0_2px_10px_rgba(0,0,0,0.65)] ${className}`}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        data-testid="cipher-temple-canvas"
        data-state={state}
        width={CANVAS_W}
        height={CANVAS_H}
        className="block h-full w-full object-cover"
        style={{ imageRendering: 'pixelated' }}
      />
    </div>
  );
};
