'use client';

import React, { useEffect, useState } from 'react';
import { soundService } from '@/services/soundService';
import { useLocale } from '@/i18n/LocaleProvider';
import type { KidsTopic } from '@/data/kidsData';
import { cardsStars } from '@/lib/learning/kids';
import { KidsPicture } from './KidsPicture';
import { ChevronLeft, ChevronRight, Volume2 } from 'lucide-react';

export const speakKids = (word: string) => soundService.speakWord(word, 'en-US', 0.75);

/** Xem & nghe: từng hình lớn, tự đọc to khi hiện, chạm vào hình để nghe lại */
export const KidsCards: React.FC<{ topic: KidsTopic; onDone: (stars: number) => void }> = ({ topic, onDone }) => {
  const { t, locale } = useLocale();
  const [i, setI] = useState(0);
  const word = topic.words[i];
  const last = i === topic.words.length - 1;

  useEffect(() => {
    speakKids(topic.words[i].word);
  }, [topic, i]);

  const next = () => (last ? onDone(cardsStars()) : setI(i + 1));
  const prev = () => setI(Math.max(0, i - 1));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        if (i === topic.words.length - 1) onDone(cardsStars());
        else setI(i + 1);
      } else if (e.key === 'ArrowLeft') setI(Math.max(0, i - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [i, topic, onDone]);

  return (
    <div className="flex min-h-0 flex-1 flex-col items-center px-4 pb-6">
      <div className="mb-3 flex gap-1.5" aria-hidden>
        {topic.words.map((w, n) => (
          <span key={w.id} className={`h-2.5 rounded-full transition-all ${n === i ? 'w-8 bg-amber-400' : n < i ? 'w-2.5 bg-sky-400' : 'w-2.5 bg-slate-300'}`} />
        ))}
      </div>

      <div className="flex min-h-0 w-full flex-1 items-center justify-center" style={{ containerType: 'size' }}>
        <button
          data-testid="kids-card"
          onClick={() => speakKids(word.word)}
          aria-label={`${t('Nghe lại')}: ${word.word}`}
          style={{ width: 'min(100cqw, 100cqh, 34rem)', height: 'min(100cqw, 100cqh, 34rem)' }}
          className="relative rounded-[2.5rem] bg-white p-6 shadow-xl ring-4 ring-sky-200 transition active:scale-[0.98]"
        >
          <KidsPicture word={word} />
          <span className="absolute bottom-4 right-4 flex h-14 w-14 items-center justify-center rounded-full bg-sky-500 text-white shadow-lg" aria-hidden>
            <Volume2 className="h-7 w-7" />
          </span>
        </button>
      </div>

      <p data-testid="kids-word" className="mt-4 text-6xl font-black tracking-wide text-slate-800 sm:text-7xl">
        {word.word}
      </p>
      {locale === 'vi' && <p className="mt-1 text-lg font-semibold text-slate-500">{word.vi}</p>}

      <div className="mt-4 flex items-center gap-6">
        <button onClick={prev} disabled={i === 0} aria-label={t('Từ trước')} className="flex h-20 w-20 items-center justify-center rounded-full bg-white text-slate-700 shadow-lg ring-2 ring-slate-200 transition active:scale-95 disabled:opacity-30">
          <ChevronLeft className="h-10 w-10" />
        </button>
        <button onClick={next} aria-label={last ? t('Xong') : t('Từ tiếp theo')} className="flex h-24 w-24 items-center justify-center rounded-full bg-amber-400 text-slate-900 shadow-xl transition active:scale-95">
          {last ? <span className="text-4xl">🎉</span> : <ChevronRight className="h-12 w-12" />}
        </button>
      </div>
    </div>
  );
};
