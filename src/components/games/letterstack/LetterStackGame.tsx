'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { GameProps } from '@/games/types';
import { StorageService } from '@/services/storageService';
import { soundService } from '@/services/soundService';
import { useLocale } from '@/i18n/LocaleProvider';
import { formatInt } from '@/lib/core/format';
import { prioritizeWords } from '@/lib/learning/questions';
import { RoundTracker } from '@/lib/learning/roundTracker';
import {
  calcAccuracy,
  catchLetter,
  catchTile,
  COLS,
  fallFactor,
  HINT_SECONDS,
  initStack,
  isVisible,
  LIVES,
  MAX_HINTS,
  MAX_SLOWS,
  nextLetter,
  nextLetterTileId,
  pickStackWords,
  SLOW_SECONDS,
  stackScoreWithHints,
  stepStack,
  timeFor,
  type StackState,
  type Tile,
} from '@/lib/games/letterStack';
import { AUTO_ADVANCE_MS, shouldAutoAdvance } from '@/lib/core/autoAdvance';
import {
  GameStatusIsland,
  IslandLives,
  IslandTimer,
  type IslandLevel,
} from '@/components/island/GameStatusIsland';
import { useIslandNotice } from '@/hooks/useIslandNotice';
import { Ring, WidgetLabel } from '@/components/widgets/primitives';
import { ArrowRight, Flame, Heart, Lightbulb, Sparkles, Timer, X } from 'lucide-react';
import './letterstack.css';

function haptic(pattern: number | number[]) {
  try {
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    navigator.vibrate(pattern);
  } catch {
    // bỏ qua nếu trình duyệt không hỗ trợ
  }
}

interface FallingTilesProps {
  initialTiles: Tile[];
  ended: boolean;
  activeHintTileId: number | null;
  nextTargetLetter?: string;
  onCatch: (tileId: number) => void;
  tileDomRefs: React.MutableRefObject<Map<number, HTMLButtonElement>>;
}

/** Khung chứa các viên chữ rơi, được memo hóa để không bị re-render bởi đồng hồ */
const FallingTiles: React.FC<FallingTilesProps> = React.memo(
  ({ initialTiles, ended, activeHintTileId, nextTargetLetter, onCatch, tileDomRefs }) => {
    return (
      <>
        {initialTiles.map((tile) => {
          const visible = isVisible(tile);
          const isHinted = activeHintTileId === tile.id;
          const isNextTarget = !ended && tile.ch === nextTargetLetter && !isHinted;

          return (
            <button
              key={tile.id}
              ref={(el) => {
                if (el) tileDomRefs.current.set(tile.id, el);
                else tileDomRefs.current.delete(tile.id);
              }}
              data-testid={visible ? 'tile' : undefined}
              data-tile-id={tile.id}
              data-hint={isHinted ? 'true' : undefined}
              disabled={ended}
              onClick={() => onCatch(tile.id)}
              style={{
                left: `${(tile.col / COLS) * 100 + 1}%`,
                top: `${tile.y * 88}%`,
                width: `${100 / COLS - 2}%`,
                display: visible ? '' : 'none',
              }}
              className={`ls-tile absolute flex h-11 items-center justify-center rounded-2xl border-2 bg-surface text-lg font-black uppercase text-ink ${
                isHinted
                  ? 'ls-tile-hint'
                  : isNextTarget
                  ? 'ls-tile-guide border-accent'
                  : 'border-accent/40 hover:border-accent'
              }`}
            >
              {tile.ch}
            </button>
          );
        })}
      </>
    );
  }
);
FallingTiles.displayName = 'FallingTiles';

/**
 * Xếp chữ rơi: bắt các chữ cái đang rơi theo đúng thứ tự để xếp thành từ có nghĩa cho sẵn.
 * Nâng cấp chuẩn island, bento 6 widget, hiệu ứng viên chữ, làm chậm (S) và gợi ý (H).
 */
