import type { PaidPlan } from '@/config/pricing';

/**
 * Store ID của từng add-on (Partner Center > MasterVoca > Add-ons > chọn add-on > "Store ID", dạng 9XXXXXXXXXXX).
 * Đã điền Store ID của 4 add-on (2026-11-17). Để trống một gói thì gói đó báo "sẽ khả dụng khi lên Store". Điền xong là bật mua thật (chỉ chạy khi app được cài từ MSIX gắn với Store).
 * Product ID gợi ý khi tạo add-on: mastervoca.pro.monthly / .yearly / .lifetime / mastervoca.family.yearly
 */
export const STORE_ADDONS: Record<PaidPlan, string> = {
  monthly: '9P8FB2GLQ9QB',
  yearly: '9P00SRLMMCGB',
  lifetime: '9NRSZ894VD3B',
  family: '9PFM8KWG29QS',
};
