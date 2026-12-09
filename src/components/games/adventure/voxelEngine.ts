/**
 * LexiMap — 2D Isometric Pixel Voxel Renderer (0 WebGL, 100% crisp pixelated Canvas 2D).
 * Painter's-algorithm sorted isometric cubes with 25 material palettes & procedural 3D models.
 */

export interface VoxelMat {
  t: string; // top
  l: string; // left
  r: string; // right
}

export const VOXEL_MATS: Record<string, VoxelMat> = {
  grass: { t: '#4ADE80', l: '#16A34A', r: '#15803D' },
  dirt: { t: '#B45309', l: '#92400E', r: '#78350F' },
  sand: { t: '#FDE68A', l: '#F59E0B', r: '#D97706' },
  water: { t: '#38BDF8', l: '#0284C7', r: '#0369A1' },
  moss: { t: '#2DD4BF', l: '#0D9488', r: '#0F766E' },
  stone: { t: '#CBD5E1', l: '#94A3B8', r: '#64748B' },
  obsidian: { t: '#475569', l: '#1E293B', r: '#0F172A' },
  crystal: { t: '#C084FC', l: '#9333EA', r: '#6B21A8' },
  gold: { t: '#FEF08A', l: '#EAB308', r: '#CA8A04' },
  silver: { t: '#F1F5F9', l: '#94A3B8', r: '#64748B' },
  bronze: { t: '#FDBA74', l: '#EA580C', r: '#C2410C' },
  wood: { t: '#D97706', l: '#92400E', r: '#78350F' },
  fox: { t: '#FB923C', l: '#EA580C', r: '#C2410C' },
  white: { t: '#FFFFFF', l: '#E2E8F0', r: '#CBD5E1' },
  scarf: { t: '#38BDF8', l: '#0284C7', r: '#0369A1' },
  blue: { t: '#60A5FA', l: '#2563EB', r: '#1D4ED8' },
  dragon: { t: '#A855F7', l: '#7E22CE', r: '#581C87' },
  wing: { t: '#FB7185', l: '#E11D48', r: '#9F1239' },
  eyeYel: { t: '#FEF08A', l: '#FACC15', r: '#CA8A04' },
  dark: { t: '#334155', l: '#1E293B', r: '#0F172A' },
  red: { t: '#F87171', l: '#DC2626', r: '#991B1B' },
  emerald: { t: '#34D399', l: '#059669', r: '#047857' },
  owl: { t: '#D6D3D1', l: '#A8A29E', r: '#78716C' },
  cat: { t: '#FDE68A', l: '#FBBF24', r: '#D97706' },
  hardhat: { t: '#FDE047', l: '#EAB308', r: '#CA8A04' },
};

export interface VoxelBlock {
  x: number;
  y: number;
  z: number;
  m: keyof typeof VOXEL_MATS;
}

export function drawIsoCube(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  gx: number,
  gy: number,
  gz: number,
  s: number,
  mat: VoxelMat
) {
  const isoX = ox + (gx - gy) * s;
  const isoY = oy + (gx + gy) * (s * 0.5) - gz * s;
  const hw = s;
  const hh = s * 0.5;

  // Top face
  ctx.fillStyle = mat.t;
  ctx.beginPath();
  ctx.moveTo(isoX, isoY - hh);
  ctx.lineTo(isoX + hw, isoY);
  ctx.lineTo(isoX, isoY + hh);
  ctx.lineTo(isoX - hw, isoY);
  ctx.closePath();
  ctx.fill();

  // Left face
  ctx.fillStyle = mat.l;
  ctx.beginPath();
  ctx.moveTo(isoX - hw, isoY);
  ctx.lineTo(isoX, isoY + hh);
  ctx.lineTo(isoX, isoY + hh + s);
  ctx.lineTo(isoX - hw, isoY + s);
  ctx.closePath();
  ctx.fill();

  // Right face
  ctx.fillStyle = mat.r;
  ctx.beginPath();
  ctx.moveTo(isoX + hw, isoY);
  ctx.lineTo(isoX, isoY + hh);
  ctx.lineTo(isoX, isoY + hh + s);
  ctx.lineTo(isoX + hw, isoY + s);
  ctx.closePath();
  ctx.fill();
}

export function renderVoxels(
  ctx: CanvasRenderingContext2D,
  blocks: readonly VoxelBlock[],
  ox: number,
  oy: number,
  s: number
) {
  const sorted = [...blocks].sort((a, b) => a.x + a.y - (b.x + b.y) || a.z - b.z);
  for (const b of sorted) {
    drawIsoCube(ctx, ox, oy, b.x, b.y, b.z, s, VOXEL_MATS[b.m] ?? VOXEL_MATS.stone);
  }
}

