'use client';

import React, { useEffect, useRef, useState } from 'react';
import { KIDS_TOPICS } from '@/data/kidsData';
import { StorageService } from '@/services/storageService';
import { useLocale } from '@/i18n/LocaleProvider';
import { findKidsTopic, kidsLimitReached, kidsPracticeIds, kidsTopicProgress, kidsTotalStars, type KidsActivity } from '@/lib/learning/kids';
import type { UserStats } from '@/types/vocab';
import { KidsCards } from './KidsCards';
import { KidsListen } from './KidsListen';
import { KidsMemory } from './KidsMemory';
import { KidsBalloons } from './KidsBalloons';
import { ParentPanel } from './ParentPanel';
import { KidsResult } from './KidsResult';
import { ParentGate } from './ParentGate';
import { ArrowLeft, Lock } from 'lucide-react';

interface KidsModeProps {
  stats: UserStats;
  onStatsUpdate: (stats: UserStats) => void;
  onExit: () => void;
}

const ACTIVITY_META: Record<KidsActivity, { emoji: string; labelKey: string; hintKey: string; badgeBg: string; borderAccent: string }> = {
  cards: {
    emoji: '👀',
    labelKey: 'Xem & nghe',
    hintKey: 'Xem hình và nghe phát âm từng từ',
    badgeBg: 'bg-sky-500/15 dark:bg-sky-400/15',
    borderAccent: 'hover:border-sky-400/60 dark:hover:border-sky-400/40',
  },
  listen: {
    emoji: '👂',
    labelKey: 'Nghe & chọn',
    hintKey: 'Chọn hình đúng với từ bé vừa nghe',
    badgeBg: 'bg-amber-500/15 dark:bg-amber-400/15',
    borderAccent: 'hover:border-amber-400/60 dark:hover:border-amber-400/40',
  },
  memory: {
    emoji: '🃏',
    labelKey: 'Lật hình',
    hintKey: 'Lật các thẻ để tìm hai hình giống nhau',
    badgeBg: 'bg-emerald-500/15 dark:bg-emerald-400/15',
    borderAccent: 'hover:border-emerald-400/60 dark:hover:border-emerald-400/40',
  },
  balloons: {
    emoji: '🎈',
    labelKey: 'Bóng bay',
    hintKey: 'Nghe rồi chạm quả bóng có hình đúng',
    badgeBg: 'bg-rose-500/15 dark:bg-rose-400/15',
    borderAccent: 'hover:border-rose-400/60 dark:hover:border-rose-400/40',
  },
};
const TILE_TINTS = [
  'bg-rose-50 border-rose-200/80 dark:bg-[#1E1E26] dark:border-rose-400/25',
  'bg-amber-50 border-amber-200/80 dark:bg-[#1E1E26] dark:border-amber-400/25',
  'bg-emerald-50 border-emerald-200/80 dark:bg-[#1E1E26] dark:border-emerald-400/25',
  'bg-sky-50 border-sky-200/80 dark:bg-[#1E1E26] dark:border-sky-400/25',
  'bg-violet-50 border-violet-200/80 dark:bg-[#1E1E26] dark:border-violet-400/25',
  'bg-orange-50 border-orange-200/80 dark:bg-[#1E1E26] dark:border-orange-400/25',
  'bg-teal-50 border-teal-200/80 dark:bg-[#1E1E26] dark:border-teal-400/25',
  'bg-pink-50 border-pink-200/80 dark:bg-[#1E1E26] dark:border-pink-400/25',
];

const Stars: React.FC<{ n: number; max?: number; className?: string }> = ({ n, max = 3, className = 'text-lg' }) => (
  <span aria-hidden className={`inline-flex gap-0.5 ${className}`}>
    {Array.from({ length: max }, (_, i) => (
      <span key={i} className={i < n ? '' : 'opacity-25 grayscale'}>
        ⭐
      </span>
    ))}
  </span>
);

