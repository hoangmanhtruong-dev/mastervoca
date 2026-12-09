/**
 * Build 3D island dioramas: cliff base, terrain top, flora, floating rocks,
 * state-based effects (glow pillars, lock, mist overlay).
 *
 * Pure factory functions – no DOM access at module level.
 */
import * as THREE from 'three';
import type { Biome } from '@/lib/games/adventureBiomes';
import type { IslandState } from '../AdventureMap3D';
import { terrainStyleFor, buildScenery, disposeSceneryCaches } from './scenery';

// ────────────────────────────── geometry / material cache ──────────────────────
interface GeoCache {
  cone: THREE.ConeGeometry;
  cylinder: THREE.CylinderGeometry;
  sphere: THREE.SphereGeometry;
  box: THREE.BoxGeometry;
  plane: THREE.PlaneGeometry;
  torus: THREE.TorusGeometry;
}

let _geoCache: GeoCache | null = null;
function geoCache(): GeoCache {
  if (!_geoCache) {
    _geoCache = {
      cone: new THREE.ConeGeometry(1, 1, 6),
      cylinder: new THREE.CylinderGeometry(1, 1, 1, 8),
      sphere: new THREE.SphereGeometry(1, 6, 5),
      box: new THREE.BoxGeometry(1, 1, 1),
      plane: new THREE.PlaneGeometry(1, 1),
      torus: new THREE.TorusGeometry(1, 0.08, 8, 24),
    };
  }
  return _geoCache;
}

const _matCache = new Map<string, THREE.Material>();
function cachedMat(key: string, factory: () => THREE.Material): THREE.Material {
  let m = _matCache.get(key);
  if (!m) {
    m = factory();
    _matCache.set(key, m);
  }
  return m;
}

/** Dispose all cached geometries and materials. */
export function disposeIslandCaches(): void {
  if (_geoCache) {
    Object.values(_geoCache).forEach((g) => (g as THREE.BufferGeometry).dispose());
    _geoCache = null;
  }
  _matCache.forEach((m) => m.dispose());
  _matCache.clear();
  disposeSceneryCaches();
}

