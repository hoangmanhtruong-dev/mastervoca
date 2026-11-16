import { describe, expect, it } from 'vitest';
import { BIOMES, biomeFor, landmarkFor } from '@/lib/adventureBiomes';
import { REGION_NAMES } from '@/lib/adventureRegions';
import type { LevelBand } from '@/types/vocab';

const BANDS = Object.keys(REGION_NAMES) as LevelBand[];

describe('Biome của bản đồ 3D', () => {
  it('mọi vùng có tên đều có biome; vùng vượt danh sách thì dùng lại theo vòng', () => {
    for (const b of BANDS) {
      REGION_NAMES[b].forEach((_, r) => expect(biomeFor(b, r).id).toBeTruthy());
      expect(biomeFor(b, REGION_NAMES[b].length).id).toBe(biomeFor(b, 0).id);
    }
  });

  it('các vùng chính trong spec: Làng Khởi Đầu là làng cỏ xanh, Hẻm Núi Lửa có dung nham, Vịnh Khám Phá là cát + sóng, Đỉnh Tuyết Sơn có tuyết', () => {
    expect(biomeFor('0-3.0', 0).id).toBe('village');
    expect(biomeFor('0-3.0', 3).fx.surf).toBe(true);
    expect(biomeFor('3.5-5.0', 4).fx.lava).toBe(true);
    expect(biomeFor('3.5-5.0', 5).fx.mist).toBe(true);
    expect(biomeFor('5.5-6.5', 4).fx.snow).toBe(true);
  });

  it('mọi bảng màu là mã hex hợp lệ và bầu trời không phải đen trơn', () => {
    const hex = /^#[0-9A-Fa-f]{6}$/;
    for (const biome of Object.values(BIOMES)) {
      for (const [k, v] of Object.entries(biome.palette)) expect(v, `${biome.id}.${k}`).toMatch(hex);
      expect(biome.palette.skyTop.toLowerCase()).not.toBe('#000000');
      expect(biome.flora.length).toBeGreaterThan(0);
    }
  });

  it('công trình theo thứ tự đảo: 1 hải đăng, 5 đền cổ (boss giữa), 10 pháo đài to hơn 25% có hào quang (boss cuối); lặp theo vùng', () => {
    expect(landmarkFor(0).kind).toBe('lighthouse');
    expect(landmarkFor(4)).toMatchObject({ kind: 'temple', boss: 'mid' });
    expect(landmarkFor(9)).toMatchObject({ kind: 'fortress', scale: 1.25, halo: true, boss: 'final' });
    expect(landmarkFor(19).kind).toBe('fortress');
    expect(landmarkFor(10).kind).toBe('lighthouse');
    expect(new Set([0, 1, 2, 3, 4, 5, 6, 7, 9].map((i) => landmarkFor(i).kind)).size).toBe(9);
  });
});
