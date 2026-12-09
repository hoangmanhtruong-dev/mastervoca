'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './adventure.css';
import type { GameProps } from '@/games/types';
import type { LevelBand } from '@/types/vocab';
import { VOCABULARY_TOPICS } from '@/data/vocabData';
import { StorageService } from '@/services/storageService';
import { soundService } from '@/services/soundService';
import { useLocale } from '@/i18n/LocaleProvider';
import { formatInt } from '@/lib/core/format';
import {
  ADVENTURE_CHAPTERS,
  buildVoxelBattleQuestions,
  buildVoxelStageNodes,
  loadAdventureStore,
  saveAdventureStore,
  type AdventureVoxelStore,
  type VoxelBattleQuestion,
  type VoxelMapNode,
} from '@/lib/games/adventureVoxel';
import { drawWorldMapCanvas } from './voxelEngine';
import { VoxelSpriteCanvas } from './VoxelSpriteCanvas';
import { VoxelBattleDiorama, type BattleFxEvent } from './VoxelBattleDiorama';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Flag,
  Flame,
  Gem,
  Gift,
  Heart,
  Lock,
  Map as MapIcon,
  Shield,
  Sparkles,
  Star,
  Swords,
  Trophy,
  Volume2,
  X,
  Zap,
} from 'lucide-react';

type MainTab = 'map' | 'battle' | 'leaderboard';
type BattlePhase = 'pre' | 'arena' | 'victory' | 'defeat';

interface ToastMsg {
  id: number;
  title: string;
  body: string;
  sprite: 'fox' | 'dragon' | 'chest-open';
}

