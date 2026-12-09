'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { BossLook } from '@/lib/games/boss';
import { BossMonster } from '@/components/games/weeklyboss/BossMonster';
import { Infinity as InfinityIcon, Map as MapIcon, Sprout } from 'lucide-react';
import {
  acquireWebglSlot,
  getWebglPixelRatio,
  observeVisibility,
  registerPreviewWake,
  releaseWebglSlot,
  setWebglSlotVisible,
  triggerPreviewWake,
  unregisterPreviewWake,
} from '@/lib/core/webglManager';

let previewSlotSeq = 0;

export type Preview3DKind = 'boss' | 'adventure' | 'garden' | 'endless';

export interface PointerOffset {
  /** Normalized -1..1 */
  x: number;
  y: number;
  hovered: boolean;
}

/** Wake a hover-only GamePreview3D instance without triggering React re-renders */
export function wakePreview3D(ptr: PointerOffset) {
  triggerPreviewWake(ptr);
}

interface GamePreview3DProps {
  kind: Preview3DKind;
  /** Real weekly boss appearance when kind === 'boss' */
  bossLook?: BossLook;
  /** Shared mutable ref updated on card pointer move for smooth parallax without re-renders */
  pointerRef?: React.RefObject<PointerOffset>;
  /** 'always' animates gently while visible (boss banner); 'hover' renders a crisp 3D snapshot when idle and animates on hover */
  animate?: 'always' | 'hover';
  className?: string;
}

function isReducedMotion(): boolean {
  if (typeof window === 'undefined') return true;
  if (document.documentElement.dataset.reduceMotion === 'true') return true;
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

function buildBossScene(scene: THREE.Scene, look?: BossLook) {
  const root = new THREE.Group();
  const hue = (look?.hue ?? 350) / 360;
  const primary = new THREE.Color().setHSL(hue, 0.78, 0.5);
  const dark = new THREE.Color().setHSL(hue, 0.72, 0.24);
  const glow = new THREE.Color().setHSL((hue + 0.08) % 1, 0.95, 0.62);

  // Body
  const bodyGeo = new THREE.SphereGeometry(0.92, 28, 24);
  bodyGeo.scale(1.05, 0.95, 0.95);
  const bodyMat = new THREE.MeshStandardMaterial({
    color: primary,
    roughness: 0.28,
    metalness: 0.18,
    emissive: dark,
    emissiveIntensity: 0.55,
  });
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.position.y = 0.12;
  root.add(body);

  // Belly highlight
  const bellyGeo = new THREE.SphereGeometry(0.56, 20, 16);
  bellyGeo.scale(1, 0.75, 0.6);
  const bellyMat = new THREE.MeshStandardMaterial({
    color: glow,
    roughness: 0.45,
    metalness: 0.1,
    emissive: glow,
    emissiveIntensity: 0.25,
  });
  const belly = new THREE.Mesh(bellyGeo, bellyMat);
  belly.position.set(0, -0.15, 0.55);
  root.add(belly);

  // Eyes (1, 2, or 3)
  const eyeCount = look?.eyes ?? 2;
  const eyeXs = eyeCount === 1 ? [0] : eyeCount === 2 ? [-0.34, 0.34] : [-0.46, 0, 0.46];
  const eyeR = eyeCount === 1 ? 0.27 : eyeCount === 2 ? 0.2 : 0.16;
  const scleraMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.15, emissive: 0xffe8c2, emissiveIntensity: 0.35 });
  const pupilMat = new THREE.MeshStandardMaterial({ color: 0x090910, roughness: 0.1, metalness: 0.4 });
  for (const ex of eyeXs) {
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(eyeR, 16, 16), scleraMat);
    sclera.position.set(ex, 0.26, 0.76);
    root.add(sclera);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(eyeR * 0.48, 12, 12), pupilMat);
    pupil.position.set(ex, 0.25, 0.76 + eyeR * 0.72);
    root.add(pupil);
  }

  // Horns
  if (look?.horns !== false) {
    const hornMat = new THREE.MeshStandardMaterial({ color: 0xffd60a, roughness: 0.25, metalness: 0.55, emissive: 0xff6b00, emissiveIntensity: 0.35 });
    for (const side of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.62, 10), hornMat);
      horn.position.set(side * 0.58, 0.92, 0.05);
      horn.rotation.z = -side * 0.42;
      horn.rotation.x = 0.15;
      root.add(horn);
    }
  }

  // Fangs
  if (look?.teeth !== false) {
    const fangMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 });
    for (const side of [-1, 1]) {
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.24, 8), fangMat);
      fang.position.set(side * 0.24, -0.26, 0.85);
      fang.rotation.x = Math.PI;
      root.add(fang);
    }
  }

  // Summoning aura ring
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xff453a, transparent: true, opacity: 0.75, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.38, 0.035, 10, 48), ringMat);
  ring.rotation.x = Math.PI / 2.2;
  ring.position.y = -0.82;
  root.add(ring);

  // Orbiting ember shards
  const shards = new THREE.Group();
  const shardGeo = new THREE.OctahedronGeometry(0.1, 0);
  const shardMat = new THREE.MeshStandardMaterial({ color: 0xff9f0a, emissive: 0xff453a, emissiveIntensity: 0.9, roughness: 0.2 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const m = new THREE.Mesh(shardGeo, shardMat);
    m.position.set(Math.cos(a) * 1.48, (i % 2 === 0 ? 0.35 : -0.3) + Math.sin(a) * 0.2, Math.sin(a) * 1.48);
    shards.add(m);
  }
  root.add(shards);
  scene.add(root);

  return (t: number, hover: number) => {
    const speed = 1 + hover * 0.9;
    root.position.y = Math.sin(t * 2.2 * speed) * 0.1;
    body.scale.set(1.05 + Math.sin(t * 3) * 0.03, 0.95 + Math.cos(t * 3) * 0.03, 0.95);
    ring.rotation.z = t * 0.8 * speed;
    shards.rotation.y = -t * 0.9 * speed;
    shards.children.forEach((c, idx) => {
      c.rotation.x = t * 1.5 + idx;
      c.rotation.y = t * 1.2 + idx;
    });
  };
}

