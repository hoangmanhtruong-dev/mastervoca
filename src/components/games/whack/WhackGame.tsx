'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './whack.css';
import type { GameProps } from '@/games/types';
import type { VocabWord } from '@/types/vocab';
import { StorageService } from '@/services/storageService';
import { soundService } from '@/services/soundService';
import { useLocale } from '@/i18n/LocaleProvider';
import { VOCABULARY_TOPICS } from '@/data/vocabData';
import { RoundTracker } from '@/lib/learning/roundTracker';
import { pointsFor } from '@/lib/games/trueFalse';
import { Ring, WidgetLabel } from '@/components/widgets/primitives';
import {
  GameStatusIsland,
  IslandLives,
  IslandTimer,
} from '@/components/island/GameStatusIsland';
import { useIslandNotice } from '@/hooks/useIslandNotice';
import {
  FREEZE_DURATION_MS,
  HOLES,
  LIVES,
  MAX_FREEZES,
  ROUND_SECONDS,
  canFreeze,
  difficulty,
  freezeFactor,
  holeLabel,
  isStreakMilestone,
  keyToHole,
  levelForWhack,
  planSpawn,
  whackAccuracy,
} from '@/lib/games/whack';
import { Flame, Hammer, Heart, Snowflake, X } from 'lucide-react';

interface Mole {
  hole: number;
  word: VocabWord;
  isTarget: boolean;
  /** Còn lại bao nhiêu ms trước khi chui xuống */
  left: number;
  hit: 'ok' | 'bad' | null;
}

function haptic(pattern: number | number[]) {
  try {
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    navigator.vibrate(pattern);
  } catch {
    // bỏ qua nếu trình duyệt không hỗ trợ
  }
}

/**
 * Đập chuột (WhackGame): từ trồi lên từ 9 lỗ; chỉ đập những từ thuộc đúng chủ đề đang hỏi.
 * Chuẩn Dynamic Island, bento 6 widget, hiệu ứng mô đất, búa vung và đóng băng.
 */
