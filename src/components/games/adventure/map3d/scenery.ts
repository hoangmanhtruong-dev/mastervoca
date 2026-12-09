/**
 * Scenery & terrain styling for 3D adventure map biomes.
 * Each biome has a distinct terrain shape and a rich set of signature low-poly props.
 * Static geometry is merged with vertex colors for low draw call overhead (<25 per island).
 *
 * Pure factory functions – no DOM access at module level.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { BiomeId, BiomePalette, FloraKind } from '@/lib/games/adventureBiomes';

// ────────────────────────────── Terrain Style ────────────────────────────────
export interface TerrainStyle {
  /** Top disc/slab: radius multiplier, thickness, polygon sides, center dome height (+convex, -concave) */
  topRadius: number;
  topThickness: number;
  topSides: number;
  domeHeight: number;
  /** Cliff base underneath: kind, facet sides, taper fraction, terrace steps */
  cliffKind: 'rock' | 'cloud' | 'ice' | 'crystal' | 'lava' | 'wood';
  cliffSides: number;
  cliffTaper: number;
  terraces: number;
}

export const TERRAIN_STYLES: Record<BiomeId, TerrainStyle> = {
  village: { topRadius: 1.0, topThickness: 0.18, topSides: 16, domeHeight: 0.10, cliffKind: 'rock', cliffSides: 7, cliffTaper: 0.38, terraces: 2 },
  meadow: { topRadius: 1.06, topThickness: 0.13, topSides: 16, domeHeight: 0.04, cliffKind: 'rock', cliffSides: 7, cliffTaper: 0.45, terraces: 2 },
  town: { topRadius: 0.96, topThickness: 0.26, topSides: 8, domeHeight: 0, cliffKind: 'rock', cliffSides: 8, cliffTaper: 0.35, terraces: 3 },
  bay: { topRadius: 1.02, topThickness: 0.11, topSides: 16, domeHeight: 0.02, cliffKind: 'wood', cliffSides: 6, cliffTaper: 0.50, terraces: 1 },
  jade: { topRadius: 0.96, topThickness: 0.22, topSides: 10, domeHeight: 0.06, cliffKind: 'rock', cliffSides: 10, cliffTaper: 0.32, terraces: 3 },
  glowForest: { topRadius: 0.98, topThickness: 0.20, topSides: 12, domeHeight: 0.08, cliffKind: 'wood', cliffSides: 6, cliffTaper: 0.30, terraces: 2 },
  highland: { topRadius: 0.95, topThickness: 0.25, topSides: 7, domeHeight: 0.13, cliffKind: 'rock', cliffSides: 5, cliffTaper: 0.28, terraces: 2 },
  starValley: { topRadius: 1.0, topThickness: 0.20, topSides: 12, domeHeight: -0.06, cliffKind: 'crystal', cliffSides: 6, cliffTaper: 0.25, terraces: 2 },
  volcano: { topRadius: 0.90, topThickness: 0.34, topSides: 10, domeHeight: 0.18, cliffKind: 'lava', cliffSides: 8, cliffTaper: 0.22, terraces: 3 },
  swamp: { topRadius: 1.04, topThickness: 0.12, topSides: 14, domeHeight: -0.03, cliffKind: 'wood', cliffSides: 6, cliffTaper: 0.48, terraces: 1 },
  fogCity: { topRadius: 0.92, topThickness: 0.30, topSides: 6, domeHeight: 0, cliffKind: 'rock', cliffSides: 6, cliffTaper: 0.20, terraces: 3 },
  library: { topRadius: 0.98, topThickness: 0.24, topSides: 12, domeHeight: 0.05, cliffKind: 'rock', cliffSides: 8, cliffTaper: 0.30, terraces: 3 },
  desert: { topRadius: 0.95, topThickness: 0.32, topSides: 6, domeHeight: 0.02, cliffKind: 'rock', cliffSides: 6, cliffTaper: 0.18, terraces: 4 },
  port: { topRadius: 0.94, topThickness: 0.24, topSides: 6, domeHeight: 0, cliffKind: 'wood', cliffSides: 6, cliffTaper: 0.25, terraces: 2 },
  snow: { topRadius: 1.0, topThickness: 0.22, topSides: 14, domeHeight: 0.14, cliffKind: 'ice', cliffSides: 7, cliffTaper: 0.32, terraces: 2 },
  echo: { topRadius: 0.94, topThickness: 0.26, topSides: 8, domeHeight: 0.08, cliffKind: 'crystal', cliffSides: 7, cliffTaper: 0.28, terraces: 2 },
  crystal: { topRadius: 0.90, topThickness: 0.28, topSides: 6, domeHeight: 0.10, cliffKind: 'crystal', cliffSides: 6, cliffTaper: 0.20, terraces: 3 },
  ruins: { topRadius: 0.96, topThickness: 0.24, topSides: 8, domeHeight: 0.03, cliffKind: 'rock', cliffSides: 8, cliffTaper: 0.36, terraces: 3 },
  cloud: { topRadius: 1.05, topThickness: 0.18, topSides: 16, domeHeight: 0.08, cliffKind: 'cloud', cliffSides: 12, cliffTaper: 0.50, terraces: 1 },
  abyss: { topRadius: 0.94, topThickness: 0.28, topSides: 7, domeHeight: 0.04, cliffKind: 'crystal', cliffSides: 7, cliffTaper: 0.24, terraces: 3 },
  summit: { topRadius: 0.88, topThickness: 0.38, topSides: 5, domeHeight: 0.24, cliffKind: 'ice', cliffSides: 5, cliffTaper: 0.15, terraces: 2 },
  timeTemple: { topRadius: 0.96, topThickness: 0.32, topSides: 8, domeHeight: 0.04, cliffKind: 'rock', cliffSides: 8, cliffTaper: 0.28, terraces: 4 },
};

export function terrainStyleFor(id: BiomeId): TerrainStyle {
  return TERRAIN_STYLES[id] ?? TERRAIN_STYLES.village;
}

// ────────────────────────────── Material Cache ───────────────────────────────
const _sceneryMatCache = new Map<string, THREE.Material>();

function getSceneryMat(key: string, factory: () => THREE.Material): THREE.Material {
  let m = _sceneryMatCache.get(key);
  if (!m) {
    m = factory();
    _sceneryMatCache.set(key, m);
  }
  return m;
}

export function disposeSceneryCaches(): void {
  _sceneryMatCache.forEach((m) => m.dispose());
  _sceneryMatCache.clear();
}

// ────────────────────────────── Geometry Helpers ─────────────────────────────
function hexColor(val: string | number): number {
  if (typeof val === 'number') return val;
  return parseInt(val.replace('#', ''), 16);
}

function prepareGeo(geo: THREE.BufferGeometry, color: string | number, dim: number): THREE.BufferGeometry {
  geo.deleteAttribute('uv');
  const count = geo.attributes.position.count;
  const colors = new Float32Array(count * 3);
  const c = new THREE.Color(hexColor(color));
  if (dim !== 1.0) {
    c.multiplyScalar(dim);
  }
  for (let i = 0; i < count; i++) {
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

function makeBox(w: number, h: number, d: number, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx !== 0) g.rotateX(rx);
  if (ry !== 0) g.rotateY(ry);
  if (rz !== 0) g.rotateZ(rz);
  g.translate(x, y, z);
  return g;
}

function makeCylinder(rt: number, rb: number, h: number, seg: number, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg);
  if (rx !== 0) g.rotateX(rx);
  if (ry !== 0) g.rotateY(ry);
  if (rz !== 0) g.rotateZ(rz);
  g.translate(x, y, z);
  return g;
}

function makeCone(r: number, h: number, seg: number, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0): THREE.BufferGeometry {
  const g = new THREE.ConeGeometry(r, h, seg);
  if (rx !== 0) g.rotateX(rx);
  if (ry !== 0) g.rotateY(ry);
  if (rz !== 0) g.rotateZ(rz);
  g.translate(x, y, z);
  return g;
}

function makeSphere(r: number, segW: number, segH: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(r, segW, segH);
  if (sx !== 1 || sy !== 1 || sz !== 1) g.scale(sx, sy, sz);
  g.translate(x, y, z);
  return g;
}