function buildAdventureScene(scene: THREE.Scene) {
  const root = new THREE.Group();

  // Ocean disc
  const water = new THREE.Mesh(
    new THREE.CylinderGeometry(1.55, 1.55, 0.08, 32),
    new THREE.MeshStandardMaterial({ color: 0x1d4ed8, emissive: 0x0b2568, emissiveIntensity: 0.45, roughness: 0.2, metalness: 0.35, transparent: true, opacity: 0.85 })
  );
  water.position.y = -0.82;
  root.add(water);

  // Floating island rock base + grass cap
  const island = new THREE.Group();
  const rock = new THREE.Mesh(
    new THREE.ConeGeometry(1.05, 1.0, 7),
    new THREE.MeshStandardMaterial({ color: 0x6b5b4b, roughness: 0.85, flatShading: true })
  );
  rock.rotation.x = Math.PI;
  rock.position.y = -0.32;
  island.add(rock);

  const grass = new THREE.Mesh(
    new THREE.CylinderGeometry(1.06, 0.96, 0.24, 7),
    new THREE.MeshStandardMaterial({ color: 0x30d158, emissive: 0x0d4f22, emissiveIntensity: 0.3, roughness: 0.55, flatShading: true })
  );
  grass.position.y = 0.24;
  island.add(grass);

  // Miniature lighthouse + glowing beacon
  const tower = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.22, 0.82, 8),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 })
  );
  tower.position.set(-0.22, 0.72, 0.08);
  island.add(tower);

  const beacon = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.18, 0),
    new THREE.MeshStandardMaterial({ color: 0xffd60a, emissive: 0xff9f0a, emissiveIntensity: 1.1, roughness: 0.15 })
  );
  beacon.position.set(-0.22, 1.24, 0.08);
  island.add(beacon);

  // Pine trees
  const treeMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.7, flatShading: true });
  for (const [tx, tz, s] of [[0.42, 0.22, 1], [0.25, -0.35, 0.8], [-0.52, -0.25, 0.75]]) {
    const pine = new THREE.Mesh(new THREE.ConeGeometry(0.22 * s, 0.56 * s, 6), treeMat);
    pine.position.set(tx, 0.34 + 0.28 * s, tz);
    island.add(pine);
  }
  root.add(island);

  // Orbiting hot-air balloon
  const balloonOrbit = new THREE.Group();
  const balloon = new THREE.Group();
  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 14, 14),
    new THREE.MeshStandardMaterial({ color: 0xff453a, emissive: 0x991b1b, emissiveIntensity: 0.4, roughness: 0.3 })
  );
  const basket = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.12), new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.8 }));
  basket.position.y = -0.3;
  balloon.add(bulb, basket);
  balloon.position.set(1.22, 0.92, 0);
  balloonOrbit.add(balloon);
  root.add(balloonOrbit);

  scene.add(root);
  return (t: number, hover: number) => {
    const speed = 1 + hover * 0.8;
    island.position.y = Math.sin(t * 1.6) * 0.07;
    island.rotation.y = t * 0.22 * speed;
    beacon.rotation.y = t * 2.2;
    beacon.position.y = 1.24 + Math.sin(t * 3.2) * 0.05;
    balloonOrbit.rotation.y = -t * 0.65 * speed;
    balloon.position.y = 0.92 + Math.sin(t * 2.4) * 0.09;
  };
}

