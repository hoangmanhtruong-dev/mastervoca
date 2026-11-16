import type { LevelBand } from '@/types/vocab';

/** Màu 4 cấp độ (biến CSS đổi theo giao diện sáng/tối trong globals.css) */
export const BAND_COLOR: Record<LevelBand, string> = {
  '0-3.0': 'var(--band-1)',
  '3.5-5.0': 'var(--band-2)',
  '5.5-6.5': 'var(--band-3)',
  '7.0-8.0': 'var(--band-4)',
};

/** Nhãn ngắn của cấp độ để hiển thị trên pill */
export const BAND_LABEL: Record<LevelBand, string> = {
  '0-3.0': '0 – 3.0',
  '3.5-5.0': '3.5 – 5.0',
  '5.5-6.5': '5.5 – 6.5',
  '7.0-8.0': '7.0 – 8.0+',
};
