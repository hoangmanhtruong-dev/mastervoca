import type { Locale } from '@/i18n/LocaleProvider';

/**
 * Định dạng số nguyên có dấu phân cách hàng nghìn, KHÔNG phụ thuộc locale của máy.
 * `toLocaleString()` cho kết quả khác nhau giữa máy chủ (Node) và trình duyệt ("1,960" so với "1.960"),
 * gây lỗi hydration của React; hàm này luôn cho cùng một chuỗi ở cả hai nơi.
 */
export function formatInt(n: number, locale: Locale = 'vi'): string {
  const sep = locale === 'en' ? ',' : '.';
  const sign = n < 0 ? '-' : '';
  return sign + Math.abs(Math.round(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, sep);
}
