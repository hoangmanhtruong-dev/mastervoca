'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { UserStats, VocabWord } from '@/types/vocab';
import { useLocale } from '@/i18n/LocaleProvider';
import { StorageService } from '@/services/storageService';
import { enterMiniWindow, exitMiniWindow, MINI_SIZE, resizeMiniWindow } from '@/services/desktopService';
import { DictionaryPalette } from '@/components/modals/DictionaryPalette';
import { buildMiniQuestion, type MiniQuestion } from '@/lib/learning/miniQuiz';
import { fadingWordIds, memorySnapshot } from '@/lib/learning/memory';
import { todayLocal } from '@/lib/dashboard/reportDate';
import { Brain, CircleHelp, Flame, Maximize2, Search, Timer } from 'lucide-react';

interface MiniWidgetProps {
  words: VocabWord[];
  stats: UserStats;
  isPro: boolean;
  onStatsUpdate: (s: UserStats) => void;
  /** Phóng to về cửa sổ chính */
  onExit: () => void;
  /** Mở thẳng tra từ với chữ này (phím tắt toàn cục) */
  initialQuery?: string;
}

type Mode = 'bar' | 'quiz' | 'search';
const INTERVALS = [30, 45, 60] as const;
type Interval = (typeof INTERVALS)[number];
const FREE_QUIZ_PER_DAY = 3;
const KEY_INTERVAL = 'mastervoca_mini_interval';
const KEY_COUNT = 'mastervoca_mini_count';

const readInterval = (): Interval => {
  try {
    const n = Number(localStorage.getItem(KEY_INTERVAL));
    return (INTERVALS as readonly number[]).includes(n) ? (n as Interval) : 45;
  } catch {
    return 45;
  }
};
const readCount = (today: string): number => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY_COUNT) ?? 'null') as { date: string; n: number } | null;
    return v && v.date === today ? v.n : 0;
  } catch {
    return 0;
  }
};
const bumpCount = (today: string): void => {
  try {
    localStorage.setItem(KEY_COUNT, JSON.stringify({ date: today, n: readCount(today) + 1 }));
  } catch {
    // bỏ qua
  }
};

/**
 * Widget "học ngầm": cửa sổ nhỏ luôn nổi ở góc màn hình. Là thanh dài (chuỗi ngày, tiến độ, số từ sắp quên),
 * định kỳ (30/45/60 phút, do người dùng chọn) mở ra một câu hỏi từ vựng, trả lời bằng phím 1-4 rồi tự thu lại.
 * Chỉ chạy khi người dùng tự bật; Free tối đa 3 câu tự bật mỗi ngày.
 */
