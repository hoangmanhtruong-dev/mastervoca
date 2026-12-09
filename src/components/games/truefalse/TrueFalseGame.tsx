'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import './truefalse.css';
import type { GameProps } from '@/games/types';
import { StorageService } from '@/services/storageService';
import { soundService } from '@/services/soundService';
import { useLocale } from '@/i18n/LocaleProvider';
import { prioritizeWords } from '@/lib/learning/questions';
import { RoundTracker } from '@/lib/learning/roundTracker';
import { Ring, WidgetLabel } from '@/components/widgets/primitives';
import {
  GameStatusIsland,
  IslandTimer,
  IslandStreak,
} from '@/components/island/GameStatusIsland';
import { useIslandNotice } from '@/hooks/useIslandNotice';
import { Check, Flame, SkipForward, X } from 'lucide-react';
import {
  canAwardTimeBonus,
  CRITICAL_AT,
  levelFor,
  MAX_BONUS_TIERS,
  multiplierFor,
  nextQuestion,
  pointsFor,
  ROUND_SECONDS,
  SKIPS,
  speedBonus,
  summarize,
  tierUp,
  TIME_BONUS_PER_TIER,
  type TFAnswerRecord,
  type TFQuestion,
  WARN_AT,
} from '@/lib/games/trueFalse';

function haptic(pattern: number | number[]) {
  try {
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    navigator.vibrate(pattern);
  } catch {
    // bỏ qua nếu trình duyệt không hỗ trợ
  }
}

/**
 * Trò "Đúng sai tốc độ": 60 giây, Dynamic Island, hiệu ứng bento, ← (sai) hoặc → (đúng).
 */