function buildGardenScene(scene: THREE.Scene) {
  const root = new THREE.Group();

  // Planter pot
  const pot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.88, 0.62, 0.68, 18),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.2 })
  );
  pot.position.y = -0.58;
  root.add(pot);

  const soil = new THREE.Mesh(
    new THREE.CylinderGeometry(0.82, 0.82, 0.1, 18),
    new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.95 })
  );
  soil.position.y = -0.22;
  root.add(soil);

  // Sprout stem + leaves + glowing flower bud
  const plant = new THREE.Group();
  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.09, 1.05, 10),
    new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.45 })
  );
  stem.position.y = 0.3;
  plant.add(stem);

  const leafGeo = new THREE.SphereGeometry(0.32, 14, 12);
  leafGeo.scale(1.4, 0.3, 0.72);
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x30d158, emissive: 0x0a4d1e, emissiveIntensity: 0.35, roughness: 0.35 });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const leaf = new THREE.Mesh(leafGeo, leafMat);
    leaf.position.set(Math.cos(a) * 0.42, 0.15 + (i % 2) * 0.25, Math.sin(a) * 0.42);
    leaf.rotation.y = -a;
    leaf.rotation.z = 0.25;
    plant.add(leaf);
  }

  const blossom = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.28, 0),
    new THREE.MeshStandardMaterial({ color: 0xffd60a, emissive: 0x30d158, emissiveIntensity: 0.7, roughness: 0.2 })
  );
  blossom.position.y = 0.95;
  plant.add(blossom);
  root.add(plant);

  // Floating firefly pollen
  const motes = new THREE.Group();
  const moteGeo = new THREE.SphereGeometry(0.055, 8, 8);
  const moteMat = new THREE.MeshBasicMaterial({ color: 0xa7f3d0 });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const m = new THREE.Mesh(moteGeo, moteMat);
    m.position.set(Math.cos(a) * (0.9 + (i % 3) * 0.18), -0.1 + (i % 4) * 0.35, Math.sin(a) * (0.9 + (i % 3) * 0.18));
    motes.add(m);
  }
  root.add(motes);
  scene.add(root);

  return (t: number, hover: number) => {
    const speed = 1 + hover * 0.7;
    plant.rotation.y = Math.sin(t * 0.9) * 0.35 + hover * 0.2;
    plant.rotation.z = Math.sin(t * 1.6) * 0.05;
    blossom.rotation.y = t * 1.2 * speed;
    blossom.scale.setScalar(1 + Math.sin(t * 2.5) * 0.06 + hover * 0.08);
    motes.rotation.y = t * 0.5 * speed;
    motes.children.forEach((m, idx) => {
      m.position.y = ((t * 0.35 + idx * 0.28) % 1.6) - 0.3;
    });
  };
}