function makeTorus(r: number, tube: number, radSeg: number, tubSeg: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.BufferGeometry {
  const g = new THREE.TorusGeometry(r, tube, radSeg, tubSeg);
  if (rx !== 0) g.rotateX(rx);
  if (ry !== 0) g.rotateY(ry);
  if (rz !== 0) g.rotateZ(rz);
  g.translate(x, y, z);
  return g;
}

function posAt(angle: number, dist: number): { x: number; z: number } {
  return { x: Math.cos(angle) * dist, z: Math.sin(angle) * dist };
}

// ────────────────────────────── Scenery Collector ────────────────────────────
export interface SceneryContext {
  palette: BiomePalette;
  flora: FloraKind[];
  radius: number;
  rng: () => number;
  dim: number;
  locked: boolean;
  done: boolean;
}

export interface SceneryResult {
  group: THREE.Group;
  animate: (t: number) => void;
  dispose: () => void;
}

interface AnimatedPart {
  mesh: THREE.Object3D;
  update: (t: number) => void;
  dispose?: () => void;
}

class SceneryCollector {
  opaqueGeos: THREE.BufferGeometry[] = [];
  glowGeos: THREE.BufferGeometry[] = [];
  animParts: AnimatedPart[] = [];
  group: THREE.Group;
  ctx: SceneryContext;
  style: TerrainStyle;

  constructor(ctx: SceneryContext, style: TerrainStyle) {
    this.ctx = ctx;
    this.style = style;
    this.group = new THREE.Group();
  }

  getSurfaceY(x: number, z: number): number {
    const distSq = (x * x + z * z) / (this.ctx.radius * this.ctx.radius);
    const factor = Math.max(0, 1 - distSq);
    return 0.18 + this.style.domeHeight * factor;
  }

  addOpaque(geo: THREE.BufferGeometry, color: string | number): void {
    prepareGeo(geo, color, this.ctx.dim);
    this.opaqueGeos.push(geo);
  }

  addGlow(geo: THREE.BufferGeometry, color: string | number): void {
    prepareGeo(geo, color, this.ctx.dim);
    this.glowGeos.push(geo);
  }

  addAnim(mesh: THREE.Object3D, update: (t: number) => void, dispose?: () => void): void {
    this.group.add(mesh);
    this.animParts.push({ mesh, update, dispose });
  }

  // ─── Composite Prop Helpers ──────────────────
  addHouse(x: number, z: number, ry: number, w: number, h: number, d: number, wallColor: string | number, roofColor: string | number, chimney = true): { x: number; y: number; z: number } {
    const y = this.getSurfaceY(x, z);
    this.addOpaque(makeBox(w, h, d, x, y + h / 2, z, ry), wallColor);
    this.addOpaque(makeCone(Math.max(w, d) * 0.82, h * 0.65, 4, x, y + h + (h * 0.65) / 2, z, ry + Math.PI / 4), roofColor);
    const doorX = x + Math.sin(ry) * (d / 2 + 0.01);
    const doorZ = z + Math.cos(ry) * (d / 2 + 0.01);
    this.addOpaque(makeBox(w * 0.3, h * 0.55, 0.02, doorX, y + h * 0.28, doorZ, ry), 0x5a3d28);

    const chX = x + Math.cos(ry) * (w * 0.25);
    const chZ = z - Math.sin(ry) * (w * 0.25);
    const chY = y + h * 0.85;
    if (chimney) {
      this.addOpaque(makeBox(w * 0.2, h * 0.7, w * 0.2, chX, chY, chZ, ry), this.ctx.palette.cliffDark);
    }
    return { x: chX, y: chY + h * 0.35, z: chZ };
  }

  addPine(x: number, z: number, s = 1): void {
    const y = this.getSurfaceY(x, z);
    this.addOpaque(makeCylinder(0.03 * s, 0.04 * s, 0.25 * s, 5, x, y + 0.12 * s, z), this.ctx.palette.cliffDark);
    this.addOpaque(makeCone(0.18 * s, 0.22 * s, 5, x, y + 0.25 * s, z), this.ctx.palette.top);
    this.addOpaque(makeCone(0.14 * s, 0.18 * s, 5, x, y + 0.38 * s, z), this.ctx.palette.top);
    this.addOpaque(makeCone(0.10 * s, 0.14 * s, 5, x, y + 0.49 * s, z), this.ctx.palette.topEdge);
  }

  addSnowman(x: number, z: number, s = 1): void {
    const y = this.getSurfaceY(x, z);
    this.addOpaque(makeSphere(0.09 * s, 8, 6, x, y + 0.08 * s, z), 0xffffff);
    this.addOpaque(makeSphere(0.065 * s, 8, 6, x, y + 0.2 * s, z), 0xffffff);
    this.addOpaque(makeSphere(0.045 * s, 8, 6, x, y + 0.29 * s, z), 0xffffff);
    this.addOpaque(makeCone(0.012 * s, 0.05 * s, 4, x, y + 0.29 * s, z + 0.05 * s, 0, Math.PI / 2), 0xff7a1a);
    this.addOpaque(makeCylinder(0.04 * s, 0.04 * s, 0.05 * s, 6, x, y + 0.35 * s, z), 0x222222);
  }

  addSnowPine(x: number, z: number, s = 1): void {
    const y = this.getSurfaceY(x, z);
    this.addOpaque(makeCylinder(0.03 * s, 0.04 * s, 0.25 * s, 5, x, y + 0.12 * s, z), this.ctx.palette.cliffDark);
    this.addOpaque(makeCone(0.18 * s, 0.22 * s, 5, x, y + 0.25 * s, z), this.ctx.palette.top);
    this.addOpaque(makeCone(0.19 * s, 0.06 * s, 5, x, y + 0.26 * s, z), 0xffffff);
    this.addOpaque(makeCone(0.14 * s, 0.18 * s, 5, x, y + 0.38 * s, z), this.ctx.palette.top);
    this.addOpaque(makeCone(0.15 * s, 0.05 * s, 5, x, y + 0.39 * s, z), 0xffffff);
    this.addOpaque(makeCone(0.10 * s, 0.14 * s, 5, x, y + 0.49 * s, z), this.ctx.palette.topEdge);
    this.addOpaque(makeCone(0.11 * s, 0.05 * s, 5, x, y + 0.50 * s, z), 0xffffff);
  }

  addOak(x: number, z: number, s = 1): void {
    const y = this.getSurfaceY(x, z);
    this.addOpaque(makeCylinder(0.04 * s, 0.06 * s, 0.22 * s, 6, x, y + 0.11 * s, z), this.ctx.palette.cliffDark);
    this.addOpaque(makeSphere(0.16 * s, 6, 5, x, y + 0.28 * s, z, 1.2, 0.9, 1.1), this.ctx.palette.top);
    this.addOpaque(makeSphere(0.12 * s, 6, 5, x + 0.06 * s, y + 0.33 * s, z + 0.04 * s), this.ctx.palette.topEdge);
  }

  addPalm(x: number, z: number, s = 1, tilt = 0.2, rot = 0): void {
    const y = this.getSurfaceY(x, z);
    const trunk = makeCylinder(0.03 * s, 0.045 * s, 0.36 * s, 6, x, y + 0.18 * s, z, rot, tilt, 0);
    this.addOpaque(trunk, this.ctx.palette.cliffDark);
    const topX = x - Math.sin(tilt) * 0.36 * s * Math.sin(rot);
    const topZ = z + Math.sin(tilt) * 0.36 * s * Math.cos(rot);
    const topY = y + Math.cos(tilt) * 0.36 * s;
    for (let i = 0; i < 4; i++) {
      const frondAngle = rot + (i * Math.PI) / 2;
      this.addOpaque(makeCone(0.14 * s, 0.08 * s, 3, topX, topY, topZ, frondAngle, 0.8, 0), this.ctx.palette.top);
    }
  }

  addSheep(x: number, z: number, ry: number, s = 1): void {
    const y = this.getSurfaceY(x, z);
    this.addOpaque(makeBox(0.14 * s, 0.10 * s, 0.10 * s, x, y + 0.10 * s, z, ry), 0xf5f5fa);
    const hx = x + Math.cos(ry) * 0.08 * s;
    const hz = z - Math.sin(ry) * 0.08 * s;
    this.addOpaque(makeBox(0.06 * s, 0.06 * s, 0.06 * s, hx, y + 0.12 * s, hz, ry), 0x1f1f24);
    for (const [lx, lz] of [[-0.04, -0.03], [0.04, -0.03], [-0.04, 0.03], [0.04, 0.03]]) {
      const legX = x + lx * s * Math.cos(ry) - lz * s * Math.sin(ry);
      const legZ = z + lx * s * Math.sin(ry) + lz * s * Math.cos(ry);
      this.addOpaque(makeCylinder(0.015 * s, 0.015 * s, 0.06 * s, 4, legX, y + 0.03 * s, legZ), 0x1f1f24);
    }
  }

  addFlowerPatch(x: number, z: number, r = 0.16, colors: string[] = ['#FF4081', '#FFEB3B', '#2196F3', '#FFFFFF']): void {
    const y = this.getSurfaceY(x, z);
    this.addOpaque(makeCylinder(r, r * 1.05, 0.02, 6, x, y + 0.01, z), this.ctx.palette.top);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + 0.2;
      const fx = x + Math.cos(a) * (r * 0.55);
      const fz = z + Math.sin(a) * (r * 0.55);
      const col = colors[i % colors.length];
      this.addOpaque(makeCone(0.025, 0.04, 4, fx, y + 0.03, fz), col);
    }
  }

  addFenceSegment(x1: number, z1: number, x2: number, z2: number): void {
    const y1 = this.getSurfaceY(x1, z1);
    const y2 = this.getSurfaceY(x2, z2);
    const my = (y1 + y2) / 2;
    const col = this.ctx.palette.cliffDark;
    this.addOpaque(makeCylinder(0.02, 0.02, 0.14, 4, x1, y1 + 0.07, z1), col);
    this.addOpaque(makeCylinder(0.02, 0.02, 0.14, 4, x2, y2 + 0.07, z2), col);
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.sqrt(dx * dx + dz * dz);
    const ry = Math.atan2(dx, dz);
    const mx = (x1 + x2) / 2;
    const mz = (z1 + z2) / 2;
    this.addOpaque(makeBox(0.015, 0.02, len, mx, my + 0.06, mz, ry), col);
    this.addOpaque(makeBox(0.015, 0.02, len, mx, my + 0.10, mz, ry), col);
  }

  addRock(x: number, z: number, sx = 0.12, sy = 0.08, sz = 0.10, ry = 0, color?: string | number): void {
    const y = this.getSurfaceY(x, z);
    this.addOpaque(makeBox(sx, sy, sz, x, y + sy * 0.45, z, ry), color ?? this.ctx.palette.cliff);
  }

  addCactus(x: number, z: number, s = 1): void {
    const y = this.getSurfaceY(x, z);
    const col = this.ctx.palette.top;
    this.addOpaque(makeCylinder(0.04 * s, 0.045 * s, 0.30 * s, 6, x, y + 0.15 * s, z), col);
    this.addOpaque(makeBox(0.08 * s, 0.03 * s, 0.03 * s, x + 0.05 * s, y + 0.18 * s, z), col);
    this.addOpaque(makeBox(0.03 * s, 0.08 * s, 0.03 * s, x + 0.08 * s, y + 0.22 * s, z), col);
    this.addOpaque(makeBox(0.07 * s, 0.03 * s, 0.03 * s, x - 0.05 * s, y + 0.14 * s, z), col);
    this.addOpaque(makeBox(0.03 * s, 0.07 * s, 0.03 * s, x - 0.07 * s, y + 0.17 * s, z), col);
  }

  addGiantMushroom(x: number, z: number, s = 1, capColor: string | number): void {
    const y = this.getSurfaceY(x, z);
    this.addOpaque(makeCylinder(0.04 * s, 0.06 * s, 0.26 * s, 6, x, y + 0.13 * s, z), 0xf5eedc);
    this.addGlow(makeCone(0.18 * s, 0.12 * s, 8, x, y + 0.30 * s, z), capColor);
    this.addOpaque(makeSphere(0.025 * s, 5, 4, x + 0.05 * s, y + 0.33 * s, z + 0.04 * s), 0xffffff);
    this.addOpaque(makeSphere(0.02 * s, 5, 4, x - 0.04 * s, y + 0.34 * s, z - 0.03 * s), 0xffffff);
  }

  addCrystalSpike(x: number, z: number, s = 1, color: string | number, tiltX = 0, tiltZ = 0): void {
    const y = this.getSurfaceY(x, z);
    this.addGlow(makeCone(0.06 * s, 0.30 * s, 6, x, y + 0.15 * s, z, 0, tiltX, tiltZ), color);
  }

  addLanternPost(x: number, z: number, s = 1): void {
    const y = this.getSurfaceY(x, z);
    this.addOpaque(makeCylinder(0.015 * s, 0.02 * s, 0.28 * s, 5, x, y + 0.14 * s, z), 0x333338);
    this.addOpaque(makeBox(0.06 * s, 0.06 * s, 0.06 * s, x, y + 0.28 * s, z), 0x222225);
    this.addGlow(makeBox(0.04 * s, 0.04 * s, 0.04 * s, x, y + 0.28 * s, z), this.ctx.palette.accent);
  }
}

