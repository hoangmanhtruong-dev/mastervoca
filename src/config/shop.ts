/**
 * Cửa hàng Voca: mua bằng XP khả dụng (xp - spent). Đồ trang trí chỉ đổi giao diện; "bổ trợ" là
 * vật phẩm dùng một lần (vé đóng băng chuỗi, x2 XP) và XP nhân đôi KHÔNG tính vào giải đấu tuần.
 */

export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';
export type ShopTab = 'featured' | 'cosmetics' | 'spaces' | 'power' | 'packs';
export type ShopCategory = 'accent' | 'avatar' | 'frame' | 'title' | 'card' | 'scene' | 'music' | 'power' | 'pack';
/** Loại vật phẩm có thể "trang bị" (đang dùng một món mỗi loại) */
export type EquipCategory = 'accent' | 'frame' | 'title' | 'card' | 'scene' | 'music';
export type MusicKind = 'rain' | 'lofi';

export interface ShopItem {
  id: string;
  category: ShopCategory;
  /** Khoá tiếng Việt của tên và mô tả (qua t()) */
  nameKey: string;
  descKey: string;
  rarity: Rarity;
  /** Giá gốc bằng XP; 0 = có sẵn */
  price: number;
  /** Giảm giá theo phần trăm (sự kiện) */
  sale?: number;
  /** Hiện ở tab Đặc sắc */
  featured?: boolean;
  /** Chưa phát hành: hiện "Sắp ra mắt", không mua được */
  soon?: boolean;
  /** Màu nhấn giao diện sáng / tối */
  light?: string;
  dark?: string;
  /** Ảnh đại diện (emoji) hoặc biểu tượng vật phẩm */
  emoji?: string;
  /** Khung ảnh đại diện: hai màu viền chuyển sắc */
  frame?: { from: string; to: string };
  /** Nền thẻ khoe thành tích */
  card?: { from: string; mid: string; to: string; circle: string };
  /** Hình nền học tập: ảnh nền (CSS gradient) cho giao diện sáng / tối */
  scene?: { light: string; dark: string; swatch: string };
  /** Nhạc nền tạo bằng âm thanh tổng hợp */
  music?: MusicKind;
  /** Bổ trợ dùng một lần */
  power?: 'freeze' | 'boost';
}

const R = { common: 'common', rare: 'rare', epic: 'epic', legendary: 'legendary' } as const;

