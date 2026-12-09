'use client';

import React, { useEffect, useRef } from 'react';
import { readDomGraphicsSetting } from '@/lib/core/graphicsQuality';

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

const EXPLOSION_COLORS = ['#ffd46b', '#f59e0b', '#38bdf8', '#fff3de', '#fb7185'];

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
}) => {
  const reduceMotion = reduceMotionProp ?? readDomGraphicsSetting().reduceMotion;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({
    mode,
    wave,
    hearts,
    maxHearts,
    combo,
    dangerProgress,
  });

  useEffect(() => {
    stateRef.current = {
      mode,
      wave,
      hearts,
      maxHearts,
      combo,
      dangerProgress,
    };
  }, [mode, wave, hearts, maxHearts, combo, dangerProgress]);

  const particlesRef = useRef<PixelParticle[]>([]);
  const beamRef = useRef<BeamEffect | null>(null);
  const shakeRef = useRef(0);
  const flashRef = useRef(0);
  const prevHitSeqRef = useRef(hitSeq);
  const prevDamageSeqRef = useRef(damageSeq);

  // Trigger laser beam + pixel explosion when hitSeq increments
  useEffect(() => {
    if (hitSeq <= prevHitSeqRef.current) {
      prevHitSeqRef.current = hitSeq;
      return;
    }
    prevHitSeqRef.current = hitSeq;

    const progress = Math.max(0.12, Math.min(0.88, stateRef.current.dangerProgress || 0.38));
    const targetX = 160 + Math.sin(hitSeq * 2.1) * 64;
    const targetY = 20 + progress * (WALL_Y - 36);
    const beamColor = stateRef.current.combo >= 6 ? '#38bdf8' : stateRef.current.combo >= 3 ? '#ffd46b' : '#f59e0b';

    beamRef.current = {
      fromX: TOWER_X,
      fromY: CRYSTAL_Y,
      toX: targetX,
      toY: targetY,
      life: 16,
      maxLife: 16,
      color: beamColor,
    };

    if (!reduceMotion) {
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
          color: EXPLOSION_COLORS[i % EXPLOSION_COLORS.length],
          size: i % 3 === 0 ? 4 : 3,
        });
      }
      particlesRef.current = [...particlesRef.current.slice(-24), ...burst];
    }
  }, [hitSeq, reduceMotion]);

  // Trigger wall shake & crimson flash when damageSeq increments
  useEffect(() => {
    if (damageSeq <= prevDamageSeqRef.current) {
      prevDamageSeqRef.current = damageSeq;
      return;
    }
    prevDamageSeqRef.current = damageSeq;
    flashRef.current = 18;
    if (!reduceMotion) {
      shakeRef.current = 16;
    }
  }, [damageSeq, reduceMotion]);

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

    let rafId = 0;
    let tick = 0;

    const drawFrame = (c: CanvasRenderingContext2D, frameTick: number) => {
      const s = stateRef.current;
      c.imageSmoothingEnabled = false;

      // Subtle shake offset on damage
      let ox = 0;
      let oy = 0;
      if (!reduceMotion && shakeRef.current > 0) {
        const mag = Math.ceil((shakeRef.current / 16) * 4);
        ox = Math.round(Math.sin(frameTick * 1.9) * mag);
        oy = Math.round(Math.cos(frameTick * 2.3) * (mag * 0.6));
        shakeRef.current -= 1;
      }

      c.save();
      c.clearRect(0, 0, LOGICAL_W, LOGICAL_H);
      c.translate(ox, oy);

      // 1. Night sky bands (pixel-stepped twilight)
      c.fillStyle = '#090e21';
      c.fillRect(-6, -6, LOGICAL_W + 12, 42);
      c.fillStyle = '#111834';
      c.fillRect(-6, 36, LOGICAL_W + 12, 38);
      c.fillStyle = '#1a2142';
      c.fillRect(-6, 74, LOGICAL_W + 12, 42);
      c.fillStyle = '#241e35';
      c.fillRect(-6, 114, LOGICAL_W + 12, 54);

      // 2. Twinkling pixel stars
      for (const star of STARS) {
        const pulse = reduceMotion ? 1 : 0.45 + 0.55 * Math.sin(frameTick * 0.06 + star.phase);
        c.fillStyle = pulse > 0.72 ? '#fff6d6' : '#94a3b8';
        const sz = star.big ? 3 : 2;
        c.fillRect(star.x, star.y, sz, sz);
      }

      // 3. Crescent moon
      c.fillStyle = '#fde68a';
      c.fillRect(268, 16, 14, 14);
      c.fillStyle = '#090e21';
      c.fillRect(273, 14, 11, 11);

      // 4. Distant mountain ridge silhouette
      c.fillStyle = '#141930';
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
      }

      // 5. Watchtower (central stone + timber tower)
      const isFever = s.combo >= 6;
      const isWarm = s.combo >= 3;
      const beaconColor =
        s.mode === 'gameover'
          ? '#64748b'
          : isFever
          ? '#38bdf8'
          : isWarm
          ? '#ffd46b'
          : '#f59e0b';

      // Beacon glow aura
      if (s.mode !== 'gameover') {
        const glowPulse = reduceMotion ? 1 : 0.75 + 0.25 * Math.sin(frameTick * 0.12);
        c.fillStyle = isFever
          ? `rgba(56, 189, 248, ${(0.22 * glowPulse).toFixed(2)})`
          : `rgba(255, 212, 107, ${(0.2 * glowPulse).toFixed(2)})`;
        c.fillRect(TOWER_X - 24, CRYSTAL_Y - 18, 48, 36);
        c.fillRect(TOWER_X - 14, CRYSTAL_Y - 24, 28, 48);
      }

      // Tower stone shaft
      c.fillStyle = '#3b4256';
      c.fillRect(TOWER_X - 18, 84, 36, 42);
      c.fillStyle = '#4e5872';
      c.fillRect(TOWER_X - 14, 86, 10, 36);
      // Timber supports
      c.fillStyle = '#5c3a24';
      c.fillRect(TOWER_X - 20, 82, 40, 5);
      c.fillRect(TOWER_X - 16, 68, 4, 16);
      c.fillRect(TOWER_X + 12, 68, 4, 16);
      // Pointed pixel roof
      c.fillStyle = '#7c2d12';
      c.fillRect(TOWER_X - 22, 64, 44, 5);
      c.fillStyle = '#9a3412';
      c.fillRect(TOWER_X - 16, 59, 32, 5);
      c.fillStyle = '#b45309';
      c.fillRect(TOWER_X - 8, 54, 16, 5);

      // Glowing crystal inside watchtower
      c.fillStyle = beaconColor;
      c.fillRect(TOWER_X - 5, CRYSTAL_Y - 4, 10, 10);
      c.fillStyle = '#fffbeb';
      c.fillRect(TOWER_X - 2, CRYSTAL_Y - 2, 4, 4);

      // Lantern window on shaft
      c.fillStyle = s.mode === 'gameover' ? '#1e293b' : '#fde68a';
      c.fillRect(TOWER_X - 4, 96, 8, 10);

      // 6. Castle Wall (stone base + wooden parapet)
      // Stone wall body
      c.fillStyle = '#374151';
      c.fillRect(0, WALL_Y + 8, LOGICAL_W, LOGICAL_H - WALL_Y - 8);

      // Stone brick pattern
      c.fillStyle = '#4b5563';
      for (let row = 0; row < 4; row++) {
        const by = WALL_Y + 11 + row * 10;
        const offset = row % 2 === 0 ? 0 : 12;
        for (let bx = -12 + offset; bx < LOGICAL_W; bx += 26) {
          c.fillRect(bx, by, 22, 7);
        }
      }

      // Wooden parapet beam across top of wall
      c.fillStyle = '#5c3a24';
      c.fillRect(0, WALL_Y + 2, LOGICAL_W, 8);
      c.fillStyle = '#7c4f31';
      c.fillRect(0, WALL_Y + 2, LOGICAL_W, 3);

      // Battlements (crenellations)
      for (let mx = 4; mx < LOGICAL_W; mx += 22) {
        c.fillStyle = '#4b5563';
        c.fillRect(mx, WALL_Y - 5, 13, 8);
        c.fillStyle = '#64748b';
        c.fillRect(mx, WALL_Y - 5, 13, 2);
      }

      // Wall torches (left & right)
      const torchXs = [64, 256];
      for (const tx of torchXs) {
        c.fillStyle = '#4f311d';
        c.fillRect(tx - 2, WALL_Y - 6, 4, 12);
        if (s.mode !== 'gameover') {
          const flicker = reduceMotion ? 0 : (frameTick >> 2) % 2;
          c.fillStyle = '#f97316';
          c.fillRect(tx - 3, WALL_Y - 11 - flicker, 6, 6);
          c.fillStyle = '#fde047';
          c.fillRect(tx - 2, WALL_Y - 9 - flicker, 4, 3);
        }
      }

      // 7. Descending meteor / word-slime threat (playing mode)
      if (s.mode === 'playing') {
        const clamped = Math.max(0, Math.min(1, s.dangerProgress));
        const mx = 160 + Math.sin(s.wave * 1.7) * 58;
        const my = 16 + clamped * (WALL_Y - 28);
        const urgent = clamped > 0.72;

        // Fiery pixel tail
        c.fillStyle = urgent ? '#f43f5e' : '#f97316';
        c.fillRect(Math.round(mx - 4), Math.round(my - 14), 8, 8);
        c.fillStyle = '#fde047';
        c.fillRect(Math.round(mx - 2), Math.round(my - 10), 4, 5);

        // Meteor core
        c.fillStyle = urgent ? '#9f1239' : '#4c1d95';
        c.fillRect(Math.round(mx - 9), Math.round(my - 6), 18, 12);
        c.fillStyle = urgent ? '#fb7185' : '#a855f7';
        c.fillRect(Math.round(mx - 7), Math.round(my - 4), 14, 8);
        // Cute pixel eyes on threat
        c.fillStyle = '#fffbeb';
        c.fillRect(Math.round(mx - 4), Math.round(my - 1), 3, 3);
        c.fillRect(Math.round(mx + 2), Math.round(my - 1), 3, 3);
      }

      // 8. Laser energy beam on hit
      if (beamRef.current && beamRef.current.life > 0) {
        const b = beamRef.current;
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
      if (particlesRef.current.length > 0) {
        const nextParticles: PixelParticle[] = [];
        for (const p of particlesRef.current) {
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
        particlesRef.current = nextParticles;
      }

      // 10. Crimson damage flash overlay
      if (flashRef.current > 0) {
        const alpha = (flashRef.current / 18) * 0.36;
        c.fillStyle = `rgba(225, 29, 72, ${alpha.toFixed(2)})`;
        c.fillRect(-6, -6, LOGICAL_W + 12, LOGICAL_H + 12);
        flashRef.current -= 1;
      }

      c.restore();
    };

    if (reduceMotion) {
      drawFrame(ctx, 0);
      return;
    }

    const loop = () => {
      tick += 1;
      if (ctx) drawFrame(ctx, tick);
      rafId = window.requestAnimationFrame(loop);
    };
    rafId = window.requestAnimationFrame(loop);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [reduceMotion, mode, wave, hearts, combo, dangerProgress, hitSeq, damageSeq]);

  return (
    <div
      data-testid="survival-tower-canvas"
      data-mode={mode}
      data-reduce-motion={reduceMotion ? 'true' : 'false'}
      className={`relative overflow-hidden rounded-xl border-[3px] border-[#1c1008] bg-[#0b1024] shadow-[inset_0_2px_0_rgba(255,224,178,0.16),0_8px_20px_rgba(0,0,0,0.45)] ${className}`}
    >
      <canvas
        ref={canvasRef}
        width={LOGICAL_W}
        height={LOGICAL_H}
        aria-label="Khung cảnh Tháp Sinh Tồn Pixel ban đêm"
        className="block h-36 w-full sm:h-44"
        style={{ imageRendering: 'pixelated' }}
      />

      {/* Crisp HUD overlay badges */}
      <div className="pointer-events-none absolute inset-x-2.5 top-2 flex items-center justify-between gap-2 text-[11px] font-black">
        <span className="rounded border-2 border-[#1c1008] bg-[#26160c]/90 px-2 py-0.5 font-mono text-[#ffd46b]">
          🏰 Tầng {Math.max(1, wave)}
        </span>
        {targetBadge && mode === 'playing' && (
          <span className="rounded border-2 border-[#1c1008] bg-[#1e1b4b]/90 px-2 py-0.5 text-xs text-[#fff3de]">
            {targetBadge}
          </span>
        )}
        <span className="rounded border-2 border-[#1c1008] bg-[#26160c]/90 px-2 py-0.5 font-mono text-[#fff3de]">
          {combo >= 6 ? '⚡ FEVER x3' : combo >= 3 ? '🔥 COMBO x2' : `❤️ ${hearts}/${maxHearts}`}
        </span>
      </div>
    </div>
  );
};
