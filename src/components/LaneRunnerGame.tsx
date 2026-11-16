'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './lanerunner/lanerunner.css';
import type { GameProps } from '@/games/types';
import { StorageService } from '@/services/storageService';
import { soundService } from '@/services/soundService';
import { useLocale } from '@/i18n/LocaleProvider';
import { formatInt } from '@/lib/format';
import { useGameLoop, type LoopSize } from '@/lib/useGameLoop';
import { RoundTracker } from '@/lib/roundTracker';
import {
  LANES,
  LIVES,
  MAX_SLOWS,
  MAX_PEEKS,
  PEEK_DURATION_MS,
  buildGates,
  clampLane,
  moveLane,
  resolveGate,
  travelMs,
  slowedTravelMs,
  gateScoreWithPeek,
  normalGateScore,
  levelForLives,
  summarizeRunner,
} from '@/lib/laneRunner';
import {
  GameStatusIsland,
  IslandChip,
  IslandLives,
  IslandStreak,
} from '@/components/island/GameStatusIsland';
import { useIslandNotice } from '@/hooks/useIslandNotice';
import { Ring, WidgetLabel } from '@/components/widgets/primitives';
import { ChevronLeft, ChevronRight, Clock, Eye, Flame, Heart, X } from 'lucide-react';

const LANE_COLORS = ['#38bdf8', '#a78bfa', '#f472b6'];
const RESULT_PAUSE = 0.9;

function haptic(pattern: number | number[]) {
  try {
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    navigator.vibrate(pattern);
  } catch {
    // bỏ qua
  }
}

interface Run {
  idx: number;
  /** tiến độ cổng 0 (ở xa) -> 1 (chạm nhân vật) */
  p: number;
  phase: 'approach' | 'result' | 'done';
  lane: number;
  laneX: number;
  lives: number;
  streak: number;
  bestStreak: number;
  timer: number;
  lastOk: boolean | null;
  pickedLane: number;
  time: number;
  correct: number;
  passed: number;
  xp: number;
  slowCount: number;
  slowsLeft: number;
  peeksLeft: number;
  peeked: boolean;
  peekUntil: number;
}

/** Hình học phối cảnh: đường hẹp dần về chân trời, 3 làn đều nhau trên mỗi lát cắt ngang */
const geometry = (size: LoopSize) => {
  const cx = size.w / 2;
  const horizon = size.h * 0.2;
  const player = size.h * 0.8;
  const halfAt = (y: number) => {
    const k = (y - horizon) / (size.h - horizon);
    return size.w * 0.07 + (size.w * 0.46 - size.w * 0.07) * Math.max(0, Math.min(1.2, k));
  };
  const laneX = (laneF: number, y: number) => cx + ((laneF - (LANES - 1) / 2) * 2 * halfAt(y)) / LANES;
  const gateY = (p: number) => horizon + (player - horizon) * Math.pow(Math.max(0, Math.min(1.15, p)), 1.7);
  return { cx, horizon, player, halfAt, laneX, gateY };
};

