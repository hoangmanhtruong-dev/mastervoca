'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { GameProps } from '@/games/types';
import type { VocabWord } from '@/types/vocab';
import { StorageService } from '@/services/storageService';
import { soundService } from '@/services/soundService';
import { useLocale } from '@/i18n/LocaleProvider';
import { formatInt } from '@/lib/core/format';
import {
  buildBridgeQuestions,
  FIFTY_HINTS_MAX,
  levelForLives,
  LIVES,
  pickEliminations,
  PLANKS,
  planScore,
  summarizeBridge,
} from '@/lib/games/bridge';
import { AUTO_ADVANCE_MS, shouldAutoAdvance } from '@/lib/core/autoAdvance';
import { prioritizeWords } from '@/lib/learning/questions';
import { RoundTracker } from '@/lib/learning/roundTracker';
import {
  GameStatusIsland,
  IslandChip,
  IslandLives,
} from '@/components/island/GameStatusIsland';
import { useIslandNotice } from '@/hooks/useIslandNotice';
import { Ring, WidgetLabel } from '@/components/widgets/primitives';
import { ArrowRight, Check, Heart, Sparkles, Volume2, X } from 'lucide-react';
import { BridgeScene } from './BridgeScene';
import './bridge.css';

type Plank = 'todo' | 'ok' | 'broken';

function haptic(pattern: number | number[]) {
  try {
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    navigator.vibrate(pattern);
  } catch {
    // bỏ qua
  }
}

