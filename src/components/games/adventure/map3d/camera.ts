/**
 * Camera controller for the 3D adventure map.
 * Manages orbit around a target point with yaw, pitch, distance.
 * Pure logic – no DOM access at module level.
 */
import * as THREE from 'three';
import type { IslandPos } from './layout';

export interface CameraState {
  target: THREE.Vector3;
  yaw: number;      // radians
  pitch: number;     // radians (clamped)
  distance: number;
}

const PITCH_MIN = 0.3;   // ~17° – don't go too flat
const PITCH_MAX = 1.35;  // ~77° – don't go full top-down
const DIST_MIN = 6;
const DIST_MAX = 44;
const NARROW_DIST = 19; // khoảng cách mặc định trên màn hình hẹp
const LERP_SPEED = 4;    // per second

export function createCameraState(): CameraState {
  return {
    target: new THREE.Vector3(0, 0.8, 0),
    yaw: 0.4,
    pitch: 1.08,        // ~49° tilt – nice isometric-ish
    distance: 16,
  };
}

/**
 * Compute a default camera state that frames all islands.
 */
export function fitAllIslands(
  positions: IslandPos[],
  aspect: number,
  fovDeg: number,
  /** Đảo nên nằm giữa khung khi màn hình hẹp (điện thoại) */
  focus?: IslandPos,
): CameraState {
  if (positions.length === 0) return createCameraState();

  // Bounding box
  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;
  for (const p of positions) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }

  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const cz = (minZ + maxZ) / 2;

  const spanX = (maxX - minX) + 4.6; // chừa chỗ cho bán kính đảo và nhãn
  const spanZ = (maxZ - minZ) + 2.2;
  const spanY = (maxY - minY) + 2;

  const pitch = 1.08;
  const yaw = 0.2;
  const tanHalf = Math.tan(THREE.MathUtils.degToRad(fovDeg) / 2);
  // Bề rộng nhìn thấy = 2·d·tan(fov/2)·aspect; chiều cao nhìn thấy gồm chiều sâu (z) đã nghiêng và độ cao (y)
  const distW = spanX / (2 * tanHalf * aspect);
  const distH = (spanZ * Math.sin(pitch) + spanY * Math.cos(pitch) + 2.2) / (2 * tanHalf);
  let distance = Math.min(DIST_MAX, Math.max(DIST_MIN, Math.max(distW, distH)));
  // Màn hình hẹp: không thể nhét cả vùng mà vẫn đọc được nhãn, nên phóng gần vào đảo đang học (kéo để đi tiếp)
  const narrow = aspect < 1.1;
  if (narrow) distance = Math.min(distance, NARROW_DIST);

  return {
    target: narrow && focus ? new THREE.Vector3(focus.x, focus.y, focus.z) : new THREE.Vector3(cx, cy, cz),
    yaw,
    pitch,
    distance,
  };
}

/**
 * Apply camera state to a Three.js PerspectiveCamera (lerp toward desired).
 */
export function applyCameraState(
  camera: THREE.PerspectiveCamera,
  current: CameraState,
  desired: CameraState,
  dt: number,
): void {
  const t = Math.min(1, LERP_SPEED * dt);

  current.target.lerp(desired.target, t);
  current.yaw += (desired.yaw - current.yaw) * t;
  current.pitch += (desired.pitch - current.pitch) * t;
  current.distance += (desired.distance - current.distance) * t;

  // Clamp
  current.pitch = Math.max(PITCH_MIN, Math.min(PITCH_MAX, current.pitch));
  current.distance = Math.max(DIST_MIN, Math.min(DIST_MAX, current.distance));

  // Spherical -> Cartesian
  const d = current.distance;
  const cp = Math.cos(current.pitch);
  const sp = Math.sin(current.pitch);
  const cy = Math.cos(current.yaw);
  const sy = Math.sin(current.yaw);

  camera.position.set(
    current.target.x + d * cp * sy,
    current.target.y + d * sp,
    current.target.z + d * cp * cy,
  );
  camera.lookAt(current.target);
  camera.updateProjectionMatrix();
}

/** Pan the target based on pointer drag delta (in pixels). */
export function panCamera(
  desired: CameraState,
  dx: number,
  dz: number,
  canvasWidth: number,
): void {
  const scale = (desired.distance / canvasWidth) * 2;
  const cy = Math.cos(desired.yaw);
  const sy = Math.sin(desired.yaw);

  // Pan perpendicular to view direction
  desired.target.x += (-dx * cy - dz * sy) * scale;
  desired.target.z += (dx * sy - dz * cy) * scale;
}

/** Zoom (positive = zoom in). */
export function zoomCamera(desired: CameraState, delta: number): void {
  desired.distance = Math.max(DIST_MIN, Math.min(DIST_MAX, desired.distance * (1 - delta)));
}

/** Rotate yaw. */
export function rotateCamera(desired: CameraState, deltaYaw: number): void {
  desired.yaw += deltaYaw;
}

/** Tilt pitch. */
export function tiltCamera(desired: CameraState, deltaPitch: number): void {
  desired.pitch = Math.max(PITCH_MIN, Math.min(PITCH_MAX, desired.pitch + deltaPitch));
}

/** Focus on a specific island position. */
export function focusIsland(desired: CameraState, pos: IslandPos): void {
  desired.target.set(pos.x, pos.y, pos.z);
}