export function buildFox(): VoxelBlock[] {
  return [
    // Legs
    { x: -1, y: 0, z: 0, m: 'dark' },
    { x: 1, y: 0, z: 0, m: 'dark' },
    // Body + Scarf
    { x: -1, y: 0, z: 1, m: 'fox' },
    { x: 0, y: 0, z: 1, m: 'white' },
    { x: 1, y: 0, z: 1, m: 'fox' },
    { x: -1, y: 0, z: 2, m: 'scarf' },
    { x: 0, y: 0, z: 2, m: 'scarf' },
    { x: 1, y: 0, z: 2, m: 'scarf' },
    // Tail
    { x: -2, y: -1, z: 1, m: 'fox' },
    { x: -2, y: -1, z: 2, m: 'white' },
    // Head
    { x: -1, y: 0, z: 3, m: 'fox' },
    { x: 0, y: 0, z: 3, m: 'fox' },
    { x: 1, y: 0, z: 3, m: 'fox' },
    { x: 0, y: 1, z: 3, m: 'white' }, // snout
    { x: -1, y: 0, z: 4, m: 'fox' },
    { x: 0, y: 0, z: 4, m: 'fox' },
    { x: 1, y: 0, z: 4, m: 'fox' },
    // Ears
    { x: -1, y: 0, z: 5, m: 'dark' },
    { x: 1, y: 0, z: 5, m: 'dark' },
  ];
}

export function buildDragon(): VoxelBlock[] {
  return [
    // Claws
    { x: -1, y: 0, z: 0, m: 'dark' },
    { x: 1, y: 0, z: 0, m: 'dark' },
    // Body
    { x: -1, y: 0, z: 1, m: 'dragon' },
    { x: 0, y: 0, z: 1, m: 'obsidian' },
    { x: 1, y: 0, z: 1, m: 'dragon' },
    { x: -1, y: 0, z: 2, m: 'dragon' },
    { x: 0, y: 0, z: 2, m: 'dragon' },
    { x: 1, y: 0, z: 2, m: 'dragon' },
    // Crimson Wings
    { x: -2, y: -1, z: 2, m: 'wing' },
    { x: -3, y: -1, z: 3, m: 'wing' },
    { x: 2, y: -1, z: 2, m: 'wing' },
    { x: 3, y: -1, z: 3, m: 'wing' },
    // Head + Glowing Eyes
    { x: -1, y: 0, z: 3, m: 'dragon' },
    { x: 0, y: 0, z: 3, m: 'dragon' },
    { x: 1, y: 0, z: 3, m: 'dragon' },
    { x: 0, y: 1, z: 3, m: 'eyeYel' },
    { x: -1, y: 1, z: 3, m: 'eyeYel' },
    // Gold Horns
    { x: -1, y: 0, z: 4, m: 'gold' },
    { x: 1, y: 0, z: 4, m: 'gold' },
  ];
}

export function buildChest(open = false): VoxelBlock[] {
  const base: VoxelBlock[] = [
    { x: -1, y: 0, z: 0, m: 'wood' },
    { x: 0, y: 0, z: 0, m: 'gold' },
    { x: 1, y: 0, z: 0, m: 'wood' },
    { x: -1, y: 0, z: 1, m: 'wood' },
    { x: 0, y: 0, z: 1, m: 'gold' },
    { x: 1, y: 0, z: 1, m: 'wood' },
  ];
  if (open) {
    base.push(
      { x: 0, y: 0, z: 2, m: 'gold' },
      { x: -1, y: -1, z: 2, m: 'wood' },
      { x: 0, y: -1, z: 2, m: 'wood' },
      { x: 1, y: -1, z: 2, m: 'wood' }
    );
  } else {
    base.push(
      { x: -1, y: 0, z: 2, m: 'wood' },
      { x: 0, y: 0, z: 2, m: 'wood' },
      { x: 1, y: 0, z: 2, m: 'wood' }
    );
  }
  return base;
}

export function buildCat(): VoxelBlock[] {
  return [
    { x: -1, y: 0, z: 0, m: 'cat' },
    { x: 1, y: 0, z: 0, m: 'cat' },
    { x: -1, y: 0, z: 1, m: 'cat' },
    { x: 0, y: 0, z: 1, m: 'white' },
    { x: 1, y: 0, z: 1, m: 'cat' },
    { x: -1, y: 0, z: 2, m: 'cat' },
    { x: 0, y: 0, z: 2, m: 'cat' },
    { x: 1, y: 0, z: 2, m: 'cat' },
    // Gold Crown
    { x: -1, y: 0, z: 3, m: 'gold' },
    { x: 0, y: 0, z: 3, m: 'gold' },
    { x: 1, y: 0, z: 3, m: 'gold' },
  ];
}

