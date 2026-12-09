'use client';

import React from 'react';
import Link from 'next/link';
import { useLocale } from '@/i18n/LocaleProvider';
import { LegalDocument } from '@/components/modals/LegalDocument';
import type { LegalDocId } from '@/lib/core/legalContent';

/** Trang công khai /privacy và /terms (URL này được khai báo ở Partner Center) */
export const LegalPage: React.FC<{ id: LegalDocId }> = ({ id }) => {
  const { locale, setLocale, t } = useLocale();
  const other: LegalDocId = id === 'privacy' ? 'terms' : 'privacy';

  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-8">
      <nav className="mb-6 flex items-center justify-between text-sm">
        <Link href="/" className="font-semibold text-accent hover:underline">
          ← MasterVoca
        </Link>
        <div className="flex items-center gap-3">
          <Link href={`/${other}/`} className="text-muted hover:text-ink">
            {other === 'privacy' ? t('Quyền riêng tư') : t('Điều khoản')}
          </Link>
          <button onClick={() => setLocale(locale === 'vi' ? 'en' : 'vi')} className="rounded-lg border border-line px-2.5 py-1 text-xs font-bold text-ink hover:bg-soft">
            {locale === 'vi' ? 'English' : 'Tiếng Việt'}
          </button>
        </div>
      </nav>
      <LegalDocument id={id} />
    </main>
  );
};
