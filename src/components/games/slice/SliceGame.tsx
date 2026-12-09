'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import './slice.css';
import type { GameProps } from '@/games/types';
import type { VocabWord } from '@/types/vocab';
import { StorageService } from '@/services/storageService';
import { soundService } from '@/services/soundService';
import { useLocale } from '@/i18n/LocaleProvider';
import { formatInt } from '@/lib/core/format';
import { useGameLoop, type LoopSize } from '@/lib/games/useGameLoop';
import { buildOptions, prioritizeWords } from '@/lib/learning/questions';
import { shuffle } from '@/lib/core/rng';
import { RoundTracker } from '@/lib/learning/roundTracker';
import {
  GRAVITY,
  LIVES,
  MAX_SLOW,
  SLOW_DURATION_S,
  accuracyPct,
  isGone,
  isStreakMilestone,
  launchFor,
  levelForLives,
  positionAt,
  progressPct,
  scoreForSlice,
  segmentHitsCircle,
  timeScale,
  type Launch,
} from '@/lib/games/slice';
import {
  GameStatusIsland,
  IslandChip,
  IslandLives,
  IslandStreak,
} from '@/components/island/GameStatusIsland';
import { useIslandNotice } from '@/hooks/useIslandNotice';
import { useHitShake } from '@/components/fx/PixelBurst';
import { Ring, WidgetLabel } from '@/components/widgets/primitives';
import { Clock, Flame, Heart, X } from 'lucide-react';

interface VoxelFruitPalette {
  face: string;
  top: string;
  shade: string;
  flesh: string;
  badgeText: string;
}

const VOXEL_PALETTES: readonly VoxelFruitPalette[] = [
  { face: '#38bdf8', top: '#bae6fd', shade: '#0284c7', flesh: '#e0f2fe', badgeText: '#082f49' },
  { face: '#a855f7', top: '#e9d5ff', shade: '#7e22ce', flesh: '#f3e8ff', badgeText: '#2e1065' },
  { face: '#f43f5e', top: '#fecdd3', shade: '#be123c', flesh: '#ffe4e6', badgeText: '#4c0519' },
  { face: '#fbbf24', top: '#fef08a', shade: '#d97706', flesh: '#fef9c3', badgeText: '#451a03' },
];

const MAX_QUESTIONS = 12;
const QUESTION_MAX_S = 6.5;
const RESULT_PAUSE = 0.9;

interface Fruit {
  word: VocabWord;
  correct: boolean;
  launch: Launch;
  sliced: boolean;
  label: number;
  palette: VoxelFruitPalette;
}

interface Piece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  age: number;
  half: 0 | 1;
  text: string;
  palette: VoxelFruitPalette;
  w: number;
  ok: boolean;
}

interface JuiceParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  age: number;
  maxAge: number;
}

interface FloatPopup {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  age: number;
  maxAge: number;
}

interface TrailPoint {
  x: number;
  y: number;
  t: number;
}

interface Run {
  idx: number;
  qTime: number;
  phase: 'play' | 'result' | 'done';
  timer: number;
  lives: number;
  correct: number;
  fruits: Fruit[];
  pieces: Piece[];
  particles: JuiceParticle[];
  popups: FloatPopup[];
  trail: TrailPoint[];
  down: boolean;
  time: number;
  erred: boolean;
  lastOk: boolean | null;
}

