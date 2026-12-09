'use client';

import React, { useEffect, useRef } from 'react';
import { readDomGraphicsSetting } from '@/lib/core/graphicsQuality';
import {
  getTowerBiomeForWave,
  TOWER_BIOMES,
  type TowerBiomeId,
  type TowerBiomeTheme,
} from '@/lib/games/towerBiomes';

export interface SurvivalTowerCanvasProps {
  mode: 'lobby' | 'playing' | 'gameover';
  wave: number;
  hearts: number;
  maxHearts?: number;
  combo: number;
  /** Tiến độ thiên thạch rơi xuống tường thành (0..1) */
  dangerProgress?: number;
  /** Biểu tượng / chữ ngắn hiển thị trên thiên thạch (vd emoji) */
  targetBadge?: string;
  /** Tăng lên mỗi khi bắn hạ từ thành công -> kích hoạt tia năng lượng & vụ nổ pixel */
  hitSeq?: number;
  /** Tăng lên mỗi khi mất tim -> kích hoạt rung tường thành & chớp đỏ */
  damageSeq?: number;
  reduceMotion?: boolean;
  className?: string;
  /** Ghi đè biome thay vì tự suy theo wave */
  biomeId?: TowerBiomeId;
  /** Tầng Boss (mỗi 5 tầng) -> hào quang Boss & khiên xoay */
  isBossFloor?: boolean;
  /** Số khiên Boss còn lại */
  bossShields?: number;
  /** Tổng số khiên tối đa của Boss */
  bossMaxShields?: number;
  /** Khiên Aegis bảo vệ tháp đang bật */
  shieldActive?: boolean;
  /** Hiệu ứng Đóng Băng thiên thạch đang bật */
  freezeActive?: boolean;
  /** Ẩn dải badge HUD nổi trên canvas khi màn hình cha tự vẽ HUD */
  hideOverlayBadges?: boolean;
}

interface PixelParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

interface BeamEffect {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  life: number;
  maxLife: number;
  color: string;
}

interface RenderState {
  mode: 'lobby' | 'playing' | 'gameover';
  wave: number;
  hearts: number;
  maxHearts: number;
  combo: number;
  dangerProgress: number;
  biome: TowerBiomeTheme;
  isBossFloor: boolean;
  bossShields: number;
  bossMaxShields: number;
  shieldActive: boolean;
  freezeActive: boolean;
}

interface EffectRefs {
  particles: PixelParticle[];
  beam: BeamEffect | null;
  shake: number;
  flash: number;
}

const LOGICAL_W = 320;
const LOGICAL_H = 160;
const TOWER_X = 160;
const CRYSTAL_Y = 74;
const WALL_Y = 114;

const STARS: readonly { x: number; y: number; phase: number; big?: boolean }[] = [
  { x: 22, y: 16, phase: 0.2 },
  { x: 54, y: 28, phase: 1.4, big: true },
  { x: 88, y: 14, phase: 2.6 },
  { x: 118, y: 34, phase: 0.9 },
  { x: 148, y: 12, phase: 3.1 },
  { x: 194, y: 22, phase: 1.8, big: true },
  { x: 228, y: 15, phase: 0.5 },
  { x: 256, y: 36, phase: 2.2 },
  { x: 294, y: 18, phase: 1.1 },
  { x: 38, y: 52, phase: 2.9 },
  { x: 278, y: 54, phase: 0.7 },
];

const AMBIENT_SEEDS: readonly { x: number; y: number; speed: number; size: number; phase: number }[] = [
  { x: 18, y: 24, speed: 0.35, size: 2, phase: 0.3 },
  { x: 46, y: 78, speed: 0.48, size: 3, phase: 1.1 },
  { x: 74, y: 42, speed: 0.3, size: 2, phase: 2.2 },
  { x: 102, y: 92, speed: 0.55, size: 2, phase: 0.7 },
  { x: 132, y: 30, speed: 0.4, size: 3, phase: 1.9 },
  { x: 166, y: 62, speed: 0.33, size: 2, phase: 2.8 },
  { x: 198, y: 86, speed: 0.52, size: 2, phase: 0.4 },
  { x: 226, y: 28, speed: 0.38, size: 3, phase: 1.5 },
  { x: 254, y: 74, speed: 0.45, size: 2, phase: 2.5 },
  { x: 286, y: 46, speed: 0.36, size: 2, phase: 0.9 },
  { x: 304, y: 96, speed: 0.5, size: 3, phase: 1.7 },
  { x: 90, y: 18, speed: 0.42, size: 2, phase: 3.0 },
];

