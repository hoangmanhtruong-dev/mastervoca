'use client';

import React, { useEffect, useRef } from 'react';

export type LaneCharacterId = 'fox' | 'knight' | 'dragon';
export type LaneBiomeId = 'neon' | 'canyon' | 'glacier' | 'rainbow' | 'starlight';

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
  /** Vùng đua Grand Prix v2 */
  biomeId?: LaneBiomeId;
  /** Kích hoạt lửa Nitro tăng tốc */
  nitroActive?: boolean;
  /** Kích hoạt khiên lục giác bảo vệ */
  shieldActive?: boolean;
  /** Kích hoạt phanh làm chậm thời gian */
  brakeActive?: boolean;
  /** Đang tới cổng Trạm Kiểm Soát (Checkpoint Boss Arch) */
  isCheckpoint?: boolean;
  /** Ẩn huy hiệu quãng đường tích hợp sẵn khi HUD ngoài đã hiển thị */
  hideOverlayBadges?: boolean;
  className?: string;
}

const LOGICAL_W = 480;
const LOGICAL_H = 220;

const LANE_BANNER_COLORS = ['#38bdf8', '#f59e0b', '#f472b6'] as const;

interface BiomeCanvasPalette {
  wrapBg: string;
  skyBands: readonly string[];
  starColor: string;
  celestialOuter: string;
  celestialInner: string;
  horizonColor: string;
  horizonAccent: string;
  groundBase: string;
  groundStripeA: string;
  groundStripeB: string;
  roadColor: string;
  activeLaneGlow: string;
  curbA: string;
  curbB: string;
  dividerColors: readonly string[];
}

const BIOME_PALETTES: Record<LaneBiomeId, BiomeCanvasPalette> = {
  neon: {
    wrapBg: 'bg-[#0b1026]',
    skyBands: ['#0b1026', '#151b42', '#262063', '#49257a', '#7c2b8f', '#c0398e'],
    starColor: '#a5f3fc',
    celestialOuter: '#f472b6',
    celestialInner: '#67e8f9',
    horizonColor: '#111633',
    horizonAccent: '#22d3ee',
    groundBase: '#111530',
    groundStripeA: '#0d1026',
    groundStripeB: '#191f45',
    roadColor: '#1e2444',
    activeLaneGlow: 'rgba(34, 211, 238, 0.16)',
    curbA: '#ec4899',
    curbB: '#22d3ee',
    dividerColors: ['rgba(34, 211, 238, 0.88)'],
  },
  canyon: {
    wrapBg: 'bg-[#3b1523]',
    skyBands: ['#3b1523', '#6b2230', '#a83c32', '#d96b38', '#f09c42', '#f7cf6a'],
    starColor: '#fef3c7',
    celestialOuter: '#f59e0b',
    celestialInner: '#fef08a',
    horizonColor: '#5c2419',
    horizonAccent: '#c2410c',
    groundBase: '#8c4a27',
    groundStripeA: '#7a3e1f',
    groundStripeB: '#a15a30',
    roadColor: '#47332a',
    activeLaneGlow: 'rgba(251, 191, 36, 0.18)',
    curbA: '#f59e0b',
    curbB: '#fff3de',
    dividerColors: ['rgba(251, 191, 36, 0.88)'],
  },
  glacier: {
    wrapBg: 'bg-[#0c2240]',
    skyBands: ['#0c2240', '#133761', '#1d5285', '#2f72ab', '#5ca3d4', '#a8dcf5'],
    starColor: '#e0f2fe',
    celestialOuter: '#bae6fd',
    celestialInner: '#f0f9ff',
    horizonColor: '#1e3a5f',
    horizonAccent: '#e0f2fe',
    groundBase: '#cbe8f8',
    groundStripeA: '#b4dbf2',
    groundStripeB: '#dff2fc',
    roadColor: '#334e6e',
    activeLaneGlow: 'rgba(125, 211, 252, 0.22)',
    curbA: '#38bdf8',
    curbB: '#f8fafc',
    dividerColors: ['rgba(186, 230, 253, 0.92)'],
  },
  rainbow: {
    wrapBg: 'bg-[#2e1065]',
    skyBands: ['#2e1065', '#4c1d95', '#7e22ce', '#c026d3', '#ec4899', '#fbbf24'],
    starColor: '#fef08a',
    celestialOuter: '#fde047',
    celestialInner: '#ffffff',
    horizonColor: '#581c87',
    horizonAccent: '#f0abfc',
    groundBase: '#3b1c6e',
    groundStripeA: '#4a2287',
    groundStripeB: '#2e1459',
    roadColor: '#291d4a',
    activeLaneGlow: 'rgba(244, 114, 182, 0.2)',
    curbA: '#f43f5e',
    curbB: '#facc15',
    dividerColors: ['#f43f5e', '#fb923c', '#facc15', '#4ade80', '#38bdf8', '#c084fc'],
  },
  starlight: {
    wrapBg: 'bg-[#050314]',
    skyBands: ['#050314', '#0b0726', '#160d40', '#24145c', '#371b78', '#4c2294'],
    starColor: '#e9d5ff',
    celestialOuter: '#a855f7',
    celestialInner: '#e9d5ff',
    horizonColor: '#1a0f3d',
    horizonAccent: '#c084fc',
    groundBase: '#0d0824',
    groundStripeA: '#140d33',
    groundStripeB: '#09051a',
    roadColor: '#1d1540',
    activeLaneGlow: 'rgba(192, 132, 252, 0.22)',
    curbA: '#a855f7',
    curbB: '#e9d5ff',
    dividerColors: ['rgba(192, 132, 252, 0.9)'],
  },
};