function buildEndlessScene(scene: THREE.Scene) {
  const root = new THREE.Group();

  // Central neon plasma core
  const core = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.55, 1),
    new THREE.MeshStandardMaterial({ color: 0xc084fc, emissive: 0x9333ea, emissiveIntensity: 1.0, roughness: 0.15, metalness: 0.4, flatShading: true })
  );
  root.add(core);

  // Two counter-rotating neon rings
  const ring1 = new THREE.Mesh(
    new THREE.TorusGeometry(0.95, 0.045, 10, 40),
    new THREE.MeshStandardMaterial({ color: 0x5aa2ff, emissive: 0x2b5cff, emissiveIntensity: 0.9, roughness: 0.2 })
  );
  ring1.rotation.x = Math.PI / 3;
  root.add(ring1);

  const ring2 = new THREE.Mesh(
    new THREE.TorusGeometry(1.22, 0.035, 10, 40),
    new THREE.MeshStandardMaterial({ color: 0xe879f9, emissive: 0xaf52de, emissiveIntensity: 0.85, roughness: 0.2 })
  );
  ring2.rotation.y = Math.PI / 4;
  root.add(ring2);

  // Cascading glowing cubes (falling words feel)
  const cubes = new THREE.Group();
  const cubeGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
  const cubeMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.9, roughness: 0.2 });
  for (let i = 0; i < 8; i++) {
    const c = new THREE.Mesh(cubeGeo, cubeMat);
    c.position.set(((i % 4) - 1.5) * 0.85, (i * 0.45) % 2.4 - 1.2, (i % 2 === 0 ? -0.6 : 0.4));
    cubes.add(c);
  }
  root.add(cubes);
  scene.add(root);

  return (t: number, hover: number) => {
    const speed = 1 + hover * 1.1;
    core.rotation.x = t * 0.9 * speed;
    core.rotation.y = t * 1.1 * speed;
    ring1.rotation.z = t * 1.1 * speed;
    ring1.rotation.y = t * 0.5 * speed;
    ring2.rotation.x = -t * 0.85 * speed;
    ring2.rotation.z = -t * 0.6 * speed;
    cubes.children.forEach((c, idx) => {
      c.position.y = 1.3 - ((t * 0.9 * speed + idx * 0.35) % 2.6);
      c.rotation.x = t * 1.8 + idx;
      c.rotation.y = t * 1.4 + idx;
    });
  };
}

// ─── Shared Single WebGLRenderer Pool ────────────────────────────────────────
// Instead of spawning 4 separate WebGL contexts on Home (eating ~150-250MB RAM/VRAM),
// all GamePreview3D cards share ONE offscreen WebGLRenderer and blit frames to lightweight 2D canvases.
let sharedRenderer: THREE.WebGLRenderer | null = null;
let sharedRefCount = 0;
let disposeTimer: ReturnType<typeof setTimeout> | null = null;

function acquireSharedRenderer(): THREE.WebGLRenderer | null {
  if (disposeTimer) {
    clearTimeout(disposeTimer);
    disposeTimer = null;
  }
  if (!sharedRenderer) {
    try {
      sharedRenderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: 'low-power',
      });
    } catch {
      return null;
    }
  }
  sharedRefCount += 1;
  return sharedRenderer;
}

function releaseSharedRenderer() {
  sharedRefCount = Math.max(0, sharedRefCount - 1);
  if (sharedRefCount === 0 && sharedRenderer) {
    disposeTimer = setTimeout(() => {
      if (sharedRefCount === 0 && sharedRenderer) {
        sharedRenderer.dispose();
        sharedRenderer.forceContextLoss?.();
        sharedRenderer = null;
      }
      disposeTimer = null;
    }, 1500);
  }
}

/**
 * Low-RAM Three.js 3D preview:
 * - Shares a single offscreen WebGLRenderer across all cards (1 GPU context total instead of 4+)
 * - Blits crisp 3D frames onto a lightweight 2D <canvas>
 * - 'hover' mode uses 0% GPU while idle and wakes smoothly on pointer hover
 * - 'always' mode caps FPS (~24fps idle, ~36fps hover) and pauses when scrolled offscreen or window hidden
 */
