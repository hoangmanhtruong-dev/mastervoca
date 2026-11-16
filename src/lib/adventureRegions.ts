import type { LevelBand } from '@/types/vocab';

/** Bản đồ phiêu lưu chia thành các vùng, mỗi vùng tối đa 10 đảo (chủ đề) */
export const REGION_SIZE = 10;

/** Tên vùng theo cấp độ (khoá dịch). Hết tên thì dùng "Vùng {n}" */
export const REGION_NAMES: Record<LevelBand, string[]> = {
  '0-3.0': ['Làng Khởi Đầu', 'Đồng Cỏ Xanh', 'Thị Trấn Nhộn Nhịp', 'Vịnh Khám Phá', 'Đảo Hoa Nắng', 'Bến Cảng Vui'],
  '3.5-5.0': ['Bờ Biển Ngọc', 'Rừng Thì Thầm', 'Cao Nguyên Gió', 'Thung Lũng Sao', 'Hẻm Núi Lửa', 'Đầm Lầy Sương'],
  '5.5-6.5': ['Thành Phố Sương Mù', 'Đảo Thư Viện', 'Sa Mạc Gương', 'Cảng Thương Nhân', 'Đỉnh Tuyết Sơn', 'Hang Tiếng Vọng'],
  '7.0-8.0': ['Vương Quốc Pha Lê', 'Mê Cung Cổ Ngữ', 'Lâu Đài Mây', 'Vực Thẳm Học Giả', 'Đỉnh Hùng Biện', 'Đền Thời Gian'],
};

export const regionCount = (islandCount: number): number => Math.max(1, Math.ceil(islandCount / REGION_SIZE));

/** Vùng chứa đảo thứ `index` (đếm từ 0) */
export const regionOf = (index: number): number => Math.floor(Math.max(0, index) / REGION_SIZE);

/** Khoá tên vùng: tên đặt riêng, hoặc 'Vùng {n}' (để dịch bằng tham số) */
export function regionNameKey(band: LevelBand, region: number): { key: string; n?: number } {
  const name = REGION_NAMES[band]?.[region];
  return name ? { key: name } : { key: 'Vùng {n}', n: region + 1 };
}