function drawBiomeHorizon(
  ctx: CanvasRenderingContext2D,
  biomeId: LaneBiomeId,
  palette: BiomeCanvasPalette,
  w: number,
  horizon: number,
  cx: number
) {
  // Vật thể bầu trời (mặt trời / hành tinh / cầu vồng)
  if (biomeId === 'rainbow') {
    const arcColors = ['#f43f5e', '#fb923c', '#facc15', '#4ade80', '#38bdf8'];
    arcColors.forEach((col, idx) => {
      const rw = 108 - idx * 14;
      const rh = 24 - idx * 3;
      ctx.fillStyle = col;
      ctx.fillRect(Math.round(cx - rw / 2), Math.round(horizon - rh), rw, 3);
    });
  } else if (biomeId === 'starlight') {
    ctx.fillStyle = palette.celestialOuter;
    ctx.fillRect(cx - 16, horizon - 26, 32, 20);
    ctx.fillStyle = palette.celestialInner;
    ctx.fillRect(cx - 10, horizon - 22, 20, 12);
    // Vành đai hành tinh
    ctx.fillStyle = '#c084fc';
    ctx.fillRect(cx - 30, horizon - 17, 60, 3);
  } else {
    ctx.fillStyle = palette.celestialOuter;
    ctx.fillRect(cx - 22, horizon - 18, 44, 18);
    ctx.fillStyle = palette.celestialInner;
    ctx.fillRect(cx - 14, horizon - 14, 28, 14);
    if (biomeId === 'neon') {
      // Vạch cắt retro-synthwave trên mặt trời neon
      ctx.fillStyle = palette.skyBands[palette.skyBands.length - 1];
      ctx.fillRect(cx - 22, horizon - 10, 44, 2);
      ctx.fillRect(cx - 22, horizon - 5, 44, 2);
    }
  }

  // Đường chân trời theo từng biome
  if (biomeId === 'neon') {
    for (let i = 0; i < 16; i++) {
      const bx = i * 31;
      const bh = 10 + ((i * 17) % 18);
      ctx.fillStyle = palette.horizonColor;
      ctx.fillRect(bx, horizon - bh, 26, bh);
      // Cửa sổ phát sáng
      ctx.fillStyle = i % 2 === 0 ? palette.horizonAccent : '#fde047';
      for (let wy = horizon - bh + 3; wy < horizon - 3; wy += 5) {
        ctx.fillRect(bx + 4, wy, 4, 2);
        ctx.fillRect(bx + 14, wy, 4, 2);
      }
    }
    return;
  }

  if (biomeId === 'canyon') {
    for (let i = 0; i < 10; i++) {
      const mx = i * 50;
      const mh = 10 + ((i * 13) % 14);
      ctx.fillStyle = palette.horizonColor;
      ctx.fillRect(mx, horizon - mh, 44, mh);
      ctx.fillStyle = palette.horizonAccent;
      ctx.fillRect(mx + 4, horizon - mh, 36, 3);
    }
    return;
  }

  if (biomeId === 'glacier') {
    for (let i = 0; i < 14; i++) {
      const px = i * 36;
      const ph = 12 + ((i * 19) % 16);
      ctx.fillStyle = palette.horizonColor;
      ctx.beginPath();
      ctx.moveTo(px - 6, horizon);
      ctx.lineTo(px + 18, horizon - ph);
      ctx.lineTo(px + 42, horizon);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = palette.horizonAccent;
      ctx.beginPath();
      ctx.moveTo(px + 11, horizon - Math.round(ph * 0.55));
      ctx.lineTo(px + 18, horizon - ph);
      ctx.lineTo(px + 25, horizon - Math.round(ph * 0.55));
      ctx.closePath();
      ctx.fill();
    }
    return;
  }

  if (biomeId === 'rainbow') {
    for (let i = 0; i < 15; i++) {
      const px = i * 34;
      const ph = 8 + ((i * 11) % 12);
      ctx.fillStyle = palette.horizonColor;
      ctx.fillRect(px, horizon - ph, 32, ph);
      ctx.fillStyle = palette.horizonAccent;
      ctx.fillRect(px + 4, horizon - ph - 3, 24, 4);
    }
    return;
  }

  // starlight
  for (let i = 0; i < 16; i++) {
    const sx = i * 32;
    const sh = 9 + ((i * 23) % 17);
    ctx.fillStyle = palette.horizonColor;
    ctx.fillRect(sx, horizon - sh, 30, sh);
    ctx.fillStyle = palette.horizonAccent;
    ctx.fillRect(sx + 12, horizon - sh - 4, 4, 4);
  }
}

