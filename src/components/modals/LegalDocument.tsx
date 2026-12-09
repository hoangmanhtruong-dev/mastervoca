'use client';

import React from 'react';
import { useLocale } from '@/i18n/LocaleProvider';
import { LEGAL } from '@/config/legal';
import { getLegalDoc, type LegalDocId } from '@/lib/core/legalContent';

/** Nội dung một văn bản pháp lý theo ngôn ngữ giao diện (dùng chung cho hộp thoại và trang /privacy, /terms) */
export const LegalDocument: React.FC<{ id: LegalDocId }> = ({ id }) => {
  const { locale, t } = useLocale();
  const doc = getLegalDoc(id, locale);

  return (
    <article className="text-sm leading-relaxed text-ink">
      <h2 className="text-xl font-extrabold">{doc.title}</h2>
      <p className="mt-1 text-xs text-muted">
        {t('Có hiệu lực từ')} {LEGAL.updated}
      </p>
      <p className="mt-3 text-muted">{doc.intro}</p>
      {doc.sections.map((s) => (
        <section key={s.heading} className="mt-5">
          <h3 className="text-sm font-bold">{s.heading}</h3>
          <div className="mt-1.5 space-y-1.5 text-muted">
            {s.body.map((line) =>
              line.startsWith('- ') ? (
                <p key={line} className="flex gap-2 pl-1">
                  <span aria-hidden>•</span>
                  <span>{line.slice(2)}</span>
                </p>
              ) : (
                <p key={line}>{line}</p>
              )
            )}
          </div>
        </section>
      ))}
    </article>
  );
};
