/**
 * Landmark (signature building) builders for the 3D adventure map.
 * Each `LandmarkKind` maps to a distinct low-poly structure.
 *
 * Pure factory functions – no DOM access at module level.
 */
import * as THREE from 'three';
import type { BiomePalette, LandmarkKind } from '@/lib/games/adventureBiomes';

// ────────────────────────────── shared geometry cache ────────────────────────
interface LmGeoCache {
  cylinder: THREE.CylinderGeometry;
  cone: THREE.ConeGeometry;
  box: THREE.BoxGeometry;
  sphere: THREE.SphereGeometry;
  torus: THREE.TorusGeometry;
}

let _lmGeo: LmGeoCache | null = null;
function geo(): LmGeoCache {
  if (!_lmGeo) {
    _lmGeo = {
      cylinder: new THREE.CylinderGeometry(1, 1, 1, 8),
      cone: new THREE.ConeGeometry(1, 1, 8),
      box: new THREE.BoxGeometry(1, 1, 1),
      sphere: new THREE.SphereGeometry(1, 6, 5),
      torus: new THREE.TorusGeometry(1, 0.06, 8, 24),
    };
  }
  return _lmGeo;
}

export function disposeLandmarkCaches(): void {
  if (_lmGeo) {
    Object.values(_lmGeo).forEach((g) => (g as THREE.BufferGeometry).dispose());
    _lmGeo = null;
  }
}

// ────────────────────────────── helpers ──────────────────────────────────────
function hexInt(hex: string): number {
  return parseInt(hex.replace('#', ''), 16);
}

function mat(color: string | number, opts?: Partial<{ roughness: number; metalness: number; emissive: number; emissiveIntensity: number; transparent: boolean; opacity: number }>): THREE.MeshStandardMaterial {
  const c = typeof color === 'string' ? hexInt(color) : color;
  return new THREE.MeshStandardMaterial({
    color: c,
    roughness: opts?.roughness ?? 0.5,
    metalness: opts?.metalness ?? 0.1,
    emissive: opts?.emissive ?? 0x000000,
    emissiveIntensity: opts?.emissiveIntensity ?? 0,
    transparent: opts?.transparent ?? false,
    opacity: opts?.opacity ?? 1,
  });
}

// ────────────────────────────── builders ─────────────────────────────────────

function buildLighthouse(p: BiomePalette): THREE.Group {
  const g = geo();
  const group = new THREE.Group();

  // Tower
  const tower = new THREE.Mesh(g.cylinder, mat(0xf5f0e8, { roughness: 0.6 }));
  tower.scale.set(0.12, 0.55, 0.12);
  tower.position.y = 0.27;
  group.add(tower);

  // Stripe ring
  const stripe = new THREE.Mesh(g.cylinder, mat(p.roof, { roughness: 0.5 }));
  stripe.scale.set(0.13, 0.06, 0.13);
  stripe.position.y = 0.35;
  group.add(stripe);

  // Lamp dome
  const lamp = new THREE.Mesh(g.sphere, mat(p.accent, { emissive: hexInt(p.accent), emissiveIntensity: 0.8, roughness: 0.2 }));
  lamp.scale.set(0.09, 0.08, 0.09);
  lamp.position.y = 0.58;
  group.add(lamp);

  // Cap
  const cap = new THREE.Mesh(g.cone, mat(p.roof, { roughness: 0.4 }));
  cap.scale.set(0.1, 0.08, 0.1);
  cap.position.y = 0.68;
  group.add(cap);

  // Animation data: blinking lamp
  group.userData.animate = (t: number) => {
    const emissive = 0.4 + Math.sin(t * 4) * 0.4;
    (lamp.material as THREE.MeshStandardMaterial).emissiveIntensity = emissive;
  };

  return group;
}

