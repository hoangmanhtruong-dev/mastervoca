'use client';

import { useCallback, useEffect, useReducer, useRef, type MouseEvent, type RefObject } from 'react';
import { islandReducer, REST, type IslandAction } from '@/components/island/islandMachine';

export const NEAR_X = 80;
export const NEAR_Y = 40;
export const NEAR_MS = 120;
export const DWELL_MS = 350;
export const LEAVE_MS = 600;
export const DOUBLE_MS = 300;
const DOUBLE_PX = 12;

type Zone = 'over' | 'near' | 'far';
type TimerKey = 'near' | 'dwell' | 'leave';

export function zoneOf(rect: Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>, x: number, y: number): Zone {
  if (x >= rect.left && x <= rect.right && y >= rect.top - 1 && y <= rect.bottom) return 'over';
  if (x >= rect.left - NEAR_X && x <= rect.right + NEAR_X && y <= rect.bottom + NEAR_Y) return 'near';
  return 'far';
}

/** Đang gõ trong đảo thì không được tự thu */
function typingInside(root: HTMLElement): boolean {
  const el = document.activeElement;
  return !!el && root.contains(el) && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
}

export function useIslandGestures(ref: RefObject<HTMLDivElement | null>, hover: boolean) {
  const [state, dispatch] = useReducer(islandReducer, REST);
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);
  const timers = useRef<Partial<Record<TimerKey, ReturnType<typeof setTimeout>>>>({});
  const opened = useRef<{ at: number; x: number; y: number } | null>(null);

  const cancel = useCallback((key: TimerKey) => {
    const id = timers.current[key];
    if (id) clearTimeout(id);
    delete timers.current[key];
  }, []);
  const cancelAll = useCallback(() => {
    cancel('near');
    cancel('dwell');
    cancel('leave');
  }, [cancel]);

  const send = useCallback(
    (a: IslandAction) => {
      cancelAll();
      dispatch(a);
    },
    [cancelAll]
  );

  // Vùng gần: theo dõi vị trí con trỏ, không phủ lớp nào lên giao diện nên không chắn chuột
  useEffect(() => {
    const arm = (key: TimerKey, ms: number) => {
      if (timers.current[key]) return;
      timers.current[key] = setTimeout(() => {
        delete timers.current[key];
        const root = ref.current;
        if (key === 'leave' && root && typingInside(root)) return;
        dispatch(key);
      }, ms);
    };
    const leaving = () => {
      cancel('near');
      cancel('dwell');
      const s = stateRef.current;
      if (s.view !== 'rest' && !s.pinned) arm('leave', LEAVE_MS);
    };
    const onMove = (e: PointerEvent) => {
      const root = ref.current;
      if (!root || e.pointerType === 'touch') return;
      const zone = zoneOf(root.getBoundingClientRect(), e.clientX, e.clientY);
      if (zone === 'far') return leaving();
      cancel('leave');
      const open = stateRef.current.view !== 'rest';
      // Mở mới chỉ khi đã bật tự mở, không giữ chuột (đang kéo) và không có hộp thoại bên dưới
      if (!hover || e.buttons > 0 || (!open && document.querySelector('[aria-modal="true"]'))) return;
      if (!open) arm('near', NEAR_MS);
      if (zone === 'over') arm('dwell', DWELL_MS);
      else cancel('dwell');
    };
    window.addEventListener('pointermove', onMove);
    document.documentElement.addEventListener('mouseleave', leaving);
    return () => {
      window.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('mouseleave', leaving);
    };
  }, [ref, hover, cancel]);

  useEffect(() => cancelAll, [cancelAll]);

  // Bấm ra ngoài thì đóng
  useEffect(() => {
    if (state.view === 'rest') return;
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) send('close');
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [ref, state.view, send]);

  /**
   * Gắn ở pha bắt (capture) trên vỏ đảo. Bấm lần 1 mở ngay, không chờ; lần 2 đến trong 300ms tại cùng chỗ
   * thì chuyển tiếp sang trung tâm điều khiển (kể cả khi chỗ đó giờ là một nút của bảng vừa mở).
   * Chỉ tính cú bấm chuột hoặc chạm thật (detail > 0), bàn phím không bị ảnh hưởng.
   */
  const onClickCapture = useCallback(
    (e: MouseEvent) => {
      const first = opened.current;
      if (first && e.detail > 0 && Date.now() - first.at <= DOUBLE_MS && Math.hypot(e.clientX - first.x, e.clientY - first.y) <= DOUBLE_PX) {
        opened.current = null;
        e.preventDefault();
        e.stopPropagation();
        send('double');
        return;
      }
      opened.current = !stateRef.current.pinned && e.detail > 0 ? { at: Date.now(), x: e.clientX, y: e.clientY } : null;
    },
    [send]
  );

  return { state, send, onClickCapture };
}