export const MiniWidget: React.FC<MiniWidgetProps> = ({ words, stats, isPro, onStatsUpdate, onExit, initialQuery }) => {
  const { t, meaning } = useLocale();
  // Widget nổi không có thanh tiêu đề và không có đảo
  useEffect(() => {
    document.documentElement.dataset.mini = 'on';
    return () => {
      delete document.documentElement.dataset.mini;
    };
  }, []);
  const [mode, setMode] = useState<Mode>(initialQuery !== undefined ? 'search' : 'bar');
  // Chữ điền sẵn chỉ dùng cho lần mở tra từ đầu tiên
  const [seed, setSeed] = useState(initialQuery);
  const [minutes, setMinutes] = useState<Interval>(readInterval);
  const [question, setQuestion] = useState<MiniQuestion | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const statsRef = useRef(stats);
  useEffect(() => {
    statsRef.current = stats;
  });

  // Vào chế độ cửa sổ nhỏ; thoát thì trả cửa sổ về như cũ
  useEffect(() => {
    void enterMiniWindow(MINI_SIZE.bar);
    return () => {
      void exitMiniWindow();
    };
  }, []);

  useEffect(() => {
    void resizeMiniWindow(mode === 'bar' ? MINI_SIZE.bar : mode === 'quiz' ? MINI_SIZE.quiz : MINI_SIZE.search);
  }, [mode]);

  const ask = useCallback(
    (auto: boolean) => {
      const today = todayLocal();
      if (auto && !isPro && readCount(today) >= FREE_QUIZ_PER_DAY) return;
      const s = statsRef.current;
      const q = buildMiniQuestion(words, fadingWordIds(s.srs, today), s.completedWordIds, Math.random);
      if (!q) return;
      if (auto) bumpCount(today);
      setQuestion(q);
      setPicked(null);
      setMode('quiz');
    },
    [words, isPro]
  );

  // Hẹn giờ hỏi định kỳ (chỉ khi đang ở dạng thanh)
  useEffect(() => {
    if (mode !== 'bar') return;
    const id = setInterval(() => ask(true), minutes * 60_000);
    return () => clearInterval(id);
  }, [mode, minutes, ask]);

  const answer = useCallback(
    (i: number) => {
      if (!question || picked !== null) return;
      setPicked(i);
      onStatsUpdate(i === question.correctIndex ? StorageService.recordWordSuccess(question.word.id, 0) : StorageService.recordWordError(question.word.id));
      setTimeout(() => setMode('bar'), 1600);
    },
    [question, picked, onStatsUpdate]
  );

  useEffect(() => {
    if (mode !== 'quiz') return;
    const onKey = (e: KeyboardEvent) => {
      const n = Number(e.key);
      if (n >= 1 && n <= 4) answer(n - 1);
      else if (e.key === 'Escape') setMode('bar');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, answer]);

  const cycle = () => {
    const next = INTERVALS[(INTERVALS.indexOf(minutes) + 1) % INTERVALS.length];
    setMinutes(next);
    try {
      localStorage.setItem(KEY_INTERVAL, String(next));
    } catch {
      // bỏ qua
    }
  };

  const fading = memorySnapshot(stats.srs, todayLocal()).fading;
  const kills = stats.daily?.kills ?? 0;
  const goal = stats.daily?.goal ?? 20;
  const iconBtn = 'flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface transition hover:bg-soft active:scale-95';

  if (mode === 'search') {
    return <DictionaryPalette words={words} stats={stats} onStatsUpdate={onStatsUpdate} initialQuery={seed} onClose={() => { setSeed(undefined); setMode('bar'); }} />;
  }

  return (
    <div data-testid="mini-widget" data-mode={mode} className="fixed inset-0 z-[80] flex flex-col bg-bg px-3 py-2 text-ink">
      <div data-tauri-drag-region="" className="flex h-[60px] shrink-0 items-center gap-2">
        <span className="flex items-center gap-1 text-[15px] font-extrabold tabular-nums" aria-label={t('Chuỗi {n} ngày', { n: stats.streak })}>
          <Flame aria-hidden className="h-[18px] w-[18px] fill-[#FF9F0A] text-[#FFD60A]" />
          {stats.streak}
        </span>
        <span className="text-[13px] font-bold tabular-nums text-muted" aria-label={t('Mục tiêu hôm nay')}>
          {kills}/{goal}
        </span>
        {fading > 0 && (
          <span data-testid="mini-fading" className="flex items-center gap-1 rounded-full bg-[#FF9F0A]/20 px-2 py-1 text-[12px] font-bold text-[#B36B00]">
            <Brain aria-hidden className="h-3.5 w-3.5" />
            {fading}
          </span>
        )}
        <span data-tauri-drag-region="" className="h-full flex-1" />
        <button type="button" data-testid="mini-interval" onClick={cycle} title={t('Chu kỳ hỏi: {n} phút', { n: minutes })} aria-label={t('Chu kỳ hỏi: {n} phút', { n: minutes })} className={`${iconBtn} w-auto gap-1 px-2.5 text-[12px] font-bold`}>
          <Timer aria-hidden className="h-3.5 w-3.5" />
          {minutes}m
        </button>
        <button type="button" data-testid="mini-ask" onClick={() => ask(false)} aria-label={t('Hỏi một câu ngay')} title={t('Hỏi một câu ngay')} className={iconBtn}>
          <CircleHelp aria-hidden className="h-4 w-4" />
        </button>
        <button type="button" data-testid="mini-search" onClick={() => setMode('search')} aria-label={t('Tra từ nhanh')} title={t('Tra từ nhanh')} className={iconBtn}>
          <Search aria-hidden className="h-4 w-4" />
        </button>
        <button type="button" data-testid="mini-exit" onClick={onExit} aria-label={t('Phóng to')} title={t('Phóng to')} className={iconBtn}>
          <Maximize2 aria-hidden className="h-4 w-4" />
        </button>
      </div>

      {mode === 'quiz' && question && (
        <div className="mt-1 min-h-0 flex-1 overflow-y-auto">
          <p className="text-[12px] font-bold uppercase tracking-wider text-muted">{t('Từ nào có nghĩa này?')}</p>
          <p data-testid="mini-prompt" className="mt-1 text-[17px] font-extrabold leading-snug">
            {meaning(question.word)}
          </p>
          <ul className="mt-3 grid grid-cols-2 gap-2">
            {question.options.map((o, i) => {
              const correct = picked !== null && i === question.correctIndex;
              const wrong = picked === i && i !== question.correctIndex;
              return (
                <li key={o}>
                  <button
                    type="button"
                    data-testid={`mini-opt-${i}`}
                    onClick={() => answer(i)}
                    disabled={picked !== null}
                    className={`flex h-11 w-full items-center gap-2 rounded-[14px] px-3 text-left text-[14px] font-bold transition active:scale-[0.98] ${correct ? 'bg-[#30D158] text-black' : wrong ? 'bg-[#FF453A] text-white' : 'bg-surface hover:bg-soft'}`}
                  >
                    <span aria-hidden className="text-[11px] font-extrabold opacity-60">
                      {i + 1}
                    </span>
                    <span className="truncate">{o}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
};
