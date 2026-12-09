import { describe, expect, it } from 'vitest';
import { REGION_NAMES, REGION_SIZE, regionCount, regionNameKey, regionOf } from '@/lib/games/adventureRegions';
import { islandLayout } from '@/components/games/adventure/map3d/layout';

describe('Vùng của bản đồ phiêu lưu', () => {
  it('mỗi vùng 10 đảo; số vùng làm tròn lên, tối thiểu 1', () => {
    expect(REGION_SIZE).toBe(10);
    expect([0, 1, 10, 11, 39, 40].map(regionCount)).toEqual([1, 1, 1, 2, 4, 4]);
    expect([0, 9, 10, 19, 20, 38].map(regionOf)).toEqual([0, 0, 1, 1, 2, 3]);
  });

  it('mỗi cấp có tên vùng riêng, không trùng nhau; hết tên thì dùng "Vùng {n}"', () => {
    const all = Object.values(REGION_NAMES).flat();
    expect(new Set(all).size).toBe(all.length);
    expect(regionNameKey('0-3.0', 0)).toEqual({ key: 'Làng Khởi Đầu' });
    expect(regionNameKey('0-3.0', 9)).toEqual({ key: 'Vùng {n}', n: 10 });
  });

  it('bản đồ 3D: quần đảo uốn lượn (không xếp lưới), có độ cao, đảo liên tiếp cách 3.2..5, mọi cặp >= 2.8, xác định', () => {
    for (let n = 1; n <= 10; n++) {
      const p = islandLayout(n);
      expect(p).toHaveLength(n);
      expect(islandLayout(n)).toEqual(p);
      for (const a of p) {
        expect(a.y).toBeGreaterThanOrEqual(0);
        expect(a.y).toBeLessThanOrEqual(2.5);
      }
      for (let i = 1; i < n; i++) {
        const d = Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y, p[i].z - p[i - 1].z);
        expect(d, `n=${n} i=${i}`).toBeGreaterThanOrEqual(3.19);
        expect(d, `n=${n} i=${i}`).toBeLessThanOrEqual(5.01);
      }
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) expect(Math.hypot(p[i].x - p[j].x, p[i].y - p[j].y, p[i].z - p[j].z), `n=${n} ${i}-${j}`).toBeGreaterThanOrEqual(2.79);
    }
    const ten = islandLayout(10);
    expect(new Set(ten.map((q) => Math.round(q.x * 10))).size).toBeGreaterThan(5); // trải rộng theo x, không thành hai hàng
    expect(Math.max(...ten.map((q) => q.y)) - Math.min(...ten.map((q) => q.y))).toBeGreaterThan(0.8); // có độ cao
  });
});
