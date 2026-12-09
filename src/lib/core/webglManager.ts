import type { GraphicsQuality } from '@/types/vocab';
import { readDomGraphicsSetting } from '@/lib/core/graphicsQuality';

export interface WebglSlotCallbacks {
  onPause: () => void;
  onResume: () => void;
  /** Trạng thái hiển thị ban đầu (mặc định true). Nếu false, chỉ đăng ký mà chưa chiếm slot active. */
  visible?: boolean;
}

interface WebglSlotEntry {
  id: string;
  onPause: () => void;
  onResume: () => void;
  visible: boolean;
}

const slots: WebglSlotEntry[] = [];
let activeId: string | null = null;

function findSlotIndex(id: string): number {
  return slots.findIndex((s) => s.id === id);
}

function activateTopVisible(): void {
  for (let i = slots.length - 1; i >= 0; i--) {
    const candidate = slots[i];
    if (candidate.visible) {
      activeId = candidate.id;
      candidate.onResume();
      return;
    }
  }
  activeId = null;
}

/**
 * Đăng ký một slot WebGL chạy animation. Tại mọi thời điểm chỉ tối đa 1 slot được active:
 * - Khi slot mới active, slot cũ đang chạy sẽ tự động nhận `onPause()`.
 * - Khi slot mới release hoặc ẩn đi, slot trước đó (nếu còn visible) sẽ tự động nhận `onResume()`.
 * Trả về `true` nếu slot này hiện đang là slot active.
 */
export function acquireWebglSlot(id: string, callbacks: WebglSlotCallbacks): boolean {
  const visible = callbacks.visible ?? true;
  const existingIdx = findSlotIndex(id);
  const wasActive = activeId === id;

  if (existingIdx >= 0) {
    slots.splice(existingIdx, 1);
  }

  const entry: WebglSlotEntry = {
    id,
    onPause: callbacks.onPause,
    onResume: callbacks.onResume,
    visible,
  };
  slots.push(entry);

  if (visible) {
    if (activeId !== null && activeId !== id) {
      const prevIdx = findSlotIndex(activeId);
      const prev = prevIdx >= 0 ? slots[prevIdx] : null;
      activeId = id;
      prev?.onPause();
    } else {
      activeId = id;
    }
    return true;
  }

  if (wasActive) {
    activeId = null;
    entry.onPause();
    activateTopVisible();
  }
  return false;
}

/**
 * Cập nhật trạng thái hiển thị (viewport + tab) cho slot đã đăng ký.
 * - Nếu slot đang active bị ẩn -> pause nó và resume slot visible gần nhất còn lại.
 * - Nếu slot hiện lại và chưa có slot active (hoặc nó có độ ưu tiên cao hơn slot hiện tại) -> chiếm slot active.
 */
export function setWebglSlotVisible(id: string, visible: boolean): void {
  const idx = findSlotIndex(id);
  if (idx < 0) return;
  const entry = slots[idx];
  if (entry.visible === visible) return;
  entry.visible = visible;

  if (!visible) {
    if (activeId === id) {
      activeId = null;
      entry.onPause();
      activateTopVisible();
    }
    return;
  }

  if (activeId === null) {
    activeId = id;
    entry.onResume();
    return;
  }

  if (activeId !== id) {
    const curIdx = findSlotIndex(activeId);
    if (idx > curIdx) {
      const prev = curIdx >= 0 ? slots[curIdx] : null;
      activeId = id;
      prev?.onPause();
      entry.onResume();
    }
  }
}

/**
 * Giải phóng slot WebGL khi component unmount.
 * Nếu slot vừa giải phóng đang active, tự động resume slot trước đó nếu vẫn còn visible.
 */
export function releaseWebglSlot(id: string): void {
  const idx = findSlotIndex(id);
  if (idx < 0) return;
  slots.splice(idx, 1);

  if (activeId === id) {
    activeId = null;
    activateTopVisible();
  }
}