const TrueFalseGame: React.FC<GameProps> = ({
  words,
  stats,
  paused = false,
  onStatsUpdate,
  onFinishRound,
  onExit,
}) => {
  const { t, meaning } = useLocale();
  const [order] = useState(() => prioritizeWords(words, stats));
  const [tracker] = useState(() => new RoundTracker());
  const [started, setStarted] = useState(false);
  const [index, setIndex] = useState(0);
  const [question, setQuestion] = useState<TFQuestion | null>(() =>
    order.length >= 2 ? nextQuestion(order, 0) : null
  );

  const [timeLeft, setTimeLeft] = useState<number>(ROUND_SECONDS);
  const [timeLimit, setTimeLimit] = useState<number>(ROUND_SECONDS);
  const [bonusTimeAdded, setBonusTimeAdded] = useState(0);
  const [bonusTiersAwarded, setBonusTiersAwarded] = useState(0);
  const [streak, setStreak] = useState(0);
  const [score, setScore] = useState(0);
  const [skipsLeft, setSkipsLeft] = useState(SKIPS);
  const [answers, setAnswers] = useState<TFAnswerRecord[]>([]);
  const [multFlashed, setMultFlashed] = useState(false);
  const [leaving, setLeaving] = useState<{
    question: TFQuestion;
    direction: 'left' | 'right';
    ok: boolean;
  } | null>(null);

  const { notice, notify } = useIslandNotice();

  const okWords = useRef(new Set<string>());
  const badWords = useRef(new Set<string>());
  const finished = useRef(false);
  const pausedRef = useRef(paused);
  const liveTimeLeft = useRef<number>(ROUND_SECONDS);
  const timeLimitRef = useRef<number>(ROUND_SECONDS);
  const lastTickRef = useRef<number>(ROUND_SECONDS);
  const bonusTiersAwardedRef = useRef(0);
  const questionStartRef = useRef<number>(0);
  const leavingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const multFlashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Mẫu "ref chứa bản mới nhất" để timer không phụ thuộc định danh callback từ cha hay i18n
  const lastTimeRef = useRef<number>(0);
  const onFinishRoundRef = useRef(onFinishRound);
  const onStatsUpdateRef = useRef(onStatsUpdate);
  const notifyRef = useRef(notify);
  const tRef = useRef(t);
  const finishRef = useRef<() => void>(() => {});

  const finish = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    onFinishRoundRef.current(
      tracker.result(performance.now(), {
        wordsLearned: okWords.current.size,
        score: tracker.score,
      })
    );
  }, [tracker]);

  useEffect(() => {
    pausedRef.current = paused;
    onFinishRoundRef.current = onFinishRound;
    onStatsUpdateRef.current = onStatsUpdate;
    notifyRef.current = notify;
    tRef.current = t;
    finishRef.current = finish;
  });

  // Bộ đếm thời gian
  useEffect(() => {
    if (!started) return;
    if (lastTimeRef.current === 0) {
      lastTimeRef.current = performance.now();
    }
    const id = setInterval(() => {
      const now = performance.now();
      const dt = Math.min(250, now - lastTimeRef.current);
      lastTimeRef.current = now;

      if (pausedRef.current || document.hidden || finished.current) return;

      const next = Math.max(0, liveTimeLeft.current - dt / 1000);
      liveTimeLeft.current = next;
      setTimeLeft(next);

      const prevSec = lastTickRef.current;
      const nextSec = Math.ceil(next);

      if (nextSec < prevSec) {
        lastTickRef.current = nextSec;
        for (let s = prevSec - 1; s >= nextSec; s--) {
          if (s === WARN_AT) {
            notifyRef.current({
              kind: 'warn',
              title: tRef.current('Sắp hết giờ!'),
              detail: tRef.current('Còn {n} giây', { n: WARN_AT }),
            });
            haptic(30);
          } else if (s > 0 && s <= CRITICAL_AT) {
            soundService.playShootSound();
            haptic(12);
          }
        }
      }

      if (next <= 0 && !finished.current) {
        notifyRef.current({
          kind: 'timeout',
          title: tRef.current('Hết giờ!'),
          detail: tRef.current('{n} câu đúng', { n: okWords.current.size }),
        });
        soundService.playErrorSound();
        haptic([60, 40, 60]);
        finishRef.current();
      }
    }, 100);

    return () => clearInterval(id);
  }, [started]);

  useEffect(() => {
    return () => {
      if (leavingTimer.current) clearTimeout(leavingTimer.current);
      if (multFlashTimer.current) clearTimeout(multFlashTimer.current);
    };
  }, []);

  const start = useCallback(() => {
    if (order.length < 2) return;
    const now = performance.now();
    tracker.begin(now);
    questionStartRef.current = now;
    lastTimeRef.current = now;
    bonusTiersAwardedRef.current = 0;
    setBonusTiersAwarded(0);
    setStarted(true);
  }, [order.length, tracker]);

  const answer = useCallback(
    (saysTrue: boolean) => {
      if (!started || !question || finished.current || pausedRef.current) return;

      const answerSeconds = Math.max(0.1, (performance.now() - questionStartRef.current) / 1000);
      const ok = saysTrue === question.isTrue;
      const id = question.word.id;
      const bonus = ok ? speedBonus(answerSeconds) : 0;
      const basePts = pointsFor(streak);
      const pts = ok ? basePts + bonus : 0;

      const newRecord: TFAnswerRecord = { ok, seconds: answerSeconds };
      setAnswers((prev) => [...prev, newRecord]);

      if (ok) {
        const nextStreak = streak + 1;
        const combo = tracker.hit(pts);
        setStreak(nextStreak);
        setScore(tracker.score);
        soundService.playHitSound(combo);
        haptic([10, 30, 10]);

        if (!okWords.current.has(id)) {
          okWords.current.add(id);
          onStatsUpdateRef.current(StorageService.recordWordSuccess(id, combo));
        }

        const isTierUp = tierUp(streak, nextStreak);
        if (isTierUp) {
          const canAward = canAwardTimeBonus(bonusTiersAwardedRef.current);
          if (canAward) {
            bonusTiersAwardedRef.current += 1;
            setBonusTiersAwarded(bonusTiersAwardedRef.current);
            liveTimeLeft.current = Math.min(
              ROUND_SECONDS + MAX_BONUS_TIERS * TIME_BONUS_PER_TIER,
              liveTimeLeft.current + TIME_BONUS_PER_TIER
            );
            setTimeLeft(liveTimeLeft.current);
            lastTickRef.current = Math.ceil(liveTimeLeft.current);
            timeLimitRef.current = Math.min(
              ROUND_SECONDS + MAX_BONUS_TIERS * TIME_BONUS_PER_TIER,
              timeLimitRef.current + TIME_BONUS_PER_TIER
            );
            setTimeLimit(timeLimitRef.current);
            setBonusTimeAdded((b) => b + TIME_BONUS_PER_TIER);
          }

          setMultFlashed(true);
          if (multFlashTimer.current) clearTimeout(multFlashTimer.current);
          multFlashTimer.current = setTimeout(() => setMultFlashed(false), 800);

          const nextMultiplier = multiplierFor(nextStreak);
          let detail: string | undefined;
          if (canAward) {
            detail = bonus > 0 ? `${t('+3 giây')} · ${t('Nhanh! +25')}` : t('+3 giây');
          } else {
            detail = bonus > 0 ? t('Nhanh! +25') : undefined;
          }

          notify({
            kind: 'streak',
            title: t('Nhân ×{n}!', { n: nextMultiplier }),
            detail,
            delta: pts,
          });
        } else {
          let detail: string | undefined;
          if (nextStreak >= 3 && bonus === 25) {
            detail = `${t('Chuỗi ×{n}', { n: nextStreak })} · ${t('Nhanh! +25')}`;
          } else if (nextStreak >= 3) {
            detail = t('Chuỗi ×{n}', { n: nextStreak });
          } else if (bonus === 25) {
            detail = t('Nhanh! +25');
          }

          notify({
            kind: 'good',
            title: t('Chính xác!'),
            detail,
            delta: pts,
          });
        }
      } else {
        tracker.miss(question.word);
        setStreak(0);
        soundService.playErrorSound();
        haptic(45);

        if (!badWords.current.has(id)) {
          badWords.current.add(id);
          onStatsUpdateRef.current(StorageService.recordWordError(id));
        }

        notify({
          kind: 'bad',
          title: t('Sai rồi'),
          detail: meaning(question.word),
          delta: 0,
        });
      }

      setLeaving({
        question,
        direction: saysTrue ? 'right' : 'left',
        ok,
      });
      if (leavingTimer.current) clearTimeout(leavingTimer.current);
      leavingTimer.current = setTimeout(() => setLeaving(null), 280);

      const nextIndex = index + 1;
      setIndex(nextIndex);
      setQuestion(nextQuestion(order, nextIndex));
      questionStartRef.current = performance.now();
    },
    [started, question, streak, tracker, index, order, notify, meaning, t]
  );

  const skip = useCallback(() => {
    if (!started || !question || finished.current || pausedRef.current || skipsLeft <= 0) return;

    setSkipsLeft((s) => s - 1);
    soundService.playShootSound();
    haptic(10);

    notify({
      kind: 'info',
      title: t('Bỏ qua câu'),
    });

    const nextIndex = index + 1;
    setIndex(nextIndex);
    setQuestion(nextQuestion(order, nextIndex));
    questionStartRef.current = performance.now();
  }, [started, question, skipsLeft, index, order, notify, t]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (pausedRef.current) return;

      if (!started) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          start();
        }
        return;
      }

      if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') {
        e.preventDefault();
        answer(false);
      } else if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') {
        e.preventDefault();
        answer(true);
      } else if (e.key === 's' || e.key === 'S' || e.key === 'ArrowUp') {
        e.preventDefault();
        skip();
      }
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [started, start, answer, skip]);

  if (!question || order.length < 2) {
    return (
      <main className="animate-fade-in mx-auto flex w-full max-w-xl flex-1 flex-col px-4 py-8 sm:px-6">
        <p className="mt-10 rounded-2xl border border-line bg-surface p-6 text-center text-muted">
          {t('Cần ít nhất 2 từ để chơi trò này.')}
        </p>
      </main>
    );
  }

  const summary = summarize(answers);
  const mult = multiplierFor(streak);
  const currentLevel = levelFor(timeLeft);

  return (
    <main className="animate-fade-in mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 py-4 sm:px-6 lg:h-screen lg:overflow-hidden lg:py-3">
      {/* Hàng đầu: Nút Thoát, Dynamic Island, Số câu */}
      <div className="relative flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <button
          type="button"
          onClick={onExit}
          className="inline-flex h-9 items-center gap-1.5 rounded-full bg-surface px-3.5 text-sm font-semibold text-muted transition hover:text-ink active:scale-95"
        >
          <X className="h-4 w-4" />
          {t('Thoát')}
        </button>

        <div className="max-sm:order-3 max-sm:flex max-sm:w-full max-sm:justify-center sm:absolute sm:left-1/2 sm:top-0 sm:-translate-x-1/2">
          <GameStatusIsland
            testIdPrefix="tf"
            ariaLabel={t('Trạng thái trò chơi')}
            left={
              <IslandTimer
                seconds={Math.ceil(timeLeft)}
                limit={timeLimit}
                level={currentLevel}
                label={t('Thời gian còn lại')}
              />
            }
            center={
              <IslandStreak
                combo={streak}
                level={mult >= 5 ? 'blaze' : mult >= 3 ? 'hot' : mult >= 2 ? 'warm' : 'none'}
              />
            }
            score={score}
            level={currentLevel}
            tickKey={Math.ceil(timeLeft)}
            progress={(timeLeft / timeLimit) * 100}
            notice={notice}
          />
        </div>

        <span className="text-sm font-semibold tabular-nums text-ink">
          {t('Câu {n}', { n: answers.length + 1 })}
        </span>
      </div>

      {!started ? (
        <div className="flex flex-1 items-center justify-center py-8">
          <div className="w-full max-w-md rounded-[36px] bg-surface p-8 text-center shadow-card">
            <h2 className="text-2xl font-extrabold text-brand sm:text-3xl">
              {t('Đúng sai tốc độ')}
            </h2>
            <p className="mx-auto mt-4 text-sm leading-relaxed text-muted">
              {t(
                'Từ và nghĩa có khớp nhau không? Bấm ← sai hoặc → đúng trong 60 giây, chuỗi đúng càng dài điểm nhân càng cao.'
              )}
            </p>
            <button
              type="button"
              onClick={start}
              className="mt-6 inline-flex h-12 items-center justify-center rounded-full bg-[#2B5CFF] px-8 text-base font-bold text-white shadow-sm transition hover:brightness-110 active:scale-95"
            >
              {t('Bắt đầu')} (Enter)
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-3 lg:mt-10 flex flex-1 flex-col gap-4 overflow-y-auto lg:min-h-0 lg:flex-row lg:gap-6 lg:overflow-hidden">
          {/* Cột trái (rộng ~ 2/3): Thanh thời gian + Thẻ câu hỏi + Nút Đúng/Sai + Nút Bỏ qua */}
          <div className="flex flex-1 flex-col justify-between gap-3 lg:min-h-0 lg:w-2/3">
            {/* Thanh thời gian mảnh */}
            <div>
              <div
                role="progressbar"
                aria-valuenow={Math.ceil(timeLeft)}
                aria-valuemin={0}
                aria-valuemax={timeLimit}
                aria-label={t('Thời gian còn lại')}
                className="h-2 w-full overflow-hidden rounded-full bg-line"
              >
                <div
                  className={`h-full rounded-full transition-[width] duration-100 ${
                    currentLevel === 'critical'
                      ? 'bg-bad'
                      : currentLevel === 'warn'
                      ? 'bg-[#FF9F0A]'
                      : 'bg-accent'
                  }`}
                  style={{
                    width: `${Math.max(0, Math.min(100, (timeLeft / timeLimit) * 100))}%`,
                  }}
                />
              </div>
            </div>

            {/* Thẻ câu hỏi lớn với hiệu ứng bay ra / trượt vào */}
            <div className="relative flex flex-1 flex-col lg:min-h-0">
              {leaving && (
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-0 z-10 flex flex-col justify-center rounded-[36px] border-2 bg-surface p-6 text-center shadow-card sm:p-8 ${
                    leaving.direction === 'right' ? 'tf-leave-right' : 'tf-leave-left'
                  } ${leaving.ok ? 'tf-correct-glow border-ok' : 'fc-shake fc-miss-glow border-bad'}`}
                >
                  <h2 className="text-4xl font-extrabold tracking-tight text-brand sm:text-5xl lg:text-[52px]">
                    {leaving.question.word.word}
                  </h2>
                  <p className="mt-1 font-mono text-sm text-accent sm:text-base">
                    {leaving.question.word.ipa}
                  </p>
                  <div className="mx-auto my-4 h-px w-16 bg-line sm:my-5" />
                  <p
                    className="min-h-14 text-xl font-bold leading-snug sm:text-2xl"
                    style={{ color: 'var(--meaning)' }}
                  >
                    {meaning(leaving.question.shown)}
                  </p>
                  {leaving.ok ? (
                    <div className="tf-check-badge absolute right-5 top-5 flex h-10 w-10 items-center justify-center rounded-full bg-ok/15 text-ok">
                      <Check className="h-6 w-6" />
                    </div>
                  ) : (
                    <div className="absolute right-5 top-5 flex h-10 w-10 items-center justify-center rounded-full bg-bad/15 text-bad">
                      <X className="h-6 w-6" />
                    </div>
                  )}
                </div>
              )}

              <div
                key={index}
                className="tf-enter relative flex flex-1 flex-col justify-center overflow-hidden rounded-[36px] border-2 border-line bg-surface p-6 text-center shadow-card sm:p-8"
                aria-live="polite"
              >
                <h2 className="text-4xl font-extrabold tracking-tight text-brand sm:text-5xl lg:text-[52px]">
                  {question.word.word}
                </h2>
                <p className="mt-1 font-mono text-sm text-accent sm:text-base">
                  {question.word.ipa}
                </p>
                <div className="mx-auto my-4 h-px w-16 bg-line sm:my-5" />
                <p
                  className="min-h-14 text-xl font-bold leading-snug sm:text-2xl"
                  style={{ color: 'var(--meaning)' }}
                >
                  {meaning(question.shown)}
                </p>
              </div>
            </div>

            {/* Hai nút lớn Đúng/Sai */}
            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              <button
                type="button"
                data-testid="tf-btn-false"
                onClick={() => answer(false)}
                className="tf-btn flex h-16 items-center justify-center gap-2 rounded-full border-2 border-bad/40 bg-bad/10 text-base font-extrabold text-bad shadow-sm transition hover:bg-bad/20 active:scale-[0.96]"
              >
                <X className="h-5 w-5" />
                <span>{t('Sai')}</span>
                <kbd className="ml-1 rounded-full bg-surface/80 px-2 py-0.5 font-mono text-xs text-muted shadow-xs">
                  ←
                </kbd>
              </button>

              <button
                type="button"
                data-testid="tf-btn-true"
                onClick={() => answer(true)}
                className="tf-btn flex h-16 items-center justify-center gap-2 rounded-full border-2 border-ok/40 bg-ok/10 text-base font-extrabold text-ok shadow-sm transition hover:bg-ok/20 active:scale-[0.96]"
              >
                <Check className="h-5 w-5" />
                <span>{t('Đúng')}</span>
                <kbd className="ml-1 rounded-full bg-surface/80 px-2 py-0.5 font-mono text-xs text-muted shadow-xs">
                  →
                </kbd>
              </button>
            </div>

            {/* Hàng quyền trợ giúp Bỏ qua (S) */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid="tf-btn-skip"
                onClick={skip}
                disabled={skipsLeft <= 0}
                aria-label={t('Bỏ qua (S)')}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-surface px-4 text-xs font-bold text-ink shadow-sm transition hover:bg-soft active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <SkipForward className="h-3.5 w-3.5 text-accent" />
                <span>{t('Bỏ qua ({n})', { n: skipsLeft })}</span>
                <kbd className="ml-1 rounded bg-soft px-1.5 py-0.5 text-[10px] font-mono text-muted">
                  S
                </kbd>
              </button>
            </div>
          </div>

          {/* Cột phải (~1/3): Lưới 6 widget thông số iOS bento */}
          <div className="grid grid-cols-2 gap-3 lg:w-1/3 lg:auto-rows-min">
            {/* 1. Widget Chính xác */}
            <section
              data-testid="tf-stat-accuracy"
              className="widget flex flex-col items-center justify-center rounded-[26px] p-4 text-center"
            >
              <WidgetLabel>{t('Chính xác')}</WidgetLabel>
              <span className="sr-only">{summary.accuracy}%</span>
              <div className="mt-2" aria-hidden="true">
                <Ring
                  value={summary.accuracy / 100}
                  size={76}
                  stroke={8}
                  color="var(--ok)"
                >
                  <span className="widget-num text-lg text-ink">{summary.accuracy}%</span>
                </Ring>
              </div>
            </section>

            {/* 2. Widget Chuỗi */}
            <section
              data-testid="tf-stat-streak"
              className={`widget flex flex-col justify-between rounded-[26px] p-4 transition-colors ${
                mult >= 2 ? 'widget--yellow' : ''
              }`}
            >
              <div className="flex items-center justify-between">
                <WidgetLabel>{t('Chuỗi')}</WidgetLabel>
                <Flame
                  className="h-4 w-4"
                  style={{
                    color: mult >= 2 ? '#1C1400' : '#FF9F0A',
                  }}
                />
              </div>
              <div className="my-1">
                <span className="widget-num text-3xl font-extrabold">{streak}</span>
              </div>
              <p className="text-[11px] font-semibold opacity-75">
                {t('Tốt nhất ×{n}', { n: summary.bestStreak })}
              </p>
            </section>

            {/* 3. Widget Hệ số nhân */}
            <section
              data-testid="tf-stat-mult"
              className={`widget flex flex-col justify-between rounded-[26px] p-4 ${
                multFlashed ? 'tf-mult-flash' : ''
              }`}
            >
              <div className="flex items-center justify-between">
                <WidgetLabel>{t('Hệ số nhân')}</WidgetLabel>
                <span className="text-xs font-bold text-accent">
                  {mult < 5 ? `${streak % 5}/5` : t('Tối đa')}
                </span>
              </div>
              <div className="my-1">
                <span className="widget-num text-3xl font-extrabold text-brand">
                  ×{mult}
                </span>
              </div>
              <div className="mt-1" aria-hidden="true">
                <div
                  className="h-2 w-full overflow-hidden rounded-full"
                  style={{ background: 'rgb(128 128 128 / 0.22)' }}
                >
                  <div
                    className="bar-x h-full rounded-full"
                    style={{
                      width: `${mult >= 5 ? 100 : (streak % 5) * 20}%`,
                      background: 'var(--accent)',
                    }}
                  />
                </div>
              </div>
            </section>

            {/* 4. Widget Tốc độ */}
            <section
              data-testid="tf-stat-speed"
              className="widget flex flex-col justify-between rounded-[26px] p-4"
            >
              <WidgetLabel>{t('Tốc độ')}</WidgetLabel>
              <div className="my-1">
                <span className="widget-num text-2xl font-extrabold text-ink">
                  {summary.perMinute}{' '}
                  <span className="text-xs font-normal text-muted">{t('câu/phút')}</span>
                </span>
              </div>
              <p className="text-[11px] font-semibold text-muted">
                {summary.answered > 0 ? t('Trung bình {n}s', { n: summary.avgSeconds }) : '—'}
              </p>
            </section>

            {/* 5. Widget Đúng / Sai */}
            <section
              data-testid="tf-stat-correct"
              className="widget flex flex-col justify-between rounded-[26px] p-4"
            >
              <WidgetLabel>{t('Đúng / Sai')}</WidgetLabel>
              <div className="my-1">
                <span className="widget-num text-2xl font-extrabold tabular-nums text-ink">
                  <span className="text-ok">{summary.correct}</span>
                  <span className="text-muted"> / </span>
                  <span className="text-bad">{summary.wrong}</span>
                </span>
              </div>
              <p className="text-[11px] font-semibold text-muted">
                {t('{n} câu đã trả lời', { n: summary.answered })}
              </p>
            </section>

            {/* 6. Widget Thời gian cộng thêm */}
            <section
              data-testid="tf-stat-time"
              className="widget flex flex-col justify-between rounded-[26px] p-4"
            >
              <WidgetLabel>{t('Thời gian cộng thêm')}</WidgetLabel>
              <div className="my-1">
                <span className="widget-num text-2xl font-extrabold text-ok">
                  +{bonusTimeAdded}s
                </span>
              </div>
              <p className="text-[11px] font-semibold text-muted">
                {bonusTiersAwarded >= MAX_BONUS_TIERS
                  ? t('Đã hết lượt cộng giờ')
                  : t('{used}/{max} lần', { used: bonusTiersAwarded, max: MAX_BONUS_TIERS })}
              </p>
            </section>
          </div>
        </div>
      )}
    </main>
  );
};

export default TrueFalseGame;
