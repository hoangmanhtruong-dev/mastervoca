'use client';

import React, { useState } from 'react';
import { useDialog } from '@/hooks/useDialog';
import { useLocale } from '@/i18n/LocaleProvider';
import { LegalDocument } from '@/components/modals/LegalDocument';
import type { LegalDocId } from '@/lib/core/legalContent';
import { X } from 'lucide-react';

/** Hộp thoại xem Chính sách quyền riêng tư / Điều khoản; mở từ Cài đặt và Tài khoản */
export const LegalModal: React.FC<{ initial?: LegalDocId; onClose: () => void }> = ({ initial = 'privacy', onClose }) => {
  const { t } = useLocale();
  const dialogRef = useDialog(onClose);
  const [doc, setDoc] = useState<LegalDocId>(initial);

  const tab = (id: LegalDocId, label: string) => (
    <button
      key={id}
      onClick={() => setDoc(id)}
      aria-pressed={doc === id}
      className={`h-8 rounded-lg px-3 text-xs font-bold transition ${doc === id ? 'bg-surface text-brand shadow-sm' : 'text-muted hover:text-ink'}`}
    >
      {label}
    </button>
  );

  return (
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={t('Quyền riêng tư & Điều khoản')} tabIndex={-1} className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 outline-none backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-xl flex-col rounded-3xl border border-line bg-surface shadow-card">
        <div className="flex items-center justify-between gap-3 border-b border-line p-4">
          <div role="group" aria-label={t('Chọn văn bản')} className="flex rounded-xl bg-soft p-1">
            {tab('privacy', t('Quyền riêng tư'))}
            {tab('terms', t('Điều khoản'))}
            {tab('credits', t('Nguồn dữ liệu'))}
          </div>
          <button onClick={onClose} aria-label={t('Đóng')} className="flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:bg-soft hover:text-ink">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="overflow-y-auto p-5 sm:p-6">
          <LegalDocument id={doc} />
        </div>
      </div>
    </div>
  );
};
