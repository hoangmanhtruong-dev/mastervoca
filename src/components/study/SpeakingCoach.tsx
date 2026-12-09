'use client';

import React, { useRef, useState } from 'react';
import { Mic, Star } from 'lucide-react';
import {
  isSpeechRecognitionSupported,
  scorePronunciation,
  type PronunciationResult,
} from '@/lib/learning/pronunciation';

type Props = {
  word: string;
  lang?: string;
  onSlowSpeak?: () => void;
  compact?: boolean;
};

type RecAlt = { transcript: string };
type RecResult = { length: number; [i: number]: RecAlt };
type RecEvent = { results: { [i: number]: RecResult; length: number } };
type Rec = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: RecEvent) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

const UNSUPPORTED = 'Trình duyệt chưa hỗ trợ mic chấm phát âm (dùng Chrome/Edge).';

export function SpeakingCoach({ word, lang = 'en-US', onSlowSpeak, compact }: Props) {
  const [listening, setListening] = useState(false);
  const [result, setResult] = useState<PronunciationResult | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const recRef = useRef<Rec | null>(null);

  const start = () => {
    setResult(null);
    if (!isSpeechRecognitionSupported()) {
      setNotice(UNSUPPORTED);
      return;
    }
    setNotice(null);
    const w = window as unknown as Record<string, new () => Rec>;
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    try {
      const rec = new Ctor();
      rec.lang = lang || 'en-US';
      rec.interimResults = false;
      rec.maxAlternatives = 3;
      rec.onresult = (e) => {
        const res = e.results[0];
        let best: PronunciationResult | null = null;
        for (let i = 0; res && i < res.length; i++) {
          const r = scorePronunciation(word, res[i].transcript);
          if (!best || r.score > best.score) best = r;
        }
        setResult(best ?? scorePronunciation(word, ''));
      };
      rec.onerror = () => {
        setListening(false);
        setNotice(UNSUPPORTED);
      };
      rec.onend = () => setListening(false);
      recRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
      setNotice(UNSUPPORTED);
    }
  };

  return (
    <div className="flex flex-col items-center gap-2" data-testid="speaking-coach">
      <button
        type="button"
        data-testid="speaking-coach-btn"
        onClick={start}
        disabled={listening}
        aria-label="Tập đọc"
        className={`inline-flex items-center justify-center gap-2 rounded-full border border-rose-300 bg-rose-100 font-extrabold text-rose-900 shadow-sm transition active:scale-95 dark:border-rose-400/40 dark:bg-rose-500/20 dark:text-rose-200 ${
          compact ? 'h-10 px-4 text-[13px]' : 'h-12 px-5 text-[15px]'
        } ${listening ? 'animate-pulse' : 'hover:brightness-105'}`}
      >
        <Mic aria-hidden className="h-4 w-4" />
        <span>{listening ? 'Đang nghe...' : 'Tập đọc'}</span>
      </button>
      {notice && (
        <p role="status" className="text-[12px] font-semibold text-amber-700 dark:text-amber-300">
          {notice}
        </p>
      )}
      {result && (
        <div
          data-testid="speaking-coach-result"
          className="flex flex-col items-center gap-1 rounded-2xl border border-black/10 bg-white/90 px-4 py-2 text-ink shadow-sm dark:bg-white/10"
        >
          <div className="flex gap-0.5" aria-label={`${result.stars} sao`}>
            {[1, 2, 3].map((n) => (
              <Star
                key={n}
                aria-hidden
                className={`h-5 w-5 ${
                  n <= result.stars ? 'fill-amber-400 text-amber-500' : 'text-slate-300'
                }`}
              />
            ))}
          </div>
          <p className="text-[12px] text-muted">
            Nghe được: <b>{result.heard || '—'}</b>
          </p>
          <p className="text-[13px] font-bold">{result.feedback}</p>
          {result.stars < 3 && onSlowSpeak && (
            <button
              type="button"
              onClick={onSlowSpeak}
              className="rounded-full bg-amber-100 px-3 py-1 text-[12px] font-bold text-amber-900"
            >
              🐢 Nghe chậm
            </button>
          )}
        </div>
      )}
    </div>
  );
}
