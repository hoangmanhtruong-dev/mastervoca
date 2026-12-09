import { DEFAULT_ACCENT_ID, shopItem } from '@/config/shop';

const STYLE_ID = 'mv-accent';

/** Làm đậm màu hex theo tỉ lệ (0..1) để ra màu nhấn đậm */
export function darken(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (shift: number) => Math.round(((n >> shift) & 255) * (1 - amount));
  return `#${[16, 8, 0].map((s) => ch(s).toString(16).padStart(2, '0')).join('')}`;
}

/** Áp màu nhấn đang dùng lên toàn app (ghi đè --accent ở giao diện sáng và tối). Màu mặc định thì gỡ ghi đè */
export function applyAccent(id: string | undefined): void {
  if (typeof document === 'undefined') return;
  const item = shopItem(id);
  const existing = document.getElementById(STYLE_ID);
  if (!item || item.category !== 'accent' || !item.light || !item.dark || item.id === DEFAULT_ACCENT_ID) {
    existing?.remove();
    return;
  }
  const el = existing ?? Object.assign(document.createElement('style'), { id: STYLE_ID });
  el.textContent = `:root{--accent:${item.light};--accent-strong:${darken(item.light, 0.22)};--brand:${item.light}}.dark{--accent:${item.dark};--accent-strong:${item.light};--brand:${item.dark}}`;
  if (!existing) document.head.appendChild(el);
}

const SCENE_STYLE_ID = 'mv-scene';

/** Áp hình nền học tập đang dùng (biến --scene-image cho giao diện sáng / tối). Không có thì gỡ */
export function applyScene(id: string | undefined): void {
  if (typeof document === 'undefined') return;
  const item = shopItem(id);
  const existing = document.getElementById(SCENE_STYLE_ID);
  if (!item || item.category !== 'scene' || !item.scene) {
    existing?.remove();
    return;
  }
  const el = existing ?? Object.assign(document.createElement('style'), { id: SCENE_STYLE_ID });
  el.textContent = `:root{--scene-image:${item.scene.light}}.dark{--scene-image:${item.scene.dark}}`;
  if (!existing) document.head.appendChild(el);
}
