import type { Rng } from '@/lib/core/rng';

/** Chém chữ: từ bay lên như trái cây, vuốt chuột/chạm để chém đúng từ theo nghĩa; chém nhầm mất mạng. */
export const LIVES = 3;
export const GRAVITY = 900; // px / s^2
export const MAX_SLOW = 2;
export const SLOW_DURATION_S = 4;
export const SLOW_FACTOR = 0.5;

/** Đoạn thẳng a->b có cắt hình tròn (tâm c, bán kính r) hay không: dùng để biết nhát chém có trúng từ */
export function segmentHitsCircle(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, r: number): boolean {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  let t = lenSq === 0 ? 0 : ((cx - ax) * dx + (cy - ay) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const px = ax + t * dx;
  const py = ay + t * dy;
  return (cx - px) ** 2 + (cy - py) ** 2 <= r * r;
}

export interface Launch {
  x0: number;
  y0: number;
  vx: number;
  vy: number;
  /** Giây kể từ lúc bắt đầu câu hỏi tới khi được tung lên */
  delay: number;
}

/**
 * Thông số tung quả thứ i trong `count` quả: xuất phát dưới đáy khung, bay lên theo parabol,
 * đỉnh cao nằm trong khung và rơi lại sau chừng 2 giây.
 */
export function launchFor(i: number, count: number, w: number, h: number, rng: Rng = Math.random): Launch {
  const margin = Math.min(110, w * 0.14);
  const slot = (w - 2 * margin) / count;
  const x0 = margin + slot * (i + 0.5) + (rng() - 0.5) * slot * 0.4;
  // độ cao đỉnh: 55%..80% chiều cao khung
  const apex = h * (0.55 + 0.25 * rng());
  const vy = -Math.sqrt(2 * GRAVITY * apex);
  const vx = (w / 2 - x0) * 0.25 + (rng() - 0.5) * 60;
  return { x0, y0: h + 40, vx, vy, delay: 0.25 + i * 0.35 + rng() * 0.2 };
}

/** Vị trí tại thời điểm tSec (giây) kể từ lúc bắt đầu câu hỏi; null nếu chưa được tung */
export function positionAt(l: Launch, tSec: number): { x: number; y: number } | null {
  const t = tSec - l.delay;
  if (t < 0) return null;
  return { x: l.x0 + l.vx * t, y: l.y0 + l.vy * t + 0.5 * GRAVITY * t * t };
}

/** Quả đã rơi khỏi khung (đi qua đỉnh rồi xuống dưới đáy) */
export function isGone(l: Launch, tSec: number, h: number): boolean {
  const t = tSec - l.delay;
  if (t <= 0) return false;
  const p = positionAt(l, tSec)!;
  return t > -l.vy / GRAVITY && p.y > h + 60;
}

/** Hệ số thời gian khi đang làm chậm: trong thời gian hiệu lực nhân 0.5, ngược lại 1.0 */
export function timeScale(now: number, slowUntil: number): number {
  return now < slowUntil ? SLOW_FACTOR : 1.0;
}

/** Tỉ lệ phần trăm chính xác (0..100) */
export function accuracyPct(correct: number, total: number): number {
  if (total <= 0) return 100;
  return Math.max(0, Math.min(100, Math.round((correct / total) * 100)));
}

/** Mốc chuỗi kích hoạt thông báo chuỗi (3, 5, 8) */
export function isStreakMilestone(combo: number): boolean {
  return combo === 3 || combo === 5 || combo === 8;
}

/** Tiến độ hoàn thành các câu hỏi (0..100) */
export function progressPct(currentIdx: number, total: number): number {
  if (total <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((currentIdx / total) * 100)));
}

/** Cấp độ cảnh báo của đảo: warn khi còn 1 tim hoặc hết tim */
export function levelForLives(lives: number): 'ok' | 'warn' {
  return lives <= 1 ? 'warn' : 'ok';
}

/** Điểm nhận được khi chém đúng theo chuỗi */
export function scoreForSlice(combo: number): number {
  return 100 + 10 * Math.min(Math.max(0, combo), 10);
}