/** Chém chữ (SliceGame): Voxel Fruit-Ninja Dojo trên Canvas + HUD 3D-Pixel. */
const SliceGame: React.FC<GameProps> = ({
  words,
  stats,
  paused = false,
  onStatsUpdate,
  onFinishRound,
  onExit,
}) => {
  const { t, locale, meaning } = useLocale();
  const [targets] = useState(() => prioritizeWords(words, stats).slice(0, MAX_QUESTIONS));
  const [tracker] = useState(() => new RoundTracker());
  const [started, setStarted] = useState(false);
  const [hud, setHud] = useState({
    idx: 0,
    lives: LIVES,
    score: 0,
    combo: 0,
    maxCombo: 0,
    correct: 0,
    accuracy: 100,
    xp: 0,
  });
  const [slowUsesLeft, setSlowUsesLeft] = useState(MAX_SLOW);
  const [isSlowActive, setIsSlowActive] = useState(false);
  const [flashBorder, setFlashBorder] = useState<'ok' | 'bad' | null>(null);
  const [isOver, setIsOver] = useState(false);

  const { notice, notify } = useIslandNotice();
  const { shakeClass, triggerShake } = useHitShake(260);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const run = useRef<Run>({
    idx: 0,
    qTime: 0,
    phase: 'play',
    timer: 0,
    lives: LIVES,
    correct: 0,
    fruits: [],
    pieces: [],
    particles: [],
    popups: [],
    trail: [],
    down: false,
    time: 0,
    erred: false,
    lastOk: null,
  });
  const pausedRef = useRef(paused);
  const finishTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const slowTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const streakTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const warnTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const finished = useRef(false);
  const sizeRefLocal = useRef<LoopSize>({ w: 800, h: 600 });
  const widths = useRef(new Map<string, number>());
  const slowUntilRef = useRef(0);

  // Mẫu "ref bản mới nhất" để vòng lặp và hẹn giờ không phụ thuộc định danh callback từ cha
  const onFinishRef = useRef(onFinishRound);
  const onStatsRef = useRef(onStatsUpdate);
  const onExitRef = useRef(onExit);
  const tRef = useRef(t);
  const notifyRef = useRef(notify);

  const canPlay = targets.length >= 2;

  useEffect(() => {
    pausedRef.current = paused;
    onFinishRef.current = onFinishRound;
    onStatsRef.current = onStatsUpdate;
    onExitRef.current = onExit;
    tRef.current = t;
    notifyRef.current = notify;
  });

  useEffect(() => {
    return () => {
      if (finishTimer.current) clearTimeout(finishTimer.current);
      if (slowTimer.current) clearTimeout(slowTimer.current);
      if (streakTimer.current) clearTimeout(streakTimer.current);
      if (warnTimer.current) clearTimeout(warnTimer.current);
    };
  }, []);

  const setupQuestion = useCallback(
    (idx: number, size: LoopSize) => {
      const word = targets[idx];
      if (!word) return;
      const options = shuffle(buildOptions(word, words, 4));
      run.current.fruits = options.map((o, i) => ({
        word: o,
        correct: o.id === word.id,
        launch: launchFor(i, options.length, size.w, size.h),
        sliced: false,
        label: i + 1,
        palette: VOXEL_PALETTES[i % VOXEL_PALETTES.length],
      }));
      run.current.qTime = 0;
      run.current.phase = 'play';
      run.current.erred = false;
      run.current.lastOk = null;
    },
    [targets, words]
  );

  const finish = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    setIsOver(true);
    finishTimer.current = setTimeout(() => {
      onFinishRef.current(
        tracker.result(performance.now(), {
          wordsLearned: run.current.correct,
          gameOver: run.current.lives <= 0,
        })
      );
    }, 500);
  }, [tracker]);

  const start = useCallback(() => {
    tracker.begin(performance.now());
    setupQuestion(0, sizeRefLocal.current);
    setStarted(true);
  }, [tracker, setupQuestion]);

  const finishQuestion = useCallback(
    (ok: boolean) => {
      const r = run.current;
      r.phase = 'result';
      r.timer = RESULT_PAUSE;
      r.lastOk = ok;
      setHud((h) => ({
        ...h,
        lives: r.lives,
        score: tracker.score,
        combo: tracker.combo,
        maxCombo: tracker.maxCombo,
        correct: r.correct,
        accuracy: accuracyPct(tracker.correctKeys, tracker.keys),
        xp: tracker.xp,
      }));
    },
    [tracker]
  );

  /** Kích hoạt làm chậm thời gian */
  const activateSlow = useCallback(() => {
    if (slowUsesLeft <= 0 || !started || pausedRef.current || finished.current) return;
    setSlowUsesLeft((prev) => prev - 1);
    const now = performance.now();
    slowUntilRef.current = now + SLOW_DURATION_S * 1000;
    setIsSlowActive(true);
    soundService.playHitSound(1);
    notifyRef.current({
      kind: 'info',
      title: tRef.current('Làm chậm thời gian!'),
    });
    if (slowTimer.current) clearTimeout(slowTimer.current);
    slowTimer.current = setTimeout(() => {
      setIsSlowActive(false);
    }, SLOW_DURATION_S * 1000);
  }, [slowUsesLeft, started]);

  /** Chém trúng một khối quả voxel */
  const sliceFruit = useCallback(
    (f: Fruit) => {
      const r = run.current;
      if (r.phase !== 'play' || f.sliced || finished.current) return;
      f.sliced = true;
      soundService.playShootSound();
      const p = positionAt(f.launch, r.qTime);
      if (p) {
        for (const half of [0, 1] as const) {
          r.pieces.push({
            x: p.x,
            y: p.y,
            vx: (half === 0 ? -1 : 1) * (95 + Math.random() * 80),
            vy: -125 - Math.random() * 80,
            rot: 0,
            vr: (half === 0 ? -1 : 1) * (1.6 + Math.random() * 2),
            age: 0,
            half,
            text: f.word.word,
            palette: f.palette,
            w: widths.current.get(f.word.id) ?? 110,
            ok: f.correct,
          });
        }

        // Square pixel juice splatter particles
        const splatterColors = f.correct
          ? [f.palette.face, f.palette.top, '#58cc02', '#ffd43b']
          : [f.palette.face, '#ef4444', '#fca5a5'];
        for (let i = 0; i < 12; i++) {
          const ang = (i / 12) * Math.PI * 2 + Math.random() * 0.4;
          const spd = 90 + Math.random() * 170;
          r.particles.push({
            x: p.x,
            y: p.y,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd - 60,
            size: 5 + Math.floor(Math.random() * 5),
            color: splatterColors[i % splatterColors.length],
            age: 0,
            maxAge: 0.55 + Math.random() * 0.25,
          });
        }
      }

      const target = targets[r.idx];
      if (f.correct) {
        setFlashBorder('ok');
        setTimeout(() => setFlashBorder((cur) => (cur === 'ok' ? null : cur)), 400);

        let delta = 0;
        let comboNow = tracker.combo;
        if (!r.erred) {
          delta = scoreForSlice(tracker.combo + 1);
          comboNow = tracker.hit(delta);
          r.correct += 1;
          onStatsRef.current(StorageService.recordWordSuccess(target.id, comboNow));
          soundService.playVictorySound();
          soundService.speakWord(target.word);

          if (isStreakMilestone(comboNow)) {
            if (streakTimer.current) clearTimeout(streakTimer.current);
            streakTimer.current = setTimeout(() => {
              if (!finished.current && run.current.lives > 0) {
                notifyRef.current({
                  kind: 'streak',
                  title: tRef.current('Chuỗi ×{n}!', { n: comboNow }),
                });
              }
            }, 600);
          }
        }

        if (p) {
          r.popups.push({
            x: p.x,
            y: p.y - 26,
            vy: -78,
            text: delta > 0 ? `+${delta} XP` : '+XP',
            color: '#58cc02',
            age: 0,
            maxAge: 0.85,
          });
          if (comboNow >= 3) {
            r.popups.push({
              x: p.x,
              y: p.y - 52,
              vy: -90,
              text: `COMBO ×${comboNow}!`,
              color: '#ffd43b',
              age: 0,
              maxAge: 0.9,
            });
          }
        }

        notifyRef.current({
          kind: 'good',
          title: target.word,
          detail: meaning(target),
          delta: delta > 0 ? delta : undefined,
        });

        finishQuestion(true);
      } else {
        r.lives -= 1;
        soundService.playErrorSound();
        triggerShake();
        setFlashBorder('bad');
        setTimeout(() => setFlashBorder((cur) => (cur === 'bad' ? null : cur)), 450);

        if (p) {
          r.popups.push({
            x: p.x,
            y: p.y - 24,
            vy: -65,
            text: 'MISS!',
            color: '#ef4444',
            age: 0,
            maxAge: 0.75,
          });
        }

        if (!r.erred) {
          r.erred = true;
          tracker.miss(target);
          onStatsRef.current(StorageService.recordWordError(target.id));
        }

        notifyRef.current({
          kind: 'life',
          title: tRef.current('Chém nhầm!'),
          detail: tRef.current('Đáp án: {w}', { w: target.word }),
        });

        if (r.lives === 1) {
          if (warnTimer.current) clearTimeout(warnTimer.current);
          warnTimer.current = setTimeout(() => {
            if (!finished.current && run.current.lives === 1) {
              notifyRef.current({
                kind: 'warn',
                title: tRef.current('Còn 1 tim!'),
              });
            }
          }, 700);
        }

        setHud((h) => ({
          ...h,
          lives: r.lives,
          score: tracker.score,
          combo: tracker.combo,
          maxCombo: tracker.maxCombo,
          accuracy: accuracyPct(tracker.correctKeys, tracker.keys),
          xp: tracker.xp,
        }));

        if (r.lives <= 0) {
          notifyRef.current({
            kind: 'bad',
            title: tRef.current('Hết tim!'),
          });
          finishQuestion(false);
        }
      }
    },
    [targets, tracker, meaning, finishQuestion, triggerShake]
  );

  const update = useCallback(
    (dt: number, size: LoopSize) => {
      sizeRefLocal.current = size;
      const r = run.current;
      const now = performance.now();
      const scale = timeScale(now, slowUntilRef.current);
      const pDt = dt * scale;

      r.time += dt;
      r.trail = r.trail.filter((pt) => r.time - pt.t < 0.28);
      r.pieces = r.pieces
        .map((pc) => {
          const vy = pc.vy + GRAVITY * pDt;
          return {
            ...pc,
            age: pc.age + pDt,
            vy,
            x: pc.x + pc.vx * pDt,
            y: pc.y + vy * pDt,
            rot: pc.rot + pc.vr * pDt,
          };
        })
        .filter((pc) => pc.age < 1.1);

      r.particles = r.particles
        .map((pt) => {
          const vy = pt.vy + GRAVITY * 0.75 * pDt;
          return {
            ...pt,
            age: pt.age + pDt,
            vy,
            x: pt.x + pt.vx * pDt,
            y: pt.y + vy * pDt,
          };
        })
        .filter((pt) => pt.age < pt.maxAge);

      r.popups = r.popups
        .map((pop) => ({
          ...pop,
          age: pop.age + dt,
          y: pop.y + pop.vy * dt,
        }))
        .filter((pop) => pop.age < pop.maxAge);

      if (!started || r.phase === 'done') return;

      if (r.phase === 'play') {
        r.qTime += pDt;
        const target = targets[r.idx];
        const gone = r.fruits.every((f) => f.sliced || isGone(f.launch, r.qTime, size.h));
        if (r.qTime > QUESTION_MAX_S || gone) {
          // Từ đúng bay mất mà chưa được chém: tính là bỏ lỡ (không mất tim)
          if (!r.erred) {
            tracker.miss(target);
            onStatsRef.current(StorageService.recordWordError(target.id));
          }
          soundService.playErrorSound();
          notifyRef.current({
            kind: 'bad',
            title: tRef.current('Hụt mất rồi!'),
          });
          finishQuestion(false);
        }
      } else {
        r.timer -= dt;
        if (r.timer <= 0) {
          if (r.lives <= 0 || r.idx + 1 >= targets.length) {
            r.phase = 'done';
            if (r.lives <= 0) {
              notifyRef.current({
                kind: 'bad',
                title: tRef.current('Hết tim!'),
              });
            } else {
              notifyRef.current({
                kind: 'finish',
                title: tRef.current('Hoàn thành!'),
              });
            }
            finish();
            return;
          }
          r.idx += 1;
          setupQuestion(r.idx, size);
          setHud((h) => ({
            ...h,
            idx: r.idx,
            lives: r.lives,
            score: tracker.score,
            combo: tracker.combo,
            maxCombo: tracker.maxCombo,
            correct: r.correct,
            accuracy: accuracyPct(tracker.correctKeys, tracker.keys),
            xp: tracker.xp,
          }));
        }
      }
    },
    [started, targets, tracker, finishQuestion, finish, setupQuestion]
  );

  const draw = useCallback((ctx: CanvasRenderingContext2D, size: LoopSize) => {
    const r = run.current;
    const W = size.w;
    const H = size.h;
    const floorY = H * 0.83;

    // 1. Stepped Night Voxel Sky
    const bg = ctx.createLinearGradient(0, 0, 0, floorY);
    bg.addColorStop(0, '#070b24');
    bg.addColorStop(0.55, '#1c184d');
    bg.addColorStop(1, '#3b246c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle stepped sky bands
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    ctx.fillRect(0, floorY * 0.45, W, floorY * 0.14);
    ctx.fillRect(0, floorY * 0.7, W, floorY * 0.14);

    // Square Pixel Stars
    for (let i = 0; i < 42; i++) {
      const sx = Math.floor((i * 197) % W);
      const sy = Math.floor((i * 89) % (floorY * 0.68));
      const twinkle = 0.45 + 0.45 * Math.sin(r.time * 2.2 + i);
      ctx.fillStyle = `rgba(224,231,255,${twinkle.toFixed(2)})`;
      const sz = i % 5 === 0 ? 3 : 2;
      ctx.fillRect(sx, sy, sz, sz);
    }

    // 2. Stepped Pixel Moon
    const mx = Math.floor(W * 0.83);
    const my = Math.floor(H * 0.2);
    const moonGlow = ctx.createRadialGradient(mx, my, 8, mx, my, 74);
    moonGlow.addColorStop(0, 'rgba(255,248,214,0.35)');
    moonGlow.addColorStop(1, 'rgba(255,248,214,0)');
    ctx.fillStyle = moonGlow;
    ctx.fillRect(mx - 76, my - 76, 152, 152);
    // Stepped voxel moon body (octagonal pixel block)
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(mx - 22, my - 14, 44, 28);
    ctx.fillRect(mx - 14, my - 22, 28, 44);
    ctx.fillStyle = '#fde68a';
    ctx.fillRect(mx - 14, my + 12, 28, 6);
    ctx.fillRect(mx + 12, my - 10, 8, 22);
    // Moon pixel craters
    ctx.fillStyle = '#f5d08a';
    ctx.fillRect(mx - 10, my - 8, 6, 6);
    ctx.fillRect(mx + 4, my + 2, 5, 5);
    ctx.fillRect(mx - 4, my + 8, 4, 4);

    // 3. Stepped Voxel Mountains along horizon
    const stepW = Math.max(24, Math.floor(W / 18));
    const heights = [0.1, 0.14, 0.18, 0.12, 0.08, 0.11, 0.16, 0.14, 0.09, 0.13, 0.19, 0.15, 0.1, 0.14, 0.17, 0.12, 0.09, 0.13];
    for (let i = 0; i < heights.length; i++) {
      const mh = Math.floor(H * heights[i]);
      const x = i * stepW;
      ctx.fillStyle = i % 2 === 0 ? '#2b2059' : '#37286e';
      ctx.fillRect(x, floorY - mh, stepW + 1, mh);
      ctx.fillStyle = 'rgba(167,139,250,0.16)';
      ctx.fillRect(x, floorY - mh, stepW + 1, 4);
    }

    // 4. Voxel Bamboo Groves (left & right)
    for (let side = 0; side < 2; side++) {
      for (let k = 0; k < 4; k++) {
        const bx = Math.floor(side === 0 ? W * (0.03 + k * 0.036) : W * (0.97 - k * 0.036));
        const bh = Math.floor(H * (0.52 + ((k * 37) % 5) * 0.05));
        const bw = 10;
        ctx.fillStyle = k % 2 === 0 ? '#14532d' : '#166534';
        ctx.fillRect(bx - bw / 2, floorY - bh, bw, bh);
        // Highlight edge on left of stalk
        ctx.fillStyle = '#22c55e';
        ctx.fillRect(bx - bw / 2, floorY - bh, 3, bh);
        // Segmented bamboo joints + pixel leaves
        for (let n = 0; n < 6; n++) {
          const jy = Math.floor(floorY - bh + n * (bh / 6));
          ctx.fillStyle = '#4ade80';
          ctx.fillRect(bx - bw / 2 - 2, jy, bw + 4, 3);
          if (n % 2 === 1) {
            const dir = side === 0 ? 1 : -1;
            ctx.fillStyle = '#15803d';
            ctx.fillRect(bx + dir * 6, jy - 4, dir * 12, 4);
            ctx.fillStyle = '#22c55e';
            ctx.fillRect(bx + dir * 10, jy - 8, dir * 10, 4);
          }
        }
      }
    }

    // 5. Voxel Dojo Wooden Plank Deck
    const floor = ctx.createLinearGradient(0, floorY, 0, H);
    floor.addColorStop(0, '#854d27');
    floor.addColorStop(0.25, '#6b3d1e');
    floor.addColorStop(1, '#3b1f0d');
    ctx.fillStyle = floor;
    ctx.fillRect(0, floorY, W, H - floorY);
    // Top trim bevel rail
    ctx.fillStyle = '#c27b43';
    ctx.fillRect(0, floorY, W, 5);
    ctx.fillStyle = '#2a1508';
    ctx.fillRect(0, floorY + 5, W, 3);

    ctx.strokeStyle = 'rgba(20,10,4,0.45)';
    ctx.lineWidth = 2;
    for (let i = -8; i <= 8; i++) {
      ctx.beginPath();
      ctx.moveTo(W / 2 + i * W * 0.025, floorY + 6);
      ctx.lineTo(W / 2 + i * W * 0.16, H);
      ctx.stroke();
    }
    for (let j = 1; j < 4; j++) {
      const y = Math.floor(floorY + (H - floorY) * (j / 4) ** 1.45);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    // 6. Voxel Paper Lanterns
    for (let i = 0; i < 3; i++) {
      const lx = Math.floor(W * (0.18 + i * 0.32));
      const sway = Math.round(Math.sin(r.time * 1.2 + i * 1.7) * 4);
      const ly = Math.floor(H * 0.11);
      ctx.strokeStyle = 'rgba(215,185,125,0.65)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(lx, 0);
      ctx.lineTo(lx + sway, ly - 14);
      ctx.stroke();

      const glow = ctx.createRadialGradient(lx + sway, ly, 4, lx + sway, ly, 36);
      glow.addColorStop(0, 'rgba(255,130,70,0.45)');
      glow.addColorStop(1, 'rgba(255,130,70,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(lx + sway - 38, ly - 38, 76, 76);

      // Blocky voxel lantern body
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(lx + sway - 9, ly - 15, 18, 4);
      ctx.fillRect(lx + sway - 9, ly + 11, 18, 4);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(lx + sway - 12, ly - 11, 24, 22);
      ctx.fillStyle = '#f87171';
      ctx.fillRect(lx + sway - 9, ly - 11, 6, 22);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(lx + sway - 12, ly - 2, 24, 4);
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 19px Inter, system-ui, sans-serif';
    const CUBE = 30; // half-size of 60x60 voxel fruit cube

    // 7. Flying 3D-Pixel Voxel Fruit Cubes
    if (r.phase !== 'done') {
      for (const f of r.fruits) {
        if (f.sliced) continue;
        const p = positionAt(f.launch, r.qTime);
        if (!p) continue;
        const fw = Math.max(104, ctx.measureText(f.word.word).width + 48);
        widths.current.set(f.word.id, fw);
        const reveal = r.phase === 'result' && f.correct;

        // Ground shadow on wooden dojo deck
        const lift = Math.max(0, Math.min(1, (floorY - p.y) / H));
        const shadowW = Math.floor(CUBE * 2 * (1.05 - lift * 0.45));
        ctx.fillStyle = `rgba(0,0,0,${(0.32 * (1 - lift * 0.65)).toFixed(2)})`;
        ctx.fillRect(Math.floor(p.x - shadowW / 2), Math.floor(floorY + (H - floorY) * 0.34), shadowW, 10);

        ctx.save();
        ctx.translate(Math.round(p.x), Math.round(p.y));

        // Reveal aura on correct answer
        if (reveal) {
          ctx.fillStyle = 'rgba(88,204,2,0.35)';
          ctx.fillRect(-CUBE - 8, -CUBE - 8, CUBE * 2 + 16, CUBE * 2 + 16);
        }

        // Pixel stem + leaf on top of cube
        ctx.fillStyle = '#451a03';
        ctx.fillRect(-3, -CUBE - 12, 6, 10);
        ctx.fillStyle = '#22c55e';
        ctx.fillRect(3, -CUBE - 12, 12, 6);
        ctx.fillStyle = '#86efac';
        ctx.fillRect(5, -CUBE - 12, 6, 3);

        // Voxel Cube dark outline
        ctx.fillStyle = reveal ? '#22c55e' : '#0f172a';
        ctx.fillRect(-CUBE - 3, -CUBE - 3, CUBE * 2 + 6, CUBE * 2 + 6);

        // Front face
        ctx.fillStyle = f.palette.face;
        ctx.fillRect(-CUBE, -CUBE, CUBE * 2, CUBE * 2);

        // Top highlight bevel face
        ctx.fillStyle = f.palette.top;
        ctx.fillRect(-CUBE, -CUBE, CUBE * 2, 10);
        // Gloss pixel glint
        ctx.fillStyle = 'rgba(255,255,255,0.65)';
        ctx.fillRect(-CUBE + 5, -CUBE + 5, 10, 5);

        // Bottom & Right 3D shade face
        ctx.fillStyle = f.palette.shade;
        ctx.fillRect(-CUBE, CUBE - 9, CUBE * 2, 9);
        ctx.fillRect(CUBE - 8, -CUBE + 10, 8, CUBE * 2 - 19);

        // Crisp pixel-bordered word nameplate
        const plateX = Math.floor(-fw / 2);
        const plateY = -17;
        const plateH = 34;
        // Outer dark pixel border
        ctx.fillStyle = reveal ? '#166534' : '#0f172a';
        ctx.fillRect(plateX - 3, plateY - 3, fw + 6, plateH + 6);
        // Bottom 3D lip
        ctx.fillStyle = reveal ? '#14532d' : '#1e293b';
        ctx.fillRect(plateX - 3, plateY + plateH + 1, fw + 6, 4);
        // Plate background
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(plateX, plateY, fw, plateH);
        // Plate top highlight
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(plateX, plateY, fw, 4);

        // Word text — CRITICAL: MUST be IMMEDIATELY followed by fillText(String(f.label), ...)
        ctx.fillStyle = '#0f172a';
        ctx.fillText(f.word.word, 11, 1, fw - 44);

        // Chunky pixel key badge 1-4 (drawn with fillRect only, zero fillText before label!)
        const bx = plateX + 5;
        const by = plateY + 5;
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(bx - 1, by - 1, 24, 26);
        ctx.fillStyle = f.palette.face;
        ctx.fillRect(bx, by, 22, 24);
        ctx.fillStyle = f.palette.top;
        ctx.fillRect(bx, by, 22, 4);

        ctx.fillStyle = f.palette.badgeText;
        ctx.font = '900 13px Inter, system-ui, sans-serif';
        ctx.fillText(String(f.label), bx + 11, by + 13);
        ctx.font = '900 19px Inter, system-ui, sans-serif';

        ctx.restore();
      }
    }

    // 8. Sliced Voxel Fruit Cube Halves
    for (const pc of r.pieces) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - pc.age / 1.1);
      ctx.translate(pc.x, pc.y);
      ctx.rotate(pc.rot);
      ctx.beginPath();
      if (pc.half === 0) ctx.rect(-pc.w / 2 - 4, -CUBE - 6, pc.w / 2 + 4, CUBE * 2 + 12);
      else ctx.rect(0, -CUBE - 6, pc.w / 2 + 4, CUBE * 2 + 12);
      ctx.clip();

      // Voxel rind + bright inner flesh
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-CUBE - 3, -CUBE - 3, CUBE * 2 + 6, CUBE * 2 + 6);
      ctx.fillStyle = pc.palette.face;
      ctx.fillRect(-CUBE, -CUBE, CUBE * 2, CUBE * 2);
      ctx.fillStyle = pc.palette.flesh;
      ctx.fillRect(-CUBE + 6, -CUBE + 6, CUBE * 2 - 12, CUBE * 2 - 12);
      // Pixel seeds
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-10, -10, 4, 4);
      ctx.fillRect(6, -12, 4, 4);
      ctx.fillRect(-8, 8, 4, 4);
      ctx.fillRect(8, 6, 4, 4);

      // Split nameplate
      ctx.fillStyle = pc.ok ? '#22c55e' : '#ef4444';
      ctx.fillRect(-pc.w / 2 - 2, -16, pc.w + 4, 32);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-pc.w / 2, -14, pc.w, 28);
      ctx.fillStyle = '#0f172a';
      ctx.fillText(pc.text, 10, 1, pc.w - 44);
      ctx.restore();
    }

    // 9. Square Pixel Juice Splatter Particles
    for (const pt of r.particles) {
      const alpha = Math.max(0, 1 - pt.age / pt.maxAge);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(Math.round(pt.x) - 1, Math.round(pt.y) - 1, pt.size + 2, pt.size + 2);
      ctx.fillStyle = pt.color;
      ctx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size);
      ctx.restore();
    }

    // 10. Stepped Pixel Katana Slash Trail
    if (r.trail.length > 1) {
      ctx.lineCap = 'square';
      for (let i = 1; i < r.trail.length; i++) {
        const a = r.trail[i - 1];
        const b = r.trail[i];
        const alpha = Math.max(0, 1 - (r.time - b.t) / 0.28);
        ctx.strokeStyle = `rgba(125,211,252,${(alpha * 0.85).toFixed(2)})`;
        ctx.lineWidth = 3 + 7 * alpha;
        ctx.beginPath();
        ctx.moveTo(Math.round(a.x), Math.round(a.y));
        ctx.lineTo(Math.round(b.x), Math.round(b.y));
        ctx.stroke();

        // Crisp white pixel katana core + stepped pixel sparks
        const sz = Math.max(4, Math.round(8 * alpha));
        ctx.fillStyle = `rgba(255,255,255,${alpha.toFixed(2)})`;
        ctx.fillRect(Math.round(b.x - sz / 2), Math.round(b.y - sz / 2), sz, sz);
      }
    }

    // 11. Floating +XP / COMBO! Popups (drawn AFTER fruit loop so fillText pair order is untouched)
    for (const pop of r.popups) {
      const alpha = Math.max(0, 1 - pop.age / pop.maxAge);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '900 18px Inter, system-ui, sans-serif';
      const tw = ctx.measureText(pop.text).width + 18;
      const px = Math.round(pop.x - tw / 2);
      const py = Math.round(pop.y - 14);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(px - 2, py - 2, tw + 4, 28);
      ctx.fillStyle = pop.color;
      ctx.fillRect(px, py, tw, 24);
      ctx.fillStyle = pop.color === '#ffd43b' ? '#1c1400' : '#ffffff';
      ctx.fillText(pop.text, Math.round(pop.x), Math.round(pop.y - 1));
      ctx.restore();
    }

    if (r.phase === 'result' && r.lastOk !== null) {
      ctx.fillStyle = r.lastOk ? 'rgba(88,204,2,0.12)' : 'rgba(239,68,68,0.16)';
      ctx.fillRect(0, 0, W, H);
    }
  }, []);

  useGameLoop(canvasRef, stageRef, { update, draw, paused });

  // Con trỏ: mỗi đoạn di chuyển được kiểm tra có cắt quả nào không (chạm một lần cũng chém được)
  const pointAt = (e: React.PointerEvent): { x: number; y: number } => {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const strike = (ax: number, ay: number, bx: number, by: number) => {
    const r = run.current;
    if (!started || pausedRef.current || r.phase !== 'play') return;
    for (const f of r.fruits) {
      if (f.sliced) continue;
      const p = positionAt(f.launch, r.qTime);
      if (!p) continue;
      if (
        segmentHitsCircle(
          ax,
          ay,
          bx,
          by,
          p.x,
          p.y,
          Math.max(44, (widths.current.get(f.word.id) ?? 100) * 0.45)
        )
      ) {
        sliceFruit(f);
      }
    }
  };

  const onPointerDown = (e: React.PointerEvent) => {
    const p = pointAt(e);
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    run.current.down = true;
    run.current.trail = [{ ...p, t: run.current.time }];
    strike(p.x, p.y, p.x, p.y);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const r = run.current;
    if (!r.down) return;
    const p = pointAt(e);
    const last = r.trail[r.trail.length - 1];
    if (last) strike(last.x, last.y, p.x, p.y);
    r.trail.push({ ...p, t: r.time });
  };

  const onPointerUp = () => {
    run.current.down = false;
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || pausedRef.current) return;
      if (!started) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (canPlay) start();
        }
        return;
      }
      if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        activateSlow();
        return;
      }
      if (/^[1-4]$/.test(e.key)) {
        const f = run.current.fruits.find((x) => x.label === Number(e.key) && !x.sliced);
        if (f && positionAt(f.launch, run.current.qTime)) sliceFruit(f);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [started, canPlay, start, activateSlow, sliceFruit]);

  const target = targets[hud.idx];

  return (
    <main className="animate-fade-in mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 py-4 sm:px-6 lg:h-screen lg:overflow-hidden lg:py-3 select-none">
      {/* Hàng đầu: Nút Thoát, Dynamic Island, Số câu */}
      <div className="relative flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <button
          type="button"
          onClick={onExit}
          className="sl-btn-voxel sl-btn-exit inline-flex h-9 items-center gap-1.5 px-3.5 text-sm"
        >
          <X className="h-4 w-4" />
          {t('Thoát')}
        </button>

        {/* Dynamic Island (ZERO button bên trong) */}
        <div className="max-sm:order-3 max-sm:flex max-sm:w-full max-sm:justify-center sm:absolute sm:left-1/2 sm:top-0 sm:-translate-x-1/2">
          <GameStatusIsland
            testIdPrefix="sl"
            ariaLabel={t('Trạng thái trò chơi')}
            left={<IslandLives lives={hud.lives} max={LIVES} />}
            center={
              <div className="flex items-center gap-1.5">
                <IslandChip>{t('Câu {i}/{n}', { i: hud.idx + 1, n: targets.length })}</IslandChip>
                {hud.combo >= 2 && (
                  <IslandStreak
                    combo={hud.combo}
                    level={hud.combo >= 8 ? 'blaze' : hud.combo >= 5 ? 'hot' : 'warm'}
                  />
                )}
              </div>
            }
            score={hud.score}
            level={levelForLives(hud.lives)}
            progress={progressPct(hud.idx, targets.length)}
            notice={notice}
          />
        </div>

        <span className="text-sm font-extrabold tabular-nums text-ink">
          {t('Câu {i}/{n}', { i: hud.idx + 1, n: targets.length })}
        </span>
      </div>

      {/* Dải tiến độ câu hỏi voxel: phần tử duy nhất có role="progressbar" */}
      <div
        role="progressbar"
        aria-label={t('Tiến độ câu hỏi')}
        aria-valuenow={hud.idx + 1}
        aria-valuemin={1}
        aria-valuemax={targets.length}
        className="sl-progressbar mt-3 flex h-3 w-full overflow-hidden"
      >
        <div
          className="sl-progressbar-fill h-full transition-all duration-300"
          style={{ width: `${progressPct(hud.idx + 1, targets.length)}%` }}
        />
      </div>

      {/* Thân trang: cột trái (khung chơi Dojo Voxel) + cột phải (6 khối thông số 3D-Pixel) */}
      <div className="mt-3 lg:mt-10 flex flex-1 flex-col gap-4 overflow-y-auto lg:min-h-0 lg:flex-row lg:gap-6 lg:overflow-hidden">
        {/* Cột trái: Khung chơi chính + Nút làm chậm */}
        <div className="flex flex-1 flex-col justify-between gap-3 lg:min-h-0 lg:w-2/3">
          <div
            ref={stageRef}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            className={`sl-stage relative min-h-[380px] flex-1 touch-none overflow-hidden bg-[#0b1030] transition-all lg:min-h-0 ${
              isSlowActive ? 'sl-slow-active' : ''
            } ${shakeClass}`}
          >
            <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />

            {/* Vignette đỏ nhịp thở khi còn 1 tim */}
            {hud.lives === 1 && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-[5] sl-vignette-warn"
              />
            )}

            {/* Lớp phủ lóe sáng viền khi chém đúng / nhầm */}
            {flashBorder === 'ok' && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-10 sl-flash-ok"
              />
            )}
            {flashBorder === 'bad' && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-10 sl-flash-bad fc-shake"
              />
            )}

            {/* Thẻ prompt 3D-Pixel nổi trên đầu khung với số thứ tự câu và nghĩa đang hỏi */}
            {started && target && (
              <div
                className="pointer-events-none absolute inset-x-0 top-3 z-10 flex justify-center px-4"
                aria-live="polite"
              >
                <div className="sl-prompt-banner pointer-events-auto flex max-w-lg flex-col items-center px-5 py-2.5 text-center">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-sky-200/80">
                    {t('Câu {i}/{n}', { i: hud.idx + 1, n: targets.length })} ·{' '}
                    {t('Chém từ tiếng Anh đúng với nghĩa (vuốt, chạm hoặc bấm 1-4)')}
                  </p>
                  <p className="mt-1 text-base font-black leading-snug text-[#FFD60A] sm:text-lg">
                    {meaning(target)}
                  </p>
                </div>
              </div>
            )}

            {/* Màn bắt đầu */}
            {!started && (
              <div
                className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 bg-[#070b24]/82 p-6 text-center text-white backdrop-blur-sm"
                onPointerDown={(e) => e.stopPropagation()}
              >
                <div className="sl-overlay-card flex w-full max-w-md flex-col items-center gap-4 p-7">
                  <h2 className="text-3xl font-black text-[#FFD60A]">{t('Chém chữ')}</h2>
                  {!canPlay ? (
                    <p className="text-sm font-semibold text-white/75">
                      {t('Cần ít nhất 2 từ để chơi trò này.')}
                    </p>
                  ) : (
                    <>
                      <p className="max-w-sm text-sm leading-relaxed text-white/85">
                        {t(
                          'Các từ bay lên như trái cây. Vuốt chuột (hoặc chạm, hoặc bấm phím 1-4) để chém đúng từ có nghĩa đang hỏi. Chém nhầm sẽ mất một tim.'
                        )}
                      </p>
                      <button
                        type="button"
                        onClick={start}
                        className="sl-btn-voxel sl-btn-start inline-flex h-12 items-center justify-center px-8 text-base"
                      >
                        {t('Bắt đầu')} (Enter)
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}

            {/* Màn tạm dừng (paused) */}
            {paused && (
              <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#070b24]/82 p-4 text-white backdrop-blur-sm">
                <div className="sl-overlay-card flex w-full max-w-sm flex-col items-center gap-3 p-6 text-center">
                  <h3 className="text-xl font-black">{t('Tạm dừng')}</h3>
                  <p className="text-sm text-white/75">{t('Trò chơi đang tạm dừng')}</p>
                </div>
              </div>
            )}
          </div>

          {/* Hàng nút trợ giúp Voxel Slow-Mo Potion dưới khung chơi */}
          <div className="flex shrink-0 items-center justify-between gap-3">
            <button
              type="button"
              onClick={activateSlow}
              disabled={slowUsesLeft <= 0 || !started || paused || isOver}
              aria-label={t('Làm chậm (S)')}
              className="sl-btn-voxel sl-btn-potion inline-flex h-9 items-center gap-1.5 px-4 text-xs disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Clock className="h-3.5 w-3.5 text-[#e0f2fe]" />
              <span>{t('Làm chậm (S)')}</span>
              <span className="ml-1 rounded bg-black/25 px-1.5 py-0.5 font-mono text-[10px] font-black tabular-nums">
                {slowUsesLeft}/2
              </span>
            </button>

            <div className="text-xs font-semibold text-muted">
              {t('Phím 1-4 hoặc vuốt để chém · S: làm chậm')}
            </div>
          </div>
        </div>

        {/* Cột phải: 6 khối thông số 3D-Pixel Voxel */}
        <div className="grid grid-cols-2 gap-3 lg:w-1/3 lg:auto-rows-min">
          {/* 1. sl-stat-sliced */}
          <section
            data-testid="sl-stat-sliced"
            className="sl-stat-card flex flex-col justify-between p-4"
          >
            <WidgetLabel>{t('Đã chém đúng')}</WidgetLabel>
            <span className="widget-num mt-1 text-2xl font-black tabular-nums text-ink">
              {hud.correct} / {targets.length}
            </span>
          </section>

          {/* 2. sl-stat-lives */}
          <section
            data-testid="sl-stat-lives"
            className="sl-stat-card flex flex-col justify-between p-4"
          >
            <WidgetLabel>{t('Số tim')}</WidgetLabel>
            <div className="mt-1 flex items-center justify-between">
              <span className="widget-num text-2xl font-black tabular-nums text-bad">
                {hud.lives}
              </span>
              <div className="flex items-center gap-1" aria-label={t('{n} mạng', { n: hud.lives })}>
                {Array.from({ length: LIVES }, (_, i) => (
                  <Heart
                    key={i}
                    className={`h-4 w-4 ${
                      i < hud.lives ? 'fill-rose-400 text-rose-400' : 'text-line'
                    }`}
                  />
                ))}
              </div>
            </div>
          </section>

          {/* 3. sl-stat-accuracy */}
          <section
            data-testid="sl-stat-accuracy"
            className="sl-stat-card flex flex-col items-center justify-center p-4 text-center"
          >
            <WidgetLabel>{t('Chính xác')}</WidgetLabel>
            <div className="mt-2" aria-hidden="true">
              <Ring
                value={hud.accuracy / 100}
                size={72}
                stroke={7}
                color="var(--ok)"
              >
                <span className="widget-num text-base font-black text-ink">{hud.accuracy}%</span>
              </Ring>
            </div>
          </section>

          {/* 4. sl-stat-streak */}
          <section
            data-testid="sl-stat-streak"
            className={`sl-stat-card flex flex-col justify-between p-4 transition-colors ${
              hud.combo >= 3 ? 'sl-stat-card-hot' : ''
            }`}
          >
            <div className="flex items-center justify-between">
              <WidgetLabel className={hud.combo >= 3 ? '!text-[#1C1400]/75' : ''}>
                {t('Chuỗi')}
              </WidgetLabel>
              <Flame
                className="h-4 w-4"
                style={{
                  color: hud.combo >= 3 ? '#1C1400' : '#FF9F0A',
                }}
              />
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="widget-num text-2xl font-black tabular-nums">
                {hud.combo >= 2 ? `×${hud.combo}` : hud.combo}
              </span>
              <span className="text-[10px] font-bold opacity-80 tabular-nums">
                {t('Tốt nhất ×{n}', { n: hud.maxCombo })}
              </span>
            </div>
          </section>

          {/* 5. sl-stat-xp */}
          <section
            data-testid="sl-stat-xp"
            className="sl-stat-card flex flex-col justify-between p-4"
          >
            <WidgetLabel>{t('XP')}</WidgetLabel>
            <span className="widget-num mt-1 text-2xl font-black tabular-nums text-[#2B5CFF]">
              +{formatInt(hud.xp, locale)}
            </span>
          </section>

          {/* 6. sl-stat-slow */}
          <section
            data-testid="sl-stat-slow"
            className="sl-stat-card flex flex-col justify-between p-4"
          >
            <WidgetLabel>{t('Làm chậm')}</WidgetLabel>
            <span className="widget-num mt-1 text-base font-black text-ink">
              {t('Còn {n}/2', { n: slowUsesLeft })}
            </span>
          </section>
        </div>
      </div>
    </main>
  );
};

export default SliceGame;