function drawBiomeSideProp(
  ctx: CanvasRenderingContext2D,
  biomeId: LaneBiomeId,
  tx: number,
  ty: number,
  sc: number,
  k: number
) {
  if (biomeId === 'neon') {
    // Cột đèn neon hiện đại
    ctx.fillStyle = '#334155';
    ctx.fillRect(Math.round(tx - 2 * sc), Math.round(ty - 26 * sc), Math.ceil(4 * sc), Math.ceil(26 * sc));
    ctx.fillStyle = k % 2 === 0 ? '#22d3ee' : '#f472b6';
    ctx.fillRect(Math.round(tx - 6 * sc), Math.round(ty - 30 * sc), Math.ceil(12 * sc), Math.ceil(5 * sc));
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(Math.round(tx - 3 * sc), Math.round(ty - 29 * sc), Math.ceil(6 * sc), Math.ceil(2 * sc));
    return;
  }

  if (biomeId === 'canyon') {
    // Cây xương rồng sa mạc
    ctx.fillStyle = '#15803d';
    ctx.fillRect(Math.round(tx - 3 * sc), Math.round(ty - 24 * sc), Math.ceil(6 * sc), Math.ceil(24 * sc));
    ctx.fillRect(Math.round(tx - 8 * sc), Math.round(ty - 17 * sc), Math.ceil(5 * sc), Math.ceil(4 * sc));
    ctx.fillRect(Math.round(tx - 8 * sc), Math.round(ty - 22 * sc), Math.ceil(3 * sc), Math.ceil(6 * sc));
    ctx.fillRect(Math.round(tx + 3 * sc), Math.round(ty - 14 * sc), Math.ceil(5 * sc), Math.ceil(4 * sc));
    ctx.fillRect(Math.round(tx + 5 * sc), Math.round(ty - 20 * sc), Math.ceil(3 * sc), Math.ceil(7 * sc));
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(Math.round(tx - 1 * sc), Math.round(ty - 22 * sc), Math.ceil(2 * sc), Math.ceil(18 * sc));
    return;
  }

  if (biomeId === 'glacier') {
    // Cây thông phủ tuyết
    ctx.fillStyle = '#5c3a24';
    ctx.fillRect(Math.round(tx - 2 * sc), Math.round(ty - 7 * sc), Math.ceil(4 * sc), Math.ceil(7 * sc));
    ctx.fillStyle = '#0f766e';
    ctx.fillRect(Math.round(tx - 8 * sc), Math.round(ty - 15 * sc), Math.ceil(16 * sc), Math.ceil(8 * sc));
    ctx.fillRect(Math.round(tx - 6 * sc), Math.round(ty - 22 * sc), Math.ceil(12 * sc), Math.ceil(7 * sc));
    ctx.fillRect(Math.round(tx - 3 * sc), Math.round(ty - 28 * sc), Math.ceil(6 * sc), Math.ceil(6 * sc));
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(Math.round(tx - 5 * sc), Math.round(ty - 22 * sc), Math.ceil(10 * sc), Math.ceil(2 * sc));
    ctx.fillRect(Math.round(tx - 3 * sc), Math.round(ty - 28 * sc), Math.ceil(6 * sc), Math.ceil(3 * sc));
    return;
  }

  if (biomeId === 'rainbow') {
    // Trụ pha lê cầu vồng
    const prismColors = ['#f43f5e', '#fb923c', '#facc15', '#4ade80', '#38bdf8', '#c084fc'];
    const col = prismColors[k % prismColors.length];
    ctx.fillStyle = '#4c1d95';
    ctx.fillRect(Math.round(tx - 3 * sc), Math.round(ty - 18 * sc), Math.ceil(6 * sc), Math.ceil(18 * sc));
    ctx.fillStyle = col;
    ctx.fillRect(Math.round(tx - 5 * sc), Math.round(ty - 28 * sc), Math.ceil(10 * sc), Math.ceil(11 * sc));
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(Math.round(tx - 2 * sc), Math.round(ty - 25 * sc), Math.ceil(4 * sc), Math.ceil(4 * sc));
    return;
  }

  // starlight: cột tinh thể vũ trụ phát sáng tím
  ctx.fillStyle = '#312e81';
  ctx.fillRect(Math.round(tx - 3 * sc), Math.round(ty - 22 * sc), Math.ceil(6 * sc), Math.ceil(22 * sc));
  ctx.fillStyle = k % 2 === 0 ? '#a855f7' : '#38bdf8';
  ctx.fillRect(Math.round(tx - 5 * sc), Math.round(ty - 29 * sc), Math.ceil(10 * sc), Math.ceil(9 * sc));
  ctx.fillStyle = '#f5d0fe';
  ctx.fillRect(Math.round(tx - 2 * sc), Math.round(ty - 27 * sc), Math.ceil(4 * sc), Math.ceil(4 * sc));
}

