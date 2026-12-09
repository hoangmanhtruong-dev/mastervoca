import type { PaidPlan } from '@/config/pricing';

/**
 * Client PayOS VietQR. Ứng dụng là static export nên việc tạo link thanh toán, xác thực webhook và ký
 * khoá `WS1.*` nằm ở một endpoint serverless riêng (xem docs/payos-setup.md).
 * Chưa đặt NEXT_PUBLIC_PAYOS_API_BASE thì mọi hàm trả về trạng thái "chưa cấu hình" để UI chuyển sang
 * nhập khoá thủ công / Microsoft Store.
 *
 * Hợp đồng endpoint:
 *   POST {BASE}/create-payment  body {planId, profileName}  -> {orderCode, qrCode?, checkoutUrl?}
 *   GET  {BASE}/license?orderCode=N                         -> {paid: boolean, licenseKey?: string}
 */

export const PAYOS_NOT_CONFIGURED = 'not-configured';

const base = (): string => (process.env.NEXT_PUBLIC_PAYOS_API_BASE ?? '').trim().replace(/\/+$/, '');

export function isPayosConfigured(): boolean {
  return base().length > 0;
}

export async function createPayosCheckout(
  planId: PaidPlan,
  profileName: string,
): Promise<{ qrCode?: string; checkoutUrl?: string; orderCode: number; error?: string }> {
  if (!isPayosConfigured()) return { orderCode: 0, error: PAYOS_NOT_CONFIGURED };
  try {
    const res = await fetch(`${base()}/create-payment`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ planId, profileName }),
    });
    if (!res.ok) return { orderCode: 0, error: `http-${res.status}` };
    const data = (await res.json()) as { orderCode?: number; qrCode?: string; checkoutUrl?: string };
    if (typeof data.orderCode !== 'number') return { orderCode: 0, error: 'invalid-response' };
    return { orderCode: data.orderCode, qrCode: data.qrCode, checkoutUrl: data.checkoutUrl };
  } catch {
    return { orderCode: 0, error: 'network' };
  }
}

export async function pollPayosLicense(orderCode: number): Promise<{ paid: boolean; licenseKey?: string; error?: string }> {
  if (!isPayosConfigured()) return { paid: false, error: PAYOS_NOT_CONFIGURED };
  try {
    const res = await fetch(`${base()}/license?orderCode=${encodeURIComponent(String(orderCode))}`);
    if (!res.ok) return { paid: false, error: `http-${res.status}` };
    const data = (await res.json()) as { paid?: boolean; licenseKey?: string };
    return data.paid && data.licenseKey ? { paid: true, licenseKey: data.licenseKey } : { paid: false };
  } catch {
    return { paid: false, error: 'network' };
  }
}
