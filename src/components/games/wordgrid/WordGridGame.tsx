'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameProps } from '@/games/types';
import { StorageService } from '@/services/storageService';
import { soundService } from '@/services/soundService';
import { useLocale } from '@/i18n/LocaleProvider';
import { formatInt } from '@/lib/core/format';
import { prioritizeWords } from '@/lib/learning/questions';
import { RoundTracker } from '@/lib/learning/roundTracker';
import {
  calculateGridAccuracy,
  clueMask,
  formatElapsed,
  generateGrid,
  gridWordScore,
  gridWordScoreWithHints,
  lineCells,
  matchSelection,
  pickHintCell,
  sameCell,
  snapLine,
  WORD_PALETTE,
  type Cell,
  type PlacedWord,
} from '@/lib/games/wordGrid';
import { GameStatusIsland, IslandChip } from '@/components/island/GameStatusIsland';
import { useIslandNotice } from '@/hooks/useIslandNotice';
import { CountUp, Ring, WidgetLabel } from '@/components/widgets/primitives';
import { Check, Clock, Flag, Flame, Search, Sparkles, X } from 'lucide-react';
import './wordgrid.css';

function haptic(pattern: number | number[]) {
  try {
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    navigator.vibrate(pattern);
  } catch {
    // bỏ qua
  }
}

const SPARKS = Array.from({ length: 8 }, (_, i) => i * 45);

/**
 * Nối chữ trong lưới (WordGridGame):
 * Tìm các từ vựng tiếng Anh giấu trên các đường thẳng 8 hướng (ngang, dọc, 4 đường chéo, xuôi/ngược).
 * UI kính macOS 3D thực tế với bảng nghiêng nhẹ, các viên gạch kính nổi, viên thuốc kính bo tròn
 * phủ lên đường nối khi kéo/chạm, Dynamic Island và 6 widget bento.
 */
