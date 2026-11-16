/** Chế độ giao diện: Sáng, Tối hoặc theo hệ điều hành */
export type ThemePref = 'light' | 'dark' | 'system';

export const THEME_KEY = 'study_voca_theme';

function systemDark(): boolean {
  try {
    return typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches === true;
  } catch {
    return false;
  }
}

/** Đọc lựa chọn đã lưu; chưa có (hoặc giá trị lạ) thì coi là theo hệ thống */
export function getThemePref(): ThemePref {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system';
  }
}

/** Lựa chọn có làm giao diện tối không (hàm thuần, có thể test) */
export function resolveDark(pref: ThemePref, systemIsDark: boolean): boolean {
  return pref === 'dark' || (pref === 'system' && systemIsDark);
}

/** Áp lựa chọn lên trang và lưu lại */
export function applyThemePref(pref: ThemePref): void {
  document.documentElement.classList.toggle('dark', resolveDark(pref, systemDark()));
  try {
    localStorage.setItem(THEME_KEY, pref);
  } catch {
    // bỏ qua (chế độ riêng tư)
  }
}

/** Khi đang chọn "Theo hệ thống": đổi theo hệ điều hành ngay lập tức. Trả về hàm huỷ theo dõi. */
export function watchSystemTheme(): () => void {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {};
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  const onChange = () => {
    if (getThemePref() === 'system') document.documentElement.classList.toggle('dark', mq.matches);
  };
  mq.addEventListener?.('change', onChange);
  return () => mq.removeEventListener?.('change', onChange);
}
