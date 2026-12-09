import { createStore, readJson, writeJson } from '@/lib/core/store';

export interface IslandPrefs {
  /** Rê chuột lại gần thì đảo tự mở */
  hover: boolean;
  /** Đồng hồ 12 giờ */
  hour12: boolean;
}

export const ISLAND_PREFS_KEY = 'mastervoca_island_prefs';
export const DEFAULT_ISLAND_PREFS: IslandPrefs = { hover: true, hour12: false };

export const islandPrefsStore = createStore<IslandPrefs>(() => {
  const v = readJson(ISLAND_PREFS_KEY) as Partial<IslandPrefs> | null;
  return {
    hover: typeof v?.hover === 'boolean' ? v.hover : DEFAULT_ISLAND_PREFS.hover,
    hour12: typeof v?.hour12 === 'boolean' ? v.hour12 : DEFAULT_ISLAND_PREFS.hour12,
  };
});

export function setIslandPrefs(patch: Partial<IslandPrefs>): void {
  const next = { ...islandPrefsStore.get(), ...patch };
  writeJson(ISLAND_PREFS_KEY, next);
  islandPrefsStore.set(next);
}
