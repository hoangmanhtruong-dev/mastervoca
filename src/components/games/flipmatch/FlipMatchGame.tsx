'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameProps } from '@/games/types';
import { StorageService } from '@/services/storageService';
import { soundService } from '@/services/soundService';
import { useLocale } from '@/i18n/LocaleProvider';
import { prioritizeWords } from '@/lib/learning/questions';
import { RoundTracker } from '@/lib/learning/roundTracker';
import { buildBoard, CRITICAL_AT, matchGain, MISS_PENALTY, timeBonus, TIME_LIMIT, WARN_AT } from '@/lib/games/flipMatch';
import { GameIsland, type GameNotice } from '@/components/island/GameIsland';
import { HelpCircle, X } from 'lucide-react';

/** Rung nhẹ trên thiết bị hỗ trợ (điện thoại); bỏ qua nếu không có hoặc người dùng giảm chuyển động */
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

/**
 * Lật thẻ ghép cặp: bàn 4x4, ghép từ với nghĩa trong 2 phút. Điểm: mỗi cặp 100 + thưởng chuỗi, lật nhầm trừ 10, ghép hết bàn thì thưởng thời gian còn lại.
 * Mọi phản hồi (ghép đúng, nhầm, sắp hết giờ, hết giờ, cộng điểm) hiện trên Dynamic Island ở giữa đỉnh màn hình.
 */
