'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { EN } from './en';
import type { VocabWord } from '@/types/vocab';
import { exampleMeaningOf, meaningOf } from '@/lib/learning/meaning';

export type Locale = 'vi' | 'en';
type Vars = Record<string, string | number>;

interface LocaleContextValue {
  locale: Locale;
  setLocale: (l: Locale) => void;
  /** Khóa là câu tiếng Việt gốc; locale 'en' tra từ điển, thiếu thì trả về nguyên bản */
  t: (key: string, vars?: Vars) => string;
  /** Nghĩa của từ theo ngôn ngữ giao diện (en: định nghĩa tiếng Anh; vi: nghĩa tiếng Việt) */
  meaning: (word: VocabWord) => string;
  /** Bản dịch câu ví dụ; rỗng nếu không cần (giao diện tiếng Anh) */
  exampleMeaning: (word: VocabWord) => string;
}

const STORAGE_KEY = 'study_voca_locale';

const LocaleContext = createContext<LocaleContextValue>({
  locale: 'vi',
  setLocale: () => {},
  t: (key) => key,
  meaning: (w) => meaningOf(w),
  exampleMeaning: (w) => exampleMeaningOf(w),
});

export const LocaleProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [locale, setLocaleState] = useState<Locale>('vi');

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- đọc cài đặt từ localStorage sau hydration
      if (saved === 'en' || saved === 'vi') setLocaleState(saved);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const setLocale = useCallback((l: Locale) => {
    setLocaleState(l);
    try {
      localStorage.setItem(STORAGE_KEY, l);
    } catch {
      // ignore
    }
  }, []);

  const t = useCallback(
    (key: string, vars?: Vars) => {
      let out = locale === 'en' ? EN[key] ?? key : key;
      if (vars) {
        for (const [k, v] of Object.entries(vars)) out = out.split(`{${k}}`).join(String(v));
      }
      return out;
    },
    [locale]
  );

  const meaning = useCallback((w: VocabWord) => meaningOf(w, locale), [locale]);
  const exampleMeaning = useCallback((w: VocabWord) => exampleMeaningOf(w, locale), [locale]);

  const value = useMemo(() => ({ locale, setLocale, t, meaning, exampleMeaning }), [locale, setLocale, t, meaning, exampleMeaning]);
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
};

export const useLocale = () => useContext(LocaleContext);
