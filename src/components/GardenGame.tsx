'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './garden/garden.css';
import type { GameProps } from '@/games/types';
import type { VocabWord } from '@/types/vocab';
import { StorageService } from '@/services/storageService';
import { soundService } from '@/services/soundService';
import { useLocale } from '@/i18n/LocaleProvider';
import { buildOptions } from '@/lib/questions';
import {
  buildGarden,
  filterPlants,
  gardenStats,
  summarizeGardenSession,
  type GardenFilter,
  type Plant,
  type PlantState,
} from '@/lib/garden';
import { useDialog } from '@/hooks/useDialog';
import {
  GameStatusIsland,
  IslandChip,
  type IslandNotice,
} from '@/components/island/GameStatusIsland';
import { useIslandNotice } from '@/hooks/useIslandNotice';
import { Ring, WidgetLabel } from '@/components/widgets/primitives';
import { AlertTriangle, Check, Clock, Droplets, Flame, Sparkles, Sprout, Volume2, X } from 'lucide-react';
import { AUTO_ADVANCE_MS, shouldAutoAdvance } from '@/lib/autoAdvance';

const PAGE = 60;
const SESSION_MAX = 10;

const PALETTES: Record<
  PlantState,
  {
    leaf: string;
    leafLight: string;
    leafDark: string;
    stem: string;
    trunk: string;
    flower: string;
    fruit: string;
    pot: string;
    soil: string;
  }
> = {
  healthy: {
    leaf: '#22C55E',
    leafLight: '#4ADE80',
    leafDark: '#15803D',
    stem: '#16A34A',
    trunk: '#78350F',
    flower: '#FB7185',
    fruit: '#EF4444',
    pot: '#B45309',
    soil: '#3E2723',
  },
  thirsty: {
    leaf: '#CA8A04',
    leafLight: '#FACC15',
    leafDark: '#854D0E',
    stem: '#A16207',
    trunk: '#78350F',
    flower: '#FDE047',
    fruit: '#F97316',
    pot: '#B45309',
    soil: '#4A3525',
  },
  wilted: {
    leaf: '#854D0E',
    leafLight: '#A16207',
    leafDark: '#573010',
    stem: '#713F12',
    trunk: '#573010',
    flower: '#A8A29E',
    fruit: '#78716C',
    pot: '#78350F',
    soil: '#5D4037',
  },
};

/**
 * Cây 3D nhiều lớp SVG theo 5 giai đoạn lớn:
 * 1. Hạt & mầm nhú -> 2. Mầm non -> 3. Cây non -> 4. Cây trưởng thành -> 5. Ra hoa và kết quả
 */