function drawCheckpointArch(
  ctx: CanvasRenderingContext2D,
  cx: number,
  gy: number,
  halfW: number,
  s: number,
  scrollTime: number,
  reduce: boolean
) {
  const postH = 62 * s;
  const barY = Math.round(gy - postH - 10 * s);
  const barH = Math.max(8, Math.ceil(12 * s));
  const barLeft = Math.round(cx - halfW - 10 * s);
  const barW = Math.ceil(2 * halfW + 20 * s);
  const pulse = reduce || Math.sin(scrollTime * 10) > 0;

  // Hào quang viền sáng xung quanh cổng Checkpoint
  ctx.fillStyle = pulse ? 'rgba(250, 204, 21, 0.34)' : 'rgba(34, 211, 238, 0.34)';
  ctx.fillRect(barLeft - 4, barY - 4, barW + 8, barH + 8);

  // Hai trụ vàng-neon hai bên
  ctx.fillStyle = '#1e1b4b';
  ctx.fillRect(Math.round(cx - halfW - 7 * s), Math.round(gy - postH), Math.ceil(11 * s), Math.ceil(postH));
  ctx.fillRect(Math.round(cx + halfW - 4 * s), Math.round(gy - postH), Math.ceil(11 * s), Math.ceil(postH));

  ctx.fillStyle = '#facc15';
  ctx.fillRect(Math.round(cx - halfW - 5 * s), Math.round(gy - postH), Math.ceil(7 * s), Math.ceil(postH));
  ctx.fillRect(Math.round(cx + halfW - 2 * s), Math.round(gy - postH), Math.ceil(7 * s), Math.ceil(postH));

  // Đèn hiệu đỉnh trụ
  ctx.fillStyle = pulse ? '#22d3ee' : '#f472b6';
  ctx.fillRect(Math.round(cx - halfW - 8 * s), barY - Math.ceil(6 * s), Math.ceil(12 * s), Math.ceil(6 * s));
  ctx.fillRect(Math.round(cx + halfW - 4 * s), barY - Math.ceil(6 * s), Math.ceil(12 * s), Math.ceil(6 * s));

  // Xà ngang ca-rô đen trắng cờ đích
  const cellW = Math.max(5, Math.round(10 * s));
  const cols = Math.max(4, Math.ceil(barW / cellW));
  const rowH = Math.max(3, Math.ceil(barH / 2));
  for (let c = 0; c < cols; c++) {
    const x = barLeft + c * cellW;
    const cw = Math.min(cellW, barLeft + barW - x);
    if (cw <= 0) break;
    ctx.fillStyle = c % 2 === 0 ? '#ffffff' : '#0f172a';
    ctx.fillRect(x, barY, cw, rowH);
    ctx.fillStyle = c % 2 === 0 ? '#0f172a' : '#ffffff';
    ctx.fillRect(x, barY + rowH, cw, barH - rowH);
  }

  // Viền vàng trên/dưới xà ca-rô
  ctx.fillStyle = '#facc15';
  ctx.fillRect(barLeft, barY - 2, barW, 2);
  ctx.fillRect(barLeft, barY + barH, barW, 2);
}

