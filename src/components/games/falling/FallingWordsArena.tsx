'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './falling.css';
import { VocabWord, UserStats, RoundResult } from '@/types/vocab';
import { soundService } from '@/services/soundService';
import { StorageService } from '@/services/storageService';
import { useLocale } from '@/i18n/LocaleProvider';
import { isImeKey } from '@/lib/core/ime';
import { useImeWarning } from '@/hooks/useImeWarning';
import {
  GameStatusIsland,
  IslandChip,
  IslandLives,
  IslandStreak,
} from '@/components/island/GameStatusIsland';
import { useIslandNotice } from '@/hooks/useIslandNotice';
import {
  accuracyPct,
  comboMilestone,
  killDelta,
  livesLevel,
  pickAudioFocus,
  shouldRepeatAudio,
  wpm,
} from '@/lib/games/falling';
import {
  X,
  Pause,
  Play,
  Keyboard,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  Delete,
  Headphones,
} from 'lucide-react';
import {
  CartoonBackdrop,
  CountdownOverlay,
  GameLobby,
  PauseOverlay,
  useAutoPauseOnBlur,
} from '@/components/gamekit';
import { useGraphicsQuality } from '@/lib/core/graphicsQuality';

interface FallingWordsArenaProps {
  words: VocabWord[];
  stats: UserStats;
  /** true khi có modal đang mở: tự tạm dừng */
  paused?: boolean;
  onStatsUpdate: (stats: UserStats) => void;
  onFinishRound: (result: RoundResult) => void;
  onExit: () => void;
  /** Sinh tồn vô tận: từ không bao giờ hết, tốc độ tăng dần */
  endless?: boolean;
  /** Nghe rồi bắn: không hiện chữ, chỉ phát âm (Tab để nghe lại) */
  listen?: boolean;
  /** Hiện Sảnh + Đếm ngược 3-2-1 trước khi vào trận (mặc định bật trên trình duyệt thật) */
  showLobby?: boolean;
}

const MOC_SIZE = 5; // số từ mỗi mốc
const MAX_LIVES = 3;
const FONT = '700 22px Inter, system-ui, sans-serif';
const PILL_COLORS = ['#38bdf8', '#a78bfa', '#f472b6', '#fbbf24', '#34d399', '#fb7185'];

interface Falling {
  uid: number;
  word: VocabWord;
  text: string;
  x: number;
  y: number;
  w: number;
  h: number;
  speed: number;
  typed: number;
  color: string;
  shake: number;
  errored: boolean;
}
interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: string;
  size: number;
}
interface Bolt {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  t: number;
  color: string;
}
interface FloatText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  max: number;
  size: number;
}
interface Star {
  x: number;
  y: number;
  r: number;
  p: number;
}

interface Game {
  falling: Falling[];
  queue: VocabWord[];
  total: number;
  resolved: number;
  killed: number;
  lives: number;
  score: number;
  combo: number;
  maxCombo: number;
  xp: number;
  keys: number;
  correct: number;
  lockUid: number | null;
  spawnIn: number;
  uid: number;
  missed: VocabWord[];
  particles: Particle[];
  bolts: Bolt[];
  texts: FloatText[];
  over: boolean;
  finished: boolean;
  time: number;
  shake: number;
  aim: number;
  recoil: number;
  stars: Star[];
}

const shuffle = <T,>(arr: T[]): T[] => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

const lineY = (h: number) => h - 84;

/** Linh vật Bốp 3D-Pixel Voxel Robot - đổi nét mặt theo tình huống */
const Mascot: React.FC<{ mood: 'idle' | 'happy' | 'sad' }> = ({ mood }) => (
  <svg viewBox="0 0 80 92" className="h-24 w-20 drop-shadow-[0_4px_0_rgba(15,23,42,0.55)]" aria-hidden="true" shapeRendering="crispEdges">
    {/* Ăng-ten pixel */}
    <rect x="37" y="10" width="6" height="10" fill="#0f172a" />
    <rect x="38" y="11" width="4" height="9" fill="#fbbf24" />
    {/* Đèn đỉnh ăng-ten khối vuông */}
    <rect x="33" y="2" width="14" height="10" fill="#0f172a" />
    <rect x="35" y="4" width="10" height="6" fill={mood === 'sad' ? '#fb7185' : '#fbbf24'} />
    <rect x="36" y="5" width="4" height="2" fill="#ffffff" opacity="0.7" />

    {/* Tai voxel hai bên */}
    <rect x="6" y="34" width="8" height="16" fill="#0f172a" />
    <rect x="8" y="36" width="4" height="12" fill="#fbbf24" />
    <rect x="66" y="34" width="8" height="16" fill="#0f172a" />
    <rect x="68" y="36" width="4" height="12" fill="#fbbf24" />

    {/* Đầu robot khối vuông 3D-pixel */}
    <rect x="12" y="20" width="56" height="44" fill="#0f172a" />
    <rect x="15" y="23" width="50" height="38" fill="#38bdf8" />
    {/* Viền sáng trên & bóng dưới */}
    <rect x="15" y="23" width="50" height="4" fill="#7dd3fc" />
    <rect x="15" y="57" width="50" height="4" fill="#0284c7" />

    {/* Màn hình mặt kính tối */}
    <rect x="20" y="29" width="40" height="26" fill="#0b1030" />
    <rect x="22" y="31" width="36" height="2" fill="#1e293b" />

    {mood === 'happy' ? (
      <>
        {/* Mắt cười pixel ^ ^ */}
        <rect x="26" y="40" width="3" height="3" fill="#4ade80" />
        <rect x="29" y="37" width="4" height="3" fill="#4ade80" />
        <rect x="33" y="40" width="3" height="3" fill="#4ade80" />
        <rect x="44" y="40" width="3" height="3" fill="#4ade80" />
        <rect x="47" y="37" width="4" height="3" fill="#4ade80" />
        <rect x="51" y="40" width="3" height="3" fill="#4ade80" />
      </>
    ) : mood === 'sad' ? (
      <>
        {/* Mắt buồn pixel */}
        <rect x="27" y="37" width="4" height="3" fill="#fb7185" />
        <rect x="31" y="40" width="4" height="3" fill="#fb7185" />
        <rect x="49" y="37" width="4" height="3" fill="#fb7185" />
        <rect x="45" y="40" width="4" height="3" fill="#fb7185" />
      </>
    ) : (
      <>
        {/* Mắt vuông cyan phát sáng */}
        <rect x="27" y="36" width="8" height="8" fill="#38bdf8" />
        <rect x="28" y="37" width="3" height="3" fill="#e0f2fe" />
        <rect x="45" y="36" width="8" height="8" fill="#38bdf8" />
        <rect x="46" y="37" width="3" height="3" fill="#e0f2fe" />
      </>
    )}

    {/* Miệng LED pixel */}
    {mood === 'sad' ? (
      <>
        <rect x="33" y="50" width="3" height="2" fill="#fb7185" />
        <rect x="36" y="48" width="8" height="2" fill="#fb7185" />
        <rect x="44" y="50" width="3" height="2" fill="#fb7185" />
      </>
    ) : (
      <>
        <rect x="33" y="47" width="3" height="2" fill={mood === 'happy' ? '#4ade80' : '#7dd3fc'} />
        <rect x="36" y="49" width="8" height="2" fill={mood === 'happy' ? '#4ade80' : '#7dd3fc'} />
        <rect x="44" y="47" width="3" height="2" fill={mood === 'happy' ? '#4ade80' : '#7dd3fc'} />
      </>
    )}

    {/* Thân robot voxel */}
    <rect x="20" y="64" width="40" height="22" fill="#0f172a" />
    <rect x="23" y="67" width="34" height="16" fill="#334155" />
    <rect x="23" y="67" width="34" height="3" fill="#475569" />
    {/* Lõi năng lượng vàng giữa ngực */}
    <rect x="35" y="71" width="10" height="8" fill="#0f172a" />
    <rect x="37" y="73" width="6" height="4" fill="#fbbf24" />
    {/* Khe tản nhiệt hai bên */}
    <rect x="26" y="73" width="5" height="2" fill="#94a3b8" />
    <rect x="26" y="77" width="5" height="2" fill="#94a3b8" />
    <rect x="49" y="73" width="5" height="2" fill="#94a3b8" />
    <rect x="49" y="77" width="5" height="2" fill="#94a3b8" />
  </svg>
);

