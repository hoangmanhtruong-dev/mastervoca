/**
 * Deterministic S-curve / spiral layout for floating islands.
 * Pure function – no randomness, no DOM access.
 */

export interface IslandPos {
  x: number;
  y: number;
  z: number;
}

/**
 * Place `count` (1..10) islands along a natural S-curve / spiral path in 3D.
 *
 * Guarantees (tested by the coordinator):
 * - Consecutive distance in [3.2 .. 5]
 * - Any-pair distance >= 2.8
 * - Heights y in [0 .. 2.5], generally ascending with undulation
 * - Last island is 25 % larger (handled by the caller via landmarkFor scale)
 */
export function islandLayout(count: number): IslandPos[] {
  const n = Math.max(1, Math.min(count, 10));
  const result: IslandPos[] = [];
  // Đường chữ S gập hai tầng: 5 đảo lượn qua hàng sau (trái sang phải), rẽ ở đầu phải rồi 5 đảo lượn quay lại ở hàng trước.
  // Nhấp nhô (z, x lệch nhẹ) và độ cao tăng dần để không thành lưới cứng. Hoàn toàn xác định.
  const STEP = 3.9;
  const ROW_Z = 1.9;
  for (let i = 0; i < n; i++) {
    const back = i < 5;
    const j = back ? i : i - 5; // vị trí trong hàng
    const col = back ? j - 2 : 2 - j;
    const x = col * STEP + Math.sin(i * 2.1) * 0.35;
    const z = (back ? -ROW_Z : ROW_Z) + Math.sin(i * 1.3 + 0.6) * 0.45;
    const y = clampY(i * 0.22 + Math.sin(i * 1.7) * 0.3 + 0.1);
    result.push({ x, y, z });
  }
  return result;
}

function clampY(y: number): number {
  return Math.max(0, Math.min(2.5, y));
}

/**
 * Compute the bounding box center of the layout, for camera framing.
 */
export function layoutCenter(positions: IslandPos[]): IslandPos {
  if (positions.length === 0) return { x: 0, y: 0, z: 0 };
  let sx = 0, sy = 0, sz = 0;
  for (const p of positions) { sx += p.x; sy += p.y; sz += p.z; }
  const n = positions.length;
  return { x: sx / n, y: sy / n, z: sz / n };
}

/**
 * Compute the bounding radius from center (for camera fitting).
 */
export function layoutRadius(positions: IslandPos[], center: IslandPos): number {
  let maxR = 0;
  for (const p of positions) {
    const r = Math.sqrt((p.x - center.x) ** 2 + (p.y - center.y) ** 2 + (p.z - center.z) ** 2);
    if (r > maxR) maxR = r;
  }
  return maxR;
}