function drawAmbientParticles(
  c: CanvasRenderingContext2D,
  biome: TowerBiomeTheme,
  frameTick: number
) {
  const colors = biome.ambientColors;

  if (biome.ambientKind === 'clouds') {
    for (let i = 0; i < 5; i++) {
      const seed = AMBIENT_SEEDS[i * 2];
      const cx = ((seed.x + frameTick * (0.14 + (i % 3) * 0.05)) % (LOGICAL_W + 44)) - 22;
      const cy = 22 + i * 13;
      c.fillStyle = colors[i % colors.length];
      c.globalAlpha = 0.28;
      c.fillRect(Math.round(cx), cy, 22, 6);
      c.fillRect(Math.round(cx + 4), cy - 4, 14, 4);
    }
    c.globalAlpha = 1;
    return;
  }

  for (let i = 0; i < AMBIENT_SEEDS.length; i++) {
    const seed = AMBIENT_SEEDS[i];
    c.fillStyle = colors[i % colors.length];

    if (biome.ambientKind === 'snow') {
      const px = (seed.x + Math.sin(frameTick * 0.04 + seed.phase) * 8 + LOGICAL_W) % LOGICAL_W;
      const py = (seed.y + frameTick * seed.speed) % (WALL_Y + 6);
      c.globalAlpha = 0.72;
      c.fillRect(Math.round(px), Math.round(py), seed.size, seed.size);
    } else if (biome.ambientKind === 'embers' || biome.ambientKind === 'sparks') {
      const riseMult = biome.ambientKind === 'embers' ? 1.35 : 0.75;
      const px = (seed.x + Math.sin(frameTick * 0.06 + seed.phase) * 5 + LOGICAL_W) % LOGICAL_W;
      const py = WALL_Y - ((seed.y + frameTick * seed.speed * riseMult) % (WALL_Y - 12));
      c.globalAlpha = biome.ambientKind === 'embers' ? 0.8 : 0.58;
      c.fillRect(Math.round(px), Math.round(py), seed.size, seed.size);
    } else {
      // starlight motes
      const px = (seed.x + frameTick * (seed.speed * 0.45)) % LOGICAL_W;
      const py = (seed.y + Math.sin(frameTick * 0.05 + seed.phase) * 6 + WALL_Y) % WALL_Y;
      const twinkle = 0.35 + 0.55 * Math.abs(Math.sin(frameTick * 0.08 + seed.phase));
      c.globalAlpha = twinkle;
      c.fillRect(Math.round(px), Math.round(py), seed.size, seed.size);
    }
  }
  c.globalAlpha = 1;
}

function drawAegisShieldDome(
  c: CanvasRenderingContext2D,
  frameTick: number,
  reduceMotion: boolean
) {
  const pulse = reduceMotion ? 1 : 0.78 + 0.22 * Math.sin(frameTick * 0.14);
  // Pixel-stepped dome rings arching around the watchtower
  const domeRows: readonly [number, number][] = [
    [40, 14],
    [44, 24],
    [48, 30],
    [54, 34],
    [62, 37],
    [72, 39],
    [84, 40],
    [98, 40],
  ];

  // Translucent cyan energy interior
  c.fillStyle = `rgba(56, 189, 248, ${(0.15 * pulse).toFixed(2)})`;
  for (let i = 0; i < domeRows.length; i++) {
    const [y, halfW] = domeRows[i];
    const nextY = i < domeRows.length - 1 ? domeRows[i + 1][0] : WALL_Y + 2;
    c.fillRect(TOWER_X - halfW, y, halfW * 2, nextY - y);
  }

  // Crisp stepped pixel arc border
  c.fillStyle = `rgba(56, 189, 248, ${(0.88 * pulse).toFixed(2)})`;
  c.fillRect(TOWER_X - 14, 38, 28, 3);
  c.fillRect(TOWER_X - 24, 41, 10, 3);
  c.fillRect(TOWER_X + 14, 41, 10, 3);
  c.fillRect(TOWER_X - 30, 44, 6, 4);
  c.fillRect(TOWER_X + 24, 44, 6, 4);
  c.fillRect(TOWER_X - 35, 48, 5, 8);
  c.fillRect(TOWER_X + 30, 48, 5, 8);
  c.fillRect(TOWER_X - 38, 56, 4, 14);
  c.fillRect(TOWER_X + 34, 56, 4, 14);
  c.fillRect(TOWER_X - 40, 70, 3, WALL_Y - 68);
  c.fillRect(TOWER_X + 37, 70, 3, WALL_Y - 68);

  // Specular ice-cyan shimmer highlights
  c.fillStyle = `rgba(224, 242, 254, ${(0.85 * pulse).toFixed(2)})`;
  c.fillRect(TOWER_X - 20, 44, 8, 2);
  c.fillRect(TOWER_X - 31, 52, 3, 6);
  c.fillRect(TOWER_X + 26, 54, 2, 5);
}