export const SHOP_ITEMS: readonly ShopItem[] = [
  // ----- Màu giao diện -----
  { id: 'accent-ocean', category: 'accent', nameKey: 'Xanh đại dương', descKey: 'Màu mặc định của Voca', rarity: R.common, price: 0, light: '#2b5cff', dark: '#5aa2ff' },
  { id: 'accent-violet', category: 'accent', nameKey: 'Tím oải hương', descKey: 'Dịu mắt, hợp học buổi tối', rarity: R.rare, price: 200, light: '#7c4dff', dark: '#b79cff', featured: true },
  { id: 'accent-mint', category: 'accent', nameKey: 'Xanh bạc hà', descKey: 'Tươi mát như buổi sáng', rarity: R.rare, price: 200, light: '#0f9d76', dark: '#4fd1a5' },
  { id: 'accent-sunset', category: 'accent', nameKey: 'Cam hoàng hôn', descKey: 'Ấm áp, nhiều năng lượng', rarity: R.rare, price: 200, light: '#e8590c', dark: '#ffa45c' },
  { id: 'accent-rose', category: 'accent', nameKey: 'Hồng đào', descKey: 'Nhẹ nhàng, dễ thương', rarity: R.rare, price: 200, light: '#d6336c', dark: '#ff8fb1' },
  // ----- Ảnh đại diện -----
  { id: 'avatar-lion', category: 'avatar', nameKey: 'Sư tử', descKey: 'Dũng cảm, dẫn đầu bảng', rarity: R.common, price: 120, emoji: '🦁' },
  { id: 'avatar-penguin', category: 'avatar', nameKey: 'Cánh cụt', descKey: 'Bình tĩnh dù trời lạnh', rarity: R.common, price: 120, emoji: '🐧' },
  { id: 'avatar-owl', category: 'avatar', nameKey: 'Cú mèo', descKey: 'Thức khuya học từ mới', rarity: R.common, price: 120, emoji: '🦉' },
  { id: 'avatar-dragon', category: 'avatar', nameKey: 'Rồng', descKey: 'Hiếm và mạnh mẽ', rarity: R.epic, price: 150, emoji: '🐲' },
  { id: 'avatar-rocket', category: 'avatar', nameKey: 'Tên lửa', descKey: 'Tăng tốc đến mục tiêu', rarity: R.rare, price: 150, emoji: '🚀' },
  { id: 'avatar-rainbow', category: 'avatar', nameKey: 'Cầu vồng', descKey: 'Sau mưa là học tiếp', rarity: R.rare, price: 150, emoji: '🌈' },
  // ----- Khung ảnh đại diện -----
  { id: 'frame-leaf', category: 'frame', nameKey: 'Khung Lá', descKey: 'Viền xanh mướt quanh ảnh đại diện', rarity: R.common, price: 150, frame: { from: '#6ee7a1', to: '#12a150' } },
  { id: 'frame-ocean', category: 'frame', nameKey: 'Khung Sóng', descKey: 'Viền xanh dương chuyển sắc', rarity: R.rare, price: 300, frame: { from: '#7dd3fc', to: '#2563eb' } },
  { id: 'frame-ember', category: 'frame', nameKey: 'Khung Lửa', descKey: 'Viền lửa đỏ cam rực rỡ', rarity: R.epic, price: 500, sale: 20, featured: true, frame: { from: '#ffb347', to: '#e11d48' } },
  { id: 'frame-gold', category: 'frame', nameKey: 'Khung Vàng', descKey: 'Dành cho người học kiên trì nhất', rarity: R.legendary, price: 900, frame: { from: '#fde68a', to: '#d97706' } },
  // ----- Danh hiệu -----
  { id: 'title-sprout', category: 'title', nameKey: 'Mầm non chăm chỉ', descKey: 'Hiện cạnh tên bạn ở trang Home', rarity: R.common, price: 100, emoji: '🌱' },
  { id: 'title-smith', category: 'title', nameKey: 'Thợ rèn từ', descKey: 'Hiện cạnh tên bạn ở trang Home', rarity: R.rare, price: 250, emoji: '🔨' },
  { id: 'title-sage', category: 'title', nameKey: 'Hiền triết từ vựng', descKey: 'Hiện cạnh tên bạn ở trang Home', rarity: R.epic, price: 600, emoji: '📜' },
  { id: 'title-legend', category: 'title', nameKey: 'Huyền thoại Voca', descKey: 'Hiện cạnh tên bạn ở trang Home', rarity: R.legendary, price: 1200, emoji: '👑' },
  // ----- Nền thẻ thành tích -----
  { id: 'card-default', category: 'card', nameKey: 'Mặc định', descKey: 'Nền thẻ khi chia sẻ thành tích', rarity: R.common, price: 0, card: { from: '#DCE6FF', mid: '#EFE3FF', to: '#FFE9D6', circle: 'rgba(255,255,255,0.45)' } },
  { id: 'card-sunset', category: 'card', nameKey: 'Hoàng hôn', descKey: 'Nền thẻ tông cam hồng', rarity: R.rare, price: 250, card: { from: '#FFD9C2', mid: '#FFC2D4', to: '#E4D1FF', circle: 'rgba(255,255,255,0.4)' } },
  { id: 'card-mint', category: 'card', nameKey: 'Bạc hà', descKey: 'Nền thẻ tông xanh mát', rarity: R.rare, price: 250, card: { from: '#D3F5E8', mid: '#D6ECFF', to: '#EAF7D5', circle: 'rgba(255,255,255,0.5)' } },
  { id: 'card-lilac', category: 'card', nameKey: 'Oải hương', descKey: 'Nền thẻ tông tím nhạt', rarity: R.rare, price: 250, card: { from: '#E7DEFF', mid: '#FFDFF0', to: '#D8ECFF', circle: 'rgba(255,255,255,0.5)' } },
  // ----- Hình nền học tập -----
  { id: 'scene-dawn', category: 'scene', nameKey: 'Bình minh', descKey: 'Nền học tập sắc hồng cam nhẹ', rarity: R.rare, price: 250, scene: { light: 'linear-gradient(160deg,#ffe8d6 0%,#f2f2f7 55%)', dark: 'linear-gradient(160deg,#2a1a14 0%,#09090b 60%)', swatch: 'linear-gradient(135deg,#ffb88c,#ff8fa3)' } },
  { id: 'scene-forest', category: 'scene', nameKey: 'Rừng sương', descKey: 'Nền học tập xanh lá dịu mắt', rarity: R.rare, price: 250, scene: { light: 'linear-gradient(160deg,#d9f2e4 0%,#f2f2f7 55%)', dark: 'linear-gradient(160deg,#0d2018 0%,#09090b 60%)', swatch: 'linear-gradient(135deg,#6ee7a1,#0f766e)' } },
  { id: 'scene-night', category: 'scene', nameKey: 'Đêm sao', descKey: 'Nền học tập tím thẫm lấp lánh', rarity: R.epic, price: 450, sale: 15, featured: true, scene: { light: 'linear-gradient(160deg,#e3dcff 0%,#f2f2f7 55%)', dark: 'radial-gradient(circle at 20% 10%,#2b2160 0%,transparent 45%),linear-gradient(160deg,#150f33 0%,#09090b 65%)', swatch: 'linear-gradient(135deg,#4c1d95,#0f172a)' } },
  // ----- Nhạc nền -----
  { id: 'music-rain', category: 'music', nameKey: 'Mưa nhẹ', descKey: 'Tiếng mưa rơi êm khi học', rarity: R.rare, price: 350, emoji: '🌧️', music: 'rain' },
  { id: 'music-lofi', category: 'music', nameKey: 'Lofi chill', descKey: 'Hợp âm chậm, thư giãn khi cày từ', rarity: R.epic, price: 500, emoji: '🎧', music: 'lofi', featured: true },
  // ----- Bổ trợ (dùng một lần) -----
  { id: 'power-freeze', category: 'power', nameKey: 'Vé đóng băng chuỗi', descKey: 'Bảo vệ chuỗi ngày học của bạn không bị mất nếu lỡ quên 1 ngày', rarity: R.rare, price: 300, emoji: '🛡️', power: 'freeze', featured: true },
  { id: 'power-boost', category: 'power', nameKey: 'x2 XP trong 1 giờ', descKey: 'Nhân đôi XP kiếm được khi học (không tính vào giải đấu tuần)', rarity: R.epic, price: 400, emoji: '⚡', power: 'boost' },
  // ----- Kho nội dung (sắp ra mắt) -----
  { id: 'pack-it', category: 'pack', nameKey: 'Bộ từ Khủng Long & Vũ Trụ', descKey: 'Từ vựng khủng long, hành tinh, phi hành gia cho bé, mở vĩnh viễn', rarity: R.epic, price: 800, emoji: '🦖' },
  { id: 'pack-email', category: 'pack', nameKey: 'Bộ từ Truyện Cổ Tích', descKey: 'Từ vựng công chúa, hiệp sĩ, rồng và phép màu, mở vĩnh viễn', rarity: R.rare, price: 600, emoji: '🧚' },
  { id: 'pack-finance', category: 'pack', nameKey: 'Bộ từ Khám Phá Đại Dương', descKey: 'Từ vựng cá heo, cá mập, san hô và kho báu biển, mở vĩnh viễn', rarity: R.epic, price: 800, emoji: '🐬' },
];