function buildWindmill(p: BiomePalette): THREE.Group {
  const g = geo();
  const group = new THREE.Group();

  // Body
  const body = new THREE.Mesh(g.cylinder, mat(0xe8dcc6, { roughness: 0.7 }));
  body.scale.set(0.14, 0.4, 0.14);
  body.position.y = 0.2;
  group.add(body);

  // Roof
  const roof = new THREE.Mesh(g.cone, mat(p.roof, { roughness: 0.5 }));
  roof.scale.set(0.16, 0.12, 0.16);
  roof.position.y = 0.46;
  group.add(roof);

  // Blades (4 blades on a pivot)
  const bladePivot = new THREE.Group();
  bladePivot.position.set(0, 0.38, 0.14);
  for (let i = 0; i < 4; i++) {
    const blade = new THREE.Mesh(g.box, mat(0xd8c8a0, { roughness: 0.6 }));
    blade.scale.set(0.02, 0.28, 0.04);
    blade.position.y = 0.14;
    const arm = new THREE.Group();
    arm.rotation.z = (i / 4) * Math.PI * 2;
    arm.add(blade);
    bladePivot.add(arm);
  }
  group.add(bladePivot);

  // Animation: spin blades
  group.userData.animate = (t: number) => {
    bladePivot.rotation.z = t * 0.8;
  };

  return group;
}

