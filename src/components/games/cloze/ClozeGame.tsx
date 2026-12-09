'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import './cloze.css';
import type { GameProps } from '@/games/types';
import type { VocabWord } from '@/types/vocab';
import { StorageService } from '@/services/storageService';
import { soundService } from '@/services/soundService';
import { useLocale } from '@/i18n/LocaleProvider';
import { formatInt } from '@/lib/core/format';
import {
  buildClozeQuestions,
  clozeScore,
  pickEliminations,
  speedBonus,
  summarizeCloze,
  type ClozeAnswerRecord,
} from '@/lib/games/cloze';
import { AUTO_ADVANCE_MS, shouldAutoAdvance } from '@/lib/core/autoAdvance';
import { prioritizeWords } from '@/lib/learning/questions';
import { RoundTracker } from '@/lib/learning/roundTracker';
import { Ring, CountUp, WidgetLabel } from '@/components/widgets/primitives';
import {
  GameStatusIsland,
  IslandChip,
  IslandStreak,
} from '@/components/island/GameStatusIsland';
import { useIslandNotice } from '@/hooks/useIslandNotice';
import {
  ArrowRight,
  Check,
  Flame,
  HelpCircle,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';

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
const MAX_HINTS = 3;

/**
 * Trò "Điền chỗ trống" (ClozeGame):
 * Kéo hoặc chọn bong bóng từ vựng đúng vào chỗ trống.
 * Nâng cấp theo chuẩn dynamic island, bento grid 6 widget, speed bonus, gợi ý 3 lần, nghe câu.
 */
const ClozeGame: React.FC<GameProps> = ({
  words,
  stats,
  paused = false,
  onStatsUpdate,
  onFinishRound,
  onExit,
}) => {
  const { t, locale, meaning, exampleMeaning } = useLocale();

  // Đề câu hỏi chỉ sinh MỘT lần duy nhất cho mỗi ván
  const [questions] = useState(() =>
    buildClozeQuestions(words, { max: 15, ordered: prioritizeWords(words, stats) })
  );

  const [tracker] = useState(() => new RoundTracker());
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);

  // Quyền trợ giúp & gợi ý
  const [hintsRemaining, setHintsRemaining] = useState(MAX_HINTS);
  const [eliminated, setEliminated] = useState<string[]>([]);
  const [hintUsedForQuestion, setHintUsedForQuestion] = useState(false);

  // Thống kê chi tiết từng câu để tính summary
  const [answers, setAnswers] = useState<ClozeAnswerRecord[]>([]);

  // Dynamic Island
  const { notice, notify } = useIslandNotice();

  // Refs chứa bản mới nhất để tránh stale closures và render flapping
  const pausedRef = useRef(paused);
  const onStatsUpdateRef = useRef(onStatsUpdate);
  const onFinishRoundRef = useRef(onFinishRound);
  const onExitRef = useRef(onExit);
  const tRef = useRef(t);
  const notifyRef = useRef(notify);
  const finishedRef = useRef(false);
  const recordedWords = useRef(new Set<string>());
  const questionStartRef = useRef<number>(0);
  const autoAdvanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nextRef = useRef<() => void>(() => {});

  useEffect(() => {
    pausedRef.current = paused;
    onStatsUpdateRef.current = onStatsUpdate;
    onFinishRoundRef.current = onFinishRound;
    onExitRef.current = onExit;
    tRef.current = t;
    notifyRef.current = notify;
  });

  useEffect(() => {
    return () => {
      if (autoAdvanceTimerRef.current) clearTimeout(autoAdvanceTimerRef.current);
    };
  }, []);

  // Bắt đầu đo thời gian ván chơi và câu đầu tiên
  useEffect(() => {
    const now = performance.now();
    tracker.begin(now);
    questionStartRef.current = now;
  }, [tracker]);

  const q = questions[index];
  const answered = picked !== null;
  const correct = answered && q ? picked === q.word.id : false;
  const summary = summarizeCloze(answers);

  // Chọn một đáp án (qua click hoặc drop hoặc phím số)
  const choose = useCallback(
    (opt: VocabWord) => {
      if (!q || picked || pausedRef.current || finishedRef.current) return;
      if (eliminated.includes(opt.id)) return;

      const now = performance.now();
      const elapsed = Math.max(0.1, (now - (questionStartRef.current || now)) / 1000);
      const isCorrect = opt.id === q.word.id;
      setPicked(opt.id);

      if (isCorrect) {
        const bonus = speedBonus(elapsed);
        const nextCombo = tracker.combo + 1;
        const pts = clozeScore(nextCombo, bonus, hintUsedForQuestion ? 1 : 0);
        const c = tracker.hit(pts);
        setCombo(c);
        setScore(tracker.score);

        if (!recordedWords.current.has(q.word.id)) {
          recordedWords.current.add(q.word.id);
          onStatsUpdateRef.current(StorageService.recordWordSuccess(q.word.id, c));
        }

        soundService.playVictorySound();
        haptic([10, 30, 10]);

        setAnswers((prev) => [
          ...prev,
          { ok: true, seconds: elapsed, points: pts, wordId: q.word.id },
        ]);

        if (c === 3 || c === 5 || c === 8) {
          notifyRef.current({
            kind: 'streak',
            title: tRef.current('Chuỗi ×{n}!', { n: c }),
            detail: tRef.current('Tốt nhất ×{n}', { n: c }),
            delta: pts,
          });
        } else {
          notifyRef.current({
            kind: 'good',
            title: tRef.current('Chính xác!'),
            detail:
              bonus > 0
                ? tRef.current('Nhanh! +{n}', { n: bonus })
                : `${q.word.word} · ${meaning(q.word)}`,
            delta: pts,
          });
        }

        if (shouldAutoAdvance(isCorrect)) {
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

        if (!recordedWords.current.has(q.word.id)) {
          recordedWords.current.add(q.word.id);
          onStatsUpdateRef.current(StorageService.recordWordError(q.word.id));
        }

        soundService.playErrorSound();
        haptic([60, 40, 60]);

        setAnswers((prev) => [
          ...prev,
          { ok: false, seconds: elapsed, points: 0, wordId: q.word.id },
        ]);

        notifyRef.current({
          kind: 'bad',
          title: tRef.current('Chưa đúng'),
          detail: tRef.current('Đáp án: {w}', { w: q.word.word }),
        });
      }
    },
    [q, picked, eliminated, tracker, hintUsedForQuestion, meaning]
  );

  // Qua câu tiếp theo hoặc kết thúc ván
  const next = useCallback(() => {
    if (autoAdvanceTimerRef.current) {
      clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
    if (finishedRef.current) return;
    if (index + 1 < questions.length) {
      setIndex((i) => i + 1);
      setPicked(null);
      setEliminated([]);
      setHintUsedForQuestion(false);
      questionStartRef.current = performance.now();
      return;
    }

    finishedRef.current = true;
    notifyRef.current({
      kind: 'finish',
      title: tRef.current('Hoàn thành!'),
      detail: tRef.current('Điểm') + `: ${tracker.score}`,
    });

    onFinishRoundRef.current(tracker.result(performance.now()));
  }, [index, questions.length, tracker]);

  useEffect(() => {
    nextRef.current = next;
  });

  // Sử dụng quyền gợi ý (H): loại 2 bong bóng sai, trừ 25 điểm câu đó
  const applyHint = useCallback(() => {
    if (!q || picked || hintsRemaining <= 0 || hintUsedForQuestion || pausedRef.current) return;
    const eliminatedIds = pickEliminations(q.options, q.word.id);
    if (eliminatedIds.length === 0) return;

    setHintsRemaining((prev) => prev - 1);
    setHintUsedForQuestion(true);
    setEliminated(eliminatedIds);

    soundService.playShootSound();
    haptic(15);

    notifyRef.current({
      kind: 'info',
      title: tRef.current('Gợi ý'),
      detail: tRef.current('Đã loại 2 đáp án sai (-25 điểm)'),
    });
  }, [q, picked, hintsRemaining, hintUsedForQuestion]);

  // Phát âm toàn bộ câu hoàn chỉnh (L)
  const speakSentence = useCallback(() => {
    if (!q) return;
    const fullSentence = `${q.parts.before}${q.parts.token}${q.parts.after}`;
    soundService.speakWord(fullSentence);
  }, [q]);

  // Bắt phím tắt: 1-4 chọn, Enter tiếp tục, H gợi ý, L nghe
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (pausedRef.current || e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === 'Enter') {
        e.preventDefault();
        if (answered) {
          if (autoAdvanceTimerRef.current) {
            clearTimeout(autoAdvanceTimerRef.current);
            autoAdvanceTimerRef.current = null;
          }
          next();
        }
      } else if (!answered && /^[1-4]$/.test(e.key)) {
        e.preventDefault();
        const opt = q?.options[Number(e.key) - 1];
        if (opt && !eliminated.includes(opt.id)) choose(opt);
      } else if (!answered && (e.key === 'h' || e.key === 'H')) {
        e.preventDefault();
        applyHint();
      } else if (e.key === 'l' || e.key === 'L') {
        e.preventDefault();
        speakSentence();
      }
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [q, answered, eliminated, choose, next, applyHint, speakSentence]);

  // Xử lý trường hợp không có đủ câu hỏi
  if (!q) {
    return (
      <main className="mx-auto flex h-full min-h-screen w-full flex-col px-4 py-6 sm:px-6 lg:h-screen lg:overflow-hidden lg:px-8">
        <header className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-surface px-3.5 text-sm font-semibold text-muted shadow-sm transition hover:text-ink active:scale-95"
          >
            <X className="h-4 w-4" />
            {t('Thoát')}
          </button>
        </header>
        <p className="mt-10 rounded-2xl border border-line bg-surface p-6 text-center text-muted">
          {t('Không có đủ câu ví dụ phù hợp trong chủ đề này.')}
        </p>
      </main>
    );
  }

  const { before, token, after } = q.parts;

  return (
    <main className="mx-auto flex h-full min-h-screen w-full flex-col px-4 py-4 sm:px-6 lg:h-screen lg:overflow-hidden lg:px-8">
      {/* Hàng đầu: Nút Thoát + Dynamic Island + Đếm câu */}
      <header className="relative flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onExit}
          className="inline-flex h-9 items-center gap-1.5 rounded-full bg-surface px-3.5 text-sm font-semibold text-muted shadow-sm transition hover:text-ink active:scale-95"
        >
          <X className="h-4 w-4" />
          {t('Thoát')}
        </button>

        {/* Dynamic Island ở giữa đỉnh */}
        <div className="max-sm:order-3 max-sm:flex max-sm:w-full max-sm:justify-center sm:absolute sm:left-1/2 sm:top-0 sm:-translate-x-1/2">
          <GameStatusIsland
            testIdPrefix="cz"
            ariaLabel={t('Trạng thái trò chơi')}
            left={
              <IslandChip icon={<Sparkles className="h-3.5 w-3.5 text-[#5AA2FF]" aria-hidden />}>
                {`${index + 1}/${questions.length}`}
              </IslandChip>
            }
            center={<IslandStreak combo={combo} />}
            score={score}
            progress={((index + (answered ? 1 : 0)) / questions.length) * 100}
            notice={notice}
          />
        </div>

        <div className="text-sm font-semibold tabular-nums text-ink">
          {t('Câu {i}/{n}', { i: index + 1, n: questions.length })}
        </div>
      </header>

      {/* Nội dung chính bắt đầu cách đỉnh 88px trên desktop (lg:mt-10) */}
      <div className="mt-4 flex flex-1 flex-col gap-4 overflow-y-auto lg:mt-10 lg:min-h-0 lg:flex-row lg:gap-6 lg:overflow-hidden">
        {/* Cột trái (rộng ~ 2/3): Thanh tiến độ + Khu câu hỏi chính trong thẻ bo 36px + Hàng nút chức năng */}
        <div className="flex flex-1 flex-col justify-between gap-3 lg:min-h-0 lg:w-2/3">
          {/* Thanh tiến độ duy nhất có role="progressbar" */}
          <div>
            <div
              role="progressbar"
              aria-valuenow={index + 1}
              aria-valuemin={1}
              aria-valuemax={questions.length}
              aria-label={t('Tiến độ')}
              className="h-2 w-full overflow-hidden rounded-full bg-line"
            >
              <div
                className="h-full rounded-full bg-accent transition-all duration-300"
                style={{
                  width: `${((index + (answered ? 1 : 0)) / questions.length) * 100}%`,
                }}
              />
            </div>
          </div>

          {/* Khu chơi chính: Thẻ bo 36px chứa câu hỏi và các bong bóng từ */}
          <div
            key={index}
            className="cz-enter flex flex-1 flex-col justify-between overflow-hidden rounded-[36px] border border-line bg-surface p-6 shadow-card sm:p-8 lg:min-h-0"
          >
            <div>
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wider text-muted">
                  {t('Kéo hoặc chọn từ đúng vào chỗ trống')}
                </p>

                {/* Nút nghe toàn bộ câu (L) */}
                <button
                  type="button"
                  onClick={speakSentence}
                  aria-label={t('Nghe câu (L)')}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-soft text-muted transition hover:bg-line hover:text-ink active:scale-95"
                >
                  <Volume2 className="h-4 w-4" />
                </button>
              </div>

              {/* Câu ví dụ bị khuyết: có class text-xl để test cũ tìm được */}
              <p
                className={`mt-5 text-xl font-medium leading-relaxed text-ink sm:text-2xl ${
                  answered && !correct ? 'cz-sentence-shake' : ''
                }`}
              >
                {before}
                <span
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (!answered) setDragOver(true);
                  }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOver(false);
                    if (answered) return;
                    const id = e.dataTransfer.getData('text/plain');
                    const opt = q.options.find((o) => o.id === id);
                    if (opt && !eliminated.includes(opt.id)) choose(opt);
                  }}
                  aria-label={t('Chỗ trống')}
                  className={`cz-slot mx-1 inline-block min-w-28 rounded-xl border-2 px-3 py-0.5 text-center align-baseline font-bold transition-all ${
                    answered
                      ? correct
                        ? 'cz-slot-correct'
                        : 'cz-slot-wrong'
                      : dragOver
                      ? 'cz-slot-over border-dashed'
                      : 'border-dashed border-line bg-soft text-muted'
                  }`}
                >
                  {answered ? token : '＿＿＿＿'}
                </span>
                {after}
              </p>

              {/* Các bong bóng lựa chọn từ vựng */}
              <div
                className="mt-8 flex flex-wrap justify-center gap-3 sm:gap-4"
                aria-label={t('Các lựa chọn')}
              >
                {q.options.map((opt, i) => {
                  const isPicked = picked === opt.id;
                  const isAnswer = opt.id === q.word.id;
                  const isEliminated = eliminated.includes(opt.id);
                  const popped = answered && isPicked && !isAnswer;
                  const highlightCorrect = answered && !correct && isAnswer;

                  return (
                    <button
                      key={opt.id}
                      type="button"
                      draggable={!answered && !isEliminated}
                      onDragStart={(e) => {
                        if (answered || isEliminated) return;
                        e.dataTransfer.setData('text/plain', opt.id);
                      }}
                      onClick={() => choose(opt)}
                      disabled={answered || isEliminated}
                      data-state={
                        popped
                          ? 'wrong'
                          : answered && isAnswer
                          ? 'correct'
                          : isEliminated
                          ? 'eliminated'
                          : undefined
                      }
                      className={`cz-bubble relative inline-flex items-center rounded-full border-2 px-5 py-2.5 text-base font-bold transition ${
                        isEliminated
                          ? 'cz-bubble-eliminated border-line bg-surface/50 text-muted/30'
                          : popped
                          ? 'animate-bubble-pop cz-bubble-pop'
                          : highlightCorrect
                          ? 'cz-bubble-highlight-correct'
                          : answered && isAnswer
                          ? 'border-ok bg-ok/10 text-ok'
                          : answered
                          ? 'cz-bubble-dimmed border-line bg-surface text-muted'
                          : 'border-accent/40 bg-gradient-to-b from-surface to-soft text-ink shadow-sm hover:border-accent'
                      }`}
                    >
                      <span className="mr-2 text-xs font-bold opacity-50">{i + 1}</span>
                      {opt.word}

                      {/* Tia sáng khi chọn đúng */}
                      {answered && isAnswer && isPicked && (
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 overflow-visible"
                        >
                          {SPARKS.map((a) => (
                            <span
                              key={a}
                              aria-hidden="true"
                              className="fc-spark"
                              style={{ '--a': `${a}deg` } as React.CSSProperties}
                            />
                          ))}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Hộp giải thích và phản hồi trượt xuống khi đã trả lời */}
            {answered && (
              <div
                role="status"
                className={`qz-enter mt-6 rounded-2xl p-4 text-sm ${
                  correct ? 'bg-ok/10' : 'bg-bad/10'
                }`}
              >
                <p
                  className={`flex items-center gap-1.5 font-bold ${
                    correct ? 'text-ok' : 'text-bad'
                  }`}
                >
                  {correct ? <Check className="h-4 w-4" /> : <X className="h-4 w-4" />}
                  {correct ? t('Chính xác!') : t('Chưa đúng. Đáp án là "{w}".', { w: q.word.word })}
                </p>
                <p className="mt-2 text-ink">
                  <span className="font-bold">{q.word.word}</span>{' '}
                  <span className="font-mono text-xs text-accent">{q.word.ipa}</span> ·{' '}
                  {meaning(q.word)}
                </p>
                {q.word.collocation && (
                  <p className="mt-1 text-xs text-muted">
                    {t('Cụm từ hay đi cùng')}:{' '}
                    <span className="font-semibold text-ink">{q.word.collocation}</span>
                  </p>
                )}
                <p className="mt-2 text-xs italic text-muted">
                  {before}
                  <strong className="not-italic text-ink">{token}</strong>
                  {after}
                </p>
                {exampleMeaning(q.word) && (
                  <p className="mt-1 text-xs text-muted">{exampleMeaning(q.word)}</p>
                )}
              </div>
            )}

            {/* Hàng nút điều khiển dưới đáy: Nút Gợi ý (pill) & Nút Câu tiếp */}
            <div className="mt-5 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={applyHint}
                disabled={answered || hintsRemaining <= 0 || hintUsedForQuestion}
                aria-label={t('Gợi ý (H)')}
                className="inline-flex h-10 items-center gap-2 rounded-full border border-line bg-surface px-4 text-xs font-bold text-ink shadow-sm transition hover:bg-soft active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <HelpCircle className="h-4 w-4 text-accent" />
                <span>{t('Gợi ý (H)')}</span>
                <span className="text-muted">({hintsRemaining}/3)</span>
              </button>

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
                    className="inline-flex h-11 items-center gap-2 rounded-full bg-brand px-6 text-sm font-bold text-white transition hover:brightness-110 active:scale-95"
                  >
                    <span>
                      {index + 1 < questions.length
                        ? t('Câu tiếp (Enter)')
                        : t('Xem kết quả (Enter)')}
                    </span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                ) : (
                  <div className="h-11" aria-hidden="true" />
                )
              )}
            </div>
          </div>
        </div>

        {/* Cột phải: Đúng 6 widget bento nhỏ (cz-stat-*) */}
        <div className="grid grid-cols-2 gap-3 lg:w-1/3 lg:auto-rows-min">
          {/* 1. Widget Chính xác */}
          <section
            data-testid="cz-stat-accuracy"
            className="widget flex flex-col items-center justify-center rounded-[26px] p-4 text-center"
          >
            <WidgetLabel>{t('Chính xác')}</WidgetLabel>
            <span className="sr-only">{summary.accuracy}%</span>
            <div className="mt-2" aria-hidden="true">
              <Ring value={summary.accuracy / 100} size={76} stroke={8} color="var(--ok)">
                <span className="widget-num text-lg text-ink">{summary.accuracy}%</span>
              </Ring>
            </div>
          </section>

          {/* 2. Widget Chuỗi */}
          <section
            data-testid="cz-stat-streak"
            className={`widget flex flex-col justify-between rounded-[26px] p-4 transition-colors ${
              combo >= 3 ? 'widget--yellow' : ''
            }`}
          >
            <div className="flex items-center justify-between">
              <WidgetLabel>{t('Chuỗi')}</WidgetLabel>
              <Flame
                className="h-4 w-4"
                style={{
                  color: combo >= 3 ? '#1C1400' : '#FF9F0A',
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
            data-testid="cz-stat-speed"
            className="widget flex flex-col justify-between rounded-[26px] p-4"
          >
            <WidgetLabel>{t('Tốc độ')}</WidgetLabel>
            <div className="my-1">
              <span className="widget-num text-2xl font-extrabold text-ink">
                {summary.answered > 0 ? t('{n}s', { n: summary.avgSeconds }) : '—'}
              </span>
            </div>
            <p className="text-[11px] font-semibold text-muted">
              {summary.fastest !== null ? t('Nhanh nhất {n}s', { n: summary.fastest }) : '—'}
            </p>
          </section>

          {/* 4. Widget XP */}
          <section
            data-testid="cz-stat-xp"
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
            data-testid="cz-stat-correct"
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

          {/* 6. Widget Gợi ý */}
          <section
            data-testid="cz-stat-hints"
            className="widget flex flex-col justify-between rounded-[26px] p-4"
          >
            <div className="flex items-center justify-between">
              <WidgetLabel>{t('Gợi ý')}</WidgetLabel>
              <HelpCircle className="h-4 w-4 text-accent" />
            </div>
            <div className="my-1">
              <span className="widget-num text-2xl font-extrabold text-ink">
                {hintsRemaining}/3
              </span>
            </div>
            <p className="text-[11px] font-semibold text-muted">
              {t('Gợi ý còn {n}/3', { n: hintsRemaining })}
            </p>
          </section>
        </div>
      </div>
    </main>
  );
};

export default ClozeGame;