const WhackGame: React.FC<GameProps> = ({
  words,
  paused = false,
  onStatsUpdate,
  onFinishRound,
  onExit,
}) => {
  const { t, locale, meaning } = useLocale();
  const topicId = words[0]?.topicId;
  const topicLabel = useMemo(() => {
    const topic = VOCABULARY_TOPICS.find((tp) => tp.id === topicId);
    if (!topic) return words[0]?.topicName ?? '';
    return locale === 'vi' ? topic.titleVi : topic.title;
  }, [topicId, locale, words]);

  const targetIds = useMemo(() => new Set(words.map((w) => w.id)), [words]);
  const distractors = useMemo(
    () =>
      VOCABULARY_TOPICS.flatMap((tp) => tp.words).filter(
        (w) => w.topicId !== topicId && !targetIds.has(w.id) && !words.some((t2) => t2.word === w.word)
      ),
    [topicId, targetIds, words]
  );

  const [tracker] = useState(() => new RoundTracker());
  const [started, setStarted] = useState(false);
  const [moles, setMoles] = useState<Mole[]>([]);
  const [timeLeft, setTimeLeft] = useState<number>(ROUND_SECONDS);
  const [lives, setLives] = useState<number>(LIVES);
  const [streak, setStreak] = useState<number>(0);
  const [bestStreak, setBestStreak] = useState<number>(0);
  const [score, setScore] = useState<number>(0);
  const [hits, setHits] = useState<number>(0);
  const [misses, setMisses] = useState<number>(0);
  const [xp, setXp] = useState<number>(0);
  const [freezesLeft, setFreezesLeft] = useState<number>(MAX_FREEZES);
  const [isFrozenState, setIsFrozenState] = useState<boolean>(false);

  // Hiệu ứng tương tác
  const [hammerHole, setHammerHole] = useState<{ hole: number; id: number } | null>(null);
  const [wrongHole, setWrongHole] = useState<{ hole: number; id: number } | null>(null);
  const [deltaPop, setDeltaPop] = useState<{ hole: number; points: number; id: number } | null>(null);

  const { notice, notify } = useIslandNotice();

  const molesRef = useRef<Mole[]>([]);
  const elapsed = useRef(0);
  const nextSpawn = useRef(500);
  const finished = useRef(false);
  const pausedRef = useRef(paused);
  const learned = useRef(new Set<string>());
  const livesRef = useRef(LIVES);
  const streakRef = useRef(0);
  const bestStreakRef = useRef(0);
  const hitsRef = useRef(0);
  const missesRef = useRef(0);
  const freezesLeftRef = useRef(MAX_FREEZES);
  const frozenUntilRef = useRef(0);
  const lastTimeRef = useRef(0);
  const lastWarnSecRef = useRef(ROUND_SECONDS);
  const freezeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hammerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wrongTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const eventSeqRef = useRef(0);
  const hammerRef = useRef<HTMLDivElement | null>(null);
  const hammerSwingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Mẫu "ref chứa bản mới nhất" để timer không phụ thuộc định danh callback từ cha hay i18n
  const onFinishRoundRef = useRef(onFinishRound);
  const onStatsUpdateRef = useRef(onStatsUpdate);
  const notifyRef = useRef(notify);
  const tRef = useRef(t);
  const wordsRef = useRef(words);
  const distractorsRef = useRef(distractors);

  const finish = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    onFinishRoundRef.current(
      tracker.result(performance.now(), {
        wordsLearned: learned.current.size,
        gameOver: livesRef.current <= 0,
      })
    );
  }, [tracker]);

  const finishRef = useRef(finish);

  useEffect(() => {
    pausedRef.current = paused;
    onFinishRoundRef.current = onFinishRound;
    onStatsUpdateRef.current = onStatsUpdate;
    notifyRef.current = notify;
    tRef.current = t;
    wordsRef.current = words;
    distractorsRef.current = distractors;
    finishRef.current = finish;
  });

  // Vòng lặp trò chơi: chỉ phụ thuộc [started], không phụ thuộc callback cha
  useEffect(() => {
    if (!started) return;
    lastTimeRef.current = performance.now();
    const id = setInterval(() => {
      const now = performance.now();
      const dt = Math.min(250, now - lastTimeRef.current);
      lastTimeRef.current = now;

      if (pausedRef.current || document.hidden || finished.current) return;

      const factor = freezeFactor(now, frozenUntilRef.current);

      // Cập nhật thời gian sống của các từ trên mặt đất (dừng khi đóng băng)
      let list = molesRef.current
        .map((m) => {
          if (m.hit !== null) {
            return { ...m, left: m.left - dt };
          }
          return { ...m, left: m.left - dt * factor };
        })
        .filter((m) => m.left > 0);

      // Sinh từ mới (chỉ giảm bộ đếm khi không đóng băng)
      nextSpawn.current -= dt * factor;
      if (nextSpawn.current <= 0 && factor > 0) {
        const occupied = new Set(list.map((m) => m.hole));
        const currentElapsedSec = elapsed.current / 1000;
        const sp = planSpawn(occupied, wordsRef.current, distractorsRef.current, currentElapsedSec);
        const d = difficulty(currentElapsedSec);
        nextSpawn.current = d.spawnEveryMs;
        if (sp) {
          list = [
            ...list,
            { hole: sp.hole, word: sp.word, isTarget: sp.isTarget, left: sp.lifetimeMs, hit: null },
          ];
        }
      }
      molesRef.current = list;
      setMoles(list);

      // Đồng hồ 45s của ván KHÔNG dừng và không được kéo dài khi đóng băng
      elapsed.current += dt;
      const sec = elapsed.current / 1000;
      const remaining = Math.max(0, ROUND_SECONDS - sec);
      setTimeLeft(remaining);

      // Cảnh báo thời gian
      const prevSec = lastWarnSecRef.current;
      const nextSec = Math.ceil(remaining);
      if (nextSec < prevSec) {
        lastWarnSecRef.current = nextSec;
        if (prevSec > 10 && nextSec <= 10 && nextSec > 0) {
          notifyRef.current({
            kind: 'warn',
            title: tRef.current('Sắp hết giờ!'),
            detail: tRef.current('Còn {n} giây', { n: nextSec }),
          });
          haptic(30);
        } else if (nextSec > 0 && nextSec <= 5) {
          soundService.playShootSound();
          haptic(12);
        }
      }

      // Hết giờ
      if (remaining <= 0 && !finished.current) {
        notifyRef.current({
          kind: 'timeout',
          title: tRef.current('Hết giờ!'),
          detail: tRef.current('{n} từ đúng', { n: hitsRef.current }),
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
      if (freezeTimerRef.current) clearTimeout(freezeTimerRef.current);
      if (hammerTimerRef.current) clearTimeout(hammerTimerRef.current);
      if (wrongTimerRef.current) clearTimeout(wrongTimerRef.current);
    };
  }, []);

  const whack = useCallback(
    (hole: number) => {
      if (!started || finished.current || pausedRef.current) return;
      const m = molesRef.current.find((x) => x.hole === hole && !x.hit);
      if (!m) return;

      const mark = (hit: 'ok' | 'bad') => {
        const list = molesRef.current.map((x) => (x === m ? { ...x, hit, left: Math.min(x.left, 350) } : x));
        molesRef.current = list;
        setMoles(list);
      };

      if (m.isTarget) {
        // Đập đúng từ thuộc chủ đề
        hitsRef.current += 1;
        setHits(hitsRef.current);
        const pts = pointsFor(streakRef.current);
        const combo = tracker.hit(pts);
        streakRef.current += 1;
        setStreak(streakRef.current);
        bestStreakRef.current = Math.max(bestStreakRef.current, streakRef.current);
        setBestStreak(bestStreakRef.current);
        setScore(tracker.score);
        setXp(tracker.xp);
        soundService.playHitSound(combo);
        haptic(15);

        // Hiệu ứng búa và nổ điểm
        const eventId = ++eventSeqRef.current;
        setHammerHole({ hole, id: eventId });
        setDeltaPop({ hole, points: pts, id: eventId });
        if (hammerTimerRef.current) clearTimeout(hammerTimerRef.current);
        hammerTimerRef.current = setTimeout(() => {
          setHammerHole(null);
          setDeltaPop(null);
        }, 450);

        if (!learned.current.has(m.word.id)) {
          learned.current.add(m.word.id);
          onStatsUpdateRef.current(StorageService.recordWordSuccess(m.word.id, combo));
        }

        mark('ok');

        if (isStreakMilestone(streakRef.current)) {
          notifyRef.current({
            kind: 'streak',
            title: tRef.current('Chuỗi ×{n}!', { n: streakRef.current }),
            detail: meaning(m.word),
            delta: pts,
          });
        } else {
          notifyRef.current({
            kind: 'good',
            title: m.word.word,
            detail: meaning(m.word),
            delta: pts,
          });
        }
      } else {
        // Đập nhầm từ khác
        missesRef.current += 1;
        setMisses(missesRef.current);
        tracker.miss(m.word);
        streakRef.current = 0;
        setStreak(0);
        livesRef.current -= 1;
        const currentLives = livesRef.current;
        setLives(currentLives);
        soundService.playErrorSound();
        haptic(45);

        const eventId = ++eventSeqRef.current;
        setWrongHole({ hole, id: eventId });
        if (wrongTimerRef.current) clearTimeout(wrongTimerRef.current);
        wrongTimerRef.current = setTimeout(() => {
          setWrongHole(null);
        }, 450);

        mark('bad');

        if (currentLives <= 0) {
          notifyRef.current({
            kind: 'bad',
            title: tRef.current('Hết tim!'),
            detail: tRef.current('Ván kết thúc'),
          });
          finishRef.current();
        } else if (currentLives === 1) {
          notifyRef.current({
            kind: 'warn',
            title: tRef.current('Còn 1 tim!'),
            detail: tRef.current('Cẩn thận, chỉ còn 1 cơ hội'),
          });
        } else {
          notifyRef.current({
            kind: 'life',
            title: tRef.current('Đập nhầm!'),
            detail: tRef.current('Còn {n} tim', { n: currentLives }),
          });
        }
      }
    },
    [started, tracker, meaning]
  );

  // Búa gỗ đi theo con trỏ chuột (không qua state để không render lại mỗi lần di chuột)
  const moveHammer = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = hammerRef.current;
    if (!el || e.pointerType !== 'mouse') return;
    const box = e.currentTarget.getBoundingClientRect();
    el.style.opacity = '1';
    el.style.transform = `translate(${e.clientX - box.left - 8}px, ${e.clientY - box.top - 34}px)`;
  };
  const hideHammer = () => {
    if (hammerRef.current) hammerRef.current.style.opacity = '0';
  };
  const swingHammer = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = hammerRef.current;
    if (!el || e.pointerType !== 'mouse') return;
    el.classList.remove('wk-hammer-swing');
    void el.offsetWidth;
    el.classList.add('wk-hammer-swing');
    if (hammerSwingTimerRef.current) clearTimeout(hammerSwingTimerRef.current);
    hammerSwingTimerRef.current = setTimeout(() => el.classList.remove('wk-hammer-swing'), 260);
  };
  useEffect(() => {
    return () => {
      if (hammerSwingTimerRef.current) clearTimeout(hammerSwingTimerRef.current);
    };
  }, []);

  const triggerFreeze = useCallback(() => {
    if (!started || finished.current || pausedRef.current) return;
    const now = performance.now();
    if (!canFreeze(freezesLeftRef.current, now, frozenUntilRef.current)) return;

    freezesLeftRef.current -= 1;
    setFreezesLeft(freezesLeftRef.current);
    const until = now + FREEZE_DURATION_MS;
    frozenUntilRef.current = until;
    setIsFrozenState(true);

    if (freezeTimerRef.current) clearTimeout(freezeTimerRef.current);
    freezeTimerRef.current = setTimeout(() => {
      setIsFrozenState(false);
    }, FREEZE_DURATION_MS);

    soundService.playShootSound();
    haptic([20, 40]);

    notifyRef.current({
      kind: 'info',
      title: tRef.current('Đóng băng!'),
      detail: tRef.current('Tạm dừng các từ trong 3 giây'),
    });
  }, [started]);

  const start = useCallback(() => {
    tracker.begin(performance.now());
    lastWarnSecRef.current = ROUND_SECONDS;
    setStarted(true);
  }, [tracker]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (!started) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          start();
        }
        return;
      }
      if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        triggerFreeze();
        return;
      }
      const h = keyToHole(e.key);
      if (h !== undefined) whack(h);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [started, start, whack, triggerFreeze]);

  const unplayable = words.length === 0 || distractors.length === 0;
  const islandLevel = levelForWhack(timeLeft, lives);
  const accuracy = whackAccuracy(hits, misses);

  return (
    <main
      className={`mx-auto flex h-full w-full max-w-6xl flex-1 flex-col px-4 py-4 sm:px-6 lg:h-screen lg:overflow-hidden ${
        lives === 1 ? 'whack-vignette' : ''
      }`}
    >
      {/* Hàng đầu: Nút Thoát + GameStatusIsland + Điểm / Mạng */}
      <div className="relative flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <button
          type="button"
          onClick={onExit}
          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-surface px-4 text-sm font-semibold text-muted shadow-xs transition hover:text-ink active:scale-95"
        >
          <X className="h-4 w-4" />
          <span>{t('Thoát')}</span>
        </button>

        {/* Dynamic Island: giữa đỉnh trên sm, xuống hàng riêng dưới sm */}
        <div className="max-sm:order-3 max-sm:flex max-sm:w-full max-sm:justify-center sm:absolute sm:left-1/2 sm:top-0 sm:-translate-x-1/2">
          <GameStatusIsland
            testIdPrefix="wh"
            ariaLabel={t('Trạng thái trò chơi')}
            left={<IslandLives lives={lives} max={LIVES} />}
            center={
              <IslandTimer
                seconds={Math.ceil(timeLeft)}
                limit={ROUND_SECONDS}
                level={islandLevel}
                label={t('Thời gian còn lại')}
              />
            }
            score={score}
            level={islandLevel}
            tickKey={Math.ceil(timeLeft)}
            progress={(timeLeft / ROUND_SECONDS) * 100}
            notice={notice}
          />
        </div>

        {/* Góc phải: Text điểm và aria-label mạng để test cũ tìm thấy */}
        <div className="flex items-center gap-3 text-sm font-semibold tabular-nums text-ink">
          <span>
            {t('Điểm')}: {score}
          </span>
          <span className="flex items-center" aria-label={t('{n} mạng', { n: lives })}>
            {Array.from({ length: LIVES }, (_, i) => (
              <Heart
                key={i}
                className={`h-4 w-4 ${i < lives ? 'fill-bad text-bad' : 'text-line'}`}
              />
            ))}
          </span>
        </div>
      </div>

      {unplayable ? (
        <div className="flex flex-1 items-center justify-center py-8">
          <p className="rounded-2xl border border-line bg-surface p-6 text-center text-muted">
            {t('Không đủ từ để chơi trò này.')}
          </p>
        </div>
      ) : !started ? (
        <div className="flex flex-1 items-center justify-center py-8">
          <div className="w-full max-w-md rounded-[36px] bg-surface p-8 text-center shadow-card">
            <h2 className="text-2xl font-extrabold text-brand sm:text-3xl">
              {t('Đập chuột')}
            </h2>
            <div className="mt-3 inline-block rounded-2xl border border-accent bg-soft px-4 py-2">
              <p className="text-xs font-bold uppercase tracking-wider text-muted">
                {t('Chỉ đập các từ thuộc chủ đề')}
              </p>
              <p className="mt-0.5 text-lg font-extrabold text-brand">{topicLabel}</p>
            </div>
            <p className="mx-auto mt-4 text-sm leading-relaxed text-muted">
              {t(
                'Từ trồi lên từ các lỗ. Hãy đập đúng những từ thuộc chủ đề trên, đập nhầm từ khác sẽ mất một tim. Dùng chuột, chạm, hoặc phím Q W E / A S D / Z X C.'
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
          {/* Cột trái (rộng ~ 2/3): Thanh thời gian + Thẻ chủ đề + Lưới 9 lỗ + Nút đóng băng */}
          <div className="flex flex-1 flex-col justify-between gap-3 lg:min-h-0 lg:w-2/3">
            {/* Thanh thời gian mảnh (duy nhất có role="progressbar") */}
            <div>
              <div
                role="progressbar"
                aria-valuenow={Math.ceil(timeLeft)}
                aria-valuemin={0}
                aria-valuemax={ROUND_SECONDS}
                aria-label={t('Thời gian còn lại')}
                className="h-2 w-full overflow-hidden rounded-full bg-line"
              >
                <div
                  className={`h-full rounded-full transition-[width] duration-100 ${
                    islandLevel === 'critical'
                      ? 'bg-bad'
                      : islandLevel === 'warn'
                      ? 'bg-[#FF9F0A]'
                      : 'bg-accent'
                  }`}
                  style={{ width: `${(timeLeft / ROUND_SECONDS) * 100}%` }}
                />
              </div>
            </div>

            {/* Thẻ nhắc chủ đề cần đập */}
            <div className="rounded-2xl border-2 border-accent bg-surface p-3 text-center shadow-card">
              <p className="text-xs font-bold uppercase tracking-wider text-muted">
                {t('Chỉ đập các từ thuộc chủ đề')}
              </p>
              <p className="mt-0.5 text-lg font-extrabold text-brand sm:text-xl">{topicLabel}</p>
            </div>

            {/* Sân cỏ 3D: 9 hang đập chuột, búa theo con trỏ */}
            <div
              className="wk-field relative flex flex-1 flex-col justify-center p-3 sm:p-5 lg:min-h-0"
              onPointerMove={moveHammer}
              onPointerLeave={hideHammer}
              onPointerDown={swingHammer}
            >
              <div className="wk-sky" aria-hidden="true">
                <span className="wk-sun" />
                <span className="wk-cloud wk-cloud-a" />
                <span className="wk-cloud wk-cloud-b" />
                <span className="wk-hills" />
                <span className="wk-fence" />
              </div>

              {/* Lớp băng xanh phủ khung khi kích hoạt đóng băng */}
              {isFrozenState && (
                <div
                  aria-hidden="true"
                  className="whack-frozen-overlay pointer-events-none absolute inset-0 z-30 flex items-center justify-center rounded-[28px]"
                >
                  <div className="flex items-center gap-1.5 rounded-full bg-[#2B5CFF]/60 px-4 py-1.5 font-extrabold text-white shadow-md backdrop-blur-xs">
                    <Snowflake className="h-4 w-4 animate-spin" />
                    <span className="text-xs uppercase tracking-wider">{t('Đang đóng băng')}</span>
                  </div>
                </div>
              )}

              {/* Lưới 9 hang (đứng đầu trong danh sách button để index khớp 0..8); hàng sau nhỏ hơn tạo chiều sâu */}
              <div className="wk-grid relative z-10 grid grid-cols-3 gap-x-3 sm:gap-x-6">
                {Array.from({ length: HOLES }, (_, hole) => {
                  const m = moles.find((x) => x.hole === hole);
                  const isWrong = wrongHole?.hole === hole;
                  const isHammer = hammerHole?.hole === hole;
                  const pop = deltaPop?.hole === hole ? deltaPop : null;
                  const row = Math.floor(hole / 3);

                  return (
                    <button
                      key={hole}
                      type="button"
                      onClick={() => whack(hole)}
                      aria-label={m ? m.word.word : `${t('Lỗ')} ${holeLabel(hole)}`}
                      data-row={row}
                      className={`wk-hole group relative ${isWrong ? 'fc-shake' : ''}`}
                    >
                      <span className="wk-hole-back" aria-hidden="true" />

                      {/* Phím gợi ý nhỏ */}
                      <span className="wk-key" aria-hidden="true">
                        {holeLabel(hole)}
                      </span>

                      {/* Chú chuột chui lên từ hang, cầm biển gỗ ghi từ */}
                      {m && (
                        <span className="wk-mole-clip">
                          <span
                            className={`wk-mole ${
                              m.hit === 'ok'
                                ? 'wk-mole-ok whack-mole-ok'
                                : m.hit === 'bad'
                                ? 'wk-mole-bad whack-mole-bad'
                                : 'whack-mole-rise'
                            }`}
                          >
                            <span className="wk-sign">{m.word.word}</span>
                            <svg viewBox="0 0 64 54" className="wk-mole-svg" aria-hidden="true">
                              <ellipse cx="32" cy="34" rx="25" ry="20" fill="#8a5a3c" />
                              <ellipse cx="32" cy="40" rx="15" ry="11" fill="#c89a72" />
                              <circle cx="22" cy="26" r="3.2" fill="#1f1209" />
                              <circle cx="42" cy="26" r="3.2" fill="#1f1209" />
                              <circle cx="23" cy="25" r="1" fill="#fff" />
                              <circle cx="43" cy="25" r="1" fill="#fff" />
                              <ellipse cx="32" cy="33" rx="5" ry="3.6" fill="#ff8fa3" />
                              <path d="M28 41 q4 4 8 0" stroke="#4a2e1d" strokeWidth="1.8" fill="none" strokeLinecap="round" />
                              <circle cx="11" cy="17" r="6" fill="#8a5a3c" />
                              <circle cx="53" cy="17" r="6" fill="#8a5a3c" />
                              <circle cx="11" cy="17" r="3" fill="#c89a72" />
                              <circle cx="53" cy="17" r="3" fill="#c89a72" />
                            </svg>
                          </span>
                        </span>
                      )}

                      {/* Mép cỏ phía trước che chân chuột */}
                      <span className="wk-lip" aria-hidden="true" />

                      {/* Dấu X đỏ khi đập nhầm */}
                      {isWrong && (
                        <span
                          key={`bad-${wrongHole.id}`}
                          className="whack-wrong-mark pointer-events-none absolute inset-0 z-20 flex items-center justify-center"
                          aria-hidden="true"
                        >
                          <X className="h-10 w-10 text-bad" />
                        </span>
                      )}

                      {/* Tia sáng khi đập đúng */}
                      {isHammer && (
                        <span
                          key={`ham-${hammerHole.id}`}
                          className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center"
                          aria-hidden="true"
                        >
                          <span className="whack-spark-ring" />
                        </span>
                      )}

                      {/* Chip điểm nổi lên */}
                      {pop && (
                        <span
                          key={`pop-${pop.id}`}
                          className="delta-pop whack-pop-score pointer-events-none absolute -top-1 z-30 rounded-full bg-ok px-2 py-0.5 text-xs font-black text-white shadow-md"
                          aria-hidden="true"
                        >
                          +{pop.points}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Búa gỗ đi theo con trỏ (chỉ hiện trên thiết bị có chuột) */}
              <div ref={hammerRef} className="wk-hammer" aria-hidden="true">
                <Hammer className="h-11 w-11" />
              </div>

              {/* Nút Đóng băng (F) */}
              <div className="relative z-10 mt-2 flex items-center justify-between">
                <button
                  type="button"
                  data-testid="wh-btn-freeze"
                  onClick={triggerFreeze}
                  disabled={freezesLeft <= 0 || isFrozenState}
                  aria-label={t('Đóng băng (F)')}
                  className="wk-glass inline-flex h-9 items-center gap-2 rounded-full px-4 text-xs font-bold text-white transition hover:brightness-110 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Snowflake className="h-4 w-4 text-[#9fd0ff]" />
                  <span>{t('Đóng băng (F)')}</span>
                  <span className="rounded bg-white/20 px-1.5 py-0.5 text-[10px] font-mono">
                    {freezesLeft}/{MAX_FREEZES}
                  </span>
                </button>
                <span className="wk-glass rounded-full px-3 py-1.5 text-xs font-semibold text-white">
                  {t('Đóng băng còn {n}/2', { n: freezesLeft })}
                </span>
              </div>
            </div>
          </div>

          {/* Cột phải (~1/3): Lưới 6 widget thông số iOS bento */}
          <div className="grid grid-cols-2 gap-3 lg:w-1/3 lg:auto-rows-min">
            {/* 1. Widget Đã đập đúng */}
            <section
              data-testid="wh-stat-hits"
              className="widget flex flex-col justify-between rounded-[26px] bg-soft p-4"
            >
              <WidgetLabel>{t('Đã đập đúng')}</WidgetLabel>
              <div className="my-1">
                <span className="widget-num text-3xl font-extrabold text-ink">{hits}</span>
              </div>
              <p className="text-[11px] font-semibold text-muted">
                {t('{n} lần đập', { n: hits + misses })}
              </p>
            </section>

            {/* 2. Widget Mạng (Lives) */}
            <section
              data-testid="wh-stat-lives"
              className="widget flex flex-col justify-between rounded-[26px] bg-soft p-4"
            >
              <WidgetLabel>{t('Mạng')}</WidgetLabel>
              <div className="my-1 flex items-center gap-1.5">
                <span className="widget-num text-3xl font-extrabold text-bad">{lives}</span>
                <span className="text-sm font-bold text-muted">/{LIVES}</span>
              </div>
              <div className="flex items-center gap-1" aria-hidden="true">
                {Array.from({ length: LIVES }, (_, i) => (
                  <Heart
                    key={i}
                    className={`h-4 w-4 ${i < lives ? 'fill-bad text-bad' : 'text-line'}`}
                  />
                ))}
              </div>
            </section>

            {/* 3. Widget Chính xác */}
            <section
              data-testid="wh-stat-accuracy"
              className="widget flex flex-col items-center justify-center rounded-[26px] bg-soft p-4 text-center"
            >
              <WidgetLabel>{t('Chính xác')}</WidgetLabel>
              <span className="sr-only">{accuracy}%</span>
              <div className="mt-2" aria-hidden="true">
                <Ring value={accuracy / 100} size={76} stroke={8} color="var(--ok)">
                  <span className="widget-num text-lg text-ink">{accuracy}%</span>
                </Ring>
              </div>
            </section>

            {/* 4. Widget Chuỗi */}
            <section
              data-testid="wh-stat-streak"
              className={`widget flex flex-col justify-between rounded-[26px] bg-soft p-4 transition-colors ${
                streak >= 3 ? 'widget--yellow' : ''
              }`}
            >
              <div className="flex items-center justify-between">
                <WidgetLabel>{t('Chuỗi')}</WidgetLabel>
                <Flame
                  className="h-4 w-4"
                  style={{ color: streak >= 3 ? '#1C1400' : '#FF9F0A' }}
                />
              </div>
              <div className="my-1">
                <span className="widget-num text-3xl font-extrabold">{streak}</span>
              </div>
              <p className="text-[11px] font-semibold opacity-75">
                {t('Tốt nhất ×{n}', { n: bestStreak })}
              </p>
            </section>

            {/* 5. Widget XP */}
            <section
              data-testid="wh-stat-xp"
              className="widget flex flex-col justify-between rounded-[26px] bg-soft p-4"
            >
              <WidgetLabel>{t('Kinh nghiệm')}</WidgetLabel>
              <div className="my-1">
                <span className="widget-num text-3xl font-extrabold text-[#2B5CFF]">+{xp}</span>
              </div>
              <p className="text-[11px] font-semibold text-muted">
                <span>{t('Điểm')}</span> <span>{score}</span>
              </p>
            </section>

            {/* 6. Widget Đóng băng */}
            <section
              data-testid="wh-stat-freeze"
              className="widget flex flex-col justify-between rounded-[26px] bg-soft p-4"
            >
              <div className="flex items-center justify-between">
                <WidgetLabel>{t('Đóng băng')}</WidgetLabel>
                <Snowflake className="h-4 w-4 text-[#5AA2FF]" />
              </div>
              <div className="my-1">
                <span className="widget-num text-2xl font-extrabold text-ink">
                  {freezesLeft}/{MAX_FREEZES}
                </span>
              </div>
              <p className="text-[11px] font-semibold text-muted">
                {t('Đóng băng còn {n}/2', { n: freezesLeft })}
              </p>
            </section>
          </div>
        </div>
      )}
    </main>
  );
};

export default WhackGame;
