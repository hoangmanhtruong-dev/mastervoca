/** Game yêu thích: lưu cục bộ trên máy (không đồng bộ), chỉ là tiện ích hiển thị */
const KEY = 'study_voca_fav_games_v1';

export function loadFavoriteGames(): string[] {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** Bật/tắt yêu thích, trả về danh sách mới (đã lưu nếu được) */
export function toggleFavoriteGame(current: readonly string[], id: string): string[] {
  const next = current.includes(id) ? current.filter((x) => x !== id) : [...current, id];
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // bỏ qua: chế độ riêng tư hoặc bị chặn
  }
  return next;
}
