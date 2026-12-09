'use client';

import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import {
  ZoomIn, ZoomOut, RotateCcw, RotateCw, ChevronUp, ChevronDown,
  RefreshCw, Navigation,
} from 'lucide-react';
import type { LevelBand } from '@/types/vocab';
import { biomeFor, landmarkFor } from '@/lib/games/adventureBiomes';
import { islandLayout, type IslandPos } from './map3d/layout';
import {
  createCameraState, fitAllIslands, applyCameraState,
  panCamera, zoomCamera, rotateCamera, tiltCamera, focusIsland,
  type CameraState,
} from './map3d/camera';
import { buildIsland, disposeIslandCaches, type IslandMesh } from './map3d/island';
import { buildLandmark, buildHalo, updateLandmark, disposeLandmarkCaches } from './map3d/landmarks';
import { buildBridge, buildBalloon, disposeBridgeCaches, type BridgeMesh } from './map3d/bridges';
import { buildEnvironment } from './map3d/environment';
import {
  acquireWebglSlot,
  getWebglPixelRatio,
  observeVisibility,
  releaseWebglSlot,
  setWebglSlotVisible,
} from '@/lib/core/webglManager';

let adventureMapSlotSeq = 0;

/* ═══════════════════════════════════════════════════════════════════════════ */
/*  Public contract (DO NOT change shapes / names)                           */
/* ═══════════════════════════════════════════════════════════════════════════ */

export type IslandState = 'done' | 'current' | 'open' | 'locked';

export interface MapIsland3D {
  id: string;
  /** Display number (from 1, across the entire band) */
  number: number;
  name: string;
  state: IslandState;
  /** Star count shown on the label, 0..3 */
  stars: number;
}

/** Labels for camera buttons and locked-state (pre-translated by caller) */
export interface Map3DLabels {
  zoomIn: string;
  zoomOut: string;
  rotateLeft: string;
  rotateRight: string;
  tiltUp: string;
  tiltDown: string;
  reset: string;
  focusCurrent: string;
  locked: string;
}

interface Props {
  islands: MapIsland3D[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  ariaLabel: string;
  band: LevelBand;
  region: number;
  labels: Map3DLabels;
  /** Lớp Tailwind kích thước khung (mặc định cao cố định; truyền `h-full` để co giãn theo cha) */
  className?: string;
}

/** Does the browser / device support WebGL? (jsdom in tests → false) */
export function supportsWebGL(): boolean {
  if (typeof window === 'undefined' || typeof WebGLRenderingContext === 'undefined') return false;
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

/* ═══════════════════════════════════════════════════════════════════════════ */
/*  Helpers (no module-level DOM access)                                     */
/* ═══════════════════════════════════════════════════════════════════════════ */

function hexInt(hex: string): number {
  return parseInt(hex.replace('#', ''), 16);
}

const FOV = 40;
const CLICK_THRESHOLD = 6;

// Star SVG path data (inline to avoid DOM import at module level)
const STAR_PATH = 'M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z';

/** Create an HTML label button for an island (positioned absolutely, updated each frame). */
function createLabelButton(isl: MapIsland3D, selected: boolean): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.setAttribute('aria-label', `${isl.number}. ${isl.name}`);
  btn.setAttribute('aria-pressed', selected ? 'true' : 'false');
  Object.assign(btn.style, {
    position: 'absolute',
    left: '0', top: '0',
    pointerEvents: 'auto',
    cursor: 'pointer',
    maxWidth: '132px',
    padding: '4px 8px',
    borderRadius: '14px',
    border: `1px solid rgba(255,255,255,${selected ? 0.4 : 0.15})`,
    background: 'rgba(15,15,25,0.65)',
    backdropFilter: 'blur(8px)',
    WebkitBackdropFilter: 'blur(8px)',
    color: '#fff',
    fontSize: '11px',
    fontWeight: '700',
    lineHeight: '1.2',
    textAlign: 'center',
    willChange: 'transform',
    zIndex: '2',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '2px',
    overflow: 'visible',
    whiteSpace: 'normal',
    wordBreak: 'break-word',
    transition: 'opacity 0.2s',
  } as Partial<CSSStyleDeclaration>);

  // Badge number
  const badge = document.createElement('span');
  Object.assign(badge.style, {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '18px', height: '18px',
    borderRadius: '50%',
    fontSize: '10px',
    fontWeight: '800',
    flexShrink: '0',
    background: isl.state === 'done' ? '#30d158'
      : (isl.state === 'current' || isl.state === 'open') ? '#2b5cff'
      : 'rgba(255,255,255,0.12)',
    color: isl.state === 'done' ? '#04210f'
      : (isl.state === 'current' || isl.state === 'open') ? '#fff'
      : '#aaa',
  });
  badge.textContent = String(isl.number);
  btn.appendChild(badge);

  // Name – FULL, no truncation, no ellipsis, up to 2 lines natural wrap
  const nameSpan = document.createElement('span');
  Object.assign(nameSpan.style, {
    maxWidth: '120px',
    lineHeight: '1.3',
    overflowWrap: 'break-word',
    wordWrap: 'break-word',
  });
  nameSpan.textContent = isl.name;
  btn.appendChild(nameSpan);

  // Stars row
  const starsRow = document.createElement('span');
  starsRow.style.display = 'flex';
  starsRow.style.gap = '1px';
  starsRow.setAttribute('aria-label', `${isl.stars}/3`);
  for (let s = 1; s <= 3; s++) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', '11');
    svg.setAttribute('height', '11');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', s <= isl.stars ? '#fbbf24' : 'none');
    svg.setAttribute('stroke', s <= isl.stars ? '#fbbf24' : '#6b7280');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', STAR_PATH);
    svg.appendChild(path);
    starsRow.appendChild(svg);
  }
  btn.appendChild(starsRow);