// ────────────────────────────── Biome Scenery Builders ──────────────────────
const BIOME_BUILDERS: Record<BiomeId, (c: SceneryCollector) => void> = {
  // 1. Village: houses, stone well, haystack, gate, chimney smoke
  village: (c) => {
    const R = c.ctx.radius;
    const roofCol = c.ctx.palette.roof;
    const p1 = posAt(0.4, 0.65 * R);
    const ch = c.addHouse(p1.x, p1.z, 0.4, 0.24, 0.20, 0.20, 0xf5eedc, roofCol, true);
    const p2 = posAt(2.3, 0.62 * R);
    c.addHouse(p2.x, p2.z, 2.3, 0.22, 0.18, 0.18, 0xf5eedc, roofCol, false);

    if (!c.ctx.locked) {
      const p3 = posAt(4.2, 0.68 * R);
      c.addHouse(p3.x, p3.z, 4.2, 0.20, 0.16, 0.16, 0xf5eedc, roofCol, false);
      const pt = posAt(1.6, 0.72 * R);
      c.addOak(pt.x, pt.z, 0.85);
      const pf = posAt(4.8, 0.55 * R);
      c.addFlowerPatch(pf.x, pf.z, 0.15);
    }

    // Stone well
    const pw = posAt(5.4, 0.58 * R);
    const yw = c.getSurfaceY(pw.x, pw.z);
    c.addOpaque(makeCylinder(0.09, 0.09, 0.10, 8, pw.x, yw + 0.05, pw.z), c.ctx.palette.cliff);
    c.addOpaque(makeCylinder(0.07, 0.07, 0.02, 8, pw.x, yw + 0.07, pw.z), 0x1a4568);
    c.addOpaque(makeCone(0.11, 0.07, 4, pw.x, yw + 0.22, pw.z, Math.PI / 4), roofCol);

    // Haystack
    const ph = posAt(1.1, 0.60 * R);
    const yh = c.getSurfaceY(ph.x, ph.z);
    c.addOpaque(makeCone(0.12, 0.18, 8, ph.x, yh + 0.09, ph.z), 0xdeb836);

    // Wooden gate
    const pg = posAt(3.2, 0.76 * R);
    const yg = c.getSurfaceY(pg.x, pg.z);
    c.addOpaque(makeCylinder(0.025, 0.025, 0.22, 4, pg.x - 0.06, yg + 0.11, pg.z), 0x5a3d28);
    c.addOpaque(makeCylinder(0.025, 0.025, 0.22, 4, pg.x + 0.06, yg + 0.11, pg.z), 0x5a3d28);
    c.addOpaque(makeBox(0.16, 0.025, 0.025, pg.x, yg + 0.20, pg.z), 0x5a3d28);

    // Chimney smoke animation
    const smokeGroup = new THREE.Group();
    const puffs: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i++) {
      const geo = new THREE.SphereGeometry(0.025, 5, 4);
      prepareGeo(geo, 0xf0f0f0, c.ctx.dim);
      const m = new THREE.Mesh(geo, getSceneryMat('scenery-opaque', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 })));
      smokeGroup.add(m);
      puffs.push(m);
    }
    smokeGroup.position.set(ch.x, ch.y, ch.z);
    c.addAnim(smokeGroup, (t: number) => {
      for (let i = 0; i < 3; i++) {
        const p = ((t * 0.7 + i * 0.33) % 1);
        puffs[i].position.y = p * 0.18;
        puffs[i].position.x = Math.sin(t * 2 + i) * 0.015;
        const s = 0.6 + p * 0.8;
        puffs[i].scale.set(s, s, s);
      }
    });
  },

  // 2. Meadow: flower beds, long fences, grazing sheep, tall grass, stone mill
  meadow: (c) => {
    const R = c.ctx.radius;
    const ps1 = posAt(0.7, 0.58 * R);
    c.addSheep(ps1.x, ps1.z, 0.5, 0.85);

    const pf1 = posAt(2.4, 0.62 * R);
    c.addFlowerPatch(pf1.x, pf1.z, 0.20, ['#FF1744', '#FFEA00', '#2979FF', '#FFFFFF']);

    const f1a = posAt(3.5, 0.75 * R);
    const f1b = posAt(3.9, 0.75 * R);
    c.addFenceSegment(f1a.x, f1a.z, f1b.x, f1b.z);

    // Stone mill
    const pm = posAt(5.8, 0.60 * R);
    const ym = c.getSurfaceY(pm.x, pm.z);
    c.addOpaque(makeCylinder(0.12, 0.12, 0.06, 8, pm.x, ym + 0.03, pm.z), c.ctx.palette.cliff);
    c.addOpaque(makeCylinder(0.04, 0.04, 0.12, 6, pm.x, ym + 0.08, pm.z), c.ctx.palette.cliffDark);

    if (!c.ctx.locked) {
      const ps2 = posAt(1.4, 0.66 * R);
      c.addSheep(ps2.x, ps2.z, 2.2, 0.75);
      const pf2 = posAt(4.9, 0.60 * R);
      c.addFlowerPatch(pf2.x, pf2.z, 0.18, ['#FF9100', '#F50057', '#E040FB', '#FFFFFF']);
      const f2a = posAt(4.0, 0.75 * R);
      const f2b = posAt(4.4, 0.75 * R);
      c.addFenceSegment(f2a.x, f2a.z, f2b.x, f2b.z);
      const pt = posAt(1.9, 0.72 * R);
      c.addOak(pt.x, pt.z, 0.9);
      // Tall grass clumps
      const pg1 = posAt(0.2, 0.68 * R);
      c.addOpaque(makeCone(0.06, 0.18, 5, pg1.x, c.getSurfaceY(pg1.x, pg1.z) + 0.09, pg1.z), c.ctx.palette.top);
      const pg2 = posAt(3.1, 0.55 * R);
      c.addOpaque(makeCone(0.05, 0.16, 5, pg2.x, c.getSurfaceY(pg2.x, pg2.z) + 0.08, pg2.z), c.ctx.palette.topEdge);
    }
  },

  // 3. Town: distinct townhouses, street lamps, corner fountain, planters
  town: (c) => {
    const R = c.ctx.radius;
    const roofCol = c.ctx.palette.roof;
    // Townhouse 1 (tall 3-story)
    const p1 = posAt(0.5, 0.65 * R);
    const y1 = c.getSurfaceY(p1.x, p1.z);
    c.addOpaque(makeBox(0.24, 0.38, 0.20, p1.x, y1 + 0.19, p1.z, 0.5), 0x8a92a0);
    c.addOpaque(makeCone(0.20, 0.16, 4, p1.x, y1 + 0.46, p1.z, 0.5 + Math.PI / 4), roofCol);

    // Townhouse 2 (warm terracotta)
    const p2 = posAt(1.8, 0.62 * R);
    const y2 = c.getSurfaceY(p2.x, p2.z);
    c.addOpaque(makeBox(0.22, 0.28, 0.18, p2.x, y2 + 0.14, p2.z, 1.8), 0xd2b48c);
    c.addOpaque(makeCone(0.18, 0.14, 4, p2.x, y2 + 0.35, p2.z, 1.8 + Math.PI / 4), 0xa0422d);

    // Street lamps
    const pl1 = posAt(2.8, 0.60 * R);
    c.addLanternPost(pl1.x, pl1.z, 0.9);

    // Corner fountain
    const pf = posAt(4.7, 0.62 * R);
    const yf = c.getSurfaceY(pf.x, pf.z);
    c.addOpaque(makeCylinder(0.15, 0.15, 0.08, 8, pf.x, yf + 0.04, pf.z), c.ctx.palette.cliff);
    c.addOpaque(makeCylinder(0.12, 0.12, 0.03, 8, pf.x, yf + 0.065, pf.z), 0x3fa9d9);
    c.addOpaque(makeCylinder(0.04, 0.06, 0.14, 6, pf.x, yf + 0.11, pf.z), c.ctx.palette.cliffDark);

    if (!c.ctx.locked) {
      // Townhouse 3
      const p3 = posAt(3.5, 0.66 * R);
      const y3 = c.getSurfaceY(p3.x, p3.z);
      c.addOpaque(makeBox(0.26, 0.24, 0.18, p3.x, y3 + 0.12, p3.z, 3.5), 0xbab2a2);
      c.addOpaque(makeCone(0.20, 0.12, 4, p3.x, y3 + 0.30, p3.z, 3.5 + Math.PI / 4), 0x4a5d6e);
      const pl2 = posAt(5.8, 0.62 * R);
      c.addLanternPost(pl2.x, pl2.z, 0.9);
      // Barrels
      const pb = posAt(1.1, 0.75 * R);
      const yb = c.getSurfaceY(pb.x, pb.z);
      c.addOpaque(makeCylinder(0.04, 0.04, 0.09, 6, pb.x, yb + 0.045, pb.z), 0x6e4a2c);
    }
  },

  // 4. Bay: wooden pier jutting out, sailboat, leaning palms, sun umbrella, anchor, coral
  bay: (c) => {
    const R = c.ctx.radius;
    // Pier extending to the edge
    const pp = posAt(0.8, 0.82 * R);
    const yp = c.getSurfaceY(pp.x, pp.z);
    c.addOpaque(makeBox(0.16, 0.03, 0.40, pp.x, yp + 0.02, pp.z, 0.8), 0x8a6240);
    // Pier stilts
    c.addOpaque(makeCylinder(0.025, 0.025, 0.40, 4, pp.x, yp - 0.15, pp.z), 0x5a3d28);

    // Leaning palms
    const palm1 = posAt(2.2, 0.68 * R);
    c.addPalm(palm1.x, palm1.z, 0.9, 0.25, 2.2);

    // Sun umbrella
    const pu = posAt(5.7, 0.58 * R);
    const yu = c.getSurfaceY(pu.x, pu.z);
    c.addOpaque(makeCylinder(0.015, 0.015, 0.24, 4, pu.x, yu + 0.12, pu.z), 0xffffff);
    c.addOpaque(makeCone(0.14, 0.06, 6, pu.x, yu + 0.23, pu.z), 0xe04038);

    // Anchor
    const pa = posAt(1.3, 0.72 * R);
    const ya = c.getSurfaceY(pa.x, pa.z);
    c.addOpaque(makeBox(0.03, 0.15, 0.03, pa.x, ya + 0.07, pa.z), 0x3d434d);
    c.addOpaque(makeTorus(0.06, 0.015, 5, 8, pa.x, ya + 0.04, pa.z, Math.PI / 2), 0x3d434d);

    if (!c.ctx.locked) {
      const palm2 = posAt(3.5, 0.62 * R);
      c.addPalm(palm2.x, palm2.z, 0.8, 0.20, 3.5);
      const palm3 = posAt(4.8, 0.70 * R);
      c.addPalm(palm3.x, palm3.z, 0.85, 0.22, 4.8);
      // Corals / shells
      const pc = posAt(2.9, 0.58 * R);
      const yc = c.getSurfaceY(pc.x, pc.z);
      c.addGlow(makeCone(0.05, 0.12, 5, pc.x, yc + 0.06, pc.z), c.ctx.palette.accent);
    }

    // Animated rocking sailboat
    const boatGroup = new THREE.Group();
    const pb = posAt(0.7, 1.05 * R);
    boatGroup.position.set(pb.x, 0.02, pb.z);
    boatGroup.rotation.y = 0.8;
    const hullGeo = makeBox(0.24, 0.07, 0.10, 0, 0.035, 0);
    prepareGeo(hullGeo, 0x855835, c.ctx.dim);
    boatGroup.add(new THREE.Mesh(hullGeo, getSceneryMat('scenery-opaque', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }))));
    const mastGeo = makeCylinder(0.012, 0.012, 0.28, 5, 0, 0.18, 0);
    prepareGeo(mastGeo, 0x5a3825, c.ctx.dim);
    boatGroup.add(new THREE.Mesh(mastGeo, getSceneryMat('scenery-opaque', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }))));
    const sailGeo = makeCone(0.08, 0.22, 3, 0.04, 0.19, 0, 0, 0, Math.PI / 2);
    prepareGeo(sailGeo, 0xfbfbfb, c.ctx.dim);
    boatGroup.add(new THREE.Mesh(sailGeo, getSceneryMat('scenery-opaque', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }))));
    c.addAnim(boatGroup, (t: number) => {
      boatGroup.rotation.z = Math.sin(t * 1.8) * 0.07;
      boatGroup.position.y = 0.02 + Math.sin(t * 1.8) * 0.01;
    });
  },

  // 5. Jade: waterfall over edge, pagoda, bamboo stalks, emerald boulders, lotus
  jade: (c) => {
    const R = c.ctx.radius;
    // Pagoda pavilion
    const pp = posAt(4.5, 0.62 * R);
    const yp = c.getSurfaceY(pp.x, pp.z);
    for (const [ox, oz] of [[-0.08, -0.08], [0.08, -0.08], [-0.08, 0.08], [0.08, 0.08]]) {
      c.addOpaque(makeCylinder(0.018, 0.018, 0.22, 4, pp.x + ox, yp + 0.11, pp.z + oz), 0xb23b2b);
    }
    c.addOpaque(makeCone(0.22, 0.12, 4, pp.x, yp + 0.26, pp.z, Math.PI / 4), c.ctx.palette.roof);
    c.addGlow(makeCone(0.03, 0.08, 4, pp.x, yp + 0.35, pp.z), 0xffd700);

    // Waterfall cascading over edge
    const pw = posAt(1.5, 0.85 * R);
    const yw = c.getSurfaceY(pw.x, pw.z);
    c.addGlow(makeBox(0.18, 0.04, 0.35, pw.x, yw, pw.z, 1.5), 0x25c9c0);

    // Jade boulder
    const pj1 = posAt(2.5, 0.58 * R);
    c.addGlow(makeBox(0.16, 0.14, 0.14, pj1.x, c.getSurfaceY(pj1.x, pj1.z) + 0.07, pj1.z, 0.8), 0x2fcb9a);

    // Bamboo clump
    const pb1 = posAt(0.3, 0.65 * R);
    const yb1 = c.getSurfaceY(pb1.x, pb1.z);
    c.addOpaque(makeCylinder(0.018, 0.02, 0.35, 5, pb1.x, yb1 + 0.17, pb1.z), 0x388e3c);
    c.addOpaque(makeCone(0.08, 0.12, 4, pb1.x, yb1 + 0.36, pb1.z), 0x4caf50);

    if (!c.ctx.locked) {
      const pb2 = posAt(3.2, 0.68 * R);
      const yb2 = c.getSurfaceY(pb2.x, pb2.z);
      c.addOpaque(makeCylinder(0.018, 0.02, 0.32, 5, pb2.x, yb2 + 0.16, pb2.z), 0x388e3c);
      const pj2 = posAt(5.8, 0.65 * R);
      c.addGlow(makeBox(0.12, 0.10, 0.12, pj2.x, c.getSurfaceY(pj2.x, pj2.z) + 0.05, pj2.z, 0.4), 0x2fcb9a);
      // Lotus flowers in basin
      const pl = posAt(1.8, 0.55 * R);
      const yl = c.getSurfaceY(pl.x, pl.z);
      c.addOpaque(makeCylinder(0.14, 0.14, 0.04, 6, pl.x, yl + 0.02, pl.z), 0x1f8f73);
      c.addGlow(makeCone(0.04, 0.06, 5, pl.x, yl + 0.05, pl.z), 0xff80ab);
    }
  },

  // 6. GlowForest: glowing canopy trees, giant luminous mushrooms, fireflies, moss
  glowForest: (c) => {
    const R = c.ctx.radius;
    // Glowing tree 1
    const pt1 = posAt(0.5, 0.65 * R);
    const yt1 = c.getSurfaceY(pt1.x, pt1.z);
    c.addOpaque(makeCylinder(0.05, 0.07, 0.28, 6, pt1.x, yt1 + 0.14, pt1.z), 0x242d38);
    c.addGlow(makeSphere(0.18, 6, 5, pt1.x, yt1 + 0.34, pt1.z, 1.2, 0.9, 1.1), c.ctx.palette.accent);

    // Giant glowing mushrooms
    const pm1 = posAt(1.8, 0.68 * R);
    c.addGiantMushroom(pm1.x, pm1.z, 0.9, '#4DFFC4');
    const pm2 = posAt(2.7, 0.55 * R);
    c.addGiantMushroom(pm2.x, pm2.z, 0.75, '#E040FB');

    if (!c.ctx.locked) {
      const pm3 = posAt(5.2, 0.65 * R);
      c.addGiantMushroom(pm3.x, pm3.z, 0.8, '#FFEB3B');
      // Glowing tree 2
      const pt2 = posAt(3.8, 0.62 * R);
      const yt2 = c.getSurfaceY(pt2.x, pt2.z);
      c.addOpaque(makeCylinder(0.04, 0.06, 0.24, 6, pt2.x, yt2 + 0.12, pt2.z), 0x242d38);
      c.addGlow(makeSphere(0.15, 6, 5, pt2.x, yt2 + 0.30, pt2.z), 0x2fcb9a);
      // Gnarled root arches
      const pr = posAt(4.6, 0.60 * R);
      const yr = c.getSurfaceY(pr.x, pr.z);
      c.addOpaque(makeTorus(0.08, 0.025, 4, 8, pr.x, yr + 0.03, pr.z), 0x202833);
    }

    // Fireflies hovering
    const fireflyGroup = new THREE.Group();
    const sparks: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i++) {
      const ang = 0.8 + i * 2.0;
      const p = posAt(ang, 0.55 * R);
      const geo = new THREE.SphereGeometry(0.02, 4, 4);
      prepareGeo(geo, c.ctx.palette.accent, c.ctx.dim);
      const m = new THREE.Mesh(geo, getSceneryMat('scenery-glow', () => new THREE.MeshBasicMaterial({ vertexColors: true })));
      m.position.set(p.x, c.getSurfaceY(p.x, p.z) + 0.15, p.z);
      m.userData = { baseY: c.getSurfaceY(p.x, p.z) + 0.15, phase: i * 2.2 };
      fireflyGroup.add(m);
      sparks.push(m);
    }
    c.addAnim(fireflyGroup, (t: number) => {
      for (const sp of sparks) {
        sp.position.y = (sp.userData.baseY as number) + Math.sin(t * 3 + (sp.userData.phase as number)) * 0.05;
      }
    });
  },

  // 7. Highland: pines, standing stone menhirs, waving flag, stone wall, wind ribbon
  highland: (c) => {
    const R = c.ctx.radius;
    const pt1 = posAt(0.4, 0.65 * R);
    c.addPine(pt1.x, pt1.z, 0.9);

    // Standing stone menhir
    const ps1 = posAt(1.8, 0.60 * R);
    const ys1 = c.getSurfaceY(ps1.x, ps1.z);
    c.addOpaque(makeBox(0.08, 0.32, 0.08, ps1.x, ys1 + 0.16, ps1.z, 0.4), c.ctx.palette.cliff);

    // Stone wall
    const pw1 = posAt(4.0, 0.68 * R);
    const pw2 = posAt(4.4, 0.68 * R);
    c.addFenceSegment(pw1.x, pw1.z, pw2.x, pw2.z);

    if (!c.ctx.locked) {
      const pt2 = posAt(3.2, 0.70 * R);
      c.addPine(pt2.x, pt2.z, 0.75);
      const ps2 = posAt(2.3, 0.65 * R);
      const ys2 = c.getSurfaceY(ps2.x, ps2.z);
      c.addOpaque(makeBox(0.07, 0.26, 0.07, ps2.x, ys2 + 0.13, ps2.z, 1.1), c.ctx.palette.cliffDark);
      const pr = posAt(5.8, 0.62 * R);
      c.addRock(pr.x, pr.z, 0.18, 0.12, 0.14, 0.6);
      // Wind ribbon arch
      const pwind = posAt(1.0, 0.50 * R);
      const ywind = c.getSurfaceY(pwind.x, pwind.z);
      c.addGlow(makeTorus(0.18, 0.008, 4, 12, pwind.x, ywind + 0.15, pwind.z, Math.PI / 3), 0xffffff);
    }

    // Animated flag
    const pf = posAt(5.0, 0.62 * R);
    const yf = c.getSurfaceY(pf.x, pf.z);
    const flagGroup = new THREE.Group();
    flagGroup.position.set(pf.x, yf, pf.z);
    const pole = makeCylinder(0.012, 0.016, 0.40, 5, 0, 0.20, 0);
    prepareGeo(pole, 0x4a4a50, c.ctx.dim);
    flagGroup.add(new THREE.Mesh(pole, getSceneryMat('scenery-opaque', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }))));
    const cloth = makeBox(0.14, 0.08, 0.008, 0.07, 0.34, 0);
    prepareGeo(cloth, 0x3f8fbf, c.ctx.dim);
    const clothMesh = new THREE.Mesh(cloth, getSceneryMat('scenery-opaque', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 })));
    flagGroup.add(clothMesh);
    c.addAnim(flagGroup, (t: number) => {
      clothMesh.rotation.y = Math.sin(t * 4.5) * 0.35;
      clothMesh.position.z = Math.sin(t * 4.5) * 0.02;
    });
  },

  // 8. StarValley: sharp cyan/violet crystals, mini observatory dome, orbiting stars, glow flowers
  starValley: (c) => {
    const R = c.ctx.radius;
    const pc1 = posAt(0.5, 0.65 * R);
    c.addCrystalSpike(pc1.x, pc1.z, 0.9, '#A8C8FF', 0.15, 0);
    const pc2 = posAt(2.6, 0.62 * R);
    c.addCrystalSpike(pc2.x, pc2.z, 1.1, '#7A5AE0', -0.2, 0.1);

    // Mini observatory
    const po = posAt(3.7, 0.60 * R);
    const yo = c.getSurfaceY(po.x, po.z);
    c.addOpaque(makeSphere(0.12, 8, 7, po.x, yo + 0.10, po.z), 0xe8ebf5);
    c.addOpaque(makeCylinder(0.018, 0.02, 0.16, 6, po.x + 0.04, yo + 0.16, po.z, 0, 0.6, 0), 0xd4af37);

    if (!c.ctx.locked) {
      const pc3 = posAt(4.8, 0.68 * R);
      c.addCrystalSpike(pc3.x, pc3.z, 0.8, '#FFE27A', 0, -0.15);
      const pf = posAt(1.8, 0.52 * R);
      c.addFlowerPatch(pf.x, pf.z, 0.14, ['#FFE27A', '#A8C8FF', '#FFFFFF']);
    }

    // Animated rotating stars
    const starGroup = new THREE.Group();
    const starMeshes: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i++) {
      const ang = 1.2 + i * 2.0;
      const p = posAt(ang, 0.55 * R);
      const py = c.getSurfaceY(p.x, p.z) + 0.35 + (i * 0.08);
      const geo = new THREE.OctahedronGeometry(0.04, 0);
      prepareGeo(geo, c.ctx.palette.accent, c.ctx.dim);
      const m = new THREE.Mesh(geo, getSceneryMat('scenery-glow', () => new THREE.MeshBasicMaterial({ vertexColors: true })));
      m.position.set(p.x, py, p.z);
      m.userData = { baseY: py, phase: i * 2.1 };
      starGroup.add(m);
      starMeshes.push(m);
    }
    c.addAnim(starGroup, (t: number) => {
      for (let i = 0; i < starMeshes.length; i++) {
        const m = starMeshes[i];
        m.rotation.y = t * (1.5 + i * 0.4);
        m.rotation.x = t * (1.0 + i * 0.3);
        m.position.y = (m.userData.baseY as number) + Math.sin(t * 2.5 + (m.userData.phase as number)) * 0.03;
      }
    });
  },

  // 9. Volcano: crater with magma vent, lava flows, sharp black basalt, rising embers
  volcano: (c) => {
    const R = c.ctx.radius;
    // Volcanic crater vent
    const pv = posAt(0.8, 0.60 * R);
    const yv = c.getSurfaceY(pv.x, pv.z);
    c.addOpaque(makeCone(0.18, 0.16, 8, pv.x, yv + 0.08, pv.z), c.ctx.palette.cliffDark);
    c.addGlow(makeCylinder(0.10, 0.10, 0.02, 8, pv.x, yv + 0.15, pv.z), 0xff4500);

    // Lava flows trickling down
    const pl1 = posAt(1.1, 0.72 * R);
    c.addGlow(makeBox(0.08, 0.02, 0.28, pl1.x, c.getSurfaceY(pl1.x, pl1.z), pl1.z, 1.1), 0xff6a1f);

    // Basalt rocks
    const pr1 = posAt(2.8, 0.65 * R);
    c.addOpaque(makeCone(0.08, 0.28, 5, pr1.x, c.getSurfaceY(pr1.x, pr1.z) + 0.14, pr1.z), 0x15110f);

    if (!c.ctx.locked) {
      const pl2 = posAt(1.7, 0.78 * R);
      c.addGlow(makeBox(0.07, 0.02, 0.24, pl2.x, c.getSurfaceY(pl2.x, pl2.z), pl2.z, 1.7), 0xff4500);
      const pr2 = posAt(4.2, 0.62 * R);
      c.addOpaque(makeCone(0.07, 0.24, 5, pr2.x, c.getSurfaceY(pr2.x, pr2.z) + 0.12, pr2.z), 0x15110f);
      const pr3 = posAt(5.4, 0.70 * R);
      c.addRock(pr3.x, pr3.z, 0.14, 0.10, 0.12, 0.3, 0x221c1a);
    }

    // Rising sparks/embers
    const emberGroup = new THREE.Group();
    const sparks: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i++) {
      const geo = new THREE.SphereGeometry(0.02, 4, 4);
      prepareGeo(geo, 0xffaa00, c.ctx.dim);
      const m = new THREE.Mesh(geo, getSceneryMat('scenery-glow', () => new THREE.MeshBasicMaterial({ vertexColors: true })));
      m.position.set(pv.x, yv + 0.16, pv.z);
      emberGroup.add(m);
      sparks.push(m);
    }
    c.addAnim(emberGroup, (t: number) => {
      for (let i = 0; i < 3; i++) {
        const prog = ((t * 0.6 + i * 0.33) % 1);
        sparks[i].position.y = yv + 0.16 + prog * 0.28;
        sparks[i].position.x = pv.x + Math.sin(t * 3 + i) * 0.03;
        sparks[i].scale.setScalar(1 - prog * 0.6);
      }
    });
  },

  // 10. Swamp: murky pond with lotus, boardwalks, reeds, dead stump, purple mushrooms, mist
  swamp: (c) => {
    const R = c.ctx.radius;
    // Murky swamp pool
    const pp = posAt(0.6, 0.55 * R);
    const yp = c.getSurfaceY(pp.x, pp.z);
    c.addOpaque(makeCylinder(0.20, 0.20, 0.02, 8, pp.x, yp + 0.01, pp.z), 0x2a2238);
    c.addOpaque(makeCylinder(0.06, 0.06, 0.01, 5, pp.x + 0.06, yp + 0.02, pp.z), 0x3d6e35);
    c.addGlow(makeCone(0.03, 0.04, 5, pp.x - 0.05, yp + 0.03, pp.z + 0.04), 0xc08aff);

    // Boardwalk
    const pb1 = posAt(2.0, 0.62 * R);
    const yb1 = c.getSurfaceY(pb1.x, pb1.z);
    c.addOpaque(makeBox(0.12, 0.025, 0.32, pb1.x, yb1 + 0.03, pb1.z, 2.0), 0x4a3a2a);

    // Reeds
    const pr1 = posAt(1.2, 0.65 * R);
    const yr1 = c.getSurfaceY(pr1.x, pr1.z);
    for (let i = 0; i < 3; i++) {
      c.addOpaque(makeCylinder(0.01, 0.01, 0.22 + i * 0.04, 4, pr1.x + (i - 1) * 0.03, yr1 + 0.11, pr1.z), 0x5a7f4f);
      c.addOpaque(makeCylinder(0.015, 0.015, 0.05, 4, pr1.x + (i - 1) * 0.03, yr1 + 0.22, pr1.z), 0x3d2817);
    }

    if (!c.ctx.locked) {
      // Dead tree stump
      const pst = posAt(4.1, 0.65 * R);
      const yst = c.getSurfaceY(pst.x, pst.z);
      c.addOpaque(makeCylinder(0.06, 0.08, 0.18, 6, pst.x, yst + 0.09, pst.z), 0x221a14);
      c.addOpaque(makeBox(0.16, 0.03, 0.03, pst.x, yst + 0.02, pst.z, 0.5), 0x221a14);
      // Purple mushrooms
      const pm = posAt(2.7, 0.52 * R);
      c.addGiantMushroom(pm.x, pm.z, 0.65, '#C08AFF');
      const pb2 = posAt(3.2, 0.68 * R);
      c.addOpaque(makeBox(0.12, 0.025, 0.26, pb2.x, c.getSurfaceY(pb2.x, pb2.z) + 0.03, pb2.z, 3.2), 0x4a3a2a);
    }

    // Rotating low mist disc
    const mistGeo = new THREE.CylinderGeometry(0.65 * R, 0.65 * R, 0.02, 12);
    prepareGeo(mistGeo, c.ctx.palette.fog, c.ctx.dim);
    const mistMesh = new THREE.Mesh(mistGeo, getSceneryMat('scenery-mist', () => new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.25 })));
    mistMesh.position.y = 0.22;
    c.addAnim(mistMesh, (t: number) => {
      mistMesh.rotation.y = t * 0.12;
    });
  },

  // 11. FogCity: tall gray tower blocks, chimneys, dim lampposts, stone wall, small bridge
  fogCity: (c) => {
    const R = c.ctx.radius;
    // Tower 1 (gothic spire)
    const p1 = posAt(0.5, 0.65 * R);
    const y1 = c.getSurfaceY(p1.x, p1.z);
    c.addOpaque(makeBox(0.22, 0.45, 0.20, p1.x, y1 + 0.225, p1.z, 0.5), 0x5a6070);
    c.addOpaque(makeCone(0.16, 0.22, 4, p1.x, y1 + 0.56, p1.z, 0.5 + Math.PI / 4), 0x303644);

    // Tower 2
    const p2 = posAt(1.8, 0.62 * R);
    const y2 = c.getSurfaceY(p2.x, p2.z);
    c.addOpaque(makeBox(0.24, 0.32, 0.18, p2.x, y2 + 0.16, p2.z, 1.8), 0x687080);
    c.addOpaque(makeBox(0.06, 0.12, 0.06, p2.x + 0.04, y2 + 0.38, p2.z, 1.8), 0x404652);

    // Dim lamppost
    const pl1 = posAt(2.8, 0.58 * R);
    c.addLanternPost(pl1.x, pl1.z, 0.9);

    if (!c.ctx.locked) {
      // Tower 3
      const p3 = posAt(3.8, 0.66 * R);
      const y3 = c.getSurfaceY(p3.x, p3.z);
      c.addOpaque(makeBox(0.20, 0.28, 0.20, p3.x, y3 + 0.14, p3.z, 3.8), 0x485060);
      c.addOpaque(makeCone(0.15, 0.14, 4, p3.x, y3 + 0.35, p3.z, 3.8 + Math.PI / 4), 0x303644);
      // Small bridge
      const pbr = posAt(3.0, 0.60 * R);
      const ybr = c.getSurfaceY(pbr.x, pbr.z);
      c.addOpaque(makeBox(0.14, 0.03, 0.24, pbr.x, ybr + 0.05, pbr.z, 1.2), 0x6e7888);
      // Wall
      const pw1 = posAt(4.8, 0.72 * R);
      const pw2 = posAt(5.3, 0.72 * R);
      c.addFenceSegment(pw1.x, pw1.z, pw2.x, pw2.z);
    }
  },

  // 12. Library: pillared portico, outdoor bookshelves with books, great oak, stone benches
  library: (c) => {
    const R = c.ctx.radius;
    // Classical portico
    const pp = posAt(0.5, 0.65 * R);
    const yp = c.getSurfaceY(pp.x, pp.z);
    c.addOpaque(makeBox(0.32, 0.04, 0.22, pp.x, yp + 0.02, pp.z, 0.5), 0xe8e0d5);
    for (const [ox, oz] of [[-0.10, -0.06], [0.10, -0.06], [-0.10, 0.06], [0.10, 0.06]]) {
      c.addOpaque(makeCylinder(0.018, 0.02, 0.22, 6, pp.x + ox, yp + 0.13, pp.z + oz), 0xf5efe6);
    }
    c.addOpaque(makeCone(0.20, 0.10, 4, pp.x, yp + 0.29, pp.z, 0.5 + Math.PI / 4), c.ctx.palette.roof);

    // Bookshelf
    const pb1 = posAt(2.2, 0.62 * R);
    const yb1 = c.getSurfaceY(pb1.x, pb1.z);
    c.addOpaque(makeBox(0.18, 0.28, 0.08, pb1.x, yb1 + 0.14, pb1.z, 2.2), 0x5a3825);
    // Books
    c.addOpaque(makeBox(0.14, 0.06, 0.06, pb1.x, yb1 + 0.08, pb1.z, 2.2), 0x9e2a2b);
    c.addOpaque(makeBox(0.14, 0.06, 0.06, pb1.x, yb1 + 0.18, pb1.z, 2.2), 0x2b5b84);

    // Great oak
    const po = posAt(3.5, 0.68 * R);
    c.addOak(po.x, po.z, 1.1);

    if (!c.ctx.locked) {
      // Bookshelf 2
      const pb2 = posAt(4.8, 0.65 * R);
      const yb2 = c.getSurfaceY(pb2.x, pb2.z);
      c.addOpaque(makeBox(0.16, 0.24, 0.08, pb2.x, yb2 + 0.12, pb2.z, 4.8), 0x5a3825);
      // Stone benches
      const pbn = posAt(1.5, 0.55 * R);
      const ybn = c.getSurfaceY(pbn.x, pbn.z);
      c.addOpaque(makeBox(0.16, 0.025, 0.06, pbn.x, ybn + 0.06, pbn.z, 1.5), 0xd8d0c5);
      c.addOpaque(makeBox(0.03, 0.06, 0.05, pbn.x - 0.05, ybn + 0.03, pbn.z, 1.5), 0xd8d0c5);
      c.addOpaque(makeBox(0.03, 0.06, 0.05, pbn.x + 0.05, ybn + 0.03, pbn.z, 1.5), 0xd8d0c5);
    }
  },

  // 13. Desert: sand dunes, saguaro cacti, mini pyramid, nomadic tent, oasis
  desert: (c) => {
    const R = c.ctx.radius;
    // Saguaro cactus
    const pc1 = posAt(1.6, 0.60 * R);
    c.addCactus(pc1.x, pc1.z, 0.9);

    // Mini pyramid
    const pp = posAt(2.4, 0.62 * R);
    const yp = c.getSurfaceY(pp.x, pp.z);
    c.addOpaque(makeCone(0.24, 0.22, 4, pp.x, yp + 0.11, pp.z, Math.PI / 4), 0xd49b4b);

    // Desert tent
    const pt = posAt(5.5, 0.62 * R);
    const yt = c.getSurfaceY(pt.x, pt.z);
    c.addOpaque(makeCone(0.18, 0.14, 5, pt.x, yt + 0.07, pt.z, 0.8), c.ctx.palette.roof);

    // Oasis puddle & palm
    const po = posAt(3.8, 0.58 * R);
    const yo = c.getSurfaceY(po.x, po.z);
    c.addOpaque(makeCylinder(0.14, 0.14, 0.015, 7, po.x, yo + 0.01, po.z), 0x3fb8c8);
    c.addPalm(po.x + 0.08, po.z + 0.04, 0.8, 0.25, 1.0);

    if (!c.ctx.locked) {
      const pc2 = posAt(4.5, 0.65 * R);
      c.addCactus(pc2.x, pc2.z, 0.75);
      // Sand dunes
      const pd = posAt(0.4, 0.65 * R);
      const yd = c.getSurfaceY(pd.x, pd.z);
      c.addOpaque(makeSphere(0.20, 6, 5, pd.x, yd, pd.z, 1.5, 0.4, 0.8), 0xf2c879);
    }
  },

  // 14. Port: wooden cargo crane, crate stacks, moored sailboat, bollards, harbor beacon
  port: (c) => {
    const R = c.ctx.radius;
    // Cargo crane
    const pcr = posAt(0.6, 0.65 * R);
    const ycr = c.getSurfaceY(pcr.x, pcr.z);
    c.addOpaque(makeBox(0.04, 0.35, 0.04, pcr.x, ycr + 0.175, pcr.z), 0x6e4a2c);
    c.addOpaque(makeBox(0.03, 0.03, 0.26, pcr.x, ycr + 0.33, pcr.z + 0.08, 0, 0.5, 0), 0x5a3d28);

    // Crate stack
    const pcs = posAt(1.8, 0.62 * R);
    const ycs = c.getSurfaceY(pcs.x, pcs.z);
    c.addOpaque(makeBox(0.10, 0.10, 0.10, pcs.x, ycs + 0.05, pcs.z, 0.2), 0x9e7240);
    c.addOpaque(makeBox(0.08, 0.08, 0.08, pcs.x + 0.02, ycs + 0.14, pcs.z, 0.5), 0x8a6230);
    c.addOpaque(makeCylinder(0.04, 0.04, 0.10, 6, pcs.x + 0.10, ycs + 0.05, pcs.z), 0x6e4a2c);

    // Harbor beacon tower
    const pb = posAt(5.2, 0.65 * R);
    const yb = c.getSurfaceY(pb.x, pb.z);
    c.addOpaque(makeCylinder(0.05, 0.07, 0.35, 6, pb.x, yb + 0.175, pb.z), 0x4a505b);
    c.addGlow(makeSphere(0.06, 6, 5, pb.x, yb + 0.38, pb.z), c.ctx.palette.accent);

    // Mooring bollards
    const pbol = posAt(3.0, 0.75 * R);
    c.addOpaque(makeCylinder(0.025, 0.025, 0.08, 5, pbol.x, c.getSurfaceY(pbol.x, pbol.z) + 0.04, pbol.z), 0x222225);

    // Moored sailboat
    const boatGroup = new THREE.Group();
    const pboat = posAt(3.4, 0.98 * R);
    boatGroup.position.set(pboat.x, 0.02, pboat.z);
    boatGroup.rotation.y = 3.4;
    const hull = makeBox(0.24, 0.07, 0.10, 0, 0.035, 0);
    prepareGeo(hull, 0x7a5230, c.ctx.dim);
    boatGroup.add(new THREE.Mesh(hull, getSceneryMat('scenery-opaque', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }))));
    const mast = makeCylinder(0.012, 0.012, 0.28, 5, 0, 0.18, 0);
    prepareGeo(mast, 0x5a3825, c.ctx.dim);
    boatGroup.add(new THREE.Mesh(mast, getSceneryMat('scenery-opaque', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }))));
    c.addAnim(boatGroup, (t: number) => {
      boatGroup.rotation.z = Math.sin(t * 1.6) * 0.06;
      boatGroup.position.y = 0.02 + Math.sin(t * 1.6) * 0.01;
    });
  },

  // 15. Snow: snow pines, snowman, cozy snow-roof cabin, ice spikes, blue frozen pond
  snow: (c) => {
    const R = c.ctx.radius;
    // Snow-capped pine
    const pt1 = posAt(0.5, 0.65 * R);
    c.addSnowPine(pt1.x, pt1.z, 0.9);

    // Snowman
    const psm = posAt(1.8, 0.60 * R);
    c.addSnowman(psm.x, psm.z, 0.9);

    // Cozy log cabin with snow roof
    const pc = posAt(4.8, 0.62 * R);
    const yc = c.getSurfaceY(pc.x, pc.z);
    c.addOpaque(makeBox(0.24, 0.18, 0.20, pc.x, yc + 0.09, pc.z, 0.6), 0x6e4a2c);
    c.addOpaque(makeCone(0.20, 0.14, 4, pc.x, yc + 0.24, pc.z, 0.6 + Math.PI / 4), 0xffffff);
    c.addOpaque(makeBox(0.05, 0.22, 0.05, pc.x + 0.08, yc + 0.20, pc.z, 0.6), 0x555555);

    // Ice spikes
    const pi1 = posAt(2.8, 0.65 * R);
    c.addGlow(makeCone(0.06, 0.28, 5, pi1.x, c.getSurfaceY(pi1.x, pi1.z) + 0.14, pi1.z), 0x8fe0ff);

    if (!c.ctx.locked) {
      const pt2 = posAt(3.6, 0.68 * R);
      c.addSnowPine(pt2.x, pt2.z, 0.75);
      // Frozen ice pond
      const ppond = posAt(2.2, 0.55 * R);
      const ypond = c.getSurfaceY(ppond.x, ppond.z);
      c.addGlow(makeCylinder(0.14, 0.14, 0.01, 7, ppond.x, ypond + 0.01, ppond.z), 0x6fb8e8);
    }
  },

  // 16. Echo: cavern rock arch, stalagmites, dim glowing crystals, floating echo wisps
  echo: (c) => {
    const R = c.ctx.radius;
    // Cavern rock archway
    const pa = posAt(0.5, 0.65 * R);
    const ya = c.getSurfaceY(pa.x, pa.z);
    c.addOpaque(makeBox(0.09, 0.32, 0.09, pa.x - 0.12, ya + 0.16, pa.z, 0.5), c.ctx.palette.cliffDark);
    c.addOpaque(makeBox(0.09, 0.32, 0.09, pa.x + 0.12, ya + 0.16, pa.z, 0.5), c.ctx.palette.cliffDark);
    c.addOpaque(makeBox(0.33, 0.09, 0.09, pa.x, ya + 0.32, pa.z, 0.5), c.ctx.palette.cliff);

    // Stalagmites
    const ps1 = posAt(2.0, 0.62 * R);
    c.addOpaque(makeCone(0.07, 0.30, 5, ps1.x, c.getSurfaceY(ps1.x, ps1.z) + 0.15, ps1.z), c.ctx.palette.cliff);
    const ps2 = posAt(3.5, 0.68 * R);
    c.addOpaque(makeCone(0.06, 0.24, 5, ps2.x, c.getSurfaceY(ps2.x, ps2.z) + 0.12, ps2.z), c.ctx.palette.cliffDark);

    // Glowing crystal clusters
    const pc1 = posAt(1.3, 0.55 * R);
    c.addCrystalSpike(pc1.x, pc1.z, 0.8, '#7FA8FF', 0.2, 0);

    if (!c.ctx.locked) {
      const ps3 = posAt(4.8, 0.65 * R);
      c.addOpaque(makeCone(0.06, 0.26, 5, ps3.x, c.getSurfaceY(ps3.x, ps3.z) + 0.13, ps3.z), c.ctx.palette.cliff);
      const pc2 = posAt(5.6, 0.60 * R);
      c.addCrystalSpike(pc2.x, pc2.z, 0.85, '#9FB0FF', -0.15, 0);
    }

    // Animated floating echo wisps
    const wispGroup = new THREE.Group();
    const wisps: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i++) {
      const ang = 2.5 + i * 1.4;
      const p = posAt(ang, 0.55 * R);
      const geo = new THREE.SphereGeometry(0.025, 5, 4);
      prepareGeo(geo, 0x9fb0ff, c.ctx.dim);
      const m = new THREE.Mesh(geo, getSceneryMat('scenery-glow', () => new THREE.MeshBasicMaterial({ vertexColors: true })));
      m.position.set(p.x, c.getSurfaceY(p.x, p.z) + 0.25, p.z);
      m.userData = { baseY: c.getSurfaceY(p.x, p.z) + 0.25, phase: i * 2.0 };
      wispGroup.add(m);
      wisps.push(m);
    }
    c.addAnim(wispGroup, (t: number) => {
      for (const w of wisps) {
        w.position.y = (w.userData.baseY as number) + Math.sin(t * 2 + (w.userData.phase as number)) * 0.04;
      }
    });
  },

  // 17. Crystal: large tilted crystals, crystal spire, pulsing amethyst geodes
  crystal: (c) => {
    const R = c.ctx.radius;
    // Tilted crystal clusters
    const pc1 = posAt(0.5, 0.65 * R);
    c.addCrystalSpike(pc1.x, pc1.z, 1.2, '#9F7FFF', 0.35, 0);
    const pc2 = posAt(2.2, 0.62 * R);
    c.addCrystalSpike(pc2.x, pc2.z, 1.0, '#5AF5FF', -0.3, 0.2);

    // Crystal spire obelisk
    const po = posAt(3.4, 0.60 * R);
    const yo = c.getSurfaceY(po.x, po.z);
    c.addGlow(makeCylinder(0.02, 0.08, 0.45, 6, po.x, yo + 0.225, po.z), 0xe0d0ff);

    if (!c.ctx.locked) {
      const pc3 = posAt(4.5, 0.68 * R);
      c.addCrystalSpike(pc3.x, pc3.z, 0.9, '#FF80AB', 0.2, -0.3);
      const pb = posAt(2.8, 0.70 * R);
      c.addRock(pb.x, pb.z, 0.14, 0.12, 0.14, 0.5, 0x4f3fa0);
    }

    // Animated pulsing amethyst nodes
    const pulseGroup = new THREE.Group();
    const pn = posAt(1.5, 0.55 * R);
    const yn = c.getSurfaceY(pn.x, pn.z);
    pulseGroup.position.set(pn.x, yn, pn.z);
    const nodeGeo = makeCone(0.08, 0.20, 6, 0, 0.10, 0);
    prepareGeo(nodeGeo, 0x9f7fff, c.ctx.dim);
    const nodeMesh = new THREE.Mesh(nodeGeo, getSceneryMat('scenery-glow', () => new THREE.MeshBasicMaterial({ vertexColors: true })));
    pulseGroup.add(nodeMesh);
    c.addAnim(pulseGroup, (t: number) => {
      const s = 1 + Math.sin(t * 3.5) * 0.12;
      nodeMesh.scale.set(s, s * 1.05, s);
    });
  },

  // 18. Ruins: broken fluted columns, crumbling stone arch, stairs, stone statue, mossy blocks
  ruins: (c) => {
    const R = c.ctx.radius;
    // Broken column
    const pc1 = posAt(0.5, 0.65 * R);
    const yc1 = c.getSurfaceY(pc1.x, pc1.z);
    c.addOpaque(makeCylinder(0.05, 0.055, 0.26, 8, pc1.x, yc1 + 0.13, pc1.z), c.ctx.palette.topEdge);
    c.addOpaque(makeBox(0.08, 0.04, 0.08, pc1.x + 0.08, yc1 + 0.02, pc1.z), c.ctx.palette.topEdge);

    // Ruined arch
    const pa = posAt(3.5, 0.65 * R);
    const ya = c.getSurfaceY(pa.x, pa.z);
    c.addOpaque(makeBox(0.08, 0.30, 0.08, pa.x - 0.12, ya + 0.15, pa.z, 0.8), c.ctx.palette.cliff);
    c.addOpaque(makeBox(0.08, 0.22, 0.08, pa.x + 0.12, ya + 0.11, pa.z, 0.8), c.ctx.palette.cliff);
    c.addOpaque(makeBox(0.24, 0.06, 0.08, pa.x - 0.04, ya + 0.30, pa.z, 0.8), c.ctx.palette.cliff);

    // Stone stairs
    const ps = posAt(4.8, 0.60 * R);
    const ys = c.getSurfaceY(ps.x, ps.z);
    c.addOpaque(makeBox(0.20, 0.04, 0.22, ps.x, ys + 0.02, ps.z, 0.4), c.ctx.palette.cliffDark);
    c.addOpaque(makeBox(0.16, 0.04, 0.16, ps.x, ys + 0.06, ps.z, 0.4), c.ctx.palette.cliff);

    if (!c.ctx.locked) {
      // Column 2
      const pc2 = posAt(2.0, 0.62 * R);
      const yc2 = c.getSurfaceY(pc2.x, pc2.z);
      c.addOpaque(makeCylinder(0.05, 0.05, 0.16, 8, pc2.x, yc2 + 0.08, pc2.z, 0, 0.2, 0), c.ctx.palette.topEdge);
      // Ancient stone bust
      const pbust = posAt(1.2, 0.55 * R);
      const ybust = c.getSurfaceY(pbust.x, pbust.z);
      c.addOpaque(makeSphere(0.07, 6, 5, pbust.x, ybust + 0.05, pbust.z), c.ctx.palette.cliff);
      // Mossy block
      const pm = posAt(2.8, 0.68 * R);
      c.addRock(pm.x, pm.z, 0.15, 0.10, 0.12, 0.2, 0x6a8a5a);
    }
  },

  // 19. Cloud: mini cloud castle with gold spires, rainbow arch, puffy cloud mounds, bobbing airship
  cloud: (c) => {
    const R = c.ctx.radius;
    // Mini cloud castle
    const pc = posAt(0.6, 0.65 * R);
    const yc = c.getSurfaceY(pc.x, pc.z);
    c.addOpaque(makeCylinder(0.12, 0.14, 0.26, 8, pc.x, yc + 0.13, pc.z), 0xffffff);
    c.addGlow(makeCone(0.14, 0.14, 8, pc.x, yc + 0.33, pc.z), 0xffd700);
    c.addOpaque(makeCylinder(0.05, 0.05, 0.32, 6, pc.x + 0.12, yc + 0.16, pc.z), 0xf5f8ff);
    c.addGlow(makeCone(0.06, 0.10, 6, pc.x + 0.12, yc + 0.37, pc.z), 0xffd700);

    // Rainbow arch
    const pr = posAt(2.8, 0.72 * R);
    const yr = c.getSurfaceY(pr.x, pr.z);
    c.addGlow(makeTorus(0.24, 0.012, 4, 16, pr.x, yr + 0.18, pr.z, Math.PI / 2.5), 0xff4081);
    c.addGlow(makeTorus(0.22, 0.012, 4, 16, pr.x, yr + 0.17, pr.z, Math.PI / 2.5), 0xffeb3b);
    c.addGlow(makeTorus(0.20, 0.012, 4, 16, pr.x, yr + 0.16, pr.z, Math.PI / 2.5), 0x00e5ff);

    // Cloud mounds
    const pm1 = posAt(1.8, 0.55 * R);
    const ym1 = c.getSurfaceY(pm1.x, pm1.z);
    c.addOpaque(makeSphere(0.12, 7, 6, pm1.x, ym1 + 0.06, pm1.z, 1.2, 0.8, 1.0), 0xffffff);

    if (!c.ctx.locked) {
      const pm2 = posAt(4.6, 0.62 * R);
      const ym2 = c.getSurfaceY(pm2.x, pm2.z);
      c.addOpaque(makeSphere(0.10, 7, 6, pm2.x, ym2 + 0.05, pm2.z, 1.1, 0.8, 1.0), 0xffffff);
    }

    // Animated bobbing airship
    const airshipGroup = new THREE.Group();
    const pap = posAt(3.0, 0.72 * R);
    const baseY = c.getSurfaceY(pap.x, pap.z) + 0.35;
    airshipGroup.position.set(pap.x, baseY, pap.z);
    airshipGroup.rotation.y = 1.2;
    const balloonGeo = makeSphere(0.10, 8, 7, 0, 0.08, 0, 1.4, 0.9, 0.9);
    prepareGeo(balloonGeo, 0xe8f0fe, c.ctx.dim);
    airshipGroup.add(new THREE.Mesh(balloonGeo, getSceneryMat('scenery-opaque', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }))));
    const gondolaGeo = makeBox(0.07, 0.04, 0.05, 0, -0.04, 0);
    prepareGeo(gondolaGeo, 0x946038, c.ctx.dim);
    airshipGroup.add(new THREE.Mesh(gondolaGeo, getSceneryMat('scenery-opaque', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }))));
    c.addAnim(airshipGroup, (t: number) => {
      airshipGroup.position.y = baseY + Math.sin(t * 1.6) * 0.035;
      airshipGroup.rotation.y = 1.2 + Math.sin(t * 0.8) * 0.06;
    });
  },

  // 20. Abyss: deep cyan crystals, glowing corals, dark tentacles, glowing fissures, rising bubbles
  abyss: (c) => {
    const R = c.ctx.radius;
    // Deep glowing crystal
    const pc1 = posAt(0.5, 0.65 * R);
    c.addCrystalSpike(pc1.x, pc1.z, 1.1, '#3FF0FF', 0.25, 0);

    // Glowing corals
    const pco1 = posAt(1.8, 0.60 * R);
    const yco1 = c.getSurfaceY(pco1.x, pco1.z);
    c.addGlow(makeCone(0.08, 0.22, 5, pco1.x, yco1 + 0.11, pco1.z), 0xff4081);

    // Dark tentacles curling up
    const pt1 = posAt(2.6, 0.65 * R);
    const yt1 = c.getSurfaceY(pt1.x, pt1.z);
    c.addOpaque(makeTorus(0.10, 0.03, 5, 8, pt1.x, yt1 + 0.08, pt1.z, 0.6, 0, 0.4), 0x0a0f22);

    // Glowing fissure line
    const pf1 = posAt(4.0, 0.68 * R);
    c.addGlow(makeBox(0.05, 0.015, 0.28, pf1.x, c.getSurfaceY(pf1.x, pf1.z), pf1.z, 0.8), 0x3ff0ff);

    if (!c.ctx.locked) {
      const pc2 = posAt(3.2, 0.68 * R);
      c.addCrystalSpike(pc2.x, pc2.z, 0.9, '#3FF0FF', -0.2, 0.2);
      const pco2 = posAt(4.6, 0.62 * R);
      const yco2 = c.getSurfaceY(pco2.x, pco2.z);
      c.addGlow(makeCone(0.07, 0.18, 5, pco2.x, yco2 + 0.09, pco2.z), 0x00e5ff);
      const pt2 = posAt(5.4, 0.65 * R);
      const yt2 = c.getSurfaceY(pt2.x, pt2.z);
      c.addOpaque(makeTorus(0.09, 0.025, 5, 8, pt2.x, yt2 + 0.07, pt2.z, 0.4, 0, -0.5), 0x0a0f22);
    }

    // Animated rising bubbles
    const bubbleGroup = new THREE.Group();
    const bubbles: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i++) {
      const ang = 0.8 + i * 2.1;
      const p = posAt(ang, 0.58 * R);
      const baseY = c.getSurfaceY(p.x, p.z);
      const geo = new THREE.SphereGeometry(0.025, 6, 5);
      prepareGeo(geo, 0x7fe3ff, c.ctx.dim);
      const m = new THREE.Mesh(geo, getSceneryMat('scenery-glow', () => new THREE.MeshBasicMaterial({ vertexColors: true })));
      m.position.set(p.x, baseY, p.z);
      m.userData = { p, baseY, phase: i * 0.33 };
      bubbleGroup.add(m);
      bubbles.push(m);
    }
    c.addAnim(bubbleGroup, (t: number) => {
      for (const b of bubbles) {
        const prog = ((t * 0.4 + (b.userData.phase as number)) % 1);
        b.position.y = (b.userData.baseY as number) + prog * 0.35;
        b.position.x = (b.userData.p as { x: number }).x + Math.sin(t * 3 + (b.userData.phase as number)) * 0.01;
        b.scale.setScalar(0.5 + prog * 0.6);
      }
    });
  },

  // 21. Summit: flagpole, mountaineering tent, snow-covered jagged crags, carved trail steps, cairn beacon
  summit: (c) => {
    const R = c.ctx.radius;
    // Mountaineering expedition tent
    const pt = posAt(2.0, 0.62 * R);
    const yt = c.getSurfaceY(pt.x, pt.z);
    c.addOpaque(makeCone(0.16, 0.14, 4, pt.x, yt + 0.07, pt.z, Math.PI / 4), 0xff6a00);

    // Jagged snow-covered crags
    const pr1 = posAt(3.2, 0.68 * R);
    const yr1 = c.getSurfaceY(pr1.x, pr1.z);
    c.addOpaque(makeCone(0.12, 0.36, 5, pr1.x, yr1 + 0.18, pr1.z), c.ctx.palette.cliff);
    c.addOpaque(makeCone(0.08, 0.12, 5, pr1.x, yr1 + 0.30, pr1.z), 0xffffff);

    // Stone steps
    const ps = posAt(1.2, 0.55 * R);
    const ys = c.getSurfaceY(ps.x, ps.z);
    c.addOpaque(makeBox(0.14, 0.03, 0.08, ps.x, ys + 0.015, ps.z, 0.3), c.ctx.palette.cliffDark);
    c.addOpaque(makeBox(0.12, 0.03, 0.08, ps.x + 0.04, ys + 0.045, ps.z + 0.04, 0.3), c.ctx.palette.cliff);

    // Cairn beacon
    const pcn = posAt(2.7, 0.58 * R);
    const ycn = c.getSurfaceY(pcn.x, pcn.z);
    c.addOpaque(makeCone(0.08, 0.16, 6, pcn.x, ycn + 0.08, pcn.z), c.ctx.palette.cliff);
    c.addGlow(makeSphere(0.035, 6, 5, pcn.x, ycn + 0.19, pcn.z), 0xffb347);

    if (!c.ctx.locked) {
      const pr2 = posAt(4.4, 0.65 * R);
      const yr2 = c.getSurfaceY(pr2.x, pr2.z);
      c.addOpaque(makeCone(0.10, 0.28, 5, pr2.x, yr2 + 0.14, pr2.z), c.ctx.palette.cliff);
      c.addOpaque(makeCone(0.07, 0.10, 5, pr2.x, yr2 + 0.23, pr2.z), 0xffffff);
      const pr3 = posAt(5.6, 0.68 * R);
      c.addRock(pr3.x, pr3.z, 0.15, 0.12, 0.14, 0.4, 0xffffff);
    }

    // Animated summit flagpole with waving red flag
    const pf = posAt(0.5, 0.65 * R);
    const yf = c.getSurfaceY(pf.x, pf.z);
    const flagGroup = new THREE.Group();
    flagGroup.position.set(pf.x, yf, pf.z);
    const pole = makeCylinder(0.012, 0.016, 0.42, 5, 0, 0.21, 0);
    prepareGeo(pole, 0x44444a, c.ctx.dim);
    flagGroup.add(new THREE.Mesh(pole, getSceneryMat('scenery-opaque', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }))));
    const cloth = makeBox(0.16, 0.09, 0.008, 0.08, 0.35, 0);
    prepareGeo(cloth, 0xdd2222, c.ctx.dim);
    const clothMesh = new THREE.Mesh(cloth, getSceneryMat('scenery-opaque', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 })));
    flagGroup.add(clothMesh);
    c.addAnim(flagGroup, (t: number) => {
      clothMesh.rotation.y = Math.sin(t * 5.0) * 0.40;
      clothMesh.position.z = Math.sin(t * 5.0) * 0.02;
    });
  },

  // 22. TimeTemple: twin golden columns, ceremonial hourglass, rotating armillary rings, golden braziers
  timeTemple: (c) => {
    const R = c.ctx.radius;
    // Twin golden columns
    const p1 = posAt(0.5, 0.65 * R);
    const y1 = c.getSurfaceY(p1.x, p1.z);
    c.addOpaque(makeCylinder(0.04, 0.045, 0.34, 8, p1.x - 0.08, y1 + 0.17, p1.z), 0xd4af37);
    c.addOpaque(makeBox(0.08, 0.03, 0.08, p1.x - 0.08, y1 + 0.35, p1.z), 0xd4af37);
    c.addOpaque(makeCylinder(0.04, 0.045, 0.34, 8, p1.x + 0.08, y1 + 0.17, p1.z), 0xd4af37);
    c.addOpaque(makeBox(0.08, 0.03, 0.08, p1.x + 0.08, y1 + 0.35, p1.z), 0xd4af37);
    c.addOpaque(makeBox(0.28, 0.04, 0.10, p1.x, y1 + 0.38, p1.z), 0xd4af37);

    // Large ceremonial hourglass
    const ph = posAt(2.2, 0.62 * R);
    const yh = c.getSurfaceY(ph.x, ph.z);
    c.addOpaque(makeCylinder(0.08, 0.08, 0.02, 8, ph.x, yh + 0.01, ph.z), 0xd4af37);
    c.addOpaque(makeCylinder(0.08, 0.08, 0.02, 8, ph.x, yh + 0.25, ph.z), 0xd4af37);
    c.addGlow(makeCone(0.06, 0.11, 8, ph.x, yh + 0.07, ph.z), 0xffd700);
    c.addGlow(makeCone(0.06, 0.11, 8, ph.x, yh + 0.18, ph.z, 0, Math.PI, 0), 0xffd700);

    // Golden brazier
    const pb1 = posAt(1.4, 0.58 * R);
    const yb1 = c.getSurfaceY(pb1.x, pb1.z);
    c.addOpaque(makeCylinder(0.05, 0.03, 0.14, 6, pb1.x, yb1 + 0.07, pb1.z), 0xd4af37);
    c.addGlow(makeCone(0.04, 0.08, 5, pb1.x, yb1 + 0.18, pb1.z), 0xffaa00);

    if (!c.ctx.locked) {
      const pb2 = posAt(5.2, 0.58 * R);
      const yb2 = c.getSurfaceY(pb2.x, pb2.z);
      c.addOpaque(makeCylinder(0.05, 0.03, 0.14, 6, pb2.x, yb2 + 0.07, pb2.z), 0xd4af37);
      c.addGlow(makeCone(0.04, 0.08, 5, pb2.x, yb2 + 0.18, pb2.z), 0xffaa00);
      // Tiered golden plinth steps
      const pstep = posAt(4.4, 0.62 * R);
      const ystep = c.getSurfaceY(pstep.x, pstep.z);
      c.addOpaque(makeBox(0.20, 0.03, 0.16, pstep.x, ystep + 0.015, pstep.z, 0.5), 0xd4af37);
      c.addOpaque(makeBox(0.16, 0.03, 0.12, pstep.x, ystep + 0.045, pstep.z, 0.5), 0xf5e0a0);
    }

    // Rotating astrolabe / armillary rings
    const ringsGroup = new THREE.Group();
    const pring = posAt(3.6, 0.65 * R);
    const yring = c.getSurfaceY(pring.x, pring.z) + 0.18;
    ringsGroup.position.set(pring.x, yring, pring.z);
    c.addOpaque(makeCylinder(0.04, 0.06, 0.18, 8, pring.x, yring - 0.09, pring.z), 0xd4af37);
    const ring1Geo = new THREE.TorusGeometry(0.09, 0.012, 6, 16);
    prepareGeo(ring1Geo, 0xffd700, c.ctx.dim);
    const ring1 = new THREE.Mesh(ring1Geo, getSceneryMat('scenery-glow', () => new THREE.MeshBasicMaterial({ vertexColors: true })));
    ringsGroup.add(ring1);
    const ring2Geo = new THREE.TorusGeometry(0.065, 0.01, 6, 16);
    prepareGeo(ring2Geo, 0xffe27a, c.ctx.dim);
    const ring2 = new THREE.Mesh(ring2Geo, getSceneryMat('scenery-glow', () => new THREE.MeshBasicMaterial({ vertexColors: true })));
    ringsGroup.add(ring2);
    c.addAnim(ringsGroup, (t: number) => {
      ring1.rotation.y = t * 1.6;
      ring1.rotation.x = t * 0.5;
      ring2.rotation.x = t * 1.8;
      ring2.rotation.z = t * 0.8;
    });
  },
};

