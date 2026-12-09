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
import { PixelBurst, useHitShake } from '@/components/fx/PixelBurst';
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
import { Flame, Heart, Snowflake, X } from 'lucide-react';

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

/** Voxel Pixel Mole SVG — blocky Minecraft × Crossy Road mole with reactive eyes (^_^ on ok, X_X on bad) */
const VoxelMoleSvg: React.FC<{ hit: 'ok' | 'bad' | null }> = ({ hit }) => (
  <svg
    viewBox="0 0 64 48"
    className="wk-mole-svg"
    shapeRendering="crispEdges"
    aria-hidden="true"
  >
    {/* Blocky ears */}
    <rect x="6" y="6" width="10" height="10" fill="#4a2a14" />
    <rect x="8" y="8" width="6" height="6" fill="#9c643c" />
    <rect x="10" y="10" width="4" height="4" fill="#e6b08a" />
    <rect x="48" y="6" width="10" height="10" fill="#4a2a14" />
    <rect x="50" y="8" width="6" height="6" fill="#9c643c" />
    <rect x="50" y="10" width="4" height="4" fill="#e6b08a" />

    {/* Head outer outline */}
    <rect x="10" y="4" width="44" height="42" fill="#3a2010" />
    {/* Head main voxel body */}
    <rect x="12" y="6" width="40" height="38" fill="#8b5732" />
    {/* Top bevel highlight */}
    <rect x="12" y="6" width="40" height="5" fill="#ad7348" />
    {/* Right side 3D shade */}
    <rect x="46" y="11" width="6" height="33" fill="#6d4123" />

    {/* Snout / muzzle voxel block */}
    <rect x="18" y="24" width="28" height="16" fill="#d9a87e" />
    <rect x="18" y="24" width="28" height="3" fill="#f0c7a3" />
    {/* Pink pixel nose */}
    <rect x="27" y="22" width="10" height="6" fill="#ff7aa2" />
    <rect x="29" y="22" width="4" height="2" fill="#ffb8ce" />

    {/* Reactive Pixel Eyes */}
    {hit === 'ok' ? (
      <>
        {/* Happy ^_^ pixel eyes */}
        <rect x="16" y="16" width="3" height="3" fill="#1e1008" />
        <rect x="19" y="13" width="4" height="3" fill="#1e1008" />
        <rect x="23" y="16" width="3" height="3" fill="#1e1008" />

        <rect x="38" y="16" width="3" height="3" fill="#1e1008" />
        <rect x="41" y="13" width="4" height="3" fill="#1e1008" />
        <rect x="45" y="16" width="3" height="3" fill="#1e1008" />

        {/* Rosy cheeks */}
        <rect x="14" y="21" width="4" height="3" fill="#ff8fab" />
        <rect x="46" y="21" width="4" height="3" fill="#ff8fab" />
        {/* Happy smile */}
        <rect x="26" y="32" width="12" height="3" fill="#4a2611" />
        <rect x="28" y="35" width="8" height="2" fill="#ff7aa2" />
      </>
    ) : hit === 'bad' ? (
      <>
        {/* Dizzy X_X pixel eyes */}
        <rect x="17" y="13" width="3" height="3" fill="#7f1d1d" />
        <rect x="23" y="13" width="3" height="3" fill="#7f1d1d" />
        <rect x="20" y="16" width="3" height="3" fill="#7f1d1d" />
        <rect x="17" y="19" width="3" height="3" fill="#7f1d1d" />
        <rect x="23" y="19" width="3" height="3" fill="#7f1d1d" />

        <rect x="38" y="13" width="3" height="3" fill="#7f1d1d" />
        <rect x="44" y="13" width="3" height="3" fill="#7f1d1d" />
        <rect x="41" y="16" width="3" height="3" fill="#7f1d1d" />
        <rect x="38" y="19" width="3" height="3" fill="#7f1d1d" />
        <rect x="44" y="19" width="3" height="3" fill="#7f1d1d" />

        {/* Frown */}
        <rect x="27" y="33" width="10" height="3" fill="#4a2611" />
        <rect x="25" y="35" width="3" height="2" fill="#4a2611" />
        <rect x="36" y="35" width="3" height="2" fill="#4a2611" />
      </>
    ) : (
      <>
        {/* Cute blocky eyes with white glint */}
        <rect x="18" y="14" width="6" height="6" fill="#180d06" />
        <rect x="19" y="15" width="2" height="2" fill="#ffffff" />
        <rect x="40" y="14" width="6" height="6" fill="#180d06" />
        <rect x="41" y="15" width="2" height="2" fill="#ffffff" />
        {/* Cute tiny tooth smile */}
        <rect x="27" y="32" width="10" height="2" fill="#4a2611" />
        <rect x="30" y="34" width="4" height="3" fill="#ffffff" />
      </>
    )}

    {/* Little voxel paws gripping sign */}
    <rect x="12" y="36" width="8" height="6" fill="#d9a87e" />
    <rect x="12" y="36" width="8" height="2" fill="#f0c7a3" />
    <rect x="44" y="36" width="8" height="6" fill="#d9a87e" />
    <rect x="44" y="36" width="8" height="2" fill="#f0c7a3" />
  </svg>
);