  return btn;
}

/* ═══════════════════════════════════════════════════════════════════════════ */
/*  Component                                                                */
/* ═══════════════════════════════════════════════════════════════════════════ */

export const AdventureMap3D: React.FC<Props> = ({
  islands,
  selectedId,
  onSelect,
  ariaLabel,
  band,
  region,
  labels,
  className,
}) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const labelsHostRef = useRef<HTMLDivElement>(null);

  // Stable refs – updated synchronously, read by the render loop
  const selRef = useRef<string | null>(selectedId);
  const cbRef = useRef(onSelect);

  // Camera control ref – the main effect populates this so button handlers can access
  const desiredCamRef = useRef<CameraState | null>(null);
  const resetCamRef = useRef<CameraState | null>(null);
  const positionsRef = useRef<IslandPos[]>([]);
  const islandsRef = useRef(islands);

  // Signature to detect content changes (rebuild scene) vs. selection changes (no rebuild)
  const sig = islands.map((i) => `${i.id}:${i.state}:${i.number}:${i.name}:${i.stars}`).join('|');
  const biomeSig = `${band}:${region}`;

  useEffect(() => {
    selRef.current = selectedId;
    cbRef.current = onSelect;
    islandsRef.current = islands;
  });

  /* ───────────────────── MAIN SCENE EFFECT ──────────────────── */
  useEffect(() => {
    const host = hostRef.current;
    const canvasHost = canvasHostRef.current;
    const labelsHost = labelsHostRef.current;
    if (!host || !canvasHost || !labelsHost) return;

    // ── Renderer ──
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      return;
    }
    renderer.setPixelRatio(getWebglPixelRatio());
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'pan-y';
    canvasHost.appendChild(renderer.domElement);

    const reduced = typeof matchMedia !== 'undefined'
      ? matchMedia('(prefers-reduced-motion: reduce)').matches
      : false;

    // ── Scene + Camera ──
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 120);
    const biome = biomeFor(band, region);
    const palette = biome.palette;

    // Lighting
    scene.add(new THREE.HemisphereLight(0xffffff, hexInt(palette.fog), 1.2));
    const sun = new THREE.DirectionalLight(hexInt(palette.light), 2.0);
    sun.position.set(-5, 10, 6);
    scene.add(sun);
    scene.add(new THREE.AmbientLight(0xffffff, 0.25));

    // ── Environment ──
    const env = buildEnvironment(biome);
    scene.add(env.water.mesh);
    if (env.clouds) scene.add(env.clouds.group);
    if (env.fireflies) scene.add(env.fireflies.points);
    if (env.snow) scene.add(env.snow.points);
    if (env.fog) scene.fog = env.fog;

    // ── Island layout ──
    const positions = islandLayout(islands.length);
    positionsRef.current = positions;

    // ── Build islands ──
    interface IslandNode {
      mesh: IslandMesh;
      pos: IslandPos;
      island: MapIsland3D;
      landmarkGroup: THREE.Group;
      haloMesh: THREE.Mesh | null;
    }
    const nodes: IslandNode[] = [];
    const allPickTargets: THREE.Object3D[] = [];

    islands.forEach((isl, i) => {
      const pos = positions[i] ?? { x: 0, y: 0, z: 0 };
      const lm = landmarkFor(i);
      const isLast = i === islands.length - 1;
      const islandMesh = buildIsland(i, biome, isl.state, lm.scale, isLast);
      islandMesh.group.position.set(pos.x, pos.y, pos.z);
      scene.add(islandMesh.group);

      for (const pt of islandMesh.pickTargets) {
        pt.userData.id = isl.id;
        allPickTargets.push(pt);
      }

      const lmGroup = buildLandmark(lm.kind, palette);
      lmGroup.scale.setScalar(lm.scale * (isLast ? 1.1 : 1));
      lmGroup.position.y = 0.18;
      islandMesh.group.add(lmGroup);

      let haloMesh: THREE.Mesh | null = null;
      if (lm.halo) {
        haloMesh = buildHalo(palette);
        islandMesh.group.add(haloMesh);
      }

      nodes.push({ mesh: islandMesh, pos, island: isl, landmarkGroup: lmGroup, haloMesh });
    });

    // ── Bridges ──
    const bridges: BridgeMesh[] = [];
    for (let i = 1; i < islands.length; i++) {
      const prevDone = islands[i - 1].state === 'done';
      const bridge = buildBridge(positions[i - 1], positions[i], prevDone, palette);
      scene.add(bridge.group);
      bridges.push(bridge);
    }

    // ── Balloon ──
    const balloon = buildBalloon(palette);
    scene.add(balloon.group);
    const currentIdx = islands.findIndex((i) => i.state === 'current');
    const selIdx = selRef.current ? islands.findIndex((i) => i.id === selRef.current) : -1;
    const initIdx = selIdx >= 0 ? selIdx : Math.max(0, currentIdx);
    const initPos = positions[initIdx];
    if (initPos) balloon.setTarget(initPos);

    // ── Camera ──
    const aspect = Math.max(0.5, (canvasHost.clientWidth || 360) / (canvasHost.clientHeight || 560));
    const desiredCam = fitAllIslands(positions, aspect, FOV, initPos);
    const camState = createCameraState();
    camState.target.copy(desiredCam.target);
    camState.yaw = desiredCam.yaw;
    camState.pitch = desiredCam.pitch;
    camState.distance = desiredCam.distance;

    // Expose to button handlers
    desiredCamRef.current = desiredCam;
    resetCamRef.current = {
      target: desiredCam.target.clone(),
      yaw: desiredCam.yaw,
      pitch: desiredCam.pitch,
      distance: desiredCam.distance,
    };

    // ── HTML labels ──
    labelsHost.innerHTML = '';
    interface LabelEl { el: HTMLButtonElement; island: MapIsland3D; idx: number }
    const labelEls: LabelEl[] = [];

    islands.forEach((isl, i) => {
      const btn = createLabelButton(isl, selRef.current === isl.id);
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        cbRef.current(isl.id);
      });
      labelsHost.appendChild(btn);
      labelEls.push({ el: btn, island: isl, idx: i });
    });

    // ── Resize ──
    const fit = (): void => {
      const w = Math.max(240, canvasHost.clientWidth);
      const h = Math.max(260, canvasHost.clientHeight);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(canvasHost);

    // ── Pointer interaction ──
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    let pointerDown: { x: number; y: number; id: number } | null = null;
    let wasDrag = false;

    const hitTest = (e: PointerEvent): string | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      ndc.set(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1,
      );
      ray.setFromCamera(ndc, camera);
      const hits = ray.intersectObjects(allPickTargets, false);
      return (hits[0]?.object.userData.id as string | undefined) ?? null;
    };

    const onDown = (e: PointerEvent): void => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      pointerDown = { x: e.clientX, y: e.clientY, id: e.pointerId };
      wasDrag = false;
      renderer.domElement.setPointerCapture(e.pointerId);
    };

    const onMove = (e: PointerEvent): void => {
      if (pointerDown) {
        const dx = e.clientX - pointerDown.x;
        const dy = e.clientY - pointerDown.y;
        if (Math.hypot(dx, dy) > CLICK_THRESHOLD) {
          wasDrag = true;
          panCamera(desiredCam, dx, dy, canvasHost.clientWidth);
          pointerDown.x = e.clientX;
          pointerDown.y = e.clientY;
        }
      } else {
        renderer.domElement.style.cursor = hitTest(e) ? 'pointer' : 'default';
      }
    };

    const onUp = (e: PointerEvent): void => {
      if (pointerDown) {
        renderer.domElement.releasePointerCapture(pointerDown.id);
      }
      if (!wasDrag && pointerDown) {
        const id = hitTest(e);
        if (id) cbRef.current(id);
      }
      pointerDown = null;
      wasDrag = false;
    };

    const onWheel = (e: WheelEvent): void => {
      e.preventDefault();
      zoomCamera(desiredCam, -e.deltaY * 0.002);
    };

    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointermove', onMove);
    renderer.domElement.addEventListener('pointerup', onUp);
    renderer.domElement.addEventListener('pointercancel', onUp);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: false });

    // ── Visibility + WebGL single-slot management ──
    const slotId = `adventure-map-${++adventureMapSlotSeq}`;
    let disposed = false;
    let slotActive = false;
    let raf = 0;
    const clock = new THREE.Clock();
    let prevSelId = selRef.current;
    const projVec = new THREE.Vector3(); // reused – no allocation per frame

    const renderSingleFrame = (): void => {
      const dt = Math.min(clock.getDelta(), 0.1);
      const t = clock.getElapsedTime();

      // ── Selection change → camera + balloon + labels ──
      if (selRef.current !== prevSelId) {
        prevSelId = selRef.current;
        const idx = islandsRef.current.findIndex((i) => i.id === selRef.current);
        if (idx >= 0 && positions[idx]) {
          focusIsland(desiredCam, positions[idx]);
          balloon.setTarget(positions[idx]);
        }
        for (const lbl of labelEls) {
          const isSel = lbl.island.id === selRef.current;
          lbl.el.setAttribute('aria-pressed', isSel ? 'true' : 'false');
          lbl.el.style.borderColor = `rgba(255,255,255,${isSel ? 0.4 : 0.15})`;
        }
        for (const n of nodes) {
          n.mesh.setSelected(n.island.id === selRef.current);
        }
      }

      // ── Camera ──
      applyCameraState(camera, camState, desiredCam, dt);

      // ── Animate (skip if reduced motion) ──
      if (!reduced) {
        for (let i = 0; i < nodes.length; i++) {
          const n = nodes[i];
          const bob = Math.sin(t * 1.4 + n.island.number * 0.7) * 0.06;
          n.mesh.group.position.y = n.pos.y + bob;
          n.mesh.animate(t, dt);
          updateLandmark(n.landmarkGroup, t);
          if (n.haloMesh) {
            n.haloMesh.rotation.y = t * 0.5;
            n.haloMesh.rotation.x = Math.sin(t * 0.3) * 0.2;
          }
        }
        for (const b of bridges) b.animate(t);
        balloon.animate(t, dt);
        env.animate(t, false);
      }

      // ── Project labels to screen ──
      const halfW = renderer.domElement.clientWidth / 2;
      const halfH = renderer.domElement.clientHeight / 2;

      for (const lbl of labelEls) {
        const pos = positions[lbl.idx];
        if (!pos) continue;
        const yOff = reduced ? pos.y : (nodes[lbl.idx]?.mesh.group.position.y ?? pos.y);
        projVec.set(pos.x, yOff - 1.25, pos.z);
        projVec.project(camera);

        if (projVec.z > 1) {
          lbl.el.style.opacity = '0';
          lbl.el.style.pointerEvents = 'none';
        } else {
          const sx = (projVec.x * halfW) + halfW;
          const sy = -(projVec.y * halfH) + halfH;
          lbl.el.style.opacity = '1';
          lbl.el.style.pointerEvents = 'auto';
          lbl.el.style.transform = `translate3d(${sx}px, ${sy}px, 0) translate(-50%, 0)`;
        }
      }

      renderer.render(scene, camera);
    };

    const stopLoop = (): void => {
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    };

    const frame = (): void => {
      raf = 0;
      if (disposed || !slotActive) return;
      renderSingleFrame();
      if (!disposed && slotActive) {
        raf = requestAnimationFrame(frame);
      }
    };

    const startLoop = (): void => {
      if (disposed || !slotActive || raf) return;
      clock.getDelta();
      raf = requestAnimationFrame(frame);
    };

    // Always render initial frame so labels & scene appear immediately
    renderSingleFrame();

    slotActive = acquireWebglSlot(slotId, {
      onPause: () => {
        slotActive = false;
        stopLoop();
      },
      onResume: () => {
        slotActive = true;
        startLoop();
      },
      visible: !document.hidden,
    });
    if (slotActive) startLoop();

    const stopObserveVisibility = observeVisibility(host, (visible) => {
      setWebglSlotVisible(slotId, visible);
    });

    // ── Cleanup ──
    return () => {
      disposed = true;
      slotActive = false;
      stopLoop();
      stopObserveVisibility();
      releaseWebglSlot(slotId);
      ro.disconnect();

      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointermove', onMove);
      renderer.domElement.removeEventListener('pointerup', onUp);
      renderer.domElement.removeEventListener('pointercancel', onUp);
      renderer.domElement.removeEventListener('wheel', onWheel);

      scene.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.geometry?.dispose();
          const m = child.material;
          if (Array.isArray(m)) m.forEach((mt) => mt.dispose());
          else if (m) (m as THREE.Material).dispose();
        }
        if (child instanceof THREE.Points) {
          child.geometry?.dispose();
          (child.material as THREE.Material)?.dispose();
        }
      });

      env.dispose();
      disposeIslandCaches();
      disposeLandmarkCaches();
      disposeBridgeCaches();

      renderer.dispose();
      renderer.forceContextLoss?.();
      if (renderer.domElement.parentNode) renderer.domElement.remove();
      labelsHost.innerHTML = '';

      desiredCamRef.current = null;
      resetCamRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `sig` + `biomeSig` represent content
  }, [sig, biomeSig]);

  /* ───────────────────── Camera button handler ──────────────── */
  const handleCamBtn = (action: string): void => {
    const cam = desiredCamRef.current;
    if (!cam) return;
    switch (action) {
      case 'zoomIn': zoomCamera(cam, 0.15); break;
      case 'zoomOut': zoomCamera(cam, -0.15); break;
      case 'rotateLeft': rotateCamera(cam, -0.3); break;
      case 'rotateRight': rotateCamera(cam, 0.3); break;
      case 'tiltUp': tiltCamera(cam, 0.15); break;
      case 'tiltDown': tiltCamera(cam, -0.15); break;
      case 'reset': {
        const r = resetCamRef.current;
        if (r) {
          cam.target.copy(r.target);
          cam.yaw = r.yaw;
          cam.pitch = r.pitch;
          cam.distance = r.distance;
        }
        break;
      }
      case 'focusCurrent': {
        const curIdx = islandsRef.current.findIndex((i) => i.state === 'current');
        const sIdx = selRef.current ? islandsRef.current.findIndex((i) => i.id === selRef.current) : -1;
        const idx = curIdx >= 0 ? curIdx : (sIdx >= 0 ? sIdx : 0);
        const pos = positionsRef.current[idx];
        if (pos) focusIsland(cam, pos);
        break;
      }
    }
  };

  /* ───────────────────── Render ─────────────────────────────── */
  const biome = biomeFor(band, region);
  const gradientBg = `linear-gradient(180deg, ${biome.palette.skyTop} 0%, ${biome.palette.skyBottom} 100%)`;

  return (
    <div
      ref={hostRef}
      role="group"
      aria-label={ariaLabel}
      data-testid="map3d"
      className={`relative w-full overflow-hidden rounded-[22px] ${className ?? "h-[420px] sm:h-[560px]"}`}
      style={{ background: gradientBg }}
    >
      {/* Three.js canvas */}
      <div ref={canvasHostRef} className="absolute inset-0" />

      {/* HTML labels overlay (pointer-events: none on container, auto on each button) */}
      <div
        ref={labelsHostRef}
        className="pointer-events-none absolute inset-0 overflow-hidden"
        style={{ zIndex: 2 }}
      />

      {/* Camera controls – glass panel, bottom-right */}
      <div
        className="absolute right-3 top-3 z-10 flex max-w-[calc(100%-1.5rem)] flex-row flex-wrap justify-end gap-0.5 rounded-2xl p-1 sm:gap-1 sm:p-1.5"
        style={{
          background: 'rgba(15,15,25,0.55)',
          backdropFilter: 'blur(10px)',
          WebkitBackdropFilter: 'blur(10px)',
          border: '1px solid rgba(255,255,255,0.12)',
        }}
      >
        {([
          ['zoomIn', labels.zoomIn, ZoomIn],
          ['zoomOut', labels.zoomOut, ZoomOut],
          ['rotateLeft', labels.rotateLeft, RotateCcw],
          ['rotateRight', labels.rotateRight, RotateCw],
          ['tiltUp', labels.tiltUp, ChevronUp],
          ['tiltDown', labels.tiltDown, ChevronDown],
          ['reset', labels.reset, RefreshCw],
          ['focusCurrent', labels.focusCurrent, Navigation],
        ] as const).map(([action, label, Icon]) => (
          <button
            key={action}
            type="button"
            aria-label={label}
            title={label}
            onClick={() => handleCamBtn(action)}
            className="flex h-8 w-8 items-center justify-center rounded-xl text-white/80 sm:h-9 sm:w-9 transition hover:bg-white/15 hover:text-white active:scale-90"
          >
            <Icon className="h-4 w-4" />
          </button>
        ))}
      </div>
    </div>
  );
};
