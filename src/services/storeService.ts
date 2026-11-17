import type { PaidPlan } from '@/config/pricing';
import { STORE_ADDONS } from '@/config/store';
import type { PurchaseProvider } from '@/services/entitlementService';

type Invoke = <T>(cmd: string, args?: Record<string, unknown>) => Promise<T>;

interface LicenseInfo {
  sku: string;
  active: boolean;
  /** Hết hạn (giây Unix), không có nếu mua một lần */
  expires?: number | null;
}

/** Gói mạnh nhất thắng khi người dùng có nhiều giấy phép */
const PRIORITY: PaidPlan[] = ['family', 'lifetime', 'yearly', 'monthly'];

const ymd = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Hạn tạm tính khi Store chưa trả ngày hết hạn (lần khôi phục sau sẽ chỉnh lại cho đúng) */
const fallbackExpiry = (plan: PaidPlan, now: Date): string | undefined => {
  if (plan === 'lifetime') return undefined;
  const d = new Date(now);
  if (plan === 'monthly') d.setDate(d.getDate() + 31);
  else d.setDate(d.getDate() + 366);
  return ymd(d);
};

/** Store ID có thể kèm hậu tố SKU (`9XXXXXXXXXXX/0010`): so khớp theo phần đầu */
const matches = (sku: string, storeId: string): boolean => !!storeId && sku.split('/')[0].toUpperCase() === storeId.toUpperCase();

/** Có ít nhất một add-on đã điền Store ID thì mới bật mua hàng thật */
export const isStoreConfigured = (ids: Record<PaidPlan, string> = STORE_ADDONS): boolean => PRIORITY.some((p) => !!ids[p]);

/** Nhà cung cấp mua hàng qua Microsoft Store (lệnh Rust `store_purchase` / `store_licenses`) */
export function createStoreProvider(invoke: Invoke, ids: Record<PaidPlan, string> = STORE_ADDONS, now: () => Date = () => new Date()): PurchaseProvider {
  const licenses = () => invoke<LicenseInfo[]>('store_licenses');

  return {
    async purchase(plan) {
      const id = ids[plan];
      if (!id) return { ok: false, error: 'not-configured' };
      const r = await invoke<{ ok: boolean; status: string }>('store_purchase', { storeId: id });
      if (!r.ok) return { ok: false, error: r.status };
      try {
        const lic = (await licenses()).find((l) => l.active && matches(l.sku, id));
        if (lic?.expires) return { ok: true, expiresAt: ymd(new Date(lic.expires * 1000)) };
      } catch {
        // đã mua nhưng chưa đọc được hạn: dùng hạn tạm tính
      }
      return { ok: true, expiresAt: fallbackExpiry(plan, now()) };
    },

    async restore() {
      let list: LicenseInfo[];
      try {
        list = await licenses();
      } catch (e) {
        return { ok: false, error: String(e) };
      }
      for (const plan of PRIORITY) {
        const id = ids[plan];
        const lic = list.find((l) => l.active && matches(l.sku, id));
        if (!lic) continue;
        if (plan === 'lifetime') return { ok: true, plan };
        return { ok: true, plan, expiresAt: lic.expires ? ymd(new Date(lic.expires * 1000)) : fallbackExpiry(plan, now()) };
      }
      return { ok: false };
    },
  };
}

/** Gắn nhà cung cấp Store khi chạy trong app Windows và đã có Store ID; trả true nếu đã gắn */
export async function registerStoreProvider(register: (p: PurchaseProvider | null) => void): Promise<boolean> {
  if (typeof window === 'undefined' || !('__TAURI_INTERNALS__' in window) || !isStoreConfigured()) return false;
  const { invoke } = await import('@tauri-apps/api/core');
  register(createStoreProvider(invoke as Invoke));
  return true;
}
