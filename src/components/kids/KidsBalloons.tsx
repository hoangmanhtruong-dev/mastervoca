'use client';

import React, { useEffect, useRef, useState } from 'react';
import { soundService } from '@/services/soundService';
import { useLocale } from '@/i18n/LocaleProvider';
import type { KidsTopic } from '@/data/kidsData';
import { buildListenRounds, listenStars } from '@/lib/learning/kids';
import { KidsPicture } from './KidsPicture';
import { speakKids } from './KidsCards';
import { Volume2 } from 'lucide-react';
import './kids.css';

const NEXT_DELAY = 1100;
const BALLOON_COLORS = ['#FF6B6B', '#FFB020', '#4DABF7', '#51CF66', '#B197FC'];

interface KidsBalloonsProps {
  topic: KidsTopic;
  /** Từ bé hay sai, được hỏi trước */
  focusIds?: string[];
  onAnswer?: (wordId: string, correct: boolean) => void;
  onDone: (stars: number) => void;
}

/** Bóng bay: bé nghe một từ rồi chạm vào quả bóng có hình đúng để làm bóng nổ. Chạm nhầm bóng chỉ lắc lư, không bị trừ gì. */
export const KidsBalloons: React.FC<KidsBalloonsProps> = ({ topic, focusIds = [], onAnswer, onDone }) => {
  const { t } = useLocale();
  const [rounds] = useState(() => buildListenRounds(topic, Math.random, undefined, focusIds));
  const [idx, setIdx] = useState(0);
  const [wrong, setWrong] = useState<string[]>([]);
  const [popped, setPopped] = useState<string | null>(null);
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
    if (popped || wrong.includes(id)) return;
    if (id === round.target.id) {
      soundService.playHitSound(0);
      setPopped(id);
      const clean = wrong.length === 0;
      if (clean) onAnswer?.(id, true);
      const gained = firstTry + (clean ? 1 : 0);
      setFirstTry(gained);
      timer.current = setTimeout(() => {
        if (idx + 1 >= rounds.length) onDone(listenStars(gained, rounds.length));
        else {
          setIdx(idx + 1);
          setWrong([]);
          setPopped(null);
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
    <div className="flex min-h-0 flex-1 flex-col items-center px-4 pb-4">
      <div className="mb-2 flex gap-1.5" aria-hidden>
        {rounds.map((_, n) => (
          <span key={n} className={`h-2.5 rounded-full transition-all ${n === idx ? 'w-8 bg-[#FF7A93]' : n < idx ? 'w-2.5 bg-sky-400' : 'w-2.5 bg-slate-300'}`} />
        ))}
      </div>
      <button onClick={() => speakKids(round.target.word)} aria-label={t('Nghe lại')} className="flex h-20 w-20 items-center justify-center rounded-full bg-[#F03E83] text-white shadow-xl transition active:scale-95">
        <Volume2 className="h-10 w-10" />
      </button>
      <p className="mt-2 text-lg font-bold text-slate-500">{t('Bé nghe rồi chạm vào quả bóng có hình đúng')}</p>

      <div key={idx} className="kb-sky relative mt-3 grid min-h-0 w-full max-w-4xl flex-1 grid-cols-3 items-end gap-4">
        {round.choices.map((c, i) => {
          const isPopped = popped === c.id;
          const isWrong = wrong.includes(c.id);
          const color = BALLOON_COLORS[(idx + i) % BALLOON_COLORS.length];
          return (
            <button
              key={c.id}
              data-testid="kids-balloon"
              onClick={() => pick(c.id)}
              aria-label={c.word}
              className={`kb-balloon relative flex flex-col items-center ${isPopped ? 'kb-pop' : isWrong ? 'kb-wobble' : ''}`}
              style={{ animationDelay: `${i * 0.35}s`, ['--kb-color' as string]: color }}
            >
              <span className="kb-body flex aspect-[4/5] w-full max-w-[220px] items-center justify-center p-[9%]">
                <span className="flex h-full w-full items-center justify-center rounded-full bg-white/90 p-[5%] shadow-inner">
                  <KidsPicture word={c} />
                </span>
              </span>
              <span className="kb-knot" aria-hidden />
              <span className="kb-string" aria-hidden />
              {isPopped && <span className="kb-burst" aria-hidden />}
            </button>
          );
        })}
      </div>
    </div>
  );
};
