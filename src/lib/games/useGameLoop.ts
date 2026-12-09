import { useEffect, useRef, type RefObject } from 'react';

export interface LoopSize {
  w: number;
  h: number;
}

interface LoopCallbacks {
  /** Cập nhật logic; `dt` là số giây kể từ khung trước (đã giới hạn 50ms). Không gọi khi tạm dừng hoặc tab ẩn. */
  update: (dt: number, size: LoopSize) => void;
  /** Vẽ một khung hình. Toạ độ theo px CSS (đã nhân sẵn tỉ lệ màn hình). Luôn được gọi. */
  draw: (ctx: CanvasRenderingContext2D, size: LoopSize) => void;
  paused?: boolean;
}

/**
 * Vòng lặp rAF cho game canvas: tự đồng bộ kích thước canvas theo khung chứa (có DPR), tách logic khỏi React.
 * Trả về ref kích thước hiện tại để xử lý sự kiện con trỏ.
 */
export function useGameLoop(canvasRef: RefObject<HTMLCanvasElement | null>, stageRef: RefObject<HTMLElement | null>, callbacks: LoopCallbacks) {
  const cbRef = useRef(callbacks);
  const sizeRef = useRef<LoopSize>({ w: 800, h: 600 });

  useEffect(() => {
    cbRef.current = callbacks;
  });

  useEffect(() => {
    const cvs = canvasRef.current;
    const stage = stageRef.current;
    if (!cvs || !stage) return;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, stage.clientWidth);
      const h = Math.max(1, stage.clientHeight);
      sizeRef.current = { w, h };
      cvs.width = Math.round(w * dpr);
      cvs.height = Math.round(h * dpr);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(stage);

    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const ctx = cvs.getContext('2d');
      if (!ctx) return;
      const cb = cbRef.current;
      const size = sizeRef.current;
      if (!cb.paused && !document.hidden) cb.update(dt, size);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size.w, size.h);
      cb.draw(ctx, size);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [canvasRef, stageRef]);

  return sizeRef;
}
