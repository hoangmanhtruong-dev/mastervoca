/**
 * Environment elements for the 3D adventure map:
 * - Water plane with deep horizon shader waves
 * - Horizon distant silhouette mountains and atmospheric fog band
 * - Clouds (low-poly drifting)
 * - Particle effects (fireflies, snow)
 * - Fog
 *
 * Pure factory functions – no DOM access at module level.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Biome, BiomePalette } from '@/lib/games/adventureBiomes';

function hexInt(hex: string): number {
  return parseInt(hex.replace('#', ''), 16);
}

// ────────────────────────────── PRNG ──────────────────────────────────────────
/**
 * Mulberry32 seeded pseudo-random generator.
 * Produces deterministic numbers in [0, 1) across frames and sessions.
 */
function createSeededRandom(initialSeed: number): () => number {
  let s = initialSeed;
  return (): number => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ────────────────────────────── GLSL Shaders ─────────────────────────────────

const WATER_VERTEX_SHADER = /* glsl */ `
varying vec3 vWorldPosition;

void main() {
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldPosition = worldPos.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const WATER_FRAGMENT_SHADER = /* glsl */ `
uniform float uTime;
uniform vec3 uColorWater;
uniform vec3 uColorWaterDeep;
uniform vec3 uColorSkyBottom;
uniform vec3 uColorFog;
uniform vec3 uColorLight;
uniform vec3 uColorAccent;
uniform vec3 uSunDirection;

varying vec3 vWorldPosition;

void main() {
  float dist = length(vWorldPosition.xz);

  // 1. Color gradient from near archipelago to deep ocean to horizon atmosphere
  float deepFactor = smoothstep(12.0, 60.0, dist);
  vec3 waterCol = mix(uColorWater, uColorWaterDeep, deepFactor);

  float horizonFactor = smoothstep(60.0, 190.0, dist);
  vec3 horizonCol = mix(uColorSkyBottom, uColorFog, 0.45);
  vec3 baseColor = mix(waterCol, horizonCol, horizonFactor);

  // 2. Alpha fade out softly at outer radius to blend seamlessly with CSS gradient
  float nearAlpha = mix(0.86, 0.95, deepFactor);
  float fadeOut = 1.0 - smoothstep(130.0, 290.0, dist);
  float alpha = nearAlpha * fadeOut;

  // 3. Multi-layer procedural GPU waves (perturbed normal)
  vec2 p = vWorldPosition.xz;
  float t = uTime;

  float a1 = (p.x * 0.30 + p.y * 0.22) + t * 0.85;
  float dx = cos(a1) * 0.30 * 0.08;
  float dz = cos(a1) * 0.22 * 0.08;

  float a2 = (p.x * -0.24 + p.y * 0.38) + t * 0.65;
  dx += cos(a2) * (-0.24) * 0.07;
  dz += cos(a2) * 0.38 * 0.07;

  float a3 = (p.x * 0.70 - p.y * 0.60) - t * 1.30;
  dx += cos(a3) * 0.70 * 0.035;
  dz += cos(a3) * (-0.60) * 0.035;

  float a4 = (p.x * 1.50 + p.y * 1.30) + t * 1.90;
  dx += cos(a4) * 1.50 * 0.016;
  dz += cos(a4) * 1.30 * 0.016;

  vec3 normal = normalize(vec3(-dx, 1.0, -dz));

  // 4. View and Lighting vectors
  vec3 viewDir = normalize(cameraPosition - vWorldPosition);
  vec3 lightDir = normalize(uSunDirection);
  vec3 halfDir = normalize(lightDir + viewDir);

  // 5. Specular highlights & time-varying sparkle
  float NdotH = max(dot(normal, halfDir), 0.0);
  float specBase = pow(NdotH, 50.0);

  float sparkleNoise = sin(p.x * 7.0 + t * 4.0) * cos(p.y * 7.0 - t * 3.5);
  float sparkle = pow(NdotH, 140.0) * (0.6 + 0.4 * sparkleNoise);
  vec3 specCol = uColorLight * (specBase * 0.45 + sparkle * 1.3);

  // 6. Fresnel reflection and accent reflection streak near the islands
  float NdotV = max(dot(normal, viewDir), 0.0);
  float fresnel = pow(1.0 - NdotV, 3.5);

  float nearIslandFactor = 1.0 - smoothstep(6.0, 42.0, dist);
  float accentStreak = (fresnel * 0.2 + pow(NdotH, 24.0) * 0.35) * nearIslandFactor;
  vec3 accentCol = uColorAccent * (accentStreak * 0.3);

  // 7. Compose final color
  vec3 skyReflectCol = mix(uColorSkyBottom, uColorFog, 0.35);
  vec3 finalColor = mix(baseColor, skyReflectCol, fresnel * 0.32 * (1.0 - horizonFactor * 0.7));
  finalColor += specCol;
  finalColor += accentCol;

  gl_FragColor = vec4(finalColor, alpha);
}
`;

const HORIZON_VERTEX_SHADER = /* glsl */ `
varying float vY;

void main() {
  vY = position.y;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const HORIZON_FRAGMENT_SHADER = /* glsl */ `
uniform vec3 uColorFog;
uniform vec3 uColorSkyBottom;

varying float vY;

void main() {
  // vY ranges from -4.0 (sea level) to 36.0 (sky)
  float t = clamp((vY + 4.0) / 40.0, 0.0, 1.0);
  float alpha = (1.0 - smoothstep(0.0, 0.9, t)) * 0.42;
  vec3 col = mix(uColorFog, uColorSkyBottom, t * 0.4);
  gl_FragColor = vec4(col, alpha);
}
`;

// ────────────────────────────── horizon helpers ──────────────────────────────

function buildDistantMountains(palette: BiomePalette): THREE.Mesh | null {
  const rand = createSeededRandom(424242);
  const mountainGeos: THREE.BufferGeometry[] = [];
  const mountainCount = 36;

  for (let i = 0; i < mountainCount; i++) {
    const baseAngle = (i / mountainCount) * Math.PI * 2;
    const angleJitter = (rand() - 0.5) * ((Math.PI * 2) / mountainCount) * 0.7;
    const angle = baseAngle + angleJitter;

    // Radius between 125 and 188 (far away from islands at x in [-9,9], z in [-3,3])
    const radius = 125 + rand() * 63;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;

    const height = 6 + rand() * 9; // thấp, thoải: dải đồi xa chứ không phải tháp
    const baseRadius = 14 + rand() * 16;
    const segments = 4 + Math.floor(rand() * 3); // 4, 5, or 6 sides for low-poly silhouette

    const cone = new THREE.ConeGeometry(baseRadius, height, segments);
    cone.scale(0.8 + rand() * 0.4, 1.0, 0.8 + rand() * 0.4);
    cone.rotateY(rand() * Math.PI * 2);
    // Base submerged under water at y = -4, peak at y = -4 + height
    cone.translate(x, -4 + height / 2, z);
    mountainGeos.push(cone);

    // Occasional shoulder peak (sub-mountain)
    if (rand() > 0.4) {
      const subHeight = height * (0.55 + rand() * 0.25);
      const subBaseRadius = baseRadius * (0.6 + rand() * 0.2);
      const subOffsetAngle = angle + (rand() - 0.5) * 0.08;
      const subRadius = radius + (rand() - 0.5) * 8;
      const subX = Math.cos(subOffsetAngle) * subRadius;
      const subZ = Math.sin(subOffsetAngle) * subRadius;

      const subCone = new THREE.ConeGeometry(subBaseRadius, subHeight, segments);
      subCone.scale(0.7 + rand() * 0.5, 1.0, 0.7 + rand() * 0.5);
      subCone.rotateY(rand() * Math.PI * 2);
      subCone.translate(subX, -4 + subHeight / 2, subZ);
      mountainGeos.push(subCone);
    }
  }

  const mergedGeo = mergeGeometries(mountainGeos, false);
  for (let i = 0; i < mountainGeos.length; i++) {
    mountainGeos[i]?.dispose();
  }

  if (!mergedGeo) return null;

  const fogColor = new THREE.Color(hexInt(palette.fog));
  const cliffDarkColor = new THREE.Color(hexInt(palette.cliffDark));
  // Blend fog and cliffDark so distant mountains look like misty silhouettes
  const mountainColor = fogColor.clone().lerp(cliffDarkColor, 0.55);

  const mat = new THREE.MeshBasicMaterial({
    color: mountainColor,
    transparent: true,
    opacity: 0.9,
    depthWrite: true,
    fog: false,
  });

  return new THREE.Mesh(mergedGeo, mat);
}

function buildHorizonBand(palette: BiomePalette): THREE.Mesh {
  // Cylindrical band at radius 260
  const bandGeo = new THREE.CylinderGeometry(265, 255, 40, 64, 1, true);
  // Place base at y = -4 (underwater) to y = 36
  bandGeo.translate(0, 16, 0);

  const mat = new THREE.ShaderMaterial({
    vertexShader: HORIZON_VERTEX_SHADER,
    fragmentShader: HORIZON_FRAGMENT_SHADER,
    uniforms: {
      uColorFog: { value: new THREE.Color(hexInt(palette.fog)) },
      uColorSkyBottom: { value: new THREE.Color(hexInt(palette.skyBottom)) },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
  });

  return new THREE.Mesh(bandGeo, mat);
}

// ────────────────────────────── water ────────────────────────────────────────

export interface WaterMesh {
  mesh: THREE.Mesh;
  animate: (t: number) => void;
}

export function buildWater(palette: BiomePalette): WaterMesh {
  // Large horizontal disk extending to horizon (radius 300)
  const geo = new THREE.CircleGeometry(300, 64);
  geo.rotateX(-Math.PI / 2);

  const uniforms: Record<string, THREE.IUniform<unknown>> = {
    uTime: { value: 0 },
    uColorWater: { value: new THREE.Color(hexInt(palette.water)) },
    uColorWaterDeep: { value: new THREE.Color(hexInt(palette.waterDeep)) },
    uColorSkyBottom: { value: new THREE.Color(hexInt(palette.skyBottom)) },
    uColorFog: { value: new THREE.Color(hexInt(palette.fog)) },
    uColorLight: { value: new THREE.Color(hexInt(palette.light)) },
    uColorAccent: { value: new THREE.Color(hexInt(palette.accent)) },
    uSunDirection: { value: new THREE.Vector3(-5, 10, 6).normalize() },
  };

  const mat = new THREE.ShaderMaterial({
    vertexShader: WATER_VERTEX_SHADER,
    fragmentShader: WATER_FRAGMENT_SHADER,
    uniforms,
    transparent: true,
    depthWrite: false,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = -2.5;

  // Add horizon silhouettes and atmospheric fog band as children
  const distantMountains = buildDistantMountains(palette);
  if (distantMountains) {
    mesh.add(distantMountains);
  }
  const horizonBand = buildHorizonBand(palette);
  mesh.add(horizonBand);

  // Ensure camera far plane is sufficient to view the extended horizon (camera far default is 120 in AdventureMap3D)
  mesh.onBeforeRender = (_renderer, _scene, camera): void => {
    if (camera instanceof THREE.PerspectiveCamera && camera.far < 600) {
      camera.far = 600;
      camera.updateProjectionMatrix();
    }
  };

  const animate = (t: number): void => {
    uniforms.uTime.value = t;
  };

  return { mesh, animate };
}

// ────────────────────────────── clouds ───────────────────────────────────────

export interface CloudGroup {
  group: THREE.Group;
  animate: (t: number) => void;
}

export function buildClouds(palette: BiomePalette): CloudGroup {
  const group = new THREE.Group();
  const cloudMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.35,
    depthWrite: false,
  });
  const sphereGeo = new THREE.SphereGeometry(1, 5, 4);
  const cloudCount = 8;

  for (let i = 0; i < cloudCount; i++) {
    const cloud = new THREE.Group();
    // Each cloud is 2-3 spheres grouped
    const puffCount = 2 + (i % 2);
    for (let j = 0; j < puffCount; j++) {
      const puff = new THREE.Mesh(sphereGeo, cloudMat);
      const scale = 0.5 + (j === 1 ? 0.3 : 0);
      puff.scale.set(scale * 1.5, scale * 0.6, scale);
      puff.position.x = (j - 1) * 0.6;
      cloud.add(puff);
    }
    cloud.position.set(
      (i - cloudCount / 2) * 5 + (i % 3) * 2,
      3 + (i % 3) * 1.5,
      (i % 2 === 0 ? -8 : 4) + i * 0.5,
    );
    group.add(cloud);
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- cùng chữ ký animate(t) với các hiệu ứng khác
  const animate = (t: number): void => {
    for (let i = 0; i < group.children.length; i++) {
      const cloud = group.children[i];
      cloud.position.x += 0.003;
      // Wrap around
      if (cloud.position.x > 25) cloud.position.x = -25;
    }
  };

  // Tint with the fog/sky color slightly
  const fogColor = hexInt(palette.fog);
  const r = ((fogColor >> 16) & 0xff) / 255;
  const g = ((fogColor >> 8) & 0xff) / 255;
  const b = (fogColor & 0xff) / 255;
  cloudMat.color.setRGB(
    0.8 + r * 0.2,
    0.8 + g * 0.2,
    0.8 + b * 0.2,
  );

  return { group, animate };
}

// ────────────────────────────── particles ────────────────────────────────────

export interface ParticleSystem {
  points: THREE.Points;
  animate: (t: number) => void;
}

export function buildFireflies(palette: BiomePalette): ParticleSystem {
  const count = 40;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 20;
    positions[i * 3 + 1] = Math.random() * 4 - 0.5;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 20;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  const mat = new THREE.PointsMaterial({
    color: hexInt(palette.accent),
    size: 0.08,
    transparent: true,
    opacity: 0.7,
    depthWrite: false,
  });
  const points = new THREE.Points(geo, mat);

  const animate = (t: number): void => {
    mat.opacity = 0.4 + Math.sin(t * 2) * 0.3;
    points.rotation.y = t * 0.02;
  };

  return { points, animate };
}

export function buildSnowParticles(): ParticleSystem {
  const count = 80;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 25;
    positions[i * 3 + 1] = Math.random() * 8;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 25;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  const mat = new THREE.PointsMaterial({
    color: 0xffffff,
    size: 0.06,
    transparent: true,
    opacity: 0.6,
    depthWrite: false,
  });
  const points = new THREE.Points(geo, mat);

  const animate = (t: number): void => {
    const posAttr = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < count; i++) {
      let y = posAttr.getY(i) - 0.01;
      if (y < -2) y = 8;
      posAttr.setY(i, y);
      posAttr.setX(i, posAttr.getX(i) + Math.sin(t + i) * 0.002);
    }
    posAttr.needsUpdate = true;
  };

  return { points, animate };
}

// ────────────────────────────── build all environment ────────────────────────

export interface EnvironmentMeshes {
  water: WaterMesh;
  clouds: CloudGroup | null;
  fireflies: ParticleSystem | null;
  snow: ParticleSystem | null;
  fog: THREE.FogExp2 | null;
  /** Dispose all environment resources */
  dispose: () => void;
  /** Per-frame animation */
  animate: (t: number, reduced: boolean) => void;
}

export function buildEnvironment(biome: Biome): EnvironmentMeshes {
  const { palette, fx } = biome;

  const water = buildWater(palette);
  const clouds = fx.clouds ? buildClouds(palette) : null;
  const fireflies = fx.fireflies ? buildFireflies(palette) : null;
  const snow = fx.snow ? buildSnowParticles() : null;
  const fog = new THREE.FogExp2(hexInt(palette.fog), 0.018);

  const dispose = (): void => {
    water.mesh.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.geometry?.dispose();
        if (Array.isArray(child.material)) {
          child.material.forEach((m) => m.dispose());
        } else if (child.material) {
          (child.material as THREE.Material).dispose();
        }
      }
    });

    if (clouds) {
      clouds.group.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.geometry?.dispose();
          (child.material as THREE.Material)?.dispose();
        }
      });
    }
    if (fireflies) {
      fireflies.points.geometry.dispose();
      (fireflies.points.material as THREE.Material).dispose();
    }
    if (snow) {
      snow.points.geometry.dispose();
      (snow.points.material as THREE.Material).dispose();
    }
  };

  const animate = (t: number, reduced: boolean): void => {
    if (!reduced) {
      water.animate(t);
      clouds?.animate(t);
      fireflies?.animate(t);
      snow?.animate(t);
    }
  };

  return { water, clouds, fireflies, snow, fog, dispose, animate };
}