/** Xây cầu: chọn từ đúng để hoàn thành cụm từ. Đúng thì đặt được một ván, sai thì ván gãy rơi xuống sông. */
const BridgeGame: React.FC<GameProps> = ({
  words,
  stats,
  paused = false,
  onStatsUpdate,
  onFinishRound,
  onExit,
}) => {
  const { t, locale, meaning } = useLocale();

  const [questions] = useState(() =>
    buildBridgeQuestions(words, { ordered: prioritizeWords(words, stats) })
  );
  const target = Math.min(PLANKS, questions.length);

  const [tracker] = useState(() => new RoundTracker());
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [planks, setPlanks] = useState<Plank[]>([]);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);

  // Quyền trợ giúp
  const [fiftyRemaining, setFiftyRemaining] = useState(FIFTY_HINTS_MAX);
  const [eliminated, setEliminated] = useState<string[]>([]);
  const [usedFiftyThisQuestion, setUsedFiftyThisQuestion] = useState(false);

  // Hiệu ứng cảnh
  const [shakeScene, setShakeScene] = useState(false);
  const [justBrokenPlank, setJustBrokenPlank] = useState<number | null>(null);
  const [answersHistory, setAnswersHistory] = useState<{ correct: boolean }[]>([]);

  const { notice, notify } = useIslandNotice();

  const pausedRef = useRef(paused);
  const finishedRef = useRef(false);
  const onStatsUpdateRef = useRef(onStatsUpdate);
  const onFinishRoundRef = useRef(onFinishRound);
  const onExitRef = useRef(onExit);
  const notifyRef = useRef(notify);
  const tRef = useRef(t);
  const autoAdvanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nextRef = useRef<() => void>(() => {});

  useEffect(() => {
    pausedRef.current = paused;
    onStatsUpdateRef.current = onStatsUpdate;
    onFinishRoundRef.current = onFinishRound;
    onExitRef.current = onExit;
    notifyRef.current = notify;
    tRef.current = t;
  });

  useEffect(() => {
    return () => {
      if (autoAdvanceTimerRef.current) clearTimeout(autoAdvanceTimerRef.current);
    };
  }, []);

  useEffect(() => {
    tracker.begin(performance.now());
  }, [tracker]);

  const placed = planks.filter((p) => p === 'ok').length;
  const broken = planks.filter((p) => p === 'broken').length;
  const hearts = Math.max(0, LIVES - broken);
  const q = questions[index];
  const answered = picked !== null;
  const correct = answered && !!q && picked === q.word.id;
  const over = placed >= target || broken >= LIVES || index + 1 >= questions.length;
  const islandLevel = levelForLives(hearts);
  const progress = target > 0 ? (placed / target) * 100 : 0;
  const summary = summarizeBridge(answersHistory);

  const choose = useCallback(
    (opt: VocabWord) => {
      if (!q || picked !== null || pausedRef.current) return;
      if (eliminated.includes(opt.id)) return;

      setPicked(opt.id);
      const isRight = opt.id === q.word.id;
      setAnswersHistory((prev) => [...prev, { correct: isRight }]);

      if (isRight) {
        const nextPlaced = placed + 1;
        const points = planScore(tracker.combo + 1, usedFiftyThisQuestion);
        const c = tracker.hit(points);
        setCombo(c);
        setBestStreak((b) => Math.max(b, c));
        setScore(tracker.score);
        setPlanks((p) => [...p, 'ok']);
        onStatsUpdateRef.current(StorageService.recordWordSuccess(q.word.id, c));
        soundService.playVictorySound();
        haptic(15);

        if (nextPlaced >= target) {
          notifyRef.current({
            kind: 'finish',
            title: tRef.current('Sang bờ an toàn!'),
            detail: q.word.collocation,
            delta: points,
          });
        } else if (c === 3 || c === 5) {
          notifyRef.current({
            kind: 'streak',
            title: tRef.current('Chuỗi ×{n}!', { n: c }),
            detail: q.word.collocation,
            delta: points,
          });
        } else {
          notifyRef.current({
            kind: 'good',
            title: tRef.current('Ván chắc!'),
            detail: q.word.collocation,
            delta: points,
          });
        }

        if (shouldAutoAdvance(isRight)) {
          if (autoAdvanceTimerRef.current) clearTimeout(autoAdvanceTimerRef.current);
          autoAdvanceTimerRef.current = setTimeout(() => {
            autoAdvanceTimerRef.current = null;
            if (pausedRef.current || finishedRef.current) return;
            nextRef.current();
          }, AUTO_ADVANCE_MS);
        }
      } else {
        const nextBroken = broken + 1;
        tracker.miss(q.word);
        setCombo(0);
        setPlanks((p) => [...p, 'broken']);
        setJustBrokenPlank(placed);
        setShakeScene(true);
        setTimeout(() => setShakeScene(false), 500);
        onStatsUpdateRef.current(StorageService.recordWordError(q.word.id));
        soundService.playErrorSound();
        haptic([30, 20, 30]);

        if (nextBroken >= LIVES) {
          notifyRef.current({
            kind: 'bad',
            title: tRef.current('Cầu sập!'),
            detail: tRef.current('Đáp án: {w}', { w: q.word.word }),
            delta: 0,
          });
        } else if (LIVES - nextBroken === 1) {
          notifyRef.current({
            kind: 'warn',
            title: tRef.current('Chỉ còn 1 ván dự phòng!'),
            detail: tRef.current('Đáp án: {w}', { w: q.word.word }),
            delta: 0,
          });
        } else {
          notifyRef.current({
            kind: 'life',
            title: tRef.current('Ván gãy!'),
            detail: tRef.current('Đáp án: {w}', { w: q.word.word }),
            delta: 0,
          });
        }
      }
    },
    [q, picked, eliminated, placed, target, tracker, usedFiftyThisQuestion, broken]
  );

  const next = useCallback(() => {
    if (autoAdvanceTimerRef.current) {
      clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
    if (finishedRef.current) return;
    const nowOver = placed >= target || broken >= LIVES || index + 1 >= questions.length;
    if (!nowOver) {
      setIndex((i) => i + 1);
      setPicked(null);
      setEliminated([]);
      setUsedFiftyThisQuestion(false);
      setJustBrokenPlank(null);
      return;
    }
    finishedRef.current = true;
    onFinishRoundRef.current(
      tracker.result(performance.now(), { gameOver: broken >= LIVES })
    );
  }, [placed, broken, target, index, questions.length, tracker]);

  useEffect(() => {
    nextRef.current = next;
  });

  const applyFifty = useCallback(() => {
    if (pausedRef.current || !q || picked !== null || fiftyRemaining <= 0 || eliminated.length > 0) {
      return;
    }
    const toEliminate = pickEliminations(q.options, q.word.id);
    if (toEliminate.length > 0) {
      setEliminated(toEliminate);
      setFiftyRemaining((r) => r - 1);
      setUsedFiftyThisQuestion(true);
      soundService.playShootSound();
      haptic(10);
      notifyRef.current({
        kind: 'info',
        title: tRef.current('Đã loại 2 lựa chọn sai'),
      });
    }
  }, [q, picked, fiftyRemaining, eliminated.length]);

  const listenCollocation = useCallback(() => {
    if (pausedRef.current || !q) return;
    soundService.speakWord(q.word.collocation ?? q.word.word);
    haptic(10);
    notifyRef.current({
      kind: 'info',
      title: tRef.current('Phát âm cụm từ'),
    });
  }, [q]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (pausedRef.current || !q || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        if (answered) {
          if (autoAdvanceTimerRef.current) {
            clearTimeout(autoAdvanceTimerRef.current);
            autoAdvanceTimerRef.current = null;
          }
          next();
        }
      } else if (!answered) {
        if (/^[1-4]$/.test(e.key)) {
          const opt = q.options[Number(e.key) - 1];
          if (opt && !eliminated.includes(opt.id)) {
            choose(opt);
          }
        } else if (e.key === 'h' || e.key === 'H') {
          e.preventDefault();
          applyFifty();
        } else if (e.key === 'l' || e.key === 'L') {
          e.preventDefault();
          listenCollocation();
        }
      } else {
        if (e.key === 'l' || e.key === 'L') {
          e.preventDefault();
          listenCollocation();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [q, answered, eliminated, choose, next, applyFifty, listenCollocation]);

  if (!q) {
    return (
      <main className="animate-fade-in mx-auto flex w-full max-w-2xl flex-1 flex-col px-4 py-8 sm:px-6">
        <button
          type="button"
          onClick={onExit}
          className="inline-flex items-center gap-1.5 self-start rounded-full bg-surface px-3.5 py-1.5 text-sm font-semibold text-muted hover:text-ink active:scale-95"
        >
          <X className="h-4 w-4" />
          {t('Thoát')}
        </button>
        <p className="mt-10 rounded-2xl border border-line bg-surface p-6 text-center text-muted">
          {t('Không có đủ cụm từ phù hợp trong chủ đề này.')}
        </p>
      </main>
    );
  }

  const { before, token, after } = q.parts;

  return (
    <main className="animate-fade-in mx-auto flex w-full max-w-5xl flex-1 flex-col px-3 py-4 sm:px-6 lg:h-screen lg:overflow-hidden lg:py-3">
      {/* Hàng đầu: Nút thoát, Dynamic Island, Bộ đếm câu */}
      <div className="relative flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <button
          type="button"
          onClick={onExit}
          className="inline-flex h-9 items-center gap-1.5 rounded-full bg-surface px-3.5 text-sm font-semibold text-muted transition hover:text-ink active:scale-95 shadow-xs"
        >
          <X className="h-4 w-4" />
          {t('Thoát')}
        </button>

        <div className="max-sm:order-3 max-sm:flex max-sm:w-full max-sm:justify-center sm:absolute sm:left-1/2 sm:top-0 sm:-translate-x-1/2">
          <GameStatusIsland
            testIdPrefix="br"
            ariaLabel={t('Trạng thái trò chơi')}
            left={<IslandLives lives={hearts} max={LIVES} />}
            center={<IslandChip>{t('Ván {placed}/{target}', { placed, target })}</IslandChip>}
            score={score}
            level={islandLevel}
            progress={progress}
            progressColor="#c58b4a"
            notice={notice}
          />
        </div>

        <div className="flex items-center gap-3 text-sm font-semibold tabular-nums text-ink">
          <span>{t('Câu {i}/{n}', { i: index + 1, n: questions.length })}</span>
        </div>
      </div>

      {/* Lưới Bento 1 màn hình: Cột trái (Cảnh cầu + Đề + Lựa chọn) | Cột phải (Quyền trợ giúp + 6 widget) */}
      <div className="mt-3 lg:mt-10 grid gap-3 lg:min-h-0 lg:flex-1 lg:grid-cols-12 lg:gap-4">
        {/* Cột trái: Khu chơi chính */}
        <section className="flex flex-col justify-between rounded-[36px] bg-surface p-4 shadow-card lg:col-span-8 xl:col-span-8 lg:min-h-0">
          <BridgeScene
            target={target}
            placed={placed}
            broken={broken}
            maxBroken={LIVES}
            justBrokenPlank={justBrokenPlank}
            shake={shakeScene}
          />

          {/* Câu hỏi cụm từ cloze */}
          <div className="mt-3 flex-1 flex flex-col justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-muted">
                {t('Chọn từ để hoàn thành cụm từ')}
              </p>

              <p
                data-qid={q.word.id}
                className="mt-3 text-center text-3xl font-bold text-ink sm:text-4xl"
              >
                {before}
                <span
                  className={`mx-1.5 inline-block min-w-28 rounded-2xl border-2 border-dashed px-3.5 py-1 align-baseline transition-all ${
                    answered
                      ? correct
                        ? 'border-ok bg-ok/15 text-ok'
                        : 'border-bad bg-bad/15 text-bad'
                      : 'border-line bg-soft text-muted'
                  }`}
                >
                  {answered ? token : '＿＿＿'}
                </span>
                {after}
              </p>

              <p className="mt-2 text-center text-sm font-semibold text-muted">
                {t('Gợi ý nghĩa')}:{' '}
                <span className="text-ink font-bold">{meaning(q.word)}</span>
              </p>
            </div>

            {/* 4 Lựa chọn */}
            <div
              className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3"
              aria-label={t('Các lựa chọn')}
            >
              {q.options.map((opt, i) => {
                const isPicked = picked === opt.id;
                const isAnswer = opt.id === q.word.id;
                const isElim = eliminated.includes(opt.id);

                let btnClass =
                  'border-line bg-soft text-ink hover:-translate-y-0.5 hover:border-brand/60 active:scale-95';
                if (isElim) {
                  btnClass =
                    'border-dashed border-line/30 bg-soft/30 text-muted/30 line-through opacity-30 cursor-not-allowed';
                } else if (answered) {
                  if (isPicked && !isAnswer) {
                    btnClass = 'border-bad bg-bad/15 text-bad fc-shake';
                  } else if (isAnswer) {
                    btnClass = `border-ok bg-ok/15 text-ok br-option-correct ${
                      !correct ? 'br-option-pulse' : ''
                    }`;
                  } else {
                    btnClass = 'border-line/40 bg-surface text-muted opacity-40';
                  }
                }

                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => choose(opt)}
                    disabled={answered || isElim}
                    className={`flex items-center rounded-[22px] border-2 px-4 py-3 text-base font-bold transition shadow-xs ${btnClass}`}
                  >
                    <span className="mr-2.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface text-xs font-extrabold text-muted shadow-xs">
                      {i + 1}
                    </span>
                    {opt.word}
                  </button>
                );
              })}
            </div>

            {/* Hộp phản hồi (role="status") */}
            {answered && (
              <div
                role="status"
                className={`mt-4 rounded-2xl p-3.5 text-sm transition-all ${
                  correct
                    ? 'bg-ok/10 border border-ok/30'
                    : 'bg-bad/10 border border-bad/30'
                }`}
              >
                <p
                  className={`flex items-center gap-2 font-extrabold ${
                    correct ? 'text-ok' : 'text-bad'
                  }`}
                >
                  {correct ? <Check className="h-4 w-4" /> : <X className="h-4 w-4" />}
                  {correct
                    ? t('Ván chắc chắn!')
                    : t('Ván gãy rồi! Đáp án là "{w}".', { w: q.word.word })}
                </p>
                <p className="mt-1 text-ink">
                  <span className="font-bold text-brand">{q.word.collocation}</span> ·{' '}
                  {meaning(q.word)}
                </p>
              </div>
            )}

            {/* Nút Câu tiếp / Xem kết quả */}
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
                  className="mt-3 ml-auto inline-flex h-11 items-center gap-2 rounded-full bg-brand px-6 text-sm font-bold text-white shadow-md transition hover:brightness-110 active:scale-95"
                >
                  <span>{over ? t('Xem kết quả (Enter)') : t('Câu tiếp (Enter)')}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              ) : (
                <div className="mt-3 h-11" aria-hidden="true" />
              )
            )}
          </div>
        </section>

        {/* Cột phải: Quyền trợ giúp & Lưới 6 widget Bento */}
        <aside className="flex flex-col gap-3 lg:col-span-4 xl:col-span-4 lg:min-h-0">
          {/* Thanh quyền trợ giúp */}
          <div className="flex items-center justify-between rounded-2xl bg-surface p-2.5 shadow-card">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={applyFifty}
                disabled={answered || fiftyRemaining <= 0 || eliminated.length > 0}
                aria-label={t('Trợ giúp 50:50 (phím H)')}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-soft px-3.5 text-xs font-bold text-ink transition hover:bg-line active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Sparkles className="h-3.5 w-3.5 text-brand" />
                <span>50:50 (H)</span>
                <span className="ml-1 rounded-full bg-surface px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums">
                  {fiftyRemaining}
                </span>
              </button>
            </div>

            <button
              type="button"
              onClick={listenCollocation}
              aria-label={t('Nghe cụm từ')}
              title={`${t('Nghe cụm từ')} (L)`}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-soft text-ink transition hover:bg-line active:scale-95"
            >
              <Volume2 className="h-4 w-4" />
            </button>
          </div>

          {/* Lưới 6 widget thông số Bento */}
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            {/* 1: br-stat-placed */}
            <div
              data-testid="br-stat-placed"
              className="flex flex-col justify-between rounded-[26px] bg-surface p-3 shadow-card"
            >
              <WidgetLabel>{t('Đã đặt')}</WidgetLabel>
              <span className="text-sm font-extrabold tabular-nums text-ink sm:text-base">
                {placed} / {target}
              </span>
            </div>

            {/* 2: br-stat-lives */}
            <div
              data-testid="br-stat-lives"
              aria-label={`${hearts} ${t('mạng')}`}
              className="flex flex-col justify-between rounded-[26px] bg-surface p-3 shadow-card"
            >
              <WidgetLabel>{t('Mạng còn lại')}</WidgetLabel>
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-extrabold tabular-nums text-ink sm:text-base">
                  {hearts} / {LIVES}
                </span>
                <div className="flex gap-0.5">
                  {Array.from({ length: LIVES }, (_, i) => (
                    <Heart
                      key={i}
                      className={`h-3.5 w-3.5 ${
                        i < hearts ? 'fill-bad text-bad' : 'text-line'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* 3: br-stat-accuracy */}
            <div
              data-testid="br-stat-accuracy"
              className="flex flex-col justify-between rounded-[26px] bg-surface p-3 shadow-card"
            >
              <WidgetLabel>{t('Chính xác')}</WidgetLabel>
              <div className="flex items-center gap-2">
                <div aria-hidden="true">
                  <Ring value={summary.accuracy / 100} size={28} stroke={3} color="var(--ok)">
                    <span className="text-[9px] font-bold text-ink">
                      {summary.accuracy}%
                    </span>
                  </Ring>
                </div>
                <span className="text-xs font-semibold tabular-nums text-muted">
                  {summary.placed}/{summary.total}
                </span>
              </div>
            </div>

            {/* 4: br-stat-streak */}
            <div
              data-testid="br-stat-streak"
              className={`flex flex-col justify-between rounded-[26px] p-3 shadow-card transition-colors ${
                combo >= 3 ? 'bg-[#FFD60A] text-[#1C1400]' : 'bg-surface text-ink'
              }`}
            >
              <WidgetLabel className={combo >= 3 ? '!text-[#1C1400]/70' : ''}>
                {t('Chuỗi')}
              </WidgetLabel>
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-extrabold tabular-nums sm:text-base">
                  {combo >= 2 ? `×${combo}` : combo}
                </span>
                <span className="text-[10px] font-semibold opacity-75 tabular-nums">
                  {t('Tốt nhất ×{n}', { n: bestStreak })}
                </span>
              </div>
            </div>

            {/* 5: br-stat-xp */}
            <div
              data-testid="br-stat-xp"
              className="flex flex-col justify-between rounded-[26px] bg-surface p-3 shadow-card"
            >
              <WidgetLabel>{t('XP')}</WidgetLabel>
              <span className="text-sm font-extrabold tabular-nums text-ink sm:text-base">
                +{formatInt(tracker.xp, locale)}
              </span>
            </div>

            {/* 6: br-stat-hints */}
            <div
              data-testid="br-stat-hints"
              className="flex flex-col justify-between rounded-[26px] bg-surface p-3 shadow-card"
            >
              <WidgetLabel>{t('Trợ giúp còn')}</WidgetLabel>
              <span className="text-sm font-extrabold tabular-nums text-ink sm:text-base">
                {fiftyRemaining} / {FIFTY_HINTS_MAX}
              </span>
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
};

export default BridgeGame;