const KEY_ROWS = [
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm'],
];

export const FallingWordsArena: React.FC<FallingWordsArenaProps> = ({
  words,
  stats,
  paused = false,
  onStatsUpdate,
  onFinishRound,
  onExit,
  endless = false,
  listen = false,
  showLobby,
}) => {
  const { t, meaning } = useLocale();
  const { imeWarning, reportIme } = useImeWarning();
  const { notice, notify } = useIslandNotice();
  const graphics = useGraphicsQuality(stats.graphicsQuality, stats.reduceMotion);
  const graphicsRef = useRef(graphics);
  const defaultLobby =
    showLobby ?? (typeof navigator !== 'undefined' && !/jsdom/i.test(navigator.userAgent));
  const [phase, setPhase] = useState<'lobby' | 'countdown' | 'playing'>(
    defaultLobby ? 'lobby' : 'playing'
  );
  const [difficulty, setDifficulty] = useState<'easy' | 'normal' | 'hard'>('normal');
  const speedMultRef = useRef(1);
  const [runSeed, setRunSeed] = useState(0);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const gameRef = useRef<Game | null>(null);
  const sizeRef = useRef({ w: 800, h: 600 });
  const pausedRef = useRef(paused);
  const onFinishRef = useRef(onFinishRound);
  const onStatsRef = useRef(onStatsUpdate);
  const moodTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const finishTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reducedRef = useRef(false);
  const lastSpokenUidRef = useRef<number | null>(null);
  const lastSpokenAtRef = useRef<number>(0);
  const repeatTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const listenRef = useRef(listen);

  const totalMoc = endless ? 9999 : Math.max(1, Math.ceil(words.length / MOC_SIZE));
  const label = useMemo(() => {
    const names = new Set(words.map((w) => w.topicName));
    if (endless) return t('Sinh tồn vô tận');
    if (listen) return t('Nghe rồi bắn');
    return names.size === 1 ? [...names][0] : t('Ôn tập tổng hợp');
  }, [words, endless, listen, t]);

  const [hud, setHud] = useState({
    score: 0,
    lives: MAX_LIVES,
    combo: 0,
    moc: 1,
    killed: 0,
    maxCombo: 0,
    keys: 0,
    correct: 0,
    time: 0,
  });
  const [userPaused, setUserPaused] = useState(false);
  const [showKeyboard, setShowKeyboard] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
  );
  const [mood, setMood] = useState<'idle' | 'happy' | 'sad'>('idle');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [soundOn, setSoundOn] = useState(stats.soundEnabled);
  const [damageFlash, setDamageFlash] = useState(false);
  const [comboFlash, setComboFlash] = useState(false);

  const haptic = useCallback((ms: number) => {
    try {
      if (reducedRef.current) return;
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(ms);
      }
    } catch {
      // bỏ qua
    }
  }, []);

  useEffect(() => {
    pausedRef.current = userPaused || paused || phase !== 'playing';
    onFinishRef.current = onFinishRound;
    onStatsRef.current = onStatsUpdate;
    listenRef.current = listen;
    graphicsRef.current = graphics;
    speedMultRef.current = difficulty === 'easy' ? 0.8 : difficulty === 'hard' ? 1.25 : 1;
  });

  const handleAutoPause = useCallback(() => {
    setUserPaused(true);
  }, []);
  useAutoPauseOnBlur(phase === 'playing' && !paused && !userPaused, handleAutoPause);

  const handleRestart = useCallback(() => {
    setUserPaused(false);
    setRunSeed((s) => s + 1);
    setPhase('countdown');
  }, []);

  const handleCountdownDone = useCallback(() => {
    setPhase('playing');
  }, []);

  const syncHud = useCallback(() => {
    const g = gameRef.current;
    if (!g) return;
    setHud({
      score: g.score,
      lives: g.lives,
      combo: g.combo,
      moc: Math.min(totalMoc, Math.floor(g.resolved / MOC_SIZE) + 1),
      killed: g.killed,
      maxCombo: g.maxCombo,
      keys: g.keys,
      correct: g.correct,
      time: g.time,
    });
  }, [totalMoc]);

  // Cập nhật HUD định kỳ 1s để cập nhật WPM theo thời gian trôi qua
  useEffect(() => {
    const timer = setInterval(() => {
      if (pausedRef.current || !gameRef.current || gameRef.current.over) return;
      syncHud();
    }, 1000);
    return () => clearInterval(timer);
  }, [syncHud]);

  const flashMood = useCallback((m: 'happy' | 'sad') => {
    setMood(m);
    if (moodTimer.current) clearTimeout(moodTimer.current);
    moodTimer.current = setTimeout(() => setMood('idle'), 900);
  }, []);

  const burst = (g: Game, x: number, y: number, color: string, count: number) => {
    const scale = graphicsRef.current.particleScale;
    const n = reducedRef.current || scale <= 0 ? 0 : Math.max(1, Math.round(count * scale));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 60 + Math.random() * 220;
      g.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 60,
        life: 0.6 + Math.random() * 0.5,
        max: 1.1,
        color,
        size: 2 + Math.random() * 3,
      });
    }
  };

  const finish = useCallback(
    (gameOver: boolean) => {
      const g = gameRef.current;
      if (!g || g.finished) return;
      g.finished = true;
      g.over = true;
      if (repeatTimerRef.current) {
        clearInterval(repeatTimerRef.current);
        repeatTimerRef.current = null;
      }
      if (typeof window !== 'undefined') {
        window.speechSynthesis?.cancel();
      }

      if (gameOver) {
        notify({ kind: 'bad', title: t('Hết mạng!') });
      } else {
        notify({ kind: 'finish', title: t('Chiến thắng!') });
      }

      const result: RoundResult = {
        wordsLearned: g.killed,
        totalXp: g.xp,
        highestCombo: g.maxCombo,
        accuracy: g.keys > 0 ? Math.round((g.correct / g.keys) * 100) : 100,
        gameOver,
        missedWords: g.missed,
        score: g.score,
        keys: g.keys,
        correctKeys: g.correct,
        durationMs: Math.round(g.time * 1000),
        endless,
      };
      finishTimer.current = setTimeout(() => onFinishRef.current(result), gameOver ? 1000 : 600);
    },
    [endless, notify, t]
  );

  const miss = useCallback(
    (g: Game, f: Falling) => {
      const { w, h } = sizeRef.current;
      g.falling = g.falling.filter((x) => x.uid !== f.uid);
      if (g.lockUid === f.uid) g.lockUid = null;
      g.lives -= 1;
      g.combo = 0;
      g.resolved += 1;
      g.shake = 0.45;
      if (!g.missed.some((m) => m.id === f.word.id)) g.missed.push(f.word);
      burst(g, f.x, lineY(h), '#fb7185', 30);
      g.texts.push({ x: Math.min(w - 60, Math.max(60, f.x)), y: lineY(h) - 20, text: meaning(f.word), color: '#fecdd3', life: 1.8, max: 1.8, size: 17 });
      soundService.playErrorSound();
      onStatsRef.current(StorageService.recordWordError(f.word.id));
      flashMood('sad');

      if (listen) {
        const nextTarget = pickAudioFocus(g.falling);
        if (nextTarget) {
          lastSpokenUidRef.current = nextTarget.uid;
          lastSpokenAtRef.current = Date.now();
          soundService.speakWord(nextTarget.word.word);
        } else {
          lastSpokenUidRef.current = null;
        }
      }

      // Sự kiện Dynamic Island mất mạng
      notify({
        kind: 'life',
        title: t('Chạm vạch!'),
        detail: t('Còn {n} mạng', { n: g.lives }),
      });

      // Haptic nhẹ khi mất mạng (45 ms)
      haptic(45);

      // Nháy đỏ ngắn (200 ms)
      if (!reducedRef.current) {
        setDamageFlash(true);
        setTimeout(() => setDamageFlash(false), 200);
      }

      // Còn đúng 1 mạng → thêm sự kiện warn ngay sau
      if (g.lives === 1) {
        setTimeout(() => {
          if (!gameRef.current?.over && gameRef.current?.lives === 1) {
            notify({
              kind: 'warn',
              title: t('Còn 1 mạng!'),
            });
          }
        }, 800);
      }

      syncHud();
      if (g.lives <= 0) finish(true);
    },
    [finish, flashMood, syncHud, meaning, notify, t, haptic, listen]
  );

  const kill = useCallback(
    (g: Game, f: Falling) => {
      const { w } = sizeRef.current;
      const prevScore = g.score;
      const prevMaxCombo = g.maxCombo;

      g.falling = g.falling.filter((x) => x.uid !== f.uid);
      g.lockUid = null;
      g.combo += 1;
      g.maxCombo = Math.max(g.maxCombo, g.combo);
      g.killed += 1;
      g.resolved += 1;
      g.score += 10 * f.text.length + 5 * Math.min(g.combo, 10);
      const xpEarned = StorageService.getWordXp(g.combo);
      g.xp += xpEarned;
      onStatsRef.current(StorageService.recordWordSuccess(f.word.id, g.combo));

      const delta = killDelta(prevScore, g.score);

      burst(g, f.x, f.y, f.color, 26);
      g.texts.push({
        x: Math.min(w - 70, Math.max(70, f.x)),
        y: f.y,
        text: meaning(f.word),
        color: '#fde68a',
        life: 1.7,
        max: 1.7,
        size: 19,
      });
      g.texts.push({
        x: Math.min(w - 60, Math.max(60, f.x + 28)),
        y: f.y - 22,
        text: `+${xpEarned} XP`,
        color: '#4ade80',
        life: 1.15,
        max: 1.15,
        size: 14,
      });
      if (g.combo >= 3) {
        g.texts.push({ x: f.x, y: f.y - 42, text: `COMBO x${g.combo}`, color: '#7dd3fc', life: 1.1, max: 1.1, size: 15 });
      }
      soundService.playVictorySound();
      if (!listen) {
        soundService.speakWord(f.word.word);
      } else {
        const nextTarget = pickAudioFocus(g.falling);
        if (nextTarget) {
          lastSpokenUidRef.current = nextTarget.uid;
          lastSpokenAtRef.current = Date.now();
          soundService.speakWord(nextTarget.word.word);
        } else {
          lastSpokenUidRef.current = null;
        }
      }
      flashMood('happy');

      // Sự kiện Dynamic Island hạ từ
      notify({
        kind: 'good',
        title: f.word.word,
        detail: meaning(f.word),
        delta,
      });

      // Combo milestone chạm ngưỡng
      if (comboMilestone(g.combo)) {
        setTimeout(() => {
          if (!gameRef.current?.over) {
            notify({
              kind: 'streak',
              title: t('Combo ×{n}!', { n: g.combo }),
            });
          }
        }, 600);
      }

      // Haptic nhẹ khi hạ từ (8 ms)
      haptic(8);

      // Nháy sáng chip Combo tốt nhất khi phá kỷ lục
      if (g.combo > prevMaxCombo) {
        setComboFlash(true);
        setTimeout(() => setComboFlash(false), 700);
      }

      if (g.resolved % MOC_SIZE === 0 && g.resolved < g.total) {
        const moc = Math.floor(g.resolved / MOC_SIZE) + 1;
        g.texts.push({ x: w / 2, y: 130, text: t('Mốc {n}', { n: moc }), color: '#ffffff', life: 1.6, max: 1.6, size: 34 });
        soundService.playFeverSound();
        setTimeout(() => {
          if (!gameRef.current?.over) {
            notify({
              kind: 'info',
              title: t('Mốc {n}!', { n: moc }),
            });
          }
        }, comboMilestone(g.combo) ? 1200 : 700);
      }
      syncHud();
    },
    [flashMood, syncHud, t, meaning, notify, haptic, listen]
  );

  // Khởi tạo ván chơi
  useEffect(() => {
    reducedRef.current =
      document.documentElement.dataset.reduceMotion === 'true' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const priority = new Set([...stats.mistypedWordIds, ...StorageService.getDueWordIds(stats)]);
    const hard = shuffle(words.filter((w) => priority.has(w.id)));
    const rest = shuffle(words.filter((w) => !priority.has(w.id)));
    gameRef.current = {
      falling: [],
      queue: [...hard, ...rest], // ưu tiên từ đến hạn ôn và từ hay sai
      total: endless ? Infinity : words.length,
      resolved: 0,
      killed: 0,
      lives: MAX_LIVES,
      score: 0,
      combo: 0,
      maxCombo: 0,
      xp: 0,
      keys: 0,
      correct: 0,
      lockUid: null,
      spawnIn: 0.6,
      uid: 1,
      missed: [],
      particles: [],
      bolts: [],
      texts: [],
      over: false,
      finished: false,
      time: 0,
      shake: 0,
      aim: 0,
      recoil: 0,
      stars: Array.from({ length: 90 }, () => ({
        x: Math.random(),
        y: Math.random(),
        r: 0.5 + Math.random() * 1.5,
        p: Math.random() * 6,
      })),
    };
    if (canvasRef.current) {
      (canvasRef.current as unknown as { __game?: Game }).__game = gameRef.current;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Kích thước canvas theo khung chơi
  useEffect(() => {
    const stage = stageRef.current;
    const cvs = canvasRef.current;
    if (!stage || !cvs) return;
    if (gameRef.current) {
      (cvs as unknown as { __game?: Game }).__game = gameRef.current;
    }
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = stage.clientWidth || 800;
      const h = stage.clientHeight || 600;
      sizeRef.current = { w, h };
      cvs.width = Math.round(w * dpr);
      cvs.height = Math.round(h * dpr);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(stage);
    return () => ro.disconnect();
  }, []);

  const handleChar = useCallback(
    (raw: string) => {
      const g = gameRef.current;
      if (!g || g.over || pausedRef.current) return;
      const ch = raw.toLowerCase();
      if (!/^[a-z -]$/.test(ch)) return;

      g.keys += 1;
      let target = g.falling.find((f) => f.uid === g.lockUid) || null;
      if (!target) {
        const cands = g.falling.filter((f) => f.text[0] === ch);
        if (cands.length === 0) {
          soundService.playErrorSound();
          return;
        }
        target = cands.reduce((a, b) => (b.y > a.y ? b : a));
        g.lockUid = target.uid;
      }

      if (target.text[target.typed] === ch) {
        target.typed += 1;
        g.correct += 1;
        g.recoil = 1;
        const { h, w } = sizeRef.current;
        g.bolts.push({ x0: w / 2, y0: h - 60, x1: target.x, y1: target.y, t: 0, color: target.color });
        soundService.playShootSound();
        soundService.playHitSound(target.typed);
        if (target.typed >= target.text.length) kill(g, target);
      } else {
        target.shake = 0.3;
        soundService.playErrorSound();
        if (!target.errored) {
          target.errored = true;
          onStatsRef.current(StorageService.recordWordError(target.word.id));
        }
      }
    },
    [kill]
  );

  const handleBackspace = useCallback(() => {
    const g = gameRef.current;
    if (!g || g.over || pausedRef.current) return;
    const t = g.falling.find((f) => f.uid === g.lockUid);
    if (t) t.typed = 0; // bỏ khóa, nhập lại từ đầu
    g.lockUid = null;
  }, []);

  // Nghe lại: luôn phát lại đúng từ mục tiêu âm thanh (từ thấp nhất)
  const replayAudio = useCallback(() => {
    const g = gameRef.current;
    if (!g || g.over || pausedRef.current || g.falling.length === 0) return;
    const target = pickAudioFocus(g.falling);
    if (!target) return;
    lastSpokenUidRef.current = target.uid;
    lastSpokenAtRef.current = Date.now();
    soundService.speakWord(target.word.word);
  }, []);

  // Bàn phím vật lý
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (isImeKey(e)) {
        reportIme();
        return;
      }
      if (listen && e.key === 'Tab') {
        e.preventDefault();
        replayAudio();
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setUserPaused((p) => !p);
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
        return;
      }
      if (e.key.length === 1) {
        if (e.key === ' ') e.preventDefault();
        if (e.repeat) return;
        handleChar(e.key);
      }
    };
    const onHidden = () => {
      if (document.hidden) setUserPaused(true);
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onHidden);
    };
  }, [handleChar, handleBackspace, reportIme, listen, replayAudio]);

  useEffect(() => {
    const onFs = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  // Vòng lặp game + vẽ
  useEffect(() => {
    let raf = 0;
    let last = performance.now();

    const trySpawn = (g: Game, ctx: CanvasRenderingContext2D) => {
      const { w, h } = sizeRef.current;
      const word = g.queue[0];
      if (!word) return false;
      const text = word.word.toLowerCase();
      ctx.font = FONT;
      const pw = ctx.measureText(text).width + 44;
      const ph = 42;
      let x = 0;
      let ok = false;
      for (let i = 0; i < 10 && !ok; i++) {
        x = pw / 2 + 16 + Math.random() * Math.max(1, w - pw - 32);
        ok = !g.falling.some((f) => f.y < ph * 2.2 && Math.abs(f.x - x) < (f.w + pw) / 2 + 12);
      }
      if (!ok) return false;
      g.queue.shift();
      const moc = Math.min(totalMoc - 1, 14, Math.floor(g.resolved / MOC_SIZE));
      g.falling.push({
        uid: g.uid++,
        word,
        text,
        x,
        y: -ph / 2,
        w: pw,
        h: ph,
        speed: h * (0.05 + moc * 0.009) * (0.9 + Math.random() * 0.2) * (listen ? 0.8 : 1) * speedMultRef.current,
        typed: 0,
        color: PILL_COLORS[Math.floor(Math.random() * PILL_COLORS.length)],
        shake: 0,
        errored: false,
      });
      if (listen && g.falling.length === 1) {
        soundService.speakWord(word.word);
        lastSpokenUidRef.current = g.falling[0].uid;
        lastSpokenAtRef.current = Date.now();
      }
      return true;
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const cvs = canvasRef.current;
      const g = gameRef.current;
      if (!cvs || !g) return;
      const ctx = cvs.getContext('2d');
      if (!ctx) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const { w, h } = sizeRef.current;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const run = !pausedRef.current;

      // ---------- cập nhật ----------
      if (run) {
        g.time += dt;
        g.shake = Math.max(0, g.shake - dt);
        g.recoil = Math.max(0, g.recoil - dt * 7);

        if (!g.over) {
          const moc = Math.min(totalMoc - 1, 14, Math.floor(g.resolved / MOC_SIZE));
          if (endless && g.queue.length < 3) {
            const onField = new Set(g.falling.map((f) => f.word.id));
            const refill = shuffle(words.filter((w) => !onField.has(w.id)));
            g.queue.push(...(refill.length > 0 ? refill : shuffle(words)));
          }
          const maxOnField = listen ? Math.min(3, 2 + moc) : Math.min(5, 2 + moc);
          const interval = Math.max(1.3, 3.2 - moc * 0.25);
          g.spawnIn -= dt;
          if (g.queue.length > 0 && (g.falling.length === 0 || g.spawnIn <= 0) && g.falling.length < maxOnField) {
            g.spawnIn = trySpawn(g, ctx) ? interval : 0.3;
          }

          for (const f of [...g.falling]) {
            f.y += f.speed * dt;
            f.shake = Math.max(0, f.shake - dt);
            if (f.y + f.h / 2 >= lineY(h)) miss(g, f);
          }

          if (!endless && !g.over && g.queue.length === 0 && g.falling.length === 0) finish(false);
        }

        for (const p of g.particles) {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vy += 260 * dt;
          p.life -= dt;
        }
        g.particles = g.particles.filter((p) => p.life > 0);
        for (const b of g.bolts) b.t += dt / 0.1;
        g.bolts = g.bolts.filter((b) => b.t < 1);
        for (const t of g.texts) {
          t.life -= dt;
          t.y -= 18 * dt;
        }
        g.texts = g.texts.filter((t) => t.life > 0);
      }

      // góc nòng súng
      const lock = g.falling.find((f) => f.uid === g.lockUid);
      const shipX = w / 2;
      const shipY = h - 40;
      const targetAim = lock ? Math.atan2(lock.x - shipX, shipY - lock.y) : 0;
      g.aim += (targetAim - g.aim) * Math.min(1, dt * 14);

      // ---------- vẽ ----------
      const gp = graphicsRef.current;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      // sao pixel chỉ vẽ trong chế độ radar-night (listen)
      if (listen) {
        for (const s of g.stars) {
          const a = reducedRef.current ? 0.7 : 0.45 + 0.45 * Math.sin(g.time * 1.6 + s.p);
          ctx.globalAlpha = a;
          ctx.fillStyle = '#e0e7ff';
          const sz = Math.max(2, Math.round(s.r * 1.8));
          ctx.fillRect(Math.round(s.x * w), Math.round(s.y * h), sz, sz);
        }
        ctx.globalAlpha = 1;
      }

      ctx.save();
      if (g.shake > 0 && gp.shake && !reducedRef.current) {
        ctx.translate((Math.random() - 0.5) * g.shake * 14, (Math.random() - 0.5) * g.shake * 14);
      }

      // vạch nguy hiểm 3D-pixel hazard laser
      const ly = lineY(h);
      const pulse = reducedRef.current ? 0.8 : 0.6 + 0.4 * Math.sin(g.time * 3);
      ctx.save();
      ctx.fillStyle = `rgba(15, 23, 42, 0.55)`;
      ctx.fillRect(0, ly - 3, w, 6);
      if (gp.shadows) {
        ctx.shadowColor = '#ef4444';
        ctx.shadowBlur = 10;
      }
      ctx.strokeStyle = `rgba(239,68,68,${0.7 + pulse * 0.3})`;
      ctx.lineWidth = 4;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.moveTo(0, ly);
      ctx.lineTo(w, ly);
      ctx.stroke();
      ctx.restore();

      // từ rơi (Voxel Meteor Crate / Cyan Pixel Radar-Pod)
      ctx.font = FONT;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      const audioTarget = listen ? pickAudioFocus(g.falling) : null;
      for (const f of g.falling) {
        const locked = f.uid === g.lockUid;
        const isAudioTarget = listen && audioTarget?.uid === f.uid;
        const ox = f.shake > 0 ? Math.sin(g.time * 90) * 5 * (f.shake / 0.3) : 0;
        const cx = f.x + ox;
        const x = cx - f.w / 2;
        const y = f.y - f.h / 2;
        ctx.save();

        if (!listen) {
          // Đuôi lửa pixel bậc thang trên đầu thiên thạch voxel
          if (gp.particleScale > 0) {
            const flicker = reducedRef.current ? 0 : Math.round(Math.sin(g.time * 18 + f.uid) * 3);
            ctx.fillStyle = 'rgba(239, 68, 68, 0.42)';
            ctx.fillRect(cx - 5, y - 54 - flicker, 10, 12);
            ctx.fillStyle = 'rgba(249, 115, 22, 0.72)';
            ctx.fillRect(cx - 9, y - 44 - flicker, 18, 14);
            ctx.fillStyle = 'rgba(251, 191, 36, 0.9)';
            ctx.fillRect(cx - 12, y - 32, 24, 14);
            ctx.fillStyle = '#fef08a';
            ctx.fillRect(cx - 6, y - 26, 12, 8);
          }

          // Khối thiên thạch pixel 3D gắn trên nắp thùng từ
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(cx - 16, y - 24, 32, 24);
          ctx.fillStyle = locked ? '#f97316' : '#ea580c';
          ctx.fillRect(cx - 14, y - 22, 28, 20);
          // Mặt sáng góc trên trái & hố thiên thạch pixel
          ctx.fillStyle = '#fed7aa';
          ctx.fillRect(cx - 12, y - 20, 8, 6);
          ctx.fillStyle = '#fbbf24';
          ctx.fillRect(cx - 4, y - 16, 8, 8);
          ctx.fillStyle = '#9a3412';
          ctx.fillRect(cx + 6, y - 12, 6, 6);
          ctx.fillRect(cx - 12, y - 8, 6, 4);

          // Đế 3D-pixel bevel phía dưới thùng từ
          ctx.fillStyle = locked ? '#15803d' : '#0f172a';
          ctx.beginPath();
          ctx.roundRect(x, y + 5, f.w, f.h, 8);
          ctx.fill();

          // Thân thùng từ 3D-pixel trắng viền đậm (emerald neon khi khóa mục tiêu)
          if (gp.shadows) {
            ctx.shadowColor = locked ? '#22c55e' : 'rgba(15, 23, 42, 0.35)';
            ctx.shadowBlur = locked ? 16 : 6;
          }
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.roundRect(x, y, f.w, f.h, 8);
          ctx.fill();
          // Dải sáng trên đỉnh thùng
          ctx.fillStyle = locked ? '#dcfce7' : '#e2e8f0';
          ctx.fillRect(x + 4, y + 3, f.w - 8, 4);
          ctx.lineWidth = locked ? 3.5 : 3;
          ctx.strokeStyle = locked ? '#22c55e' : '#0f172a';
          ctx.stroke();

          // Tâm ngắm chữ thập pixel xanh ngọc 4 góc khi đang khóa mục tiêu
          if (locked) {
            ctx.shadowBlur = 0;
            ctx.fillStyle = '#22c55e';
            const pad = 6;
            const len = 10;
            const th = 3;
            // Góc trên trái
            ctx.fillRect(x - pad, y - pad, len, th);
            ctx.fillRect(x - pad, y - pad, th, len);
            // Góc trên phải
            ctx.fillRect(x + f.w + pad - len, y - pad, len, th);
            ctx.fillRect(x + f.w + pad - th, y - pad, th, len);
            // Góc dưới trái
            ctx.fillRect(x - pad, y + f.h + pad - th + 3, len, th);
            ctx.fillRect(x - pad, y + f.h + pad - len + 3, th, len);
            // Góc dưới phải
            ctx.fillRect(x + f.w + pad - len, y + f.h + pad - th + 3, len, th);
            ctx.fillRect(x + f.w + pad - th, y + f.h + pad - len + 3, th, len);
          }
        } else {
          // Chế độ nghe: Khoang radar pixel cyan 3D-bevel
          ctx.fillStyle = '#020617';
          ctx.beginPath();
          ctx.roundRect(x, y + 5, f.w, f.h, 8);
          ctx.fill();

          if (gp.shadows) {
            ctx.shadowColor = isAudioTarget ? '#38bdf8' : f.color;
            ctx.shadowBlur = locked ? 20 : isAudioTarget ? 16 : 8;
          }
          ctx.fillStyle = 'rgba(11, 16, 48, 0.94)';
          ctx.beginPath();
          ctx.roundRect(x, y, f.w, f.h, 8);
          ctx.fill();
          ctx.fillStyle = 'rgba(56, 189, 248, 0.2)';
          ctx.fillRect(x + 4, y + 3, f.w - 8, 3);
          ctx.lineWidth = locked ? 3.5 : isAudioTarget ? 3 : 2.5;
          ctx.strokeStyle = locked ? '#22c55e' : isAudioTarget ? '#38bdf8' : f.color;
          ctx.stroke();
        }

        // Khung ngắm pixel nhấp nháy cho mục tiêu âm thanh
        if (isAudioTarget) {
          const p = reducedRef.current ? 0.7 : 0.5 + 0.5 * Math.sin(g.time * 6);
          ctx.fillStyle = `rgba(56, 189, 248, ${0.5 + p * 0.5})`;
          const pad = 5;
          const len = 10;
          const th = 3;
          ctx.fillRect(x - pad, y - pad, len, th);
          ctx.fillRect(x - pad, y - pad, th, len);
          ctx.fillRect(x + f.w + pad - len, y - pad, len, th);
          ctx.fillRect(x + f.w + pad - th, y - pad, th, len);
          ctx.fillRect(x - pad, y + f.h + pad - th + 3, len, th);
          ctx.fillRect(x - pad, y + f.h + pad - len + 3, th, len);
          ctx.fillRect(x + f.w + pad - len, y + f.h + pad - th + 3, len, th);
          ctx.fillRect(x + f.w + pad - th, y + f.h + pad - len + 3, th, len);
        }
        ctx.restore();

        // Chế độ nghe: phần chưa gõ được thay bằng dấu chấm, người chơi chỉ nghe
        const typedStr = f.text.slice(0, f.typed);
        const rest = listen ? f.text.slice(f.typed).replace(/[a-z]/g, '•') : f.text.slice(f.typed);
        const full = ctx.measureText(typedStr + rest).width;
        const tx = f.x - full / 2 + ox;
        ctx.fillStyle = listen ? '#38bdf8' : '#16a34a';
        ctx.fillText(typedStr, tx, f.y + 1);
        const off = ctx.measureText(typedStr).width;
        ctx.fillStyle = listen ? '#eef2ff' : '#0f172a';
        ctx.fillText(rest, tx + off, f.y + 1);
        if (locked && f.typed < f.text.length) {
          ctx.fillStyle = listen ? '#38bdf8' : '#22c55e';
          ctx.fillRect(tx + off, f.y + 13, ctx.measureText(rest[0]).width, 3);
        }

        // Biểu tượng loa nhấp nháy trên mục tiêu âm thanh
        if (isAudioTarget) {
          const iconAlpha = reducedRef.current ? 0.85 : 0.5 + 0.5 * Math.abs(Math.sin(g.time * 4));
          ctx.save();
          ctx.globalAlpha = iconAlpha;
          ctx.fillStyle = '#38bdf8';
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2;
          const ix = x + 16;
          const iy = f.y;
          ctx.fillRect(ix - 7, iy - 4, 3, 8);
          ctx.beginPath();
          ctx.moveTo(ix - 4, iy - 4);
          ctx.lineTo(ix, iy - 7);
          ctx.lineTo(ix, iy + 7);
          ctx.lineTo(ix - 4, iy + 4);
          ctx.closePath();
          ctx.fill();
          ctx.beginPath();
          ctx.arc(ix + 1, iy, 4.5, -Math.PI / 3, Math.PI / 3);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(ix + 1, iy, 8.5, -Math.PI / 3, Math.PI / 3);
          ctx.stroke();
          ctx.restore();
        }
      }

      // tia laser pixel bậc thang
      for (const b of g.bolts) {
        const t = Math.min(1, b.t);
        const hx = b.x0 + (b.x1 - b.x0) * t;
        const hy = b.y0 + (b.y1 - b.y0) * t;
        const tt = Math.max(0, t - 0.42);
        const sx = b.x0 + (b.x1 - b.x0) * tt;
        const sy = b.y0 + (b.y1 - b.y0) * tt;
        ctx.save();
        if (gp.shadows) {
          ctx.shadowColor = b.color;
          ctx.shadowBlur = 12;
        }
        ctx.strokeStyle = b.color;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(hx, hy);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(hx, hy);
        ctx.stroke();

        // Các đốt pixel dọc theo tia laser
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(Math.round(hx - 4), Math.round(hy - 4), 8, 8);
        ctx.fillStyle = b.color;
        const mx = (sx + hx) / 2;
        const my = (sy + hy) / 2;
        ctx.fillRect(Math.round(mx - 3), Math.round(my - 3), 6, 6);
        ctx.restore();
      }

      // hạt nổ khối vuông pixel (square pixel-cube explosions)
      for (const p of g.particles) {
        ctx.globalAlpha = Math.max(0, p.life / p.max);
        const sz = Math.max(4, Math.round(p.size * 2.1));
        const px = Math.round(p.x - sz / 2);
        const py = Math.round(p.y - sz / 2);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(px - 1, py - 1, sz + 2, sz + 2);
        ctx.fillStyle = p.color;
        ctx.fillRect(px, py, sz, sz);
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.fillRect(px, py, Math.max(2, Math.floor(sz / 2)), 2);
      }
      ctx.globalAlpha = 1;

      // chữ nghĩa / +XP / COMBO nổi viền pixel đậm
      ctx.textAlign = 'center';
      for (const t of g.texts) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, t.life / (t.max * 0.5));
        ctx.font = `900 ${t.size}px Inter, system-ui, sans-serif`;
        ctx.lineWidth = 5;
        ctx.strokeStyle = '#0f172a';
        ctx.strokeText(t.text, t.x, t.y, Math.min(w - 40, 460));
        ctx.fillStyle = t.color;
        ctx.fillText(t.text, t.x, t.y, Math.min(w - 40, 460));
        ctx.restore();
      }
      ctx.textAlign = 'left';

      // pháo thủ Voxel 2 nòng có độ giật (dual-barrel laser turret with recoil)
      const recoilOffset = reducedRef.current ? 0 : g.recoil * 7;
      ctx.save();
      ctx.translate(shipX, shipY);

      // Bệ pháo bọc thép voxel
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-42, 6, 84, 20);
      ctx.fillStyle = '#334155';
      ctx.fillRect(-38, 8, 76, 14);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(-38, 8, 76, 3);
      // Vạch cảnh báo vàng trên bệ
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(-32, 13, 10, 4);
      ctx.fillRect(22, 13, 10, 4);

      // Nòng pháo laser đôi xoay theo mục tiêu + giật lùi khi bắn
      ctx.save();
      ctx.rotate(Math.max(-1.1, Math.min(1.1, g.aim)));
      if (gp.shadows) {
        ctx.shadowColor = lock ? '#22c55e' : '#38bdf8';
        ctx.shadowBlur = lock ? 14 : 6;
      }
      // Nòng trái
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-15, -38 + recoilOffset, 12, 34);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(-13, -36 + recoilOffset, 8, 30);
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(-13, -36 + recoilOffset, 3, 28);
      // Miệng nòng trái phát sáng
      ctx.fillStyle = g.recoil > 0.2 ? '#fef08a' : lock ? '#4ade80' : '#7dd3fc';
      ctx.fillRect(-13, -40 + recoilOffset, 8, 4);

      // Nòng phải
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(3, -38 + recoilOffset, 12, 34);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(5, -36 + recoilOffset, 8, 30);
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(5, -36 + recoilOffset, 3, 28);
      // Miệng nòng phải phát sáng
      ctx.fillStyle = g.recoil > 0.2 ? '#fef08a' : lock ? '#4ade80' : '#7dd3fc';
      ctx.fillRect(5, -40 + recoilOffset, 8, 4);
      ctx.restore();

      // Thân tháp pháo voxel bậc thang
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-26, -12, 52, 24);
      ctx.fillStyle = '#2563eb';
      ctx.fillRect(-23, -9, 46, 18);
      ctx.fillStyle = '#60a5fa';
      ctx.fillRect(-23, -9, 46, 4);
      // Đỉnh tháp pháo & lõi năng lượng
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-14, -18, 28, 8);
      ctx.fillStyle = '#3b82f6';
      ctx.fillRect(-12, -16, 24, 6);
      ctx.fillStyle = lock ? '#4ade80' : '#fbbf24';
      ctx.fillRect(-6, -4, 12, 8);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-4, -2, 4, 3);
      ctx.restore();

      ctx.restore();
    };

    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [finish, miss, totalMoc, endless, listen, words, runSeed]);

  // Lặp lại phát âm cho từ mục tiêu (thấp nhất) ở chế độ nghe mỗi ~3.5s
  useEffect(() => {
    if (!listen) return;

    if (paused || userPaused) {
      if (repeatTimerRef.current) {
        clearInterval(repeatTimerRef.current);
        repeatTimerRef.current = null;
      }
      return;
    }

    const checkAudio = () => {
      if (pausedRef.current) return;
      const g = gameRef.current;
      if (!g || g.over || g.finished) return;

      const target = pickAudioFocus(g.falling);
      if (!target) {
        lastSpokenUidRef.current = null;
        return;
      }

      const now = Date.now();
      const isSpeaking = typeof window !== 'undefined' && !!window.speechSynthesis?.speaking;

      if (lastSpokenUidRef.current !== target.uid) {
        lastSpokenUidRef.current = target.uid;
        lastSpokenAtRef.current = now;
        soundService.speakWord(target.word.word);
      } else if (shouldRepeatAudio(now, lastSpokenAtRef.current, 3500, isSpeaking)) {
        lastSpokenAtRef.current = now;
        soundService.speakWord(target.word.word);
      }
    };

    repeatTimerRef.current = setInterval(checkAudio, 250);

    return () => {
      if (repeatTimerRef.current) {
        clearInterval(repeatTimerRef.current);
        repeatTimerRef.current = null;
      }
    };
  }, [listen, paused, userPaused]);

  // Dọn dẹp khi rời màn
  useEffect(() => {
    return () => {
      if (finishTimer.current) clearTimeout(finishTimer.current);
      if (moodTimer.current) clearTimeout(moodTimer.current);
      if (repeatTimerRef.current) clearInterval(repeatTimerRef.current);
      if (typeof window !== 'undefined') {
        window.speechSynthesis?.cancel();
      }
    };
  }, []);

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    soundService.setSoundEnabled(next);
    const updated = { ...StorageService.getStats(), soundEnabled: next };
    StorageService.saveStats(updated);
    onStatsUpdate(updated);
  };

  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else rootRef.current?.requestFullscreen().catch(() => {});
  };

  const sideBtn = listen
    ? 'fw-voxel-btn-radar flex h-11 w-11 items-center justify-center'
    : 'fw-voxel-btn flex h-11 w-11 items-center justify-center';

  const statChip = listen
    ? 'fw-voxel-chip-radar px-3.5 py-1.5 text-left'
    : 'fw-voxel-chip px-3.5 py-1.5 text-left';

  const statLabel = listen
    ? 'text-[10px] font-bold uppercase tracking-wider text-sky-300/80'
    : 'text-[10px] font-extrabold uppercase tracking-wider opacity-70';

  const cartoonTheme = listen ? 'radar-night' : endless ? 'sunset-city' : 'sky-city';
  const gameTitle = listen ? t('Nghe rồi bắn') : endless ? t('Sinh tồn vô tận') : t('Chữ rơi');
  const gameRules = listen
    ? [
        t('Nghe phát âm từ mục tiêu đang phát sáng trên radar.'),
        t('Gõ đúng chính tả để bắn hạ trước khi chạm vạch đỏ.'),
        t('Bấm Tab để nghe lại bất cứ lúc nào.'),
      ]
    : endless
    ? [
        t('Từ rơi ngày càng nhanh không giới hạn, bạn có 3 mạng.'),
        t('Gõ nhanh để khóa mục tiêu và bắn nổ thiên thạch.'),
        t('Giữ chuỗi combo dài để nhân điểm và phá kỷ lục.'),
      ]
    : [
        t('Từ rơi như thiên thạch, gõ nhanh để bắn hạ.'),
        t('Chạm vạch đỏ sẽ mất 1 tim.'),
        t('Chuỗi đúng càng dài, điểm nhân càng cao.'),
      ];

  return (
    <div ref={rootRef} className="flex h-screen min-h-[520px] w-full select-none flex-col bg-[#0b1030]">
      <div
        ref={stageRef}
        className="relative min-h-0 flex-1 overflow-hidden"
      >
        <CartoonBackdrop theme={cartoonTheme} graphics={graphics} />
        <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />

        {/* Vignette đỏ nhịp thở khi còn 1 mạng */}
        {hud.lives === 1 && (
          <div
            aria-hidden="true"
            className="fw-vignette-warn pointer-events-none absolute inset-0 z-[5]"
          />
        )}

        {/* Nháy đỏ ngắn khi vừa mất mạng */}
        {damageFlash && (
          <div
            aria-hidden="true"
            className="fw-damage-flash pointer-events-none absolute inset-0 z-[6]"
          />
        )}

        {imeWarning && (
          <div
            role="alert"
            className="pointer-events-none absolute left-1/2 top-20 z-30 w-[min(90%,28rem)] -translate-x-1/2 rounded-xl border border-sun/60 bg-sun px-4 py-2.5 text-center text-sm font-bold text-[#262c57] shadow-card"
          >
            {t('Bàn phím đang ở chế độ bộ gõ (IME). Hãy chuyển sang bàn phím tiếng Anh để chơi.')}
          </div>
        )}

        {/* Dynamic Island ở đỉnh giữa */}
        <div className="pointer-events-none absolute inset-x-0 top-3 z-10 flex justify-center px-3 sm:top-4">
          <GameStatusIsland
            testIdPrefix="fw"
            ariaLabel={t('Trạng thái trò chơi')}
            left={<IslandLives lives={hud.lives} max={MAX_LIVES} />}
            center={
              <div className="flex items-center gap-1.5">
                <IslandChip>
                  {endless ? t('Mốc {n}', { n: hud.moc }) : t('Mốc {n}/{total}', { n: hud.moc, total: totalMoc })}
                </IslandChip>
                {hud.combo >= 3 && (
                  <IslandStreak
                    combo={hud.combo}
                    level={hud.combo >= 10 ? 'blaze' : hud.combo >= 5 ? 'hot' : 'warm'}
                  />
                )}
              </div>
            }
            score={hud.score}
            level={livesLevel(hud.lives)}
            notice={notice}
          />
        </div>

        {/* Cột chip thông số kiểu kính ở mép trái (chỉ hiện từ md trở lên) */}
        <div className="pointer-events-none absolute left-3 top-20 z-10 hidden flex-col gap-2 md:flex sm:left-4">
          <div data-testid="fw-stat-wpm" className={statChip}>
            <div className={statLabel}>{t('Tốc độ')}</div>
            <div className="text-sm font-extrabold tabular-nums leading-snug">
              {wpm(hud.correct, hud.time)} WPM
            </div>
          </div>

          <div data-testid="fw-stat-accuracy" className={statChip}>
            <div className={statLabel}>{t('Chính xác')}</div>
            <div className="text-sm font-extrabold tabular-nums leading-snug">
              {accuracyPct(hud.correct, hud.keys)}%
            </div>
          </div>

          <div
            data-testid="fw-stat-combo"
            className={`${statChip} transition-all ${comboFlash ? 'fw-combo-flash' : ''}`}
          >
            <div className={statLabel}>{t('Combo tốt nhất')}</div>
            <div className="text-sm font-extrabold tabular-nums leading-snug">×{hud.maxCombo}</div>
          </div>

          <div data-testid="fw-stat-killed" className={statChip}>
            <div className={statLabel}>{t('Đã hạ')}</div>
            <div className="text-sm font-extrabold tabular-nums leading-snug">{hud.killed}</div>
          </div>
        </div>

        {/* Cột nút bên phải */}
        <div className="absolute right-3 top-20 flex flex-col gap-2 sm:right-4 sm:top-24">
          <button className={sideBtn} onClick={onExit} aria-label={t('Thoát')} title={t('Thoát')}>
            <X className="h-5 w-5" />
          </button>
          <button
            className={sideBtn}
            onClick={() => setUserPaused((p) => !p)}
            aria-label={userPaused ? t('Tiếp tục') : t('Tạm dừng')}
            title={`${t('Tạm dừng')} (Esc)`}
          >
            {userPaused ? <Play className="h-5 w-5" /> : <Pause className="h-5 w-5" />}
          </button>
          <button
            className={`${sideBtn} ${showKeyboard ? '!bg-white/30' : ''}`}
            onClick={() => setShowKeyboard((v) => !v)}
            aria-label={t('Bàn phím ảo')}
            aria-pressed={showKeyboard}
            title={t('Bàn phím ảo')}
          >
            <Keyboard className="h-5 w-5" />
          </button>
          {listen && (
            <button className={sideBtn} onClick={replayAudio} aria-label={t('Nghe lại')} title={`${t('Nghe lại')} (Tab)`}>
              <Headphones className="h-5 w-5" />
            </button>
          )}
          <button className={sideBtn} onClick={toggleSound} aria-label={soundOn ? t('Tắt âm thanh') : t('Bật âm thanh')} aria-pressed={soundOn} title={t('Âm thanh')}>
            {soundOn ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
          </button>
          <button className={sideBtn} onClick={toggleFullscreen} aria-label={t('Toàn màn hình')} title={t('Toàn màn hình')}>
            {isFullscreen ? <Minimize className="h-5 w-5" /> : <Maximize className="h-5 w-5" />}
          </button>
        </div>

        {/* Linh vật */}
        <div className="pointer-events-none absolute bottom-2 left-3 hidden sm:block">
          <Mascot mood={mood} />
        </div>

        {/* Nhãn bộ từ + gợi ý phím */}
        <div className="pointer-events-none absolute bottom-2 right-3 hidden max-w-[45%] truncate rounded-full bg-black/30 px-3 py-1 text-[11px] text-white/70 md:block">
          {label} · {listen ? t('Nghe rồi gõ lại · Tab: nghe lại · Esc: tạm dừng') : t('Gõ để khóa mục tiêu · Backspace: bỏ khóa · Esc: tạm dừng')}
        </div>

        {/* Sảnh vào game (Game Kit) */}
        {phase === 'lobby' && (
          <GameLobby
            title={gameTitle}
            subtitle={label}
            icon={<span aria-hidden="true">{listen ? '🎧' : endless ? '♾️' : '☄️'}</span>}
            rules={gameRules}
            difficulties={[
              { id: 'easy', label: t('Dễ') },
              { id: 'normal', label: t('Vừa') },
              { id: 'hard', label: t('Khó') },
            ]}
            difficulty={difficulty}
            onDifficultyChange={(id) => setDifficulty(id as 'easy' | 'normal' | 'hard')}
            bestScore={endless ? stats.bestEndless : undefined}
            metaLabel={t('{n} từ', { n: words.length })}
            onStart={() => setPhase('countdown')}
            onExit={onExit}
          />
        )}

        {/* Đếm ngược 3-2-1-GO (Game Kit) */}
        {phase === 'countdown' && (
          <CountdownOverlay
            onDone={handleCountdownDone}
            fast={graphics.tier === 'eco'}
          />
        )}

        {/* Màn tạm dừng (Game Kit) */}
        {(userPaused || paused) && phase === 'playing' && (
          <PauseOverlay
            externalLocked={paused}
            soundOn={soundOn}
            onResume={() => setUserPaused(false)}
            onRestart={handleRestart}
            onToggleSound={toggleSound}
            onExit={onExit}
          />
        )}
      </div>

      {/* Bàn phím ảo 3D-Pixel (đặt dưới khung chơi để không che vạch) */}
      {showKeyboard && (
        <div className="border-t-2 border-slate-700 bg-[#0b1030] px-2 py-2.5">
          {KEY_ROWS.map((row, i) => (
            <div key={i} className="mb-1.5 flex justify-center gap-1 last:mb-0">
              {row.map((k) => (
                <button
                  key={k}
                  onClick={() => handleChar(k)}
                  className="fw-keycap h-10 min-w-7 flex-1 text-sm font-black uppercase sm:max-w-12"
                >
                  {k}
                </button>
              ))}
              {i === 2 && (
                <button
                  onClick={handleBackspace}
                  aria-label={t('Bỏ khóa mục tiêu')}
                  className="fw-keycap flex h-10 min-w-10 items-center justify-center"
                >
                  <Delete className="h-4 w-4" />
                </button>
              )}
            </div>
          ))}
          <div className="mt-1.5 flex justify-center gap-1.5">
            <button onClick={() => handleChar('-')} className="fw-keycap h-10 w-12 font-black">
              -
            </button>
            <button onClick={() => handleChar(' ')} className="fw-keycap h-10 w-48 text-xs font-extrabold">
              {t('dấu cách')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
