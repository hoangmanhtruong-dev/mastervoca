/** Bộ sinh số ngẫu nhiên có seed: cho game theo ngày (Wordle) và kiểm thử lặp lại được */

export type Rng = () => number;

/** Băm chuỗi thành số nguyên 32-bit (FNV-1a) */
export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** mulberry32: nhỏ, nhanh, phân phối tốt đủ cho game */
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const seededRng = (seed: string): Rng => mulberry32(hashString(seed));

/** Trộn mảng (Fisher-Yates), trả về bản sao. Mặc định dùng Math.random. */
export function shuffle<T>(arr: readonly T[], rng: Rng = Math.random): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Chọn một phần tử cố định theo ngày (YYYY-MM-DD): mọi người chơi cùng ngày thấy cùng kết quả */
export function pickDaily<T>(items: readonly T[], ymd: string, salt = ''): T | undefined {
  if (items.length === 0) return undefined;
  return items[hashString(`daily:${salt}:${ymd}`) % items.length];
}