export function buildOwl(): VoxelBlock[] {
  return [
    { x: -1, y: 0, z: 0, m: 'wood' },
    { x: 1, y: 0, z: 0, m: 'wood' },
    { x: -1, y: 0, z: 1, m: 'owl' },
    { x: 0, y: 0, z: 1, m: 'white' },
    { x: 1, y: 0, z: 1, m: 'owl' },
    { x: -1, y: 0, z: 2, m: 'owl' },
    { x: 0, y: 0, z: 2, m: 'eyeYel' },
    { x: 1, y: 0, z: 2, m: 'owl' },
    { x: -1, y: 0, z: 3, m: 'owl' },
    { x: 1, y: 0, z: 3, m: 'owl' },
  ];
}

export type VoxelSpriteKind = 'fox' | 'dragon' | 'chest' | 'chest-open' | 'cat' | 'owl';

export function buildVoxelSprite(kind: VoxelSpriteKind): VoxelBlock[] {
  switch (kind) {
    case 'dragon':
      return buildDragon();
    case 'chest':
      return buildChest(false);
    case 'chest-open':
      return buildChest(true);
    case 'cat':
      return buildCat();
    case 'owl':
      return buildOwl();
    default:
      return buildFox();
  }
}

export type BiomeTheme = 'dawn' | 'mist' | 'storm';

/** Vẽ quần đảo 3D Isometric Pixel Voxel cho bản đồ phiêu lưu */
export function drawWorldMapCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  biome: BiomeTheme,
  t: number
) {
  ctx.clearRect(0, 0, w, h);

  const topMat = biome === 'dawn' ? 'grass' : biome === 'mist' ? 'moss' : 'obsidian';
  const baseMat = biome === 'dawn' ? 'dirt' : biome === 'mist' ? 'stone' : 'dark';
  const accentMat = biome === 'dawn' ? 'sand' : biome === 'mist' ? 'water' : 'crystal';

  // 3 cụm đảo nổi isometric xếp bậc thang dọc theo 8 node
  const islands: { ox: number; oy: number; rx: number; ry: number; s: number }[] = [
    { ox: w * 0.28, oy: h * 0.25, rx: 3, ry: 2, s: 18 },
    { ox: w * 0.62, oy: h * 0.50, rx: 3, ry: 3, s: 19 },
    { ox: w * 0.36, oy: h * 0.77, rx: 4, ry: 2, s: 19 },
  ];

  for (let idx = 0; idx < islands.length; idx++) {
    const isl = islands[idx];
    const bob = Math.sin(t * 1.4 + idx * 1.9) * 3.5;
    const blocks: VoxelBlock[] = [];
    for (let gx = -isl.rx; gx <= isl.rx; gx++) {
      for (let gy = -isl.ry; gy <= isl.ry; gy++) {
        if (Math.abs(gx) === isl.rx && Math.abs(gy) === isl.ry) continue;
        blocks.push({ x: gx, y: gy, z: 0, m: baseMat });
        const isEdge = Math.abs(gx) === isl.rx || Math.abs(gy) === isl.ry;
        blocks.push({ x: gx, y: gy, z: 1, m: isEdge && (gx + gy) % 2 === 0 ? accentMat : topMat });
      }
    }
    // Trang trí tinh thể / cây nhỏ trên mép đảo
    blocks.push({ x: -isl.rx + 1, y: -isl.ry + 1, z: 2, m: biome === 'storm' ? 'crystal' : 'emerald' });
    if (idx === 2) {
      blocks.push({ x: isl.rx - 1, y: 0, z: 2, m: 'gold' });
    }
    renderVoxels(ctx, blocks, isl.ox, isl.oy + bob, isl.s);
  }

  // Đá bậc thang nổi nối giữa 3 đảo
  const stones = [
    { x: w * 0.44, y: h * 0.36 },
    { x: w * 0.51, y: h * 0.41 },
    { x: w * 0.50, y: h * 0.63 },
    { x: w * 0.43, y: h * 0.69 },
  ];
  stones.forEach((st, i) => {
    const bob = Math.sin(t * 2 + i) * 3;
    drawIsoCube(ctx, st.x, st.y + bob, 0, 0, 0, 11, VOXEL_MATS[accentMat]);
  });

  // Đom đóm pixel lấp lánh
  for (let i = 0; i < 14; i++) {
    const fx = ((i * 73 + t * 18) % (w - 40)) + 20;
    const fy = ((i * 47 + Math.sin(t * 1.5 + i) * 24 + h) % (h - 40)) + 20;
    const alpha = 0.35 + 0.55 * Math.abs(Math.sin(t * 2.2 + i));
    ctx.fillStyle = biome === 'storm' ? `rgba(192,132,252,${alpha})` : `rgba(253,224,71,${alpha})`;
    ctx.fillRect(Math.round(fx), Math.round(fy), 4, 4);
  }
}