function buildCrystalTower(p: BiomePalette): THREE.Group {
  const g = geo();
  const group = new THREE.Group();

  // Base
  const base = new THREE.Mesh(g.cylinder, mat(p.cliff, { roughness: 0.6, metalness: 0.3 }));
  base.scale.set(0.1, 0.15, 0.1);
  base.position.y = 0.08;
  group.add(base);

  // Crystal spire
  const crystal = new THREE.Mesh(g.cone, mat(p.accent, { roughness: 0.1, metalness: 0.7, emissive: hexInt(p.accent), emissiveIntensity: 0.5 }));
  crystal.scale.set(0.08, 0.5, 0.08);
  crystal.position.y = 0.4;
  group.add(crystal);

  // Smaller flanking crystals
  for (let i = 0; i < 3; i++) {
    const side = new THREE.Mesh(g.cone, mat(p.accent, { roughness: 0.15, metalness: 0.6, emissive: hexInt(p.accent), emissiveIntensity: 0.35, transparent: true, opacity: 0.8 }));
    const angle = (i / 3) * Math.PI * 2;
    side.scale.set(0.04, 0.25, 0.04);
    side.position.set(Math.cos(angle) * 0.1, 0.2, Math.sin(angle) * 0.1);
    side.rotation.z = Math.cos(angle) * 0.15;
    group.add(side);
  }

  group.userData.animate = (t: number) => {
    (crystal.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.3 + Math.sin(t * 2) * 0.25;
  };

  return group;
}

function buildCamp(p: BiomePalette): THREE.Group {
  const g = geo();
  const group = new THREE.Group();

  // Tent body
  const tent = new THREE.Mesh(g.cone, mat(p.roof, { roughness: 0.7 }));
  tent.scale.set(0.2, 0.25, 0.2);
  tent.position.y = 0.12;
  group.add(tent);

  // Campfire base
  const fireBase = new THREE.Mesh(g.cylinder, mat(0x4a3a2a, { roughness: 0.9 }));
  fireBase.scale.set(0.06, 0.03, 0.06);
  fireBase.position.set(0.2, 0.02, 0.1);
  group.add(fireBase);

  // Fire flame (animated emissive)
  const flame = new THREE.Mesh(g.cone, mat(0xff6a1f, { emissive: 0xff4500, emissiveIntensity: 0.8, roughness: 0.3 }));
  flame.scale.set(0.04, 0.1, 0.04);
  flame.position.set(0.2, 0.08, 0.1);
  group.add(flame);

  group.userData.animate = (t: number) => {
    flame.scale.y = 0.08 + Math.sin(t * 8) * 0.025;
    (flame.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.6 + Math.sin(t * 6) * 0.3;
  };

  return group;
}

function buildTemple(p: BiomePalette): THREE.Group {
  const g = geo();
  const group = new THREE.Group();

  // Base platform
  const platform = new THREE.Mesh(g.box, mat(p.cliff, { roughness: 0.5 }));
  platform.scale.set(0.36, 0.06, 0.28);
  platform.position.y = 0.03;
  group.add(platform);

  // Second floor
  const floor2 = new THREE.Mesh(g.box, mat(p.cliff, { roughness: 0.5 }));
  floor2.scale.set(0.28, 0.05, 0.22);
  floor2.position.y = 0.15;
  group.add(floor2);

  // Columns
  for (let i = 0; i < 4; i++) {
    const col = new THREE.Mesh(g.cylinder, mat(0xe8dcc6, { roughness: 0.4, metalness: 0.2 }));
    col.scale.set(0.02, 0.2, 0.02);
    const cx = (i < 2 ? -0.1 : 0.1);
    const cz = (i % 2 === 0 ? -0.08 : 0.08);
    col.position.set(cx, 0.16, cz);
    group.add(col);
  }

  // Roof
  const roof = new THREE.Mesh(g.cone, mat(p.roof, { roughness: 0.5 }));
  roof.scale.set(0.22, 0.1, 0.18);
  roof.position.y = 0.32;
  group.add(roof);

  group.userData.animate = () => { /* static */ };

  return group;
}

function buildObservatory(p: BiomePalette): THREE.Group {
  const g = geo();
  const group = new THREE.Group();

  // Tower
  const tower = new THREE.Mesh(g.cylinder, mat(p.cliff, { roughness: 0.5, metalness: 0.3 }));
  tower.scale.set(0.1, 0.4, 0.1);
  tower.position.y = 0.2;
  group.add(tower);

  // Dome
  const dome = new THREE.Mesh(g.sphere, mat(p.roof, { roughness: 0.3, metalness: 0.5 }));
  dome.scale.set(0.14, 0.1, 0.14);
  dome.position.y = 0.45;
  group.add(dome);

  // Telescope pointer
  const scope = new THREE.Mesh(g.cylinder, mat(0x8a8a9a, { roughness: 0.2, metalness: 0.7 }));
  scope.scale.set(0.02, 0.15, 0.02);
  scope.position.set(0, 0.48, 0.08);
  scope.rotation.x = -0.6;
  group.add(scope);

  group.userData.animate = () => { /* static */ };

  return group;
}

function buildArchway(p: BiomePalette): THREE.Group {
  const g = geo();
  const group = new THREE.Group();

  // Two pillars
  for (let side = -1; side <= 1; side += 2) {
    const pillar = new THREE.Mesh(g.box, mat(p.cliff, { roughness: 0.5 }));
    pillar.scale.set(0.06, 0.35, 0.06);
    pillar.position.set(side * 0.12, 0.17, 0);
    group.add(pillar);
  }

  // Arch top (half torus approximation: flattened sphere)
  const arch = new THREE.Mesh(g.sphere, mat(p.cliff, { roughness: 0.5 }));
  arch.scale.set(0.18, 0.08, 0.06);
  arch.position.y = 0.38;
  group.add(arch);

  // Decorative runes (small emissive dots)
  for (let i = 0; i < 3; i++) {
    const rune = new THREE.Mesh(g.sphere, mat(p.accent, { emissive: hexInt(p.accent), emissiveIntensity: 0.5, roughness: 0.2 }));
    rune.scale.setScalar(0.015);
    rune.position.set((i - 1) * 0.08, 0.38, 0.04);
    group.add(rune);
  }

  group.userData.animate = () => { /* static */ };

  return group;
}

function buildClockTower(p: BiomePalette): THREE.Group {
  const g = geo();
  const group = new THREE.Group();

  // Tower body
  const body = new THREE.Mesh(g.box, mat(0xe8dcc6, { roughness: 0.6 }));
  body.scale.set(0.14, 0.45, 0.14);
  body.position.y = 0.22;
  group.add(body);

  // Clock face
  const face = new THREE.Mesh(g.sphere, mat(0xfffff0, { roughness: 0.3 }));
  face.scale.set(0.08, 0.08, 0.02);
  face.position.set(0, 0.36, 0.08);
  group.add(face);

  // Clock hand (minute, animated rotation)
  const hand = new THREE.Mesh(g.box, mat(0x2a2a2a));
  hand.scale.set(0.008, 0.06, 0.005);
  hand.position.set(0, 0.36, 0.09);
  const handPivot = new THREE.Group();
  handPivot.position.set(0, 0.36, 0.09);
  hand.position.set(0, 0.03, 0);
  handPivot.add(hand);
  group.add(handPivot);

  // Roof
  const roof = new THREE.Mesh(g.cone, mat(p.roof, { roughness: 0.5 }));
  roof.scale.set(0.12, 0.1, 0.12);
  roof.position.y = 0.5;
  group.add(roof);

  group.userData.animate = (t: number) => {
    handPivot.rotation.z = -t * 0.5;
  };

  return group;
}

function buildFortress(p: BiomePalette): THREE.Group {
  const g = geo();
  const group = new THREE.Group();

  // Main keep
  const keep = new THREE.Mesh(g.box, mat(p.cliff, { roughness: 0.5, metalness: 0.2 }));
  keep.scale.set(0.22, 0.3, 0.22);
  keep.position.y = 0.15;
  group.add(keep);

  // Corner turrets
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const turret = new THREE.Mesh(g.cylinder, mat(p.cliff, { roughness: 0.5, metalness: 0.2 }));
    turret.scale.set(0.05, 0.35, 0.05);
    turret.position.set(
      Math.cos(angle) * 0.14,
      0.17,
      Math.sin(angle) * 0.14,
    );
    group.add(turret);

    const merlon = new THREE.Mesh(g.cone, mat(p.roof, { roughness: 0.5 }));
    merlon.scale.set(0.06, 0.06, 0.06);
    merlon.position.set(
      Math.cos(angle) * 0.14,
      0.38,
      Math.sin(angle) * 0.14,
    );
    group.add(merlon);
  }

  // Crown / top
  const crown = new THREE.Mesh(g.cone, mat(p.roof, { roughness: 0.4 }));
  crown.scale.set(0.15, 0.1, 0.15);
  crown.position.y = 0.35;
  group.add(crown);

  group.userData.animate = () => { /* static */ };

  return group;
}

// ────────────────────────────── public API ───────────────────────────────────

const BUILDERS: Record<LandmarkKind, (p: BiomePalette) => THREE.Group> = {
  lighthouse: buildLighthouse,
  windmill: buildWindmill,
  crystalTower: buildCrystalTower,
  camp: buildCamp,
  temple: buildTemple,
  observatory: buildObservatory,
  archway: buildArchway,
  clockTower: buildClockTower,
  fortress: buildFortress,
};

/**
 * Build a landmark group for the given kind and palette.
 * The group has `userData.animate?: (t: number) => void` for per-frame updates.
 */
export function buildLandmark(kind: LandmarkKind, palette: BiomePalette): THREE.Group {
  return BUILDERS[kind](palette);
}

/**
 * Build a halo ring that orbits around the fortress (for the final boss island).
 */
export function buildHalo(palette: BiomePalette): THREE.Mesh {
  const g = geo();
  const haloMat = new THREE.MeshBasicMaterial({
    color: hexInt(palette.accent),
    transparent: true,
    opacity: 0.4,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const halo = new THREE.Mesh(g.torus, haloMat);
  halo.scale.setScalar(0.35);
  halo.position.y = 0.45;
  return halo;
}

/**
 * Call per frame for landmarks that have animation (windmill blades, clock hands, etc.)
 */
export function updateLandmark(group: THREE.Group, t: number): void {
  const fn = group.userData.animate as ((t: number) => void) | undefined;
  if (fn) fn(t);
}