/** Chunky 3D-Pixel Voxel Mallet cursor SVG */
const VoxelMalletSvg: React.FC = () => (
  <svg
    width="52"
    height="52"
    viewBox="0 0 32 32"
    shapeRendering="crispEdges"
    aria-hidden="true"
  >
    {/* Mallet Head */}
    <rect x="4" y="3" width="18" height="12" fill="#1e293b" />
    <rect x="6" y="5" width="14" height="8" fill="#d97706" />
    <rect x="6" y="5" width="14" height="3" fill="#fbbf24" />
    <rect x="6" y="11" width="14" height="2" fill="#92400e" />
    {/* Iron side caps */}
    <rect x="4" y="5" width="3" height="8" fill="#94a3b8" />
    <rect x="19" y="5" width="3" height="8" fill="#64748b" />
    {/* Wooden Handle */}
    <rect x="13" y="15" width="6" height="14" fill="#3a2010" />
    <rect x="14" y="15" width="4" height="12" fill="#b45309" />
    <rect x="14" y="15" width="2" height="12" fill="#d97706" />
  </svg>
);

/**
 * Đập chuột (WhackGame): từ trồi lên từ 9 lỗ; chỉ đập những từ thuộc đúng chủ đề đang hỏi.
 * Phong cách 3D-Pixel Voxel Meadow (Minecraft × Crossy Road × Duolingo).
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
  const [deltaPop, setDeltaPop] = useState<{ hole: number; points: number; combo: number; id: number } | null>(null);

  const { notice, notify } = useIslandNotice();
  const { shakeClass, triggerShake } = useHitShake(280);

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

        // Hiệu ứng búa và nổ pixel + điểm
        const eventId = ++eventSeqRef.current;
        setHammerHole({ hole, id: eventId });
        setDeltaPop({ hole, points: pts, combo: streakRef.current, id: eventId });
        if (hammerTimerRef.current) clearTimeout(hammerTimerRef.current);
        hammerTimerRef.current = setTimeout(() => {
          setHammerHole(null);
          setDeltaPop(null);
        }, 460);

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
        triggerShake();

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
    [started, tracker, meaning, triggerShake]
  );

  // Búa voxel đi theo con trỏ chuột (không qua state để không render lại mỗi lần di chuột)
  const moveHammer = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = hammerRef.current;
    if (!el || e.pointerType !== 'mouse') return;
    const box = e.currentTarget.getBoundingClientRect();
    el.style.opacity = '1';
    el.style.transform = `translate(${e.clientX - box.left - 12}px, ${e.clientY - box.top - 36}px)`;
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
          className="wk-btn-voxel wk-btn-exit inline-flex h-9 items-center gap-1.5 px-4 text-sm"
        >
          <X className="h-4 w-4" />
          <span>{t('Thoát')}</span>
        </button>

        {/* Dynamic Island: giữa đỉnh trên sm, xuống hàng riêng dưới sm (ZERO button bên trong) */}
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

        {/* Góc phải: Text điểm và aria-label mạng để test tìm thấy */}
        <div className="flex items-center gap-3 text-sm font-extrabold tabular-nums text-ink">
          <span>
            {t('Điểm')}: {score}
          </span>
          <span className="flex items-center gap-0.5" aria-label={t('{n} mạng', { n: lives })}>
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
          <p className="wk-panel p-6 text-center text-sm font-bold text-muted">
            {t('Không đủ từ để chơi trò này.')}
          </p>
        </div>
      ) : !started ? (
        <div className="flex flex-1 items-center justify-center py-8">
          <div className="wk-panel w-full max-w-md p-8 text-center">
            <div className="mx-auto mb-3 flex justify-center">
              <VoxelMoleSvg hit={null} />
            </div>
            <h2 className="text-2xl font-black text-brand sm:text-3xl">
              {t('Đập chuột')}
            </h2>
            <div className="mt-3 inline-block rounded-xl border-2 border-accent bg-soft px-4 py-2">
              <p className="text-xs font-extrabold uppercase tracking-wider text-muted">
                {t('Chỉ đập các từ thuộc chủ đề')}
              </p>
              <p className="mt-0.5 text-lg font-black text-brand">{topicLabel}</p>
            </div>
            <p className="mx-auto mt-4 text-sm leading-relaxed text-muted">
              {t(
                'Từ trồi lên từ các lỗ. Hãy đập đúng những từ thuộc chủ đề trên, đập nhầm từ khác sẽ mất một tim. Dùng chuột, chạm, hoặc phím Q W E / A S D / Z X C.'
              )}
            </p>
            <button
              type="button"
              onClick={start}
              className="wk-btn-voxel wk-btn-start mt-6 inline-flex h-12 items-center justify-center px-8 text-base"
            >
              {t('Bắt đầu')} (Enter)
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-3 lg:mt-10 flex flex-1 flex-col gap-4 overflow-y-auto lg:min-h-0 lg:flex-row lg:gap-6 lg:overflow-hidden">
          {/* Cột trái (rộng ~ 2/3): Thanh thời gian + Thẻ chủ đề + Lưới 9 lỗ + Nút đóng băng */}
          <div className="flex flex-1 flex-col justify-between gap-3 lg:min-h-0 lg:w-2/3">
            {/* Thanh thời gian voxel (duy nhất có role="progressbar") */}
            <div>
              <div
                role="progressbar"
                aria-valuenow={Math.ceil(timeLeft)}
                aria-valuemin={0}
                aria-valuemax={ROUND_SECONDS}
                aria-label={t('Thời gian còn lại')}
                className="wk-timebar h-3 w-full overflow-hidden"
              >
                <div
                  className={`wk-timebar-fill h-full transition-[width] duration-100 ${
                    islandLevel === 'critical'
                      ? 'bg-bad'
                      : islandLevel === 'warn'
                      ? 'bg-[#FF9F0A]'
                      : 'bg-[#58cc02]'
                  }`}
                  style={{ width: `${(timeLeft / ROUND_SECONDS) * 100}%` }}
                />
              </div>
            </div>

            {/* Thẻ nhắc chủ đề cần đập */}
            <div className="wk-topic-banner p-3 text-center">
              <p className="text-xs font-extrabold uppercase tracking-wider text-muted">
                {t('Chỉ đập các từ thuộc chủ đề')}
              </p>
              <p className="mt-0.5 text-lg font-black text-brand sm:text-xl">{topicLabel}</p>
            </div>

            {/* Sân cỏ 3D-Pixel Voxel Meadow: 9 hang đập chuột, búa voxel theo con trỏ */}
            <div
              className={`wk-field relative flex flex-1 flex-col justify-center p-3 sm:p-5 lg:min-h-0 ${shakeClass}`}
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

              {/* Lớp băng tinh thể voxel khi kích hoạt đóng băng */}
              {isFrozenState && (
                <div
                  aria-hidden="true"
                  className="whack-frozen-overlay pointer-events-none absolute inset-0 z-30 flex items-center justify-center rounded-[17px]"
                >
                  <div className="wk-frost-badge flex items-center gap-1.5 px-4 py-1.5 font-black text-white">
                    <Snowflake className="h-4 w-4 animate-spin" />
                    <span className="text-xs uppercase tracking-wider">{t('Đang đóng băng')}</span>
                  </div>
                </div>
              )}

              {/* Lưới 9 hang (PHẢI đứng ngay sau nút Thoát trong DOM để index 0..8 khớp QWE/ASD/ZXC) */}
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

                      {/* Phím gợi ý voxel */}
                      <span className="wk-key" aria-hidden="true">
                        {holeLabel(hole)}
                      </span>

                      {/* Chú chuột voxel chui lên từ hang, cầm biển gỗ vát cạnh */}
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
                            <VoxelMoleSvg hit={m.hit} />
                          </span>
                        </span>
                      )}

                      {/* Mép bậc cỏ + đất voxel phía trước che chân chuột */}
                      <span className="wk-lip" aria-hidden="true" />

                      {/* Dấu X đỏ khi đập nhầm */}
                      {isWrong && (
                        <span
                          key={`bad-${wrongHole.id}`}
                          className="whack-wrong-mark pointer-events-none absolute inset-0 z-20 flex items-center justify-center"
                          aria-hidden="true"
                        >
                          <X className="h-10 w-10 stroke-[3] text-bad drop-shadow-[0_2px_0_#0f172a]" />
                        </span>
                      )}

                      {/* Nổ hạt pixel vuông + vòng sáng khi đập đúng */}
                      {isHammer && (
                        <span
                          key={`ham-${hammerHole.id}`}
                          className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center"
                          aria-hidden="true"
                        >
                          <span className="whack-spark-ring" />
                          <PixelBurst trigger={hammerHole.id} color="#58cc02" />
                        </span>
                      )}

                      {/* Chip điểm voxel nổi lên */}
                      {pop && (
                        <span
                          key={`pop-${pop.id}`}
                          className="delta-pop whack-pop-score pointer-events-none absolute -top-2 z-30 bg-[#58cc02] px-2 py-0.5 text-xs font-black text-white"
                          aria-hidden="true"
                        >
                          +{pop.points}
                          {pop.combo >= 3 ? ` ×${pop.combo}` : ''}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Búa voxel đi theo con trỏ (chỉ hiện trên thiết bị có chuột) */}
              <div ref={hammerRef} className="wk-hammer" aria-hidden="true">
                <VoxelMalletSvg />
              </div>

              {/* Nút Đóng băng (F) — đặt SAU 9 nút hang */}
              <div className="relative z-10 mt-2 flex items-center justify-between gap-2">
                <button
                  type="button"
                  data-testid="wh-btn-freeze"
                  onClick={triggerFreeze}
                  disabled={freezesLeft <= 0 || isFrozenState}
                  aria-label={t('Đóng băng (F)')}
                  className="wk-btn-voxel wk-btn-freeze inline-flex h-9 items-center gap-2 px-4 text-xs disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Snowflake className="h-4 w-4 text-[#e0f2fe]" />
                  <span>{t('Đóng băng (F)')}</span>
                  <span className="rounded bg-black/25 px-1.5 py-0.5 font-mono text-[10px]">
                    {freezesLeft}/{MAX_FREEZES}
                  </span>
                </button>
                <span className="wk-glass px-3 py-1.5 text-xs font-bold text-white">
                  {t('Đóng băng còn {n}/2', { n: freezesLeft })}
                </span>
              </div>
            </div>
          </div>

          {/* Cột phải (~1/3): Lưới 6 khối thông số 3D-Pixel Voxel */}
          <div className="grid grid-cols-2 gap-3 lg:w-1/3 lg:auto-rows-min">
            {/* 1. Widget Đã đập đúng */}
            <section
              data-testid="wh-stat-hits"
              className="wk-stat-card flex flex-col justify-between p-4"
            >
              <WidgetLabel>{t('Đã đập đúng')}</WidgetLabel>
              <div className="my-1">
                <span className="widget-num text-3xl font-black text-ink">{hits}</span>
              </div>
              <p className="text-[11px] font-bold text-muted">
                {t('{n} lần đập', { n: hits + misses })}
              </p>
            </section>

            {/* 2. Widget Mạng (Lives) */}
            <section
              data-testid="wh-stat-lives"
              className="wk-stat-card flex flex-col justify-between p-4"
            >
              <WidgetLabel>{t('Mạng')}</WidgetLabel>
              <div className="my-1 flex items-center gap-1.5">
                <span className="widget-num text-3xl font-black text-bad">{lives}</span>
                <span className="text-sm font-extrabold text-muted">/{LIVES}</span>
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
              className="wk-stat-card flex flex-col items-center justify-center p-4 text-center"
            >
              <WidgetLabel>{t('Chính xác')}</WidgetLabel>
              <span className="sr-only">{accuracy}%</span>
              <div className="mt-2" aria-hidden="true">
                <Ring value={accuracy / 100} size={76} stroke={8} color="var(--ok)">
                  <span className="widget-num text-lg font-black text-ink">{accuracy}%</span>
                </Ring>
              </div>
            </section>

            {/* 4. Widget Chuỗi */}
            <section
              data-testid="wh-stat-streak"
              className={`wk-stat-card flex flex-col justify-between p-4 transition-colors ${
                streak >= 3 ? 'wk-stat-card-hot' : ''
              }`}
            >
              <div className="flex items-center justify-between">
                <WidgetLabel className={streak >= 3 ? '!text-[#1C1400]/75' : ''}>
                  {t('Chuỗi')}
                </WidgetLabel>
                <Flame
                  className="h-4 w-4"
                  style={{ color: streak >= 3 ? '#1C1400' : '#FF9F0A' }}
                />
              </div>
              <div className="my-1">
                <span className="widget-num text-3xl font-black">{streak}</span>
              </div>
              <p className="text-[11px] font-bold opacity-80">
                {t('Tốt nhất ×{n}', { n: bestStreak })}
              </p>
            </section>

            {/* 5. Widget XP */}
            <section
              data-testid="wh-stat-xp"
              className="wk-stat-card flex flex-col justify-between p-4"
            >
              <WidgetLabel>{t('Kinh nghiệm')}</WidgetLabel>
              <div className="my-1">
                <span className="widget-num text-3xl font-black text-[#2B5CFF]">+{xp}</span>
              </div>
              <p className="text-[11px] font-bold text-muted">
                <span>{t('Điểm')}</span> <span>{score}</span>
              </p>
            </section>

            {/* 6. Widget Đóng băng */}
            <section
              data-testid="wh-stat-freeze"
              className="wk-stat-card flex flex-col justify-between p-4"
            >
              <div className="flex items-center justify-between">
                <WidgetLabel>{t('Đóng băng')}</WidgetLabel>
                <Snowflake className="h-4 w-4 text-[#38bdf8]" />
              </div>
              <div className="my-1">
                <span className="widget-num text-2xl font-black text-ink">
                  {freezesLeft}/{MAX_FREEZES}
                </span>
              </div>
              <p className="text-[11px] font-bold text-muted">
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
