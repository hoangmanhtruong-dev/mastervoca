/**
 * Vườn Từ Vựng — Cozy 2.5D Pixel Art Engine (Canvas 2D, 0 WebGL).
 * - 4 loài cây theo Cấp độ (Band): A1 Hoa đồng nội · A2–B1 Cây hoa bụi · B2 Cây ăn quả · C1 Cổ thụ vàng
 * - 5 cấp độ lớn theo Hộp SRS (1..5)
 * - 3 trạng thái sức khoẻ & đất: healthy (đất ẩm, xanh rực), thirsty (đất khô, ngả vàng, giọt nước), withered (đất nứt, nâu rụng, dấu !)
 * - Bình tưới nước 2.5D nghiêng + giọt nước rơi + bướm pixel bay quanh vườn.
 */

import type { LevelBand } from '@/types/vocab';

export type GardenHealth = 'healthy' | 'thirsty' | 'withered';

export interface SpeciesMeta {
  band: LevelBand;
  name: string;
  cefr: string;
  desc: string;
  accent: string;
}

export const GARDEN_SPECIES: readonly SpeciesMeta[] = [
  { band: '0-3.0', name: 'Hoa đồng nội', cefr: '0–3.0', desc: 'Cỏ xanh & hoa cánh sáng cho từ Mẫu giáo & Lớp 1–2', accent: '#34D399' },
  { band: '3.5-5.0', name: 'Cây ăn quả', cefr: '3.5–4.5', desc: 'Thân gỗ tán tròn sai quả đỏ cho từ Tiểu học Lớp 3–5', accent: '#FB923C' },
];

export function speciesOfBand(band: LevelBand): SpeciesMeta {
  return GARDEN_SPECIES.find((s) => s.band === band) ?? GARDEN_SPECIES[0];
}

// 4 màu đất 2.5D (healthy / thirsty / withered / grass)
const SOIL_PALETTES: Record<GardenHealth | 'grass', { rim: string; top: string; furrow: string; side: string; detail: string }> = {
  healthy: { rim: '#2d6b34', top: '#5c3a21', furrow: '#472b16', side: '#3a2210', detail: '#825737' },
  thirsty: { rim: '#6b7034', top: '#9c7a4c', furrow: '#7a5c35', side: '#543e22', detail: '#ccb082' },
  withered: { rim: '#4f463c', top: '#6b5b4e', furrow: '#52453b', side: '#2b221c', detail: '#9e8f82' },
  grass: { rim: '#2d6b34', top: '#499e4c', furrow: '#38853d', side: '#1c4522', detail: '#73c965' },
};

const LEAF_PALETTES: Record<GardenHealth, { dark: string; mid: string; light: string; trunk: string; trunkDark: string }> = {
  healthy: { dark: '#15803d', mid: '#22c55e', light: '#86efac', trunk: '#92400e', trunkDark: '#6b2e08' },
  thirsty: { dark: '#a16207', mid: '#eab308', light: '#fef08a', trunk: '#854d0e', trunkDark: '#5c3408' },
  withered: { dark: '#57534e', mid: '#78716c', light: '#a8a29e', trunk: '#44403c', trunkDark: '#292524' },
};

