'use client';

import React from 'react';
import { useLocale } from '@/i18n/LocaleProvider';
import { RotateCcw, Home } from 'lucide-react';

/** Màn kết quả: luôn có ít nhất 1 sao, không có "thua" */
export const KidsResult: React.FC<{ stars: number; onAgain: () => void; onBack: () => void }> = ({ stars, onAgain, onBack }) => {
  const { t } = useLocale();
  return (
    <div data-testid="kids-result" className="flex flex-1 flex-col items-center justify-center gap-6 px-4 text-center">
      <div className="text-7xl" aria-hidden>
        🎉
      </div>
      <div role="img" aria-label={t('{n} sao', { n: stars })} className="flex gap-3 text-6xl">
        {[1, 2, 3].map((n) => (
          <span key={n} className={n <= stars ? 'animate-bounce' : 'opacity-25 grayscale'} style={{ animationDelay: `${n * 120}ms` }}>
            ⭐
          </span>
        ))}
      </div>
      <p className="text-3xl font-black text-slate-800">{t('Giỏi quá!')}</p>
      <div className="flex gap-4">
        <button onClick={onAgain} className="flex h-16 items-center gap-2 rounded-3xl bg-amber-400 px-7 text-xl font-extrabold text-slate-900 shadow-lg transition active:scale-95">
          <RotateCcw className="h-6 w-6" aria-hidden />
          {t('Chơi lại')}
        </button>
        <button onClick={onBack} className="flex h-16 items-center gap-2 rounded-3xl bg-white px-7 text-xl font-extrabold text-slate-700 shadow-lg ring-2 ring-slate-200 transition active:scale-95">
          <Home className="h-6 w-6" aria-hidden />
          {t('Về chủ đề')}
        </button>
      </div>
    </div>
  );
};