export const GamePreview3D: React.FC<GamePreview3DProps> = ({
  kind,
  bossLook,
  pointerRef,
  animate,
  className = 'h-32 w-full',
}) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const [fallback, setFallback] = useState(false);
  const effectiveAnimate = animate ?? (kind === 'boss' ? 'always' : 'hover');

  useEffect(() => {
    const host = hostRef.current;
    if (!host || typeof window === 'undefined') return;
    if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- fallback cleanly in headless jsdom without noisy WebGL errors
      setFallback(true);
      return;
    }

    const renderer = acquireSharedRenderer();
    if (!renderer) {
      setFallback(true);
      return;
    }

    const canvas2d = document.createElement('canvas');
    canvas2d.style.width = '100%';
    canvas2d.style.height = '100%';
    canvas2d.style.display = 'block';
    host.innerHTML = '';
    host.appendChild(canvas2d);
    const ctx2d = canvas2d.getContext('2d');
    if (!ctx2d) {
      releaseSharedRenderer();
      setFallback(true);
      return;
    }

    const dpr = getWebglPixelRatio(undefined, 1.5);
    let cssW = Math.max(120, host.clientWidth || 220);
    let cssH = Math.max(96, host.clientHeight || 132);
    canvas2d.width = Math.round(cssW * dpr);
    canvas2d.height = Math.round(cssH * dpr);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, cssW / cssH, 0.1, 40);
    camera.position.set(0, 0.55, 4.15);
    camera.lookAt(0, 0.05, 0);

    // Three-point stylized lighting
    scene.add(new THREE.AmbientLight(0xffffff, 0.72));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.35);
    keyLight.position.set(3, 4, 5);
    scene.add(keyLight);
    const rimColor = kind === 'boss' ? 0xff453a : kind === 'adventure' ? 0x5aa2ff : kind === 'garden' ? 0x30d158 : 0xc084fc;
    const rimLight = new THREE.PointLight(rimColor, 2.2, 12);
    rimLight.position.set(-2.5, 1.8, -2);
    scene.add(rimLight);

    const tickScene =
      kind === 'boss'
        ? buildBossScene(scene, bossLook)
        : kind === 'adventure'
        ? buildAdventureScene(scene)
        : kind === 'garden'
        ? buildGardenScene(scene)
        : buildEndlessScene(scene);

    const slotId = `preview-3d-${kind}-${++previewSlotSeq}`;
    const reduced = isReducedMotion();
    let visible = !document.hidden;
    let slotActive = false;
    let raf = 0;
    let lastRender = 0;
    let elapsed = 0;
    let lastTick = performance.now();
    let smoothX = 0;
    let smoothY = 0;
    let smoothHover = 0;
    let disposed = false;

    const renderFrame = (now: number) => {
      if (disposed || !sharedRenderer) return;
      const dt = Math.min(0.1, Math.max(0, (now - lastTick) / 1000));
      lastTick = now;
      elapsed += dt;

      const ptr = pointerRef?.current;
      const tx = ptr?.hovered ? ptr.x : 0;
      const ty = ptr?.hovered ? ptr.y : 0;
      const th = ptr?.hovered ? 1 : 0;
      smoothX += (tx - smoothX) * 0.16;
      smoothY += (ty - smoothY) * 0.16;
      smoothHover += (th - smoothHover) * 0.16;

      camera.position.x = smoothX * 0.65;
      camera.position.y = 0.55 - smoothY * 0.4;
      camera.lookAt(0, 0.05, 0);

      tickScene(elapsed, smoothHover);

      // Resize shared offscreen renderer to match this card before rendering
      sharedRenderer.setPixelRatio(dpr);
      sharedRenderer.setSize(cssW, cssH, false);
      sharedRenderer.render(scene, camera);

      ctx2d.clearRect(0, 0, canvas2d.width, canvas2d.height);
      ctx2d.drawImage(sharedRenderer.domElement, 0, 0, canvas2d.width, canvas2d.height);
    };

    const stopLoop = () => {
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    };

    const shouldKeepRunning = () => {
      if (disposed || reduced || !visible || !slotActive) return false;
      if (effectiveAnimate === 'always') return true;
      const hovered = Boolean(pointerRef?.current?.hovered);
      if (hovered) return true;
      // Ease smoothly back to resting pose after pointer leaves, then stop completely (0% GPU)
      return Math.abs(smoothX) > 0.008 || Math.abs(smoothY) > 0.008 || smoothHover > 0.008;
    };

    const loop = (now: number) => {
      raf = 0;
      if (!shouldKeepRunning()) return;
      const hovered = Boolean(pointerRef?.current?.hovered);
      const minInterval = hovered ? 28 : 42; // ~36fps hovered, ~24fps idle
      if (now - lastRender >= minInterval) {
        lastRender = now;
        renderFrame(now);
      }
      if (shouldKeepRunning()) {
        raf = requestAnimationFrame(loop);
      }
    };

    const startLoop = () => {
      if (disposed || raf || !shouldKeepRunning()) return;
      lastTick = performance.now();
      raf = requestAnimationFrame(loop);
    };

    const slotCallbacks = {
      onPause: () => {
        slotActive = false;
        stopLoop();
      },
      onResume: () => {
        slotActive = true;
        startLoop();
      },
    };

    const wake = () => {
      if (disposed || reduced || !visible) return;
      if (!slotActive) {
        slotActive = acquireWebglSlot(slotId, { ...slotCallbacks, visible });
      }
      startLoop();
    };

    const ptrObj = pointerRef?.current;
    if (ptrObj) {
      registerPreviewWake(ptrObj, wake);
    }

    // Always render 1 crisp 3D snapshot immediately on mount
    renderFrame(performance.now());
    if (effectiveAnimate === 'always' && !reduced) {
      slotActive = acquireWebglSlot(slotId, { ...slotCallbacks, visible });
      if (slotActive) startLoop();
    }

    const stopObserveVisibility = observeVisibility(host, (isIn) => {
      visible = isIn;
      setWebglSlotVisible(slotId, isIn);
      if (!isIn) {
        stopLoop();
      } else if (slotActive) {
        startLoop();
      }
    });

    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            if (disposed || !host) return;
            const nw = Math.max(120, host.clientWidth);
            const nh = Math.max(96, host.clientHeight);
            if (nw === cssW && nh === cssH) return;
            cssW = nw;
            cssH = nh;
            canvas2d.width = Math.round(cssW * dpr);
            canvas2d.height = Math.round(cssH * dpr);
            camera.aspect = cssW / cssH;
            camera.updateProjectionMatrix();
            renderFrame(performance.now());
          })
        : null;
    ro?.observe(host);

    return () => {
      disposed = true;
      slotActive = false;
      stopLoop();
      stopObserveVisibility();
      releaseWebglSlot(slotId);
      ro?.disconnect();
      if (ptrObj) {
        unregisterPreviewWake(ptrObj, wake);
      }
      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose?.();
        if (Array.isArray(mesh.material)) mesh.material.forEach((m) => m.dispose());
        else mesh.material?.dispose?.();
      });
      releaseSharedRenderer();
      if (host) host.innerHTML = '';
    };
  }, [kind, bossLook, pointerRef, effectiveAnimate]);

  if (fallback) {
    return (
      <div className={`flex items-center justify-center ${className}`} aria-hidden="true">
        {kind === 'boss' && bossLook ? (
          <BossMonster look={bossLook} hp={1} mood="idle" className="h-28 w-28 drop-shadow-[0_8px_20px_rgba(255,69,58,0.45)]" />
        ) : kind === 'adventure' ? (
          <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-[#2B5CFF]/25 text-[#5AA2FF] shadow-[0_0_32px_rgba(43,92,255,0.4)]">
            <MapIcon className="h-10 w-10" />
          </div>
        ) : kind === 'garden' ? (
          <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-[#30D158]/20 text-[#30D158] shadow-[0_0_32px_rgba(48,209,88,0.35)]">
            <Sprout className="h-10 w-10" />
          </div>
        ) : (
          <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-[#AF52DE]/25 text-[#D8B4FE] shadow-[0_0_32px_rgba(175,82,222,0.4)]">
            <InfinityIcon className="h-10 w-10" />
          </div>
        )}
      </div>
    );
  }

  return <div ref={hostRef} data-testid={`preview-3d-${kind}`} className={`pointer-events-none select-none ${className}`} aria-hidden="true" />;
};