function drawFallingThreat(
  c: CanvasRenderingContext2D,
  s: RenderState,
  frameTick: number,
  reduceMotion: boolean
) {
  const { biome, isBossFloor, bossShields, bossMaxShields, freezeActive } = s;
  const clamped = Math.max(0, Math.min(1, s.dangerProgress));
  const mx = 160 + Math.sin(s.wave * 1.7) * 58;
  const my = 18 + clamped * (WALL_Y - 32);
  const urgent = clamped > 0.72 && !freezeActive;
  const rx = Math.round(mx);
  const ry = Math.round(my);

  // Boss floor crimson/violet aura behind meteor
  if (isBossFloor) {
    const auraPulse = reduceMotion ? 1 : 0.75 + 0.25 * Math.sin(frameTick * 0.16);
    c.fillStyle = `rgba(225, 29, 72, ${(0.24 * auraPulse).toFixed(2)})`;
    c.fillRect(rx - 20, ry - 16, 40, 32);
    c.fillStyle = `rgba(168, 85, 247, ${(0.2 * auraPulse).toFixed(2)})`;
    c.fillRect(rx - 15, ry - 20, 30, 40);
  }

  // Tail (muted when frozen)
  if (!freezeActive) {
    const tailJitter = reduceMotion ? 0 : (frameTick >> 2) % 2;
    c.fillStyle = urgent ? '#f43f5e' : biome.meteorTail;
    c.fillRect(rx - 4, ry - 15 - tailJitter, 8, 9);
    c.fillStyle = biome.meteorTailCore;
    c.fillRect(rx - 2, ry - 11 - tailJitter, 4, 5);
    if (biome.meteorStyle === 'comet') {
      c.fillStyle = '#38bdf8';
      c.fillRect(rx - 7, ry - 18 - tailJitter, 3, 6);
      c.fillRect(rx + 4, ry - 16 - tailJitter, 3, 5);
    }
  }

  const outerColor = urgent ? '#9f1239' : biome.meteorOuter;
  const innerColor = urgent ? '#fb7185' : biome.meteorInner;
  const halfW = isBossFloor ? 12 : 9;
  const halfH = isBossFloor ? 8 : 6;

  // Biome-specific projectile silhouette
  if (biome.meteorStyle === 'icicle') {
    c.fillStyle = outerColor;
    c.fillRect(rx - halfW, ry - halfH + 1, halfW * 2, halfH * 2 - 2);
    c.fillRect(rx - (halfW - 3), ry - halfH - 2, (halfW - 3) * 2, halfH * 2 + 5);
    c.fillStyle = innerColor;
    c.fillRect(rx - (halfW - 2), ry - halfH + 2, (halfW - 2) * 2, halfH * 2 - 4);
    c.fillRect(rx - 2, ry + halfH, 4, 4);
  } else if (biome.meteorStyle === 'magma') {
    c.fillStyle = outerColor;
    c.fillRect(rx - halfW, ry - halfH, halfW * 2, halfH * 2);
    c.fillRect(rx - halfW - 2, ry - 3, halfW * 2 + 4, 6);
    c.fillStyle = innerColor;
    c.fillRect(rx - (halfW - 2), ry - (halfH - 2), (halfW - 2) * 2, (halfH - 2) * 2);
    c.fillStyle = '#fef08a';
    c.fillRect(rx - 3, ry - 2, 6, 3);
  } else if (biome.meteorStyle === 'storm') {
    // Thundercloud puff + yellow lightning bolt
    c.fillStyle = outerColor;
    c.fillRect(rx - halfW - 1, ry - halfH + 1, halfW * 2 + 2, halfH * 2 - 1);
    c.fillRect(rx - (halfW - 3), ry - halfH - 2, (halfW - 3) * 2, 4);
    c.fillStyle = innerColor;
    c.fillRect(rx - (halfW - 1), ry - halfH + 2, (halfW - 1) * 2, halfH * 2 - 4);
    if (!freezeActive) {
      c.fillStyle = '#fde047';
      c.fillRect(rx - 1, ry + halfH, 3, 4);
      c.fillRect(rx - 3, ry + halfH + 3, 3, 3);
    }
  } else if (biome.meteorStyle === 'comet') {
    c.fillStyle = outerColor;
    c.fillRect(rx - halfW, ry - halfH, halfW * 2, halfH * 2);
    c.fillStyle = innerColor;
    c.fillRect(rx - (halfW - 2), ry - (halfH - 2), (halfW - 2) * 2, (halfH - 2) * 2);
    c.fillStyle = '#67e8f9';
    c.fillRect(rx - 4, ry - 2, 8, 4);
  } else {
    // Slime meteor (stone biome)
    c.fillStyle = outerColor;
    c.fillRect(rx - halfW, ry - halfH, halfW * 2, halfH * 2);
    c.fillStyle = innerColor;
    c.fillRect(rx - (halfW - 2), ry - (halfH - 2), (halfW - 2) * 2, (halfH - 2) * 2);
  }

  // Cute/fierce pixel eyes
  c.fillStyle = biome.meteorEye;
  c.fillRect(rx - 4, ry - 1, 3, 3);
  c.fillRect(rx + 2, ry - 1, 3, 3);

  // Boss crown on top
  if (isBossFloor) {
    c.fillStyle = '#fbbf24';
    c.fillRect(rx - 8, ry - halfH - 4, 16, 3);
    c.fillRect(rx - 8, ry - halfH - 7, 3, 3);
    c.fillRect(rx - 1, ry - halfH - 8, 3, 4);
    c.fillRect(rx + 5, ry - halfH - 7, 3, 3);
  }

  // Boss floating shield orbs
  if (isBossFloor) {
    const totalOrbs = Math.max(bossMaxShields, bossShields, 0);
    for (let i = 0; i < totalOrbs; i++) {
      const baseAngle = (Math.PI * 2 * i) / Math.max(1, totalOrbs);
      const orbitAngle = reduceMotion ? baseAngle : baseAngle + frameTick * 0.06;
      const ox = Math.round(rx + Math.cos(orbitAngle) * 22);
      const oy = Math.round(ry + Math.sin(orbitAngle) * 14);
      const active = i < bossShields;
      if (active) {
        c.fillStyle = '#38bdf8';
        c.fillRect(ox - 3, oy - 3, 6, 6);
        c.fillStyle = '#fef08a';
        c.fillRect(ox - 1, oy - 1, 2, 2);
      } else {
        c.fillStyle = 'rgba(148, 163, 184, 0.35)';
        c.fillRect(ox - 2, oy - 2, 4, 4);
      }
    }
  }

  // Frozen ice-block frame around meteor when freezeActive
  if (freezeActive) {
    const padX = halfW + 5;
    const padY = halfH + 5;
    c.fillStyle = 'rgba(125, 211, 252, 0.36)';
    c.fillRect(rx - padX, ry - padY, padX * 2, padY * 2);

    // Outer cyan pixel border
    c.fillStyle = '#38bdf8';
    c.fillRect(rx - padX, ry - padY, padX * 2, 2);
    c.fillRect(rx - padX, ry + padY - 2, padX * 2, 2);
    c.fillRect(rx - padX, ry - padY, 2, padY * 2);
    c.fillRect(rx + padX - 2, ry - padY, 2, padY * 2);

    // Inner bright frost highlight + corner glints
    c.fillStyle = '#e0f2fe';
    c.fillRect(rx - padX + 2, ry - padY + 2, padX - 2, 2);
    c.fillRect(rx - padX + 2, ry - padY + 2, 2, padY - 2);
    // Tiny hanging icicles on ice cube bottom
    c.fillRect(rx - padX + 4, ry + padY, 2, 3);
    c.fillRect(rx + padX - 6, ry + padY, 2, 4);
  }
}

