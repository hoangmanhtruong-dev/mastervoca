'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Volume2, X } from 'lucide-react';
import { soundService } from '@/services/soundService';
import { useDialog } from '@/hooks/useDialog';
import { PHONICS_DECKS, blendPhonemes } from '@/lib/learning/phonics';

export interface PhonicsStudioProps {
  onClose: () => void;
}

export const PhonicsStudio: React.FC<PhonicsStudioProps> = ({ onClose }) => {
  const [deckIdx, setDeckIdx] = useState(0);
  const [wordIdx, setWordIdx] = useState(0);
  const [active, setActive] = useState<number | null>(null);
  const timers = useRef<number[]>([]);
  const dialogRef = useDialog<HTMLDivElement>(onClose);

  const deck = PHONICS_DECKS[deckIdx];
  const word = deck.words[wordIdx];

  const clearTimers = () => {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
  };

  useEffect(() => clearTimers, []);

  const reset = () => {
    clearTimers();
    setActive(null);
  };

  const blend = () => {
    reset();
    word.phonemes.forEach((p, i) => {
      timers.current.push(
        window.setTimeout(() => {
          setActive(i);
          soundService.speakWord(p, undefined, 0.6);
        }, i * 650)
      );
    });
    timers.current.push(
      window.setTimeout(() => {
        setActive(null);
        soundService.speakWord(blendPhonemes(word.phonemes), undefined, 0.8);
      }, word.phonemes.length * 650)
    );
  };

  const selectDeck = (i: number) => {
    reset();
    setDeckIdx(i);
    setWordIdx(0);
  };
  const go = (d: number) => {
    reset();
    setWordIdx((i) => (i + d + deck.words.length) % deck.words.length);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/60 p-3 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Ghép vần Phonics"
        tabIndex={-1}
        className="my-auto w-full max-w-lg rounded-2xl border border-line bg-surface p-5 text-ink shadow-2xl outline-none"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold">Ghép vần Phonics</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-line bg-soft"
          >
            <X aria-hidden className="h-4 w-4" />
          </button>
        </div>

        <div role="tablist" className="mt-3 flex flex-wrap gap-1.5">
          {PHONICS_DECKS.map((d, i) => (
            <button
              key={d.id}
              type="button"
              role="tab"
              aria-selected={i === deckIdx}
              onClick={() => selectDeck(i)}
              className={`rounded-full border px-3 py-1 text-[12px] font-bold transition ${
                i === deckIdx
                  ? 'border-[#2B5CFF] bg-[#2B5CFF] text-white'
                  : 'border-line bg-soft text-ink hover:brightness-105'
              }`}
            >
              {d.title}
            </button>
          ))}
        </div>
        <p className="mt-2 text-[12px] text-muted">{deck.subtitle}</p>

        <div className="mt-4 rounded-2xl border border-line bg-soft p-4 text-center">
          <div aria-hidden className="text-6xl">
            {word.emoji}
          </div>
          <p className="mt-1 text-[13px] text-muted">{word.meaningVi}</p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            {word.phonemes.map((p, i) => (
              <button
                key={`${word.id}-${i}`}
                type="button"
                data-testid="phoneme-tile"
                data-active={active === i}
                onClick={() => soundService.speakWord(p, undefined, 0.6)}
                className={`min-w-[3.5rem] rounded-2xl border px-4 py-3 text-3xl font-extrabold transition ${
                  active === i
                    ? 'scale-110 border-[#2B5CFF] bg-[#2B5CFF] text-white'
                    : 'border-line bg-surface text-ink hover:brightness-105'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={blend}
            className="mt-4 inline-flex items-center gap-2 rounded-2xl border border-[#1C41C7] bg-[#2B5CFF] px-5 py-2.5 text-[14px] font-extrabold text-white transition hover:brightness-110"
          >
            <Volume2 aria-hidden className="h-4 w-4" />
            Ghép vần → {word.word}
          </button>
        </div>

        <div className="mt-4 flex items-center justify-between">
          <button
            type="button"
            onClick={() => go(-1)}
            aria-label="Từ trước"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-line bg-soft"
          >
            <ChevronLeft aria-hidden className="h-5 w-5" />
          </button>
          <span className="text-[13px] font-bold text-muted">
            {wordIdx + 1} / {deck.words.length}
          </span>
          <button
            type="button"
            onClick={() => go(1)}
            aria-label="Từ sau"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-line bg-soft"
          >
            <ChevronRight aria-hidden className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
};