const LetterStackGame: React.FC<GameProps> = ({
  words,
  stats,
  paused = false,
  onStatsUpdate,
  onFinishRound,
  onExit,
}) => {
  const { t, locale, meaning } = useLocale();

  // Danh sách từ chỉ tạo MỘT lần cho ván chơi
  const [list] = useState(() =>
    pickStackWords(words, { max: 10, ordered: prioritizeWords(words, stats) })
  );
  const [tracker] = useState(() => new RoundTracker());
  const [index, setIndex] = useState(0);

  const word = list[index];

  // Trạng thái xếp chữ: duy nhất một nguồn sự thật hợp lệ
  const [stack, setStack] = useState<StackState | null>(() =>
    list[0] ? initStack(list[0].word) : null
  );
  const stackRef = useRef<StackState | null>(stack);

  // Đồng bộ stackRef trong effect
  useEffect(() => {
    stackRef.current = stack;
  }, [stack]);

  const [placed, setPlaced] = useState(0);
  const [timeLeftSec, setTimeLeftSec] = useState(() => (word ? timeFor(word.word) : 0));
  const [lives, setLives] = useState(LIVES);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [wordsCompleted, setWordsCompleted] = useState(0);
  const [correctCatches, setCorrectCatches] = useState(0);
  const [totalCatches, setTotalCatches] = useState(0);

  // Quyền trợ giúp
  const [slowsLeft, setSlowsLeft] = useState(MAX_SLOWS);
  const [hintsLeft, setHintsLeft] = useState(MAX_HINTS);
  const [isSlowActive, setIsSlowActive] = useState(false);
  const [activeHintTileId, setActiveHintTileId] = useState<number | null>(null);

  const [flash, setFlash] = useState<'wrong' | null>(null);
  const [ended, setEnded] = useState(false);
  const [done, setDone] = useState(false);

  const { notice, notify } = useIslandNotice();

  const livesRef = useRef(LIVES);
  const pausedRef = useRef(paused);
  const finishedRef = useRef(false);
  const settledRef = useRef(false);
  const slowUntilRef = useRef(0);
  const hintsUsedThisWordRef = useRef(0);
  const hintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTickSecRef = useRef(word ? timeFor(word.word) : 0);
  const tileDomRefs = useRef<Map<number, HTMLButtonElement>>(new Map());

  // Ref bản mới nhất cho các callback để rAF không phụ thuộc định danh callback từ cha
  const onFinishRoundRef = useRef(onFinishRound);
  const onStatsUpdateRef = useRef(onStatsUpdate);
  const onExitRef = useRef(onExit);
  const notifyRef = useRef(notify);
  const tRef = useRef(t);
  const autoAdvanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const goNextRef = useRef<() => void>(() => {});

  useEffect(() => {
    pausedRef.current = paused;
    onFinishRoundRef.current = onFinishRound;
    onStatsUpdateRef.current = onStatsUpdate;
    onExitRef.current = onExit;
    notifyRef.current = notify;
    tRef.current = t;
  });

  useEffect(() => {
    tracker.begin(performance.now());
    return () => {
      if (hintTimerRef.current) clearTimeout(hintTimerRef.current);
      if (autoAdvanceTimerRef.current) clearTimeout(autoAdvanceTimerRef.current);
    };
  }, [tracker]);

  // Cập nhật DOM trực tiếp cho các tile trong khung rơi
  const syncTilesDom = useCallback((st: StackState) => {
    for (const tile of st.tiles) {
      const el = tileDomRefs.current.get(tile.id);
      if (!el) continue;
      const visible = isVisible(tile);
      if (visible) {
        el.style.display = '';
        el.style.top = `${tile.y * 88}%`;
        el.style.left = `${(tile.col / COLS) * 100 + 1}%`;
        if (el.getAttribute('data-testid') !== 'tile') {
          el.setAttribute('data-testid', 'tile');
        }
      } else {
        el.style.display = 'none';
        if (el.getAttribute('data-testid')) {
          el.removeAttribute('data-testid');
        }
      }
    }
  }, []);

  const loseLife = useCallback(() => {
    livesRef.current = Math.max(0, livesRef.current - 1);
    setLives(livesRef.current);
  }, []);

  // Xử lý hết giờ của từ
  const handleTimeout = useCallback(() => {
    if (settledRef.current || !word) return;
    settledRef.current = true;
    tracker.miss(word);
    loseLife();
    onStatsUpdateRef.current(StorageService.recordWordError(word.id));
    soundService.playErrorSound();
    haptic([60, 40, 60]);

    setEnded(true);
    setDone(false);
    setStreak(0);

    if (livesRef.current <= 0) {
      notifyRef.current({
        kind: 'bad',
        title: tRef.current('Hết tim!'),
        detail: tRef.current('Đã hết lượt chơi'),
      });
    } else {
      notifyRef.current({
        kind: 'bad',
        title: tRef.current('Hết thời gian cho từ này'),
        detail: tRef.current('Từ đúng là "{w}"', { w: word.word }),
      });
    }
  }, [word, tracker, loseLife]);

  // Vòng lặp rơi bằng requestAnimationFrame
  useEffect(() => {
    if (ended || !word) return;

    let raf = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(0.25, Math.max(0, rawDt));

      // Kiểm tra trạng thái làm chậm
      if (slowUntilRef.current > 0) {
        if (now < slowUntilRef.current) {
          setIsSlowActive(true);
        } else {
          slowUntilRef.current = 0;
          setIsSlowActive(false);
        }
      }

      if (!pausedRef.current && stackRef.current && stackRef.current.status === 'playing') {
        const factor = fallFactor(now, slowUntilRef.current);
        const next = stepStack(stackRef.current, dt, Math.random, factor);
        stackRef.current = next;

        // Cập nhật vị trí DOM trực tiếp
        syncTilesDom(next);

        // Cập nhật đồng hồ mỗi giây (tránh re-render mỗi khung hình)
        const curSec = Math.ceil(next.timeLeft);
        if (curSec !== lastTickSecRef.current) {
          lastTickSecRef.current = curSec;
          setTimeLeftSec(curSec);
        }

        // Hết giờ
        if (next.status === 'timeout') {
          handleTimeout();
          return;
        }
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [ended, word, index, syncTilesDom, handleTimeout]);

  // Kích hoạt Làm chậm (S)
  const triggerSlow = useCallback(() => {
    if (ended || pausedRef.current || slowsLeft <= 0) return;
    setSlowsLeft((s) => s - 1);
    slowUntilRef.current = performance.now() + SLOW_SECONDS * 1000;
    setIsSlowActive(true);
    haptic(25);
    notifyRef.current({
      kind: 'info',
      title: tRef.current('Làm chậm tốc độ rơi!'),
      detail: tRef.current('Còn {n} lần', { n: slowsLeft - 1 }),
    });
  }, [ended, slowsLeft]);

  // Kích hoạt Gợi ý (H)
  const triggerHint = useCallback(() => {
    if (ended || pausedRef.current || hintsLeft <= 0 || !stackRef.current) return;
    setHintsLeft((h) => h - 1);
    hintsUsedThisWordRef.current += 1;
    const target = nextLetter(stackRef.current);
    let targetTileId = nextLetterTileId(stackRef.current);

    // Nếu chữ kế tiếp chưa vào khung (y < 0), chọn chữ kế tiếp có y cao nhất (gần vào khung nhất)
    if (targetTileId === null && target) {
      const candidate = stackRef.current.tiles
        .filter((t) => t.ch === target)
        .sort((a, b) => b.y - a.y)[0];
      if (candidate) targetTileId = candidate.id;
    }

    if (targetTileId !== null) {
      setActiveHintTileId(targetTileId);
      if (hintTimerRef.current) clearTimeout(hintTimerRef.current);
      hintTimerRef.current = setTimeout(() => {
        setActiveHintTileId(null);
        hintTimerRef.current = null;
      }, HINT_SECONDS * 1000);
    }
    haptic(25);
    notifyRef.current({
      kind: 'info',
      title: tRef.current('Gợi ý chữ kế tiếp!'),
      detail: tRef.current('Còn {n} lần', { n: hintsLeft - 1 }),
    });
  }, [ended, hintsLeft]);

  // Xử lý khi bắt một chữ (chuột hoặc phím)
  const applyCatch = useCallback(
    (r: { state: StackState; result: 'correct' | 'wrong' | 'none' }) => {
      if (r.result === 'none' || !word) return;

      stackRef.current = r.state;
      syncTilesDom(r.state);

      if (r.result === 'correct') {
        const nextPlaced = r.state.placed;
        setPlaced(nextPlaced);
        setCorrectCatches((c) => c + 1);
        setTotalCatches((tCount) => tCount + 1);
        soundService.playHitSound(nextPlaced);
        haptic(15);

        // Kiểm tra từ đã xếp xong chưa
        if (nextPlaced >= word.word.length) {
          settledRef.current = true;
          if (hintTimerRef.current) {
            clearTimeout(hintTimerRef.current);
            hintTimerRef.current = null;
          }
          setActiveHintTileId(null);
          const earned = stackScoreWithHints(
            r.state.timeLeft,
            tracker.combo + 1,
            hintsUsedThisWordRef.current
          );
          const c = tracker.hit(earned, word.word.length);
          setScore(tracker.score);
          setStreak(c);
          setBestStreak((b) => Math.max(b, c));
          setWordsCompleted((w) => w + 1);
          setEnded(true);
          setDone(true);

          onStatsUpdateRef.current(StorageService.recordWordSuccess(word.id, c));
          soundService.playVictorySound();
          soundService.speakWord(word.word);
          haptic([30, 50, 30]);

          if (c === 3 || c === 5) {
            notifyRef.current({
              kind: 'streak',
              title: tRef.current('Chuỗi ×{n}!', { n: c }),
              detail: word.word,
              delta: earned,
            });
          } else {
            notifyRef.current({
              kind: 'finish',
              title: word.word,
              detail: meaning(word),
              delta: earned,
            });
          }

          if (shouldAutoAdvance(true)) {
            if (autoAdvanceTimerRef.current) clearTimeout(autoAdvanceTimerRef.current);
            autoAdvanceTimerRef.current = setTimeout(() => {
              autoAdvanceTimerRef.current = null;
              if (pausedRef.current || finishedRef.current) return;
              goNextRef.current();
            }, AUTO_ADVANCE_MS);
          }
        } else {
          // Bắt đúng chữ nhưng chưa xong từ
          notifyRef.current({
            kind: 'good',
            title: tRef.current('Đúng chữ!'),
            detail: tRef.current('Còn {n} chữ', { n: word.word.length - nextPlaced }),
          });
        }
      } else if (r.result === 'wrong') {
        setTotalCatches((tCount) => tCount + 1);
        loseLife();
        tracker.miss(word);
        onStatsUpdateRef.current(StorageService.recordWordError(word.id));
        soundService.playErrorSound();
        haptic(30);
        setStreak(0);
        setFlash('wrong');
        setTimeout(() => setFlash(null), 300);

        if (livesRef.current <= 0) {
          settledRef.current = true;
          setEnded(true);
          setDone(false);
          notifyRef.current({
            kind: 'bad',
            title: tRef.current('Hết tim!'),
            detail: tRef.current('Đã hết lượt chơi'),
          });
        } else if (livesRef.current === 1) {
          notifyRef.current({
            kind: 'warn',
            title: tRef.current('Còn 1 tim!'),
            detail: tRef.current('Cẩn thận nhầm chữ'),
          });
        } else {
          notifyRef.current({
            kind: 'life',
            title: tRef.current('Nhầm chữ!'),
            detail: tRef.current('Còn {n} tim', { n: livesRef.current }),
          });
        }
      }
    },
    [word, tracker, loseLife, syncTilesDom, meaning]
  );

  const handleCatchTile = useCallback(
    (tileId: number) => {
      if (ended || pausedRef.current || !stackRef.current) return;
      applyCatch(catchTile(stackRef.current, tileId));
    },
    [ended, applyCatch]
  );

  // Chuyển sang từ tiếp theo hoặc kết thúc ván
  const goNext = useCallback(() => {
    if (autoAdvanceTimerRef.current) {
      clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
    if (finishedRef.current) return;
    if (livesRef.current <= 0 || index + 1 >= list.length) {
      finishedRef.current = true;
      onFinishRoundRef.current(
        tracker.result(performance.now(), { gameOver: livesRef.current <= 0 })
      );
      return;
    }

    const nextWord = list[index + 1];
    if (!nextWord) return;

    settledRef.current = false;
    hintsUsedThisWordRef.current = 0;
    if (hintTimerRef.current) {
      clearTimeout(hintTimerRef.current);
      hintTimerRef.current = null;
    }
    setActiveHintTileId(null);
    setPlaced(0);
    setEnded(false);
    setDone(false);

    const nextStack = initStack(nextWord.word);
    stackRef.current = nextStack;
    setStack(nextStack);

    const initialTime = timeFor(nextWord.word);
    lastTickSecRef.current = initialTime;
    setTimeLeftSec(initialTime);

    setIndex(index + 1);
  }, [index, list, tracker]);

  useEffect(() => {
    goNextRef.current = goNext;
  });

  // Bàn phím: phím chữ bắt chữ, S làm chậm, H gợi ý, Enter sang từ tiếp
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (pausedRef.current || e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === 'Enter') {
        e.preventDefault();
        if (ended) {
          if (autoAdvanceTimerRef.current) {
            clearTimeout(autoAdvanceTimerRef.current);
            autoAdvanceTimerRef.current = null;
          }
          goNext();
        }
        return;
      }

      if (ended || !stackRef.current) return;

      const rawKey = e.key;
      const lower = rawKey.toLowerCase();

      // Kiểm tra phím S và H
      if (lower === 's') {
        // Nếu chữ đúng tiếp theo là 's' và có tile 's' visible, ưu tiên bắt chữ
        const curNext = nextLetter(stackRef.current);
        const hasVisibleS =
          curNext === 's' &&
          stackRef.current.tiles.some((t) => t.ch === 's' && isVisible(t));

        if (hasVisibleS && rawKey === 's') {
          applyCatch(catchLetter(stackRef.current, 's'));
        } else if (slowsLeft > 0) {
          e.preventDefault();
          triggerSlow();
        }
        return;
      }

      if (lower === 'h') {
        const curNext = nextLetter(stackRef.current);
        const hasVisibleH =
          curNext === 'h' &&
          stackRef.current.tiles.some((t) => t.ch === 'h' && isVisible(t));

        if (hasVisibleH && rawKey === 'h') {
          applyCatch(catchLetter(stackRef.current, 'h'));
        } else if (hintsLeft > 0) {
          e.preventDefault();
          triggerHint();
        }
        return;
      }

      if (/^[a-zA-Z]$/.test(rawKey)) {
        applyCatch(catchLetter(stackRef.current, rawKey));
      }
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ended, slowsLeft, hintsLeft, goNext, triggerSlow, triggerHint, applyCatch]);

  const accuracy = calcAccuracy(correctCatches, totalCatches);

  const islandLevel: IslandLevel =
    timeLeftSec <= 3 ? 'critical' : timeLeftSec <= 5 ? 'warn' : 'ok';

  if (!word || !stack) {
    return (
      <main className="animate-fade-in mx-auto flex w-full max-w-2xl flex-1 flex-col px-4 py-8 sm:px-6">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-surface px-3.5 text-sm font-semibold text-muted transition hover:text-ink active:scale-95"
          >
            <X className="h-4 w-4" />
            {t('Thoát')}
          </button>
        </div>
        <p className="mt-10 rounded-2xl border border-line bg-surface p-6 text-center text-muted">
          {t('Không có đủ từ phù hợp trong chủ đề này.')}
        </p>
      </main>
    );
  }

  const targetLetters = word.word.toLowerCase().split('');
  const currentTargetLetter = targetLetters[placed];
  const timeLimit = timeFor(word.word);

  return (
    <main className="animate-fade-in mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 py-4 sm:px-6 lg:h-screen lg:overflow-hidden">
      {/* Hàng đầu: Nút Thoát + Island ở giữa + Bộ đếm từ */}
      <div className="relative flex items-center justify-between gap-3">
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
            testIdPrefix="ls"
            ariaLabel={t('Trạng thái trò chơi')}
            left={<IslandLives lives={lives} max={LIVES} />}
            center={
              <IslandTimer
                seconds={timeLeftSec}
                limit={timeLimit}
                level={islandLevel}
                label={t('Thời gian còn lại')}
              />
            }
            score={score}
            level={islandLevel}
            tickKey={timeLeftSec}
            progress={(placed / word.word.length) * 100}
            notice={notice}
          />
        </div>

        <span className="text-sm font-semibold tabular-nums text-ink">
          {t('Từ {i}/{n}', { i: index + 1, n: list.length })}
        </span>
      </div>

      {/* Nội dung chính Bento 2 cột */}
      <div className="mt-3 lg:mt-10 flex flex-1 flex-col gap-4 overflow-y-auto lg:min-h-0 lg:flex-row lg:gap-6 lg:overflow-hidden">
        {/* Cột trái: Thẻ chính chứa nghĩa, ô đích, khung rơi và nút hỗ trợ */}
        <div className="flex flex-1 flex-col justify-between gap-3 lg:min-h-0 lg:w-2/3">
          <div className="flex flex-1 flex-col justify-between rounded-[36px] bg-surface p-5 sm:p-6 shadow-card lg:min-h-0">
            <div>
              <p className="text-center text-xs font-bold uppercase tracking-wider text-muted">
                {t('Xếp các chữ rơi thành từ có nghĩa này')}
              </p>
              <p
                className="mt-2 text-center text-xl font-bold leading-snug sm:text-2xl"
                style={{ color: 'var(--meaning)' }}
              >
                {meaning(word)}
              </p>

              {/* Các ô chữ đích */}
              <div
                className="mt-4 flex flex-wrap justify-center gap-1.5"
                aria-label={t('Từ cần xếp')}
              >
                {targetLetters.map((ch, i) => {
                  const isPlaced = i < placed;
                  const isCur = i === placed && !ended;

                  return (
                    <span
                      key={i}
                      data-testid="slot"
                      style={{ '--i': i } as React.CSSProperties}
                      className={`ls-cell flex h-11 w-9 items-center justify-center rounded-xl border-2 text-xl font-extrabold uppercase transition-all ${
                        isPlaced
                          ? 'border-ok bg-ok/10 text-ok ls-slot-pop'
                          : ended
                          ? 'border-bad bg-bad/10 text-bad'
                          : isCur
                          ? 'border-accent/80 bg-accent/5 text-transparent'
                          : 'border-dashed border-line text-transparent'
                      } ${done ? 'ls-slot-complete' : ''}`}
                    >
                      {isPlaced || ended ? ch : '_'}
                    </span>
                  );
                })}
              </div>
            </div>

            {/* Khung rơi */}
            <div
              data-testid="stack-field"
              className={`ls-well relative mx-auto my-3 h-64 sm:h-72 w-full max-w-md overflow-hidden rounded-[28px] border-2 transition-colors ${
                isSlowActive
                  ? 'ls-field-slow'
                  : flash === 'wrong'
                  ? 'border-bad bg-bad/10 ls-tile-wrong'
                  : ended && !done
                  ? 'ls-frame-timeout'
                  : 'border-line'
              }`}
            >
              <div className="ls-well-back" aria-hidden="true" />
              <div className="ls-well-rail ls-well-rail-l" aria-hidden="true" />
              <div className="ls-well-rail ls-well-rail-r" aria-hidden="true" />
              <div className="ls-well-floor" aria-hidden="true" />
              <FallingTiles
                key={word.id}
                initialTiles={stack.tiles}
                ended={ended}
                activeHintTileId={activeHintTileId}
                nextTargetLetter={currentTargetLetter}
                onCatch={handleCatchTile}
                tileDomRefs={tileDomRefs}
              />
            </div>

            {/* Duy nhất 1 thanh progressbar trong toàn bộ trang */}
            <div>
              <div
                role="progressbar"
                aria-label={t('Thời gian')}
                aria-valuenow={Math.round(timeLeftSec)}
                aria-valuemin={0}
                aria-valuemax={timeLimit}
                className="h-2 w-full overflow-hidden rounded-full bg-line"
              >
                <div
                  className={`h-full rounded-full transition-[width] duration-150 ${
                    islandLevel === 'critical'
                      ? 'bg-bad'
                      : islandLevel === 'warn'
                      ? 'bg-[#FF9F0A]'
                      : 'bg-accent'
                  }`}
                  style={{
                    width: `${Math.max(0, Math.min(100, (timeLeftSec / timeLimit) * 100))}%`,
                  }}
                />
              </div>
            </div>

            {/* Trạng thái kết thúc từ */}
            {ended ? (
              <div
                role="status"
                className={`mt-3 rounded-2xl p-4 text-sm ${
                  done ? 'bg-ok/10 border border-ok/30' : 'bg-bad/10 border border-bad/30'
                }`}
              >
                <p className={`font-bold ${done ? 'text-ok' : 'text-bad'}`}>
                  {done
                    ? t('Xếp xong!')
                    : t('Hết giờ! Từ đúng là "{w}".', { w: word.word })}
                </p>
                <p className="mt-1 text-ink">
                  <span className="font-bold">{word.word}</span>{' '}
                  <span className="font-mono text-xs text-accent">{word.ipa}</span>
                </p>
                {!shouldAutoAdvance(done) ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (autoAdvanceTimerRef.current) {
                        clearTimeout(autoAdvanceTimerRef.current);
                        autoAdvanceTimerRef.current = null;
                      }
                      goNext();
                    }}
                    className="mt-3 ml-auto flex h-11 items-center gap-2 rounded-xl bg-brand px-6 text-sm font-bold text-white transition hover:brightness-110 active:scale-95"
                  >
                    {lives <= 0 || index + 1 >= list.length
                      ? t('Xem kết quả (Enter)')
                      : t('Từ tiếp (Enter)')}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                ) : (
                  <div className="mt-3 h-11" aria-hidden="true" />
                )}
              </div>
            ) : (
              <div className="mt-3 flex flex-col gap-2">
                <div className="flex items-center justify-center gap-3">
                  <button
                    type="button"
                    data-testid="ls-btn-slow"
                    onClick={triggerSlow}
                    disabled={slowsLeft <= 0}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full bg-soft px-4 text-xs font-bold text-ink transition hover:bg-line active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Timer className="h-3.5 w-3.5 text-accent" />
                    <span>{t('Làm chậm ({n})', { n: slowsLeft })}</span>
                    <kbd className="ml-1 rounded bg-surface px-1.5 py-0.5 text-[10px] font-mono text-muted shadow-xs">
                      S
                    </kbd>
                  </button>

                  <button
                    type="button"
                    data-testid="ls-btn-hint"
                    onClick={triggerHint}
                    disabled={hintsLeft <= 0}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full bg-soft px-4 text-xs font-bold text-ink transition hover:bg-line active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Lightbulb className="h-3.5 w-3.5 text-sun-ink" />
                    <span>{t('Gợi ý ({n})', { n: hintsLeft })}</span>
                    <kbd className="ml-1 rounded bg-surface px-1.5 py-0.5 text-[10px] font-mono text-muted shadow-xs">
                      H
                    </kbd>
                  </button>
                </div>
                <p className="text-center text-xs text-muted">
                  {t('Gõ chữ cái hoặc bấm vào chữ đang rơi. Bắt nhầm chữ sẽ mất tim.')}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Cột phải: Lưới 6 widget thông số Bento */}
        <div className="grid grid-cols-2 gap-3 lg:w-1/3 lg:auto-rows-min">
          {/* 1. Từ đã xếp */}
          <section
            data-testid="ls-stat-words"
            className="widget flex flex-col justify-between rounded-[26px] bg-surface p-4 shadow-card"
          >
            <div className="flex items-center justify-between">
              <WidgetLabel>{t('Từ đã xếp')}</WidgetLabel>
              <Sparkles className="h-4 w-4 text-accent" />
            </div>
            <div className="my-1">
              <span className="widget-num text-3xl font-extrabold text-ink">
                {wordsCompleted}
              </span>
              <span className="text-sm font-semibold text-muted"> / {list.length}</span>
            </div>
            <p className="text-[11px] font-semibold text-muted">
              {index + 1} / {list.length}
            </p>
          </section>

          {/* 2. Mạng (kèm aria-label để test cũ tìm thấy) */}
          <section
            data-testid="ls-stat-lives"
            aria-label={`${Math.max(0, lives)} ${t('mạng')}`}
            className="widget flex flex-col justify-between rounded-[26px] bg-surface p-4 shadow-card"
          >
            <div className="flex items-center justify-between">
              <WidgetLabel>{t('Mạng')}</WidgetLabel>
              <Heart className={`h-4 w-4 ${lives > 0 ? 'fill-bad text-bad' : 'text-muted'}`} />
            </div>
            <div className="my-1 flex items-baseline gap-2">
              <span className="widget-num text-3xl font-extrabold text-ink">{lives}</span>
              <span className="text-sm font-semibold text-muted">/ {LIVES}</span>
            </div>
            <div className="flex gap-1" aria-hidden="true">
              {Array.from({ length: LIVES }, (_, i) => (
                <Heart
                  key={i}
                  className={`h-3.5 w-3.5 ${i < lives ? 'fill-bad text-bad' : 'text-line'}`}
                />
              ))}
            </div>
          </section>

          {/* 3. Bắt chuẩn (Activity Ring) */}
          <section
            data-testid="ls-stat-accuracy"
            className="widget flex flex-col items-center justify-center rounded-[26px] bg-surface p-4 text-center shadow-card"
          >
            <WidgetLabel>{t('Bắt chuẩn')}</WidgetLabel>
            <span className="sr-only">{accuracy}%</span>
            <div className="mt-2" aria-hidden="true">
              <Ring value={accuracy / 100} size={76} stroke={8} color="var(--ok)">
                <span className="widget-num text-lg text-ink">{accuracy}%</span>
              </Ring>
            </div>
          </section>

          {/* 4. Chuỗi */}
          <section
            data-testid="ls-stat-streak"
            className={`widget flex flex-col justify-between rounded-[26px] bg-surface p-4 shadow-card transition-colors ${
              streak >= 2 ? 'widget--yellow' : ''
            }`}
          >
            <div className="flex items-center justify-between">
              <WidgetLabel>{t('Chuỗi')}</WidgetLabel>
              <Flame
                className="h-4 w-4"
                style={{ color: streak >= 2 ? '#1C1400' : '#FF9F0A' }}
              />
            </div>
            <div className="my-1">
              <span className="widget-num text-3xl font-extrabold">{streak}</span>
            </div>
            <p className="text-[11px] font-semibold opacity-75">
              {t('Tốt nhất ×{n}', { n: bestStreak })}
            </p>
          </section>

          {/* 5. Điểm XP */}
          <section
            data-testid="ls-stat-xp"
            className="widget flex flex-col justify-between rounded-[26px] bg-surface p-4 shadow-card"
          >
            <div className="flex items-center justify-between">
              <WidgetLabel>{t('Điểm XP')}</WidgetLabel>
              <span className="text-xs font-bold text-accent">+{score}</span>
            </div>
            <div className="my-1">
              <span className="widget-num text-3xl font-extrabold text-brand">
                {formatInt(score, locale)}
              </span>
            </div>
            <p className="text-[11px] font-semibold text-muted">{t('Điểm')}</p>
          </section>

          {/* 6. Làm chậm */}
          <section
            data-testid="ls-stat-slow"
            className={`widget flex flex-col justify-between rounded-[26px] bg-surface p-4 shadow-card ${
              isSlowActive ? 'border border-[#2B5CFF]' : ''
            }`}
          >
            <div className="flex items-center justify-between">
              <WidgetLabel>{t('Làm chậm')}</WidgetLabel>
              <Timer className="h-4 w-4 text-accent" />
            </div>
            <div className="my-1">
              <span className="widget-num text-3xl font-extrabold text-ink">{slowsLeft}</span>
              <span className="text-sm font-semibold text-muted"> / {MAX_SLOWS}</span>
            </div>
            <p className="text-[11px] font-semibold text-muted">
              {t('Còn {n}/2', { n: slowsLeft })}
            </p>
          </section>
        </div>
      </div>
    </main>
  );
};

export default LetterStackGame;
