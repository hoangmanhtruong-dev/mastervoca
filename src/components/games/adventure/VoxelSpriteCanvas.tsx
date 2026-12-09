'use client';

import React, { useEffect, useRef } from 'react';
import { buildVoxelSprite, renderVoxels, type VoxelSpriteKind } from './voxelEngine';

interface VoxelSpriteCanvasProps {
  kind: VoxelSpriteKind;
  size?: number;
  className?: string;
}

export const VoxelSpriteCanvas: React.FC<VoxelSpriteCanvasProps> = ({
  kind,
  size = 64,
  className = '',
}) => {
  const ref = useRef<HTMLCanvasElement | null>(null);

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

    const W = (c.width = size);
    const H = (c.height = size);
    ctx.clearRect(0, 0, W, H);
    const blocks = buildVoxelSprite(kind);
    const unit = Math.max(4, Math.floor(size / 11));
    renderVoxels(ctx, blocks, W * 0.5, H * 0.72, unit);
  }, [kind, size]);

  return (
    <canvas
      ref={ref}
      width={size}
      height={size}
      aria-hidden="true"
      className={`block shrink-0 ${className}`}
      style={{ width: size, height: size, imageRendering: 'pixelated' }}
    />
  );
};