function px(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

/** Vẽ 1 ô đất 2.5D pixel-art */
export function drawSoilPlot(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  health: GardenHealth | 'grass',
  s: number
) {
  const pal = SOIL_PALETTES[health];
  const w = 18 * s;
  const h = 10 * s;
  const x = cx - w / 2;
  const y = cy - h / 2;

  // Mặt đứng 2.5D phía dưới
  px(ctx, x + s, y + h - s, w - 2 * s, 2.5 * s, pal.side);
  // Viền cỏ / bờ đất
  px(ctx, x, y, w, h, pal.rim);
  // Lòng đất
  px(ctx, x + s, y + s, w - 2 * s, h - 2 * s, pal.top);
  // Luống cày ngang
  px(ctx, x + 2 * s, y + 3 * s, w - 4 * s, s, pal.furrow);
  px(ctx, x + 2 * s, y + 6 * s, w - 4 * s, s, pal.furrow);

  if (health === 'withered') {
    // Vết nứt + lá khô rơi
    px(ctx, cx - 3 * s, y + 2 * s, s, 4 * s, pal.side);
    px(ctx, cx + 2 * s, y + 4 * s, 3 * s, s, pal.side);
    px(ctx, cx - 5 * s, y + 6 * s, 2 * s, s, '#b56e35');
  } else if (health === 'grass') {
    // Hoa dại li ti trên nền cỏ trống
    px(ctx, cx - 4 * s, y + 3 * s, s, s, '#fef08a');
    px(ctx, cx + 4 * s, y + 5 * s, s, s, '#f472b6');
  } else {
    px(ctx, cx - 5 * s, y + 2 * s, s, s, pal.detail);
    px(ctx, cx + 4 * s, y + 7 * s, s, s, pal.detail);
  }
}

/**
 * Vẽ 1 cây 2.5D Pixel Art kết hợp:
 * - Loài cây theo `band` (A1 Hoa đồng nội / A2–B1 Cây hoa bụi / B2 Cây ăn quả / C1 Cổ thụ Vàng)
 * - Kích thước theo `box` (1..5)
 * - Màu lá & trạng thái theo `health` (healthy / thirsty / withered)
 */
export function drawPixelPlant(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  band: LevelBand,
  box: number,
  health: GardenHealth,
  s: number,
  t: number
) {
  const leaf = LEAF_PALETTES[health];
  const stage = Math.max(1, Math.min(5, Math.round(box)));
  const bob = health === 'healthy' ? Math.sin(t * 2.6 + cx * 0.05) * (s * 0.45) : 0;
  const baseY = cy - s + bob;

  // Bóng đổ dưới gốc cây
  ctx.fillStyle = 'rgba(0,0,0,0.24)';
  ctx.fillRect(Math.round(cx - (3 + stage * 0.6) * s), Math.round(cy - s), Math.round((6 + stage * 1.2) * s), Math.round(2 * s));

  // Hộp 1: Mầm non (mọi band đều bắt đầu từ mầm, nhưng có điểm chấm màu loài)
  if (stage === 1) {
    px(ctx, cx - 0.5 * s, baseY - 4 * s, s, 4 * s, leaf.dark);
    px(ctx, cx - 3 * s, baseY - 5 * s, 2.5 * s, 2 * s, leaf.mid);
    px(ctx, cx + 0.5 * s, baseY - 5.5 * s, 2.5 * s, 2 * s, leaf.light);
    if (health === 'healthy') {
      px(ctx, cx - 0.5 * s, baseY - 6 * s, s, s, speciesOfBand(band).accent);
    }
    return;
  }

  // Thân cây (lớn dần theo stage 2..5)
  const trunkW = (stage >= 4 ? 3 : 2) * s;
  const trunkH = (3.5 + stage * 1.1) * s;
  px(ctx, cx - trunkW / 2, baseY - trunkH, trunkW, trunkH, leaf.trunk);
  px(ctx, cx, baseY - trunkH, trunkW / 2, trunkH, leaf.trunkDark);

  // Tán lá pixel theo loài cây (band) & độ lớn (stage)
  const rad = (2.6 + stage * 0.9) * s;
  const topY = baseY - trunkH - rad * 0.55;

  if (band === '0-3.0') {
    // Mẫu giáo & Lớp 1–2 (0–3.0): Hoa đồng nội (khóm lá tươi + bông hoa 4 cánh sáng)
    px(ctx, cx - rad, topY, rad * 2, rad * 0.9, leaf.dark);
    px(ctx, cx - rad * 0.85, topY - s, rad * 1.7, rad * 0.75, leaf.mid);
    const petal = health === 'withered' ? '#a8a29e' : health === 'thirsty' ? '#fde68a' : '#ffffff';
    const center = health === 'withered' ? '#57534e' : '#facc15';
    px(ctx, cx - 2 * s, topY - 2.5 * s, 4 * s, 2.5 * s, petal);
    px(ctx, cx - s, topY - 3.5 * s, 2 * s, 4 * s, petal);
    px(ctx, cx - 0.8 * s, topY - 2 * s, 1.6 * s, 1.6 * s, center);
  } else {
    // Tiểu học Lớp 3–5 (3.5–4.5): Cây ăn quả (tán tròn dày + quả đỏ/cam căng mọng)
    px(ctx, cx - rad, topY, rad * 2, rad * 1.05, leaf.dark);
    px(ctx, cx - rad * 0.9, topY - 1.5 * s, rad * 1.8, rad, leaf.mid);
    px(ctx, cx - rad * 0.6, topY - 2.4 * s, rad * 1.2, rad * 0.55, leaf.light);
    if (health !== 'withered') {
      const fruit = health === 'thirsty' ? '#fb923c' : '#ef4444';
      px(ctx, cx - 3 * s, topY + 0.5 * s, 1.7 * s, 1.7 * s, fruit);
      px(ctx, cx + 1.6 * s, topY - 0.8 * s, 1.7 * s, 1.7 * s, fruit);
      px(ctx, cx - 0.5 * s, topY - 1.8 * s, 1.7 * s, 1.7 * s, fruit);
    }
  }

  // Hộp 5 Thành thạo: hạt sáng vàng lấp lánh quanh tán
  if (stage === 5 && health === 'healthy') {
    const sp = Math.sin(t * 4 + cx) > 0 ? 1 : 0;
    px(ctx, cx - rad - s, topY - s + sp * s, s, s, '#fef08a');
    px(ctx, cx + rad + 0.5 * s, topY - 2 * s - sp * s, s, s, '#fef08a');
    px(ctx, cx, topY - 4.5 * s, s, s, '#ffffff');
  }

  // Bong bóng trạng thái trên đầu cây (giọt nước xanh cho Khát, dấu ! đỏ cho Héo)
  if (health === 'thirsty') {
    const by = topY - 5 * s + Math.sin(t * 4) * s;
    px(ctx, cx - 1.5 * s, by, 3 * s, 3 * s, '#38bdf8');
    px(ctx, cx - 0.7 * s, by - s, 1.4 * s, s, '#bae6fd');
  } else if (health === 'withered') {
    const blink = Math.sin(t * 6) > -0.2;
    if (blink) {
      const by = topY - 5.5 * s;
      px(ctx, cx - 1.5 * s, by, 3 * s, 3.5 * s, '#ef4444');
      px(ctx, cx - 0.5 * s, by + 0.5 * s, s, 1.6 * s, '#ffffff');
      px(ctx, cx - 0.5 * s, by + 2.5 * s, s, 0.7 * s, '#ffffff');
    }
  }
}

/** Vẽ hoạt ảnh bình tưới nước nghiêng & giọt nước rơi (dùng trong Phiên tưới cây) */
export function drawWateringCan(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number, progress: number) {
  if (progress <= 0 || progress >= 1) return;
  const x = cx + 6 * s;
  const y = cy - 11 * s;
  // Thân bình xanh + vòi
  px(ctx, x, y, 6 * s, 4 * s, '#38bdf8');
  px(ctx, x + s, y + s, 4 * s, 2 * s, '#0284c7');
  px(ctx, x - 3 * s, y + s, 3 * s, 1.2 * s, '#bae6fd');
  // Giọt nước rơi xuống cây
  for (let i = 0; i < 6; i++) {
    const dy = ((progress * 18 + i * 2.5) % 10) * s;
    px(ctx, cx - 2 * s + i * s, y + 3 * s + dy, s * 0.8, s * 1.4, i % 2 === 0 ? '#38bdf8' : '#bae6fd');
  }
}

/** Vẽ hàng rào gỗ 2.5D và bướm vàng bay ngang khu vườn */
export function drawGardenScenery(ctx: CanvasRenderingContext2D, w: number, h: number, t: number) {
  // Nền cỏ dịu
  ctx.fillStyle = '#2d5a34';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#366b3e';
  ctx.fillRect(0, 34, w, h - 34);

  // Hàng rào gỗ pixel phía trên
  for (let x = 16; x < w - 16; x += 48) {
    px(ctx, x, 8, 12, 26, '#92400e');
    px(ctx, x + 2, 10, 8, 22, '#b45309');
  }
  px(ctx, 8, 15, w - 16, 6, '#78350f');
  px(ctx, 8, 25, w - 16, 6, '#78350f');

  // Bướm vàng pixel bay uốn lượn
  const bx = ((t * 42) % (w + 60)) - 30;
  const by = 52 + Math.sin(t * 2.5) * 18;
  const flap = Math.sin(t * 14) > 0 ? 4 : 2;
  px(ctx, bx - 4, by - flap, 4, flap + 2, '#fde047');
  px(ctx, bx + 2, by - flap, 4, flap + 2, '#facc15');
  px(ctx, bx, by, 2, 4, '#451a03');
}
