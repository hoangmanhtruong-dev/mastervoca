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

const ACTIVITY_META: Record<KidsActivity, { emoji: string; labelKey: string; hintKey: string; tint: string }> = {
  cards: { emoji: '👀', labelKey: 'Xem & nghe', hintKey: 'Xem hình và nghe phát âm từng từ', tint: 'from-sky-400 to-blue-500' },
  listen: { emoji: '👂', labelKey: 'Nghe & chọn', hintKey: 'Chọn hình đúng với từ bé vừa nghe', tint: 'from-amber-400 to-orange-500' },
  memory: { emoji: '🃏', labelKey: 'Lật hình', hintKey: 'Lật các thẻ để tìm hai hình giống nhau', tint: 'from-emerald-400 to-teal-500' },
  balloons: { emoji: '🎈', labelKey: 'Bóng bay', hintKey: 'Nghe rồi chạm quả bóng có hình đúng', tint: 'from-[#FF7A93] to-[#F03E83]' },
};
const TILE_TINTS = ['bg-rose-100', 'bg-amber-100', 'bg-emerald-100', 'bg-sky-100', 'bg-violet-100', 'bg-orange-100', 'bg-teal-100', 'bg-pink-100'];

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
    <div data-testid="kids-mode" className="flex h-screen flex-col overflow-hidden bg-gradient-to-b from-sky-100 via-white to-amber-100 text-slate-800">
      <header className="flex items-center gap-3 px-4 py-3">
        {topic ? (
          <button onClick={back} aria-label={t('Quay lại')} className="flex h-14 w-14 items-center justify-center rounded-full bg-white text-slate-700 shadow-md ring-2 ring-slate-200 transition active:scale-95">
            <ArrowLeft className="h-7 w-7" />
          </button>
        ) : (
          <span className="text-4xl" aria-hidden>
            🧒
          </span>
        )}
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-2xl font-black">{topic ? `${topic.emoji} ${title(topic)}` : t('Bé học')}</h1>
          {!topic && <p className="truncate text-xs font-semibold text-slate-500">{t('Bé 3-6 tuổi · chạm và nghe, không cần đọc hay gõ phím')}</p>}
        </div>
        <span data-testid="kids-total-stars" className="flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-lg font-extrabold shadow-md" aria-label={t('{n} sao', { n: kidsTotalStars(stats) })}>
          ⭐ {kidsTotalStars(stats)}
        </span>
        <button onClick={() => setGate(true)} aria-label={t('Dành cho phụ huynh')} title={t('Dành cho phụ huynh')} className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-800/80 text-white transition hover:bg-slate-800">
          <Lock className="h-5 w-5" />
        </button>
      </header>

      {!topic ? (
        <main className="min-h-0 flex-1 overflow-y-auto px-4 pb-6">
          <div className="mx-auto grid max-w-5xl grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {KIDS_TOPICS.map((tp, i) => {
              const p = kidsTopicProgress(stats, tp.id);
              return (
                <button
                  key={tp.id}
                  data-testid="kids-topic"
                  onClick={() => setTopicId(tp.id)}
                  aria-label={title(tp)}
                  className={`flex flex-col items-center gap-1 rounded-[2rem] ${TILE_TINTS[i % TILE_TINTS.length]} p-4 shadow-md ring-4 ring-white transition hover:-translate-y-1 active:scale-95`}
                >
                  <span className="text-6xl sm:text-7xl" aria-hidden>
                    {tp.emoji}
                  </span>
                  <span className="text-center text-base font-extrabold leading-tight">{title(tp)}</span>
                  <Stars n={p.done} max={4} />
                </button>
              );
            })}
          </div>
        </main>
      ) : !activity ? (
        <main className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 overflow-y-auto px-4 pb-6">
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
                className={`flex w-full max-w-xl items-center gap-5 rounded-[2rem] bg-gradient-to-r ${m.tint} p-5 text-left text-white shadow-xl transition hover:-translate-y-0.5 active:scale-[0.98]`}
              >
                <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-3xl bg-white/90 text-5xl" aria-hidden>
                  {m.emoji}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-2xl font-black">{t(m.labelKey)}</span>
                  <span className="block text-sm font-semibold text-white/90">{t(m.hintKey)}</span>
                </span>
                <Stars n={s} className="text-2xl" />
              </button>
            );
          })}
        </main>
      ) : (
        <main className="flex min-h-0 flex-1 flex-col">{renderActivity()}</main>
      )}

      {limitReached && !gate && !panel && (
        <div data-testid="kids-time-up" className="fixed inset-0 z-[60] flex flex-col items-center justify-center gap-4 bg-gradient-to-b from-indigo-200 via-sky-100 to-amber-100 p-6 text-center">
          <span className="text-8xl" aria-hidden>
            😴
          </span>
          <h2 className="text-3xl font-black">{t('Hôm nay bé chơi đủ rồi!')}</h2>
          <p className="max-w-sm text-lg font-semibold text-slate-600">{t('Mình nghỉ ngơi nhé. Ngày mai lại học tiếp cùng nhau.')}</p>
          <button onClick={() => setGate(true)} className="mt-2 flex h-12 items-center gap-2 rounded-full bg-slate-800 px-6 text-sm font-bold text-white shadow-lg transition active:scale-95">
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