/** Chạy đường đua: 3 làn, mỗi làn một đáp án; bấm ← → (hoặc chạm) để chọn làn có từ đúng với nghĩa. Tốc độ tăng dần. */
const LaneRunnerGame: React.FC<GameProps> = ({
  words,
  stats,
  paused = false,
  onStatsUpdate,
  onFinishRound,
  onExit,
}) => {
  const { t, locale, meaning } = useLocale();
  const { notice, notify } = useIslandNotice();
  const [gates] = useState(() => buildGates(words, stats, { max: 15 }));
  const [tracker] = useState(() => new RoundTracker());
  const [started, setStarted] = useState(false);

  const [hud, setHud] = useState({
    idx: 0,
    lives: LIVES,
    score: 0,
    combo: 0,
    streak: 0,
    bestStreak: 0,
    passed: 0,
    correct: 0,
    xp: 0,
    lane: 1,
    p: 0,
    feedback: null as null | 'ok' | 'bad',
    slowsLeft: MAX_SLOWS,
    peeksLeft: MAX_PEEKS,
    peekLane: null as number | null,
  });

  const [cardShake, setCardShake] = useState(false);
  const [flashLane, setFlashLane] = useState<{ lane: number; type: 'ok' | 'bad' } | null>(null);
  const [trailLane, setTrailLane] = useState<number | null>(null);
  const [deltaPop, setDeltaPop] = useState<number | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const distanceBarRef = useRef<HTMLDivElement | null>(null);

  const run = useRef<Run>({
    idx: 0,
    p: 0,
    phase: 'approach',
    lane: 1,
    laneX: 1,
    lives: LIVES,
    streak: 0,
    bestStreak: 0,
    timer: 0,
    lastOk: null,
    pickedLane: 1,
    time: 0,
    correct: 0,
    passed: 0,
    xp: 0,
    slowCount: 0,
    slowsLeft: MAX_SLOWS,
    peeksLeft: MAX_PEEKS,
    peeked: false,
    peekUntil: 0,
  });

  const pausedRef = useRef(paused);
  const onFinishRoundRef = useRef(onFinishRound);
  const onStatsUpdateRef = useRef(onStatsUpdate);
  const onExitRef = useRef(onExit);
  const notifyRef = useRef(notify);
  const tRef = useRef(t);
  const finishTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const finished = useRef(false);
  const timers = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());

  const safeTimeout = useCallback((fn: () => void, ms: number) => {
    const id = setTimeout(() => {
      timers.current.delete(id);
      fn();
    }, ms);
    timers.current.add(id);
    return id;
  }, []);

  useEffect(() => {
    pausedRef.current = paused;
    onFinishRoundRef.current = onFinishRound;
    onStatsUpdateRef.current = onStatsUpdate;
    onExitRef.current = onExit;
    notifyRef.current = notify;
    tRef.current = t;
  });

  useEffect(() => {
    const pending = timers.current;
    return () => {
      if (finishTimer.current) clearTimeout(finishTimer.current);
      pending.forEach(clearTimeout);
      pending.clear();
    };
  }, []);

  const finish = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    const isOver = run.current.lives <= 0;
    if (isOver) {
      notifyRef.current({
        kind: 'bad',
        title: tRef.current('Hết tim!'),
      });
    } else {
      notifyRef.current({
        kind: 'finish',
        title: tRef.current('Về đích!'),
        detail: tRef.current('Vượt qua mọi cổng!'),
      });
    }
    finishTimer.current = setTimeout(
      () =>
        onFinishRoundRef.current(
          tracker.result(performance.now(), {
            wordsLearned: run.current.correct,
            gameOver: isOver,
          })
        ),
      600
    );
  }, [tracker]);

  const setLane = useCallback(
    (lane: number) => {
      const r = run.current;
      if (!started || pausedRef.current || r.phase === 'done') return;
      const nextLane = clampLane(lane);
      if (nextLane === r.lane) return;
      const prevLane = r.lane;
      r.lane = nextLane;
      setTrailLane(prevLane);
      safeTimeout(() => setTrailLane(null), 350);
      haptic(10);
      setHud((h) => ({ ...h, lane: nextLane }));
    },
    [started, safeTimeout]
  );

  const move = useCallback(
    (dir: -1 | 1) => {
      if (pausedRef.current) return;
      setLane(moveLane(run.current.lane, dir));
    },
    [setLane]
  );

  const start = useCallback(() => {
    tracker.begin(performance.now());
    setStarted(true);
    notifyRef.current({
      kind: 'info',
      title: tRef.current('Chạy đường đua'),
      detail: tRef.current('Chọn làn có từ đúng với nghĩa'),
    });
  }, [tracker]);

  const slowGate = useCallback(() => {
    const r = run.current;
    if (!started || pausedRef.current || r.phase !== 'approach' || r.slowsLeft <= 0) return;
    r.slowCount += 1;
    r.slowsLeft -= 1;
    const left = r.slowsLeft;
    setHud((h) => ({ ...h, slowsLeft: left }));
    haptic(15);
    notifyRef.current({
      kind: 'info',
      title: tRef.current('Làm chậm cổng!'),
      detail: tRef.current('Thời gian cổng tăng thêm 40%'),
    });
  }, [started]);

  const peekLane = useCallback(() => {
    const r = run.current;
    if (!started || pausedRef.current || r.phase !== 'approach' || r.peeksLeft <= 0) return;
    const gate = gates[r.idx];
    if (!gate) return;
    r.peeked = true;
    r.peekUntil = r.time + PEEK_DURATION_MS / 1000;
    r.peeksLeft -= 1;
    const left = r.peeksLeft;
    setHud((h) => ({ ...h, peeksLeft: left, peekLane: gate.correctLane }));
    haptic(15);
    notifyRef.current({
      kind: 'info',
      title: tRef.current('Hé lộ làn đúng!'),
      detail: tRef.current('Sáng 1.5 giây · 50% điểm'),
    });
    safeTimeout(() => {
      setHud((h) => ({ ...h, peekLane: null }));
    }, PEEK_DURATION_MS);
  }, [started, gates, safeTimeout]);

  const update = useCallback(
    (dt: number) => {
      const r = run.current;
      if (!started || r.phase === 'done') return;
      r.time += dt;
      r.laneX += (r.lane - r.laneX) * Math.min(1, dt * 14);
      const gate = gates[r.idx];
      if (!gate) return;

      if (r.phase === 'approach') {
        const curTravelMs = slowedTravelMs(travelMs(r.idx), r.slowCount);
        r.p += dt / (curTravelMs / 1000);

        if (distanceBarRef.current) {
          const pct = Math.max(0, Math.min(100, (1 - r.p) * 100));
          distanceBarRef.current.style.width = `${pct}%`;
          distanceBarRef.current.parentElement?.setAttribute('aria-valuenow', String(Math.round(pct)));
        }

        if (r.p >= 1) {
          const ok = resolveGate(r.lane, gate);
          r.pickedLane = r.lane;
          r.lastOk = ok;
          r.phase = 'result';
          r.timer = RESULT_PAUSE;
          r.passed += 1;

          if (ok) {
            const baseScore = normalGateScore(tracker.combo);
            const points = gateScoreWithPeek(baseScore, r.peeked);
            const c = tracker.hit(points);
            r.streak += 1;
            r.bestStreak = Math.max(r.bestStreak, r.streak);
            r.correct += 1;
            const earnedXp = StorageService.getWordXp(c);
            r.xp += earnedXp;
            onStatsUpdateRef.current(StorageService.recordWordSuccess(gate.word.id, c));
            soundService.playVictorySound();
            haptic(20);

            setDeltaPop(points);
            setFlashLane({ lane: r.lane, type: 'ok' });
            safeTimeout(() => {
              setDeltaPop(null);
              setFlashLane(null);
            }, 800);

            notifyRef.current({
              kind: 'good',
              title: gate.word.word,
              detail: meaning(gate.word),
              delta: points,
            });

            if (r.streak === 3 || r.streak === 5 || r.streak === 8) {
              safeTimeout(() => {
                if (!finished.current) {
                  notifyRef.current({
                    kind: 'streak',
                    title: tRef.current('Chuỗi ×{n}!', { n: r.streak }),
                    detail: tRef.current('Giữ vững phong độ!'),
                  });
                }
              }, 700);
            }

            setHud((h) => ({
              ...h,
              score: tracker.score,
              combo: tracker.combo,
              streak: r.streak,
              bestStreak: r.bestStreak,
              passed: r.passed,
              correct: r.correct,
              xp: r.xp,
              feedback: 'ok',
            }));
          } else {
            tracker.miss(gate.word);
            r.streak = 0;
            r.lives -= 1;
            onStatsUpdateRef.current(StorageService.recordWordError(gate.word.id));
            soundService.playErrorSound();
            haptic(45);

            setCardShake(true);
            setFlashLane({ lane: r.lane, type: 'bad' });
            safeTimeout(() => {
              setCardShake(false);
              setFlashLane(null);
            }, 600);

            notifyRef.current({
              kind: 'life',
              title: tRef.current('Sai làn!'),
              detail: tRef.current('Đáp án: {w}', { w: gate.word.word }),
            });

            if (r.lives === 1) {
              safeTimeout(() => {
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
              score: tracker.score,
              combo: 0,
              streak: 0,
              lives: r.lives,
              passed: r.passed,
              feedback: 'bad',
            }));
          }
        }
      } else {
        r.timer -= dt;
        if (r.timer <= 0) {
          if (r.lives <= 0 || r.idx + 1 >= gates.length) {
            r.phase = 'done';
            finish();
            return;
          }
          r.idx += 1;
          r.p = 0;
          r.phase = 'approach';
          r.lastOk = null;
          r.slowCount = 0;
          r.peeked = false;
          r.peekUntil = 0;
          setHud((h) => ({
            ...h,
            idx: r.idx,
            feedback: null,
            peekLane: null,
          }));
        }
      }
    },
    [started, gates, tracker, finish, safeTimeout, meaning]
  );

  const draw = useCallback(
    (ctx: CanvasRenderingContext2D, size: LoopSize) => {
      const r = run.current;
      const { cx, horizon, player, halfAt, laneX, gateY } = geometry(size);

      // trời hoàng hôn
      const sky = ctx.createLinearGradient(0, 0, 0, horizon);
      sky.addColorStop(0, '#1a1260');
      sky.addColorStop(0.55, '#7b2f8f');
      sky.addColorStop(0.85, '#ff6f91');
      sky.addColorStop(1, '#ffc371');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, size.w, horizon + 2);

      // sao mờ phía trên
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      for (let i = 0; i < 26; i++) {
        ctx.fillRect((i * 173) % size.w, (i * 47) % (horizon * 0.6), 1.5, 1.5);
      }

      // mặt trời chạm chân trời, có quầng sáng
      const sunR = Math.max(26, size.h * 0.07);
      const sunG = ctx.createRadialGradient(cx, horizon, 2, cx, horizon, sunR * 3.2);
      sunG.addColorStop(0, 'rgba(255,240,170,1)');
      sunG.addColorStop(0.3, 'rgba(255,190,110,0.8)');
      sunG.addColorStop(1, 'rgba(255,120,90,0)');
      ctx.fillStyle = sunG;
      ctx.fillRect(cx - sunR * 3.4, horizon - sunR * 3.4, sunR * 6.8, sunR * 3.6);
      ctx.fillStyle = '#fff3b0';
      ctx.beginPath();
      ctx.arc(cx, horizon, sunR, Math.PI, 0);
      ctx.fill();

      // núi xa và dãy toà nhà
      ctx.fillStyle = 'rgba(70,40,120,0.85)';
      ctx.beginPath();
      ctx.moveTo(0, horizon);
      for (let i = 0; i <= 10; i++) {
        ctx.lineTo((size.w / 10) * i, horizon - (i % 2 === 0 ? size.h * 0.09 : size.h * 0.035));
      }
      ctx.lineTo(size.w, horizon);
      ctx.closePath();
      ctx.fill();
      for (let i = 0; i < 18; i++) {
        const bw = size.w * 0.028;
        const bh = size.h * (0.03 + ((i * 29) % 7) * 0.012);
        const side = i % 2 === 0 ? -1 : 1;
        const bx = cx + side * (halfAt(horizon) + size.w * (0.02 + Math.floor(i / 2) * 0.035));
        ctx.fillStyle = 'rgba(30,20,70,0.92)';
        ctx.fillRect(bx - bw / 2, horizon - bh, bw, bh);
        ctx.fillStyle = 'rgba(255,214,120,0.8)';
        for (let w = 0; w < 3; w++) ctx.fillRect(bx - bw / 2 + 3, horizon - bh + 4 + w * 8, 3, 3);
      }

      // đồng cỏ hai bên đường
      const grass = ctx.createLinearGradient(0, horizon, 0, size.h);
      grass.addColorStop(0, '#2c7a4f');
      grass.addColorStop(1, '#0f4a30');
      ctx.fillStyle = grass;
      ctx.fillRect(0, horizon, size.w, size.h - horizon);

      // cây ven đường chạy lùi theo phối cảnh
      const scroll = (r.time * 1.2) % 1;
      for (let k = 0; k < 9; k++) {
        const pp = ((k + scroll) / 9) ** 1.8;
        const ty = horizon + (size.h - horizon) * pp;
        const sc = 0.25 + pp * 1.3;
        for (const side of [-1, 1]) {
          const tx = cx + side * (halfAt(ty) + size.w * 0.05 + 18 * sc);
          ctx.fillStyle = '#4a2e14';
          ctx.fillRect(tx - 3 * sc, ty - 26 * sc, 6 * sc, 26 * sc);
          ctx.fillStyle = k % 2 === 0 ? '#1f9d55' : '#2fbf71';
          ctx.beginPath();
          ctx.arc(tx, ty - 38 * sc, 17 * sc, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.18)';
          ctx.beginPath();
          ctx.arc(tx - 5 * sc, ty - 43 * sc, 6 * sc, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // mặt đường nhựa
      ctx.beginPath();
      ctx.moveTo(cx - halfAt(horizon), horizon);
      ctx.lineTo(cx + halfAt(horizon), horizon);
      ctx.lineTo(cx + halfAt(size.h), size.h);
      ctx.lineTo(cx - halfAt(size.h), size.h);
      ctx.closePath();
      const road = ctx.createLinearGradient(0, horizon, 0, size.h);
      road.addColorStop(0, '#3a3f66');
      road.addColorStop(1, '#232846');
      ctx.fillStyle = road;
      ctx.fill();

      // lề đường sọc đỏ trắng chạy lùi
      for (let k = 0; k < 16; k++) {
        const a = ((k + scroll) / 16) ** 1.7;
        const b = ((k + 1 + scroll) / 16) ** 1.7;
        const y1 = horizon + (size.h - horizon) * a;
        const y2 = horizon + (size.h - horizon) * Math.min(1.02, b);
        ctx.fillStyle = k % 2 === 0 ? '#ff453a' : '#f5f5f7';
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(cx + side * halfAt(y1), y1);
          ctx.lineTo(cx + side * (halfAt(y1) + 7 * (0.3 + a * 1.4)), y1);
          ctx.lineTo(cx + side * (halfAt(y2) + 7 * (0.3 + b * 1.4)), y2);
          ctx.lineTo(cx + side * halfAt(y2), y2);
          ctx.closePath();
          ctx.fill();
        }
      }

      // vạch ngăn làn chuyển động
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 2.5;
      for (let i = 1; i < LANES; i++) {
        for (let k = 0; k < 14; k++) {
          const a = ((k + ((r.time * 1.2) % 1)) / 14) ** 1.7;
          const b = ((k + 0.5 + ((r.time * 1.2) % 1)) / 14) ** 1.7;
          const y1 = horizon + (size.h - horizon) * a;
          const y2 = horizon + (size.h - horizon) * Math.min(1, b);
          ctx.beginPath();
          ctx.moveTo(laneX(i - 0.5, y1), y1);
          ctx.lineTo(laneX(i - 0.5, y2), y2);
          ctx.stroke();
        }
      }

      // cổng đáp án: khung cổng 3D bắc ngang đường, mỗi làn một biển kính treo xuống
      const gate = gates[r.idx];
      if (gate && r.phase !== 'done') {
        const y = gateY(r.p);
        const s = 0.35 + 0.65 * Math.min(1, r.p);
        const halfW = halfAt(y);
        const laneW = ((2 * halfW) / LANES) * 0.92;
        const postH = 112 * s;

        // trụ hai bên và xà ngang
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.beginPath();
        ctx.ellipse(cx, y + 4 * s, halfW + 10 * s, 6 * s, 0, 0, Math.PI * 2);
        ctx.fill();
        for (const side of [-1, 1]) {
          const pg = ctx.createLinearGradient(cx + side * halfW - 8 * s, 0, cx + side * halfW + 8 * s, 0);
          pg.addColorStop(0, '#8b93b8');
          pg.addColorStop(0.5, '#e8ecff');
          pg.addColorStop(1, '#6a7299');
          ctx.fillStyle = pg;
          ctx.fillRect(cx + side * halfW - 7 * s, y - postH, 14 * s, postH);
        }
        const beam = ctx.createLinearGradient(0, y - postH - 8 * s, 0, y - postH + 8 * s);
        beam.addColorStop(0, '#f5f7ff');
        beam.addColorStop(1, '#7983ad');
        ctx.fillStyle = beam;
        ctx.beginPath();
        ctx.roundRect(cx - halfW - 12 * s, y - postH - 8 * s, 2 * halfW + 24 * s, 18 * s, 6 * s);
        ctx.fill();

        gate.options.forEach((opt, i) => {
          const x = laneX(i, y);
          const h = 50 * s;
          const top = y - postH + 12 * s;
          let fill = LANE_COLORS[i];
          if (r.phase === 'result') {
            if (i === gate.correctLane) fill = '#22c55e';
            else if (i === r.pickedLane && !r.lastOk) fill = '#ef4444';
            else fill = '#64748b';
          }
          // dây treo
          ctx.strokeStyle = 'rgba(230,235,255,0.8)';
          ctx.lineWidth = Math.max(1, 2 * s);
          ctx.beginPath();
          ctx.moveTo(x - laneW * 0.3, y - postH + 8 * s);
          ctx.lineTo(x - laneW * 0.3, top);
          ctx.moveTo(x + laneW * 0.3, y - postH + 8 * s);
          ctx.lineTo(x + laneW * 0.3, top);
          ctx.stroke();
          // biển kính
          ctx.save();
          ctx.shadowColor = fill;
          ctx.shadowBlur = 16 * s;
          ctx.fillStyle = 'rgba(250,252,255,0.96)';
          ctx.beginPath();
          ctx.roundRect(x - laneW / 2, top, laneW, h, 12 * s);
          ctx.fill();
          ctx.restore();
          ctx.fillStyle = fill;
          ctx.beginPath();
          ctx.roundRect(x - laneW / 2, top, laneW, 9 * s, [12 * s, 12 * s, 0, 0]);
          ctx.fill();
          ctx.fillStyle = '#12184a';
          ctx.font = `800 ${Math.max(10, 22 * s)}px Inter, system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(opt.word, x, top + 9 * s + (h - 9 * s) / 2 + 1, laneW * 0.9);
        });
      }

      // nhân vật chạy: mũ, ba lô, chân đung đưa
      const rx = laneX(r.laneX, player);
      const bob = Math.sin(r.time * 14) * 3;
      const swing = Math.sin(r.time * 14) * 9;
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.beginPath();
      ctx.ellipse(rx, player + 34, 26, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.translate(rx, player + bob);
      ctx.fillStyle = '#1e2a5a';
      ctx.fillRect(-11 + swing * 0.5, 22, 9, 16);
      ctx.fillRect(2 - swing * 0.5, 22, 9, 16);
      ctx.fillStyle = '#ff9f0a';
      ctx.beginPath();
      ctx.roundRect(-15, -10, 30, 36, 10);
      ctx.fill();
      ctx.fillStyle = '#c96a00';
      ctx.beginPath();
      ctx.roundRect(-20, -6, 9, 22, 4);
      ctx.fill();
      ctx.fillStyle = '#f3c9a0';
      ctx.beginPath();
      ctx.arc(0, -22, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2B5CFF';
      ctx.beginPath();
      ctx.arc(0, -25, 13, Math.PI, 0);
      ctx.fill();
      ctx.fillRect(-4, -26, 22, 5);
      ctx.fillStyle = '#0b1030';
      ctx.beginPath();
      ctx.arc(-4, -21, 2.2, 0, Math.PI * 2);
      ctx.arc(5, -21, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // vệt phản hồi
      if (r.phase === 'result' && r.lastOk !== null) {
        ctx.fillStyle = r.lastOk ? 'rgba(34,197,94,0.18)' : 'rgba(239,68,68,0.22)';
        ctx.fillRect(0, 0, size.w, size.h);
      }
    },
    [gates]
  );

  const sizeRef = useGameLoop(canvasRef, stageRef, { update, draw, paused });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (!started) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (gates.length) start();
        }
        return;
      }
      if (pausedRef.current) return;
      const key = e.key.toLowerCase();
      if (e.key === 'ArrowLeft' || key === 'a') {
        e.preventDefault();
        move(-1);
      } else if (e.key === 'ArrowRight' || key === 'd') {
        e.preventDefault();
        move(1);
      } else if (key === 's') {
        e.preventDefault();
        slowGate();
      } else if (key === 'h') {
        e.preventDefault();
        peekLane();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [started, gates.length, start, move, slowGate, peekLane]);

  // Chạm/nhấp: chọn làn gần vị trí con trỏ nhất
  const onPointerDown = (e: React.PointerEvent) => {
    if (!started || pausedRef.current) return;
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const g = geometry(sizeRef.current);
    const x = e.clientX - rect.left;
    let best = 0;
    for (let i = 0; i < LANES; i++) {
      if (Math.abs(g.laneX(i, g.player) - x) < Math.abs(g.laneX(best, g.player) - x)) {
        best = i;
      }
    }
    setLane(best);
  };

  const gate = gates[hud.idx];
  const canUseLifeline = started && !paused;

  const summary = useMemo(
    () =>
      summarizeRunner({
        passed: hud.passed,
        total: gates.length,
        correct: hud.correct,
        lives: hud.lives,
        streak: hud.streak,
        bestStreak: hud.bestStreak,
        xp: hud.xp,
        travelMs: travelMs(hud.idx),
      }),
    [hud.passed, gates.length, hud.correct, hud.lives, hud.streak, hud.bestStreak, hud.xp, hud.idx]
  );

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col px-3 py-3 sm:px-6 lg:h-screen lg:overflow-hidden select-none">
      {/* Hàng đầu: Nút Thoát, Dynamic Island ở giữa, bộ đếm Cổng i/n bên phải */}
      <div className="relative flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <button
          onClick={onExit}
          className="inline-flex h-9 items-center gap-1.5 rounded-full bg-surface px-3.5 text-sm font-semibold text-muted transition hover:text-ink active:scale-95 shadow-xs"
        >
          <X className="h-4 w-4" />
          {t('Thoát')}
        </button>

        <div className="max-sm:order-3 max-sm:flex max-sm:w-full max-sm:justify-center sm:absolute sm:left-1/2 sm:top-0 sm:-translate-x-1/2">
          <GameStatusIsland
            testIdPrefix="lr"
            ariaLabel={t('Trạng thái trò chơi')}
            left={<IslandLives lives={hud.lives} max={LIVES} />}
            center={
              <div className="flex items-center gap-1.5">
                <IslandChip>
                  {t('Cổng {i}/{n}', {
                    i: gates.length === 0 ? 0 : Math.min(gates.length, hud.idx + 1),
                    n: gates.length,
                  })}
                </IslandChip>
                {hud.streak >= 2 && <IslandStreak combo={hud.streak} />}
              </div>
            }
            score={hud.score}
            level={levelForLives(hud.lives)}
            progress={gates.length > 0 ? (hud.passed / gates.length) * 100 : 0}
            progressColor="#38bdf8"
            notice={notice}
          />
        </div>

        <div className="flex items-center gap-2 text-sm font-semibold tabular-nums text-ink">
          <span>
            {t('Cổng {i}/{n}', {
              i: gates.length === 0 ? 0 : Math.min(gates.length, hud.idx + 1),
              n: gates.length,
            })}
          </span>
        </div>
      </div>

      {/* Nội dung chính: Bento 2 cột (Trái: Sân chơi + Điều khiển, Phải: 6 widget) */}
      <div className="mt-3 lg:mt-10 flex flex-col lg:flex-row gap-3 sm:gap-4 min-h-0 flex-1 overflow-hidden">
        {/* Cột trái: Khung chơi chính bo tròn 36px */}
        <div
          className={`relative flex-1 min-h-[440px] lg:min-h-0 flex flex-col rounded-[36px] bg-[#0b1030] overflow-hidden shadow-card border border-white/10 ${
            cardShake ? 'fc-shake' : ''
          }`}
        >
          {/* Vùng canvas */}
          <div ref={stageRef} className="relative min-h-0 flex-1 overflow-hidden" onPointerDown={onPointerDown}>
            <canvas ref={canvasRef} className="absolute inset-0 h-full w-full touch-none" />

            {/* Lớp vignette đỏ nhịp thở khi còn 1 tim */}
            {hud.lives === 1 && (
              <div aria-hidden="true" className="lr-vignette-warn absolute inset-0 z-10" />
            )}

            {/* Floating delta chip (+100) */}
            {deltaPop && (
              <div
                className="lr-delta-chip"
                style={{
                  left: `${hud.lane * 33.33 + 16.66}%`,
                  bottom: '30%',
                }}
              >
                +{deltaPop}
              </div>
            )}

            {/* Thanh khoảng cách cổng sắp tới */}
            {started && (
              <div
                role="progressbar"
                aria-label={t('Khoảng cách cổng')}
                aria-valuenow={Math.round((1 - hud.p) * 100)}
                aria-valuemin={0}
                aria-valuemax={100}
                className="absolute top-2 inset-x-8 h-1.5 rounded-full bg-white/15 overflow-hidden z-10"
              >
                <div
                  ref={distanceBarRef}
                  className="h-full rounded-full bg-[#38bdf8] transition-all duration-75"
                  style={{ width: `${Math.max(0, Math.min(100, (1 - hud.p) * 100))}%` }}
                />
              </div>
            )}

            {/* Lớp phủ 3 làn trong suốt bấm/chạm được */}
            <div className="absolute inset-0 flex z-10 pointer-events-auto">
              {Array.from({ length: LANES }, (_, i) => {
                const isSelected = hud.lane === i;
                const isPeeked = hud.peekLane === i;
                const isFlashOk = flashLane?.lane === i && flashLane.type === 'ok';
                const isFlashBad = flashLane?.lane === i && flashLane.type === 'bad';
                const isTrailed = trailLane === i;

                let laneClass = 'relative flex-1 cursor-pointer transition-colors';
                if (isFlashOk) laneClass += ' lr-flash-ok';
                else if (isFlashBad) laneClass += ' lr-flash-bad';
                else if (isPeeked) laneClass += ' lr-lane-peek';
                else if (isSelected) laneClass += ' lr-lane-active';
                else if (isTrailed) laneClass += ' lr-lane-trail';

                return (
                  <div
                    key={i}
                    data-testid={`lr-lane-${i}`}
                    role="button"
                    tabIndex={0}
                    aria-label={t('Làn {n}', { n: i + 1 })}
                    onClick={() => setLane(i)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setLane(i);
                      }
                    }}
                    className={laneClass}
                  />
                );
              })}
            </div>

            {/* Đề bài: Thẻ câu hỏi nổi trên đỉnh */}
            {started && gate && (
              <div className="pointer-events-none absolute inset-x-0 top-6 z-20 flex justify-center px-4">
                <div
                  className="max-w-md w-full rounded-2xl border border-white/20 bg-[#0b1030]/85 px-4 py-2 text-center backdrop-blur shadow-lg text-white"
                  aria-live="polite"
                >
                  <p className="text-[10px] font-bold uppercase tracking-wider text-white/60">
                    {t('Cổng {i}/{n}', { i: hud.idx + 1, n: gates.length })} · {t('Chọn làn có từ đúng với nghĩa')}
                  </p>
                  <p
                    className="mt-0.5 text-base sm:text-lg font-bold leading-snug"
                    style={{ color: 'var(--meaning, #FFD60A)' }}
                  >
                    {meaning(gate.word)}
                  </p>
                </div>
              </div>
            )}

            {/* Nút điều khiển Sang trái, Sang phải và Nút trợ giúp ở dưới đáy canvas */}
            {started && (
              <div className="absolute inset-x-0 bottom-3 z-20 flex flex-col items-center gap-2 px-3 pointer-events-auto">
                {/* Hàng nút trợ giúp (Làm chậm & Hé lộ) */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    data-testid="lr-btn-slow"
                    onClick={slowGate}
                    disabled={!canUseLifeline || hud.slowsLeft <= 0}
                    aria-label={t('Làm chậm (S)')}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 text-xs font-bold text-white backdrop-blur transition hover:bg-white/20 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Clock className="h-3.5 w-3.5 text-[#38bdf8]" />
                    <span>{t('Làm chậm ({n})', { n: hud.slowsLeft })}</span>
                    <kbd className="ml-0.5 rounded bg-white/20 px-1 py-0.2 text-[10px] font-mono">S</kbd>
                  </button>

                  <button
                    type="button"
                    data-testid="lr-btn-peek"
                    onClick={peekLane}
                    disabled={!canUseLifeline || hud.peeksLeft <= 0}
                    aria-label={t('Hé lộ (H)')}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 text-xs font-bold text-white backdrop-blur transition hover:bg-white/20 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Eye className="h-3.5 w-3.5 text-[#fbbf24]" />
                    <span>{t('Hé lộ ({n})', { n: hud.peeksLeft })}</span>
                    <kbd className="ml-0.5 rounded bg-white/20 px-1 py-0.2 text-[10px] font-mono">H</kbd>
                  </button>
                </div>

                {/* Hàng nút đổi làn ← → */}
                <div className="flex items-center justify-center gap-4">
                  <button
                    type="button"
                    onClick={() => move(-1)}
                    aria-label={t('Sang trái')}
                    className="flex h-11 w-16 items-center justify-center rounded-2xl border border-white/20 bg-white/10 text-white backdrop-blur transition hover:bg-white/20 active:scale-95"
                  >
                    <ChevronLeft className="h-6 w-6" />
                  </button>
                  <button
                    type="button"
                    onClick={() => move(1)}
                    aria-label={t('Sang phải')}
                    className="flex h-11 w-16 items-center justify-center rounded-2xl border border-white/20 bg-white/10 text-white backdrop-blur transition hover:bg-white/20 active:scale-95"
                  >
                    <ChevronRight className="h-6 w-6" />
                  </button>
                </div>
              </div>
            )}

            {/* Màn hình Bắt đầu khi !started */}
            {!started && (
              <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-4 bg-[#0b1030]/80 p-6 text-center text-white backdrop-blur-sm">
                <h2 className="text-3xl font-extrabold">{t('Chạy đường đua')}</h2>
                {gates.length === 0 ? (
                  <p className="text-white/70">{t('Cần ít nhất 2 từ để chơi trò này.')}</p>
                ) : (
                  <>
                    <p className="max-w-sm text-sm text-white/80">
                      {t(
                        'Mỗi cổng có 3 từ ở 3 làn. Bấm ← → (hoặc chạm vào làn) để chạy vào làn có từ đúng với nghĩa trước khi cổng tới. Càng về sau càng nhanh.'
                      )}
                    </p>
                    <button
                      type="button"
                      data-testid="lr-btn-start"
                      onClick={start}
                      className="h-12 rounded-full bg-[#ffc817] px-8 text-sm font-bold text-[#262c57] hover:brightness-105 active:scale-95 shadow-lg"
                    >
                      {t('Bắt đầu')} (Enter)
                    </button>
                  </>
                )}
              </div>
            )}

            {/* Màn hình Tạm dừng */}
            {paused && (
              <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/60 p-4 text-white backdrop-blur-xs">
                <div className="flex flex-col items-center gap-4 rounded-[28px] border border-line bg-surface p-6 shadow-card text-ink">
                  <h3 className="text-xl font-extrabold text-ink">{t('Tạm dừng')}</h3>
                  <p className="text-xs text-muted">{t('Trò chơi đang tạm dừng')}</p>
                  <button
                    type="button"
                    onClick={onExit}
                    className="flex h-10 items-center gap-1.5 rounded-full bg-soft px-5 text-sm font-semibold text-ink hover:bg-line"
                  >
                    <X className="h-4 w-4" />
                    {t('Thoát')}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Cột phải: Đúng 6 widget thông số Bento */}
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:w-72 xl:w-80 shrink-0 auto-rows-min">
          {/* 1. lr-stat-gates */}
          <section
            data-testid="lr-stat-gates"
            className="widget flex flex-col justify-between rounded-[26px] bg-surface p-4 shadow-card"
          >
            <WidgetLabel>{t('Cổng đã qua')}</WidgetLabel>
            <div className="my-1">
              <span className="widget-num text-2xl font-extrabold tabular-nums text-ink">
                {hud.passed} / {gates.length}
              </span>
            </div>
            <p className="text-[11px] font-semibold text-muted">
              {t('Còn {n} cổng', { n: Math.max(0, gates.length - hud.passed) })}
            </p>
          </section>

          {/* 2. lr-stat-lives */}
          <section
            data-testid="lr-stat-lives"
            className="widget flex flex-col justify-between rounded-[26px] bg-surface p-4 shadow-card"
          >
            <WidgetLabel>{t('Mạng')}</WidgetLabel>
            <div className="my-1 flex items-baseline justify-between">
              <span className="widget-num text-3xl font-extrabold tabular-nums text-ink">{hud.lives}</span>
              <div className="flex items-center gap-1">
                {Array.from({ length: LIVES }, (_, i) => (
                  <Heart
                    key={i}
                    className={`h-4 w-4 ${i < hud.lives ? 'fill-bad text-bad' : 'text-muted/30'}`}
                  />
                ))}
              </div>
            </div>
            <p className="text-[11px] font-semibold text-muted">
              {t('{n} tim', { n: hud.lives })}
            </p>
          </section>

          {/* 3. lr-stat-accuracy */}
          <section
            data-testid="lr-stat-accuracy"
            className="widget flex flex-col items-center justify-center rounded-[26px] bg-surface p-4 text-center shadow-card"
          >
            <WidgetLabel>{t('Chính xác')}</WidgetLabel>
            <span className="sr-only">{summary.accuracy}%</span>
            <div className="mt-2 flex items-center gap-2" aria-hidden="true">
              <Ring value={summary.accuracy / 100} size={54} stroke={6} color="var(--ok)">
                <span className="widget-num text-xs font-bold text-ink">{summary.accuracy}%</span>
              </Ring>
              <span className="text-xs font-semibold tabular-nums text-muted">
                {hud.correct}/{hud.passed}
              </span>
            </div>
          </section>

          {/* 4. lr-stat-streak */}
          <section
            data-testid="lr-stat-streak"
            className={`widget flex flex-col justify-between rounded-[26px] p-4 shadow-card transition-colors ${
              hud.streak >= 3 ? 'bg-[#FFD60A] text-[#1C1400]' : 'bg-surface text-ink'
            }`}
          >
            <div className="flex items-center justify-between">
              <WidgetLabel className={hud.streak >= 3 ? '!text-[#1C1400]/70' : ''}>{t('Chuỗi')}</WidgetLabel>
              <Flame className={`h-4 w-4 ${hud.streak >= 3 ? 'text-[#1C1400]' : 'text-amber-500'}`} />
            </div>
            <div className="my-1">
              <span className="widget-num text-3xl font-extrabold tabular-nums">{hud.streak}</span>
            </div>
            <p className="text-[11px] font-semibold opacity-75 tabular-nums">
              {t('Tốt nhất ×{n}', { n: hud.bestStreak })}
            </p>
          </section>

          {/* 5. lr-stat-xp */}
          <section
            data-testid="lr-stat-xp"
            className="widget flex flex-col justify-between rounded-[26px] bg-surface p-4 shadow-card"
          >
            <WidgetLabel>{t('XP')}</WidgetLabel>
            <div className="my-1">
              <span className="widget-num text-2xl font-extrabold tabular-nums text-brand">
                +{formatInt(hud.xp, locale)}
              </span>
            </div>
            <p className="text-[11px] font-semibold text-muted">{t('Điểm XP')}</p>
          </section>

          {/* 6. lr-stat-speed */}
          <section
            data-testid="lr-stat-speed"
            className="widget flex flex-col justify-between rounded-[26px] bg-surface p-4 shadow-card"
          >
            <WidgetLabel>{t('Tốc độ')}</WidgetLabel>
            <div className="my-1">
              <span className="widget-num text-2xl font-extrabold tabular-nums text-ink">
                {summary.speed}s
              </span>
            </div>
            <p className="text-[11px] font-semibold text-muted">{t('giây/cổng')}</p>
          </section>
        </div>
      </div>
    </main>
  );
};

export default LaneRunnerGame;