/** Chế độ Bé học (3-6 tuổi): toàn màn hình, chỉ chạm và nghe; không tài khoản, không bảng xếp hạng, không mua hàng */
export const KidsMode: React.FC<KidsModeProps> = ({ stats, onStatsUpdate, onExit }) => {
  const { t, locale } = useLocale();
  const [topicId, setTopicId] = useState<string | null>(null);
  const [activity, setActivity] = useState<KidsActivity | null>(null);
  const [result, setResult] = useState<number | null>(null);
  const [run, setRun] = useState(0);
  const [gate, setGate] = useState(false);
  const [panel, setPanel] = useState(false);
  const today = StorageService.getToday();
  const limitReached = kidsLimitReached(stats, today);

  // Đếm phút chơi (chỉ khi cửa sổ đang hiển thị) để phụ huynh xem và giới hạn
  const onStatsUpdateRef = useRef(onStatsUpdate);
  useEffect(() => {
    onStatsUpdateRef.current = onStatsUpdate;
  });
  useEffect(() => {
    const id = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      onStatsUpdateRef.current(StorageService.addKidsMinutes(1));
    }, 60_000);
    return () => clearInterval(id);
  }, []);

  const recordAnswer = (wordId: string, correct: boolean) => onStatsUpdate(StorageService.recordKidsAnswer(wordId, correct));

  const topic = topicId ? findKidsTopic(topicId) : undefined;
  const title = (tp: { titleVi: string; titleEn: string }) => (locale === 'en' ? tp.titleEn : tp.titleVi);

  const back = () => {
    if (activity) {
      setActivity(null);
      setResult(null);
    } else setTopicId(null);
  };

  const finish = (a: KidsActivity, stars: number) => {
    if (!topic) return;
    onStatsUpdate(StorageService.recordKidsStars(topic.id, a, stars));
    setResult(stars);
  };

  const again = () => {
    setResult(null);
    setRun((n) => n + 1);
  };

  const renderActivity = () => {
    if (!topic || !activity) return null;
    if (result !== null) return <KidsResult stars={result} onAgain={again} onBack={back} />;
    const k = `${activity}-${run}`;
    const done = (s: number) => finish(activity, s);
    const focus = kidsPracticeIds(stats, topic);
    if (activity === 'cards') return <KidsCards key={k} topic={topic} onDone={done} />;
    if (activity === 'listen') return <KidsListen key={k} topic={topic} focusIds={focus} onAnswer={recordAnswer} onDone={done} />;
    if (activity === 'balloons') return <KidsBalloons key={k} topic={topic} focusIds={focus} onAnswer={recordAnswer} onDone={done} />;
    return <KidsMemory key={k} topic={topic} onDone={done} />;
  };

  return (
    <div data-testid="kids-mode" className="flex h-dvh flex-col overflow-hidden bg-[#FFFBF2] text-slate-900 dark:bg-[#14141A] dark:text-slate-100">
      <header className="flex shrink-0 items-center gap-3 border-b border-black/5 bg-white/80 px-4 py-2.5 backdrop-blur-md dark:border-white/10 dark:bg-[#1E1E26]/90">
        {topic ? (
          <button onClick={back} aria-label={t('Quay lại')} className="flex h-12 w-12 items-center justify-center rounded-full border border-black/10 bg-white text-slate-800 shadow-sm transition hover:bg-slate-50 active:scale-95 dark:border-white/10 dark:bg-[#2A2A36] dark:text-slate-100 dark:hover:bg-[#343442]">
            <ArrowLeft className="h-6 w-6" />
          </button>
        ) : (
          <span className="text-3xl" aria-hidden>
            🧒
          </span>
        )}
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-black sm:text-2xl">{topic ? `${topic.emoji} ${title(topic)}` : t('Bé học')}</h1>
          {!topic && <p className="truncate text-xs font-semibold text-slate-500 dark:text-slate-400">{t('Bé 3-6 tuổi · chạm và nghe, không cần đọc hay gõ phím')}</p>}
        </div>
        <span data-testid="kids-total-stars" className="flex items-center gap-1 rounded-full border border-black/5 bg-white px-3 py-1.5 text-base font-extrabold text-slate-900 shadow-sm dark:border-white/10 dark:bg-[#2A2A36] dark:text-slate-100" aria-label={t('{n} sao', { n: kidsTotalStars(stats) })}>
          ⭐ {kidsTotalStars(stats)}
        </span>
        <button onClick={() => setGate(true)} aria-label={t('Dành cho phụ huynh')} title={t('Dành cho phụ huynh')} className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-900 text-white transition hover:bg-slate-800 dark:bg-white/15 dark:text-slate-100 dark:hover:bg-white/25">
          <Lock className="h-5 w-5" />
        </button>
      </header>

      {!topic ? (
        <main className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
          <div className="mx-auto grid max-w-5xl grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4">
            {KIDS_TOPICS.map((tp, i) => {
              const p = kidsTopicProgress(stats, tp.id);
              return (
                <button
                  key={tp.id}
                  data-testid="kids-topic"
                  onClick={() => setTopicId(tp.id)}
                  aria-label={title(tp)}
                  className={`flex flex-col items-center gap-1.5 rounded-2xl border p-4 shadow-sm transition hover:-translate-y-0.5 active:scale-95 ${TILE_TINTS[i % TILE_TINTS.length]}`}
                >
                  <span className="text-5xl sm:text-6xl" aria-hidden>
                    {tp.emoji}
                  </span>
                  <span className="text-center text-base font-extrabold leading-tight text-slate-900 dark:text-slate-100">{title(tp)}</span>
                  <Stars n={p.done} max={4} />
                </button>
              );
            })}
          </div>
        </main>
      ) : !activity ? (
        <main className="flex min-h-0 flex-1 items-center justify-center overflow-hidden px-4 py-4">
          <div className="mx-auto grid w-full max-w-3xl grid-cols-2 gap-4">
            {(Object.keys(ACTIVITY_META) as KidsActivity[]).map((a) => {
              const m = ACTIVITY_META[a];
              const s = stats.kids?.[topic.id]?.[a] ?? 0;
              return (
                <button
                  key={a}
                  data-testid={`kids-activity-${a}`}
                  onClick={() => {
                    setActivity(a);
                    setResult(null);
                  }}
                  className={`flex flex-col justify-between gap-3 rounded-2xl border border-black/10 bg-white p-5 text-left shadow-sm transition hover:-translate-y-0.5 active:scale-[0.98] dark:border-white/10 dark:bg-[#1E1E26] ${m.borderAccent}`}
                >
                  <div className="flex w-full items-start justify-between gap-3">
                    <span className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl text-4xl ${m.badgeBg}`} aria-hidden>
                      {m.emoji}
                    </span>
                    <Stars n={s} className="text-xl" />
                  </div>
                  <span className="min-w-0">
                    <span className="block text-xl font-black text-slate-900 dark:text-slate-100 sm:text-2xl">{t(m.labelKey)}</span>
                    <span className="mt-0.5 block text-xs font-semibold text-slate-600 dark:text-slate-400 sm:text-sm">{t(m.hintKey)}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </main>
      ) : (
        <main className="flex min-h-0 flex-1 flex-col overflow-hidden">{renderActivity()}</main>
      )}

      {limitReached && !gate && !panel && (
        <div data-testid="kids-time-up" className="fixed inset-0 z-[60] flex flex-col items-center justify-center gap-4 bg-[#FFFBF2] p-6 text-center text-slate-900 dark:bg-[#14141A] dark:text-slate-100">
          <span className="text-8xl" aria-hidden>
            😴
          </span>
          <h2 className="text-3xl font-black">{t('Hôm nay bé chơi đủ rồi!')}</h2>
          <p className="max-w-sm text-lg font-semibold text-slate-600 dark:text-slate-300">{t('Mình nghỉ ngơi nhé. Ngày mai lại học tiếp cùng nhau.')}</p>
          <button onClick={() => setGate(true)} className="mt-2 flex h-12 items-center gap-2 rounded-full bg-slate-900 px-6 text-sm font-bold text-white shadow-sm transition active:scale-95 dark:bg-white dark:text-slate-900">
            <Lock className="h-4 w-4" />
            {t('Dành cho phụ huynh')}
          </button>
        </div>
      )}

      {gate && (
        <ParentGate
          onPass={() => {
            setGate(false);
            setPanel(true);
          }}
          onClose={() => setGate(false)}
        />
      )}
      {panel && <ParentPanel stats={stats} onStatsUpdate={onStatsUpdate} onExitKids={onExit} onClose={() => setPanel(false)} />}
    </div>
  );
};
