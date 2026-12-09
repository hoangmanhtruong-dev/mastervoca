'use client';

import React, { useEffect, useRef } from 'react';
import { buildDragon, buildFox, drawIsoCube, renderVoxels, VOXEL_MATS } from './voxelEngine';

export interface BattleFxEvent {
  seq: number;
  kind: 'hit' | 'crit' | 'blocked' | 'hurt';
  label: string;
}

interface VoxelBattleDioramaProps {
  shieldOn: boolean;
  fx: BattleFxEvent | null;
  className?: string;
}

/**
 * Sân khấu Đấu trường 3D Pixel Voxel (Canvas 2D, 0 WebGL):
 * Cáo Voxel (trái) đối đầu Rồng Ngữ Pháp (phải), có cầu lửa/sét, mảnh vỡ và chữ sát thương bay.
 */
export const VoxelBattleDiorama: React.FC<VoxelBattleDioramaProps> = ({
  shieldOn,
  fx,
  className = '',
}) => {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const fxStateRef = useRef<{ kind: BattleFxEvent['kind']; label: string; age: number } | null>(null);

  useEffect(() => {
    if (fx) {
      fxStateRef.current = { kind: fx.kind, label: fx.label, age: 0 };
    }
  }, [fx]);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) return;
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = c.getContext('2d');
    } catch {
      return;
    }
    if (!ctx) return;

    const W = (c.width = 840);
    const H = (c.height = 220);
    const foxBlocks = buildFox();
    const dragonBlocks = buildDragon();

    let raf = 0;
    let last = performance.now();
    let t = 0;

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      t += dt;

      ctx!.clearRect(0, 0, W, H);
      // Bầu trời đấu trường
      const grad = ctx!.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, '#0f172a');
      grad.addColorStop(0.6, '#1e1b4b');
      grad.addColorStop(1, '#312e81');
      ctx!.fillStyle = grad;
      ctx!.fillRect(0, 0, W, H);

      // Sao nền
      for (let i = 0; i < 20; i++) {
        const sx = (i * 47 + 19) % W;
        const sy = (i * 29 + 13) % (H * 0.55);
        ctx!.fillStyle = `rgba(255,255,255,${0.3 + 0.5 * Math.abs(Math.sin(t * 2 + i))})`;
        ctx!.fillRect(sx, sy, 3, 3);
      }

      // Bệ cỏ của Cáo (trái)
      const foxX = 210;
      const foxY = 160 + Math.sin(t * 2.2) * 3;
      for (let gx = -2; gx <= 2; gx++) {
        for (let gy = -1; gy <= 1; gy++) {
          drawIsoCube(ctx!, foxX, foxY + 18, gx, gy, 0, 14, VOXEL_MATS.dirt);
          drawIsoCube(ctx!, foxX, foxY + 18, gx, gy, 1, 14, VOXEL_MATS.grass);
        }
      }
      renderVoxels(ctx!, foxBlocks, foxX, foxY - 6, 10);

      // Vòng khiên bảo vệ xanh ngọc nếu bật
      if (shieldOn) {
        ctx!.save();
        ctx!.strokeStyle = 'rgba(52, 211, 153, 0.85)';
        ctx!.lineWidth = 4;
        ctx!.beginPath();
        ctx!.ellipse(foxX, foxY - 22, 48, 56, 0, 0, Math.PI * 2);
        ctx!.stroke();
        ctx!.restore();
      }

      // Bệ hắc diện thạch của Rồng Boss (phải)
      const curFx = fxStateRef.current;
      const bossShake = curFx && (curFx.kind === 'hit' || curFx.kind === 'crit') && curFx.age < 0.35 ? Math.sin(curFx.age * 70) * 8 : 0;
      const dragX = 630 + bossShake;
      const dragY = 156 + Math.sin(t * 1.9 + 1.2) * 4;
      for (let gx = -2; gx <= 2; gx++) {
        for (let gy = -1; gy <= 1; gy++) {
          drawIsoCube(ctx!, dragX, dragY + 18, gx, gy, 0, 14, VOXEL_MATS.dark);
          drawIsoCube(ctx!, dragX, dragY + 18, gx, gy, 1, 14, VOXEL_MATS.obsidian);
        }
      }
      renderVoxels(ctx!, dragonBlocks, dragX, dragY - 8, 11);

      // Hiệu ứng đòn đánh & chữ damage bay
      if (curFx) {
        curFx.age += dt;
        const p = Math.min(1, curFx.age / 0.85);
        if (curFx.kind === 'hit' || curFx.kind === 'crit') {
          if (p < 0.45) {
            const bx = foxX + (dragX - foxX) * (p / 0.45);
            const by = foxY - 35 - Math.sin((p / 0.45) * Math.PI) * 32;
            ctx!.fillStyle = curFx.kind === 'crit' ? '#fde047' : '#38bdf8';
            ctx!.fillRect(bx - 10, by - 10, 20, 20);
          }
          ctx!.save();
          ctx!.globalAlpha = Math.max(0, 1 - p);
          ctx!.font = '900 28px system-ui, sans-serif';
          ctx!.textAlign = 'center';
          ctx!.fillStyle = curFx.kind === 'crit' ? '#fde047' : '#34d399';
          ctx!.fillText(curFx.label, dragX, dragY - 72 - p * 36);
          ctx!.restore();
        } else {
          ctx!.save();
          ctx!.globalAlpha = Math.max(0, 1 - p);
          ctx!.font = '900 26px system-ui, sans-serif';
          ctx!.textAlign = 'center';
          ctx!.fillStyle = curFx.kind === 'blocked' ? '#34d399' : '#fb7185';
          ctx!.fillText(curFx.label, foxX, foxY - 72 - p * 34);
          ctx!.restore();
        }
        if (curFx.age >= 0.9) fxStateRef.current = null;
      }

      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [shieldOn]);

  return (
    <canvas
      ref={ref}
      width={840}
      height={220}
      aria-hidden="true"
      className={`block h-[180px] w-full rounded-2xl sm:h-[220px] ${className}`}
      style={{ imageRendering: 'pixelated' }}
    />
  );
};