function drawTowerScene(
  c: CanvasRenderingContext2D,
  frameTick: number,
  s: RenderState,
  fx: EffectRefs,
  reduceMotion: boolean
) {
  const { biome } = s;
  c.imageSmoothingEnabled = false;

  // Subtle shake offset on damage
  let ox = 0;
  let oy = 0;
  if (!reduceMotion && fx.shake > 0) {
    const mag = Math.ceil((fx.shake / 16) * 4);
    ox = Math.round(Math.sin(frameTick * 1.9) * mag);
    oy = Math.round(Math.cos(frameTick * 2.3) * (mag * 0.6));
    fx.shake -= 1;
  }

  c.save();
  c.clearRect(0, 0, LOGICAL_W, LOGICAL_H);
  c.translate(ox, oy);

  // 1. Biome-driven sky bands
  c.fillStyle = biome.skyBands[0];
  c.fillRect(-6, -6, LOGICAL_W + 12, 42);
  c.fillStyle = biome.skyBands[1];
  c.fillRect(-6, 36, LOGICAL_W + 12, 38);
  c.fillStyle = biome.skyBands[2];
  c.fillRect(-6, 74, LOGICAL_W + 12, 42);
  c.fillStyle = biome.skyBands[3];
  c.fillRect(-6, 114, LOGICAL_W + 12, 54);

  // Special sky accents for frost (aurora) & cosmic (nebula)
  if (biome.id === 'frost') {
    const shift = reduceMotion ? 0 : Math.round(Math.sin(frameTick * 0.03) * 10);
    c.fillStyle = 'rgba(45, 212, 191, 0.16)';
    c.fillRect(24 + shift, 14, 92, 10);
    c.fillRect(72 + shift, 24, 110, 8);
    c.fillStyle = 'rgba(56, 189, 248, 0.14)';
    c.fillRect(156 - shift, 18, 96, 9);
  } else if (biome.id === 'cosmic') {
    c.fillStyle = 'rgba(192, 132, 252, 0.14)';
    c.fillRect(18, 22, 116, 16);
    c.fillStyle = 'rgba(56, 189, 248, 0.12)';
    c.fillRect(184, 34, 108, 14);
  }

  // 2. Twinkling pixel stars
  for (const star of STARS) {
    const pulse = reduceMotion ? 1 : 0.45 + 0.55 * Math.sin(frameTick * 0.06 + star.phase);
    c.fillStyle = pulse > 0.72 ? biome.starBright : biome.starDim;
    const sz = star.big ? 3 : 2;
    c.fillRect(star.x, star.y, sz, sz);
  }

  // 3. Celestial body (crescent moon / arctic moon / blood moon / dawn sun / cosmic planet)
  c.fillStyle = biome.celestialColor;
  c.fillRect(268, 16, 14, 14);
  if (biome.celestialCutout) {
    c.fillStyle = biome.celestialCutout;
    c.fillRect(273, 14, 11, 11);
  } else if (biome.id === 'cosmic') {
    // Ringed astral planet
    c.fillStyle = '#38bdf8';
    c.fillRect(262, 22, 26, 2);
  } else if (biome.id === 'sky') {
    // Warm dawn sun halo
    c.fillStyle = 'rgba(253, 224, 71, 0.28)';
    c.fillRect(264, 12, 22, 22);
  }

  // Clouds drift behind tower in sky biome (skipped when reduceMotion)
  if (!reduceMotion && biome.ambientKind === 'clouds') {
    drawAmbientParticles(c, biome, frameTick);
  }

  // 4. Distant mountain ridge silhouette
  c.fillStyle = biome.mountainColor;
  const peaks = [
    [0, 108, 46, 22],
    [38, 100, 52, 26],
    [86, 106, 48, 22],
    [188, 102, 54, 24],
    [238, 96, 56, 28],
    [284, 104, 42, 22],
  ];
  for (const [px, py, pw, ph] of peaks) {
    c.fillRect(px, py, pw, ph);
    c.fillRect(px + 8, py - 8, pw - 16, 10);
    if (biome.id === 'frost' || biome.id === 'sky') {
      c.fillStyle = biome.mountainHighlight;
      c.globalAlpha = 0.35;
      c.fillRect(px + 10, py - 8, pw - 20, 3);
      c.globalAlpha = 1;
      c.fillStyle = biome.mountainColor;
    } else if (biome.id === 'magma') {
      c.fillStyle = biome.mountainHighlight;
      c.fillRect(px + 16, py - 4, 2, 10);
      c.fillStyle = biome.mountainColor;
    }
  }

  // 5. Watchtower (biome-themed masonry)
  const isFever = s.combo >= 6;
  const isWarm = s.combo >= 3;
  const beaconColor =
    s.mode === 'gameover'
      ? '#64748b'
      : isFever
      ? '#38bdf8'
      : isWarm
      ? biome.accentHi
      : biome.accent;

  // Beacon glow aura
  if (s.mode !== 'gameover') {
    const glowPulse = reduceMotion ? 1 : 0.75 + 0.25 * Math.sin(frameTick * 0.12);
    c.fillStyle = isFever
      ? `rgba(56, 189, 248, ${(0.22 * glowPulse).toFixed(2)})`
      : biome.glow;
    c.globalAlpha = isFever ? 1 : 0.55 * glowPulse;
    c.fillRect(TOWER_X - 24, CRYSTAL_Y - 18, 48, 36);
    c.fillRect(TOWER_X - 14, CRYSTAL_Y - 24, 28, 48);
    c.globalAlpha = 1;
  }

  // Tower shaft
  c.fillStyle = biome.towerShaft;
  c.fillRect(TOWER_X - 18, 84, 36, 42);
  c.fillStyle = biome.towerShaftHi;
  c.fillRect(TOWER_X - 14, 86, 10, 36);

  // Magma basalt lava cracks on shaft
  if (biome.id === 'magma') {
    c.fillStyle = '#f97316';
    c.fillRect(TOWER_X + 6, 90, 2, 12);
    c.fillRect(TOWER_X + 8, 98, 4, 2);
    c.fillRect(TOWER_X - 10, 102, 3, 8);
  }

  // Trim & supports
  c.fillStyle = biome.towerTrim;
  c.fillRect(TOWER_X - 20, 82, 40, 5);
  c.fillRect(TOWER_X - 16, 68, 4, 16);
  c.fillRect(TOWER_X + 12, 68, 4, 16);

  // Pointed pixel roof
  c.fillStyle = biome.towerRoof[0];
  c.fillRect(TOWER_X - 22, 64, 44, 5);
  c.fillStyle = biome.towerRoof[1];
  c.fillRect(TOWER_X - 16, 59, 32, 5);
  c.fillStyle = biome.towerRoof[2];
  c.fillRect(TOWER_X - 8, 54, 16, 5);

  // Biome-specific roof flourishes
  if (biome.id === 'frost') {
    // Hanging icicles under roof eaves
    c.fillStyle = '#bae6fd';
    c.fillRect(TOWER_X - 20, 69, 2, 5);
    c.fillRect(TOWER_X + 18, 69, 2, 6);
    c.fillRect(TOWER_X - 12, 69, 2, 3);
  } else if (biome.id === 'sky') {
    // Gold finial spire
    c.fillStyle = '#fde047';
    c.fillRect(TOWER_X - 2, 46, 4, 8);
    c.fillRect(TOWER_X - 4, 50, 8, 2);
  } else if (biome.id === 'cosmic') {
    // Floating crystal spire bobbing above roof
    const bob = reduceMotion ? 0 : Math.round(Math.sin(frameTick * 0.08) * 2);
    c.fillStyle = '#e879f9';
    c.fillRect(TOWER_X - 3, 42 + bob, 6, 8);
    c.fillStyle = '#67e8f9';
    c.fillRect(TOWER_X - 1, 39 + bob, 2, 14);
  }

  // Glowing crystal inside watchtower
  c.fillStyle = beaconColor;
  c.fillRect(TOWER_X - 5, CRYSTAL_Y - 4, 10, 10);
  c.fillStyle = '#fffbeb';
  c.fillRect(TOWER_X - 2, CRYSTAL_Y - 2, 4, 4);

  // Lantern window on shaft
  c.fillStyle = s.mode === 'gameover' ? '#1e293b' : biome.accentHi;
  c.fillRect(TOWER_X - 4, 96, 8, 10);

  // 6. Castle Wall (biome masonry + parapet + battlements)
  c.fillStyle = biome.wallBody;
  c.fillRect(0, WALL_Y + 8, LOGICAL_W, LOGICAL_H - WALL_Y - 8);

  // Brick pattern
  c.fillStyle = biome.wallBrick;
  for (let row = 0; row < 4; row++) {
    const by = WALL_Y + 11 + row * 10;
    const offset = row % 2 === 0 ? 0 : 12;
    for (let bx = -12 + offset; bx < LOGICAL_W; bx += 26) {
      c.fillRect(bx, by, 22, 7);
    }
  }

  // Molten lava mortar glow for magma biome
  if (biome.id === 'magma') {
    c.fillStyle = 'rgba(249, 115, 22, 0.55)';
    c.fillRect(28, WALL_Y + 20, 14, 2);
    c.fillRect(112, WALL_Y + 30, 18, 2);
    c.fillRect(224, WALL_Y + 22, 16, 2);
  }

  // Parapet beam across top of wall
  c.fillStyle = biome.wallParapet;
  c.fillRect(0, WALL_Y + 2, LOGICAL_W, 8);
  c.fillStyle = biome.wallParapetHi;
  c.fillRect(0, WALL_Y + 2, LOGICAL_W, 3);

  // Battlements (crenellations)
  for (let mx = 4; mx < LOGICAL_W; mx += 22) {
    c.fillStyle = biome.battlement;
    c.fillRect(mx, WALL_Y - 5, 13, 8);
    c.fillStyle = biome.battlementHi;
    c.fillRect(mx, WALL_Y - 5, 13, 2);
  }

  // Wall torches (left & right)
  const torchXs = [64, 256];
  for (const tx of torchXs) {
    c.fillStyle = biome.towerTrim;
    c.fillRect(tx - 2, WALL_Y - 6, 4, 12);
    if (s.mode !== 'gameover') {
      const flicker = reduceMotion ? 0 : (frameTick >> 2) % 2;
      c.fillStyle = biome.torchPrimary;
      c.fillRect(tx - 3, WALL_Y - 11 - flicker, 6, 6);
      c.fillStyle = biome.torchCore;
      c.fillRect(tx - 2, WALL_Y - 9 - flicker, 4, 3);
    }
  }

  // 6b. Cyan Aegis Shield dome around tower when shieldActive
  if (s.shieldActive && s.mode !== 'gameover') {
    drawAegisShieldDome(c, frameTick, reduceMotion);
  }

  // 7. Descending meteor / boss threat (playing mode)
  if (s.mode === 'playing') {
    drawFallingThreat(c, s, frameTick, reduceMotion);
  }

  // 8. Laser energy beam on hit
  if (fx.beam && fx.beam.life > 0) {
    const b = fx.beam;
    const alpha = b.life / b.maxLife;
    c.strokeStyle = b.color;
    c.globalAlpha = Math.max(0.2, alpha);
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(b.fromX, b.fromY);
    c.lineTo(b.toX, b.toY);
    c.stroke();

    c.strokeStyle = '#ffffff';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(b.fromX, b.fromY);
    c.lineTo(b.toX, b.toY);
    c.stroke();
    c.globalAlpha = 1;
    b.life -= 1;
  }

  // 9. Pixel explosion particles
  if (fx.particles.length > 0) {
    const nextParticles: PixelParticle[] = [];
    for (const p of fx.particles) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.06;
      p.life -= 1;
      if (p.life > 0) {
        c.fillStyle = p.color;
        c.globalAlpha = Math.max(0.25, p.life / p.maxLife);
        c.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
        nextParticles.push(p);
      }
    }
    c.globalAlpha = 1;
    fx.particles = nextParticles;
  }

  // 9b. Foreground ambient particles (skipped when reduceMotion)
  if (!reduceMotion && biome.ambientKind !== 'clouds') {
    drawAmbientParticles(c, biome, frameTick);
  }

  // 10. Crimson damage flash overlay
  if (fx.flash > 0) {
    const alpha = (fx.flash / 18) * 0.36;
    c.fillStyle = `rgba(225, 29, 72, ${alpha.toFixed(2)})`;
    c.fillRect(-6, -6, LOGICAL_W + 12, LOGICAL_H + 12);
    fx.flash -= 1;
  }

  c.restore();
}

