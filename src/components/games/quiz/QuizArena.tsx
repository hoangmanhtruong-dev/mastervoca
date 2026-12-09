'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { RoundResult, UserStats, VocabWord } from '@/types/vocab';
import { buildQuizQuestions } from '@/lib/learning/questions';
import { RoundTracker } from '@/lib/learning/roundTracker';
import { soundService } from '@/services/soundService';
import { StorageService } from '@/services/storageService';
import { useLocale } from '@/i18n/LocaleProvider';
import { formatInt } from '@/lib/core/format';
import { Ring, CountUp, WidgetLabel } from '@/components/widgets/primitives';
import {
  answerPoints,
  eliminateOptions,
  LIFELINES,
  maskWord,
  questionSeconds,
  speedBonus,
  STREAK_MILESTONES,
  streakLevel,
  summarize,
  type AnswerRecord,
  WARN_SECONDS,
} from '@/lib/games/quiz';
import { AUTO_ADVANCE_MS, shouldAutoAdvance } from '@/lib/core/autoAdvance';
import { QuizIsland, type QuizNotice } from '@/components/island/QuizIsland';
import {
  ArrowRight,
  Check,
  Flame,
  Headphones,
  HelpCircle,
  Languages,
  Sparkles,
  Type,
  Volume2,
  X,
} from 'lucide-react';

interface QuizArenaProps {
  words: VocabWord[];
  stats: UserStats;
  paused?: boolean;
  onStatsUpdate: (stats: UserStats) => void;
  onFinishRound: (result: RoundResult) => void;
  onExit: () => void;
}

function haptic(pattern: number | number[]) {
  try {
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    navigator.vibrate(pattern);
  } catch {
    // bỏ qua
  }
}

const SPARKS = Array.from({ length: 8 }, (_, i) => i * 45);

