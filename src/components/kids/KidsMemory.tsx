'use client';

import React, { useEffect, useRef, useState } from 'react';
import { soundService } from '@/services/soundService';
import { useLocale } from '@/i18n/LocaleProvider';
import type { KidsTopic } from '@/data/kidsData';
import { buildMemoryDeck, memoryStars, MEMORY_PAIRS } from '@/lib/learning/kids';
import { KidsPicture } from './KidsPicture';
import { speakKids } from './KidsCards';

const MISMATCH_DELAY = 900;
const MATCH_DELAY = 500;

/** Lật hình: tìm các cặp hình giống nhau; mỗi thẻ lật lên sẽ được đọc to */
export const KidsMemory: React.FC<{ topic: KidsTopic; onDone: (stars: number) => void }> = ({ topic, onDone }) => {
  const { t } = useLocale();
  const [deck] = useState(() => buildMemoryDeck(topic));
  const [flipped, setFlipped] = useState<string[]>([]);
  const [matched, setMatched] = useState<string[]>([]);
  const [moves, setMoves] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    []
  );

  const flip = (uid: string) => {
    if (flipped.length >= 2 || flipped.includes(uid)) return;
    const card = deck.find((c) => c.uid === uid)!;
    if (matched.includes(card.word.id)) return;
    speakKids(card.word.word);
    const nextFlipped = [...flipped, uid];
    setFlipped(nextFlipped);
    if (nextFlipped.length < 2) return;

    const nextMoves = moves + 1;
    setMoves(nextMoves);
    const a = deck.find((c) => c.uid === nextFlipped[0])!;
    if (a.word.id === card.word.id) {
      const nextMatched = [...matched, card.word.id];
      timer.current = setTimeout(() => {
        soundService.playHitSound(0);
        setMatched(nextMatched);
        setFlipped([]);
        if (nextMatched.length >= MEMORY_PAIRS) timer.current = setTimeout(() => onDone(memoryStars(nextMoves)), MATCH_DELAY);
      }, MATCH_DELAY);
    } else {
      timer.current = setTimeout(() => setFlipped([]), MISMATCH_DELAY);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col items-center px-4 pb-6">
      <p className="mb-3 text-lg font-bold text-slate-500">{t('Lật các thẻ để tìm hai hình giống nhau')}</p>
      <div className="grid min-h-0 w-full max-w-3xl flex-1 grid-cols-4 content-center gap-3">
        {deck.map((c) => {
          const up = flipped.includes(c.uid) || matched.includes(c.word.id);
          return (
            <button
              key={c.uid}
              data-testid="kids-memory-card"
              data-up={up}
              onClick={() => flip(c.uid)}
              aria-label={up ? c.word.word : t('Thẻ úp')}
              className={`aspect-square w-full rounded-3xl p-2 shadow-lg ring-4 transition active:scale-95 ${up ? 'bg-white ring-sky-300' : 'bg-gradient-to-br from-sky-400 to-indigo-500 ring-white'} ${matched.includes(c.word.id) ? 'ring-emerald-400' : ''}`}
            >
              {up ? <KidsPicture word={c.word} /> : <span className="text-5xl text-white/90" aria-hidden>❔</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
};
