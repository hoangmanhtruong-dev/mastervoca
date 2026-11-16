/**
 * Bộ gõ (IME) của tiếng Trung/Nhật/Hàn... khiến phím bấm không tới game như bình thường:
 * sự kiện keydown có `isComposing`, `key === 'Process'` hoặc keyCode 229.
 */
export const isImeKey = (e: Pick<KeyboardEvent, 'isComposing' | 'key' | 'keyCode'>): boolean =>
  e.isComposing === true || e.key === 'Process' || e.keyCode === 229;
