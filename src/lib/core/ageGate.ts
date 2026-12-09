/** Tuổi tối thiểu để tạo tài khoản */
export const MIN_ACCOUNT_AGE = 10;
/** Dưới tuổi này cần cha mẹ đồng ý (Nghị định 13/2023/NĐ-CP: trẻ dưới 16 tuổi) */
export const PARENT_CONSENT_UNDER = 16;

export type AccountEligibility = 'too_young' | 'needs_parent' | 'ok';

/** Tuổi tính theo năm sinh (lấy mức thấp: chưa tới sinh nhật năm nay thì coi như chưa đủ tuổi) */
export function ageFromBirthYear(birthYear: number, now: Date = new Date()): number {
  return now.getFullYear() - birthYear - 1;
}

export function accountEligibility(age: number): AccountEligibility {
  if (age < MIN_ACCOUNT_AGE) return 'too_young';
  if (age < PARENT_CONSENT_UNDER) return 'needs_parent';
  return 'ok';
}

/** Danh sách năm sinh hiển thị trong ô chọn: từ năm hiện tại lùi 90 năm */
export function birthYearOptions(now: Date = new Date()): number[] {
  const y = now.getFullYear();
  return Array.from({ length: 90 }, (_, i) => y - i);
}

export const isEmail = (s: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());

/** Thông tin ghi kèm khi tạo tài khoản (lưu ở user metadata của Supabase để làm bằng chứng đồng ý) */
export interface SignupMeta {
  birth_year: number;
  parent_email?: string;
  parent_consent?: boolean;
  consent_at: string;
}

export function buildSignupMeta(
  birthYear: number,
  parentEmail: string | null,
  now: Date = new Date()
): SignupMeta {
  const meta: SignupMeta = { birth_year: birthYear, consent_at: now.toISOString() };
  if (parentEmail) {
    meta.parent_email = parentEmail.trim().toLowerCase();
    meta.parent_consent = true;
  }
  return meta;
}