// ────────────────────────────── deterministic pseudo-random ──────────────────
function seedRand(seed: number): () => number {
  let s = Math.abs(seed * 2654435761) | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ────────────────────────────── hex color helpers ────────────────────────────
function hexToInt(hex: string): number {
  return parseInt(hex.replace('#', ''), 16);
}

function dimColor(hex: string, factor: number): number {
  const c = hexToInt(hex);
  const r = Math.round(((c >> 16) & 0xff) * factor);
  const g = Math.round(((c >> 8) & 0xff) * factor);
  const b = Math.round((c & 0xff) * factor);
  return (r << 16) | (g << 8) | b;
}

// ────────────────────────────── main island builder ──────────────────────────
export interface IslandMesh {
  group: THREE.Group;
  /** Objects that respond to raycasting (for click detection) */
  pickTargets: THREE.Object3D[];
  /** Call each frame with elapsed time for bobbing & fx animations */
  animate: (t: number, dt: number) => void;
  /** Update visual state without rebuilding geometry */
  setSelected: (selected: boolean) => void;
}

export function buildIsland(
  index: number,
  biome: Biome,
  state: IslandState,
  landmarkScale: number,
  isLastIsland: boolean,
): IslandMesh {
  const palette = biome.palette;
  const g = geoCache();
  const group = new THREE.Group();
  const pickTargets: THREE.Object3D[] = [];
  const rng = seedRand(index * 137 + 42);
  const animParts: { obj: THREE.Object3D; type: 'bob' | 'pulse' | 'rotate'; speed: number; offset: number }[] = [];

  const baseRadius = (isLastIsland ? 1.25 : 1.0) * landmarkScale;
  const isLocked = state === 'locked';
  const isDone = state === 'done';
  const colorMul = isLocked ? 0.5 : 1.0;

  const style = terrainStyleFor(biome.id);

  // ─── Layer 1: Floating rocks underneath ─────────────────────
  const rockCount = isLocked ? 2 : 2 + Math.floor(rng() * 2);
  const frockGeo = style.cliffKind === 'cloud' ? g.sphere : (style.cliffKind === 'crystal' ? g.cone : g.box);
  for (let i = 0; i < rockCount; i++) {
    const rock = new THREE.Mesh(
      frockGeo,
      cachedMat(`frock-${palette.cliffDark}-${isLocked}-${style.cliffKind}`, () => new THREE.MeshStandardMaterial({
        color: dimColor(palette.cliffDark, isLocked ? 0.4 : 0.7),
        roughness: 0.85,
      })),
    );
    const sz = 0.08 + rng() * 0.12;
    rock.scale.set(sz * 1.3, sz, sz * 1.1);
    rock.position.set(
      (rng() - 0.5) * baseRadius * 0.8,
      -0.7 - rng() * 0.5,
      (rng() - 0.5) * baseRadius * 0.8,
    );
    rock.rotation.set(rng() * 0.5, rng() * Math.PI, rng() * 0.5);
    group.add(rock);
    animParts.push({ obj: rock, type: 'bob', speed: 0.8 + rng() * 0.4, offset: rng() * Math.PI * 2 });
  }

  // Fake shadow underneath (translucent disc)
  const shadowMat = cachedMat('shadow', () => new THREE.MeshBasicMaterial({
    color: 0x000000, transparent: true, opacity: 0.18, depthWrite: false,
  }));
  const shadow = new THREE.Mesh(g.plane, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.scale.set(baseRadius * 1.8, baseRadius * 1.8, 1);
  shadow.position.y = -1.2;
  shadow.renderOrder = -1;
  group.add(shadow);

  // ─── Layer 2: Cliff base ────────────────────────────────────
  const topR = baseRadius * style.topRadius * 0.95;
  const botR = topR * style.cliffTaper;

  if (style.cliffKind === 'cloud') {
    // Cloud island: puffy spheres underneath
    const mainCloudGeo = new THREE.SphereGeometry(topR * 0.75, style.cliffSides, 6);
    const cloudMat = cachedMat(`cloud-cliff-${palette.cliff}-${isLocked}`, () => new THREE.MeshStandardMaterial({
      color: dimColor(palette.cliff, colorMul),
      roughness: 0.9,
    }));
    const mainCloud = new THREE.Mesh(mainCloudGeo, cloudMat);
    mainCloud.scale.set(1.1, 0.65, 1.1);
    mainCloud.position.y = -0.38;
    group.add(mainCloud);
    pickTargets.push(mainCloud);

    const puffCount = isLocked ? 4 : 6;
    for (let i = 0; i < puffCount; i++) {
      const ang = (i / puffCount) * Math.PI * 2 + rng() * 0.3;
      const dist = topR * (0.35 + rng() * 0.35);
      const px = Math.cos(ang) * dist;
      const pz = Math.sin(ang) * dist;
      const sz = 0.22 + rng() * 0.16;
      const puff = new THREE.Mesh(g.sphere, cloudMat);
      puff.scale.set(sz * baseRadius, sz * baseRadius * 0.8, sz * baseRadius);
      puff.position.set(px, -0.35 - rng() * 0.25, pz);
      group.add(puff);
    }
  } else if (style.cliffKind === 'ice') {
    // Ice: sharp faceted cone + icicles
    const iceGeo = new THREE.CylinderGeometry(topR * 0.95, botR * 0.45, 1.1, style.cliffSides, 1);
    const iceMat = cachedMat(`ice-cliff-${palette.cliff}-${isLocked}`, () => new THREE.MeshStandardMaterial({
      color: dimColor(palette.cliff, colorMul),
      roughness: 0.2,
      metalness: 0.25,
    }));
    const iceCliff = new THREE.Mesh(iceGeo, iceMat);
    iceCliff.position.y = -0.55;
    group.add(iceCliff);
    pickTargets.push(iceCliff);

    const icicleCount = isLocked ? 2 : 4;
    for (let i = 0; i < icicleCount; i++) {
      const ang = (i / icicleCount) * Math.PI * 2 + rng() * 0.4;
      const dist = topR * 0.55;
      const px = Math.cos(ang) * dist;
      const pz = Math.sin(ang) * dist;
      const icicle = new THREE.Mesh(g.cone, iceMat);
      icicle.scale.set(0.08, 0.45, 0.08);
      icicle.rotation.x = Math.PI;
      icicle.position.set(px, -0.9 - rng() * 0.2, pz);
      group.add(icicle);
    }
  } else if (style.cliffKind === 'crystal') {
    // Crystal: faceted prismatic cliff + downward crystal facets
    const crysGeo = new THREE.CylinderGeometry(topR * 0.95, botR, 0.95, style.cliffSides, 1);
    const crysMat = cachedMat(`crys-cliff-${palette.cliff}-${isLocked}`, () => new THREE.MeshStandardMaterial({
      color: dimColor(palette.cliff, colorMul),
      roughness: 0.25,
      metalness: 0.35,
    }));
    const crysCliff = new THREE.Mesh(crysGeo, crysMat);
    crysCliff.position.y = -0.48;
    group.add(crysCliff);
    pickTargets.push(crysCliff);

    const shardCount = isLocked ? 2 : 4;
    for (let i = 0; i < shardCount; i++) {
      const ang = (i / shardCount) * Math.PI * 2 + 0.3;
      const px = Math.cos(ang) * (topR * 0.75);
      const pz = Math.sin(ang) * (topR * 0.75);
      const shard = new THREE.Mesh(g.cone, crysMat);
      shard.scale.set(0.12, 0.5, 0.12);
      shard.rotation.set(0.4 * Math.sin(ang), 0, 0.4 * Math.cos(ang));
      shard.position.set(px, -0.65, pz);
      group.add(shard);
    }
  } else if (style.cliffKind === 'lava') {
    // Lava: basalt cylinder + glowing fissure band
    const lavaCliffGeo = new THREE.CylinderGeometry(topR * 0.95, botR, 0.9, style.cliffSides, 1);
    const lavaMat = cachedMat(`lava-cliff-${palette.cliff}-${isLocked}`, () => new THREE.MeshStandardMaterial({
      color: dimColor(palette.cliff, colorMul),
      roughness: 0.85,
    }));
    const lavaCliff = new THREE.Mesh(lavaCliffGeo, lavaMat);
    lavaCliff.position.y = -0.45;
    group.add(lavaCliff);
    pickTargets.push(lavaCliff);

    // Glowing fissure band
    const veinGeo = new THREE.TorusGeometry(topR * 0.72, 0.035, 4, style.cliffSides);
    const veinMat = cachedMat(`lava-vein-${isLocked}`, () => new THREE.MeshBasicMaterial({
      color: isLocked ? 0x882200 : 0xff4500,
    }));
    const vein = new THREE.Mesh(veinGeo, veinMat);
    vein.rotation.x = Math.PI / 2;
    vein.position.y = -0.50;
    group.add(vein);
  } else if (style.cliffKind === 'wood') {
    // Wood: upper retaining rim + timber pilings / stilts
    const deckGeo = new THREE.CylinderGeometry(topR * 0.95, topR * 0.85, 0.32, style.cliffSides, 1);
    const deckMat = cachedMat(`wood-deck-${palette.cliff}-${isLocked}`, () => new THREE.MeshStandardMaterial({
      color: dimColor(palette.cliff, colorMul),
      roughness: 0.8,
    }));
    const deck = new THREE.Mesh(deckGeo, deckMat);
    deck.position.y = -0.16;
    group.add(deck);
    pickTargets.push(deck);

    const stiltMat = cachedMat(`wood-stilt-${palette.cliffDark}-${isLocked}`, () => new THREE.MeshStandardMaterial({
      color: dimColor(palette.cliffDark, colorMul * 0.85),
      roughness: 0.85,
    }));
    const stiltCount = style.cliffSides;
    for (let i = 0; i < stiltCount; i++) {
      const ang = (i / stiltCount) * Math.PI * 2;
      const px = Math.cos(ang) * (topR * 0.78);
      const pz = Math.sin(ang) * (topR * 0.78);
      const stilt = new THREE.Mesh(g.cylinder, stiltMat);
      stilt.scale.set(0.04, 0.8, 0.04);
      stilt.position.set(px, -0.65, pz);
      group.add(stilt);
    }
  } else {
    // Rock: stepped terraces
    const rockMat1 = cachedMat(`cliff1-${palette.cliff}-${isLocked}`, () => new THREE.MeshStandardMaterial({
      color: dimColor(palette.cliff, colorMul),
      roughness: 0.75,
    }));
    const rockMat2 = cachedMat(`cliff2-${palette.cliffDark}-${isLocked}`, () => new THREE.MeshStandardMaterial({
      color: dimColor(palette.cliffDark, colorMul),
      roughness: 0.8,
    }));

    if (style.terraces >= 3) {
      // 3-4 terraces: stepped plinth
      const tierH = 0.85 / style.terraces;
      for (let t = 0; t < style.terraces; t++) {
        const frac1 = t / style.terraces;
        const frac2 = (t + 1) / style.terraces;
        const rTop = topR * (1 - frac1 * (1 - style.cliffTaper));
        const rBot = topR * (1 - frac2 * (1 - style.cliffTaper));
        const tierGeo = new THREE.CylinderGeometry(rTop * 0.95, rBot, tierH, style.cliffSides, 1);
        const tierMesh = new THREE.Mesh(tierGeo, t % 2 === 0 ? rockMat1 : rockMat2);
        tierMesh.position.y = -0.05 - (t + 0.5) * tierH;
        group.add(tierMesh);
        if (t === 0) pickTargets.push(tierMesh);
      }
    } else {
      // 2 terraces
      const cliff1 = new THREE.Mesh(
        new THREE.CylinderGeometry(topR * 0.95, topR * 0.65, 0.55, style.cliffSides, 1),
        rockMat1,
      );
      cliff1.position.y = -0.30;
      group.add(cliff1);
      pickTargets.push(cliff1);

      const cliff2 = new THREE.Mesh(
        new THREE.CylinderGeometry(topR * 0.62, botR, 0.45, Math.max(5, style.cliffSides - 1), 1),
        rockMat2,
      );
      cliff2.position.y = -0.72;
      group.add(cliff2);
    }
  }

  // ─── Layer 3: Top terrain ─────────────────────────────────
  const terrainR = baseRadius * style.topRadius;
  const topGeo = new THREE.CylinderGeometry(
    terrainR * 0.98, terrainR * 0.95, style.topThickness, style.topSides, 1,
  );
  if (style.domeHeight !== 0) {
    const pos = topGeo.attributes.position;
    const halfH = style.topThickness / 2;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      if (Math.abs(y - halfH) < 0.001) {
        const x = pos.getX(i);
        const z = pos.getZ(i);
        const dist = Math.sqrt(x * x + z * z);
        const factor = Math.max(0, 1 - (dist / terrainR) * (dist / terrainR));
        pos.setY(i, y + style.domeHeight * factor);
      }
    }
    pos.needsUpdate = true;
    topGeo.computeVertexNormals();
  }
  const topMat = cachedMat(`top-${palette.top}-${isLocked}`, () => new THREE.MeshStandardMaterial({
    color: dimColor(palette.top, colorMul),
    roughness: 0.5,
  }));
  const top = new THREE.Mesh(topGeo, topMat);
  top.position.y = 0.18 - style.topThickness / 2;
  group.add(top);
  pickTargets.push(top);

  // Bright edge bevel
  const edgeGeo = new THREE.TorusGeometry(terrainR * 0.97, 0.035, 6, style.topSides);
  const edgeMat = cachedMat(`edge-${palette.topEdge}-${isLocked}`, () => new THREE.MeshStandardMaterial({
    color: dimColor(palette.topEdge, colorMul),
    roughness: 0.3,
    emissive: hexToInt(palette.topEdge),
    emissiveIntensity: isLocked ? 0.02 : 0.08,
  }));
  const edge = new THREE.Mesh(edgeGeo, edgeMat);
  edge.rotation.x = Math.PI / 2;
  edge.position.y = 0.18;
  group.add(edge);

  // ─── Layer 4: Scenery & Biome Details ─────────────────────
  const scenery = buildScenery(biome.id, {
    palette,
    flora: biome.flora,
    radius: baseRadius,
    rng,
    dim: colorMul,
    locked: isLocked,
    done: isDone,
  });
  group.add(scenery.group);

  // ─── State effects ────────────────────────────────────────

  // Done: glowing pillar
  let pillar: THREE.Mesh | null = null;
  if (isDone) {
    const pillarGeo = new THREE.CylinderGeometry(0.04, 0.06, 2.5, 8);
    const pillarMat = new THREE.MeshBasicMaterial({
      color: hexToInt(palette.accent),
      transparent: true,
      opacity: 0.35,
    });
    pillar = new THREE.Mesh(pillarGeo, pillarMat);
    pillar.position.y = 1.25;
    group.add(pillar);
  }

  // Current: pulsing energy ring
  let pulseRing: THREE.Mesh | null = null;
  if (state === 'current' || state === 'open') {
    const ringMat = new THREE.MeshBasicMaterial({
      color: state === 'current' ? hexToInt(palette.accent) : 0x5b8cff,
      transparent: true,
      opacity: 0.5,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    pulseRing = new THREE.Mesh(g.torus, ringMat);
    pulseRing.rotation.x = Math.PI / 2;
    pulseRing.position.y = 0.02;
    pulseRing.scale.setScalar(baseRadius * 1.1);
    group.add(pulseRing);
  }

  // Locked: small lock icon (simple 3D shape)
  if (isLocked) {
    const lockBody = new THREE.Mesh(g.box, cachedMat('lock-body', () => new THREE.MeshStandardMaterial({
      color: 0x6b6b72, roughness: 0.4, metalness: 0.5,
    })));
    lockBody.scale.set(0.16, 0.13, 0.08);
    lockBody.position.y = 0.65;
    group.add(lockBody);
    const lockShackle = new THREE.Mesh(g.torus, cachedMat('lock-shackle', () => new THREE.MeshStandardMaterial({
      color: 0x8e8e93, roughness: 0.3, metalness: 0.6,
    })));
    lockShackle.scale.set(0.06, 0.06, 0.06);
    lockShackle.position.y = 0.75;
    group.add(lockShackle);

    // Mist overlay for locked islands
    const mistMat = new THREE.MeshBasicMaterial({
      color: hexToInt(palette.fog),
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
    });
    const mist = new THREE.Mesh(g.sphere, mistMat);
    mist.scale.set(baseRadius * 1.2, 0.5, baseRadius * 1.2);
    mist.position.y = 0.1;
    group.add(mist);
  }

  // Select ring (hidden by default)
  const selectRingMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const selectRing = new THREE.Mesh(g.torus, selectRingMat);
  selectRing.rotation.x = Math.PI / 2;
  selectRing.position.y = 0.18;
  selectRing.scale.setScalar(baseRadius * 1.25);
  group.add(selectRing);

  // ─── Animation ────────────────────────────────────────────
  const animate = (t: number): void => {
    // Floating rocks bob
    for (const part of animParts) {
      if (part.type === 'bob') {
        part.obj.position.y += Math.sin(t * part.speed + part.offset) * 0.001;
      }
    }
    // Pulse ring
    if (pulseRing) {
      const s = baseRadius * (1.1 + Math.sin(t * 2.5) * 0.08);
      pulseRing.scale.setScalar(s);
      (pulseRing.material as THREE.MeshBasicMaterial).opacity = 0.3 + Math.sin(t * 3) * 0.15;
    }
    // Pillar glow
    if (pillar) {
      (pillar.material as THREE.MeshBasicMaterial).opacity = 0.2 + Math.sin(t * 1.5) * 0.12;
    }
    // Scenery animations
    scenery.animate(t);
  };

  const setSelected = (selected: boolean): void => {
    selectRingMat.opacity = selected ? 0.65 : 0;
  };

  return { group, pickTargets, animate, setSelected };
}