export const DEFAULT_ACCENT_ID = 'accent-ocean';
export const DEFAULT_CARD_ID = 'card-default';

/** Bổ trợ x2 XP: mỗi lần mua thêm 1 giờ, cộng dồn tối đa 3 giờ */
export const BOOST_HOUR_MS = 3_600_000;
export const BOOST_MAX_MS = 3 * BOOST_HOUR_MS;

export const TAB_OF: Record<ShopCategory, ShopTab> = {
  accent: 'cosmetics',
  avatar: 'cosmetics',
  frame: 'cosmetics',
  title: 'cosmetics',
  card: 'cosmetics',
  scene: 'spaces',
  music: 'spaces',
  power: 'power',
  pack: 'packs',
};

export const shopItem = (id: string | undefined): ShopItem | undefined => SHOP_ITEMS.find((i) => i.id === id);
export const itemsOf = (category: ShopCategory): ShopItem[] => SHOP_ITEMS.filter((i) => i.category === category);

/** Giá phải trả sau giảm giá */
export const priceOf = (i: ShopItem): number => (i.sale ? Math.round((i.price * (100 - i.sale)) / 100) : i.price);

export const isEquippable = (c: ShopCategory): c is EquipCategory => c === 'accent' || c === 'frame' || c === 'title' || c === 'card' || c === 'scene' || c === 'music';

/** Vật phẩm mua một lần và sở hữu mãi (không phải bổ trợ / gói) */
export const isPermanent = (i: ShopItem): boolean => i.category !== 'power';

export function itemsInTab(tab: ShopTab): ShopItem[] {
  if (tab === 'featured') return SHOP_ITEMS.filter((i) => (i.featured || i.sale) && !i.soon);
  return SHOP_ITEMS.filter((i) => TAB_OF[i.category] === tab);
}

export const RARITY_ORDER: Rarity[] = ['common', 'rare', 'epic', 'legendary'];
