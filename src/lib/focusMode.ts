/** Chế độ Focus: làm mờ mọi thứ trừ khu vực học chính (lưu trên máy, áp lên <html data-focus>) */
const KEY = 'mastervoca_focus';
const EVENT = 'mastervoca:focus';

export function getFocus(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export function setFocus(on: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (on) localStorage.setItem(KEY, '1');
    else localStorage.removeItem(KEY);
  } catch {
    // bỏ qua
  }
  document.documentElement.dataset.focus = on ? 'on' : 'off';
  window.dispatchEvent(new Event(EVENT));
}

export function subscribeFocus(cb: () => void): () => void {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
}
