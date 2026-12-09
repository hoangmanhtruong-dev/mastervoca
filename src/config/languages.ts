/** Nền tảng đa ngôn ngữ đích: hiện chỉ tiếng Anh hoạt động, các ngôn ngữ khác sắp ra mắt. */
export type TargetLanguage = 'en' | 'ja' | 'ko' | 'zh';

export interface LanguagePackMeta {
  code: TargetLanguage;
  /** Tên bản địa */
  nativeName: string;
  /** Tên tiếng Việt */
  nameVi: string;
  /** Mã giọng đọc cho Web Speech API */
  speechLang: 'en-US' | 'ja-JP' | 'ko-KR' | 'zh-CN';
  flag: string;
  comingSoon?: boolean;
}

export const SUPPORTED_LANGUAGES: readonly LanguagePackMeta[] = [
  { code: 'en', nativeName: 'English', nameVi: 'Tiếng Anh', speechLang: 'en-US', flag: '🇬🇧' },
  { code: 'ja', nativeName: '日本語', nameVi: 'Tiếng Nhật', speechLang: 'ja-JP', flag: '🇯🇵', comingSoon: true },
  { code: 'ko', nativeName: '한국어', nameVi: 'Tiếng Hàn', speechLang: 'ko-KR', flag: '🇰🇷', comingSoon: true },
  { code: 'zh', nativeName: '中文', nameVi: 'Tiếng Trung', speechLang: 'zh-CN', flag: '🇨🇳', comingSoon: true },
];

export const DEFAULT_TARGET_LANGUAGE: TargetLanguage = 'en';

/** Mã giọng đọc của ngôn ngữ đích (mặc định en-US) */
export function getSpeechLang(lang?: TargetLanguage): string {
  return SUPPORTED_LANGUAGES.find((l) => l.code === lang)?.speechLang ?? 'en-US';
}
