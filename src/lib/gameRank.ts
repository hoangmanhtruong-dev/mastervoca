/**
 * Thứ tự các ô ở hàng nổi bật trang Chơi: game yêu thích ghim lên đầu, rồi đến game chơi nhiều nhất
 * (ô đầu là ô lớn nhất), cuối cùng là danh sách mặc định. Chỉ trả về id, không trùng, tối đa `limit`.
 */
export function rankFeatured(
  gamePlays: Record<string, number> | undefined,
  favs: readonly string[],
  defaults: readonly string[],
  allIds: readonly string[],
  limit: number,
): string[] {
  const known = new Set(allIds);
  const defaultIndex = (id: string) => {
    const i = defaults.indexOf(id);
    return i < 0 ? defaults.length : i;
  };
  const played = Object.entries(gamePlays ?? {})
    .filter(([id, n]) => n > 0 && known.has(id))
    .sort((a, b) => b[1] - a[1] || defaultIndex(a[0]) - defaultIndex(b[0]))
    .map(([id]) => id);
  const out: string[] = [];
  for (const id of [...favs, ...played, ...defaults]) {
    if (known.has(id) && !out.includes(id) && out.length < limit) out.push(id);
  }
  return out;
}
