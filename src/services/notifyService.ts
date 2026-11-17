/**
 * Gửi thông báo hệ thống. Bản máy tính (Tauri) dùng plugin thông báo của Windows; trình duyệt dùng Notification API.
 * Mọi hàm đều không ném lỗi: không có quyền hoặc không hỗ trợ thì trả về false.
 * Lưu ý: hiện chỉ nhắc được khi app đang chạy (thu nhỏ xuống khay). Nhắc khi app đã tắt cần thông báo hẹn giờ của Windows (giai đoạn sau).
 */

export type NotifyPermission = 'granted' | 'denied' | 'default' | 'unsupported';

const isTauri = (): boolean => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

export async function notifyPermission(): Promise<NotifyPermission> {
  try {
    if (isTauri()) {
      const m = await import('@tauri-apps/plugin-notification');
      return (await m.isPermissionGranted()) ? 'granted' : 'default';
    }
    if (typeof Notification === 'undefined') return 'unsupported';
    return Notification.permission as NotifyPermission;
  } catch {
    return 'unsupported';
  }
}

export async function requestNotifyPermission(): Promise<NotifyPermission> {
  try {
    if (isTauri()) {
      const m = await import('@tauri-apps/plugin-notification');
      if (await m.isPermissionGranted()) return 'granted';
      return (await m.requestPermission()) === 'granted' ? 'granted' : 'denied';
    }
    if (typeof Notification === 'undefined') return 'unsupported';
    return (await Notification.requestPermission()) as NotifyPermission;
  } catch {
    return 'unsupported';
  }
}

/** Gửi một thông báo. Trả về true nếu đã gửi */
export async function sendNotification(title: string, body: string): Promise<boolean> {
  try {
    if ((await notifyPermission()) !== 'granted') return false;
    if (isTauri()) {
      const m = await import('@tauri-apps/plugin-notification');
      m.sendNotification({ title, body });
      return true;
    }
    new Notification(title, { body, icon: '/mascot/mo-happy.svg' });
    return true;
  } catch {
    return false;
  }
}
