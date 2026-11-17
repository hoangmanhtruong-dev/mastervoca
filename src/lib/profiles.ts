/**
 * Hồ sơ người học trên một máy (bố mẹ + con). Hồ sơ đầu tiên ("main") giữ nguyên khoá dữ liệu cũ nên không mất tiến độ;
 * hồ sơ thêm vào có khoá riêng. Chỉ hồ sơ chính đồng bộ đám mây và dùng tài khoản; hồ sơ của trẻ chỉ lưu trên máy.
 */

export type World = 'kid' | 'arena' | 'warrior';

export interface Profile {
  id: string;
  name: string;
  world: World;
  /** Ký tự biểu tượng hiển thị cạnh tên (một emoji hoặc chữ cái) */
  avatar: string;
  createdAt: string;
}

export const OWNER_ID = 'main';
const PROFILES_KEY = 'study_voca_profiles_v1';
const ACTIVE_KEY = 'study_voca_active_profile_v1';
const STATS_KEY = 'study_voca_stats_v1';
const CUSTOM_KEY = 'study_voca_custom_topics_v1';
export const MAX_PROFILES = 5;
export const MAX_NAME = 20;

const AVATARS = ['🦊', '🐼', '🐯', '🐸', '🦄', '🐙'];

/** Nhóm tuổi chọn khi tạo hồ sơ → thế giới */
export interface AgeGroup {
  id: 'toddler' | 'child' | 'teen' | 'adult';
  world: World;
  /** Khoảng tuổi hiển thị */
  label: string;
}
export const AGE_GROUPS: readonly AgeGroup[] = [
  { id: 'toddler', world: 'kid', label: '2–6' },
  { id: 'child', world: 'arena', label: '7–14' },
  { id: 'teen', world: 'warrior', label: '15–20' },
  { id: 'adult', world: 'warrior', label: '20+' },
];

const isWorld = (v: unknown): v is World => v === 'kid' || v === 'arena' || v === 'warrior';

const read = <T,>(key: string): T | null => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
};
const write = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // bỏ qua (chế độ riêng tư, hết dung lượng)
  }
};

/** Làm sạch dữ liệu đọc từ localStorage (có thể bị sửa tay) */
export function sanitizeProfiles(v: unknown): Profile[] {
  if (!Array.isArray(v)) return [];
  const seen = new Set<string>();
  const out: Profile[] = [];
  for (const p of v as Partial<Profile>[]) {
    if (!p || typeof p.id !== 'string' || !/^[a-z0-9]{1,12}$/.test(p.id) || seen.has(p.id)) continue;
    if (typeof p.name !== 'string' || !p.name.trim() || !isWorld(p.world)) continue;
    seen.add(p.id);
    out.push({
      id: p.id,
      name: p.name.trim().slice(0, MAX_NAME),
      world: p.world,
      avatar: typeof p.avatar === 'string' && p.avatar ? p.avatar.slice(0, 4) : AVATARS[0],
      createdAt: typeof p.createdAt === 'string' ? p.createdAt : '2026-01-01',
    });
    if (out.length >= MAX_PROFILES) break;
  }
  return out;
}

export function getProfiles(): Profile[] {
  if (typeof window === 'undefined') return [];
  return sanitizeProfiles(read(PROFILES_KEY));
}

export function getActiveProfileId(): string {
  if (typeof window === 'undefined') return OWNER_ID;
  const id = read<string>(ACTIVE_KEY);
  const list = getProfiles();
  return typeof id === 'string' && list.some((p) => p.id === id) ? id : list[0]?.id ?? OWNER_ID;
}

export function getActiveProfile(): Profile | null {
  const list = getProfiles();
  const id = getActiveProfileId();
  return list.find((p) => p.id === id) ?? null;
}

/** Khoá lưu tiến độ của một hồ sơ. Hồ sơ chính dùng khoá cũ để người dùng cũ không mất dữ liệu */
export const statsKeyFor = (id: string): string => (id === OWNER_ID ? STATS_KEY : `${STATS_KEY}__${id}`);
export const customKeyFor = (id: string): string => (id === OWNER_ID ? CUSTOM_KEY : `${CUSTOM_KEY}__${id}`);

/** Khoá đang dùng theo hồ sơ hiện hành (StorageService gọi mỗi lần đọc/ghi) */
export const activeStatsKey = (): string => statsKeyFor(getActiveProfileId());
export const activeCustomKey = (): string => customKeyFor(getActiveProfileId());

export const isOwnerActive = (): boolean => getActiveProfileId() === OWNER_ID;

/** Tạo hồ sơ. Hồ sơ đầu tiên là hồ sơ chính. Trả về hồ sơ mới, hoặc null khi đã đủ số lượng / tên rỗng */
export function addProfile(input: { name: string; world: World; avatar?: string }): Profile | null {
  const name = input.name.trim().slice(0, MAX_NAME);
  const list = getProfiles();
  if (!name || list.length >= MAX_PROFILES) return null;
  let id = OWNER_ID;
  if (list.length > 0) {
    let n = list.length;
    do id = `p${n++}`;
    while (list.some((p) => p.id === id) || id === OWNER_ID);
  }
  const profile: Profile = { id, name, world: input.world, avatar: input.avatar ?? AVATARS[list.length % AVATARS.length], createdAt: new Date().toISOString().slice(0, 10) };
  write(PROFILES_KEY, [...list, profile]);
  if (list.length === 0) write(ACTIVE_KEY, id);
  return profile;
}

export function setActiveProfile(id: string): boolean {
  if (!getProfiles().some((p) => p.id === id)) return false;
  write(ACTIVE_KEY, id);
  return true;
}

export function renameProfile(id: string, name: string, world?: World): boolean {
  const list = getProfiles();
  const clean = name.trim().slice(0, MAX_NAME);
  if (!clean || !list.some((p) => p.id === id)) return false;
  write(PROFILES_KEY, list.map((p) => (p.id === id ? { ...p, name: clean, world: world ?? p.world } : p)));
  return true;
}

/** Đổi ảnh đại diện của hồ sơ (dùng cho vật phẩm cửa hàng) */
export function setProfileAvatar(id: string, avatar: string): boolean {
  const list = getProfiles();
  if (!avatar || !list.some((p) => p.id === id)) return false;
  write(PROFILES_KEY, list.map((p) => (p.id === id ? { ...p, avatar: avatar.slice(0, 4) } : p)));
  return true;
}

/** Xoá một hồ sơ và dữ liệu của nó. Không xoá được hồ sơ chính. Nếu đang dùng thì quay về hồ sơ chính */
export function removeProfile(id: string): boolean {
  if (id === OWNER_ID) return false;
  const list = getProfiles();
  if (!list.some((p) => p.id === id)) return false;
  const wasActive = getActiveProfileId() === id;
  write(PROFILES_KEY, list.filter((p) => p.id !== id));
  try {
    localStorage.removeItem(statsKeyFor(id));
    localStorage.removeItem(customKeyFor(id));
  } catch {
    // bỏ qua
  }
  if (wasActive) write(ACTIVE_KEY, OWNER_ID);
  return true;
}

/** Cài đặt mặc định theo thế giới khi mở app lần đầu của hồ sơ */
export function worldDefaults(world: World): { goalKind: 'basic' | 'talk' | 'ielts65'; minutes: 5 | 10 | 20; startInKids: boolean } {
  if (world === 'kid') return { goalKind: 'basic', minutes: 5, startInKids: true };
  if (world === 'arena') return { goalKind: 'talk', minutes: 10, startInKids: false };
  return { goalKind: 'ielts65', minutes: 20, startInKids: false };
}
