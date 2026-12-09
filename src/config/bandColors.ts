import type { LevelBand } from '@/types/vocab';

/** Màu 2 cấp độ Tiếng Anh Mẫu giáo & Tiểu học (0–10 tuổi) */
export const BAND_COLOR: Record<LevelBand, string> = {
  '0-3.0': 'var(--band-1)',
  '3.5-5.0': 'var(--band-2)',
};

/** Nhãn ngắn của cấp độ từ vựng cho trẻ 0–10 tuổi (Band 0–4.5) */
export const BAND_LABEL: Record<LevelBand, string> = {
  '0-3.0': 'Mẫu giáo & Lớp 1–2 (0–3.0)',
  '3.5-5.0': 'Tiểu học Lớp 3–5 (3.5–4.5)',
};
