import { useCallback, useEffect, useRef, useState } from 'react';

/** Cờ báo "đang bật bộ gõ", tự tắt sau vài giây nếu không còn phát hiện thêm */
export function useImeWarning(durationMs = 6000) {
  const [imeWarning, setImeWarning] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const reportIme = useCallback(() => {
    setImeWarning(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setImeWarning(false), durationMs);
  }, [durationMs]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    []
  );

  return { imeWarning, reportIme };
}