export const QuizArena: React.FC<QuizArenaProps> = ({
  words,
  stats,
  paused = false,
  onStatsUpdate,
  onFinishRound,
  onExit,
}) => {
  const { t, locale, meaning } = useLocale();
  const [questions] = useState(() => buildQuizQuestions(words, stats));
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const [result, setResult] = useState<'right' | 'wrong' | null>(null);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [tracker] = useState(() => new RoundTracker());
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Quyền trợ giúp cả ván
  const [fiftyRemaining, setFiftyRemaining] = useState<number>(LIFELINES.fifty);
  const [hintRemaining, setHintRemaining] = useState<number>(LIFELINES.hint);

  // Quyền trợ giúp câu hiện tại
  const [eliminated, setEliminated] = useState<string[]>([]);
  const [hintsUsed, setHintsUsed] = useState(0);

  // Quản lý thời gian câu hiện tại
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const [answers, setAnswers] = useState<AnswerRecord[]>([]);
  const [streakFlashed, setStreakFlashed] = useState(false);

  // Đảo thông báo
  const [notice, setNotice] = useState<QuizNotice | null>(null);
  const noticeSeq = useRef(0);

  const pausedRef = useRef(paused);
  const finishedRef = useRef(false);
  const resultRef = useRef<'right' | 'wrong' | null>(null);
  const onStatsUpdateRef = useRef(onStatsUpdate);
  const onFinishRoundRef = useRef(onFinishRound);
  const onExitRef = useRef(onExit);
  const notifyRef = useRef<(n: Omit<QuizNotice, 'id'>) => void>(() => {});
  const tRef = useRef(t);
  const handleTimeoutRef = useRef<() => void>(() => {});
  const streakTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoAdvanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nextRef = useRef<() => void>(() => {});

  const q = questions[index];
  const limit = q ? questionSeconds(q.type) : 15;

  const live = useRef({
    timeLeft: limit,
    timeLeftMs: limit * 1000,
    secondsUsed: 0,
    index: 0,
  });

  const notify = useCallback((n: Omit<QuizNotice, 'id'>) => {
    noticeSeq.current += 1;
    setNotice({ id: noticeSeq.current, ...n });
  }, []);

  // Xử lý hết giờ của câu hỏi
  const handleTimeout = useCallback(() => {
    if (!q || resultRef.current !== null || finishedRef.current) return;
    setResult('wrong');
    setPicked('__timeout__');
    setTimeLeft(null);
    tracker.miss(q.word);
    setCombo(0);
    onStatsUpdateRef.current(StorageService.recordWordError(q.word.id));
    soundService.playErrorSound();
    haptic([60, 40, 60]);

    const newRecord: AnswerRecord = { ok: false, seconds: limit, points: 0 };
    setAnswers((prev) => [...prev, newRecord]);

    notifyRef.current({
      kind: 'timeout',
      title: tRef.current('Hết giờ!'),
      detail: q.word.word,
    });
  }, [q, limit, tracker]);

  // Cập nhật ref chứa bản mới nhất sau mỗi lần render
  useEffect(() => {
    pausedRef.current = paused;
    onStatsUpdateRef.current = onStatsUpdate;
    onFinishRoundRef.current = onFinishRound;
    onExitRef.current = onExit;
    notifyRef.current = notify;
    tRef.current = t;
    handleTimeoutRef.current = handleTimeout;
  });

  useEffect(() => {
    resultRef.current = result;
  }, [result]);

  // Dọn dẹp timer khi unmount
  useEffect(() => {
    return () => {
      if (streakTimerRef.current) clearTimeout(streakTimerRef.current);
      if (autoAdvanceTimerRef.current) clearTimeout(autoAdvanceTimerRef.current);
    };
  }, []);

  // Khởi tạo tracker
  useEffect(() => {
    tracker.begin(performance.now());
    return () => {
      window.speechSynthesis?.cancel();
    };
  }, [tracker]);

  // Khi sang câu mới: reset đồng hồ và trạng thái trợ giúp câu đó
  useEffect(() => {
    if (!q) return;
    const qLimit = questionSeconds(q.type);
    live.current.timeLeft = qLimit;
    live.current.timeLeftMs = qLimit * 1000;
    live.current.secondsUsed = 0;
    live.current.index = index;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- đồng bộ hoá câu mới
    setTimeLeft(qLimit);
    setPicked(null);
    setTyped('');
    setResult(null);
    setEliminated([]);
    setHintsUsed(0);
    if (autoAdvanceTimerRef.current) {
      clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }

    if (q.type === 'listen') {
      soundService.speakWord(q.word.word);
      inputRef.current?.focus();
    }
  }, [index, q]);

  // Đồng hồ đếm ngược mỗi giây, dùng delta thời gian thực và ref chứa bản mới nhất
  useEffect(() => {
    if (!q) return;
    const qLimit = questionSeconds(q.type);
    live.current.timeLeft = qLimit;
    live.current.timeLeftMs = qLimit * 1000;
    let last = typeof performance !== 'undefined' ? performance.now() : Date.now();
    let lastSec = qLimit;

    const interval = setInterval(() => {
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const dt = Math.min(250, Math.max(0, now - last));
      last = now;

      if (
        pausedRef.current ||
        document.hidden ||
        resultRef.current !== null ||
        finishedRef.current
      ) {
        return;
      }

      live.current.timeLeftMs = Math.max(0, live.current.timeLeftMs - dt);
      const remainingMs = live.current.timeLeftMs;
      const nextSec = Math.ceil(remainingMs / 1000);
      live.current.timeLeft = nextSec;
      live.current.secondsUsed = qLimit - nextSec;

      if (nextSec !== lastSec) {
        const prevSec = lastSec;
        lastSec = nextSec;
        setTimeLeft(nextSec);

        for (let s = prevSec - 1; s >= nextSec; s--) {
          if (s > 0 && s <= WARN_SECONDS) {
            soundService.playShootSound();
            haptic(12);
          }
        }
      }

      if (remainingMs <= 0) {
        handleTimeoutRef.current();
      }
    }, 100);

    return () => clearInterval(interval);
  }, [q]);

  // Trả lời câu hỏi
  const answer = useCallback(
    (ok: boolean, chosen: string) => {
      if (!q || resultRef.current !== null) return;
      const secondsUsed = Math.max(1, limit - (live.current.timeLeft ?? 0));
      setPicked(chosen);
      setResult(ok ? 'right' : 'wrong');
      setTimeLeft(null); // dừng và ẩn đồng hồ đảo

      if (ok) {
        const nextCombo = tracker.combo + 1;
        const pts = answerPoints(nextCombo, secondsUsed, limit, hintsUsed);
        tracker.hit(pts);
        setCombo(nextCombo);
        setScore(tracker.score);
        onStatsUpdateRef.current(StorageService.recordWordSuccess(q.word.id, nextCombo));
        soundService.playVictorySound();
        haptic([10, 30, 10]);

        const newRecord: AnswerRecord = { ok: true, seconds: secondsUsed, points: pts };
        setAnswers((prev) => [...prev, newRecord]);

        // Kiểm tra mốc streak
        const isStreakMilestone = (STREAK_MILESTONES as readonly number[]).includes(nextCombo);
        if (isStreakMilestone) {
          notifyRef.current({
            kind: 'streak',
            title: tRef.current('Chuỗi lửa ×{n}!', { n: nextCombo }),
            detail: tRef.current('Tốt nhất ×{n}', { n: nextCombo }),
            delta: pts,
          });
          setStreakFlashed(true);
          if (streakTimerRef.current) clearTimeout(streakTimerRef.current);
          streakTimerRef.current = setTimeout(() => {
            setStreakFlashed(false);
            streakTimerRef.current = null;
          }, 800);
        } else {
          const bonus = speedBonus(secondsUsed, limit);
          if (bonus > 0) {
            notifyRef.current({
              kind: 'fast',
              title: tRef.current('Nhanh! +{n}', { n: bonus }),
              detail: q.word.word,
              delta: pts,
            });
          } else {
            notifyRef.current({
              kind: 'right',
              title: tRef.current('Chính xác!'),
              detail: q.word.word,
              delta: pts,
            });
          }
        }

        if (shouldAutoAdvance(ok)) {
          if (autoAdvanceTimerRef.current) clearTimeout(autoAdvanceTimerRef.current);
          autoAdvanceTimerRef.current = setTimeout(() => {
            autoAdvanceTimerRef.current = null;
            if (pausedRef.current || finishedRef.current) return;
            nextRef.current();
          }, AUTO_ADVANCE_MS);
        }
      } else {
        tracker.miss(q.word);
        setCombo(0);
        onStatsUpdateRef.current(StorageService.recordWordError(q.word.id));
        soundService.playErrorSound();
        haptic(45);

        const newRecord: AnswerRecord = { ok: false, seconds: secondsUsed, points: 0 };
        setAnswers((prev) => [...prev, newRecord]);

        notifyRef.current({
          kind: 'wrong',
          title: tRef.current('Chưa đúng'),
          detail: q.word.word,
        });
      }
    },
    [q, limit, hintsUsed, tracker]
  );

  // Qua câu tiếp hoặc kết thúc ván
  const next = useCallback(() => {
    if (autoAdvanceTimerRef.current) {
      clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
    if (index + 1 < questions.length) {
      setIndex((i) => i + 1);
      return;
    }
    finishedRef.current = true;
    notifyRef.current({
      kind: 'finish',
      title: tRef.current('Hoàn thành bài kiểm tra!'),
      detail: tRef.current('Hoàn thành {n}/{total} câu', { n: questions.length, total: questions.length }),
    });
    onFinishRoundRef.current(tracker.result(performance.now()));
  }, [index, questions.length, tracker]);

  useEffect(() => {
    nextRef.current = next;
  });

  // Quyền trợ giúp 50:50
  const applyFifty = useCallback(() => {
    if (!q || q.type === 'listen' || result || fiftyRemaining <= 0 || eliminated.length > 0) return;
    const toElim = eliminateOptions(q.options, q.word.id);
    setEliminated(toElim);
    setFiftyRemaining((c) => c - 1);
    soundService.playShootSound();
    haptic(15);
    notifyRef.current({
      kind: 'lifeline',
      title: tRef.current('Trợ giúp 50:50'),
      detail: tRef.current('Đã loại 2 đáp án sai'),
    });
  }, [q, result, fiftyRemaining, eliminated.length]);

  // Quyền trợ giúp Gợi ý chữ
  const applyHint = useCallback(() => {
    if (!q || q.type !== 'listen' || result || hintRemaining <= 0) return;
    setHintsUsed((h) => h + 1);
    setHintRemaining((c) => c - 1);
    soundService.playShootSound();
    haptic(15);
    notifyRef.current({
      kind: 'lifeline',
      title: tRef.current('Gợi ý chữ'),
      detail: tRef.current('Trừ 25 điểm câu này'),
    });
    inputRef.current?.focus();
  }, [q, result, hintRemaining]);

  // Phát âm lại từ
  const speakAgain = useCallback(() => {
    if (!q) return;
    soundService.speakWord(q.word.word);
    haptic(10);
  }, [q]);

  // Phím tắt bàn phím: 1-4, Enter, H, L
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (pausedRef.current || !q) return;

      if (e.key === 'Enter') {
        e.preventDefault();
        if (result) {
          if (autoAdvanceTimerRef.current) {
            clearTimeout(autoAdvanceTimerRef.current);
            autoAdvanceTimerRef.current = null;
          }
          next();
        } else if (q.type === 'listen' && typed.trim()) {
          answer(typed.trim().toLowerCase() === q.word.word.toLowerCase(), 'typed');
        }
        return;
      }

      // Trợ giúp H
      if ((e.key === 'h' || e.key === 'H') && !result) {
        if (q.type === 'listen') {
          applyHint();
        } else {
          applyFifty();
        }
        return;
      }

      // Nghe lại L
      if (e.key === 'l' || e.key === 'L') {
        speakAgain();
        return;
      }

      // Chọn đáp án 1-4
      if (q.type !== 'listen' && !result && /^[1-4]$/.test(e.key)) {
        const opt = q.options[Number(e.key) - 1];
        if (opt && !eliminated.includes(opt.id)) {
          answer(opt.id === q.word.id, opt.id);
        }
      }
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [q, result, typed, eliminated, answer, next, applyFifty, applyHint, speakAgain]);

  if (!q) {
    return (
      <div className="mx-auto flex flex-1 items-center justify-center p-8 text-muted">
        {t('Không có câu hỏi nào.')}
      </div>
    );
  }

  const summary = summarize(answers);
  const Icon = q.type === 'meaning' ? Languages : q.type === 'word' ? Type : Headphones;
  const prompt =
    q.type === 'meaning'
      ? t('Chọn nghĩa đúng của từ')
      : q.type === 'word'
      ? t('Chọn từ tiếng Anh đúng với nghĩa')
      : t('Nghe và gõ lại từ bạn nghe được');

  const optionText = (w: VocabWord) => (q.type === 'meaning' ? meaning(w) : w.word);

  const currentStreakLvl = streakLevel(combo);
  const flameColor =
    currentStreakLvl === 'blaze'
      ? '#FF453A'
      : currentStreakLvl === 'hot'
      ? '#FF9F0A'
      : '#FFD60A';

  return (
    <main className="animate-fade-in mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 py-4 sm:px-6 lg:h-screen lg:overflow-hidden lg:py-3">
      {/* Hàng đầu: Nút Thoát, Dynamic Island, Số câu */}
      <div className="relative flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <button
          onClick={onExit}
          className="inline-flex h-9 items-center gap-1.5 rounded-full bg-surface px-3.5 text-sm font-semibold text-muted transition hover:text-ink active:scale-95"
        >
          <X className="h-4 w-4" />
          {t('Thoát')}
        </button>

        <div className="max-sm:order-3 max-sm:flex max-sm:w-full max-sm:justify-center sm:absolute sm:left-1/2 sm:top-0 sm:-translate-x-1/2">
          <QuizIsland
            timeLeft={timeLeft}
            limit={limit}
            score={score}
            combo={combo}
            index={index}
            total={questions.length}
            notice={notice}
          />
        </div>

        <span className="text-sm font-semibold tabular-nums text-ink">
          {t('Câu {i}/{n}', { i: index + 1, n: questions.length })}
        </span>
      </div>

      {/* Dải tiến độ phân đoạn */}
      <div
        role="progressbar"
        aria-label={t('Tiến độ câu hỏi')}
        aria-valuenow={index + 1}
        aria-valuemin={1}
        aria-valuemax={questions.length}
        className="mt-3 flex h-2 w-full gap-1 overflow-hidden rounded-full"
      >
        {questions.map((_, i) => {
          const ans = answers[i];
          const isCurrent = i === index;
          const bg =
            ans?.ok === true
              ? 'bg-ok'
              : ans?.ok === false
              ? 'bg-bad'
              : isCurrent
              ? 'bg-accent qz-seg-current'
              : 'bg-line';
          return (
            <div
              key={i}
              className={`h-full flex-1 rounded-full transition-all duration-300 ${bg}`}
            />
          );
        })}
      </div>

      {/* Thân trang 2 cột trên desktop */}
      <div className="mt-3 flex flex-1 flex-col gap-4 overflow-y-auto lg:min-h-0 lg:flex-row lg:gap-6 lg:overflow-hidden">
        {/* Cột trái (rộng ~ 2/3): Thẻ câu hỏi và Quyền trợ giúp */}
        <div className="flex flex-1 flex-col justify-between lg:min-h-0 lg:w-2/3">
          <div
            key={index}
            className="qz-enter flex flex-1 flex-col justify-center overflow-y-auto rounded-[36px] bg-surface p-6 shadow-card sm:p-8"
          >
            <div className="my-auto flex w-full flex-col gap-5">
              {/* Tiêu đề loại câu hỏi & đề bài */}
              <div>
                <div className="flex items-center justify-center gap-2 text-xs font-bold uppercase tracking-wider text-muted">
                  <Icon className="h-4 w-4 text-accent" />
                  {prompt}
                </div>

                {/* Nội dung câu hỏi */}
                <div className="mt-4 text-center">
                  {q.type === 'meaning' && (
                    <>
                      <h2 className="text-3xl font-extrabold tracking-tight text-brand sm:text-4xl lg:text-[40px] lg:leading-tight">
                        {q.word.word}
                      </h2>
                      <p className="mt-1 font-mono text-sm text-accent">{q.word.ipa}</p>
                    </>
                  )}
                  {q.type === 'word' && (
                    <h2 className="text-2xl font-extrabold text-brand sm:text-3xl lg:text-[40px] lg:leading-tight">
                      {meaning(q.word)}
                    </h2>
                  )}
                  {q.type === 'listen' && (
                    <div>
                      <button
                        onClick={speakAgain}
                        className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-accent/15 text-accent transition hover:scale-105 active:scale-95"
                        aria-label={t('Nghe lại')}
                      >
                        <Volume2 className="h-8 w-8" />
                      </button>
                      <p className="mt-3 text-sm text-muted">{meaning(q.word)}</p>
                      <p className="mt-2 font-mono text-xl tracking-[0.3em] text-muted sm:text-2xl lg:text-[28px]">
                        {maskWord(q.word.word, hintsUsed)}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Khối tương tác: Ô gõ hoặc Danh sách đáp án */}
              <div>
                {q.type === 'listen' ? (
                  <div className="flex gap-2">
                    <input
                      ref={inputRef}
                      value={typed}
                      onChange={(e) => setTyped(e.target.value)}
                      disabled={!!result}
                      autoComplete="off"
                      autoCapitalize="off"
                      spellCheck={false}
                      placeholder={t('Gõ từ bạn nghe được…')}
                      aria-label={t('Gõ từ bạn nghe được…')}
                      className={`h-12 flex-1 rounded-full border border-line bg-bg px-5 text-lg text-ink outline-none transition focus:border-accent ${
                        result === 'right'
                          ? 'qz-input-right'
                          : result === 'wrong'
                          ? 'fc-shake border-bad bg-bad/5'
                          : ''
                      }`}
                    />
                    <button
                      onClick={() =>
                        typed.trim() &&
                        answer(typed.trim().toLowerCase() === q.word.word.toLowerCase(), 'typed')
                      }
                      disabled={!!result || !typed.trim()}
                      className="h-12 rounded-full bg-brand px-6 text-sm font-bold text-white transition hover:brightness-110 active:scale-95 disabled:opacity-40"
                    >
                      {t('Kiểm tra')}
                    </button>
                  </div>
                ) : (
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {q.options.map((opt, i) => {
                      const isAnswer = opt.id === q.word.id;
                      const isPicked = picked === opt.id;
                      const isEliminated = eliminated.includes(opt.id);

                      let tone = 'border-line bg-soft hover:border-accent hover:bg-surface active:scale-[0.97]';
                      if (isEliminated) {
                        tone = 'opacity-30 line-through cursor-not-allowed border-line bg-surface';
                      } else if (result) {
                        if (isAnswer) {
                          tone =
                            picked === opt.id
                              ? 'qz-correct-pop border-ok bg-ok/10 text-ok'
                              : 'qz-breathe-ok border-ok bg-ok/10 text-ok';
                        } else if (isPicked) {
                          tone = 'fc-shake fc-miss-face border-bad bg-bad/10 text-bad';
                        } else {
                          tone = 'border-line bg-surface opacity-40';
                        }
                      }

                      return (
                        <button
                          key={opt.id}
                          disabled={!!result || isEliminated}
                          onClick={() => answer(isAnswer, opt.id)}
                          className={`group relative flex items-center gap-3 rounded-[22px] border-2 px-4 py-3 text-left text-sm font-semibold text-ink transition ${tone}`}
                        >
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-surface text-xs font-bold text-muted group-hover:text-ink">
                            {result && isAnswer ? (
                              <Check className="h-4 w-4 text-ok" />
                            ) : (
                              i + 1
                            )}
                          </span>
                          <span className="flex-1">{optionText(opt)}</span>

                          {/* Tia sáng khi chọn đúng */}
                          {result === 'right' &&
                            isAnswer &&
                            picked === opt.id &&
                            SPARKS.map((a) => (
                              <span
                                key={a}
                                aria-hidden
                                className="fc-spark"
                                style={{ '--a': `${a}deg` } as React.CSSProperties}
                              />
                            ))}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Hộp phản hồi & Nút câu tiếp */}
              {result && (
                <div
                  className={`qz-enter flex flex-wrap items-center justify-between gap-3 rounded-[22px] p-4 text-sm ${
                    result === 'right' ? 'bg-ok/10 text-ok' : 'bg-bad/10 text-bad'
                  }`}
                  role="status"
                >
                  <div>
                    <p className="font-extrabold">
                      {picked === '__timeout__'
                        ? t('Hết giờ!')
                        : result === 'right'
                        ? t('Chính xác!')
                        : t('Chưa đúng')}
                    </p>
                    <p className="mt-0.5 text-ink">
                      <span className="font-bold">{q.word.word}</span> · {meaning(q.word)}
                    </p>
                    <p className="mt-0.5 text-xs italic text-muted">&quot;{q.word.example}&quot;</p>
                  </div>

                  {!shouldAutoAdvance(result === 'right') ? (
                    <button
                      onClick={() => {
                        if (autoAdvanceTimerRef.current) {
                          clearTimeout(autoAdvanceTimerRef.current);
                          autoAdvanceTimerRef.current = null;
                        }
                        next();
                      }}
                      className="ml-auto inline-flex h-11 items-center gap-2 rounded-full bg-brand px-6 text-sm font-bold text-white transition hover:brightness-110 active:scale-95"
                    >
                      {index + 1 < questions.length
                        ? t('Câu tiếp (Enter)')
                        : t('Xem kết quả (Enter)')}
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  ) : (
                    <div className="ml-auto h-11" aria-hidden="true" />
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Hàng quyền trợ giúp pill dưới thẻ câu hỏi */}
          <div className="mt-3 flex shrink-0 flex-wrap items-center gap-2">
            {q.type !== 'listen' && (
              <button
                type="button"
                onClick={applyFifty}
                disabled={!!result || fiftyRemaining <= 0 || eliminated.length > 0}
                aria-label={t('Trợ giúp 50:50 (phím H)')}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-surface px-4 text-xs font-bold text-ink shadow-sm transition hover:bg-soft active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <HelpCircle className="h-3.5 w-3.5 text-accent" />
                {t('50:50 ({n})', { n: fiftyRemaining })}
              </button>
            )}

            {q.type === 'listen' && (
              <button
                type="button"
                onClick={applyHint}
                disabled={!!result || hintRemaining <= 0}
                aria-label={t('Gợi ý chữ (phím H)')}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-surface px-4 text-xs font-bold text-ink shadow-sm transition hover:bg-soft active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#FFD60A]" />
                {t('Gợi ý ({n})', { n: hintRemaining })}
              </button>
            )}

            <button
              type="button"
              onClick={speakAgain}
              aria-label={t('Nghe lại (phím L)')}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-surface px-4 text-xs font-bold text-ink shadow-sm transition hover:bg-soft active:scale-95"
            >
              <Volume2 className="h-3.5 w-3.5 text-accent" />
              {t('Nghe lại')}
            </button>
          </div>
        </div>

        {/* Cột phải (rộng ~ 1/3): Lưới widget iOS (2 cột) */}
        <div className="grid grid-cols-2 gap-3 lg:w-1/3 lg:auto-rows-min">
          {/* 1. Widget Chính xác */}
          <section
            data-testid="qz-stat-accuracy"
            className="widget flex flex-col items-center justify-center rounded-[26px] p-4 text-center"
          >
            <WidgetLabel>{t('Chính xác')}</WidgetLabel>
            <div className="mt-2">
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
            data-testid="qz-stat-streak"
            className={`widget flex flex-col justify-between rounded-[26px] p-4 transition-colors ${
              combo >= 3 ? 'widget--yellow' : ''
            } ${streakFlashed ? 'qz-streak-flash' : ''}`}
          >
            <div className="flex items-center justify-between">
              <WidgetLabel>{t('Chuỗi')}</WidgetLabel>
              <Flame
                className="h-4 w-4"
                style={{
                  color: combo >= 3 ? '#1C1400' : flameColor,
                }}
              />
            </div>
            <div className="my-1">
              <span className="widget-num text-3xl font-extrabold">{combo}</span>
            </div>
            <p className="text-[11px] font-semibold opacity-75">
              {t('Tốt nhất ×{n}', { n: summary.bestStreak })}
            </p>
          </section>

          {/* 3. Widget Tốc độ */}
          <section
            data-testid="qz-stat-speed"
            className="widget flex flex-col justify-between rounded-[26px] p-4"
          >
            <WidgetLabel>{t('Tốc độ')}</WidgetLabel>
            <div className="my-1">
              <span className="widget-num text-2xl font-extrabold text-ink">
                {t('{n}s', { n: summary.avgSeconds })}
              </span>
            </div>
            <p className="text-[11px] font-semibold text-muted">
              {summary.fastest !== null ? t('Nhanh nhất {n}s', { n: summary.fastest }) : '—'}
            </p>
          </section>

          {/* 4. Widget XP */}
          <section
            data-testid="qz-stat-xp"
            className="widget flex flex-col justify-between rounded-[26px] p-4"
          >
            <WidgetLabel>{t('XP')}</WidgetLabel>
            <div className="my-1">
              <span className="widget-num text-2xl font-extrabold text-brand">
                +<CountUp value={tracker.xp} format={(n) => formatInt(n, locale)} />
              </span>
            </div>
            <p className="text-[11px] font-semibold text-muted">
              {t('Điểm')}: {formatInt(tracker.score, locale)}
            </p>
          </section>

          {/* 5. Widget Đúng / Sai */}
          <section
            data-testid="qz-stat-correct"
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
              {t('Hoàn thành {n}/{total} câu', {
                n: answers.length,
                total: questions.length,
              })}
            </p>
          </section>

          {/* 6. Widget Còn lại */}
          <section
            data-testid="qz-stat-left"
            className="widget flex flex-col justify-between rounded-[26px] p-4"
          >
            <WidgetLabel>{t('Còn lại')}</WidgetLabel>
            <div className="my-1">
              <span className="widget-num text-2xl font-extrabold text-ink">
                {Math.max(0, questions.length - answers.length)}
              </span>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
};
export default QuizArena;
