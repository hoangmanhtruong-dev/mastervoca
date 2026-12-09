'use client';

import React, { useEffect, useRef, useState } from 'react';
import { soundService } from '@/services/soundService';
import { useLocale } from '@/i18n/LocaleProvider';
import type { KidsTopic } from '@/data/kidsData';
import { buildListenRounds, listenStars } from '@/lib/learning/kids';
import { KidsPicture } from './KidsPicture';
import { speakKids } from './KidsCards';
import { Volume2 } from 'lucide-react';

const NEXT_DELAY = 1000;

/** Nghe & chọn: bé nghe một từ rồi chạm vào hình đúng. Chọn sai chỉ rung nhẹ và đọc lại, không bị trừ gì. */
export const KidsListen: React.FC<{
  topic: KidsTopic;
  /** Từ bé hay sai, được hỏi trước */
  focusIds?: string[];
  onAnswer?: (wordId: string, correct: boolean) => void;
  onDone: (stars: number) => void;
}> = ({ topic, focusIds = [], onAnswer, onDone }) => {
  const { t } = useLocale();
  const [rounds] = useState(() => buildListenRounds(topic, Math.random, undefined, focusIds));
  const [idx, setIdx] = useState(0);
  const [wrong, setWrong] = useState<string[]>([]);
  const [right, setRight] = useState<string | null>(null);
  const [firstTry, setFirstTry] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const round = rounds[idx];

  useEffect(() => {
    speakKids(rounds[idx].target.word);
  }, [rounds, idx]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    []
  );

  const pick = (id: string) => {
    if (right || wrong.includes(id)) return;
    if (id === round.target.id) {
      soundService.playHitSound(0);
      setRight(id);
      if (wrong.length === 0) onAnswer?.(id, true);
      const gained = firstTry + (wrong.length === 0 ? 1 : 0);
      setFirstTry(gained);
      timer.current = setTimeout(() => {
        if (idx + 1 >= rounds.length) {
          onDone(listenStars(gained, rounds.length));
        } else {
          setIdx(idx + 1);
          setWrong([]);
          setRight(null);
        }
      }, NEXT_DELAY);
    } else {
      soundService.playErrorSound();
      if (wrong.length === 0) onAnswer?.(round.target.id, false);
      setWrong([...wrong, id]);
      speakKids(round.target.word);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col items-center px-4 pb-6">
      <div className="mb-3 flex gap-1.5" aria-hidden>
        {rounds.map((r, n) => (
          <span key={n} className={`h-2.5 rounded-full transition-all ${n === idx ? 'w-8 bg-amber-400' : n < idx ? 'w-2.5 bg-sky-400' : 'w-2.5 bg-slate-300'}`} />
        ))}
      </div>

      <button onClick={() => speakKids(round.target.word)} aria-label={t('Nghe lại')} className="flex h-24 w-24 items-center justify-center rounded-full bg-sky-500 text-white shadow-xl transition active:scale-95">
        <Volume2 className="h-12 w-12" />
      </button>
      <p className="mt-2 text-lg font-bold text-slate-500">{t('Bé nghe và chạm vào hình đúng nhé')}</p>

      <div className="mt-4 grid min-h-0 w-full max-w-4xl flex-1 grid-cols-3 gap-4">
        {round.choices.map((c) => {
          const isRight = right === c.id;
          const isWrong = wrong.includes(c.id);
          return (
            <button
              key={c.id}
              data-testid="kids-choice"
              onClick={() => pick(c.id)}
              aria-label={c.word}
              className={`relative aspect-square max-h-full min-h-0 self-center rounded-[2rem] bg-white p-4 shadow-lg ring-4 transition active:scale-95 ${
                isRight ? 'scale-105 ring-emerald-400' : isWrong ? 'animate-shake opacity-40 ring-rose-300' : 'ring-slate-200 hover:ring-sky-300'
              }`}
            >
              <KidsPicture word={c} />
              {isRight && (
                <span className="absolute -right-2 -top-2 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500 text-2xl text-white shadow-lg" aria-hidden>
                  ✓
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};