function drawNitroFlames(
  ctx: CanvasRenderingContext2D,
  rx: number,
  playerY: number,
  scrollTime: number,
  reduce: boolean,
  w: number,
  h: number,
  horizon: number
) {
  const flick = reduce ? 0 : Math.round(Math.sin(scrollTime * 28) * 3);
  const trailLen = 22 + flick;

  // Lõi lửa cyan-cam-vàng phía sau nhân vật
  ctx.fillStyle = '#f97316';
  ctx.fillRect(Math.round(rx - 10), Math.round(playerY + 4), 20, trailLen);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(Math.round(rx - 7), Math.round(playerY + 6), 14, Math.max(10, trailLen - 5));
  ctx.fillStyle = '#22d3ee';
  ctx.fillRect(Math.round(rx - 4), Math.round(playerY + 8), 8, Math.max(6, trailLen - 10));
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(Math.round(rx - 2), Math.round(playerY + 6), 4, 6);

  if (!reduce) {
    // Tia lửa bay ngược
    for (let i = 0; i < 8; i++) {
      const phase = (scrollTime * 4.5 + i * 0.29) % 1;
      const sx = rx + Math.sin(i * 3.7 + scrollTime * 11) * (10 + phase * 14);
      const sy = playerY + 8 + phase * 30;
      ctx.fillStyle = i % 2 === 0 ? '#22d3ee' : '#fb923c';
      ctx.fillRect(Math.round(sx), Math.round(sy), 3, 5);
    }

    // Vệt gió tốc độ Nitro rực rỡ hai bên mép màn hình
    for (let i = 0; i < 8; i++) {
      const ly = horizon + ((scrollTime * 310 + i * 26) % (h - horizon));
      ctx.fillStyle = i % 2 === 0 ? 'rgba(34, 211, 238, 0.7)' : 'rgba(249, 115, 22, 0.72)';
      const xOffset = 4 + (i % 3) * 7;
      ctx.fillRect(xOffset, Math.round(ly), 3, 22);
      ctx.fillRect(w - xOffset - 3, Math.round(ly), 3, 22);
    }
  }
}

