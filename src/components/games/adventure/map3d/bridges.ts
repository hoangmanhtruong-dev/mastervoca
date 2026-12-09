/**
 * 3D stepping-stone bridges between consecutive islands,
 * and the player marker (hot-air balloon).
 *
 * Pure factory functions – no DOM access at module level.
 */
import * as THREE from 'three';
import type { BiomePalette } from '@/lib/games/adventureBiomes';
import type { IslandPos } from './layout';

// ────────────────────────────── geometry cache ───────────────────────────────
let _bridgeBox: THREE.BoxGeometry | null = null;
let _bridgeSphere: THREE.SphereGeometry | null = null;
function bridgeBox(): THREE.BoxGeometry {
  if (!_bridgeBox) _bridgeBox = new THREE.BoxGeometry(1, 1, 1);
  return _bridgeBox;
}
function bridgeSphere(): THREE.SphereGeometry {
  if (!_bridgeSphere) _bridgeSphere = new THREE.SphereGeometry(1, 6, 5);
  return _bridgeSphere;
}

export function disposeBridgeCaches(): void {
  _bridgeBox?.dispose();
  _bridgeBox = null;
  _bridgeSphere?.dispose();
  _bridgeSphere = null;
}

function hexInt(hex: string): number {
  return parseInt(hex.replace('#', ''), 16);
}

// ────────────────────────────── bridge ───────────────────────────────────────

export interface BridgeMesh {
  group: THREE.Group;
  /** Per-frame animation (energy particles, glow pulsing) */
  animate: (t: number) => void;
}

/**
 * Build stepping-stone bridge between two island positions.
 * `done` = previous island completed → bright stones with accent glow.
 * `!done` = faded, semi-transparent stones.
 */
export function buildBridge(
  from: IslandPos,
  to: IslandPos,
  done: boolean,
  palette: BiomePalette,
): BridgeMesh {
  const group = new THREE.Group();
  const stoneCount = 5;
  const box = bridgeBox();

  const accentColor = hexInt(palette.accent);
  const stoneColor = done ? hexInt(palette.cliff) : 0x5a5a64;

  const stoneMat = new THREE.MeshStandardMaterial({
    color: stoneColor,
    roughness: done ? 0.5 : 0.7,
    transparent: !done,
    opacity: done ? 1 : 0.4,
  });

  const stones: THREE.Mesh[] = [];

  // Place stones along a cubic Bezier curve with a slight arc
  const midY = Math.max(from.y, to.y) + 0.6;
  const cp1 = new THREE.Vector3(
    from.x + (to.x - from.x) * 0.33,
    midY,
    from.z + (to.z - from.z) * 0.33,
  );
  const cp2 = new THREE.Vector3(
    from.x + (to.x - from.x) * 0.66,
    midY,
    from.z + (to.z - from.z) * 0.66,
  );
  const curve = new THREE.CubicBezierCurve3(
    new THREE.Vector3(from.x, from.y + 0.1, from.z),
    cp1,
    cp2,
    new THREE.Vector3(to.x, to.y + 0.1, to.z),
  );

  for (let i = 0; i < stoneCount; i++) {
    const t = (i + 0.5) / stoneCount;
    const pos = curve.getPoint(t);
    const stone = new THREE.Mesh(box, stoneMat);
    stone.scale.set(0.25, 0.08, 0.2);
    stone.position.copy(pos);
    // Rotate to face along the bridge direction
    const tangent = curve.getTangent(t);
    stone.rotation.y = Math.atan2(tangent.x, tangent.z);
    stone.rotation.z = (i % 2 === 0 ? 0.05 : -0.05); // slight wobble
    group.add(stone);
    stones.push(stone);
  }

  // Glow line for completed bridges
  let glowStones: THREE.Mesh[] | null = null;
  if (done) {
    glowStones = [];
    const glowMat = new THREE.MeshBasicMaterial({
      color: accentColor,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    });
    for (let i = 0; i < stoneCount; i++) {
      const t = (i + 0.5) / stoneCount;
      const pos = curve.getPoint(t);
      const glow = new THREE.Mesh(bridgeSphere(), glowMat);
      glow.scale.set(0.15, 0.04, 0.12);
      glow.position.copy(pos);
      glow.position.y += 0.06;
      group.add(glow);
      glowStones.push(glow);
    }
  }

  const animate = (t: number): void => {
    // Subtle bob on stones
    for (let i = 0; i < stones.length; i++) {
      stones[i].position.y = curve.getPoint((i + 0.5) / stoneCount).y + Math.sin(t * 1.2 + i * 1.3) * 0.02;
    }
    // Glow pulsing
    if (glowStones) {
      for (const gs of glowStones) {
        (gs.material as THREE.MeshBasicMaterial).opacity = 0.2 + Math.sin(t * 2.5) * 0.15;
      }
    }
  };

  return { group, animate };
}

// ────────────────────────────── player balloon ──────────────────────────────

export interface BalloonMesh {
  group: THREE.Group;
  /** Move toward target position with smooth flight curve. */
  setTarget: (pos: IslandPos) => void;
  /** Per-frame update: interpolate position + bobbing. */
  animate: (t: number, dt: number) => void;
}

export function buildBalloon(palette: BiomePalette): BalloonMesh {
  const group = new THREE.Group();

  // Balloon envelope (sphere)
  const envelopeMat = new THREE.MeshStandardMaterial({
    color: hexInt(palette.accent),
    roughness: 0.35,
    emissive: hexInt(palette.accent),
    emissiveIntensity: 0.15,
  });
  const envelope = new THREE.Mesh(bridgeSphere(), envelopeMat);
  envelope.scale.set(0.18, 0.22, 0.18);
  envelope.position.y = 0.18;
  group.add(envelope);

  // Basket
  const basketMat = new THREE.MeshStandardMaterial({ color: 0x8b6b4a, roughness: 0.7 });
  const basket = new THREE.Mesh(bridgeBox(), basketMat);
  basket.scale.set(0.08, 0.06, 0.08);
  basket.position.y = -0.01;
  group.add(basket);

  // Ropes (thin cylinders)
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0x6a5a3a, roughness: 0.8 });
  const ropeGeo = new THREE.CylinderGeometry(0.003, 0.003, 0.16, 4);
  for (let i = 0; i < 4; i++) {
    const rope = new THREE.Mesh(ropeGeo, ropeMat);
    const angle = (i / 4) * Math.PI * 2;
    rope.position.set(Math.cos(angle) * 0.035, 0.08, Math.sin(angle) * 0.035);
    group.add(rope);
  }

  group.position.y = 1.2; // Float above island

  // Flight state
  const currentPos = new THREE.Vector3(0, 1.8, 0);
  const targetPos = new THREE.Vector3(0, 1.8, 0);

  const setTarget = (pos: IslandPos): void => {
    targetPos.set(pos.x, pos.y + 1.8, pos.z);
  };

  const animate = (t: number, dt: number): void => {
    // Smooth flight toward target
    const lerpSpeed = Math.min(1, 2.5 * dt);
    currentPos.lerp(targetPos, lerpSpeed);
    group.position.copy(currentPos);

    // Bobbing
    group.position.y += Math.sin(t * 1.8) * 0.06;

    // Gentle rotation
    group.rotation.y += dt * 0.3;
  };

  return { group, setTarget, animate };
}
