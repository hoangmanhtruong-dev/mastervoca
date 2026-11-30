/** Logic trạng thái của đảo (hàm thuần) */
export type IslandView = 'rest' | 'peek' | 'panel' | 'control';

export interface IslandState {
  view: IslandView;
  /** Người dùng đã bấm mở: rời chuột không tự thu */
  pinned: boolean;
}

export type IslandAction =
  /** chuột vào vùng gần */
  | 'near'
  /** chuột nằm trên đảo đủ lâu */
  | 'dwell'
  /** chuột rời đi đủ lâu */
  | 'leave'
  | 'click'
  | 'double'
  | 'close';

export const REST: IslandState = { view: 'rest', pinned: false };

export function islandReducer(s: IslandState, a: IslandAction): IslandState {
  switch (a) {
    case 'near':
      return s.view === 'rest' ? { view: 'peek', pinned: false } : s;
    case 'dwell':
      return s.view === 'rest' || s.view === 'peek' ? { view: 'panel', pinned: false } : s;
    case 'leave':
      return s.pinned || s.view === 'rest' ? s : REST;
    case 'click':
      if (s.pinned) return s;
      return { view: s.view === 'control' ? 'control' : 'panel', pinned: true };
    case 'double':
      return { view: 'control', pinned: true };
    case 'close':
      return s.view === 'rest' && !s.pinned ? s : REST;
  }
}

export type IslandMode = 'collapsed' | 'live' | 'peek' | 'panel' | 'control' | 'event';

/**
 * Chọn giao diện đang hiện. Đảo đã ghim thì thông báo không giật mất giao diện
 * (hiện thành dải nhỏ bên trong); các trường hợp còn lại thông báo được ưu tiên.
 */
export function resolveIslandMode(s: IslandState, hasEvent: boolean, hasActivity: boolean): IslandMode {
  if (hasEvent && !s.pinned) return 'event';
  if (s.view === 'rest') return hasActivity ? 'live' : 'collapsed';
  return s.view;
}