const WordGridGame: React.FC<GameProps> = ({
  words,
  stats,
  paused = false,
  onStatsUpdate,
  onFinishRound,
  onExit,
}) => {
  const { t, locale, meaning } = useLocale();

  const grid = useMemo(
    () => generateGrid(words, { count: 6, ordered: prioritizeWords(words, stats) }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ sinh đề một lần duy nhất cho mỗi ván
    [words]
  );

  const [tracker] = useState(() => new RoundTracker());
  const { notice, notify } = useIslandNotice();

  const [path, setPath] = useState<Cell[]>([]);
  const [found, setFound] = useState<string[]>([]);
  const [score, setScore] = useState(0);
  const [shake, setShake] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [hintsRemaining, setHintsRemaining] = useState(3);
  const [hintCell, setHintCell] = useState<Cell | null>(null);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [totalAttempts, setTotalAttempts] = useState(0);
  const [recentMatchPath, setRecentMatchPath] = useState<Cell[] | null>(null);

  const pausedRef = useRef(paused);
  const pathRef = useRef<Cell[]>([]);
  const startCell = useRef<Cell | null>(null);
  const dragging = useRef(false);
  const dragged = useRef(false);
  const suppressClick = useRef(false);
  const finished = useRef(false);
  const streakRef = useRef(0);
  const lastHitTimeRef = useRef<number | null>(null);
  const hintedWordsRef = useRef<Map<string, number>>(new Map());
  const hintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const matchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shakeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const onStatsUpdateRef = useRef(onStatsUpdate);
  const onFinishRoundRef = useRef(onFinishRound);
  const onExitRef = useRef(onExit);
  const tRef = useRef(t);
  const notifyRef = useRef(notify);

  useEffect(() => {
    pausedRef.current = paused;
    onStatsUpdateRef.current = onStatsUpdate;
    onFinishRoundRef.current = onFinishRound;
    onExitRef.current = onExit;
    tRef.current = t;
    notifyRef.current = notify;
  });

  useEffect(() => {
    tracker.begin(performance.now());
  }, [tracker]);

  // Bộ đếm thời gian tăng dần, dùng chênh lệch performance.now() và không phụ thuộc props của cha
  useEffect(() => {
    let lastTick = performance.now();
    let accumulatedMs = 0;

    const interval = setInterval(() => {
      const now = performance.now();
      const dt = Math.min(250, Math.max(0, now - lastTick));
      lastTick = now;

      if (pausedRef.current || document.hidden || finished.current) return;
      accumulatedMs += dt;
      const sec = Math.floor(accumulatedMs / 1000);
      setElapsedSeconds(sec);
    }, 250);

    return () => clearInterval(interval);
  }, []);

  // Dọn dẹp timer khi unmount
  useEffect(() => {
    return () => {
      if (hintTimerRef.current) clearTimeout(hintTimerRef.current);
      if (matchTimerRef.current) clearTimeout(matchTimerRef.current);
      if (shakeTimerRef.current) clearTimeout(shakeTimerRef.current);
    };
  }, []);

  const setSel = useCallback((p: Cell[]) => {
    pathRef.current = p;
    setPath(p);
  }, []);

  const finish = useCallback(
    (foundNow: string[]) => {
      if (finished.current || !grid) return;
      finished.current = true;
      for (const p of grid.placed) {
        if (foundNow.includes(p.text)) continue;
        tracker.miss(p.word);
        onStatsUpdateRef.current(StorageService.recordWordError(p.word.id));
      }
      const isCleared = foundNow.length >= grid.placed.length;
      if (isCleared) {
        notifyRef.current({
          kind: 'finish',
          title: tRef.current('Tìm đủ {n} từ!', { n: grid.placed.length }),
        });
      } else {
        notifyRef.current({
          kind: 'bad',
          title: tRef.current('Bỏ cuộc'),
        });
      }
      onFinishRoundRef.current(tracker.result(performance.now()));
    },
    [grid, tracker]
  );

  const submit = useCallback(() => {
    if (!grid || pausedRef.current || finished.current) return;
    const cur = pathRef.current;
    if (cur.length === 0) return;

    const hit: PlacedWord | null = cur.length >= 2 ? matchSelection(grid, cur, new Set(found)) : null;

    if (!hit) {
      if (cur.length >= 2) {
        tracker.slip();
        setTotalAttempts((prev) => prev + 1);
        streakRef.current = 0;
        lastHitTimeRef.current = null;
        setStreak(0);
        soundService.playErrorSound();
        haptic(45);
        setShake(true);
        if (shakeTimerRef.current) clearTimeout(shakeTimerRef.current);
        shakeTimerRef.current = setTimeout(() => setShake(false), 380);
        notifyRef.current({
          kind: 'info',
          title: tRef.current('Chưa phải từ nào'),
        });
      }
      setSel([]);
      return;
    }

    setTotalAttempts((prev) => prev + 1);

    // Tính điểm kèm trừ điểm nếu từ này đã từng được gợi ý
    const hintsForThis = hintedWordsRef.current.get(hit.text) ?? 0;
    const wordScore =
      hintsForThis > 0
        ? gridWordScoreWithHints(hit.text.length, tracker.combo + 1, hintsForThis)
        : gridWordScore(hit.text.length, tracker.combo + 1);

    const c = tracker.hit(wordScore, hit.text.length);
    setScore(tracker.score);
    onStatsUpdateRef.current(StorageService.recordWordSuccess(hit.word.id, c));
    soundService.playVictorySound();
    haptic([12, 35, 12]);

    // Chuỗi liền tay: tìm 2 từ liên tiếp trong 10 giây
    const now = performance.now();
    const diff = lastHitTimeRef.current !== null ? now - lastHitTimeRef.current : null;
    let nextStreak = 1;
    if (diff !== null && diff >= 0 && diff <= 10_000) {
      nextStreak = streakRef.current + 1;
    }
    streakRef.current = nextStreak;
    lastHitTimeRef.current = now;
    setStreak(nextStreak);
    setBestStreak((prev) => Math.max(prev, nextStreak));

    if (nextStreak >= 2) {
      notifyRef.current({
        kind: 'streak',
        title: tRef.current('Liền tay ×{n}!', { n: nextStreak }),
        detail: meaning(hit.word),
        delta: wordScore,
      });
    } else {
      notifyRef.current({
        kind: 'good',
        title: hit.text.toUpperCase(),
        detail: meaning(hit.word),
        delta: wordScore,
      });
    }

    // Hiệu ứng bật xanh viên thuốc và pop ô
    setRecentMatchPath(cur);
    if (matchTimerRef.current) clearTimeout(matchTimerRef.current);
    matchTimerRef.current = setTimeout(() => {
      setRecentMatchPath(null);
      matchTimerRef.current = null;
    }, 500);

    const nextFound = [...found, hit.text];
    setFound(nextFound);
    setSel([]);

    if (nextFound.length >= grid.placed.length) {
      finish(nextFound);
    }
  }, [grid, found, tracker, setSel, finish, meaning]);

  /**
   * Xử lý chạm/click ô (hỗ trợ chọn 2 lần chạm: ô đầu, ô cuối và bước từng ô).
   */
  const handleCellTap = useCallback(
    (cell: Cell) => {
      if (pausedRef.current || finished.current) return;
      const cur = pathRef.current;

      if (cur.length === 0) {
        setSel([cell]);
        return;
      }

      if (cur.length === 1) {
        const start = cur[0];
        if (sameCell(start, cell)) {
          setSel([]);
          return;
        }
        const line = lineCells(start, cell);
        if (line) {
          setSel(line);
        } else {
          setSel([cell]);
        }
        return;
      }

      // cur.length >= 2
      const prev = cur[cur.length - 2];
      if (sameCell(prev, cell)) {
        // Bấm lại ô liền trước thì rút ngắn
        setSel(cur.slice(0, -1));
        return;
      }

      const last = cur[cur.length - 1];
      if (sameCell(last, cell)) {
        // Bấm lại ô cuối thì chốt từ
        submit();
        return;
      }

      // Kiểm tra xem ô mới có nối tiếp đường thẳng từ ô đầu không
      const start = cur[0];
      const newLine = lineCells(start, cell);
      if (newLine) {
        setSel(newLine);
        return;
      }

      // Nếu không thẳng hàng, bắt đầu chọn đường mới với ô này
      setSel([cell]);
    },
    [setSel, submit]
  );

  const applyHint = useCallback(() => {
    if (pausedRef.current || finished.current || hintsRemaining <= 0 || !grid) return;
    const cell = pickHintCell(grid, found);
    if (!cell) return;

    // Đánh dấu từ được gợi ý để trừ điểm
    const targetWord = grid.placed.find((p) => !found.includes(p.text) && sameCell(p.path[0], cell));
    if (targetWord) {
      const cur = hintedWordsRef.current.get(targetWord.text) ?? 0;
      hintedWordsRef.current.set(targetWord.text, cur + 1);
    }

    setHintsRemaining((prev) => Math.max(0, prev - 1));
    setHintCell(cell);
    soundService.playShootSound();
    haptic(20);
    notifyRef.current({
      kind: 'info',
      title: tRef.current('Gợi ý ô đầu tiên'),
      detail: tRef.current('Ô đầu của một từ đang nhấp nháy'),
    });

    if (hintTimerRef.current) clearTimeout(hintTimerRef.current);
    hintTimerRef.current = setTimeout(() => {
      setHintCell(null);
      hintTimerRef.current = null;
    }, 4000);
  }, [grid, found, hintsRemaining]);

  const cellFromPoint = (x: number, y: number): Cell | null => {
    if (typeof document === 'undefined') return null;
    const el = document.elementFromPoint(x, y) as HTMLElement | null;
    const btn = el?.closest<HTMLElement>('[data-cell]');
    if (!btn) return null;
    const [r, c] = btn.dataset.cell!.split(',').map(Number);
    return [r, c];
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (pausedRef.current || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.isComposing || e.keyCode === 229) return;

      if (e.key === 'Enter') {
        e.preventDefault();
        submit();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        setSel([]);
      } else if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        applyHint();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [submit, setSel, applyHint]);

  if (!grid) {
    return (
      <main className="animate-fade-in mx-auto flex w-full max-w-2xl flex-1 flex-col px-4 py-8 sm:px-6">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 py-1.5 text-sm font-semibold text-muted hover:text-ink active:scale-95"
          >
            <X className="h-4 w-4" />
            {t('Thoát')}
          </button>
          <div className="text-sm font-semibold tabular-nums text-ink">
            {t('Điểm')}: {score}
          </div>
        </div>
        <p className="mt-10 rounded-2xl border border-line bg-surface p-6 text-center text-muted">
          {t('Không có đủ từ phù hợp để tạo lưới chữ.')}
        </p>
      </main>
    );
  }

  const selCells = new Set(path.map((c) => `${c[0]},${c[1]}`));
  const typed = path.map(([r, c]) => grid.letters[r]?.[c] ?? '').join('');
  const accuracy = calculateGridAccuracy(found.length, totalAttempts);

  // Map vị trí màu cho từng từ đã tìm
  const foundWordMap = new Map<string, number>();
  grid.placed.forEach((p, idx) => {
    if (found.includes(p.text)) {
      foundWordMap.set(p.text, idx);
    }
  });

  return (
    <main className="animate-fade-in mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 py-3 sm:px-6 lg:h-screen lg:flex-none lg:overflow-hidden lg:py-3">
      {/* Hàng đầu: Nút Thoát, Dynamic Island, Bộ đếm ngắn */}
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
            testIdPrefix="wg"
            ariaLabel={t('Trạng thái trò chơi')}
            left={
              <IslandChip icon={<Search className="h-3.5 w-3.5 text-[#5AA2FF]" />}>
                {t('Tìm {found}/{total}', { found: found.length, total: grid.placed.length })}
              </IslandChip>
            }
            center={
              <IslandChip icon={<Clock className="h-3.5 w-3.5 text-[#30D158]" />}>
                {formatElapsed(elapsedSeconds)}
              </IslandChip>
            }
            score={score}
            progress={grid.placed.length > 0 ? (found.length / grid.placed.length) * 100 : 0}
            notice={notice}
          />
        </div>

        <div className="text-sm font-semibold tabular-nums text-ink">
          {t('Tìm {found}/{total}', { found: found.length, total: grid.placed.length })}
        </div>
      </div>

      {/* Tiến độ chính: DUY NHẤT một phần tử mang role="progressbar" trong cả trang */}
      <div
        role="progressbar"
        aria-label={t('Tiến độ tìm từ')}
        aria-valuenow={found.length}
        aria-valuemin={0}
        aria-valuemax={grid.placed.length}
        className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-soft lg:mt-3"
      >
        <div
          className="h-full rounded-full bg-brand transition-[width] duration-300"
          style={{
            width: `${grid.placed.length > 0 ? (found.length / grid.placed.length) * 100 : 0}%`,
          }}
        />
      </div>

      {/* Thân trang 2 cột trên desktop */}
      <div className="mt-3 flex flex-1 flex-col gap-4 overflow-y-auto lg:min-h-0 lg:flex-row lg:gap-6 lg:overflow-hidden">
        {/* Cột trái (rộng): Bảng chữ cái kính 3D thực tế và khu vực điều khiển */}
        <div className="flex flex-1 flex-col items-center justify-between rounded-[36px] bg-surface p-4 shadow-card sm:p-6 lg:min-h-0">
          {/* Viên thuốc hiển thị chữ đang ghép ở phía trên lưới */}
          <div className="flex min-h-11 items-center justify-center">
            <div className="inline-flex min-h-10 items-center justify-center rounded-full border border-line bg-soft px-6 py-1.5 shadow-sm">
              <span
                data-testid="wg-typed"
                className="font-mono text-xl font-extrabold uppercase tracking-widest text-ink sm:text-2xl"
                aria-live="polite"
              >
                {typed.toUpperCase() || (
                  <span className="text-xs font-normal normal-case tracking-normal text-muted">
                    {t('Kéo hoặc chạm 2 đầu theo đường thẳng để ghép từ')}
                  </span>
                )}
              </span>
            </div>
          </div>

          {/* Sân khấu 3D chứa tấm kính nghiêng nhẹ và lưới chữ cái */}
          <div className="wg-board-3d relative my-auto flex w-full max-w-[420px] items-center justify-center p-1 lg:max-w-[min(540px,calc(100vh-250px))]">
            <div
              data-testid="word-grid"
              className={`wg-board-surface wg-glass-slab relative grid aspect-square w-full touch-none select-none gap-1.5 rounded-3xl p-3 sm:gap-2 ${
                shake ? 'wg-shake' : ''
              }`}
              style={{ gridTemplateColumns: `repeat(${grid.size}, minmax(0, 1fr))` }}
              onPointerDown={(e) => {
                if (pausedRef.current || finished.current) return;
                const cell = cellFromPoint(e.clientX, e.clientY);
                if (!cell) return;
                try {
                  (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
                } catch {
                  // ignore
                }
                dragging.current = true;
                dragged.current = false;
                suppressClick.current = false;
                startCell.current = cell;
                setSel([cell]);
              }}
              onPointerMove={(e) => {
                if (!dragging.current || !startCell.current) return;
                const cell = cellFromPoint(e.clientX, e.clientY);
                if (!cell) return;
                if (!sameCell(cell, startCell.current)) {
                  dragged.current = true;
                  suppressClick.current = true;
                }
                const snapped = snapLine(startCell.current, cell, grid.size);
                setSel(snapped);
              }}
              onPointerUp={(e) => {
                if (!dragging.current) return;
                try {
                  (e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId);
                } catch {
                  // ignore
                }
                dragging.current = false;
                if (dragged.current) {
                  if (pathRef.current.length >= 2) {
                    submit();
                  }
                  dragged.current = false;
                  startCell.current = null;
                } else {
                  startCell.current = null;
                }
              }}
              onPointerCancel={() => {
                dragging.current = false;
                dragged.current = false;
                startCell.current = null;
              }}
            >
              {/* Lớp SVG vẽ viên thuốc kính bo tròn (pill overlay) phủ lên các ô được chọn */}
              <svg
                viewBox="0 0 700 700"
                className="pointer-events-none absolute inset-0 z-0 h-full w-full p-3"
                aria-hidden="true"
              >
                {/* Các viên thuốc của từ đã tìm: giữ dải màu nhận biết */}
                {grid.placed.map((p, pIdx) => {
                  if (!found.includes(p.text)) return null;
                  const pal = WORD_PALETTE[pIdx % WORD_PALETTE.length];
                  const x1 = p.path[0][1] * 100 + 50;
                  const y1 = p.path[0][0] * 100 + 50;
                  const x2 = p.path[p.path.length - 1][1] * 100 + 50;
                  const y2 = p.path[p.path.length - 1][0] * 100 + 50;
                  return (
                    <g key={p.text} className="wg-pill-found">
                      <line
                        x1={x1}
                        y1={y1}
                        x2={x2}
                        y2={y2}
                        stroke={pal.line}
                        strokeWidth="68"
                        strokeLinecap="round"
                        opacity="0.45"
                      />
                      <line
                        x1={x1}
                        y1={y1}
                        x2={x2}
                        y2={y2}
                        stroke="rgba(255, 255, 255, 0.4)"
                        strokeWidth="18"
                        strokeLinecap="round"
                      />
                    </g>
                  );
                })}

                {/* Viên thuốc bật xanh quét sáng khi vừa nối đúng */}
                {recentMatchPath && recentMatchPath.length >= 2 && (
                  <g className="wg-flash">
                    <line
                      x1={recentMatchPath[0][1] * 100 + 50}
                      y1={recentMatchPath[0][0] * 100 + 50}
                      x2={recentMatchPath[recentMatchPath.length - 1][1] * 100 + 50}
                      y2={recentMatchPath[recentMatchPath.length - 1][0] * 100 + 50}
                      stroke="#30D158"
                      strokeWidth="74"
                      strokeLinecap="round"
                    />
                    <line
                      x1={recentMatchPath[0][1] * 100 + 50}
                      y1={recentMatchPath[0][0] * 100 + 50}
                      x2={recentMatchPath[recentMatchPath.length - 1][1] * 100 + 50}
                      y2={recentMatchPath[recentMatchPath.length - 1][0] * 100 + 50}
                      stroke="rgba(255, 255, 255, 0.7)"
                      strokeWidth="24"
                      strokeLinecap="round"
                    />
                  </g>
                )}

                {/* Viên thuốc kính bo tròn đang được kéo/chọn */}
                {path.length >= 2 && (
                  <g className="wg-pill-active">
                    <line
                      x1={path[0][1] * 100 + 50}
                      y1={path[0][0] * 100 + 50}
                      x2={path[path.length - 1][1] * 100 + 50}
                      y2={path[path.length - 1][0] * 100 + 50}
                      stroke={shake ? '#FF453A' : '#2B5CFF'}
                      strokeWidth="70"
                      strokeLinecap="round"
                      opacity="0.38"
                    />
                    <line
                      x1={path[0][1] * 100 + 50}
                      y1={path[0][0] * 100 + 50}
                      x2={path[path.length - 1][1] * 100 + 50}
                      y2={path[path.length - 1][0] * 100 + 50}
                      stroke="rgba(255, 255, 255, 0.55)"
                      strokeWidth="18"
                      strokeLinecap="round"
                    />
                  </g>
                )}
                {path.length === 1 && (
                  <circle
                    cx={path[0][1] * 100 + 50}
                    cy={path[0][0] * 100 + 50}
                    r={34}
                    fill="rgba(43, 92, 255, 0.3)"
                    stroke="#2B5CFF"
                    strokeWidth="3"
                  />
                )}
              </svg>

              {/* 49 ô chữ cái kính nổi */}
              {grid.letters.map((row, r) =>
                row.map((ch, c) => {
                  const k = `${r},${c}`;
                  const isSel = selCells.has(k);

                  // Tìm xem ô này có thuộc từ nào đã tìm không
                  const matchedWord = grid.placed.find(
                    (p) => found.includes(p.text) && p.path.some((cell) => sameCell(cell, [r, c]))
                  );
                  const matchedWordIdx = matchedWord ? foundWordMap.get(matchedWord.text) : undefined;
                  const wordPal =
                    matchedWordIdx !== undefined
                      ? WORD_PALETTE[matchedWordIdx % WORD_PALETTE.length]
                      : null;

                  const isHint = hintCell && sameCell(hintCell, [r, c]);
                  const isRecentPop = recentMatchPath?.some((cell) => sameCell(cell, [r, c]));

                  let cellColorClass = 'border-line bg-surface/85 text-ink hover:border-brand/60';
                  let customStyle: React.CSSProperties | undefined;

                  if (isSel) {
                    cellColorClass = 'border-brand bg-brand/25 text-brand font-extrabold';
                  } else if (wordPal) {
                    cellColorClass = 'font-extrabold';
                    customStyle = {
                      backgroundColor: wordPal.bg,
                      borderColor: wordPal.border,
                      color: wordPal.text,
                    };
                  }

                  return (
                    <button
                      key={k}
                      type="button"
                      data-cell={k}
                      aria-label={ch}
                      aria-pressed={isSel}
                      onClick={() => {
                        if (suppressClick.current) {
                          suppressClick.current = false;
                          return;
                        }
                        handleCellTap([r, c]);
                      }}
                      style={customStyle}
                      className={`wg-cell relative z-10 flex aspect-square w-full items-center justify-center rounded-2xl border-2 text-base font-bold uppercase sm:text-lg ${cellColorClass} ${
                        isHint ? 'wg-hint-pulse' : ''
                      } ${isRecentPop ? 'wg-pop' : ''}`}
                    >
                      {ch}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Hàng nút hành động dưới lưới */}
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={submit}
              disabled={path.length < 2}
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-brand px-5 text-sm font-bold text-white shadow-sm transition hover:brightness-110 active:scale-95 disabled:opacity-40"
            >
              <Check className="h-4 w-4" />
              {t('Chốt từ (Enter)')}
            </button>
            <button
              type="button"
              onClick={() => setSel([])}
              disabled={path.length === 0}
              className="inline-flex h-10 items-center gap-1.5 rounded-full border border-line bg-surface px-4 text-sm font-semibold text-muted transition hover:bg-soft hover:text-ink active:scale-95 disabled:opacity-40"
            >
              {t('Bỏ chọn')}
            </button>
            <button
              type="button"
              onClick={applyHint}
              disabled={hintsRemaining <= 0 || found.length >= grid.placed.length}
              aria-label={t('Gợi ý (H)')}
              className="inline-flex h-10 items-center gap-1.5 rounded-full border border-line bg-surface px-4 text-sm font-semibold text-ink shadow-sm transition hover:bg-soft active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Sparkles className="h-4 w-4 text-[#FFD60A]" />
              {t('Gợi ý (H)')} <span aria-hidden="true">({hintsRemaining})</span>
            </button>
          </div>
        </div>

        {/* Cột phải: 6 widget bento + Danh sách từ cần tìm */}
        <div className="flex flex-col gap-3 lg:w-1/3 lg:min-h-0">
          {/* Lưới 6 widget thông số bento nhỏ (2 cột) */}
          <div className="wg-stats grid grid-cols-2 gap-2.5 sm:gap-3">
            {/* 1. Widget Đã tìm */}
            <section
              data-testid="wg-stat-found"
              className="widget flex flex-col justify-between rounded-[26px] p-3.5 sm:p-4"
            >
              <WidgetLabel>{t('Đã tìm')}</WidgetLabel>
              <div className="my-1">
                <span className="widget-num text-2xl font-extrabold text-ink sm:text-3xl">
                  {found.length} / {grid.placed.length}
                </span>
              </div>
              <p className="text-[11px] font-semibold text-muted">
                {t('{n} từ cần tìm', { n: grid.placed.length })}
              </p>
            </section>

            {/* 2. Widget Thời gian */}
            <section
              data-testid="wg-stat-time"
              className="widget flex flex-col justify-between rounded-[26px] p-3.5 sm:p-4"
            >
              <WidgetLabel>{t('Thời gian')}</WidgetLabel>
              <div className="my-1">
                <span className="widget-num text-2xl font-extrabold tabular-nums text-ink sm:text-3xl">
                  {formatElapsed(elapsedSeconds)}
                </span>
              </div>
              <p className="text-[11px] font-semibold text-muted">{t('Bấm giờ tăng dần')}</p>
            </section>

            {/* 3. Widget Chính xác */}
            <section
              data-testid="wg-stat-accuracy"
              className="widget flex flex-col items-center justify-center rounded-[26px] p-3 text-center sm:p-4"
            >
              <WidgetLabel>{t('Chính xác')}</WidgetLabel>
              <div aria-hidden="true" className="mt-1">
                <Ring value={accuracy / 100} size={64} stroke={7} color="var(--ok)">
                  <span className="widget-num text-base font-extrabold text-ink">{accuracy}%</span>
                </Ring>
              </div>
            </section>

            {/* 4. Widget Liền tay */}
            <section
              data-testid="wg-stat-streak"
              className={`widget flex flex-col justify-between rounded-[26px] p-3.5 sm:p-4 transition-colors ${
                streak >= 2 ? 'widget--yellow' : ''
              }`}
            >
              <div className="flex items-center justify-between">
                <WidgetLabel>{t('Liền tay')}</WidgetLabel>
                <Flame
                  className="h-4 w-4"
                  style={{ color: streak >= 2 ? '#FF9F0A' : 'var(--muted)' }}
                />
              </div>
              <div className="my-1">
                <span className="widget-num text-2xl font-extrabold sm:text-3xl">{streak}</span>
              </div>
              <p className="text-[11px] font-semibold opacity-75">
                {t('Tốt nhất ×{n}', { n: bestStreak })}
              </p>
            </section>

            {/* 5. Widget XP */}
            <section
              data-testid="wg-stat-xp"
              className="widget flex flex-col justify-between rounded-[26px] p-3.5 sm:p-4"
            >
              <WidgetLabel>{t('XP')}</WidgetLabel>
              <div className="my-1">
                <span className="widget-num text-2xl font-extrabold text-brand sm:text-3xl">
                  +<CountUp value={tracker.xp} format={(n) => formatInt(n, locale)} />
                </span>
              </div>
              <p className="text-[11px] font-semibold text-muted">
                {t('Điểm')}: {formatInt(score, locale)}
              </p>
            </section>

            {/* 6. Widget Gợi ý */}
            <section
              data-testid="wg-stat-hints"
              className="widget flex flex-col justify-between rounded-[26px] p-3.5 sm:p-4"
            >
              <WidgetLabel>{t('Gợi ý còn')}</WidgetLabel>
              <div className="my-1">
                <span className="widget-num text-2xl font-extrabold text-ink sm:text-3xl">
                  {hintsRemaining} / 3
                </span>
              </div>
              <p className="text-[11px] font-semibold text-muted">{t('Tối đa 3 lần')}</p>
            </section>
          </div>

          {/* Danh sách từ cần tìm bento hoá + Nút Bỏ cuộc */}
          <div className="flex flex-1 flex-col overflow-hidden rounded-[26px] border border-line bg-surface p-4 shadow-card">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wider text-muted">
                {t('Tìm các từ có nghĩa sau')}
              </p>
              <span className="text-xs font-semibold text-muted">
                {found.length} / {grid.placed.length}
              </span>
            </div>

            <ul className="mt-2.5 flex-1 space-y-2 overflow-y-auto pr-1">
              {grid.placed.map((p, idx) => {
                const ok = found.includes(p.text);
                const palette = WORD_PALETTE[idx % WORD_PALETTE.length];
                return (
                  <li
                    key={p.text}
                    data-testid="clue"
                    data-word={p.text}
                    data-found={ok}
                    className={`relative flex items-center justify-between rounded-xl border px-3 py-2 text-sm transition-all ${
                      ok ? 'border-ok/40 bg-ok/10 text-ok' : 'border-line bg-soft text-ink'
                    }`}
                  >
                    <span className={`font-semibold ${ok ? 'line-through opacity-70' : 'text-[#FFD60A]'}`}>
                      {meaning(p.word)}
                    </span>
                    <span
                      className="ml-2 font-mono text-xs font-bold"
                      style={{ color: ok ? palette.text : 'inherit' }}
                    >
                      {ok ? p.text.toUpperCase() : clueMask(p.text)}
                    </span>
                    {ok &&
                      SPARKS.map((a) => (
                        <span
                          key={a}
                          aria-hidden
                          className="fc-spark"
                          style={{ '--a': `${a}deg` } as React.CSSProperties}
                        />
                      ))}
                  </li>
                );
              })}
            </ul>

            <div className="mt-3 border-t border-line pt-2">
              <button
                type="button"
                onClick={() => finish(found)}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-line bg-soft/60 py-2 text-xs font-semibold text-muted transition hover:bg-soft hover:text-ink active:scale-95"
              >
                <Flag className="h-3.5 w-3.5" />
                {t('Bỏ cuộc và xem kết quả')}
              </button>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
};

export default WordGridGame;
