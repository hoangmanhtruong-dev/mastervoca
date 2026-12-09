export interface FeatureOverrides {
  proEnabled?: boolean;
  authEnabled?: boolean;
}

let testOverrides: FeatureOverrides | null = null;

/**
 * Cấu hình Feature Flag trung tâm (Pha 1):
 * - Mặc định khi chạy app thật: PRO_ENABLED = false (mở khóa 100% miễn phí, ẩn UI Pro/Paywall)
 *   và AUTH_ENABLED = false (tạm tắt đăng nhập, đồng bộ đám mây, giải đấu & BXH online; 0 request Supabase).
 * - Có thể bật lại bất kỳ lúc nào qua NEXT_PUBLIC_ENABLE_PRO=1 và NEXT_PUBLIC_ENABLE_AUTH=1.
 * - Trong môi trường Vitest (NODE_ENV === 'test'): mặc định trả true để giữ tương thích 100% test hiện có,
 *   nhưng vẫn cho phép override qua `setFeatureOverridesForTest(...)` để kiểm thử chế độ cờ tắt.
 */
export const FEATURES = {
  /** Mở khóa toàn bộ nội dung & tính năng miễn phí, ẩn UI Pro/Paywall khi false */
  PRO_ENABLED: process.env.NEXT_PUBLIC_ENABLE_PRO === '1',
  /** Tạm tắt Đăng nhập, Đồng bộ đám mây & BXH online khi false */
  AUTH_ENABLED: process.env.NEXT_PUBLIC_ENABLE_AUTH === '1',
} as const;

export function isProFeatureEnabled(): boolean {
  if (testOverrides?.proEnabled !== undefined) return testOverrides.proEnabled;
  if (process.env.NODE_ENV === 'test') {
    if (process.env.NEXT_PUBLIC_ENABLE_PRO === '0') return false;
    return true;
  }
  return FEATURES.PRO_ENABLED;
}

export function isAuthFeatureEnabled(): boolean {
  if (testOverrides?.authEnabled !== undefined) return testOverrides.authEnabled;
  if (process.env.NODE_ENV === 'test') {
    if (process.env.NEXT_PUBLIC_ENABLE_AUTH === '0') return false;
    return true;
  }
  return FEATURES.AUTH_ENABLED;
}

/** Chỉ dùng trong unit test để bật/tắt cờ linh hoạt */
export function setFeatureOverridesForTest(overrides: FeatureOverrides | null): void {
  testOverrides = overrides;
}
