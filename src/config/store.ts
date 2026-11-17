import type { PaidPlan } from '@/config/pricing';

/**
 * Store ID của từng add-on (Partner Center > MasterVoca > Add-ons > chọn add-on > "Store ID", dạng 9XXXXXXXXXXX).
 * Để trống thì mua hàng trong app báo "sẽ khả dụng khi lên Store". Điền xong là bật mua thật (chỉ chạy khi app được cài từ MSIX gắn với Store).
 * Product ID gợi ý khi tạo add-on: mastervoca.pro.monthly / .yearly / .lifetime / mastervoca.family.yearly
 */
export const STORE_ADDONS: Record<PaidPlan, string> = {
  monthly: '',
  yearly: '',
  lifetime: '',
  family: '',
};
