/** Cầu nối với app Windows (Tauri). Trên trình duyệt mọi hàm là no-op an toàn */

export const isDesktop = (): boolean => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

export const HOTKEY = 'CommandOrControl+Shift+E';

export const MINI_SIZE = { width: 380, bar: 76, quiz: 300, search: 560 } as const;

let saved: { w: number; h: number; x: number; y: number; maximized: boolean } | null = null;

async function onWindow(fn: (w: import('@tauri-apps/api/window').Window) => Promise<void>): Promise<void> {
  if (!isDesktop()) return;
  try {
    const { getCurrentWindow } = await import('@tauri-apps/api/window');
    await fn(getCurrentWindow());
  } catch {
    // bỏ qua
  }
}

/** Ba nút của thanh tiêu đề tự làm */
export const minimizeWindow = (): Promise<void> => onWindow((w) => w.minimize());
export const toggleMaximizeWindow = (): Promise<void> => onWindow((w) => w.toggleMaximize());
export const closeWindow = (): Promise<void> => onWindow((w) => w.close());

/** Đăng ký phím tắt toàn cục; trả hàm gỡ. Lỗi (phím bị app khác chiếm) thì bỏ qua êm */
export async function registerHotkey(onPress: () => void): Promise<() => void> {
  if (!isDesktop()) return () => {};
  try {
    const { register, unregister } = await import('@tauri-apps/plugin-global-shortcut');
    await unregister(HOTKEY).catch(() => {});
    await register(HOTKEY, (e) => {
      if (e.state === 'Pressed') onPress();
    });
    return () => {
      void unregister(HOTKEY).catch(() => {});
    };
  } catch {
    return () => {};
  }
}

/** Đọc clipboard đúng một lần khi người dùng bấm phím tắt (không theo dõi liên tục) */
export async function readClipboardOnce(): Promise<string> {
  try {
    if (isDesktop()) {
      const { readText } = await import('@tauri-apps/plugin-clipboard-manager');
      return (await readText()) ?? '';
    }
    return (await navigator.clipboard?.readText?.()) ?? '';
  } catch {
    return '';
  }
}

/** Đưa cửa sổ chính lên trước và focus */
export async function showMainWindow(): Promise<void> {
  if (!isDesktop()) return;
  try {
    const { getCurrentWindow } = await import('@tauri-apps/api/window');
    const w = getCurrentWindow();
    await w.show();
    await w.unminimize();
    await w.setFocus();
  } catch {
    // bỏ qua
  }
}

/** Thu cửa sổ thành widget nhỏ luôn nổi ở góc phải dưới màn hình */
export async function enterMiniWindow(height: number): Promise<void> {
  if (!isDesktop()) return;
  try {
    const { getCurrentWindow, LogicalSize, PhysicalPosition, currentMonitor } = await import('@tauri-apps/api/window');
    const w = getCurrentWindow();
    if (!saved) {
      // Cửa sổ đang phóng to thì phải khôi phục trước, nếu không Windows bỏ qua kích thước mới
      const maximized = await w.isMaximized().catch(() => false);
      if (maximized) await w.unmaximize();
      const [size, pos, scale] = await Promise.all([w.innerSize(), w.outerPosition(), w.scaleFactor()]);
      saved = { w: size.width / scale, h: size.height / scale, x: pos.x, y: pos.y, maximized };
    }
    await w.setMinSize(new LogicalSize(MINI_SIZE.width, MINI_SIZE.bar));
    await w.setSize(new LogicalSize(MINI_SIZE.width, height));
    await w.setAlwaysOnTop(true);
    const mon = await currentMonitor();
    if (mon) {
      const s = mon.scaleFactor;
      const x = mon.position.x + mon.size.width - Math.round((MINI_SIZE.width + 16) * s);
      const y = mon.position.y + mon.size.height - Math.round((height + 56) * s);
      await w.setPosition(new PhysicalPosition(x, y));
    }
  } catch {
    // bỏ qua
  }
}

/** Đổi chiều cao widget (thanh / câu hỏi / tra từ), giữ mép dưới */
export async function resizeMiniWindow(height: number): Promise<void> {
  if (!isDesktop()) return;
  try {
    const { getCurrentWindow, LogicalSize, PhysicalPosition } = await import('@tauri-apps/api/window');
    const w = getCurrentWindow();
    const [size, pos, scale] = await Promise.all([w.innerSize(), w.outerPosition(), w.scaleFactor()]);
    const bottom = pos.y + size.height;
    await w.setSize(new LogicalSize(MINI_SIZE.width, height));
    await w.setPosition(new PhysicalPosition(pos.x, bottom - Math.round(height * scale)));
  } catch {
    // bỏ qua
  }
}

/** Trở về cửa sổ chính như cũ */
export async function exitMiniWindow(): Promise<void> {
  if (!isDesktop()) return;
  try {
    const { getCurrentWindow, LogicalSize, PhysicalPosition } = await import('@tauri-apps/api/window');
    const w = getCurrentWindow();
    await w.setAlwaysOnTop(false);
    await w.setMinSize(new LogicalSize(960, 640));
    if (saved) {
      await w.setSize(new LogicalSize(saved.w, saved.h));
      await w.setPosition(new PhysicalPosition(saved.x, saved.y));
      if (saved.maximized) await w.maximize();
      saved = null;
    }
  } catch {
    // bỏ qua
  }
}
