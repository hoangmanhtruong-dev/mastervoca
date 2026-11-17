import { localDateString } from '@/lib/dates';

/** Hôm nay theo giờ máy (tách riêng để giao diện báo cáo dễ kiểm thử với đồng hồ giả) */
export const todayLocal = (): string => localDateString();
