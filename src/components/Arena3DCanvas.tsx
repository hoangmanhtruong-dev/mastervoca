'use client';

import React, { useEffect, useRef, useImperativeHandle, forwardRef, useCallback } from 'react';
import * as THREE from 'three';

export interface Arena3DCanvasHandle {
  aimAtSlot: (slotIdx: number, totalSlots: number) => void;
  fireShot: (params: {
    char: string;
    isCorrect: boolean;
    slotIdx: number;
    combo: number;
  }) => void;
  updateSlots: (chars: string[], typedLetters: string[]) => void;
  triggerWordComplete: (combo: number) => void;
  setFeverMode: (isFever: boolean) => void;
}

interface Arena3DCanvasProps {
  onCanvasReady?: () => void;
}

interface Projectile3D {
  mesh: THREE.Mesh;
  light: THREE.PointLight;
  startPos: THREE.Vector3;
  targetPos: THREE.Vector3;
  progress: number;
  speed: number;
  isCorrect: boolean;
  trailLine: THREE.Line;
}

interface Shard3D {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  rotVelocity: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface Shockwave3D {
  mesh: THREE.Mesh;
  scale: number;
  maxScale: number;
  alpha: number;
}

interface Slot3DObject {
  group: THREE.Group;
  crystalMesh: THREE.Mesh;
  charTexture: THREE.CanvasTexture;
  charMesh: THREE.Mesh;
  ringMesh: THREE.Mesh;
  status: 'pending' | 'active' | 'completed';
  basePos: THREE.Vector3;
  scaleAnim: number;
}

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Giải phóng geometry / material / texture của một đối tượng (và con của nó)
const disposeObject = (obj: THREE.Object3D) => {
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    mesh.geometry?.dispose();
    const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
    else mat?.dispose();
  });
};

