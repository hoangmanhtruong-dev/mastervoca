/** Ngày theo GIỜ MÁY người dùng (YYYY-MM-DD). Quy ước chung cho chuỗi ngày, nhiệm vụ ngày, Wordle và Vườn. */

export const localDateString = (d: Date = new Date()): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

/** Số ngày kể từ epoch của một ngày YYYY-MM-DD (tính thuần số học, không phụ thuộc múi giờ/DST) */
export const dayNumber = (ymd: string): number => {
  const [y, m, d] = ymd.split('-').map(Number);
  return Math.round(Date.UTC(y, (m || 1) - 1, d || 1) / 86400000);
};

export const addDays = (ymd: string, n: number): string => {
  const d = new Date((dayNumber(ymd) + n) * 86400000);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
};

/**
 * Khoá tuần ISO 8601 (thứ Hai là ngày đầu tuần) của một ngày YYYY-MM-DD, dạng "2026-W11".
 * Dùng cho trùm cuối tuần và thống kê từ sai theo tuần (theo giờ máy người dùng).
 */
export const isoWeekKey = (ymd: string): string => {
  const dn = dayNumber(ymd);
  const dow = (((dn + 3) % 7) + 7) % 7; // 0 = thứ Hai (ngày 0 của epoch là thứ Năm)
  const thursday = dn - dow + 3; // thứ Năm của tuần này quyết định năm ISO
  const year = new Date(thursday * 86400000).getUTCFullYear();
  const jan1 = Date.UTC(year, 0, 1) / 86400000;
  const week = Math.floor((thursday - jan1) / 7) + 1;
  return `${year}-W${String(week).padStart(2, '0')}`;
};