const GardenPlantSvg: React.FC<{
  stage: number;
  state: PlantState;
  className?: string;
  isDialog?: boolean;
}> = ({ stage, state, className = 'h-20 w-20', isDialog = false }) => {
  const c = PALETTES[state];
  const s = Math.min(5, Math.max(1, stage));
  const droop = state === 'wilted' ? 22 : state === 'thirsty' ? 5 : 0;

  return (
    <svg viewBox="0 0 64 72" className={className} role="img" aria-hidden="true">
      <defs>
        <radialGradient id={`soilGlow-${state}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={c.soil} stopOpacity="1" />
          <stop offset="100%" stopColor="#1C140E" stopOpacity="0.8" />
        </radialGradient>
        <radialGradient id="cherryBlossom" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFF1F2" />
          <stop offset="70%" stopColor="#FDA4AF" />
          <stop offset="100%" stopColor="#F43F5E" />
        </radialGradient>
      </defs>

      {/* Bóng cây trên đất */}
      <ellipse cx="32" cy="59" rx={isDialog ? 22 : 18} ry={isDialog ? 6 : 5} fill="#140D07" opacity="0.45" />

      {/* Luống đất ẩm */}
      <ellipse cx="32" cy="58" rx={isDialog ? 20 : 16} ry={isDialog ? 5 : 4} fill={`url(#soilGlow-${state})`} />

      {/* Toàn bộ thân và lá cây có thể rũ nghiêng theo trạng thái */}
      <g transform={`rotate(${droop} 32 58)`}>
        {/* Giai đoạn 1: Hạt nứt vỏ và mầm non nhú lên */}
        {s === 1 && (
          <>
            {/* Vỏ hạt mở ra */}
            <path d="M28 57 C26 53 30 50 33 52 C36 54 34 58 30 58 Z" fill="#5D4037" stroke="#3E2723" strokeWidth="0.8" />
            {/* Chồi nhú */}
            <path d="M31 56 C31 50 33 46 34 42" stroke={c.stem} strokeWidth="2.8" strokeLinecap="round" fill="none" />
            <path d="M34 42 C30 38 25 39 26 43 C28 46 32 44 34 42 Z" fill={c.leaf} />
            <path d="M34 42 C38 38 43 39 42 43 C40 46 36 44 34 42 Z" fill={c.leafLight} />
            {/* Giọt sương sớm */}
            <circle cx="34" cy="40" r="1.3" fill="#E0F2FE" opacity="0.9" />
          </>
        )}

        {/* Giai đoạn 2: Mầm non vững chãi với 4 lá xòe */}
        {s === 2 && (
          <>
            <path d="M32 56 C32 46 31 38 32 30" stroke={c.stem} strokeWidth="3.2" strokeLinecap="round" fill="none" />
            {/* Cặp lá dưới */}
            <path d="M32 46 C22 43 18 49 21 53 C26 55 30 49 32 46 Z" fill={c.leaf} />
            <path d="M32 44 C42 41 46 47 43 51 C38 53 34 47 32 44 Z" fill={c.leafLight} />
            {/* Cặp lá trên */}
            <path d="M32 36 C24 32 22 38 25 42 C28 44 31 39 32 36 Z" fill={c.leafLight} />
            <path d="M32 34 C40 30 42 36 39 40 C36 42 33 37 32 34 Z" fill={c.leaf} />
            {/* Búp ngọn */}
            <ellipse cx="32" cy="29" rx="2.5" ry="3.5" fill={c.leafLight} />
          </>
        )}

        {/* Giai đoạn 3: Cây non phân nhánh dạng bụi lá sum suê */}
        {s === 3 && (
          <>
            {/* Thân và cành */}
            <path d="M32 56 C32 44 31 34 32 26" stroke={c.stem} strokeWidth="3.8" strokeLinecap="round" fill="none" />
            <path d="M32 42 C26 38 21 36 17 38" stroke={c.stem} strokeWidth="2.5" strokeLinecap="round" fill="none" />
            <path d="M32 36 C38 32 43 30 47 32" stroke={c.stem} strokeWidth="2.5" strokeLinecap="round" fill="none" />
            {/* Các chùm tán lá xếp lớp */}
            <circle cx="21" cy="36" r="9" fill={c.leafDark} />
            <circle cx="43" cy="30" r="9" fill={c.leafDark} />
            <circle cx="32" cy="22" r="11" fill={c.leaf} />
            <circle cx="27" cy="28" r="8" fill={c.leafLight} opacity="0.9" />
            <circle cx="38" cy="26" r="8" fill={c.leafLight} opacity="0.9" />
          </>
        )}

        {/* Giai đoạn 4 & 5: Cây trưởng thành thân gỗ vững chắc */}
        {s >= 4 && (
          <>
            {/* Thân cây gỗ toát lên sức sống */}
            <path d="M28 57 C30 52 30 38 30 30 L34 30 C34 38 34 52 36 57 Z" fill={c.trunk} />
            <path d="M30 40 C24 34 18 32 14 34" stroke={c.trunk} strokeWidth="2.8" strokeLinecap="round" fill="none" />
            <path d="M34 36 C40 30 46 28 50 30" stroke={c.trunk} strokeWidth="2.8" strokeLinecap="round" fill="none" />

            {/* Tán lá nhiều tầng 3D */}
            <circle cx="18" cy="28" r="12" fill={c.leafDark} />
            <circle cx="46" cy="26" r="12" fill={c.leafDark} />
            <circle cx="32" cy="18" r="14" fill={c.leaf} />
            <circle cx="24" cy="20" r="10" fill={c.leafLight} opacity="0.95" />
            <circle cx="40" cy="18" r="10" fill={c.leafLight} opacity="0.95" />
            <circle cx="32" cy="26" r="9" fill={c.leafLight} opacity="0.85" />
          </>
        )}

        {/* Giai đoạn 5: Cây trổ hoa thơm và kết quả chín mọng */}
        {s === 5 && state !== 'wilted' && (
          <>
            {/* Hoa 5 cánh */}
            <g transform="translate(20, 16)">
              <circle cx="0" cy="0" r="3.5" fill="url(#cherryBlossom)" />
              <circle cx="0" cy="0" r="1.2" fill="#FEF08A" />
            </g>
            <g transform="translate(42, 14)">
              <circle cx="0" cy="0" r="3.5" fill="url(#cherryBlossom)" />
              <circle cx="0" cy="0" r="1.2" fill="#FEF08A" />
            </g>
            <g transform="translate(32, 10)">
              <circle cx="0" cy="0" r="3.8" fill="url(#cherryBlossom)" />
              <circle cx="0" cy="0" r="1.2" fill="#FEF08A" />
            </g>
            <g transform="translate(14, 26)">
              <circle cx="0" cy="0" r="3" fill="url(#cherryBlossom)" />
              <circle cx="0" cy="0" r="1" fill="#FEF08A" />
            </g>

            {/* Quả chín mọng có đốm sáng bóng */}
            <g transform="translate(28, 24)">
              <circle cx="0" cy="0" r="3.2" fill={c.fruit} />
              <circle cx="-1" cy="-1" r="0.9" fill="#FFFFFF" opacity="0.8" />
            </g>
            <g transform="translate(38, 24)">
              <circle cx="0" cy="0" r="3.2" fill={c.fruit} />
              <circle cx="-1" cy="-1" r="0.9" fill="#FFFFFF" opacity="0.8" />
            </g>
            <g transform="translate(48, 24)">
              <circle cx="0" cy="0" r="2.8" fill={c.fruit} />
              <circle cx="-0.8" cy="-0.8" r="0.7" fill="#FFFFFF" opacity="0.8" />
            </g>
          </>
        )}

        {/* Lá khô rụng dưới gốc khi héo */}
        {state === 'wilted' && (
          <path d="M40 56 C43 54 48 56 47 58 C44 59 41 58 40 56 Z" fill={c.leafDark} />
        )}
      </g>
    </svg>
  );
};

interface WaterQuestion {
  plant: Plant;
  options: VocabWord[];
}

/** Hộp thoại tưới cây kiểu kính: trả lời chọn từ đúng để tưới và giúp cây lớn lên */
const WaterDialog: React.FC<{
  queue: Plant[];
  pool: VocabWord[];
  onAnswer: (word: VocabWord, ok: boolean, oldBox: number, newBox: number) => void;
  onClose: (watered: number) => void;
  onNotify: (notice: Omit<IslandNotice, 'id'>) => void;
  streak: number;
  onStreakChange: (streak: number) => void;
}> = ({ queue, pool, onAnswer, onClose, onNotify, streak, onStreakChange }) => {
  const { t, meaning } = useLocale();
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [okCount, setOkCount] = useState(0);
  const autoAdvanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nextRef = useRef<() => void>(() => {});
  const onAnswerRef = useRef(onAnswer);
  const onCloseRef = useRef(onClose);
  const onNotifyRef = useRef(onNotify);
  const onStreakChangeRef = useRef(onStreakChange);
  const tRef = useRef(t);
  const meaningRef = useRef(meaning);

  useEffect(() => {
    onAnswerRef.current = onAnswer;
    onCloseRef.current = onClose;
    onNotifyRef.current = onNotify;
    onStreakChangeRef.current = onStreakChange;
    tRef.current = t;
    meaningRef.current = meaning;
  });

  const handleClose = useCallback(() => {
    if (autoAdvanceTimerRef.current) {
      clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
    onCloseRef.current(okCount);
  }, [okCount]);

  const dialogRef = useDialog(handleClose);

  useEffect(() => {
    return () => {
      if (autoAdvanceTimerRef.current) clearTimeout(autoAdvanceTimerRef.current);
    };
  }, []);

  const questions = useMemo<WaterQuestion[]>(
    () => queue.map((plant) => ({ plant, options: buildOptions(plant.word, pool, 4) })),
    [queue, pool]
  );
  const q = questions[i];
  const isLast = i + 1 >= questions.length;

  const choose = useCallback(
    (opt: VocabWord) => {
      if (picked || !q) return;
      const ok = opt.id === q.plant.word.id;
      setPicked(opt.id);

      const oldBox = q.plant.box;
      const newBox = ok ? Math.min(5, oldBox + 1) : 1;

      if (ok) {
        setOkCount((n) => n + 1);
        const nextStreak = streak + 1;
        onStreakChangeRef.current(nextStreak);
        if (nextStreak === 3 || nextStreak === 5) {
          onNotifyRef.current({
            kind: 'streak',
            title: tRef.current('Chuỗi đúng {n} cây!', { n: nextStreak }),
            detail: `${q.plant.word.word} · ${meaningRef.current(q.plant.word)}`,
          });
        } else {
          onNotifyRef.current({
            kind: 'good',
            title: tRef.current('Cây lớn lên!'),
            detail: `${q.plant.word.word} · ${meaningRef.current(q.plant.word)}${
              oldBox < newBox ? ` · ${tRef.current('Hộp {a} → {b}', { a: oldBox, b: newBox })}` : ''
            }`,
          });
        }
      } else {
        onStreakChangeRef.current(0);
        onNotifyRef.current({
          kind: 'bad',
          title: tRef.current('Chưa đúng'),
          detail: `${tRef.current('Đáp án: {w}', { w: q.plant.word.word })} · ${meaningRef.current(q.plant.word)}`,
        });
      }

      onAnswerRef.current(q.plant.word, ok, oldBox, newBox);

      if (shouldAutoAdvance(ok)) {
        if (autoAdvanceTimerRef.current) clearTimeout(autoAdvanceTimerRef.current);
        autoAdvanceTimerRef.current = setTimeout(() => {
          autoAdvanceTimerRef.current = null;
          nextRef.current();
        }, AUTO_ADVANCE_MS);
      }
    },
    [picked, q, streak]
  );

  const next = useCallback(() => {
    if (autoAdvanceTimerRef.current) {
      clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
    if (isLast) {
      onCloseRef.current(okCount);
    } else {
      setI((prev) => prev + 1);
      setPicked(null);
    }
  }, [isLast, okCount]);

  useEffect(() => {
    nextRef.current = next;
  });

  const speak = useCallback(() => {
    if (q) soundService.speakWord(q.plant.word.word);
  }, [q]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'l' || e.key === 'L') {
        e.preventDefault();
        speak();
        return;
      }
      if (!picked && q) {
        if (e.key === '1' && q.options[0]) {
          e.preventDefault();
          choose(q.options[0]);
        } else if (e.key === '2' && q.options[1]) {
          e.preventDefault();
          choose(q.options[1]);
        } else if (e.key === '3' && q.options[2]) {
          e.preventDefault();
          choose(q.options[2]);
        } else if (e.key === '4' && q.options[3]) {
          e.preventDefault();
          choose(q.options[3]);
        }
      } else if (picked) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (autoAdvanceTimerRef.current) {
            clearTimeout(autoAdvanceTimerRef.current);
            autoAdvanceTimerRef.current = null;
          }
          next();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [picked, q, choose, next, speak]);

  if (!q) return null;
  const answered = picked !== null;
  const correct = picked === q.plant.word.id;

  const currentStage = answered ? (correct ? Math.min(5, q.plant.box + 1) : 1) : q.plant.box;
  const currentState = answered ? (correct ? 'healthy' : 'wilted') : q.plant.state;

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={t('Tưới cây')}
      tabIndex={-1}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 outline-none backdrop-blur-md"
    >
      <div className="gd-dialog-enter gd-glass-dialog relative w-full max-w-lg rounded-[36px] p-6 shadow-2xl">
        <button
          type="button"
          onClick={() => onClose(okCount)}
          aria-label={t('Đóng')}
          className="absolute right-4 top-4 rounded-full p-2 text-muted transition hover:bg-soft hover:text-ink active:scale-95"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Cây to ở giữa trong hộp thoại tưới kiểu kính */}
        <div className="relative flex flex-col items-center justify-center pt-2">
          <div className="flex w-full items-center justify-between px-2">
            <span className="rounded-full bg-soft px-3 py-1 text-xs font-black uppercase tracking-wider text-muted">
              {t('Câu {i}/{n}', { i: i + 1, n: questions.length })}
            </span>
            <button
              type="button"
              onClick={speak}
              aria-label={t('Nghe phát âm')}
              title={`${t('Nghe phát âm')} (L)`}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-soft text-muted shadow-xs transition hover:bg-line hover:text-ink active:scale-95"
            >
              <Volume2 className="h-4 w-4" />
            </button>
          </div>

          <div className="relative my-3 flex h-32 w-32 items-center justify-center">
            {answered && correct ? (
              <div className="relative flex items-center justify-center">
                {/* Hiệu ứng mưa/giọt nước rơi khi trả lời đúng */}
                <span className="gd-rain-drop-1 absolute -top-8 left-3 text-sky-400">
                  <Droplets className="h-5 w-5" />
                </span>
                <span className="gd-rain-drop-2 absolute -top-10 left-12 text-sky-300">
                  <Droplets className="h-6 w-6" />
                </span>
                <span className="gd-rain-drop-3 absolute -top-7 right-3 text-sky-400">
                  <Droplets className="h-5 w-5" />
                </span>

                {/* Cây nhích lên giai đoạn mới và nở hoa */}
                <div className="gd-plant-grow">
                  <GardenPlantSvg stage={currentStage} state={currentState} className="h-32 w-32" isDialog />
                </div>
                <span className="gd-sparkle pointer-events-none absolute inset-0 rounded-full bg-ok/25 blur-lg" />
              </div>
            ) : answered && !correct ? (
              <div className="fc-shake gd-plant-wilted">
                <GardenPlantSvg stage={1} state="wilted" className="h-32 w-32" isDialog />
              </div>
            ) : (
              <GardenPlantSvg stage={currentStage} state={currentState} className="h-32 w-32" isDialog />
            )}
          </div>

          <p className="text-xs font-semibold text-muted">
            {t('Chọn từ có nghĩa này để tưới cho cây:')}
          </p>
        </div>

        {/* Nghĩa của từ trong thẻ kính */}
        <p data-testid="gd-question-meaning" className="mt-3 rounded-2xl border border-line/60 bg-surface/80 p-4 text-center text-base font-semibold leading-snug text-ink shadow-xs backdrop-blur-xs">
          {meaning(q.plant.word)}
        </p>

        {/* 4 Lựa chọn từ vựng */}
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          {q.options.map((opt, idx) => {
            const isAnswer = opt.id === q.plant.word.id;
            const isChosen = picked === opt.id;
            const tone = !answered
              ? 'border-line bg-surface hover:border-brand hover:bg-soft active:scale-[0.98]'
              : isAnswer
              ? 'border-ok bg-ok/10 text-ok gd-opt-correct'
              : isChosen
              ? 'border-bad bg-bad/10 text-bad fc-shake gd-opt-wrong'
              : 'border-line bg-surface opacity-50';

            return (
              <button
                key={opt.id}
                type="button"
                disabled={answered}
                onClick={() => choose(opt)}
                aria-label={opt.word}
                className={`flex items-center justify-between rounded-[22px] border-2 px-3.5 py-3 text-sm font-bold text-ink shadow-xs transition ${tone}`}
              >
                <span className="flex items-center gap-2 truncate">
                  <span
                    aria-hidden="true"
                    data-num={idx + 1}
                    className="gd-opt-chip flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-soft text-[11px] font-bold text-muted"
                  />
                  <span className="truncate">{opt.word}</span>
                </span>
                {answered && isAnswer && <Check className="h-4 w-4 shrink-0 text-ok" />}
                {answered && isChosen && !isAnswer && <X className="h-4 w-4 shrink-0 text-bad" />}
              </button>
            );
          })}
        </div>

        {answered && (
          <div
            role="status"
            className={`mt-4 rounded-2xl p-3 text-sm shadow-xs ${
              correct ? 'bg-ok/15 text-ok' : 'bg-bad/15 text-bad'
            }`}
          >
            <p className="font-bold">
              {correct
                ? t('Cây đã được tưới và lớn lên!')
                : t('Chưa đúng, cây về lại bước đầu. Đáp án: {w}', { w: q.plant.word.word })}
            </p>
          </div>
        )}

        {answered && (
          !shouldAutoAdvance(correct) ? (
            <button
              type="button"
              onClick={() => {
                if (autoAdvanceTimerRef.current) {
                  clearTimeout(autoAdvanceTimerRef.current);
                  autoAdvanceTimerRef.current = null;
                }
                next();
              }}
              className="mt-4 ml-auto flex h-11 items-center rounded-2xl bg-brand px-6 text-sm font-bold text-white shadow-xs transition hover:brightness-110 active:scale-95"
            >
              {isLast ? t('Xong') : t('Câu tiếp')}
            </button>
          ) : (
            <div className="mt-4 h-11" aria-hidden="true" />
          )
        )}
      </div>
    </div>
  );
};

/** Vườn từ vựng: ôn tập ngắt quãng được dựng thành khu vườn 3D thực tế */
const GardenGame: React.FC<GameProps> = ({ words, stats, onStatsUpdate, onExit }) => {
  const { t, meaning } = useLocale();
  const [visible, setVisible] = useState(PAGE);
  const [session, setSession] = useState<Plant[] | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [filter, setFilter] = useState<GardenFilter>('all');
  const [history, setHistory] = useState<{ ok: boolean }[]>([]);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);

  const { notice, notify } = useIslandNotice();
  const noteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const warnedWiltedOnce = useRef(false);

  const onStatsUpdateRef = useRef(onStatsUpdate);
  const notifyRef = useRef(notify);
  const tRef = useRef(t);

  useEffect(() => {
    onStatsUpdateRef.current = onStatsUpdate;
    notifyRef.current = notify;
    tRef.current = t;
  });

  const plants = useMemo(
    () => buildGarden(stats, words, StorageService.getToday()),
    [stats, words]
  );
  const summary = useMemo(() => gardenStats(plants), [plants]);
  const needCare = useMemo(() => plants.filter((p) => p.state !== 'healthy'), [plants]);
  const filteredPlants = useMemo(() => filterPlants(plants, filter), [plants, filter]);
  const sessionStats = useMemo(() => summarizeGardenSession(history), [history]);

  // Cảnh báo cây héo một lần duy nhất khi mở trang
  useEffect(() => {
    if (warnedWiltedOnce.current) return;
    if (summary.wilted > 0) {
      warnedWiltedOnce.current = true;
      notifyRef.current({
        kind: 'warn',
        title: tRef.current('Có {n} cây sắp héo', { n: summary.wilted }),
        detail: tRef.current('Hãy tưới nước để cứu cây!'),
      });
    }
  }, [summary.wilted]);

  useEffect(() => {
    return () => {
      if (noteTimer.current) clearTimeout(noteTimer.current);
    };
  }, []);

  const showNote = useCallback((text: string) => {
    setNote(text);
    if (noteTimer.current) clearTimeout(noteTimer.current);
    noteTimer.current = setTimeout(() => setNote(null), 3500);
  }, []);

  const onAnswer = useCallback((word: VocabWord, ok: boolean) => {
    setHistory((prev) => [...prev, { ok }]);
    if (ok) {
      soundService.playVictorySound();
      setBestStreak((b) => Math.max(b, streak + 1));
      onStatsUpdateRef.current(
        StorageService.recordWordSuccess(word.id, 0, { countDaily: false })
      );
    } else {
      soundService.playErrorSound();
      onStatsUpdateRef.current(StorageService.recordWordError(word.id));
    }
  }, [streak]);

  const openPlant = useCallback(
    (p: Plant) => {
      if (p.state === 'healthy') {
        const due = stats.srs?.[p.word.id]?.due;
        showNote(t('{w}: cây còn khoẻ, đến hạn ôn ngày {d}.', { w: p.word.word, d: due ?? '' }));
        return;
      }
      setSession([p]);
    },
    [stats.srs, showNote, t]
  );

  const closeSession = useCallback(
    (watered: number) => {
      setSession(null);
      if (watered > 0) {
        notifyRef.current({
          kind: 'finish',
          title: tRef.current('Đã tưới {n} cây!', { n: watered }),
        });
        showNote(tRef.current('Đã tưới {n} cây.', { n: watered }));
      }
    },
    [showNote]
  );

  return (
    <main className="animate-fade-in mx-auto flex h-screen max-h-screen w-full max-w-7xl flex-1 flex-col overflow-hidden px-3 py-3 sm:px-6">
      {/* Hàng đầu: Nút Thoát, Dynamic Island, Tiêu đề */}
      <div className="relative flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <button
          type="button"
          onClick={onExit}
          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-surface px-4 text-sm font-semibold text-muted shadow-xs transition hover:text-ink active:scale-95"
        >
          <X className="h-4 w-4" />
          <span>{t('Thoát')}</span>
        </button>

        <div className="max-sm:order-3 max-sm:flex max-sm:w-full max-sm:justify-center sm:absolute sm:left-1/2 sm:top-0 sm:-translate-x-1/2">
          <GameStatusIsland
            testIdPrefix="gd"
            ariaLabel={t('Trạng thái trò chơi')}
            left={
              <IslandChip
                icon={<Droplets className="h-3.5 w-3.5 text-sun-ink" />}
                tint={needCare.length > 0 ? '#FF9F0A' : '#30D158'}
              >
                {t('Cần chăm {n}', { n: needCare.length })}
              </IslandChip>
            }
            center={
              <IslandChip
                icon={<Sprout className="h-3.5 w-3.5 text-ok" />}
                tint="#30D158"
              >
                {t('Vườn {pct}%', { pct: summary.healthRate })}
              </IslandChip>
            }
            right={
              <span className="inline-flex items-center gap-1 font-bold text-ok">
                <Droplets className="h-3.5 w-3.5" />
                <span>{t('Đã tưới {n}', { n: sessionStats.correct })}</span>
              </span>
            }
            score={sessionStats.correct}
            level={summary.wilted > 0 ? 'warn' : 'ok'}
            notice={notice}
          />
        </div>

        <h1 className="flex items-center gap-2 text-base font-extrabold text-brand sm:text-lg">
          <Sprout className="h-5 w-5 text-ok" />
          <span>{t('Vườn từ vựng')}</span>
        </h1>
      </div>

      {plants.length === 0 ? (
        <div className="mt-4 flex flex-1 items-center justify-center py-6">
          <div className="w-full max-w-lg rounded-[36px] border border-line bg-surface p-8 text-center shadow-card">
            <div className="mx-auto flex h-28 w-28 items-center justify-center rounded-3xl bg-soft shadow-inner">
              <GardenPlantSvg stage={1} state="healthy" className="h-24 w-24" />
            </div>
            <h2 className="mt-4 text-xl font-extrabold text-ink">{t('Vườn còn trống')}</h2>
            <p className="mt-2 text-base font-bold text-brand">
              {t('Học vài từ để gieo hạt')}
            </p>
            <p className="mx-auto mt-2 max-w-sm text-sm text-muted">
              {t(
                'Mỗi từ bạn trả lời đúng trong game sẽ mọc thành một cái cây ở đây. Hãy chơi vài vòng rồi quay lại nhé!'
              )}
            </p>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex flex-1 flex-col gap-4 overflow-hidden lg:min-h-0 lg:flex-row lg:gap-5">
          {/* Cột trái (rộng ~ 2/3): Khu vườn 3D thực tế trong thẻ bento */}
          <div className="flex flex-1 flex-col justify-between overflow-hidden rounded-[36px] bg-surface p-4 shadow-card lg:min-h-0 lg:w-2/3 sm:p-5">
            {/* Thanh điều khiển: Nút Tưới nhanh + Bộ lọc + Chú thích màu */}
            <div className="shrink-0">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-sky-500/10 text-sky-500">
                    <Droplets className="h-4 w-4" />
                  </span>
                  <p className="text-sm font-medium text-muted">
                    {needCare.length > 0
                      ? t('{n} cây đang cần tưới. Chạm vào cây để tưới.', { n: needCare.length })
                      : t('Cả vườn đều khoẻ. Hẹn bạn lần ôn tới!')}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setSession(needCare.slice(0, SESSION_MAX))}
                  disabled={needCare.length === 0}
                  aria-label={t('Tưới nhanh')}
                  className="inline-flex h-10 items-center gap-2 rounded-2xl bg-brand px-4 text-sm font-bold text-white shadow-xs transition hover:brightness-110 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Droplets className="h-4 w-4" />
                  <span>{t('Tưới nhanh')}</span>
                  <span className="text-xs font-semibold opacity-85">
                    ({t('Tưới các cây đang cần')}: {Math.min(needCare.length, SESSION_MAX)})
                  </span>
                </button>
              </div>

              {/* Bộ lọc nhanh theo trạng thái & Chú thích màu */}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line/60 pt-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setFilter('all')}
                    className={`h-7 rounded-full px-3 text-xs font-bold transition active:scale-95 ${
                      filter === 'all'
                        ? 'bg-brand text-white shadow-xs'
                        : 'border border-line bg-surface text-muted hover:bg-soft hover:text-ink'
                    }`}
                  >
                    {t('Tất cả')} ({summary.total})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilter('needCare')}
                    className={`h-7 rounded-full px-3 text-xs font-bold transition active:scale-95 ${
                      filter === 'needCare'
                        ? 'bg-brand text-white shadow-xs'
                        : 'border border-line bg-surface text-muted hover:bg-soft hover:text-ink'
                    }`}
                  >
                    {t('Cần chăm')} ({summary.thirsty + summary.wilted})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilter('healthy')}
                    className={`h-7 rounded-full px-3 text-xs font-bold transition active:scale-95 ${
                      filter === 'healthy'
                        ? 'bg-brand text-white shadow-xs'
                        : 'border border-line bg-surface text-muted hover:bg-soft hover:text-ink'
                    }`}
                  >
                    {t('Khoẻ mạnh')} ({summary.healthy})
                  </button>
                </div>

                {/* Chú thích màu: Héo / Đang lớn / Khoẻ */}
                <div className="flex items-center gap-2 text-xs font-bold">
                  <span className="flex items-center gap-1 rounded-full bg-bad/10 px-2 py-0.5 text-bad">
                    <span className="h-2 w-2 rounded-full bg-bad" />
                    {t('Héo')}
                  </span>
                  <span className="flex items-center gap-1 rounded-full bg-sun/15 px-2 py-0.5 text-sun-ink">
                    <span className="h-2 w-2 rounded-full bg-sun" />
                    {t('Đang lớn')}
                  </span>
                  <span className="flex items-center gap-1 rounded-full bg-ok/10 px-2 py-0.5 text-ok">
                    <span className="h-2 w-2 rounded-full bg-ok" />
                    {t('Khoẻ')}
                  </span>
                </div>
              </div>

              {note && (
                <p role="status" className="mt-2 rounded-xl bg-soft px-3.5 py-2 text-xs font-semibold text-ink shadow-xs">
                  {note}
                </p>
              )}
            </div>

            {/* Khung cảnh 3D Isometric thực tế của vườn */}
            <div className="gd-garden-viewport mt-3 flex-1 rounded-3xl border-2 border-line/70 bg-gradient-to-b from-[#87CEEB]/20 via-[#4ade80]/15 to-[#166534]/25 p-2 shadow-inner">
              {/* Bướm và ong bay nhẹ */}
              <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden" aria-hidden="true">
                <div className="gd-fly-butterfly-1 absolute left-10 top-8">
                  <svg width="22" height="22" viewBox="0 0 24 24" className="gd-butterfly-wing drop-shadow-sm">
                    <path d="M12 12 C9 5 3 6 4 11 C5 14 10 13 12 12 Z" fill="#FB923C" />
                    <path d="M12 12 C15 5 21 6 20 11 C19 14 14 13 12 12 Z" fill="#F97316" />
                    <path d="M12 12 C10 16 6 18 6 20 C7 21 11 18 12 12 Z" fill="#FDBA74" />
                    <path d="M12 12 C14 16 18 18 18 20 C17 21 13 18 12 12 Z" fill="#FB923C" />
                    <line x1="12" y1="8" x2="12" y2="18" stroke="#431407" strokeWidth="1.5" strokeLinecap="round" />
                  </svg>
                </div>
                <div className="gd-fly-butterfly-2 absolute right-20 top-16">
                  <svg width="20" height="20" viewBox="0 0 24 24" className="gd-butterfly-wing drop-shadow-sm">
                    <path d="M12 12 C9 5 3 6 4 11 C5 14 10 13 12 12 Z" fill="#38BDF8" />
                    <path d="M12 12 C15 5 21 6 20 11 C19 14 14 13 12 12 Z" fill="#0284C7" />
                    <path d="M12 12 C10 16 6 18 6 20 C7 21 11 18 12 12 Z" fill="#7DD3FC" />
                    <path d="M12 12 C14 16 18 18 18 20 C17 21 13 18 12 12 Z" fill="#38BDF8" />
                    <line x1="12" y1="8" x2="12" y2="18" stroke="#0C4A6E" strokeWidth="1.5" strokeLinecap="round" />
                  </svg>
                </div>
                <div className="gd-fly-bee absolute left-1/3 top-1/2">
                  <svg width="18" height="18" viewBox="0 0 20 20" className="drop-shadow-sm">
                    <ellipse cx="10" cy="10" rx="6" ry="4" fill="#FACC15" />
                    <path d="M8 6.5 V13.5 M11 6.2 V13.8" stroke="#1C1917" strokeWidth="1.5" />
                    <ellipse cx="9" cy="6" rx="3.5" ry="2" fill="#E0F2FE" opacity="0.8" />
                    <ellipse cx="11" cy="6" rx="3.5" ry="2" fill="#E0F2FE" opacity="0.8" />
                  </svg>
                </div>
              </div>

              {/* Bãi cỏ với hàng rào viền và các luống đất */}
              <div className="relative min-h-[460px] w-full rounded-2xl bg-gradient-to-b from-[#2e7d32] via-[#256f29] to-[#1b5e20] p-6 shadow-inner">
                {/* Ánh nắng ban mai */}
                <div className="gd-sunlight-glow absolute inset-0 rounded-2xl" aria-hidden="true" />

                {/* Hàng rào gỗ ở cạnh trên */}
                <div
                  className="pointer-events-none absolute -top-1 left-4 right-4 flex justify-between opacity-80"
                  aria-hidden="true"
                >
                  {Array.from({ length: 18 }).map((_, idx) => (
                    <div
                      key={idx}
                      className="h-5 w-2.5 rounded-t-sm border border-amber-950/40 bg-gradient-to-b from-[#d97706] to-[#92400e] shadow-xs"
                    />
                  ))}
                </div>

                {/* Sân vườn nghiêng 3D Isometric */}
                <div className="gd-garden-scene relative pt-6 pb-12">
                  {/* Lưới các chậu gỗ / luống đất 3D */}
                  <ul className="grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
                    {filteredPlants.slice(0, visible).map((p) => {
                      const plantAnim =
                        p.state === 'healthy'
                          ? 'gd-plant-healthy'
                          : p.state === 'thirsty'
                          ? 'gd-plant-thirsty'
                          : 'gd-plant-wilted';

                      return (
                        <li key={p.word.id} className="relative flex justify-center">
                          <button
                            type="button"
                            onClick={() => openPlant(p)}
                            title={meaning(p.word)}
                            aria-label={`${p.word.word}: ${
                              p.state === 'healthy'
                                ? t('Khoẻ mạnh')
                                : p.state === 'thirsty'
                                ? t('Đang khát')
                                : t('Đã héo')
                            }`}
                            className={`gd-planter-plot group relative flex w-32 flex-col items-center rounded-2xl p-1 text-center transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                              p.state !== 'healthy' ? 'gd-plot-need-care' : ''
                            }`}
                          >
                            {/* Chậu gỗ / Luống đất 3D trên mặt cỏ */}
                            <div className="relative flex h-32 w-32 items-center justify-center">
                              {/* Bóng của chậu trên cỏ */}
                              <span
                                className="pointer-events-none absolute -bottom-1 h-6 w-28 rounded-full bg-black/30 blur-[2px]"
                                aria-hidden="true"
                              />

                              {/* Luống gỗ 3D */}
                              <div
                                className={`relative flex h-28 w-28 flex-col items-center justify-center rounded-[28px] border-2 p-1 shadow-md transition-transform ${
                                  p.state === 'wilted'
                                    ? 'border-amber-950/80 bg-gradient-to-b from-[#5c3a21] to-[#3a2012]'
                                    : p.state === 'thirsty'
                                    ? 'border-amber-900/80 bg-gradient-to-b from-[#784724] to-[#452714]'
                                    : 'border-amber-900/80 bg-gradient-to-b from-[#8c532b] to-[#543018]'
                                }`}
                              >
                                {/* Đất mùn trong chậu */}
                                <div className="relative flex h-full w-full items-center justify-center rounded-xl bg-[#26150b] shadow-inner">
                                  {/* Quầng sáng xanh cho cây khoẻ */}
                                  {p.state === 'healthy' && (
                                    <span
                                      className="gd-plant-aura pointer-events-none absolute inset-0 rounded-xl bg-ok/25 blur-xs"
                                      aria-hidden="true"
                                    />
                                  )}

                                  {/* Cây dạng billboard: đứng thẳng vuông góc mặt đất, đối diện người xem */}
                                  <div className="gd-billboard relative z-10 flex flex-col items-center">
                                    <div className={`relative ${plantAnim}`}>
                                      <GardenPlantSvg stage={p.box} state={p.state} className="h-16 w-16" />

                                      {/* Huy hiệu giọt nước cho cây khát */}
                                      {p.state === 'thirsty' && (
                                        <span className="gd-water-badge absolute -right-2 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-sky-500 text-white shadow-md">
                                          <Droplets className="h-3 w-3" />
                                        </span>
                                      )}

                                      {/* Huy hiệu cảnh báo cây héo */}
                                      {p.state === 'wilted' && (
                                        <span className="absolute -right-2 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-bad text-white shadow-md animate-pulse">
                                          <Clock className="h-3 w-3" />
                                        </span>
                                      )}
                                    </div>

                                    {/* Biển gỗ nhỏ ghi từ vựng, luôn quay về phía người xem */}
                                    <div className="relative -mt-1 flex flex-col items-center">
                                      <div className="flex max-w-[120px] items-center gap-1 rounded-md border border-amber-950/70 bg-gradient-to-r from-[#92400e] via-[#78350f] to-[#92400e] px-1.5 py-0.5 shadow-md">
                                        <span className="truncate text-[11px] font-black tracking-tight text-amber-50 drop-shadow-sm">
                                          {p.word.word}
                                        </span>
                                      </div>
                                      <div className="mt-0.5 flex items-center gap-1">
                                        <span className="rounded bg-black/45 px-1 py-0.2 text-[9px] font-bold text-amber-200">
                                          {t('Hộp {n}', { n: p.box })}
                                        </span>
                                        {p.overdueDays > 0 && (
                                          <span className="rounded bg-bad/85 px-1 py-0.2 text-[9px] font-bold text-white">
                                            {t('trễ {n} ngày', { n: p.overdueDays })}
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>

                  {visible < filteredPlants.length && (
                    <div className="mt-8 pb-3 text-center">
                      <button
                        type="button"
                        onClick={() => setVisible((v) => v + PAGE)}
                        className="rounded-2xl border-2 border-line bg-surface/90 px-5 py-2 text-sm font-bold text-ink shadow-md backdrop-blur-xs transition hover:bg-soft active:scale-95"
                      >
                        {t('Xem thêm')} ({filteredPlants.length - visible})
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Cột phải (~1/3): Lưới ĐÚNG 6 widget thông số bento */}
          <div className="grid grid-cols-2 gap-3 lg:w-1/3 lg:auto-rows-min">
            {/* 1. gd-stat-healthy (Cây khoẻ) */}
            <section
              data-testid="gd-stat-healthy"
              className="widget flex flex-col justify-between rounded-[26px] p-4 shadow-card"
            >
              <div className="flex items-center justify-between">
                <WidgetLabel>{t('Cây khoẻ')}</WidgetLabel>
                <Sprout className="h-4 w-4 text-ok" />
              </div>
              <div className="my-1">
                <span className="widget-num text-3xl font-extrabold text-ok">
                  {summary.healthy}
                </span>
              </div>
              <p className="text-[11px] font-semibold text-muted">
                {summary.healthRate}% {t('vườn')}
              </p>
            </section>

            {/* 2. gd-stat-wilted (Cây héo) */}
            <section
              data-testid="gd-stat-wilted"
              className="widget flex flex-col justify-between rounded-[26px] p-4 shadow-card"
            >
              <div className="flex items-center justify-between">
                <WidgetLabel>{t('Cây héo')}</WidgetLabel>
                <AlertTriangle className="h-4 w-4 text-bad" />
              </div>
              <div className="my-1">
                <span className="widget-num text-3xl font-extrabold text-bad">
                  {summary.wilted}
                </span>
              </div>
              <p className="text-[11px] font-semibold text-muted">
                <span>{t('Cần cứu ngay')}</span>
                <span className="opacity-70"> · </span>
                <span data-testid="gd-stat-thirsty" className="font-semibold text-sun-ink">
                  {summary.thirsty} {t('khát')}
                </span>
              </p>
            </section>

            {/* 3. gd-stat-total (Tổng số cây) */}
            <section
              data-testid="gd-stat-total"
              className="widget flex flex-col justify-between rounded-[26px] p-4 shadow-card"
            >
              <div className="flex items-center justify-between">
                <WidgetLabel>{t('Tổng số cây')}</WidgetLabel>
                <Sprout className="h-4 w-4 text-brand" />
              </div>
              <div className="my-1">
                <span className="widget-num text-3xl font-extrabold text-ink">
                  {summary.total}
                </span>
              </div>
              <p className="text-[11px] font-semibold text-muted">
                <span>{t('Cây trong vườn')}</span>
                <span className="opacity-70"> · </span>
                <span data-testid="gd-stat-avgbox">
                  {t('Hộp {n}', { n: summary.avgBox.toFixed(1) })}
                </span>
              </p>
            </section>

            {/* 4. gd-stat-coverage (Độ phủ xanh %) */}
            <section
              data-testid="gd-stat-coverage"
              className="widget flex flex-col items-center justify-between rounded-[26px] p-3 text-center shadow-card"
            >
              <WidgetLabel>{t('Độ phủ xanh')}</WidgetLabel>
              <div className="my-1">
                <Ring value={summary.healthRate / 100} size={64} stroke={6} color="var(--ok)">
                  <span className="widget-num text-sm font-extrabold text-ink">
                    {summary.healthRate}%
                  </span>
                </Ring>
              </div>
              <p className="text-[11px] font-semibold text-muted">
                {summary.healthy}/{summary.total} {t('khoẻ mạnh')}
              </p>
            </section>

            {/* 5. gd-stat-streak (Chuỗi tưới) */}
            <section
              data-testid="gd-stat-streak"
              className={`widget flex flex-col justify-between rounded-[26px] p-4 shadow-card transition-colors ${
                streak >= 3 ? 'widget--yellow' : ''
              }`}
            >
              <div className="flex items-center justify-between">
                <WidgetLabel>{t('Chuỗi tưới')}</WidgetLabel>
                <Flame
                  className="h-4 w-4"
                  style={{ color: streak >= 3 ? '#1C1400' : '#FF9F0A' }}
                />
              </div>
              <div className="my-1">
                <span className="widget-num text-3xl font-extrabold text-sun-ink">
                  {streak}
                </span>
              </div>
              <p className="text-[11px] font-semibold opacity-75">
                {t('Tốt nhất ×{n}', { n: bestStreak })}
              </p>
            </section>

            {/* 6. gd-stat-xp (Kinh nghiệm XP) */}
            <section
              data-testid="gd-stat-xp"
              className="widget flex flex-col justify-between rounded-[26px] p-4 shadow-card"
            >
              <div className="flex items-center justify-between">
                <WidgetLabel>{t('Kinh nghiệm')}</WidgetLabel>
                <Sparkles className="h-4 w-4 text-brand" />
              </div>
              <div className="my-1">
                <span className="widget-num text-2xl font-extrabold text-brand">
                  +{sessionStats.correct * 15} XP
                </span>
              </div>
              <p className="text-[11px] font-semibold text-muted">
                <span data-testid="gd-stat-session" className="tabular-nums font-bold">
                  <span className="text-ok">{sessionStats.correct}</span>
                  <span className="text-muted"> / </span>
                  <span className="text-bad">{sessionStats.wrong}</span>
                </span>{' '}
                {t('đã tưới')}
              </p>
            </section>
          </div>
        </div>
      )}

      {session && (
        <WaterDialog
          queue={session}
          pool={words}
          onAnswer={onAnswer}
          onClose={closeSession}
          onNotify={notify}
          streak={streak}
          onStreakChange={setStreak}
        />
      )}
    </main>
  );
};

export default GardenGame;
