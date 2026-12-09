'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './garden.css';
import type { GameProps } from '@/games/types';
import type { LevelBand, VocabWord } from '@/types/vocab';
import { BAND_LABEL } from '@/config/bandColors';
import { StorageService } from '@/services/storageService';
import { soundService } from '@/services/soundService';
import { useLocale } from '@/i18n/LocaleProvider';
import { localDateString } from '@/lib/core/dates';
import { formatInt } from '@/lib/core/format';
import { seededRng, shuffle } from '@/lib/core/rng';
import {
  drawGardenScenery,
  drawPixelPlant,
  drawSoilPlot,
  drawWateringCan,
  GARDEN_SPECIES,
  speciesOfBand,
  type GardenHealth,
} from './gardenPixel';
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Droplets,
  Flame,
  Flower2,
  Grid,
  Sparkles,
  Sprout,
  Volume2,
  X,
} from 'lucide-react';

type GardenTab = 'garden' | 'water' | 'collection';
type HealthFilter = 'all' | 'need' | 'healthy';

interface GardenPlant {
  word: VocabWord;
  box: number; // 1..5
  health: GardenHealth;
  due: string;
  overdueDays: number;
}

interface ToastInfo {
  id: number;
  title: string;
  body: string;
}

function daysBetween(fromYmd: string, toYmd: string): number {
  const a = new Date(`${fromYmd}T12:00:00`).getTime();
  const b = new Date(`${toYmd}T12:00:00`).getTime();
  return Math.round((b - a) / 86400000);
}

/** Mini preview canvas cho 1 cây 2.5D Pixel Art (dùng trong Popover, Bộ sưu tập & Phiên tưới) */
const PlantPreviewCanvas: React.FC<{
  band: LevelBand;
  box: number;
  health: GardenHealth;
  width?: number;
  height?: number;
  scale?: number;
  watering?: boolean;
}> = ({ band, box, health, width = 96, height = 96, scale = 4, watering = false }) => {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) return;
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = c.getContext('2d');
    } catch {
      return;
    }
    if (!ctx) return;

    const W = (c.width = width);
    const H = (c.height = height);
    let raf = 0;
    let t = 0;
    let waterProg = 0;
    let last = performance.now();

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      t += dt;
      if (watering) waterProg = Math.min(1, waterProg + dt * 1.1);
      else waterProg = 0;

      ctx!.imageSmoothingEnabled = false;
      ctx!.clearRect(0, 0, W, H);
      const cx = W * 0.5;
      const cy = H * 0.78;
      drawSoilPlot(ctx!, cx, cy, health, scale * 0.85);
      drawPixelPlant(ctx!, cx, cy, band, box, health, scale, t);
      if (watering && waterProg > 0 && waterProg < 1) {
        drawWateringCan(ctx!, cx, cy, scale, waterProg);
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [band, box, health, width, height, scale, watering]);

  return (
    <canvas
      ref={ref}
      width={width}
      height={height}
      aria-hidden="true"
      className="block shrink-0"
      style={{ width, height, imageRendering: 'pixelated' }}
    />
  );
};