export const Arena3DCanvas = forwardRef<Arena3DCanvasHandle, Arena3DCanvasProps>(
  ({ onCanvasReady }, ref) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const onCanvasReadyRef = useRef(onCanvasReady);
    useEffect(() => {
      onCanvasReadyRef.current = onCanvasReady;
    });

    // Three.js Core Refs
    const sceneRef = useRef<THREE.Scene | null>(null);
    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const rendererRef = useRef<THREE.WebGLRenderer | null>(null);

    // Scene Entity Refs
    const turretBaseRef = useRef<THREE.Group | null>(null);
    const turretPivotRef = useRef<THREE.Group | null>(null);
    const cannonBarrelGroupRef = useRef<THREE.Group | null>(null);
    const muzzleLightRef = useRef<THREE.PointLight | null>(null);
    const muzzleTipRef = useRef<THREE.Object3D | null>(null);

    // Environment & Lighting Refs
    const grid1Ref = useRef<THREE.GridHelper | null>(null);
    const grid2Ref = useRef<THREE.GridHelper | null>(null);
    const starfieldRef = useRef<THREE.Points | null>(null);
    const dirLightRef = useRef<THREE.DirectionalLight | null>(null);
    const ambientLightRef = useRef<THREE.AmbientLight | null>(null);

    // Dynamic Physics Entities (Decoupled from React)
    const projectilesRef = useRef<Projectile3D[]>([]);
    const shardsRef = useRef<Shard3D[]>([]);
    const shockwavesRef = useRef<Shockwave3D[]>([]);
    const slotsRef = useRef<Slot3DObject[]>([]);

    // Aiming & Camera State
    const targetAimAnglesRef = useRef<{ yaw: number; pitch: number }>({ yaw: 0, pitch: 0 });
    const currentAimAnglesRef = useRef<{ yaw: number; pitch: number }>({ yaw: 0, pitch: 0 });
    const recoilZRef = useRef<number>(0);
    const cameraShakeRef = useRef<number>(0);
    const isFeverRef = useRef<boolean>(false);
    const cameraBaseZRef = useRef<number>(4.5);
    const currentCameraZRef = useRef<number>(4.5);

    // Helper: Create high-res dynamic texture for slot letters
    const createLetterTexture = useCallback(
      (char: string, status: 'pending' | 'active' | 'completed') => {
        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 256;
        const ctx = canvas.getContext('2d');
        if (!ctx) return new THREE.CanvasTexture(canvas);

        ctx.clearRect(0, 0, 256, 256);

        // Background Box with Neon Border
        ctx.fillStyle =
          status === 'completed'
            ? 'rgba(16, 185, 129, 0.35)'
            : status === 'active'
            ? 'rgba(6, 182, 212, 0.45)'
            : 'rgba(15, 23, 42, 0.5)';

        ctx.beginPath();
        ctx.roundRect(16, 16, 224, 224, 32);
        ctx.fill();

        // Border Glow
        ctx.strokeStyle =
          status === 'completed'
            ? '#34d399'
            : status === 'active'
            ? '#38bdf8'
            : '#475569';
        ctx.lineWidth = status === 'active' ? 10 : 6;
        ctx.shadowColor =
          status === 'completed'
            ? '#10b981'
            : status === 'active'
            ? '#0ea5e9'
            : 'transparent';
        ctx.shadowBlur = status === 'active' ? 25 : 10;
        ctx.stroke();

        // Letter Typography
        ctx.shadowBlur = status === 'active' ? 30 : 5;
        ctx.shadowColor = status === 'active' ? '#67e8f9' : '#000000';
        ctx.fillStyle =
          status === 'completed'
            ? '#ecfdf5'
            : status === 'active'
            ? '#ffffff'
            : '#94a3b8';
        ctx.font = '900 130px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(char.toUpperCase(), 128, 134);

        const texture = new THREE.CanvasTexture(canvas);
        texture.needsUpdate = true;
        return texture;
      },
      []
    );

    // Imperative API Methods exposed to parent component (0ms latency, zero re-renders)
    useImperativeHandle(
      ref,
      () => ({
        aimAtSlot: (slotIdx: number, totalSlots: number) => {
          if (totalSlots <= 0) {
            targetAimAnglesRef.current = { yaw: 0, pitch: 0 };
            return;
          }
          const spacing = Math.min(1.2, 8.5 / Math.max(totalSlots, 1));
          const targetX = (slotIdx - (totalSlots - 1) / 2) * spacing;
          const targetY = 2.4;
          const targetZ = -6.5;

          // Turret muzzle base is around (0, -2.1, -1.8)
          const dx = targetX - 0;
          const dy = targetY - -2.1;
          const dz = targetZ - -1.8;

          const yaw = Math.atan2(dx, -dz);
          const distXZ = Math.sqrt(dx * dx + dz * dz);
          const pitch = Math.atan2(dy, distXZ);

          targetAimAnglesRef.current = { yaw, pitch };
        },

        updateSlots: (chars: string[], typedLetters: string[]) => {
          const scene = sceneRef.current;
          if (!scene) return;

          // Remove old slot objects
          for (const s of slotsRef.current) {
            scene.remove(s.group);
            disposeObject(s.group);
            s.charTexture.dispose();
          }
          slotsRef.current = [];

          const total = chars.length;
          const spacing = Math.min(1.2, 8.5 / Math.max(total, 1));

          chars.forEach((char, idx) => {
            const group = new THREE.Group();
            const posX = (idx - (total - 1) / 2) * spacing;
            const posY = 2.4;
            const posZ = -6.5;
            group.position.set(posX, posY, posZ);

            let status: 'pending' | 'active' | 'completed' = 'pending';
            if (idx < typedLetters.length) {
              status = 'completed';
            } else if (idx === typedLetters.length) {
              status = 'active';
            }

            // 1. Crystal Backdrop Hexagon/Box
            const crystalGeo = new THREE.BoxGeometry(0.92, 1.15, 0.18);
            const crystalMat = new THREE.MeshStandardMaterial({
              color: status === 'completed' ? 0x064e3b : status === 'active' ? 0x083344 : 0x0f172a,
              metalness: 0.9,
              roughness: 0.2,
              transparent: true,
              opacity: 0.88,
            });
            const crystalMesh = new THREE.Mesh(crystalGeo, crystalMat);
            group.add(crystalMesh);

            // 2. Letter Facing Mesh
            const texture = createLetterTexture(char, status);
            const charGeo = new THREE.PlaneGeometry(0.9, 1.1);
            const charMat = new THREE.MeshBasicMaterial({
              map: texture,
              transparent: true,
              depthWrite: false,
            });
            const charMesh = new THREE.Mesh(charGeo, charMat);
            charMesh.position.z = 0.1;
            group.add(charMesh);

            // 3. Neon Rim Halo for Active Slot
            const ringGeo = new THREE.RingGeometry(0.55, 0.62, 32);
            const ringMat = new THREE.MeshBasicMaterial({
              color: status === 'active' ? 0x38bdf8 : 0x10b981,
              side: THREE.DoubleSide,
              transparent: true,
              opacity: status === 'active' ? 0.8 : 0,
            });
            const ringMesh = new THREE.Mesh(ringGeo, ringMat);
            ringMesh.position.z = -0.12;
            group.add(ringMesh);

            scene.add(group);

            slotsRef.current.push({
              group,
              crystalMesh,
              charTexture: texture,
              charMesh,
              ringMesh,
              status,
              basePos: new THREE.Vector3(posX, posY, posZ),
              scaleAnim: status === 'active' ? 1.08 : 1.0,
            });
          });
        },

        fireShot: ({ isCorrect, slotIdx, combo }) => {
          const scene = sceneRef.current;
          if (!scene) return;

          // 1. Recoil Barrel Animation
          recoilZRef.current = -0.45;
          cameraShakeRef.current = prefersReducedMotion() ? 0 : isCorrect ? 0.22 : 0.4;

          // 2. Muzzle Flash Point Light
          if (muzzleLightRef.current) {
            muzzleLightRef.current.intensity = isCorrect ? 8.0 : 5.0;
            muzzleLightRef.current.color.setHex(isCorrect ? (combo >= 5 ? 0xfbbf24 : 0x38bdf8) : 0xf43f5e);
          }

          // 3. Start Position (World Tip of Muzzle)
          const startPos = new THREE.Vector3(0, -1.8, -2.4);
          if (muzzleTipRef.current) {
            muzzleTipRef.current.getWorldPosition(startPos);
          }

          // 4. Target Position
          let targetPos = new THREE.Vector3(0, 2.4, -6.5);
          if (slotsRef.current[slotIdx]) {
            targetPos = slotsRef.current[slotIdx].basePos.clone();
          }

          if (!isCorrect) {
            // Deflect shot randomly on error
            targetPos.x += (Math.random() - 0.5) * 3.5;
            targetPos.y += (Math.random() - 0.5) * 2.0;
          }

          // 5. Create 3D Plasma Bolt Projectile
          const boltGeo = new THREE.SphereGeometry(0.18, 16, 16);
          const boltColor = isCorrect ? (combo >= 5 ? 0xfbbf24 : 0x38bdf8) : 0xf43f5e;
          const boltMat = new THREE.MeshBasicMaterial({
            color: boltColor,
            wireframe: false,
          });
          const boltMesh = new THREE.Mesh(boltGeo, boltMat);
          boltMesh.position.copy(startPos);

          const boltLight = new THREE.PointLight(boltColor, 4, 3.5);
          boltLight.position.copy(startPos);
          scene.add(boltLight);
          scene.add(boltMesh);

          // Trail Line with pre-allocated buffer
          const MAX_TRAIL = 8;
          const trailGeo = new THREE.BufferGeometry();
          const positions = new Float32Array(MAX_TRAIL * 3);
          for (let i = 0; i < MAX_TRAIL; i++) {
            positions[i * 3] = startPos.x;
            positions[i * 3 + 1] = startPos.y;
            positions[i * 3 + 2] = startPos.z;
          }
          trailGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
          const trailMat = new THREE.LineBasicMaterial({
            color: boltColor,
            linewidth: 3,
            transparent: true,
            opacity: 0.8,
          });
          const trailLine = new THREE.Line(trailGeo, trailMat);
          scene.add(trailLine);

          projectilesRef.current.push({
            mesh: boltMesh,
            light: boltLight,
            startPos,
            targetPos,
            progress: 0,
            speed: 0.16, // Fast, punchy response
            isCorrect,
            trailLine,
          });
        },

        triggerWordComplete: (combo: number) => {
          const scene = sceneRef.current;
          if (!scene) return;

          // Word complete: All slots burst into golden victory rings
          cameraShakeRef.current = prefersReducedMotion() ? 0 : 0.5;
          for (const s of slotsRef.current) {
            s.scaleAnim = 1.35;
          }

          // Spawn 3D victory burst
          for (let i = 0; i < 45; i++) {
            const shardGeo = new THREE.BoxGeometry(0.12, 0.12, 0.12);
            const shardMat = new THREE.MeshBasicMaterial({
              color: combo >= 5 ? 0xf59e0b : 0x38bdf8,
            });
            const mesh = new THREE.Mesh(shardGeo, shardMat);
            mesh.position.set((Math.random() - 0.5) * 4, 2.4, -6.5);
            scene.add(mesh);

            const speed = 4.0 + Math.random() * 5.0;
            const theta = Math.random() * Math.PI * 2;
            const phi = Math.random() * Math.PI;

            shardsRef.current.push({
              mesh,
              velocity: new THREE.Vector3(
                Math.sin(phi) * Math.cos(theta) * speed,
                Math.sin(phi) * Math.sin(theta) * speed,
                Math.cos(phi) * speed
              ),
              rotVelocity: new THREE.Vector3(Math.random() * 8, Math.random() * 8, Math.random() * 8),
              life: 1.0,
              maxLife: 1.0,
            });
          }
        },

        setFeverMode: (isFever: boolean) => {
          isFeverRef.current = isFever;
          if (dirLightRef.current) {
            dirLightRef.current.color.setHex(isFever ? 0xfbbf24 : 0x38bdf8);
          }
          for (const grid of [grid1Ref.current, grid2Ref.current]) {
            if (!grid) continue;
            const mat = grid.material as THREE.LineBasicMaterial;
            mat.color.setHex(isFever ? 0xf59e0b : 0x0284c7);
            mat.opacity = isFever ? 0.55 : 0.35;
          }
          cameraBaseZRef.current = isFever ? 3.9 : 4.5;
        },
      }),
      [createLetterTexture]
    );

    // Spawn 3D Shards upon hit
    const spawn3DHitShards = useCallback(
      (pos: THREE.Vector3, isCorrect: boolean) => {
        const scene = sceneRef.current;
        if (!scene) return;

        const count = isCorrect ? 24 : 14;
        const color = isCorrect ? (isFeverRef.current ? 0xfbbf24 : 0x38bdf8) : 0xf43f5e;

        for (let i = 0; i < count; i++) {
          const geo =
            i % 2 === 0
              ? new THREE.TetrahedronGeometry(0.12)
              : new THREE.BoxGeometry(0.09, 0.09, 0.09);
          const mat = new THREE.MeshBasicMaterial({ color });
          const mesh = new THREE.Mesh(geo, mat);
          mesh.position.copy(pos);
          scene.add(mesh);

          const speed = 2.5 + Math.random() * 4.5;
          const theta = Math.random() * Math.PI * 2;
          const phi = Math.random() * Math.PI;

          shardsRef.current.push({
            mesh,
            velocity: new THREE.Vector3(
              Math.sin(phi) * Math.cos(theta) * speed,
              Math.sin(phi) * Math.sin(theta) * speed + 1.2,
              Math.cos(phi) * speed
            ),
            rotVelocity: new THREE.Vector3(Math.random() * 10, Math.random() * 10, Math.random() * 10),
            life: 0.9,
            maxLife: 0.9,
          });
        }

        // Spawn 3D Shockwave Ring
        const ringGeo = new THREE.RingGeometry(0.2, 0.35, 32);
        const ringMat = new THREE.MeshBasicMaterial({
          color,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.9,
        });
        const shockRing = new THREE.Mesh(ringGeo, ringMat);
        shockRing.position.copy(pos);
        shockRing.position.z += 0.05;
        scene.add(shockRing);

        shockwavesRef.current.push({
          mesh: shockRing,
          scale: 1,
          maxScale: 6.5,
          alpha: 1.0,
        });
      },
      []
    );

    // Initialize Three.js Scene, Camera, Lights, Turret & Render Loop
    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      const width = container.clientWidth || window.innerWidth;
      const height = container.clientHeight || window.innerHeight;

      // 1. Scene
      const scene = new THREE.Scene();
      scene.fog = new THREE.FogExp2(0x060814, 0.045);
      sceneRef.current = scene;

      // 2. Camera
      const camera = new THREE.PerspectiveCamera(54, width / height, 0.1, 100);
      camera.position.set(0, 0, 4.5);
      cameraRef.current = camera;

      // 3. WebGL Renderer
      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
      renderer.setSize(width, height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.2;
      container.innerHTML = '';
      container.appendChild(renderer.domElement);
      rendererRef.current = renderer;

      // 4. Lights
      const ambient = new THREE.AmbientLight(0x1e293b, 1.4);
      scene.add(ambient);
      ambientLightRef.current = ambient;

      const dirLight = new THREE.DirectionalLight(0x38bdf8, 2.2);
      dirLight.position.set(0, 8, 5);
      scene.add(dirLight);
      dirLightRef.current = dirLight;

      // 5. Starfield Dust (Cyber space floating particles)
      const starGeo = new THREE.BufferGeometry();
      const starCount = 500;
      const starPositions = new Float32Array(starCount * 3);
      for (let i = 0; i < starCount * 3; i += 3) {
        starPositions[i] = (Math.random() - 0.5) * 35;
        starPositions[i + 1] = (Math.random() - 0.5) * 20;
        starPositions[i + 2] = -Math.random() * 40;
      }
      starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
      const starMat = new THREE.PointsMaterial({
        color: 0x38bdf8,
        size: 0.12,
        transparent: true,
        opacity: 0.65,
      });
      const starfield = new THREE.Points(starGeo, starMat);
      scene.add(starfield);
      starfieldRef.current = starfield;

      // 6. Infinite Cyber Grid (2 helpers stitching together for endless scroll)
      const grid1 = new THREE.GridHelper(50, 50, 0x0ea5e9, 0x0369a1);
      grid1.position.set(0, -3.2, -15);
      grid1.material.transparent = true;
      grid1.material.opacity = 0.35;
      scene.add(grid1);
      grid1Ref.current = grid1;

      const grid2 = new THREE.GridHelper(50, 50, 0x0ea5e9, 0x0369a1);
      grid2.position.set(0, -3.2, -65);
      grid2.material.transparent = true;
      grid2.material.opacity = 0.35;
      scene.add(grid2);
      grid2Ref.current = grid2;

      // 7. Sci-Fi Cannon Turret Construction
      const turretBaseGroup = new THREE.Group();
      turretBaseGroup.position.set(0, -2.5, 0.5);

      // Base Pedestal: Metallic Hexagon
      const pedestalGeo = new THREE.CylinderGeometry(1.6, 1.9, 0.35, 6);
      const pedestalMat = new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        metalness: 0.85,
        roughness: 0.2,
      });
      const pedestalMesh = new THREE.Mesh(pedestalGeo, pedestalMat);
      turretBaseGroup.add(pedestalMesh);

      // Neon LED Accent Ring on Base
      const ledTorusGeo = new THREE.TorusGeometry(1.62, 0.04, 8, 32);
      const ledMat = new THREE.MeshBasicMaterial({ color: 0x06b6d4 });
      const ledRing = new THREE.Mesh(ledTorusGeo, ledMat);
      ledRing.rotation.x = Math.PI / 2;
      ledRing.position.y = 0.16;
      turretBaseGroup.add(ledRing);

      // Turret Pivot Group (Rotates Yaw: Left / Right)
      const pivotGroup = new THREE.Group();
      pivotGroup.position.set(0, 0.3, 0);
      turretBaseGroup.add(pivotGroup);
      turretPivotRef.current = pivotGroup;

      // Pivot Body Housing
      const housingGeo = new THREE.CylinderGeometry(0.85, 1.05, 0.6, 16);
      const housingMat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        metalness: 0.8,
        roughness: 0.25,
      });
      const housingMesh = new THREE.Mesh(housingGeo, housingMat);
      pivotGroup.add(housingMesh);

      // Cannon Barrel Group (Rotates Pitch: Up / Down & Recoils)
      const barrelGroup = new THREE.Group();
      barrelGroup.position.set(0, 0.35, 0);
      pivotGroup.add(barrelGroup);
      cannonBarrelGroupRef.current = barrelGroup;

      // Dual Railgun Barrels
      const barrelMat = new THREE.MeshStandardMaterial({
        color: 0x090d16,
        metalness: 0.95,
        roughness: 0.15,
      });
      const barrelGeo = new THREE.CylinderGeometry(0.14, 0.14, 2.4, 16);
      barrelGeo.rotateX(Math.PI / 2); // Point towards negative Z

      // Left Barrel
      const barrelLeft = new THREE.Mesh(barrelGeo, barrelMat);
      barrelLeft.position.set(-0.24, 0, -1.2);
      barrelGroup.add(barrelLeft);

      // Right Barrel
      const barrelRight = new THREE.Mesh(barrelGeo, barrelMat);
      barrelRight.position.set(0.24, 0, -1.2);
      barrelGroup.add(barrelRight);

      // Energy Coils on Barrels (Glowing Cyan Rings)
      [-0.6, -1.2, -1.8].forEach((zOffset) => {
        const coilGeo = new THREE.TorusGeometry(0.42, 0.035, 8, 24);
        const coilMesh = new THREE.Mesh(coilGeo, ledMat);
        coilMesh.position.set(0, 0, zOffset);
        barrelGroup.add(coilMesh);
      });

      // Muzzle Tip Anchor for accurate projectile ejection
      const muzzleTip = new THREE.Object3D();
      muzzleTip.position.set(0, 0, -2.4);
      barrelGroup.add(muzzleTip);
      muzzleTipRef.current = muzzleTip;

      // Muzzle Point Light
      const muzzleLight = new THREE.PointLight(0x38bdf8, 0, 5);
      muzzleLight.position.set(0, 0, -2.5);
      barrelGroup.add(muzzleLight);
      muzzleLightRef.current = muzzleLight;

      scene.add(turretBaseGroup);
      turretBaseRef.current = turretBaseGroup;

      onCanvasReadyRef.current?.();

      // Handle Resize
      const handleResize = () => {
        if (!containerRef.current || !rendererRef.current || !cameraRef.current) return;
        const w = containerRef.current.clientWidth || window.innerWidth;
        const h = containerRef.current.clientHeight || window.innerHeight;
        cameraRef.current.aspect = w / h;
        cameraRef.current.updateProjectionMatrix();
        rendererRef.current.setSize(w, h);
      };
      window.addEventListener('resize', handleResize);

      // 8. High-Performance 120 FPS Three.js Render Loop
      let animId: number;
      let lastTime = performance.now();

      const render = () => {
        const now = performance.now();
        const dt = Math.min((now - lastTime) / 1000, 0.1);
        lastTime = now;

        // 1. Grid Infinite Scroll towards player
        const scrollSpeed = isFeverRef.current ? 18 : 10;
        if (grid1Ref.current && grid2Ref.current) {
          grid1Ref.current.position.z += scrollSpeed * dt;
          grid2Ref.current.position.z += scrollSpeed * dt;

          if (grid1Ref.current.position.z > 10) {
            grid1Ref.current.position.z = grid2Ref.current.position.z - 50;
          }
          if (grid2Ref.current.position.z > 10) {
            grid2Ref.current.position.z = grid1Ref.current.position.z - 50;
          }
        }

        // 2. Starfield Floating Drift
        if (starfieldRef.current) {
          starfieldRef.current.rotation.y += 0.02 * dt;
        }

        // 3. Smooth Turret Aiming (Yaw & Pitch)
        const targetYaw = targetAimAnglesRef.current.yaw;
        const targetPitch = targetAimAnglesRef.current.pitch;

        currentAimAnglesRef.current.yaw +=
          (targetYaw - currentAimAnglesRef.current.yaw) * Math.min(1, dt * 18);
        currentAimAnglesRef.current.pitch +=
          (targetPitch - currentAimAnglesRef.current.pitch) * Math.min(1, dt * 18);

        if (turretPivotRef.current) {
          turretPivotRef.current.rotation.y = currentAimAnglesRef.current.yaw;
        }
        if (cannonBarrelGroupRef.current) {
          cannonBarrelGroupRef.current.rotation.x = currentAimAnglesRef.current.pitch;

          // Recoil recovery spring
          recoilZRef.current += (0 - recoilZRef.current) * Math.min(1, dt * 14);
          cannonBarrelGroupRef.current.position.z = recoilZRef.current;
        }

        // 4. Muzzle Light Decay
        if (muzzleLightRef.current && muzzleLightRef.current.intensity > 0) {
          muzzleLightRef.current.intensity = Math.max(0, muzzleLightRef.current.intensity - dt * 25);
        }

        // 5. Update Slots Animations
        for (const slot of slotsRef.current) {
          if (slot.status === 'active') {
            // Subtle hover float & gentle idle breathing
            slot.group.position.y = slot.basePos.y + Math.sin(now * 0.005) * 0.08;
            slot.crystalMesh.rotation.y = Math.sin(now * 0.003) * 0.06;
            slot.ringMesh.rotation.z += dt * 1.5;
          }
          // Scale spring
          slot.scaleAnim += (1.0 - slot.scaleAnim) * Math.min(1, dt * 12);
          slot.group.scale.setScalar(slot.scaleAnim);
        }

        // 6. Update Projectiles
        const activeProjectiles: Projectile3D[] = [];
        for (const p of projectilesRef.current) {
          p.progress += p.speed;

          // Parabolic / Linear 3D Trajectory
          const curPos = new THREE.Vector3().lerpVectors(p.startPos, p.targetPos, Math.min(1, p.progress));
          p.mesh.position.copy(curPos);
          p.light.position.copy(curPos);

          // Update Trail Line buffer efficiently
          const posAttr = p.trailLine.geometry.attributes.position as THREE.BufferAttribute;
          if (posAttr) {
            const arr = posAttr.array as Float32Array;
            for (let i = 7; i > 0; i--) {
              arr[i * 3] = arr[(i - 1) * 3];
              arr[i * 3 + 1] = arr[(i - 1) * 3 + 1];
              arr[i * 3 + 2] = arr[(i - 1) * 3 + 2];
            }
            arr[0] = curPos.x;
            arr[1] = curPos.y;
            arr[2] = curPos.z;
            posAttr.needsUpdate = true;
          }

          if (p.progress >= 1.0) {
            // Hit Target!
            spawn3DHitShards(p.targetPos, p.isCorrect);

            scene.remove(p.mesh);
            scene.remove(p.light);
            scene.remove(p.trailLine);
            disposeObject(p.mesh);
            disposeObject(p.trailLine);
            p.light.dispose();
          } else {
            activeProjectiles.push(p);
          }
        }
        projectilesRef.current = activeProjectiles;

        // 7. Update Shards
        const activeShards: Shard3D[] = [];
        for (const s of shardsRef.current) {
          s.mesh.position.addScaledVector(s.velocity, dt);
          s.mesh.rotation.x += s.rotVelocity.x * dt;
          s.mesh.rotation.y += s.rotVelocity.y * dt;
          s.velocity.y -= 9.8 * dt; // Gravity
          s.life -= dt;

          const scale = Math.max(0.01, s.life / s.maxLife);
          s.mesh.scale.setScalar(scale);

          if (s.life > 0) {
            activeShards.push(s);
          } else {
            scene.remove(s.mesh);
            disposeObject(s.mesh);
          }
        }
        shardsRef.current = activeShards;

        // 8. Update Shockwaves
        const activeShockwaves: Shockwave3D[] = [];
        for (const sw of shockwavesRef.current) {
          sw.scale += (sw.maxScale - sw.scale) * Math.min(1, dt * 12);
          sw.alpha -= dt * 2.5;
          sw.mesh.scale.setScalar(sw.scale);

          const mat = sw.mesh.material as THREE.MeshBasicMaterial;
          mat.opacity = Math.max(0, sw.alpha);

          if (sw.alpha > 0) {
            activeShockwaves.push(sw);
          } else {
            scene.remove(sw.mesh);
            disposeObject(sw.mesh);
          }
        }
        shockwavesRef.current = activeShockwaves;

        // 9. Camera Shake & Zoom Interpolation
        cameraShakeRef.current = Math.max(0, cameraShakeRef.current - dt * 2.2);
        currentCameraZRef.current +=
          (cameraBaseZRef.current - currentCameraZRef.current) * Math.min(1, dt * 6);

        if (cameraRef.current) {
          const shakeMag = cameraShakeRef.current * 0.15;
          cameraRef.current.position.x = (Math.random() - 0.5) * shakeMag;
          cameraRef.current.position.y = (Math.random() - 0.5) * shakeMag;
          cameraRef.current.position.z = currentCameraZRef.current + (Math.random() - 0.5) * shakeMag;
          cameraRef.current.lookAt(0, 0.4, -4.5);
        }

        // Render Frame
        if (!document.hidden) renderer.render(scene, camera);
        animId = requestAnimationFrame(render);
      };

      animId = requestAnimationFrame(render);

      // Cleanup
      return () => {
        cancelAnimationFrame(animId);
        window.removeEventListener('resize', handleResize);
        disposeObject(scene);
        slotsRef.current.forEach((sl) => sl.charTexture.dispose());
        slotsRef.current = [];
        projectilesRef.current = [];
        shardsRef.current = [];
        shockwavesRef.current = [];
        sceneRef.current = null;
        renderer.dispose();
        renderer.forceContextLoss();
        container.innerHTML = '';
      };
    }, [spawn3DHitShards]);

    return (
      <div
        ref={containerRef}
        className="pointer-events-none absolute inset-0 z-0 h-full w-full overflow-hidden select-none"
      />
    );
  }
);

Arena3DCanvas.displayName = 'Arena3DCanvas';