export default function AdventureMap({ words, stats, onStatsUpdate, onExit }: GameProps) {
  const { locale, meaning } = useLocale();
  const levelInfo = StorageService.getLevelInfo(stats.xp);

  const [tab, setTab] = useState<MainTab>('map');
  const [band, setBand] = useState<LevelBand>(() => stats.goal?.start ?? '0-3.0');
  const [pageIdx, setPageIdx] = useState(0);
  const [store, setStore] = useState<AdventureVoxelStore>(() => loadAdventureStore());
  const [selectedNode, setSelectedNode] = useState<VoxelMapNode | null>(null);
  const [toast, setToast] = useState<ToastMsg | null>(null);

  // Battle state
  const [battleNode, setBattleNode] = useState<VoxelMapNode | null>(null);
  const [battlePhase, setBattlePhase] = useState<BattlePhase>('pre');
  const [equipShield, setEquipShield] = useState(true);
  const [equipFifty, setEquipFifty] = useState(true);
  const [equipX2, setEquipX2] = useState(true);
  const [questions, setQuestions] = useState<VoxelBattleQuestion[]>([]);
  const [qIdx, setQIdx] = useState(0);
  const [hearts, setHearts] = useState(3);
  const [combo, setCombo] = useState(0);
  const [bossHp, setBossHp] = useState(1000);
  const [shieldActive, setShieldActive] = useState(false);
  const [usedFiftyOnQ, setUsedFiftyOnQ] = useState<number[]>([]);
  const [correctCount, setCorrectCount] = useState(0);
  const [missedWords, setMissedWords] = useState<{ word: string; meaning: string }[]>([]);
  const [fx, setFx] = useState<BattleFxEvent | null>(null);
  const [showExitModal, setShowExitModal] = useState(false);
  const [earnedXp, setEarnedXp] = useState(0);
  const [earnedGems, setEarnedGems] = useState(0);

  const mapCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const updateStore = useCallback((fn: (prev: AdventureVoxelStore) => AdventureVoxelStore) => {
    setStore((prev) => {
      const next = fn(prev);
      saveAdventureStore(next);
      return next;
    });
  }, []);

  const pushToast = useCallback((title: string, body: string, sprite: ToastMsg['sprite'] = 'chest-open') => {
    const id = Date.now();
    setToast({ id, title, body, sprite });
    setTimeout(() => {
      setToast((cur) => (cur?.id === id ? null : cur));
    }, 3600);
  }, []);

  const chapter = useMemo(
    () => ADVENTURE_CHAPTERS.find((c) => c.band === band) ?? ADVENTURE_CHAPTERS[0],
    [band]
  );

  const bandTopics = useMemo(
    () => VOCABULARY_TOPICS.filter((tp) => tp.band === band && tp.words.length > 0),
    [band]
  );

  const { nodes, totalPages } = useMemo(
    () => buildVoxelStageNodes(bandTopics, band, pageIdx, stats, store),
    [bandTopics, band, pageIdx, stats, store]
  );

  // Vòng vẽ bản đồ Voxel 2D Isometric (0 WebGL, nhẹ máy)
  useEffect(() => {
    if (tab !== 'map') return;
    const c = mapCanvasRef.current;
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
    const H = (c.height = 540);
    let raf = 0;
    let t = 0;
    let last = performance.now();

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      t += dt;
      drawWorldMapCanvas(ctx!, W, H, chapter.biome, t);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [tab, chapter.biome]);

  // Mở Rương Báu ngay trên bản đồ
  const openChestNode = (node: VoxelMapNode) => {
    if (store.openedChests.includes(node.id)) return;
    soundService.playVictorySound();
    updateStore((prev) => ({
      ...prev,
      gems: prev.gems + node.rewardGems,
      openedChests: [...prev.openedChests, node.id],
      boosters: { ...prev.boosters, shield: prev.boosters.shield + 1 },
    }));
    const cur = StorageService.getStats();
    const updated = { ...cur, xp: cur.xp + node.rewardXp };
    StorageService.saveStats(updated);
    onStatsUpdate(updated);
    pushToast(
      'Mở khóa Rương Báu Voxel!',
      `+${node.rewardGems} Đá quý · +${node.rewardXp} XP · +1 Khiên Bảo Vệ`,
      'chest-open'
    );
    setSelectedNode(null);
  };

  // Chuẩn bị vào Đấu trường 3D từ 1 node đảo / boss
  const enterPrepForNode = (node: VoxelMapNode) => {
    setBattleNode(node);
    setBattlePhase('pre');
    setSelectedNode(null);
    setTab('battle');
  };

  // Bắt đầu trận đấu Voxel
  const startBattle = () => {
    const activeNode = battleNode ?? nodes.find((n) => n.kind !== 'chest' && n.status !== 'locked') ?? nodes[0];
    if (!activeNode) return;
    const topicWords = activeNode.topic?.words ?? words;
    const qList = buildVoxelBattleQuestions(topicWords, words.length > 0 ? words : topicWords, 6, Date.now(), meaning);
    if (qList.length === 0) return;

    setBattleNode(activeNode);
    setQuestions(qList);
    setQIdx(0);
    setHearts(3);
    setCombo(0);
    setBossHp(1000);
    setShieldActive(equipShield && store.boosters.shield > 0);
    setUsedFiftyOnQ([]);
    setCorrectCount(0);
    setMissedWords([]);
    setFx(null);
    setBattlePhase('arena');
  };

  const finishVictory = useCallback(
    (finalCorrect: number, totalQ: number) => {
      const node = battleNode;
      const mult = equipX2 && store.boosters.x2 > 0 ? 2 : 1;
      const xp = (node?.rewardXp ?? 120) * mult;
      const gems = node?.rewardGems ?? 20;
      const acc = totalQ > 0 ? Math.round((finalCorrect / totalQ) * 100) : 100;
      const stars: 1 | 2 | 3 = acc >= 90 ? 3 : acc >= 70 ? 2 : 1;

      setEarnedXp(xp);
      setEarnedGems(gems);
      setBattlePhase('victory');
      soundService.playVictorySound();

      updateStore((prev) => ({
        ...prev,
        gems: prev.gems + gems,
        boosters: {
          ...prev.boosters,
          x2: mult === 2 ? Math.max(0, prev.boosters.x2 - 1) : prev.boosters.x2,
        },
        nodeStars: node ? { ...prev.nodeStars, [node.id]: Math.max(prev.nodeStars[node.id] ?? 0, stars) } : prev.nodeStars,
      }));

      const cur = StorageService.getStats();
      const updated = { ...cur, xp: cur.xp + xp };
      StorageService.saveStats(updated);
      onStatsUpdate(updated);
      pushToast('Chiến thắng Đấu trường Voxel!', `+${xp} XP · +${gems} Đá quý · ${stars} sao`, 'chest-open');
    },
    [battleNode, equipX2, store.boosters.x2, updateStore, onStatsUpdate, pushToast]
  );

  // Xử lý chọn đáp án (chuột hoặc phím 1-4)
  const answerOption = useCallback(
    (optIdx: number) => {
      if (battlePhase !== 'arena') return;
      const q = questions[qIdx];
      if (!q || usedFiftyOnQ.includes(optIdx)) return;

      const isRight = optIdx === q.correctIndex;
      if (isRight) {
        const nextCombo = combo + 1;
        const dmg = nextCombo >= 3 ? 250 : Math.ceil(1000 / Math.max(1, questions.length));
        const nextHp = Math.max(0, bossHp - dmg);
        const nextCorrect = correctCount + 1;

        soundService.playHitSound(nextCombo);
        setCombo(nextCombo);
        setBossHp(nextHp);
        setCorrectCount(nextCorrect);
        setFx({
          seq: Date.now(),
          kind: nextCombo >= 3 ? 'crit' : 'hit',
          label: nextCombo >= 3 ? `-${dmg} CRIT!` : `-${dmg} HP`,
        });

        const updated = StorageService.recordWordSuccess(q.wordId, nextCombo);
        onStatsUpdate(updated);

        if (qIdx + 1 >= questions.length || nextHp <= 0) {
          setTimeout(() => finishVictory(nextCorrect, questions.length), 420);
        } else {
          setTimeout(() => {
            setQIdx((i) => i + 1);
            setUsedFiftyOnQ([]);
          }, 340);
        }
      } else {
        soundService.playErrorSound();
        setCombo(0);
        setMissedWords((prev) => [...prev, { word: q.word, meaning: q.meaning }]);
        const updated = StorageService.recordWordError(q.wordId);
        onStatsUpdate(updated);

        if (shieldActive) {
          setShieldActive(false);
          updateStore((prev) => ({
            ...prev,
            boosters: { ...prev.boosters, shield: Math.max(0, prev.boosters.shield - 1) },
          }));
          setFx({ seq: Date.now(), kind: 'blocked', label: 'BLOCKED!' });
        } else {
          const nextHearts = hearts - 1;
          setHearts(nextHearts);
          setFx({ seq: Date.now(), kind: 'hurt', label: '-1 TIM!' });
          if (nextHearts <= 0) {
            setTimeout(() => setBattlePhase('defeat'), 420);
            return;
          }
        }
      }
    },
    [battlePhase, questions, qIdx, usedFiftyOnQ, combo, bossHp, correctCount, shieldActive, hearts, onStatsUpdate, finishVictory, updateStore]
  );

  // Phím tắt 1-4 trong Đấu trường 3D
  useEffect(() => {
    if (tab !== 'battle' || battlePhase !== 'arena' || showExitModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key >= '1' && e.key <= '4') {
        e.preventDefault();
        answerOption(Number(e.key) - 1);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        setShowExitModal(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tab, battlePhase, showExitModal, answerOption]);

  const useFiftyFifty = () => {
    if (!equipFifty || store.boosters.fifty <= 0 || usedFiftyOnQ.length > 0) return;
    const q = questions[qIdx];
    if (!q) return;
    const wrongIndices = [0, 1, 2, 3].filter((i) => i !== q.correctIndex).slice(0, 2);
    setUsedFiftyOnQ(wrongIndices);
    updateStore((prev) => ({
      ...prev,
      boosters: { ...prev.boosters, fifty: Math.max(0, prev.boosters.fifty - 1) },
    }));
  };

  // Dữ liệu Bảng xếp hạng Voxel Top 3 (ghép XP thật của người chơi)
  const voxelRankings = useMemo(() => {
    const rows = [
      { name: 'Mèo Khánh Linh', xp: 3890, sprite: 'cat' as const, isUser: false },
      { name: 'Cú Đức Huy', xp: 3420, sprite: 'owl' as const, isUser: false },
      { name: 'Cáo Minh Anh (Bạn)', xp: Math.max(stats.xp, 120), sprite: 'fox' as const, isUser: true },
      { name: 'Quốc Thái', xp: 2540, sprite: 'fox' as const, isUser: false },
      { name: 'Gia Bảo', xp: 1980, sprite: 'owl' as const, isUser: false },
    ];
    return rows.sort((a, b) => b.xp - a.xp);
  }, [stats.xp]);

  const totalStarsEarned = useMemo(
    () => Object.values(store.nodeStars).reduce((s, n) => s + n, 0),
    [store.nodeStars]
  );

  return (
    <div
      data-testid="leximap-adventure"
      className="min-h-screen w-full bg-[#EEF2F7] text-slate-900 dark:bg-[#0B0D14] dark:text-slate-100"
    >
      {/* macOS Window Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/75 backdrop-blur-xl dark:border-white/10 dark:bg-[#11141E]/85">
        <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onExit}
              aria-label="Thoát Bản đồ phiêu lưu"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 transition hover:bg-slate-100 active:scale-95 dark:border-white/10 dark:bg-white/5 dark:text-slate-200"
            >
              <ArrowLeft className="h-4 w-4" />
              <span className="hidden sm:inline">MasterVoca</span>
            </button>
            <div className="hidden items-center gap-1.5 sm:flex" aria-hidden="true">
              <span className="h-3 w-3 rounded-full bg-[#FF5F56]" />
              <span className="h-3 w-3 rounded-full bg-[#FFBD2E]" />
              <span className="h-3 w-3 rounded-full bg-[#27C93F]" />
            </div>
            <div className="flex items-center gap-2">
              <VoxelSpriteCanvas kind="fox" size={32} />
              <span className="text-[16px] font-black tracking-tight">LexiMap</span>
              <span className="rounded-md bg-blue-600/15 px-2 py-0.5 font-mono text-[10px] font-extrabold uppercase tracking-wider text-blue-600 dark:bg-blue-400/20 dark:text-blue-300">
                3D PIXEL
              </span>
            </div>
          </div>

          {/* Top Resource Pills */}
          <div className="flex items-center gap-2 text-xs font-extrabold tabular-nums">
            <span className="inline-flex items-center gap-1 rounded-full bg-orange-500/15 px-3 py-1.5 text-orange-600 dark:text-orange-300">
              <Flame className="h-3.5 w-3.5" />
              {stats.streak}D
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-3 py-1.5 text-rose-600 dark:text-rose-300">
              <Heart className="h-3.5 w-3.5 fill-current" />
              {hearts}/3
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-3 py-1.5 text-sky-600 dark:text-sky-300">
              <Gem className="h-3.5 w-3.5" />
              {formatInt(store.gems, locale)}
            </span>
          </div>
        </div>
      </header>

      {/* Main Workspace Grid: Sidebar + Content */}
      <div className="mx-auto grid max-w-[1360px] grid-cols-1 gap-5 px-4 py-5 sm:px-6 lg:grid-cols-[230px_1fr]">
        {/* Left Sidebar: Thế giới Voxel */}
        <aside className="flex flex-col justify-between gap-4">
          <div className="lm-bento p-3">
            <p className="px-3 pb-2 pt-1 font-mono text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
              Thế giới Voxel
            </p>
            <nav className="flex gap-1.5 overflow-x-auto lg:flex-col">
              {[
                { id: 'map' as const, label: 'Bản đồ Phiêu lưu', icon: <MapIcon className="h-4 w-4" /> },
                { id: 'battle' as const, label: 'Đấu trường 3D', icon: <Swords className="h-4 w-4" /> },
                { id: 'leaderboard' as const, label: 'Bảng xếp hạng', icon: <Trophy className="h-4 w-4" /> },
              ].map((item) => {
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`lm-nav-${item.id}`}
                    onClick={() => {
                      if (tab === 'battle' && battlePhase === 'arena' && item.id !== 'battle') {
                        setShowExitModal(true);
                        return;
                      }
                      setTab(item.id);
                    }}
                    className={`flex shrink-0 items-center gap-2.5 rounded-2xl px-3.5 py-2.5 text-left text-sm font-bold transition ${
                      active
                        ? 'bg-blue-600 text-white shadow-md shadow-blue-600/25'
                        : 'text-slate-600 hover:bg-slate-200/60 dark:text-slate-300 dark:hover:bg-white/5'
                    }`}
                  >
                    {item.icon}
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Mini Hero Card */}
          <div className="lm-bento hidden p-4 lg:block">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-400/20 to-amber-500/20">
                <VoxelSpriteCanvas kind="fox" size={44} />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-extrabold">Nhà Thám Hiểm</p>
                <p className="font-mono text-[11px] font-bold text-blue-600 dark:text-blue-400">
                  LV.{levelInfo.level} · {chapter.cefr}
                </p>
              </div>
            </div>
            <div className="mt-3">
              <div className="flex justify-between text-[11px] font-bold text-slate-500 tabular-nums">
                <span>XP</span>
                <span>{formatInt(stats.xp, locale)}</span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-sky-400 to-blue-600"
                  style={{ width: `${Math.min(100, Math.round(levelInfo.progress * 100))}%` }}
                />
              </div>
            </div>
          </div>
        </aside>

        {/* TAB 1: BẢN ĐỒ PHIÊU LƯU */}
        {tab === 'map' && (
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
            {/* Left 8 Cols: 3D Isometric Voxel Map */}
            <section className="lm-bento relative overflow-hidden p-5 xl:col-span-8">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h1 className="text-2xl font-black tracking-tight">Bản đồ Phiêu lưu</h1>
                    <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[11px] font-extrabold text-emerald-600 dark:text-emerald-300">
                      VOXEL 3D
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                    Chạm vào 8 đảo ải 3D Pixel để xem từ vựng, mở rương báu hoặc khiêu chiến Boss.
                  </p>
                </div>

                {/* Chuyển chặng (pagination cho toàn bộ 182 chủ đề thật) */}
                <div className="flex items-center gap-1.5 text-xs font-bold">
                  <button
                    type="button"
                    disabled={pageIdx <= 0}
                    onClick={() => {
                      setPageIdx((p) => Math.max(0, p - 1));
                      setSelectedNode(null);
                    }}
                    aria-label="Chặng trước"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white disabled:opacity-40 dark:border-white/10 dark:bg-white/5"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <span className="px-2 tabular-nums">
                    Chặng {pageIdx + 1}/{totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={pageIdx + 1 >= totalPages}
                    onClick={() => {
                      setPageIdx((p) => Math.min(totalPages - 1, p + 1));
                      setSelectedNode(null);
                    }}
                    aria-label="Chặng sau"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white disabled:opacity-40 dark:border-white/10 dark:bg-white/5"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Chapter Pills (4 cấp độ thật A1 -> C1) */}
              <div className="mt-3 flex flex-wrap gap-2">
                {ADVENTURE_CHAPTERS.map((ch) => {
                  const active = ch.band === band;
                  return (
                    <button
                      key={ch.band}
                      type="button"
                      data-testid={`lm-chapter-${ch.band}`}
                      onClick={() => {
                        setBand(ch.band);
                        setPageIdx(0);
                        setSelectedNode(null);
                      }}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-extrabold transition ${
                        active
                          ? 'text-white shadow-sm'
                          : 'bg-slate-200/70 text-slate-600 hover:bg-slate-300/70 dark:bg-white/5 dark:text-slate-300'
                      }`}
                      style={active ? { background: ch.accent } : undefined}
                    >
                      {ch.code} {ch.name} ({ch.cefr})
                    </button>
                  );
                })}
              </div>

              {/* 3D Voxel Stage + 8 Interactive Nodes */}
              <div className="relative mt-4 h-[460px] w-full overflow-hidden rounded-[22px] bg-gradient-to-b from-sky-200 via-teal-100 to-indigo-950 sm:h-[520px] dark:from-[#0E172A] dark:via-[#132038] dark:to-[#1E1038]">
                <canvas
                  ref={mapCanvasRef}
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                  style={{ imageRendering: 'pixelated' }}
                />

                {/* 8 Clickable Island Nodes */}
                {nodes.map((node) => {
                  const isSelected = selectedNode?.id === node.id;
                  const pillStyle =
                    node.kind === 'chest'
                      ? node.status === 'done'
                        ? 'bg-emerald-500 text-white border-emerald-200'
                        : 'bg-amber-400 text-slate-900 border-amber-200 lm-beacon'
                      : node.kind === 'boss'
                      ? 'bg-rose-600 text-white border-amber-300'
                      : node.status === 'done'
                      ? 'bg-emerald-500 text-white border-emerald-200'
                      : node.status === 'active'
                      ? 'bg-blue-600 text-white border-sky-200 lm-beacon'
                      : 'bg-slate-800/85 text-slate-300 border-slate-600';

                  return (
                    <button
                      key={node.id}
                      type="button"
                      data-testid={`lm-node-${node.index}`}
                      onClick={() => setSelectedNode(node)}
                      style={{ left: `${node.xPct}%`, top: `${node.yPct}%` }}
                      className={`group absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center focus:outline-none ${
                        isSelected ? 'z-20 scale-110' : 'z-10 hover:scale-105'
                      } transition-transform`}
                    >
                      <span
                        className={`flex h-12 w-12 items-center justify-center rounded-2xl border-2 shadow-lg ${pillStyle}`}
                      >
                        {node.kind === 'chest' ? (
                          <Gift className="h-5 w-5" />
                        ) : node.kind === 'boss' ? (
                          <Flame className="h-5 w-5" />
                        ) : node.status === 'done' ? (
                          <Check className="h-5 w-5 stroke-[3]" />
                        ) : node.status === 'active' ? (
                          <span className="font-mono text-xs font-black">GO!</span>
                        ) : (
                          <Lock className="h-4 w-4" />
                        )}
                      </span>
                      <span className="mt-1.5 max-w-[130px] truncate rounded-full bg-slate-900/80 px-2.5 py-0.5 text-[11px] font-bold text-white shadow backdrop-blur-sm">
                        {node.title}
                      </span>
                      {node.stars > 0 && node.kind !== 'chest' && (
                        <span className="mt-0.5 flex gap-0.5" aria-label={`${node.stars} sao`}>
                          {[0, 1, 2].map((i) => (
                            <Star
                              key={i}
                              className={`h-3 w-3 ${
                                i < node.stars ? 'fill-amber-400 text-amber-500' : 'text-slate-500'
                              }`}
                            />
                          ))}
                        </span>
                      )}
                    </button>
                  );
                })}

                {/* macOS Frosted-Glass Node Popover */}
                {selectedNode && (
                  <div
                    data-testid="lm-node-popover"
                    className="lm-bento absolute bottom-4 right-4 z-30 w-[min(92%,340px)] p-4 shadow-2xl"
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedNode(null)}
                      aria-label="Đóng thẻ đảo"
                      className="absolute right-3 top-3 rounded-full p-1 text-slate-400 hover:bg-slate-200/60 dark:hover:bg-white/10"
                    >
                      <X className="h-4 w-4" />
                    </button>

                    <div className="flex items-center gap-3">
                      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-900/10 dark:bg-white/10">
                        <VoxelSpriteCanvas
                          kind={
                            selectedNode.kind === 'chest'
                              ? selectedNode.status === 'done'
                                ? 'chest-open'
                                : 'chest'
                              : selectedNode.kind === 'boss'
                              ? 'dragon'
                              : 'fox'
                          }
                          size={50}
                        />
                      </div>
                      <div className="min-w-0 pr-5">
                        <p className="font-mono text-[10px] font-extrabold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                          {chapter.code} · {chapter.name} ({chapter.cefr})
                        </p>
                        <h3 className="truncate text-base font-black">{selectedNode.title}</h3>
                        <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                          {selectedNode.subtitle}
                        </p>
                      </div>
                    </div>

                    {selectedNode.topic && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {selectedNode.topic.words.slice(0, 4).map((w) => (
                          <span
                            key={w.id}
                            className="rounded-lg bg-slate-200/70 px-2 py-0.5 text-[11px] font-bold text-slate-700 dark:bg-white/10 dark:text-slate-200"
                          >
                            {w.word}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="mt-3 flex items-center justify-between text-xs font-extrabold">
                      <span className="text-amber-600 dark:text-amber-300">
                        +{selectedNode.rewardXp} XP · +{selectedNode.rewardGems} GEM
                      </span>
                      {selectedNode.kind === 'chest' ? (
                        <button
                          type="button"
                          data-testid="lm-open-chest"
                          disabled={selectedNode.status !== 'active'}
                          onClick={() => openChestNode(selectedNode)}
                          className="lm-voxel-btn lm-btn-amber px-4 py-2 text-xs"
                        >
                          {selectedNode.status === 'done' ? 'Đã mở' : 'Mở rương'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          data-testid="lm-enter-node"
                          disabled={selectedNode.status === 'locked'}
                          onClick={() => enterPrepForNode(selectedNode)}
                          className={`lm-voxel-btn px-4 py-2 text-xs ${
                            selectedNode.kind === 'boss' ? 'lm-btn-rose' : 'lm-btn-blue'
                          }`}
                        >
                          {selectedNode.status === 'locked' ? 'Bị khóa' : 'Vào ải ngay'}
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* Right 4 Cols: macOS Bento HUD */}
            <div className="space-y-4 xl:col-span-4">
              {/* Hero Profile Card */}
              <section className="lm-bento p-5">
                <div className="flex items-center gap-3.5">
                  <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-400/25 to-sky-400/20">
                    <VoxelSpriteCanvas kind="fox" size={56} />
                  </div>
                  <div>
                    <h2 className="text-lg font-black">Cáo Thám Hiểm</h2>
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      LV.{levelInfo.level} · {chapter.name}
                    </p>
                  </div>
                </div>
                <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs font-extrabold">
                  <div className="rounded-2xl bg-amber-500/10 py-2.5 text-amber-600 dark:text-amber-300">
                    <div className="text-lg font-black tabular-nums">{totalStarsEarned}</div>
                    <div>Sao ải</div>
                  </div>
                  <div className="rounded-2xl bg-sky-500/10 py-2.5 text-sky-600 dark:text-sky-300">
                    <div className="text-lg font-black tabular-nums">{formatInt(store.gems, locale)}</div>
                    <div>Đá quý</div>
                  </div>
                  <div className="rounded-2xl bg-orange-500/10 py-2.5 text-orange-600 dark:text-orange-300">
                    <div className="text-lg font-black tabular-nums">{stats.streak}</div>
                    <div>Chuỗi ngày</div>
                  </div>
                </div>
              </section>

              {/* Nhiệm vụ Voxel Hôm nay */}
              <section className="lm-bento p-5">
                <h3 className="text-sm font-black uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Nhiệm vụ Voxel Hôm nay
                </h3>
                <div className="mt-3 space-y-3 text-xs font-bold">
                  <div>
                    <div className="flex justify-between">
                      <span>Hoàn thành 1 đảo trên bản đồ</span>
                      <span className="text-emerald-600 dark:text-emerald-400">
                        {totalStarsEarned > 0 ? 'XONG!' : '0/1'}
                      </span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                      <div
                        className="h-full rounded-full bg-emerald-500"
                        style={{ width: totalStarsEarned > 0 ? '100%' : '15%' }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between">
                      <span>Thu thập 200 XP từ vựng</span>
                      <span className="tabular-nums">{Math.min(200, stats.xp)}/200</span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                      <div
                        className="h-full rounded-full bg-blue-500"
                        style={{ width: `${Math.min(100, Math.round((stats.xp / 200) * 100))}%` }}
                      />
                    </div>
                  </div>
                </div>
              </section>

              {/* Kho Vật phẩm Bổ trợ */}
              <section className="lm-bento p-5">
                <h3 className="text-sm font-black uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Kho Vật phẩm Bổ trợ
                </h3>
                <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs font-extrabold">
                  <div className="rounded-2xl bg-slate-100 p-3 dark:bg-white/5">
                    <Sparkles className="mx-auto h-5 w-5 text-sky-500" />
                    <div className="mt-1">50/50</div>
                    <div className="text-[11px] text-slate-500">×{store.boosters.fifty}</div>
                  </div>
                  <div className="rounded-2xl bg-slate-100 p-3 dark:bg-white/5">
                    <Shield className="mx-auto h-5 w-5 text-emerald-500" />
                    <div className="mt-1">Khiên</div>
                    <div className="text-[11px] text-slate-500">×{store.boosters.shield}</div>
                  </div>
                  <div className="rounded-2xl bg-slate-100 p-3 dark:bg-white/5">
                    <Zap className="mx-auto h-5 w-5 text-amber-500" />
                    <div className="mt-1">X2 XP</div>
                    <div className="text-[11px] text-slate-500">×{store.boosters.x2}</div>
                  </div>
                </div>
              </section>
            </div>
          </div>
        )}

        {/* TAB 2: ĐẤU TRƯỜNG 3D PIXEL VOXEL */}
        {tab === 'battle' && (
          <div className="space-y-4">
            {/* 2A. Chuẩn bị */}
            {battlePhase === 'pre' && (
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12" data-testid="lm-battle-pre">
                <section className="relative overflow-hidden rounded-[26px] bg-gradient-to-br from-indigo-950 via-purple-950 to-slate-900 p-6 text-white shadow-xl lg:col-span-8">
                  <p className="font-mono text-xs font-extrabold uppercase tracking-wider text-amber-300">
                    {chapter.code} · {battleNode?.title ?? 'Đấu trường Voxel'}
                  </p>
                  <div className="mt-5 grid grid-cols-3 items-center gap-3 text-center">
                    <div className="flex flex-col items-center">
                      <VoxelSpriteCanvas kind="fox" size={84} />
                      <p className="mt-2 font-black">Cáo Thám Hiểm</p>
                      <p className="text-xs text-sky-300">LV.{levelInfo.level} · 3 Tim</p>
                    </div>
                    <div>
                      <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-400 font-mono text-lg font-black text-slate-950">
                        VS
                      </span>
                      <p className="mt-2 text-xs font-bold text-white/75">6 Từ vựng thật</p>
                    </div>
                    <div className="flex flex-col items-center">
                      <VoxelSpriteCanvas kind="dragon" size={88} />
                      <p className="mt-2 font-black">Rồng Ngữ Pháp</p>
                      <p className="text-xs text-rose-300">1.000 HP</p>
                    </div>
                  </div>
                  <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
                    <span className="text-xs font-extrabold text-amber-300">
                      Phần thưởng: +{battleNode?.rewardXp ?? 120} XP · +{battleNode?.rewardGems ?? 20} GEM
                    </span>
                    <button
                      type="button"
                      data-testid="lm-start-battle"
                      onClick={startBattle}
                      className="lm-voxel-btn lm-btn-emerald inline-flex items-center gap-2 px-6 py-3 text-sm"
                    >
                      <Swords className="h-4 w-4" />
                      Bắt đầu trận đấu
                    </button>
                  </div>
                </section>

                {/* Trang bị bổ trợ */}
                <section className="lm-bento p-5 lg:col-span-4">
                  <h3 className="text-base font-black">Trang bị Bổ trợ 3D</h3>
                  <div className="mt-3 space-y-2.5 text-sm font-bold">
                    <label className="flex cursor-pointer items-center justify-between rounded-2xl bg-slate-100 p-3 dark:bg-white/5">
                      <span>🛡️ Khiên Bảo Vệ (×{store.boosters.shield})</span>
                      <input type="checkbox" checked={equipShield} onChange={(e) => setEquipShield(e.target.checked)} />
                    </label>
                    <label className="flex cursor-pointer items-center justify-between rounded-2xl bg-slate-100 p-3 dark:bg-white/5">
                      <span>✨ Gợi ý 50/50 (×{store.boosters.fifty})</span>
                      <input type="checkbox" checked={equipFifty} onChange={(e) => setEquipFifty(e.target.checked)} />
                    </label>
                    <label className="flex cursor-pointer items-center justify-between rounded-2xl bg-slate-100 p-3 dark:bg-white/5">
                      <span>⚡ Thuốc X2 XP (×{store.boosters.x2})</span>
                      <input type="checkbox" checked={equipX2} onChange={(e) => setEquipX2(e.target.checked)} />
                    </label>
                  </div>
                </section>
              </div>
            )}

            {/* 2B. Trong trận */}
            {battlePhase === 'arena' && questions[qIdx] && (() => {
              const q = questions[qIdx];
              return (
                <div className="space-y-4" data-testid="lm-battle-arena">
                  {/* Combat HUD */}
                  <div className="lm-bento flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs font-extrabold">
                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center gap-1 text-rose-500">
                        {Array.from({ length: 3 }, (_, i) => (
                          <Heart
                            key={i}
                            className={`h-4 w-4 ${i < hearts ? 'fill-current' : 'opacity-25'}`}
                          />
                        ))}
                      </span>
                      <span className="rounded-full bg-amber-400/20 px-2.5 py-1 text-amber-600 dark:text-amber-300">
                        COMBO ×{combo}
                      </span>
                      <span className="text-slate-500 tabular-nums">
                        Câu {qIdx + 1}/{questions.length}
                      </span>
                    </div>

                    <div className="flex flex-1 items-center gap-3 sm:max-w-xs">
                      <div className="h-3 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-rose-500 to-amber-500 transition-all"
                          style={{ width: `${Math.round((bossHp / 1000) * 100)}%` }}
                        />
                      </div>
                      <span className="font-mono text-[11px] tabular-nums">{bossHp}/1000 HP</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowExitModal(true)}
                      aria-label="Thoát trận"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-slate-200/70 text-slate-600 hover:bg-rose-500/20 hover:text-rose-500 dark:bg-white/10 dark:text-slate-300"
                    >
                      <Flag className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Live 2D Voxel Battle Diorama */}
                  <VoxelBattleDiorama shieldOn={shieldActive} fx={fx} />

                  {/* Question Card */}
                  <section className="lm-bento p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={!equipFifty || store.boosters.fifty <= 0 || usedFiftyOnQ.length > 0}
                          onClick={useFiftyFifty}
                          className="lm-voxel-btn lm-btn-amber px-3 py-1.5 text-xs"
                        >
                          50/50 (×{store.boosters.fifty})
                        </button>
                        <button
                          type="button"
                          onClick={() => setShieldActive((s) => !s)}
                          disabled={store.boosters.shield <= 0 && !shieldActive}
                          className="lm-voxel-btn lm-btn-neutral px-3 py-1.5 text-xs"
                        >
                          Khiên: {shieldActive ? 'Bật' : 'Tắt'}
                        </button>
                      </div>
                      <span className="text-xs font-semibold text-slate-400">Phím 1–4 để chọn nhanh</span>
                    </div>

                    <div className="mt-4 text-center">
                      <div className="inline-flex items-center gap-3">
                        <h2 className="text-3xl font-black tracking-tight sm:text-4xl">{q.word}</h2>
                        <button
                          type="button"
                          onClick={() => soundService.speakWord(q.word)}
                          aria-label="Nghe phát âm"
                          className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-blue-600/15 text-blue-600 transition hover:bg-blue-600 hover:text-white dark:text-blue-300"
                        >
                          <Volume2 className="h-5 w-5" />
                        </button>
                      </div>
                      {q.ipa && <p className="mt-1 font-mono text-sm text-slate-500">{q.ipa}</p>}
                      {q.example && (
                        <p className="mx-auto mt-1 max-w-xl text-xs font-medium text-slate-500 dark:text-slate-400">
                          “{q.example}”
                        </p>
                      )}
                    </div>

                    <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {q.options.map((opt, i) => {
                        const eliminated = usedFiftyOnQ.includes(i);
                        return (
                          <button
                            key={i}
                            type="button"
                            data-testid={`lm-ans-${i}`}
                            disabled={eliminated}
                            onClick={() => answerOption(i)}
                            className="lm-voxel-btn lm-btn-neutral flex items-center gap-3 px-4 py-3.5 text-left text-sm"
                          >
                            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-200/80 font-mono text-xs font-black text-slate-700 dark:bg-white/10 dark:text-slate-200">
                              {i + 1}
                            </span>
                            <span className="leading-snug">{opt}</span>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                </div>
              );
            })()}

            {/* 2C. Chiến thắng */}
            {battlePhase === 'victory' && (
              <section className="lm-bento mx-auto max-w-lg p-8 text-center" data-testid="lm-victory">
                <div className="mx-auto flex h-24 w-24 items-center justify-center">
                  <VoxelSpriteCanvas kind="chest-open" size={92} />
                </div>
                <div className="mt-2 flex justify-center gap-2">
                  {[0, 1, 2].map((i) => (
                    <Star key={i} className="h-8 w-8 fill-amber-400 text-amber-500" />
                  ))}
                </div>
                <h2 className="mt-3 text-2xl font-black">Chiến thắng Voxel Huy hoàng!</h2>
                <div className="mt-4 grid grid-cols-3 gap-2 text-xs font-extrabold">
                  <div className="rounded-2xl bg-amber-500/15 py-3 text-amber-600 dark:text-amber-300">
                    +{earnedXp} XP
                  </div>
                  <div className="rounded-2xl bg-sky-500/15 py-3 text-sky-600 dark:text-sky-300">
                    +{earnedGems} GEM
                  </div>
                  <div className="rounded-2xl bg-emerald-500/15 py-3 text-emerald-600 dark:text-emerald-300">
                    {questions.length > 0 ? Math.round((correctCount / questions.length) * 100) : 100}%
                  </div>
                </div>
                <div className="mt-6 flex justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => setTab('map')}
                    className="lm-voxel-btn lm-btn-emerald inline-flex items-center gap-2 px-5 py-3 text-sm"
                  >
                    Tiếp tục bản đồ
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={startBattle}
                    className="lm-voxel-btn lm-btn-neutral px-5 py-3 text-sm"
                  >
                    Đấu lại
                  </button>
                </div>
              </section>
            )}

            {/* 2D. Thất bại */}
            {battlePhase === 'defeat' && (
              <section className="lm-bento mx-auto max-w-lg p-8 text-center" data-testid="lm-defeat">
                <div className="mx-auto flex h-24 w-24 items-center justify-center">
                  <VoxelSpriteCanvas kind="fox" size={88} />
                </div>
                <h2 className="mt-2 text-2xl font-black">Chưa vượt qua lần này!</h2>
                {missedWords.length > 0 && (
                  <div className="mt-4 rounded-2xl bg-rose-500/10 p-4 text-left text-xs font-bold">
                    <p className="mb-2 text-rose-600 dark:text-rose-300">Từ cần ôn (đã thêm vào Sổ tay):</p>
                    <ul className="space-y-1">
                      {missedWords.map((m, i) => (
                        <li key={i}>
                          <strong>{m.word}</strong> — {m.meaning}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <div className="mt-6 flex justify-center gap-3">
                  <button
                    type="button"
                    onClick={startBattle}
                    className="lm-voxel-btn lm-btn-blue px-5 py-3 text-sm"
                  >
                    Thử lại ngay
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('map')}
                    className="lm-voxel-btn lm-btn-neutral px-5 py-3 text-sm"
                  >
                    Về bản đồ
                  </button>
                </div>
              </section>
            )}
          </div>
        )}

        {/* TAB 3: BẢNG XẾP HẠNG VOXEL TOP 3 */}
        {tab === 'leaderboard' && (
          <div className="space-y-5" data-testid="lm-leaderboard">
            <section className="lm-bento p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-mono text-xs font-extrabold uppercase tracking-wider text-sky-500">
                    TOP 3 BẢNG VÀNG VOXEL
                  </p>
                  <h2 className="text-2xl font-black">Giải Đấu Kim Cương</h2>
                </div>
                <div className="flex flex-wrap gap-1.5 text-[11px] font-extrabold">
                  {['Đồng', 'Bạc', 'Vàng', 'Ngọc Lục Bảo', 'Kim Cương'].map((tier, idx) => (
                    <span
                      key={tier}
                      className={`rounded-full px-3 py-1 ${
                        idx === 4
                          ? 'bg-sky-500 text-white'
                          : 'bg-slate-200/70 text-slate-500 dark:bg-white/10 dark:text-slate-300'
                      }`}
                    >
                      {tier}
                    </span>
                  ))}
                </div>
              </div>

              {/* Podium Top 3 */}
              <div className="mt-6 grid grid-cols-3 items-end gap-3 text-center">
                {[voxelRankings[1], voxelRankings[0], voxelRankings[2]].map((r, pos) => {
                  const rankNum = pos === 1 ? 1 : pos === 0 ? 2 : 3;
                  const heightClass = pos === 1 ? 'h-32 bg-amber-400/25' : pos === 0 ? 'h-24 bg-slate-400/20' : 'h-20 bg-orange-400/20';
                  return (
                    <div key={r.name} className="flex flex-col items-center">
                      <VoxelSpriteCanvas kind={r.sprite} size={pos === 1 ? 74 : 60} />
                      <p className="mt-1 truncate max-w-full text-xs font-black sm:text-sm">{r.name}</p>
                      <p className="font-mono text-xs font-bold text-slate-500 tabular-nums">
                        {formatInt(r.xp, locale)} XP
                      </p>
                      <div className={`mt-2 flex w-full items-center justify-center rounded-t-2xl font-mono text-xl font-black ${heightClass}`}>
                        #{rankNum}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Ranked list */}
              <div className="mt-6 divide-y divide-slate-200/70 dark:divide-white/10">
                {voxelRankings.map((r, idx) => (
                  <div
                    key={r.name}
                    className={`flex items-center justify-between py-3 text-sm font-bold ${
                      r.isUser ? 'text-blue-600 dark:text-blue-400' : ''
                    }`}
                  >
                    <span>
                      <span className="mr-3 font-mono">#{idx + 1}</span>
                      {r.name}
                    </span>
                    <span className="tabular-nums">{formatInt(r.xp, locale)} XP</span>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}
      </div>

      {/* Exit Confirmation Modal */}
      {showExitModal && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="lm-bento w-full max-w-sm p-6 text-center shadow-2xl">
            <h3 className="text-xl font-black">Rời khỏi đấu trường?</h3>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              Tiến trình trận đấu hiện tại và chuỗi Combo sẽ bị đặt lại.
            </p>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setShowExitModal(false)}
                className="lm-voxel-btn lm-btn-blue flex-1 py-2.5 text-xs"
              >
                Ở lại chiến đấu
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowExitModal(false);
                  setBattlePhase('pre');
                  setTab('map');
                }}
                className="lm-voxel-btn lm-btn-neutral flex-1 py-2.5 text-xs text-rose-500"
              >
                Vẫn thoát trận
              </button>
            </div>
          </div>
        </div>
      )}

      {/* macOS Frosted-Glass Toast */}
      {toast && (
        <div
          role="status"
          data-testid="lm-toast"
          className="lm-bento fixed right-5 top-20 z-50 flex w-[min(92vw,340px)] items-center gap-3 p-3.5 shadow-2xl"
        >
          <VoxelSpriteCanvas kind={toast.sprite} size={42} />
          <div className="min-w-0">
            <p className="truncate text-sm font-black">{toast.title}</p>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{toast.body}</p>
          </div>
        </div>
      )}
    </div>
  );
}