export default function GardenGame({ words, stats, onStatsUpdate, onExit }: GameProps) {
  const { locale, meaning } = useLocale();
  const today = useMemo(() => localDateString(), []);

  const [tab, setTab] = useState<GardenTab>('garden');
  const [filter, setFilter] = useState<HealthFilter>('all');
  const [bandFilter, setBandFilter] = useState<LevelBand | 'all'>('all');
  const [pageIdx, setPageIdx] = useState(0);
  const [selected, setSelected] = useState<GardenPlant | null>(null);
  const [toast, setToast] = useState<ToastInfo | null>(null);

  // Phiên tưới cây state
  const [queue, setQueue] = useState<GardenPlant[]>([]);
  const [qIdx, setQIdx] = useState(0);
  const [sessionXp, setSessionXp] = useState(0);
  const [wateredCount, setWateredCount] = useState(0);
  const [streak, setStreak] = useState(0);
  const [wateringAnim, setWateringAnim] = useState(false);
  const [answeredState, setAnsweredState] = useState<'idle' | 'right' | 'wrong'>('idle');
  const [rescueInput, setRescueInput] = useState('');
  const [sessionDone, setSessionDone] = useState(false);

  const gardenCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const pushToast = useCallback((title: string, body: string) => {
    const id = Date.now();
    setToast({ id, title, body });
    setTimeout(() => setToast((cur) => (cur?.id === id ? null : cur)), 3400);
  }, []);

  // Xây dựng toàn bộ cây thật trong vườn từ SRS & completedWordIds
  const allPlants = useMemo<GardenPlant[]>(() => {
    const byId = new Map<string, VocabWord>();
    for (const w of words) byId.set(w.id, w);
    const srs = stats.srs ?? {};
    const ids = new Set<string>([...Object.keys(srs), ...(stats.completedWordIds ?? [])]);
    const list: GardenPlant[] = [];

    for (const id of ids) {
      const w = byId.get(id);
      if (!w) continue;
      const entry = srs[id];
      const box = Math.max(1, Math.min(5, entry?.box ?? 1));
      const due = entry?.due ?? today;
      const overdueDays = daysBetween(due, today);
      const health: GardenHealth = overdueDays >= 2 ? 'withered' : overdueDays >= 0 ? 'thirsty' : 'healthy';
      list.push({ word: w, box, health, due, overdueDays });
    }

    // Sắp ưu tiên: Héo -> Khát -> Khoẻ (Hộp cao lên trước)
    const rank = (h: GardenHealth) => (h === 'withered' ? 0 : h === 'thirsty' ? 1 : 2);
    list.sort((a, b) => rank(a.health) - rank(b.health) || b.overdueDays - a.overdueDays || b.box - a.box);
    return list;
  }, [words, stats.srs, stats.completedWordIds, today]);

  const witheredCount = useMemo(() => allPlants.filter((p) => p.health === 'withered').length, [allPlants]);
  const thirstyCount = useMemo(() => allPlants.filter((p) => p.health === 'thirsty').length, [allPlants]);
  const needCareCount = witheredCount + thirstyCount;
  const healthyCount = allPlants.length - needCareCount;
  const greenPct = allPlants.length > 0 ? Math.round((healthyCount / allPlants.length) * 100) : 0;

  const filteredPlants = useMemo(() => {
    return allPlants.filter((p) => {
      if (filter === 'need' && p.health === 'healthy') return false;
      if (filter === 'healthy' && p.health !== 'healthy') return false;
      if (bandFilter !== 'all' && p.word.band !== bandFilter) return false;
      return true;
    });
  }, [allPlants, filter, bandFilter]);

  const perPage = 12;
  const totalPages = Math.max(1, Math.ceil(filteredPlants.length / perPage));
  const safePage = Math.max(0, Math.min(totalPages - 1, pageIdx));
  const visiblePlants = useMemo(
    () => filteredPlants.slice(safePage * perPage, safePage * perPage + perPage),
    [filteredPlants, safePage]
  );

  // Vẽ khu vườn 2.5D Pixel Art 4×3 ô đất (Canvas 2D, 0 WebGL)
  useEffect(() => {
    if (tab !== 'garden') return;
    const c = gardenCanvasRef.current;
    if (!c) return;
    if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) return;
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = c.getContext('2d');
    } catch {
      return;
    }
    if (!ctx) return;

    const W = (c.width = 840);
    const H = (c.height = 480);
    let raf = 0;
    let t = 0;
    let last = performance.now();

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      t += dt;

      ctx!.imageSmoothingEnabled = false;
      drawGardenScenery(ctx!, W, H, t);

      // Lưới 4 cột × 3 hàng
      const cols = 4;
      const cellW = 196;
      const cellH = 136;
      const startX = 126;
      const startY = 128;

      for (let i = 0; i < 12; i++) {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const cx = startX + col * cellW;
        const cy = startY + row * cellH;
        const plant = visiblePlants[i];
        if (plant) {
          drawSoilPlot(ctx!, cx, cy, plant.health, 4);
          drawPixelPlant(ctx!, cx, cy, plant.word.band, plant.box, plant.health, 4, t);
        } else {
          drawSoilPlot(ctx!, cx, cy, 'grass', 4);
        }
      }

      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [tab, visiblePlants]);

  // Gieo 6 hạt giống đầu tiên nếu vườn đang trống (user mới)
  const plantStarterSeeds = () => {
    const starter = words.filter((w) => w.band === '0-3.0').slice(0, 6);
    const seeds = starter.length >= 4 ? starter : words.slice(0, 6);
    let latest = StorageService.getStats();
    for (const w of seeds) {
      latest = StorageService.recordWordSuccess(w.id, 1);
    }
    onStatsUpdate(latest);
    soundService.playVictorySound();
    pushToast('Đã gieo 6 hạt giống đầu tiên!', 'Bấm vào từng cây để xem thông tin hoặc tưới nước ngay.');
  };

  // Bắt đầu phiên tưới nước cho 1 cây hoặc tất cả cây cần chăm
  const startWateringSession = (targets: GardenPlant[]) => {
    const list = targets.length > 0 ? targets : allPlants.slice(0, 8);
    if (list.length === 0) return;
    setQueue(list);
    setQIdx(0);
    setSessionXp(0);
    setWateredCount(0);
    setStreak(0);
    setAnsweredState('idle');
    setWateringAnim(false);
    setRescueInput('');
    setSessionDone(false);
    setSelected(null);
    setTab('water');
  };

  const currentPlant = queue[qIdx] ?? null;

  // 4 đáp án cho cây Khát / Khoẻ
  const quizOptions = useMemo(() => {
    if (!currentPlant) return [];
    const rng = seededRng(`garden-q:${currentPlant.word.id}:${qIdx}`);
    const correct = meaning(currentPlant.word);
    const distractors = shuffle(
      words.filter((w) => w.id !== currentPlant.word.id && meaning(w) !== correct),
      rng
    )
      .slice(0, 3)
      .map((w) => meaning(w));
    return shuffle([correct, ...distractors], rng);
  }, [currentPlant, qIdx, words, meaning]);

  const advanceOrFinish = useCallback(() => {
    if (qIdx + 1 >= queue.length) {
      setSessionDone(true);
      soundService.playVictorySound();
    } else {
      setQIdx((i) => i + 1);
      setAnsweredState('idle');
      setWateringAnim(false);
      setRescueInput('');
    }
  }, [qIdx, queue.length]);

  const handleWaterAnswer = useCallback(
    (isRight: boolean) => {
      if (!currentPlant || answeredState !== 'idle') return;
      if (isRight) {
        const nextStreak = streak + 1;
        setStreak(nextStreak);
        setAnsweredState('right');
        setWateringAnim(true);
        setSessionXp((x) => x + 15);
        setWateredCount((c) => c + 1);

        const updated = StorageService.recordWordSuccess(currentPlant.word.id, nextStreak);
        onStatsUpdate(updated);
        soundService.playVictorySound();

        if (currentPlant.health === 'withered') {
          pushToast('Đã cứu sống cây héo!', `“${currentPlant.word.word}” đã xanh tươi trở lại (+15 XP).`);
        } else if (currentPlant.box === 4) {
          pushToast('Đạt Cổ thụ Hộp 5!', `“${currentPlant.word.word}” đã thành thạo rực rỡ!`);
        }
        setTimeout(advanceOrFinish, 950);
      } else {
        setStreak(0);
        setAnsweredState('wrong');
        const updated = StorageService.recordWordError(currentPlant.word.id);
        onStatsUpdate(updated);
        soundService.playErrorSound();
        setTimeout(advanceOrFinish, 1100);
      }
    },
    [currentPlant, answeredState, streak, onStatsUpdate, pushToast, advanceOrFinish]
  );

  // Phím tắt 1–4 khi đang tưới trắc nghiệm
  useEffect(() => {
    if (tab !== 'water' || sessionDone || !currentPlant || currentPlant.health === 'withered' || answeredState !== 'idle') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key >= '1' && e.key <= '4') {
        const idx = Number(e.key) - 1;
        const opt = quizOptions[idx];
        if (opt) {
          e.preventDefault();
          handleWaterAnswer(opt === meaning(currentPlant.word));
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tab, sessionDone, currentPlant, answeredState, quizOptions, meaning, handleWaterAnswer]);

  // Gợi ý chữ cái cho chế độ Cứu cây héo
  const rescueHint = (word: string) =>
    word
      .split('')
      .map((ch, i) => (i === 0 || i === word.length - 1 || ch === ' ' ? ch : '_'))
      .join(' ');

  return (
    <div
      data-testid="cozy-garden"
      className="min-h-screen w-full bg-[#EEF2F7] text-slate-900 dark:bg-[#0B0E14] dark:text-slate-100"
    >
      {/* Topbar HUD */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/80 backdrop-blur-xl dark:border-white/10 dark:bg-[#111520]/85">
        <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onExit}
              aria-label="Thoát Vườn từ vựng"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 transition hover:bg-slate-100 active:scale-95 dark:border-white/10 dark:bg-white/5 dark:text-slate-200"
            >
              <ArrowLeft className="h-4 w-4" />
              Thoát
            </button>
            <div className="hidden items-center gap-1.5 sm:flex" aria-hidden="true">
              <span className="h-3 w-3 rounded-full bg-[#FF5F56]" />
              <span className="h-3 w-3 rounded-full bg-[#FFBD2E]" />
              <span className="h-3 w-3 rounded-full bg-[#27C93F]" />
            </div>
            <span className="inline-flex items-center gap-1.5 text-sm font-black">
              <Sprout className="h-4 w-4 text-emerald-500" />
              Vườn Từ Vựng
            </span>
          </div>

          {/* Live Status Pill */}
          <div className="flex items-center gap-3 rounded-full border border-slate-200/80 bg-white/90 px-4 py-1.5 text-xs font-extrabold tabular-nums dark:border-white/10 dark:bg-white/5">
            <span className="text-amber-600 dark:text-amber-300">Cần chăm: {needCareCount}</span>
            <span className="text-emerald-600 dark:text-emerald-400">Vườn: {greenPct}%</span>
            <span className="text-sky-600 dark:text-sky-300">Đã tưới: {wateredCount}</span>
          </div>

          {/* 3 Main Tabs */}
          <nav className="flex items-center gap-1 rounded-2xl bg-slate-200/70 p-1 text-xs font-extrabold dark:bg-white/5">
            {[
              { id: 'garden' as const, label: 'Khu vườn', icon: <Grid className="h-3.5 w-3.5" /> },
              { id: 'water' as const, label: 'Phiên tưới cây', icon: <Droplets className="h-3.5 w-3.5" /> },
              { id: 'collection' as const, label: 'Bộ sưu tập Cây', icon: <Flower2 className="h-3.5 w-3.5" /> },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                data-testid={`gd-tab-${t.id}`}
                onClick={() => {
                  if (t.id === 'water' && queue.length === 0) {
                    const targets = allPlants.filter((p) => p.health !== 'healthy');
                    startWateringSession(targets.length > 0 ? targets : allPlants.slice(0, 8));
                  } else {
                    setTab(t.id);
                  }
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 transition ${
                  tab === t.id
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-emerald-600 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                }`}
              >
                {t.icon}
                {t.label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-[1360px] px-4 py-5 sm:px-6">
        {/* TAB 1: KHU VƯỜN */}
        {tab === 'garden' && (
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
            {/* Left 8 Cols: Garden Stage */}
            <section className="gd-bento relative p-5 xl:col-span-8">
              {/* Status Banner */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-emerald-500/10 p-3.5 dark:bg-emerald-500/15">
                <div className="text-sm font-bold">
                  {allPlants.length === 0 ? (
                    <span>Khu vườn đang trống. Hãy gieo hạt giống đầu tiên từ kho từ vựng của bạn!</span>
                  ) : needCareCount > 0 ? (
                    <span>
                      Có <strong className="text-rose-500">{needCareCount} cây</strong> đang cần chăm ({witheredCount} héo, {thirstyCount} khát). Tưới ngay!
                    </span>
                  ) : (
                    <span className="text-emerald-600 dark:text-emerald-300">
                      Tuyệt vời! Toàn bộ {allPlants.length} cây trong vườn đều đang xanh khoẻ.
                    </span>
                  )}
                </div>

                {allPlants.length === 0 ? (
                  <button
                    type="button"
                    data-testid="gd-plant-starters"
                    onClick={plantStarterSeeds}
                    className="gd-btn gd-btn-emerald inline-flex items-center gap-1.5 px-4 py-2 text-xs"
                  >
                    <Sparkles className="h-4 w-4" />
                    Gieo 6 hạt giống đầu tiên
                  </button>
                ) : (
                  <button
                    type="button"
                    data-testid="gd-quick-water"
                    onClick={() => {
                      const need = allPlants.filter((p) => p.health !== 'healthy');
                      startWateringSession(need.length > 0 ? need : allPlants.slice(0, 8));
                    }}
                    className="gd-btn gd-btn-blue inline-flex items-center gap-1.5 px-4 py-2 text-xs"
                  >
                    <Droplets className="h-4 w-4" />
                    {needCareCount > 0 ? `Tưới nhanh (Cần chăm: ${needCareCount})` : 'Ôn tập khu vườn'}
                  </button>
                )}
              </div>

              {/* Filter Bar: Health + Band + Pagination */}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: 'all' as const, label: `Tất cả (${allPlants.length})` },
                    { id: 'need' as const, label: `Cần chăm (${needCareCount})` },
                    { id: 'healthy' as const, label: `Khoẻ mạnh (${healthyCount})` },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      data-testid={`gd-filter-${f.id}`}
                      onClick={() => {
                        setFilter(f.id);
                        setPageIdx(0);
                      }}
                      className={`rounded-full px-3 py-1 transition ${
                        filter === f.id
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-200/70 text-slate-600 dark:bg-white/5 dark:text-slate-300'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    aria-label="Lọc theo cấp độ"
                    value={bandFilter}
                    onChange={(e) => {
                      setBandFilter(e.target.value as LevelBand | 'all');
                      setPageIdx(0);
                    }}
                    className="rounded-xl border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold dark:border-white/10 dark:bg-white/5"
                  >
                    <option value="all">Mọi cấp độ (A1–C1)</option>
                    {GARDEN_SPECIES.map((sp) => (
                      <option key={sp.band} value={sp.band}>
                        {sp.cefr} · {sp.name}
                      </option>
                    ))}
                  </select>

                  {totalPages > 1 && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={safePage <= 0}
                        onClick={() => setPageIdx((p) => Math.max(0, p - 1))}
                        aria-label="Trang trước"
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white disabled:opacity-40 dark:border-white/10 dark:bg-white/5"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </button>
                      <span className="px-1 tabular-nums">
                        {safePage + 1}/{totalPages}
                      </span>
                      <button
                        type="button"
                        disabled={safePage + 1 >= totalPages}
                        onClick={() => setPageIdx((p) => Math.min(totalPages - 1, p + 1))}
                        aria-label="Trang sau"
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white disabled:opacity-40 dark:border-white/10 dark:bg-white/5"
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* 2.5D Pixel Garden Canvas + Interactive Word Badges */}
              <div className="relative mt-4 h-[440px] w-full overflow-hidden rounded-[20px] border border-emerald-900/20 bg-[#2d5a34] sm:h-[480px]">
                <canvas
                  ref={gardenCanvasRef}
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                  style={{ imageRendering: 'pixelated' }}
                />

                {/* 12 Plot Interactive Overlay Buttons */}
                <div className="absolute inset-0 grid grid-cols-4 grid-rows-3 px-4 pb-3 pt-12">
                  {Array.from({ length: 12 }, (_, idx) => {
                    const plant = visiblePlants[idx];
                    if (!plant) return <div key={idx} />;
                    const badgeColor =
                      plant.health === 'withered'
                        ? 'bg-rose-600 text-white'
                        : plant.health === 'thirsty'
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-slate-900/80 text-emerald-300';
                    return (
                      <button
                        key={plant.word.id}
                        type="button"
                        data-testid={`gd-plot-${idx}`}
                        onClick={() => setSelected(plant)}
                        className="group relative flex flex-col items-center justify-end pb-1 focus:outline-none"
                      >
                        <span
                          className={`max-w-[92%] truncate rounded-full px-2.5 py-0.5 text-[11px] font-extrabold shadow-md transition group-hover:scale-105 ${badgeColor}`}
                        >
                          {plant.word.word} · H{plant.box}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Plant Detail Popover */}
                {selected && (
                  <div
                    data-testid="gd-plant-popover"
                    className="gd-bento absolute bottom-4 right-4 z-30 w-[min(92%,340px)] p-4 shadow-2xl"
                  >
                    <button
                      type="button"
                      onClick={() => setSelected(null)}
                      aria-label="Đóng thẻ cây"
                      className="absolute right-3 top-3 rounded-full p-1 text-slate-400 hover:bg-slate-200/60 dark:hover:bg-white/10"
                    >
                      <X className="h-4 w-4" />
                    </button>

                    <div className="flex items-center gap-3">
                      <div className="rounded-2xl bg-emerald-900/20 p-1">
                        <PlantPreviewCanvas
                          band={selected.word.band}
                          box={selected.box}
                          health={selected.health}
                          width={72}
                          height={72}
                          scale={3}
                        />
                      </div>
                      <div className="min-w-0 pr-5">
                        <div className="flex items-center gap-2">
                          <h3 className="truncate text-lg font-black">{selected.word.word}</h3>
                          <button
                            type="button"
                            onClick={() => soundService.speakWord(selected.word.word)}
                            aria-label="Nghe phát âm"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-blue-500/15 text-blue-500"
                          >
                            <Volume2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                          {meaning(selected.word)}
                        </p>
                        <p className="mt-1 font-mono text-[10px] font-extrabold uppercase text-emerald-600 dark:text-emerald-400">
                          {speciesOfBand(selected.word.band).name} ({BAND_LABEL[selected.word.band]}) · Hộp {selected.box}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-between text-xs font-bold">
                      <span className="text-slate-500">
                        {selected.health === 'withered'
                          ? `Quá hạn ${selected.overdueDays} ngày (Héo)`
                          : selected.health === 'thirsty'
                          ? 'Đến hạn ôn hôm nay (Khát)'
                          : `Ôn lại: ${selected.due}`}
                      </span>
                      <button
                        type="button"
                        data-testid="gd-water-selected"
                        onClick={() => startWateringSession([selected])}
                        className={`gd-btn px-4 py-2 text-xs ${
                          selected.health === 'withered' ? 'gd-btn-rose' : 'gd-btn-emerald'
                        }`}
                      >
                        {selected.health === 'withered' ? 'Cứu cây ngay' : 'Tưới ngay'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* Right 4 Cols: 2x3 Bento KPI Grid */}
            <div className="grid grid-cols-2 gap-3.5 xl:col-span-4 xl:content-start">
              <div className="gd-bento p-4">
                <p className="text-xs font-bold text-slate-500">Cây khoẻ</p>
                <p className="mt-1 text-3xl font-black text-emerald-500 tabular-nums">{healthyCount}</p>
                <p className="mt-0.5 text-[11px] font-semibold text-slate-400">{greenPct}% khu vườn</p>
              </div>
              <div className="gd-bento p-4">
                <p className="text-xs font-bold text-slate-500">Cây héo / Khát</p>
                <p className="mt-1 text-3xl font-black text-rose-500 tabular-nums">{needCareCount}</p>
                <p className="mt-0.5 text-[11px] font-semibold text-slate-400">
                  {witheredCount} héo · {thirstyCount} khát
                </p>
              </div>
              <div className="gd-bento p-4">
                <p className="text-xs font-bold text-slate-500">Tổng số cây</p>
                <p className="mt-1 text-3xl font-black tabular-nums">{formatInt(allPlants.length, locale)}</p>
                <p className="mt-0.5 text-[11px] font-semibold text-slate-400">1 từ đã học = 1 cây</p>
              </div>
              <div className="gd-bento flex items-center justify-between p-4">
                <div>
                  <p className="text-xs font-bold text-slate-500">Độ phủ xanh</p>
                  <p className="mt-1 text-2xl font-black text-emerald-500 tabular-nums">{greenPct}%</p>
                </div>
                <svg className="h-12 w-12 -rotate-90" viewBox="0 0 36 36" aria-hidden="true">
                  <circle cx="18" cy="18" r="15" fill="none" stroke="currentColor" strokeWidth="3.5" className="text-slate-200 dark:text-white/10" />
                  <circle
                    cx="18"
                    cy="18"
                    r="15"
                    fill="none"
                    stroke="#10b981"
                    strokeWidth="3.5"
                    strokeDasharray={`${greenPct}, 100`}
                    strokeLinecap="round"
                  />
                </svg>
              </div>
              <div className="gd-bento p-4">
                <p className="text-xs font-bold text-slate-500">Chuỗi tưới</p>
                <p className="mt-1 inline-flex items-center gap-1.5 text-3xl font-black text-amber-500 tabular-nums">
                  <Flame className="h-6 w-6" />
                  {streak}
                </p>
              </div>
              <div className="gd-bento p-4">
                <p className="text-xs font-bold text-slate-500">Kinh nghiệm</p>
                <p className="mt-1 text-3xl font-black text-sky-500 tabular-nums">+{sessionXp} XP</p>
                <p className="mt-0.5 text-[11px] font-semibold text-slate-400">{wateredCount} cây đã tưới</p>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: PHIÊN TƯỚI CÂY & CỨU CÂY HÉO */}
        {tab === 'water' && (
          <div className="mx-auto max-w-4xl" data-testid="gd-water-session">
            {sessionDone || !currentPlant ? (
              <section className="gd-bento p-8 text-center" data-testid="gd-water-summary">
                <div className="mx-auto flex justify-center">
                  <PlantPreviewCanvas band="3.5-5.0" box={5} health="healthy" width={120} height={120} scale={4.5} />
                </div>
                <h2 className="mt-3 text-2xl font-black">Hoàn thành phiên chăm vườn!</h2>
                <div className="mx-auto mt-4 grid max-w-md grid-cols-3 gap-2 text-xs font-extrabold">
                  <div className="rounded-2xl bg-sky-500/15 py-3 text-sky-600 dark:text-sky-300">+{sessionXp} XP</div>
                  <div className="rounded-2xl bg-emerald-500/15 py-3 text-emerald-600 dark:text-emerald-300">
                    {wateredCount} cây đã tưới
                  </div>
                  <div className="rounded-2xl bg-amber-500/15 py-3 text-amber-600 dark:text-amber-300">
                    Chuỗi ×{streak}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setTab('garden')}
                  className="gd-btn gd-btn-emerald mt-6 inline-flex items-center gap-2 px-6 py-3 text-sm"
                >
                  Quay lại khu vườn
                  <ArrowRight className="h-4 w-4" />
                </button>
              </section>
            ) : (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-12">
                {/* Left 5 Cols: Plant Stage */}
                <section className="gd-bento flex flex-col items-center justify-center p-6 md:col-span-5">
                  <div className="flex w-full items-center justify-between text-xs font-extrabold">
                    <span className="rounded-full bg-emerald-500/15 px-2.5 py-1 text-emerald-600 dark:text-emerald-300">
                      CÂY {qIdx + 1} / {queue.length}
                    </span>
                    <span className="rounded-full bg-amber-500/15 px-2.5 py-1 text-amber-600 dark:text-amber-300">
                      STREAK ×{streak}
                    </span>
                  </div>
                  <div className="my-4 rounded-3xl bg-[#2d5a34] p-4">
                    <PlantPreviewCanvas
                      band={currentPlant.word.band}
                      box={answeredState === 'right' ? Math.min(5, currentPlant.box + 1) : currentPlant.box}
                      health={answeredState === 'right' ? 'healthy' : currentPlant.health}
                      width={200}
                      height={170}
                      scale={6}
                      watering={wateringAnim}
                    />
                  </div>
                  <p className="font-mono text-xs font-bold text-slate-500">
                    {speciesOfBand(currentPlant.word.band).name} ({BAND_LABEL[currentPlant.word.band]}) · Hộp {currentPlant.box}
                  </p>
                </section>

                {/* Right 7 Cols: Quiz (Thirsty/Healthy) OR Rescue Typing (Withered) */}
                <section className="gd-bento flex flex-col justify-center p-6 md:col-span-7">
                  {currentPlant.health === 'withered' ? (
                    <form
                      className="space-y-4"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const ok =
                          rescueInput.trim().toLowerCase() === currentPlant.word.word.trim().toLowerCase();
                        handleWaterAnswer(ok);
                      }}
                    >
                      <span className="inline-flex rounded-full bg-rose-500/15 px-3 py-1 text-xs font-extrabold text-rose-500">
                        CỨU CÂY HÉO · Gõ lại từ tiếng Anh
                      </span>
                      <h2 className="text-2xl font-black">{meaning(currentPlant.word)}</h2>
                      <p className="font-mono text-sm font-bold tracking-widest text-slate-500">
                        Gợi ý: {rescueHint(currentPlant.word.word)} ({currentPlant.word.word.length} chữ cái)
                      </p>
                      <input
                        type="text"
                        value={rescueInput}
                        onChange={(e) => setRescueInput(e.target.value)}
                        aria-label="Gõ từ để cứu cây héo"
                        placeholder="Nhập từ tiếng Anh..."
                        className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base font-bold outline-none focus:ring-2 focus:ring-emerald-500 dark:border-white/15 dark:bg-white/5"
                      />
                      <button
                        type="submit"
                        data-testid="gd-rescue-submit"
                        disabled={answeredState !== 'idle'}
                        className="gd-btn gd-btn-rose px-6 py-3 text-sm"
                      >
                        Cứu cây ngay
                      </button>
                    </form>
                  ) : (
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="rounded-full bg-sky-500/15 px-3 py-1 text-xs font-extrabold text-sky-600 dark:text-sky-300">
                          TƯỚI CÂY · Chọn nghĩa đúng (phím 1–4)
                        </span>
                        <button
                          type="button"
                          onClick={() => soundService.speakWord(currentPlant.word.word)}
                          aria-label="Nghe phát âm"
                          className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-blue-500/15 text-blue-500"
                        >
                          <Volume2 className="h-4 w-4" />
                        </button>
                      </div>
                      <h2 className="mt-3 text-3xl font-black tracking-tight">{currentPlant.word.word}</h2>
                      {currentPlant.word.ipa && (
                        <p className="font-mono text-sm text-slate-500">{currentPlant.word.ipa}</p>
                      )}
                      <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        {quizOptions.map((opt, idx) => (
                          <button
                            key={idx}
                            type="button"
                            data-testid={`gd-opt-${idx}`}
                            disabled={answeredState !== 'idle'}
                            onClick={() => handleWaterAnswer(opt === meaning(currentPlant.word))}
                            className="gd-btn gd-btn-neutral flex items-center gap-2.5 px-4 py-3 text-left text-sm"
                          >
                            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-200/80 font-mono text-xs font-black text-slate-700 dark:bg-white/10 dark:text-slate-200">
                              {idx + 1}
                            </span>
                            <span>{opt}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {answeredState !== 'idle' && (
                    <p
                      role="status"
                      className={`mt-4 text-sm font-extrabold ${
                        answeredState === 'right' ? 'text-emerald-500' : 'text-rose-500'
                      }`}
                    >
                      {answeredState === 'right'
                        ? '+15 XP · Đã tưới thành công!'
                        : `Chưa đúng — Đáp án: ${currentPlant.word.word} (${meaning(currentPlant.word)})`}
                    </p>
                  )}
                </section>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: BỘ SƯU TẬP LOÀI CÂY (4 BAND × 3 TRẠNG THÁI) */}
        {tab === 'collection' && (
          <section className="gd-bento p-6" data-testid="gd-collection">
            <h2 className="text-2xl font-black">Bộ sưu tập Loài cây theo Cấp độ</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Mỗi loài cây đại diện cho 1 cấp độ từ vựng (A1–C1); kích thước tán lớn dần theo Hộp SRS 1 → 5; màu lá & đất thể hiện trạng thái nhớ.
            </p>
            <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
              {GARDEN_SPECIES.map((sp) => (
                <div key={sp.band} className="rounded-2xl border border-slate-200/80 bg-white/60 p-4 dark:border-white/10 dark:bg-white/5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-base font-black">{sp.name}</h3>
                      <p className="text-xs text-slate-500">{sp.desc}</p>
                    </div>
                    <span
                      className="rounded-full px-2.5 py-0.5 font-mono text-xs font-extrabold text-slate-950"
                      style={{ background: sp.accent }}
                    >
                      {sp.cefr}
                    </span>
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2 text-center text-[11px] font-bold">
                    {(['healthy', 'thirsty', 'withered'] as const).map((h) => (
                      <div key={h} className="flex flex-col items-center rounded-xl bg-[#2d5a34]/90 p-2 text-white">
                        <PlantPreviewCanvas band={sp.band} box={4} health={h} width={84} height={84} scale={3.2} />
                        <span className="mt-1">
                          {h === 'healthy' ? 'Khoẻ mạnh' : h === 'thirsty' ? 'Khát (Hạn ôn)' : 'Héo (Quá hạn)'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* macOS Frosted-Glass Toast */}
      {toast && (
        <div
          role="status"
          data-testid="gd-toast"
          className="gd-bento fixed right-5 top-20 z-50 w-[min(92vw,340px)] p-4 shadow-2xl"
        >
          <p className="text-sm font-black text-emerald-600 dark:text-emerald-400">{toast.title}</p>
          <p className="mt-0.5 text-xs font-semibold text-slate-600 dark:text-slate-300">{toast.body}</p>
        </div>
      )}
    </div>
  );
}