export const SurvivalTowerCanvas: React.FC<SurvivalTowerCanvasProps> = ({
  mode,
  wave,
  hearts,
  maxHearts = 3,
  combo,
  dangerProgress = 0,
  targetBadge,
  hitSeq = 0,
  damageSeq = 0,
  reduceMotion: reduceMotionProp,
  className = '',
  biomeId,
  isBossFloor = false,
  bossShields = 0,
  bossMaxShields = 0,
  shieldActive = false,
  freezeActive = false,
  hideOverlayBadges = false,
}) => {
  const reduceMotion = reduceMotionProp ?? readDomGraphicsSetting().reduceMotion;
  const biome = biomeId ? TOWER_BIOMES[biomeId] : getTowerBiomeForWave(wave);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<RenderState>({
    mode,
    wave,
    hearts,
    maxHearts,
    combo,
    dangerProgress,
    biome,
    isBossFloor,
    bossShields,
    bossMaxShields,
    shieldActive,
    freezeActive,
  });

  const fxRef = useRef<EffectRefs>({
    particles: [],
    beam: null,
    shake: 0,
    flash: 0,
  });

  const prevHitSeqRef = useRef(hitSeq);
  const prevDamageSeqRef = useRef(damageSeq);

  // Sync latest props into ref (and re-render static frame if reduceMotion is enabled)
  useEffect(() => {
    stateRef.current = {
      mode,
      wave,
      hearts,
      maxHearts,
      combo,
      dangerProgress,
      biome,
      isBossFloor,
      bossShields,
      bossMaxShields,
      shieldActive,
      freezeActive,
    };

    if (reduceMotion) {
      const canvas = canvasRef.current;
      if (!canvas) return;
      let ctx: CanvasRenderingContext2D | null = null;
      try {
        ctx = canvas.getContext('2d');
      } catch {
        ctx = null;
      }
      if (ctx) {
        drawTowerScene(ctx, 0, stateRef.current, fxRef.current, true);
      }
    }
  }, [
    mode,
    wave,
    hearts,
    maxHearts,
    combo,
    dangerProgress,
    biome,
    isBossFloor,
    bossShields,
    bossMaxShields,
    shieldActive,
    freezeActive,
    reduceMotion,
  ]);

  // Trigger laser beam + pixel explosion when hitSeq increments
  useEffect(() => {
    if (hitSeq <= prevHitSeqRef.current) {
      prevHitSeqRef.current = hitSeq;
      return;
    }
    prevHitSeqRef.current = hitSeq;

    const current = stateRef.current;
    const progress = Math.max(0.12, Math.min(0.88, current.dangerProgress || 0.38));
    const targetX = 160 + Math.sin(hitSeq * 2.1) * 64;
    const targetY = 20 + progress * (WALL_Y - 36);
    const beamColor =
      current.combo >= 6
        ? '#38bdf8'
        : current.combo >= 3
        ? current.biome.accentHi
        : current.biome.accent;

    fxRef.current.beam = {
      fromX: TOWER_X,
      fromY: CRYSTAL_Y,
      toX: targetX,
      toY: targetY,
      life: 16,
      maxLife: 16,
      color: beamColor,
    };

    if (!reduceMotion) {
      const palette = current.biome.explosionColors;
      const burst: PixelParticle[] = [];
      for (let i = 0; i < 20; i++) {
        const angle = (Math.PI * 2 * i) / 20 + (i % 3) * 0.14;
        const speed = 0.8 + (i % 4) * 0.55;
        burst.push({
          x: targetX,
          y: targetY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.35,
          life: 20 + (i % 8),
          maxLife: 28,
          color: palette[i % palette.length],
          size: i % 3 === 0 ? 4 : 3,
        });
      }
      fxRef.current.particles = [...fxRef.current.particles.slice(-24), ...burst];
    }
  }, [hitSeq, reduceMotion]);

  // Trigger wall shake & crimson flash when damageSeq increments
  useEffect(() => {
    if (damageSeq <= prevDamageSeqRef.current) {
      prevDamageSeqRef.current = damageSeq;
      return;
    }
    prevDamageSeqRef.current = damageSeq;
    fxRef.current.flash = 18;
    if (!reduceMotion) {
      fxRef.current.shake = 16;
    }
  }, [damageSeq, reduceMotion]);

  // Single steady RAF loop — depends ONLY on [reduceMotion] so dangerProgress never tears down RAF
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

    if (reduceMotion) {
      drawTowerScene(ctx, 0, stateRef.current, fxRef.current, true);
      return;
    }

    let rafId = 0;
    let tick = 0;

    const loop = () => {
      tick += 1;
      if (ctx) {
        drawTowerScene(ctx, tick, stateRef.current, fxRef.current, false);
      }
      rafId = window.requestAnimationFrame(loop);
    };
    rafId = window.requestAnimationFrame(loop);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [reduceMotion]);

  return (
    <div
      data-testid="survival-tower-canvas"
      data-mode={mode}
      data-biome={biome.id}
      data-boss={isBossFloor ? 'true' : 'false'}
      data-reduce-motion={reduceMotion ? 'true' : 'false'}
      className={`relative overflow-hidden rounded-xl border-[3px] border-[#1c1008] bg-[#0b1024] shadow-[inset_0_2px_0_rgba(255,224,178,0.16),0_8px_20px_rgba(0,0,0,0.45)] ${className}`}
    >
      <canvas
        ref={canvasRef}
        width={LOGICAL_W}
        height={LOGICAL_H}
        aria-label={`Khung cảnh Tháp Sinh Tồn Pixel — ${biome.name}`}
        className="block h-36 w-full sm:h-44"
        style={{ imageRendering: 'pixelated' }}
      />

      {/* Crisp HUD overlay badges */}
      {!hideOverlayBadges && (
        <div className="pointer-events-none absolute inset-x-2.5 top-2 flex items-center justify-between gap-2 text-[11px] font-black">
          <span
            className="rounded border-2 border-[#1c1008] px-2 py-0.5 font-mono"
            style={{
              backgroundColor: 'var(--tower-pill-bg, rgba(38, 22, 12, 0.9))',
              color: 'var(--tower-accent-hi, #ffd46b)',
            }}
          >
            {biome.emoji} Tầng {Math.max(1, wave)}
          </span>
          {targetBadge && mode === 'playing' && (
            <span className="rounded border-2 border-[#1c1008] bg-[#1e1b4b]/90 px-2 py-0.5 text-xs text-[#fff3de]">
              {targetBadge}
            </span>
          )}
          <span
            className="rounded border-2 border-[#1c1008] px-2 py-0.5 font-mono text-[#fff3de]"
            style={{
              backgroundColor: 'var(--tower-pill-bg, rgba(38, 22, 12, 0.9))',
            }}
          >
            {combo >= 6 ? '⚡ FEVER x3' : combo >= 3 ? '🔥 COMBO x2' : `❤️ ${hearts}/${maxHearts}`}
          </span>
        </div>
      )}
    </div>
  );
};