function drawShieldAura(
  ctx: CanvasRenderingContext2D,
  rx: number,
  playerY: number,
  scrollTime: number,
  reduce: boolean
) {
  const cy = playerY - 12;
  const r = 24 + (reduce ? 0 : Math.round(Math.sin(scrollTime * 8) * 1.5));

  // Lục giác năng lượng cyan quanh nhân vật
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 3) * i - Math.PI / 6;
    const vx = Math.round(rx + Math.cos(angle) * r);
    const vy = Math.round(cy + Math.sin(angle) * r);
    if (i === 0) ctx.moveTo(vx, vy);
    else ctx.lineTo(vx, vy);
  }
  ctx.closePath();
  ctx.fillStyle = 'rgba(34, 211, 238, 0.18)';
  ctx.fill();
  ctx.strokeStyle = '#22d3ee';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Điểm sáng pixel ở các đỉnh khiên
  ctx.fillStyle = '#cffafe';
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 3) * i - Math.PI / 6;
    const vx = Math.round(rx + Math.cos(angle) * r);
    const vy = Math.round(cy + Math.sin(angle) * r);
    ctx.fillRect(vx - 1, vy - 1, 3, 3);
  }
}

function drawBrakeVignette(ctx: CanvasRenderingContext2D, w: number, h: number) {
  // Vignette xanh băng làm chậm thời gian 4 cạnh
  ctx.fillStyle = 'rgba(14, 165, 233, 0.14)';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = 'rgba(56, 189, 248, 0.24)';
  ctx.fillRect(0, 0, w, 12);
  ctx.fillRect(0, h - 12, w, 12);
  ctx.fillRect(0, 12, 14, h - 24);
  ctx.fillRect(w - 14, 12, 14, h - 24);

  // Góc khung băng tuyết pixel
  ctx.fillStyle = 'rgba(186, 230, 253, 0.72)';
  ctx.fillRect(4, 4, 16, 3);
  ctx.fillRect(4, 4, 3, 16);
  ctx.fillRect(w - 20, 4, 16, 3);
  ctx.fillRect(w - 7, 4, 3, 16);
  ctx.fillRect(4, h - 7, 16, 3);
  ctx.fillRect(4, h - 20, 3, 16);
  ctx.fillRect(w - 20, h - 7, 16, 3);
  ctx.fillRect(w - 7, h - 20, 3, 16);
}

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
  biomeId = 'neon',
  nitroActive = false,
  shieldActive = false,
  brakeActive = false,
  isCheckpoint = false,
  hideOverlayBadges = false,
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
    biomeId,
    nitroActive,
    shieldActive,
    brakeActive,
    isCheckpoint,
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
      biomeId,
      nitroActive,
      shieldActive,
      brakeActive,
      isCheckpoint,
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
    biomeId,
    nitroActive,
    shieldActive,
    brakeActive,
    isCheckpoint,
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
      const activeBiome: LaneBiomeId = BIOME_PALETTES[st.biomeId] ? st.biomeId : 'neon';
      const palette = BIOME_PALETTES[activeBiome];

      if (!st.paused) {
        const nitroFactor = st.nitroActive ? 1.45 : 1;
        const brakeFactor = st.brakeActive ? 0.52 : 1;
        const speed =
          (st.isPlaying ? 1.55 : 0.75) *
          Math.max(0.6, st.speedMultiplier) *
          (1 + Math.min(st.combo, 8) * 0.08) *
          nitroFactor *
          brakeFactor;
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

      // 1. Bầu trời pixel phân dải theo 5 Biome
      const bandH = Math.ceil(horizon / palette.skyBands.length);
      palette.skyBands.forEach((col, i) => {
        ctx!.fillStyle = col;
        ctx!.fillRect(0, i * bandH, w, bandH + 1);
      });

      // Sao pixel
      const starCount = activeBiome === 'starlight' ? 32 : 18;
      ctx.fillStyle = palette.starColor;
      for (let i = 0; i < starCount; i++) {
        const sx = (i * 97 + 17) % w;
        const sy = (i * 23 + 5) % Math.max(12, Math.floor(horizon * 0.68));
        ctx.fillRect(sx, sy, 2, 2);
      }

      // Vật thể bầu trời & Đường chân trời theo Biome
      drawBiomeHorizon(ctx, activeBiome, palette, w, horizon, cx);

      // 2. Mặt đất hai bên đường theo Biome
      ctx.fillStyle = palette.groundBase;
      ctx.fillRect(0, horizon, w, h - horizon);

      const scroll = scrollTime % 1;

      // Dải đất ngang phối cảnh tạo cảm giác chiều sâu
      for (let k = 0; k < 10; k++) {
        const a = Math.pow((k + scroll) / 10, 1.75);
        const b = Math.pow((k + 0.5 + scroll) / 10, 1.75);
        const y1 = horizon + (h - horizon) * a;
        const y2 = horizon + (h - horizon) * Math.min(1, b);
        ctx.fillStyle = k % 2 === 0 ? palette.groundStripeA : palette.groundStripeB;
        ctx.fillRect(0, Math.round(y1), w, Math.max(2, Math.round(y2 - y1)));
      }

      // 3. Mặt đường pixel phối cảnh theo Biome
      ctx.beginPath();
      ctx.moveTo(cx - halfAt(horizon), horizon);
      ctx.lineTo(cx + halfAt(horizon), horizon);
      ctx.lineTo(cx + halfAt(h), h);
      ctx.lineTo(cx - halfAt(h), h);
      ctx.closePath();
      ctx.fillStyle = palette.roadColor;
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
      ctx.fillStyle = palette.activeLaneGlow;
      ctx.fill();

      // Lề đường sọc pixel chạy lùi theo Biome
      for (let k = 0; k < 12; k++) {
        const a = Math.pow((k + scroll) / 12, 1.7);
        const b = Math.pow((k + 1 + scroll) / 12, 1.7);
        const y1 = horizon + (h - horizon) * a;
        const y2 = horizon + (h - horizon) * Math.min(1.02, b);
        ctx.fillStyle = k % 2 === 0 ? palette.curbA : palette.curbB;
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

      // Vạch kẻ ngăn làn (neon / gold / ice / rainbow / violet)
      for (let laneDiv = 1; laneDiv < st.laneCount; laneDiv++) {
        for (let k = 0; k < 10; k++) {
          const a = Math.pow((k + scroll) / 10, 1.7);
          const b = Math.pow((k + 0.45 + scroll) / 10, 1.7);
          const y1 = horizon + (h - horizon) * a;
          const y2 = horizon + (h - horizon) * Math.min(1, b);
          const x1 = laneXAt(laneDiv - 0.5, y1);
          const thick = Math.max(2, Math.round(2 + a * 3));
          ctx.fillStyle = palette.dividerColors[(k + laneDiv) % palette.dividerColors.length];
          ctx.fillRect(Math.round(x1 - thick / 2), Math.round(y1), thick, Math.max(2, Math.round(y2 - y1)));
        }
      }

      // Vật trang trí ven đường đặc trưng từng Biome
      for (let k = 0; k < 6; k++) {
        const pp = Math.pow((k + scroll) / 6, 1.85);
        const ty = horizon + (h - horizon) * pp;
        const sc = 0.35 + pp * 1.15;
        for (const side of [-1, 1] as const) {
          const tx = cx + side * (halfAt(ty) + 18 * sc);
          drawBiomeSideProp(ctx, activeBiome, tx, ty, sc, k);
        }
      }

      // 4. Cổng từ vựng pixel lao tới & Cổng Trạm Kiểm Soát (Checkpoint Boss Arch)
      if (st.isPlaying && st.gateLabels.length > 0) {
        const p = Math.max(0.05, Math.min(1, st.gateProgress));
        const gy = gateYAt(p);
        const s = 0.35 + 0.65 * p;
        const halfW = halfAt(gy);
        const laneW = ((2 * halfW) / st.laneCount) * 0.88;
        const postH = 54 * s;

        if (st.isCheckpoint) {
          drawCheckpointArch(ctx, cx, gy, halfW, s, scrollTime, reduce);
        } else {
          // Trụ gỗ hai bên & xà ngang
          ctx.fillStyle = '#4a2c1a';
          ctx.fillRect(Math.round(cx - halfW - 5 * s), Math.round(gy - postH), Math.ceil(8 * s), Math.ceil(postH));
          ctx.fillRect(Math.round(cx + halfW - 3 * s), Math.round(gy - postH), Math.ceil(8 * s), Math.ceil(postH));
          ctx.fillStyle = '#7a4e32';
          ctx.fillRect(
            Math.round(cx - halfW - 7 * s),
            Math.round(gy - postH - 6 * s),
            Math.ceil(2 * halfW + 14 * s),
            Math.ceil(9 * s)
          );
        }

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
      } else if (st.isCheckpoint) {
        const p = Math.max(0.28, Math.min(0.95, st.gateProgress || 0.42));
        const gy = gateYAt(p);
        const s = 0.35 + 0.65 * p;
        const halfW = halfAt(gy);
        drawCheckpointArch(ctx, cx, gy, halfW, s, scrollTime, reduce);
      }

      // 5. Hiệu ứng tăng tốc & tia lửa Combo (khi combo >= 2)
      const rx = laneXAt(smoothLane, playerY);
      if (st.combo >= 2 && !reduce) {
        const sparkCount = Math.min(12, st.combo * 2);
        for (let i = 0; i < sparkCount; i++) {
          const phase = (scrollTime * 3.2 + i * 0.37) % 1;
          const px = rx + Math.sin(i * 4.1 + scrollTime * 5) * (16 + phase * 18);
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

      // 5b. Lửa Nitro cam/cyan & vệt gió tăng tốc
      if (st.nitroActive) {
        drawNitroFlames(ctx, rx, playerY, scrollTime, reduce, w, h, horizon);
      }

      // 6. Nhân vật pixel tại làn đang chọn
      drawPixelCharacter(ctx, rx, playerY, st.character, reduce ? 0 : scrollTime * 10);

      // 6b. Khiên lục giác cyan bao quanh nhân vật
      if (st.shieldActive) {
        drawShieldAura(ctx, rx, playerY, scrollTime, reduce);
      }

      // 6c. Vignette xanh băng làm chậm thời gian khi Phanh (Brake)
      if (st.brakeActive) {
        drawBrakeVignette(ctx, w, h);
      }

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
  }, [laneCount, selectedLane, character, isPlaying, feedback, biomeId, nitroActive, shieldActive, brakeActive, isCheckpoint]);

  const activeBiome: LaneBiomeId = BIOME_PALETTES[biomeId] ? biomeId : 'neon';
  const wrapBg = BIOME_PALETTES[activeBiome].wrapBg;

  return (
    <div
      data-testid="lane-pixel-canvas-wrap"
      data-lanes={laneCount}
      data-character={character}
      data-biome={activeBiome}
      className={`relative overflow-hidden rounded-xl border-[3px] border-[#1c1008] ${wrapBg} shadow-[inset_0_2px_8px_rgba(0,0,0,0.6)] ${className}`}
    >
      <canvas
        ref={canvasRef}
        width={LOGICAL_W}
        height={LOGICAL_H}
        data-testid="lane-pixel-canvas"
        aria-label={`Đường đua pixel ${laneCount} làn`}
        className="block h-full w-full [image-rendering:pixelated]"
      />
      {isPlaying && !hideOverlayBadges && (
        <div className="pointer-events-none absolute right-2.5 top-2 rounded border-2 border-[#1c1008] bg-[#1c1008]/80 px-2 py-0.5 font-mono text-[11px] font-black text-[#ffd46b]">
          {distanceM}m
        </div>
      )}
    </div>
  );
};

export default LanePixelCanvas;
