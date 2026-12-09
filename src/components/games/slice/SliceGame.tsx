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
import { Ring, WidgetLabel } from '@/components/widgets/primitives';
import { Clock, Flame, Heart, X } from 'lucide-react';

const FRUIT_COLORS = ['#38bdf8', '#a78bfa', '#f472b6', '#fbbf24'];
const MAX_QUESTIONS = 12;
const QUESTION_MAX_S = 6.5;
const RESULT_PAUSE = 0.9;

interface Fruit {
  word: VocabWord;
  correct: boolean;
  launch: Launch;
  sliced: boolean;
  label: number;
  color: string;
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
  color: string;
  w: number;
  ok: boolean;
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
  trail: TrailPoint[];
  down: boolean;
  time: number;
  erred: boolean;
  lastOk: boolean | null;
}

/** Chém chữ: từ bay lên như trái cây; vuốt chuột (hoặc chạm, hoặc bấm phím 1-4) để chém từ đúng với nghĩa. Chém nhầm mất một tim. */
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
        color: FRUIT_COLORS[i % FRUIT_COLORS.length],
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

  /** Chém trúng một quả */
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
            vx: (half === 0 ? -1 : 1) * (90 + Math.random() * 80),
            vy: -120 - Math.random() * 80,
            rot: 0,
            vr: (half === 0 ? -1 : 1) * (1.5 + Math.random() * 2),
            age: 0,
            half,
            text: f.word.word,
            color: f.color,
            w: widths.current.get(f.word.id) ?? 110,
            ok: f.correct,
          });
        }
      }
      const target = targets[r.idx];
      if (f.correct) {
        setFlashBorder('ok');
        setTimeout(() => setFlashBorder((cur) => (cur === 'ok' ? null : cur)), 400);

        let delta = 0;
        if (!r.erred) {
          delta = scoreForSlice(tracker.combo + 1);
          const c = tracker.hit(delta);
          r.correct += 1;
          onStatsRef.current(StorageService.recordWordSuccess(target.id, c));
          soundService.playVictorySound();
          soundService.speakWord(target.word);

          if (isStreakMilestone(c)) {
            if (streakTimer.current) clearTimeout(streakTimer.current);
            streakTimer.current = setTimeout(() => {
              if (!finished.current && run.current.lives > 0) {
                notifyRef.current({
                  kind: 'streak',
                  title: tRef.current('Chuỗi ×{n}!', { n: c }),
                });
              }
            }, 600);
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
        setFlashBorder('bad');
        setTimeout(() => setFlashBorder((cur) => (cur === 'bad' ? null : cur)), 450);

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
    [targets, tracker, meaning, finishQuestion]
  );

  const update = useCallback(
    (dt: number, size: LoopSize) => {
      sizeRefLocal.current = size;
      const r = run.current;
      const now = performance.now();
      const scale = timeScale(now, slowUntilRef.current);
      const pDt = dt * scale;

      r.time += dt;
      r.trail = r.trail.filter((p) => r.time - p.t < 0.28);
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
    const floorY = H * 0.84;

    // Trời đêm
    const bg = ctx.createLinearGradient(0, 0, 0, floorY);
    bg.addColorStop(0, '#070b24');
    bg.addColorStop(0.7, '#251a5c');
    bg.addColorStop(1, '#4a2a78');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // sao
    ctx.fillStyle = 'rgba(224,231,255,0.55)';
    for (let i = 0; i < 46; i++) {
      ctx.fillRect((i * 197) % W, (i * 91) % (floorY * 0.7), 1.5, 1.5);
    }

    // trăng có quầng sáng
    const mx = W * 0.82;
    const my = H * 0.2;
    const moon = ctx.createRadialGradient(mx, my, 4, mx, my, 70);
    moon.addColorStop(0, 'rgba(255,248,214,1)');
    moon.addColorStop(0.28, 'rgba(255,243,196,0.95)');
    moon.addColorStop(0.3, 'rgba(255,243,196,0.28)');
    moon.addColorStop(1, 'rgba(255,243,196,0)');
    ctx.fillStyle = moon;
    ctx.fillRect(mx - 80, my - 80, 160, 160);

    // núi xa
    ctx.fillStyle = 'rgba(60,44,120,0.75)';
    ctx.beginPath();
    ctx.moveTo(0, floorY);
    const peaks = [0.1, 0.28, 0.46, 0.64, 0.82, 1];
    for (let i = 0; i < peaks.length; i++) {
      ctx.lineTo(W * peaks[i] - W * 0.08, floorY - (i % 2 === 0 ? H * 0.16 : H * 0.1));
      ctx.lineTo(W * peaks[i], floorY - H * 0.03);
    }
    ctx.lineTo(W, floorY);
    ctx.closePath();
    ctx.fill();

    // rặng tre hai bên
    for (let side = 0; side < 2; side++) {
      for (let k = 0; k < 4; k++) {
        const bx = side === 0 ? W * (0.03 + k * 0.035) : W * (0.97 - k * 0.035);
        const bh = H * (0.5 + ((k * 37) % 5) * 0.05);
        ctx.fillStyle = `rgba(22,58,52,${0.9 - k * 0.12})`;
        ctx.fillRect(bx - 4, floorY - bh, 8, bh);
        ctx.fillStyle = `rgba(60,120,90,${0.55 - k * 0.08})`;
        for (let n = 0; n < 6; n++) {
          ctx.fillRect(bx - 5, floorY - bh + n * (bh / 6), 10, 2);
        }
      }
    }

    // sàn gỗ dojo theo phối cảnh
    const floor = ctx.createLinearGradient(0, floorY, 0, H);
    floor.addColorStop(0, '#6b4426');
    floor.addColorStop(1, '#2f1c0e');
    ctx.fillStyle = floor;
    ctx.fillRect(0, floorY, W, H - floorY);
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 1.5;
    for (let i = -8; i <= 8; i++) {
      ctx.beginPath();
      ctx.moveTo(W / 2 + i * W * 0.02, floorY);
      ctx.lineTo(W / 2 + i * W * 0.16, H);
      ctx.stroke();
    }
    for (let j = 1; j < 4; j++) {
      const y = floorY + (H - floorY) * (j / 4) ** 1.6;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    // đèn lồng đung đưa
    for (let i = 0; i < 3; i++) {
      const lx = W * (0.18 + i * 0.32);
      const sway = Math.sin(r.time * 1.2 + i * 1.7) * 4;
      ctx.strokeStyle = 'rgba(200,170,110,0.6)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(lx, 0);
      ctx.lineTo(lx + sway, H * 0.09);
      ctx.stroke();
      const glow = ctx.createRadialGradient(lx + sway, H * 0.115, 2, lx + sway, H * 0.115, 38);
      glow.addColorStop(0, 'rgba(255,120,70,0.5)');
      glow.addColorStop(1, 'rgba(255,120,70,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(lx + sway - 40, H * 0.115 - 40, 80, 80);
      ctx.fillStyle = '#e8442e';
      ctx.beginPath();
      ctx.ellipse(lx + sway, H * 0.115, 11, 15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffd37a';
      ctx.fillRect(lx + sway - 6, H * 0.115 - 1, 12, 2);
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 20px Inter, system-ui, sans-serif';
    const R = 34;

    // quả đang bay: quả cầu bóng có dải nhãn chứa chữ (luôn thẳng, dễ đọc)
    if (r.phase !== 'done') {
      for (const f of r.fruits) {
        if (f.sliced) continue;
        const p = positionAt(f.launch, r.qTime);
        if (!p) continue;
        const fw = Math.max(96, ctx.measureText(f.word.word).width + 44);
        widths.current.set(f.word.id, fw);
        const reveal = r.phase === 'result' && f.correct;

        // bóng đổ trên sàn
        const lift = Math.max(0, Math.min(1, (floorY - p.y) / H));
        ctx.fillStyle = `rgba(0,0,0,${0.28 * (1 - lift * 0.7)})`;
        ctx.beginPath();
        ctx.ellipse(p.x, floorY + (H - floorY) * 0.35, R * (1.1 - lift * 0.5), 6, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.shadowColor = reveal ? '#22c55e' : f.color;
        ctx.shadowBlur = reveal ? 30 : 14;
        const orb = ctx.createRadialGradient(-R * 0.35, -R * 0.4, 4, 0, 0, R);
        orb.addColorStop(0, '#ffffff');
        orb.addColorStop(0.22, f.color);
        orb.addColorStop(1, 'rgba(10,12,40,0.95)');
        ctx.fillStyle = orb;
        ctx.beginPath();
        ctx.arc(0, 0, R, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.lineWidth = reveal ? 4 : 2;
        ctx.strokeStyle = reveal ? '#22c55e' : 'rgba(255,255,255,0.55)';
        ctx.stroke();
        // vệt phản chiếu
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.beginPath();
        ctx.ellipse(-R * 0.35, -R * 0.45, R * 0.28, R * 0.14, -0.6, 0, Math.PI * 2);
        ctx.fill();

        // dải nhãn kính chứa chữ
        ctx.fillStyle = 'rgba(247,249,255,0.96)';
        ctx.beginPath();
        ctx.roundRect(-fw / 2, -15, fw, 30, 15);
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = reveal ? '#22c55e' : f.color;
        ctx.stroke();
        ctx.fillStyle = '#12184a';
        ctx.fillText(f.word.word, 8, 1, fw - 44);
        // nhãn phím 1-4
        ctx.fillStyle = f.color;
        ctx.beginPath();
        ctx.arc(-fw / 2 + 16, 0, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0b1030';
        ctx.font = '800 13px Inter, system-ui, sans-serif';
        ctx.fillText(String(f.label), -fw / 2 + 16, 1);
        ctx.font = '800 20px Inter, system-ui, sans-serif';
        ctx.restore();
      }
    }

    // hai nửa của quả bị chém: lộ ruột, nước quả bắn ra
    for (const pc of r.pieces) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - pc.age / 1.1);
      ctx.translate(pc.x, pc.y);
      ctx.rotate(pc.rot);
      ctx.beginPath();
      if (pc.half === 0) ctx.rect(-pc.w / 2, -R - 4, pc.w / 2, R * 2 + 8);
      else ctx.rect(0, -R - 4, pc.w / 2, R * 2 + 8);
      ctx.clip();
      ctx.fillStyle = pc.color;
      ctx.beginPath();
      ctx.arc(0, 0, R, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff4d8';
      ctx.beginPath();
      ctx.arc(0, 0, R - 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      for (let n = 0; n < 5; n++) {
        const ang = (n / 5) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(Math.cos(ang) * 11, Math.sin(ang) * 11, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(247,249,255,0.96)';
      ctx.beginPath();
      ctx.roundRect(-pc.w / 2, -15, pc.w, 30, 15);
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = pc.ok ? '#22c55e' : '#ef4444';
      ctx.stroke();
      ctx.fillStyle = '#12184a';
      ctx.fillText(pc.text, 8, 1, pc.w - 44);
      ctx.restore();
    }

    // vệt kiếm sáng mờ dần
    if (r.trail.length > 1) {
      ctx.lineCap = 'round';
      for (let i = 1; i < r.trail.length; i++) {
        const a = r.trail[i - 1];
        const b = r.trail[i];
        const alpha = Math.max(0, 1 - (r.time - b.t) / 0.28);
        ctx.strokeStyle = `rgba(210,240,255,${alpha})`;
        ctx.lineWidth = 2 + 7 * alpha;
        ctx.shadowColor = '#7dd3fc';
        ctx.shadowBlur = 16;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      ctx.shadowBlur = 0;
    }

    if (r.phase === 'result' && r.lastOk !== null) {
      ctx.fillStyle = r.lastOk ? 'rgba(34,197,94,0.12)' : 'rgba(239,68,68,0.16)';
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
          className="inline-flex h-9 items-center gap-1.5 rounded-full bg-surface px-3.5 text-sm font-semibold text-muted transition hover:text-ink active:scale-95"
        >
          <X className="h-4 w-4" />
          {t('Thoát')}
        </button>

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

        <span className="text-sm font-semibold tabular-nums text-ink">
          {t('Câu {i}/{n}', { i: hud.idx + 1, n: targets.length })}
        </span>
      </div>

      {/* Dải tiến độ câu hỏi: phần tử duy nhất có role="progressbar" */}
      <div
        role="progressbar"
        aria-label={t('Tiến độ câu hỏi')}
        aria-valuenow={hud.idx + 1}
        aria-valuemin={1}
        aria-valuemax={targets.length}
        className="mt-3 flex h-2 w-full overflow-hidden rounded-full bg-line"
      >
        <div
          className="h-full bg-brand transition-all duration-300"
          style={{ width: `${progressPct(hud.idx + 1, targets.length)}%` }}
        />
      </div>

      {/* Thân trang: cột trái (khung chơi) + cột phải (6 widget bento) */}
      <div className="mt-3 lg:mt-10 flex flex-1 flex-col gap-4 overflow-y-auto lg:min-h-0 lg:flex-row lg:gap-6 lg:overflow-hidden">
        {/* Cột trái: Khung chơi chính + Nút làm chậm */}
        <div className="flex flex-1 flex-col justify-between gap-3 lg:min-h-0 lg:w-2/3">
          <div
            ref={stageRef}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            className={`relative min-h-[380px] flex-1 touch-none overflow-hidden rounded-[36px] bg-[#0b1030] shadow-card transition-all lg:min-h-0 ${
              isSlowActive ? 'sl-slow-active' : ''
            }`}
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

            {/* Thẻ bento nổi trên đầu khung với số thứ tự câu và nghĩa đang hỏi */}
            {started && target && (
              <div
                className="pointer-events-none absolute inset-x-0 top-3 z-10 flex justify-center px-4"
                aria-live="polite"
              >
                <div className="pointer-events-auto flex max-w-lg flex-col items-center rounded-[24px] border border-white/15 bg-[#0b1030]/85 px-6 py-2.5 text-center shadow-lg backdrop-blur-md">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-white/60">
                    {t('Câu {i}/{n}', { i: hud.idx + 1, n: targets.length })} ·{' '}
                    {t('Chém từ tiếng Anh đúng với nghĩa (vuốt, chạm hoặc bấm 1-4)')}
                  </p>
                  <p className="mt-1 text-base font-bold leading-snug text-[var(--meaning,#FFD60A)] sm:text-lg">
                    {meaning(target)}
                  </p>
                </div>
              </div>
            )}

            {/* Màn bắt đầu */}
            {!started && (
              <div
                className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 bg-[#0b1030]/80 p-6 text-center text-white backdrop-blur-sm"
                onPointerDown={(e) => e.stopPropagation()}
              >
                <h2 className="text-3xl font-extrabold">{t('Chém chữ')}</h2>
                {!canPlay ? (
                  <p className="text-white/70">{t('Cần ít nhất 2 từ để chơi trò này.')}</p>
                ) : (
                  <>
                    <p className="max-w-sm text-sm text-white/80">
                      {t(
                        'Các từ bay lên như trái cây. Vuốt chuột (hoặc chạm, hoặc bấm phím 1-4) để chém đúng từ có nghĩa đang hỏi. Chém nhầm sẽ mất một tim.'
                      )}
                    </p>
                    <button
                      type="button"
                      onClick={start}
                      className="inline-flex h-12 items-center justify-center rounded-full bg-[#2B5CFF] px-8 text-base font-bold text-white shadow-sm transition hover:brightness-110 active:scale-95"
                    >
                      {t('Bắt đầu')} (Enter)
                    </button>
                  </>
                )}
              </div>
            )}

            {/* Màn tạm dừng (paused) */}
            {paused && (
              <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#0b1030]/80 p-4 text-white backdrop-blur-sm">
                <div className="flex w-full max-w-sm flex-col items-center gap-4 rounded-[28px] border border-white/15 bg-white/10 p-6 text-center shadow-2xl backdrop-blur-md">
                  <h3 className="text-xl font-bold">{t('Tạm dừng')}</h3>
                  <p className="text-sm text-white/70">{t('Trò chơi đang tạm dừng')}</p>
                </div>
              </div>
            )}
          </div>

          {/* Hàng nút trợ giúp (Làm chậm) dưới khung chơi */}
          <div className="flex shrink-0 items-center justify-between gap-3">
            <button
              type="button"
              onClick={activateSlow}
              disabled={slowUsesLeft <= 0 || !started || paused || isOver}
              aria-label={t('Làm chậm (S)')}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-surface px-4 text-xs font-bold text-ink shadow-sm transition hover:bg-soft active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Clock className="h-3.5 w-3.5 text-[#38bdf8]" />
              <span>{t('Làm chậm (S)')}</span>
              <span className="ml-1 rounded-full bg-soft px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums">
                {slowUsesLeft}/2
              </span>
            </button>

            <div className="text-xs text-muted">
              {t('Phím 1-4 hoặc vuốt để chém · S: làm chậm')}
            </div>
          </div>
        </div>

        {/* Cột phải: 6 widget bento */}
        <div className="grid grid-cols-2 gap-3 lg:w-1/3 lg:auto-rows-min">
          {/* 1. sl-stat-sliced */}
          <section
            data-testid="sl-stat-sliced"
            className="widget flex flex-col justify-between rounded-[26px] bg-surface p-4 shadow-card"
          >
            <WidgetLabel>{t('Đã chém đúng')}</WidgetLabel>
            <span className="widget-num text-2xl font-extrabold tabular-nums text-ink">
              {hud.correct} / {targets.length}
            </span>
          </section>

          {/* 2. sl-stat-lives */}
          <section
            data-testid="sl-stat-lives"
            className="widget flex flex-col justify-between rounded-[26px] bg-surface p-4 shadow-card"
          >
            <WidgetLabel>{t('Số tim')}</WidgetLabel>
            <div className="flex items-center justify-between">
              <span className="widget-num text-2xl font-extrabold tabular-nums text-ink">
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
            className="widget flex flex-col items-center justify-center rounded-[26px] bg-surface p-4 text-center shadow-card"
          >
            <WidgetLabel>{t('Chính xác')}</WidgetLabel>
            <div className="mt-2" aria-hidden="true">
              <Ring
                value={hud.accuracy / 100}
                size={72}
                stroke={7}
                color="var(--ok)"
              >
                <span className="widget-num text-base font-extrabold text-ink">{hud.accuracy}%</span>
              </Ring>
            </div>
          </section>

          {/* 4. sl-stat-streak */}
          <section
            data-testid="sl-stat-streak"
            className={`widget flex flex-col justify-between rounded-[26px] p-4 shadow-card transition-colors ${
              hud.combo >= 3 ? 'bg-[#FFD60A] text-[#1C1400]' : 'bg-surface text-ink'
            }`}
          >
            <div className="flex items-center justify-between">
              <WidgetLabel className={hud.combo >= 3 ? '!text-[#1C1400]/70' : ''}>
                {t('Chuỗi')}
              </WidgetLabel>
              <Flame
                className="h-4 w-4"
                style={{
                  color: hud.combo >= 3 ? '#1C1400' : '#FFD60A',
                }}
              />
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="widget-num text-2xl font-extrabold tabular-nums">
                {hud.combo >= 2 ? `×${hud.combo}` : hud.combo}
              </span>
              <span className="text-[10px] font-semibold opacity-75 tabular-nums">
                {t('Tốt nhất ×{n}', { n: hud.maxCombo })}
              </span>
            </div>
          </section>

          {/* 5. sl-stat-xp */}
          <section
            data-testid="sl-stat-xp"
            className="widget flex flex-col justify-between rounded-[26px] bg-surface p-4 shadow-card"
          >
            <WidgetLabel>{t('XP')}</WidgetLabel>
            <span className="widget-num text-2xl font-extrabold tabular-nums text-ink">
              +{formatInt(hud.xp, locale)}
            </span>
          </section>

          {/* 6. sl-stat-slow */}
          <section
            data-testid="sl-stat-slow"
            className="widget flex flex-col justify-between rounded-[26px] bg-surface p-4 shadow-card"
          >
            <WidgetLabel>{t('Làm chậm')}</WidgetLabel>
            <span className="widget-num text-base font-extrabold text-ink">
              {t('Còn {n}/2', { n: slowUsesLeft })}
            </span>
          </section>
        </div>
      </div>
    </main>
  );
};

export default SliceGame;