// ────────────────────────────── Main Scenery Factory ─────────────────────────
export function buildScenery(id: BiomeId, ctx: SceneryContext): SceneryResult {
  const style = terrainStyleFor(id);
  const collector = new SceneryCollector(ctx, style);

  const builder = BIOME_BUILDERS[id] ?? BIOME_BUILDERS.village;
  builder(collector);

  let mergedOpaque: THREE.BufferGeometry | null = null;
  if (collector.opaqueGeos.length > 0) {
    mergedOpaque = mergeGeometries(collector.opaqueGeos, false);
    for (const g of collector.opaqueGeos) g.dispose();
    if (mergedOpaque) {
      const mat = getSceneryMat('scenery-opaque', () => new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.7,
        metalness: 0.1,
      }));
      collector.group.add(new THREE.Mesh(mergedOpaque, mat));
    }
  }

  let mergedGlow: THREE.BufferGeometry | null = null;
  if (collector.glowGeos.length > 0) {
    mergedGlow = mergeGeometries(collector.glowGeos, false);
    for (const g of collector.glowGeos) g.dispose();
    if (mergedGlow) {
      const mat = getSceneryMat('scenery-glow', () => new THREE.MeshBasicMaterial({
        vertexColors: true,
      }));
      collector.group.add(new THREE.Mesh(mergedGlow, mat));
    }
  }

  const animate = (t: number): void => {
    for (const part of collector.animParts) {
      part.update(t);
    }
  };

  const dispose = (): void => {
    if (mergedOpaque) mergedOpaque.dispose();
    if (mergedGlow) mergedGlow.dispose();
    for (const part of collector.animParts) {
      if (part.dispose) part.dispose();
      part.mesh.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.geometry?.dispose();
        }
      });
    }
  };

  return { group: collector.group, animate, dispose };
}
