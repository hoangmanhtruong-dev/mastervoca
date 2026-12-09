'use client';

import React, { useState } from 'react';
import { useDialog } from '@/hooks/useDialog';
import { useLocale } from '@/i18n/LocaleProvider';
import { buildParentQuestion } from '@/lib/learning/kids';
import { X } from 'lucide-react';

/** Cổng phụ huynh: chỉ người lớn giải được phép cộng mới thoát khỏi chế độ Bé học */
export const ParentGate: React.FC<{ onPass: () => void; onClose: () => void }> = ({ onPass, onClose }) => {
  const { t } = useLocale();
  const dialogRef = useDialog(onClose);
  const [q, setQ] = useState(() => buildParentQuestion());
  const [wrong, setWrong] = useState(false);

  const pick = (n: number) => {
    if (n === q.answer) {
      onPass();
      return;
    }
    setWrong(true);
    setQ(buildParentQuestion());
  };

  return (
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={t('Dành cho phụ huynh')} tabIndex={-1} className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4 outline-none backdrop-blur-sm">
      <div className="relative w-full max-w-sm rounded-3xl bg-white p-6 text-center text-slate-800 shadow-2xl">
        <button onClick={onClose} aria-label={t('Đóng')} className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100">
          <X className="h-5 w-5" />
        </button>
        <h2 className="text-lg font-extrabold">{t('Dành cho phụ huynh')}</h2>
        <p className="mt-1 text-sm text-slate-500">{t('Giải phép tính để vào góc phụ huynh.')}</p>
        <p data-testid="parent-question" className="my-5 text-4xl font-black tracking-wide">
          {q.question} = ?
        </p>
        <div className="flex justify-center gap-3">
          {q.choices.map((n) => (
            <button key={n} onClick={() => pick(n)} className="h-14 w-16 rounded-2xl bg-sky-100 text-2xl font-extrabold text-sky-900 transition hover:bg-sky-200 active:scale-95">
              {n}
            </button>
          ))}
        </div>
        {wrong && (
          <p role="status" className="mt-4 text-sm font-semibold text-rose-600">
            {t('Chưa đúng, thử phép tính mới nhé.')}
          </p>
        )}
      </div>
    </div>
  );
};