const FlipMatchGame: React.FC<GameProps> = ({ words, stats, paused = false, onStatsUpdate, onFinishRound, onExit }) => {
  const { t, meaning } = useLocale();
  const board = useMemo(
    () => buildBoard(prioritizeWords(words, stats), meaning),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ xếp lại bàn khi đổi bộ từ
    [words, meaning]
  );
  const pairs = board.length / 2;
  const byPair = useMemo(() => new Map(words.map((w) => [w.id, w])), [words]);

  const [tracker] = useState(() => new RoundTracker());
  const [flipped, setFlipped] = useState<string[]>([]);
  const [matched, setMatched] = useState<Set<string>>(() => new Set());
  const [missIds, setMissIds] = useState<string[]>([]);
  const [moves, setMoves] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [score, setScore] = useState(0);
  const [notice, setNotice] = useState<GameNotice | null>(null);
  const [locked, setLocked] = useState(false);
  const mistaken = useRef(new Set<string>());
  const streak = useRef(0);
  const finished = useRef(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const pausedRef = useRef(paused);
  // Giá trị mới nhất cho các hàm hẹn giờ (tránh đọc state cũ)
  const live = useRef({ seconds: 0, moves: 0, matched: 0, score: 0 });
  const noticeSeq = useRef(0);

  useEffect(() => {
    pausedRef.current = paused;
  });

  const notify = useCallback((n: Omit<GameNotice, 'id'>) => {
    noticeSeq.current += 1;
    setNotice({ id: noticeSeq.current, ...n });
  }, []);

  const addScore = useCallback((delta: number): number => {
    const next = Math.max(0, live.current.score + delta);
    const applied = next - live.current.score;
    live.current.score = next;
    setScore(next);
    return applied;
  }, []);

  const accuracyOf = (matchedCount: number, totalMoves: number) => (totalMoves > 0 ? Math.round((matchedCount / Math.max(matchedCount, totalMoves)) * 100) : 0);

  const finish = useCallback(
    (cleared: boolean) => {
      if (finished.current) return;
      finished.current = true;
      const { moves: m, matched: done, score: finalScore } = live.current;
      const result = tracker.result(performance.now(), {
        wordsLearned: cleared ? pairs : done,
        score: finalScore,
        accuracy: cleared ? Math.round((pairs / Math.max(pairs, m)) * 100) : accuracyOf(done, m),
        ...(cleared ? {} : { gameOver: true, timeUp: true }),
      });
      timers.current.push(setTimeout(() => onFinishRound(result), 1800));
    },
    [pairs, tracker, onFinishRound]
  );

  // Mỗi giây: đếm ngược, báo "sắp hết giờ", nhịp đếm những giây cuối, và hết giờ
  const onTick = useRef<(s: number) => void>(() => {});
  useEffect(() => {
    onTick.current = (s: number) => {
      const left = TIME_LIMIT - s;
      if (left === WARN_AT) {
        notify({ kind: 'warn', title: t('Sắp hết giờ!'), detail: t('Còn {n} giây', { n: left }) });
        haptic(30);
      } else if (left > 0 && left <= CRITICAL_AT) {
        soundService.playShootSound();
        haptic(12);
      } else if (left <= 0) {
        setLocked(true);
        soundService.playErrorSound();
        haptic([60, 40, 60]);
        notify({ kind: 'timeout', title: t('Hết giờ!'), detail: t('Đã ghép {a}/{b} cặp', { a: live.current.matched, b: pairs }) });
        finish(false);
      }
    };
  });

  useEffect(() => {
    tracker.begin(performance.now());
    const id = setInterval(() => {
      if (pausedRef.current || document.hidden || finished.current) return;
      live.current.seconds += 1;
      setSeconds(live.current.seconds);
      onTick.current(live.current.seconds);
    }, 1000);
    const pending = timers.current;
    return () => {
      clearInterval(id);
      pending.forEach(clearTimeout);
    };
  }, [tracker]);

  const flip = (cardId: string) => {
    if (locked || pausedRef.current || finished.current) return;
    const card = board.find((c) => c.id === cardId);
    if (!card || matched.has(card.pairId) || flipped.includes(cardId)) return;
    const next = [...flipped, cardId];
    setFlipped(next);
    soundService.playShootSound();
    haptic(8);
    if (next.length < 2) return;

    const [a, b] = next.map((id) => board.find((c) => c.id === id)!);
    const newMoves = moves + 1;
    setMoves(newMoves);
    live.current.moves = newMoves;
    setLocked(true);

    if (a.pairId === b.pairId && a.kind !== b.kind) {
      const word = byPair.get(a.pairId);
      const nextMatched = new Set(matched).add(a.pairId);
      timers.current.push(
        setTimeout(() => {
          setMatched(nextMatched);
          setFlipped([]);
          setLocked(false);
          live.current.matched = nextMatched.size;
          streak.current += 1;
          const gain = matchGain(streak.current);
          if (word && !mistaken.current.has(word.id)) {
            const c = tracker.hit(gain);
            onStatsUpdate(StorageService.recordWordSuccess(word.id, c));
          }
          soundService.playHitSound(nextMatched.size);
          haptic([10, 30, 10]);
          const applied = addScore(gain);
          const wordCard = a.kind === 'word' ? a : b;
          const meaningCard = a.kind === 'word' ? b : a;
          if (nextMatched.size === pairs) {
            const bonus = timeBonus(TIME_LIMIT - live.current.seconds);
            if (bonus > 0) addScore(bonus);
            soundService.playVictorySound();
            notify({ kind: 'clear', title: t('Hoàn thành bàn thẻ!'), detail: t('Thưởng thời gian +{n}', { n: bonus }), delta: applied + bonus });
            finish(true);
          } else {
            notify({
              kind: 'match',
              title: t('Ghép đúng!'),
              detail: streak.current > 1 ? `${t('Chuỗi ×{n}', { n: streak.current })} · ${wordCard.text}` : `${wordCard.text} = ${meaningCard.text}`,
              delta: applied,
            });
          }
        }, 350)
      );
    } else {
      // Nhầm: ghi nhận lỗi một lần cho mỗi từ liên quan, trừ điểm, rung thẻ rồi úp lại
      soundService.playErrorSound();
      haptic(45);
      streak.current = 0;
      setMissIds([a.id, b.id]);
      const applied = addScore(-MISS_PENALTY);
      notify({ kind: 'miss', title: t('Chưa khớp'), detail: t('Thử lại nhé'), delta: applied });
      for (const c of [a, b]) {
        const word = byPair.get(c.pairId);
        if (word && !mistaken.current.has(word.id)) {
          mistaken.current.add(word.id);
          tracker.miss(word);
          onStatsUpdate(StorageService.recordWordError(word.id));
        }
      }
      timers.current.push(
        setTimeout(() => {
          setFlipped([]);
          setMissIds([]);
          setLocked(false);
        }, 900)
      );
    }
  };

  const cols = 4;
  const timeLeft = Math.max(0, TIME_LIMIT - seconds);

  return (
    <main className="animate-fade-in mx-auto flex w-full max-w-2xl flex-1 flex-col px-4 py-6 sm:px-6 lg:h-screen lg:max-w-4xl lg:flex-none lg:overflow-hidden lg:py-3">
      <div className="relative flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <button
          onClick={onExit}
          className="inline-flex h-9 items-center gap-1.5 rounded-full bg-surface px-3.5 text-sm font-semibold text-muted transition hover:text-ink active:scale-95"
        >
          <X className="h-4 w-4" />
          {t('Thoát')}
        </button>
        <div className="max-sm:order-3 max-sm:flex max-sm:w-full max-sm:justify-center sm:absolute sm:left-1/2 sm:top-0 sm:-translate-x-1/2">
          <GameIsland timeLeft={timeLeft} limit={TIME_LIMIT} score={score} notice={notice} />
        </div>
        <span className="text-sm font-semibold tabular-nums text-ink">
          {t('Lượt lật')}: {moves}
        </span>
      </div>

      {pairs < 2 ? (
        <p className="mt-10 rounded-2xl border border-line bg-surface p-6 text-center text-muted">{t('Cần ít nhất 2 từ để chơi trò này.')}</p>
      ) : (
        <>
          <p className="mt-4 text-center text-sm text-muted lg:mt-4">{t('Đã ghép {a}/{b} cặp', { a: matched.size, b: pairs })}</p>
          <div className="mt-3 flex justify-center lg:mt-2 lg:min-h-0 lg:flex-1 lg:pb-1">
            <div
              className="grid w-full gap-2.5 sm:gap-3 lg:h-full lg:w-auto lg:gap-2.5"
              style={{
                gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
                gridTemplateRows: `repeat(${Math.ceil(board.length / cols)}, minmax(0, 1fr))`,
                aspectRatio: `${cols * 5} / ${Math.ceil(board.length / cols) * 6}`,
              }}
            >
              {board.map((card) => {
                const isUp = flipped.includes(card.id) || matched.has(card.pairId);
                const isMatched = matched.has(card.pairId);
                const isMiss = missIds.includes(card.id);
                return (
                  <button
                    key={card.id}
                    onClick={() => flip(card.id)}
                    disabled={isMatched}
                    data-state={isMatched ? 'matched' : isMiss ? 'miss' : isUp ? 'up' : 'down'}
                    aria-label={isUp ? card.text : t('Thẻ úp')}
                    className={`group relative aspect-[4/5] transition-transform [perspective:800px] hover:-translate-y-0.5 active:scale-[0.96] disabled:cursor-default disabled:hover:translate-y-0 sm:aspect-[5/6] lg:aspect-auto lg:h-full lg:w-full ${isMiss ? 'fc-shake' : ''}`}
                  >
                    <span className={`fc-flip absolute inset-0 [transform-style:preserve-3d] ${isUp ? '[transform:rotateY(180deg)]' : ''}`}>
                      {/* mặt úp */}
                      <span className="absolute inset-0 flex items-center justify-center rounded-2xl bg-gradient-to-br from-brand to-accent-strong text-white shadow-card [backface-visibility:hidden] group-hover:brightness-110">
                        <HelpCircle className="h-7 w-7 opacity-80" />
                      </span>
                      {/* mặt ngửa */}
                      <span
                        className={`absolute inset-0 flex items-center justify-center rounded-2xl border-2 p-2 text-center [backface-visibility:hidden] [transform:rotateY(180deg)] ${
                          isMatched
                            ? 'fc-match-face border-ok bg-ok/10 text-ok'
                            : isMiss
                              ? 'fc-miss-face text-ink'
                              : 'border-accent bg-surface text-ink shadow-[0_10px_28px_-10px_var(--accent)]'
                        } ${card.kind === 'word' ? 'text-sm font-extrabold sm:text-base' : 'text-[11px] font-semibold leading-tight sm:text-xs'}`}
                      >
                        <span className="line-clamp-5">{card.text}</span>
                        {isMatched && SPARKS.map((a) => <span key={a} aria-hidden className="fc-spark" style={{ '--a': `${a}deg` } as React.CSSProperties} />)}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}
    </main>
  );
};

export default FlipMatchGame;