/** Trả về ID của slot WebGL đang active (hoặc null nếu không có). */
export function getActiveWebglSlotId(): string | null {
  return activeId;
}

/** Số lượng slot WebGL hiện đang đăng ký (phục vụ kiểm thử & giám sát). */
export function getRegisteredWebglSlotCount(): number {
  return slots.length;
}

/** Dọn sạch toàn bộ trạng thái WebGL manager (chỉ dùng trong unit test). */
export function resetWebglManagerForTests(): void {
  slots.length = 0;
  activeId = null;
}

export interface ObserveVisibilityOptions {
  threshold?: number;
}

/**
 * Theo dõi đồng thời IntersectionObserver (canvas nằm trong viewport) và document.visibilitychange (tab đang hiện).
 * Gọi `onVisibleChange(visible)` mỗi khi trạng thái hiển thị tổng hợp thay đổi.
 */
export function observeVisibility(
  el: Element | null,
  onVisibleChange: (visible: boolean) => void,
  options?: ObserveVisibilityOptions
): () => void {
  let intersecting = true;
  let tabVisible = typeof document === 'undefined' ? true : !document.hidden;
  let lastNotified: boolean | null = null;

  const notify = () => {
    const next = intersecting && tabVisible;
    if (next === lastNotified) return;
    lastNotified = next;
    onVisibleChange(next);
  };

  const onDocVisibility = () => {
    tabVisible = typeof document === 'undefined' ? true : !document.hidden;
    notify();
  };

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onDocVisibility);
  }

  let io: IntersectionObserver | null = null;
  if (el && typeof IntersectionObserver !== 'undefined') {
    io = new IntersectionObserver(
      (entries) => {
        intersecting = entries.some((e) => e.isIntersecting);
        notify();
      },
      { threshold: options?.threshold ?? 0.05 }
    );
    io.observe(el);
  }

  return () => {
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onDocVisibility);
    }
    io?.disconnect();
  };
}

/**
 * Tính `devicePixelRatio` phù hợp theo cài đặt `graphicsQuality`:
 * - `eco` (hoặc `reduceMotion`): luôn trả về `1` để giảm tải GPU.
 * - `high`: `Math.min(dpr, maxCap ?? 2)`.
 * - `auto`: `Math.min(dpr, maxCap ?? 1.5)`.
 */
export function getWebglPixelRatio(explicitQuality?: GraphicsQuality, maxCap?: number): number {
  const dpr = typeof window !== 'undefined' && typeof window.devicePixelRatio === 'number' && window.devicePixelRatio > 0
    ? window.devicePixelRatio
    : 1;
  const dom = readDomGraphicsSetting();
  const quality = explicitQuality ?? dom.setting;
  if (quality === 'eco' || dom.reduceMotion) {
    return 1;
  }
  if (quality === 'high') {
    return Math.min(dpr, maxCap ?? 2);
  }
  return Math.min(dpr, maxCap ?? 1.5);
}

/** Trả về true khi người dùng đang bật chế độ tiết kiệm đồ hoạ (eco) hoặc giảm chuyển động. */
export function isEcoGraphics(): boolean {
  const dom = readDomGraphicsSetting();
  return dom.setting === 'eco' || dom.reduceMotion;
}

const previewWakeMap = new WeakMap<object, () => void>();

/** Đăng ký callback đánh thức preview 3D gắn với một đối tượng pointerRef (tránh import tĩnh Three.js). */
export function registerPreviewWake(key: object, wake: () => void): void {
  previewWakeMap.set(key, wake);
}

/** Gỡ callback đánh thức preview 3D khi component unmount. */
export function unregisterPreviewWake(key: object, wake: () => void): void {
  if (previewWakeMap.get(key) === wake) {
    previewWakeMap.delete(key);
  }
}

/** Đánh thức preview 3D đang ngủ khi con trỏ rê vào thẻ. */
export function triggerPreviewWake(key: object): void {
  previewWakeMap.get(key)?.();
}
