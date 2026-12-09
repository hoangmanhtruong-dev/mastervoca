'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { GAMES } from '@/games/registry';
import type { GameAgeGroup, GameDefinition, GameId } from '@/games/types';
import type { LevelBand, Topic, UserStats, VocabWord } from '@/types/vocab';
import { LEVEL_BANDS } from '@/data/vocabData';
import { useLocale } from '@/i18n/LocaleProvider';
import { loadFavoriteGames, toggleFavoriteGame } from '@/lib/learning/favorites';
import { filterCatalog, GROUP_ORDER, GROUP_TAB_KEY, GROUP_TAG_KEY, gameGroup, groupCounts, needsSource, RULE_PILLS, type GameGroup } from '@/lib/games/gameCatalog';
import { topicGameSupport, type TopicGameSupport } from '@/lib/games/gameSupport';
import { topicProgress } from '@/lib/learning/learn';
import { DEFAULT_FILTER, filterHardWords } from '@/lib/learning/notebook';
import { personalRecords } from '@/lib/dashboard/records';
import { AGE_GROUP_LABELS, loadArenaMeta, PIXEL_ARENA_IDS, type PixelArenaId, type PixelArenaMeta } from '@/lib/games/pixelArenaMeta';
import { FEATURED, GAME_COLOR } from '@/config/gameColors';
import { isProFeatureEnabled } from '@/config/features';
import { rankFeatured } from '@/lib/games/gameRank';
import { Widget } from '@/components/widgets/primitives';
import { WeeklyBossBanner } from '@/components/three/QuickPracticeShowcase';
import { Drawer } from '@/components/widgets/Drawer';
import { Compass, Crown, Flame, Gamepad2, Heart, Lock, Play, Rocket, Search, Trophy, Zap } from 'lucide-react';

interface GameLauncherProps {
  /** Game chọn sẵn khi mở sảnh */
  selected: GameId;
  isPro: boolean;
  topics: Topic[];
  stats: UserStats;
  band: LevelBand;
  onSelectBand: (band: LevelBand) => void;
  lockedTopicIds: Set<string>;
  /** Chơi một game chọn chủ đề với bộ từ đã chọn (topic = null nếu là từ khó trong Sổ tay) */
  onLaunch: (game: GameDefinition, words: VocabWord[], topic: Topic | null) => void;
  /** Chơi chế độ đặc biệt (không cần chọn nguồn từ) */
  onLaunchSpecial: (game: GameDefinition) => void;
  onLockedClick: () => void;
  /** Có khi backend đã cấu hình */
  onOpenLeaderboard?: () => void;
}

type SourceKey = 'hard' | 'resume' | `topic:${string}`;
type Size = 'big' | 'wide' | 'small';

const LAST_SOURCE_KEY = 'study_voca_last_source';
const SINGLE_CLICK_MS = 220;

const NOUN: Record<TopicGameSupport['kind'], string> = {
  words: 'từ',
  phrases: 'cụm từ đi kèm',
  sentences: 'câu ví dụ dùng được',
  spellable: 'từ chỉ gồm chữ cái',
  gridable: 'từ ghép được vào lưới',
};

const PIXEL_GRID_BG: React.CSSProperties = {
  backgroundImage:
    'linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)',
  backgroundSize: '14px 14px',
};

const chip = (active: boolean) =>
  `inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[12px] font-extrabold tabular-nums transition active:scale-[0.98] ${
    active
      ? 'border-[var(--pill-on-bg)] bg-[var(--pill-on-bg)] text-[var(--pill-on-fg)] shadow-2xs'
      : 'border-line bg-surface text-muted hover:border-ink/30 hover:text-ink'
  }`;

const GAME_POSTER_SCENE: Record<GameId, { emojis: string; grad: string }> = {
  falling: { emojis: '☄️🔫🤖', grad: 'from-[#312E81] via-[#5B21B6] to-[#EC4899]' },
  classic: { emojis: '🚀⌨️✨', grad: 'from-[#1E3A8A] via-[#2563EB] to-[#38BDF8]' },
  quiz: { emojis: '🧠⚡🏆', grad: 'from-[#1D4ED8] via-[#3B82F6] to-[#06B6D4]' },
  'flip-match': { emojis: '❓🃏💎', grad: 'from-[#9D174D] via-[#EC4899] to-[#A855F7]' },
  'listen-shoot': { emojis: '🎧📡💥', grad: 'from-[#0F766E] via-[#06B6D4] to-[#3B82F6]' },
  cloze: { emojis: '📜✏️✨', grad: 'from-[#4338CA] via-[#6366F1] to-[#38BDF8]' },
  'true-false': { emojis: '✅⚡❌', grad: 'from-[#047857] via-[#10B981] to-[#34D399]' },
  'letter-stack': { emojis: '🧱🔤⭐', grad: 'from-[#B45309] via-[#F59E0B] to-[#FDE047]' },
  whack: { emojis: '🐹🔨🌿', grad: 'from-[#15803D] via-[#22C55E] to-[#854D0E]' },
  'balloon-rescue': { emojis: '🎈☁️🏝️', grad: 'from-[#0369A1] via-[#38BDF8] to-[#F59E0B]' },
  bridge: { emojis: '🌉🧱🦊', grad: 'from-[#92400E] via-[#D97706] to-[#38BDF8]' },
  slice: { emojis: '⚔️🍉✨', grad: 'from-[#9A3412] via-[#F97316] to-[#FACC15]' },
  'lane-runner': { emojis: '🏎️🏁🔥', grad: 'from-[#1E3A8A] via-[#2563EB] to-[#0284C7]' },
  'word-grid': { emojis: '🧩🔎🌟', grad: 'from-[#6D28D9] via-[#8B5CF6] to-[#EC4899]' },
  endless: { emojis: '🗼🛡️🔥', grad: 'from-[#064E3B] via-[#059669] to-[#0D9488]' },
  wordle: { emojis: '🏛️🔐💎', grad: 'from-[#312E81] via-[#4F46E5] to-[#7C3AED]' },
  garden: { emojis: '🌻🐝💧', grad: 'from-[#15803D] via-[#4ADE80] to-[#FDE047]' },
  'weekly-boss': { emojis: '🐉🔥⚔️', grad: 'from-[#3B0764] via-[#6D28D9] to-[#EA580C]' },
  adventure: { emojis: '🏝️🗺️👑', grad: 'from-[#0F766E] via-[#14B8A6] to-[#38BDF8]' },
};

const ageRangeBadge = (groups: readonly GameAgeGroup[]): string => {
  if (groups.length === 0) return '0–10';
  const min = groups[0] === 0 ? 0 : groups[0] === 1 ? 4 : 7;
  const last = groups[groups.length - 1];
  const max = last === 0 ? 3 : last === 1 ? 6 : 10;
  return `${min}–${max}`;
};

/**
 * Trang Chơi: hàng chế độ nổi bật dạng widget lớn nhỏ xen kẽ, phần còn lại sau "Xem tất cả".
 * Bấm một lần để chọn và mở bảng chọn nguồn từ (trượt từ phải); bấm đúp để chơi ngay với nguồn từ dùng gần nhất.
 */
export const GameLauncher: React.FC<GameLauncherProps> = ({ selected, isPro, topics, stats, band, onSelectBand, lockedTopicIds, onLaunch, onLaunchSpecial, onLockedClick, onOpenLeaderboard }) => {
  const { t } = useLocale();
  const proEnabled = isProFeatureEnabled();
  const [gameId, setGameId] = useState<GameId>(selected);
  const [drawer, setDrawer] = useState(false);
  const [group, setGroup] = useState<GameGroup | 'all'>('all');
  const [ageFilter, setAgeFilter] = useState<'all' | GameAgeGroup>('all');
  const [query, setQuery] = useState('');
  const [proOnly, setProOnly] = useState(false);
  const [favOnly, setFavOnly] = useState(false);
  const [favs, setFavs] = useState<string[]>([]);
  const [arenaMetaMap, setArenaMetaMap] = useState<Partial<Record<PixelArenaId, PixelArenaMeta>>>({});
  const [showAll, setShowAll] = useState(false);
  const [sourceKey, setSourceKey] = useState<SourceKey | null>(null);
  const clickTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- đọc localStorage (hệ thống ngoài) sau hydration
    setFavs(loadFavoriteGames());
    const nextMeta: Partial<Record<PixelArenaId, PixelArenaMeta>> = {};
    for (const id of PIXEL_ARENA_IDS) {
      nextMeta[id] = loadArenaMeta(id);
    }
    setArenaMetaMap(nextMeta);
    try {
      const last = localStorage.getItem(LAST_SOURCE_KEY);
      if (last) setSourceKey(last as SourceKey);
    } catch {
      // bỏ qua
    }
    return () => {
      if (clickTimer.current) clearTimeout(clickTimer.current);
    };
  }, []);

  const game = GAMES.find((g) => g.id === gameId) ?? GAMES[0];
  const grp = gameGroup(game);
  const done = useMemo(() => new Set(stats.completedWordIds), [stats.completedWordIds]);
  const counts = groupCounts(GAMES);
  const baseVisible = filterCatalog(GAMES, { group, query, proOnly, favOnly, favs }, t);
  const visible =
    ageFilter === 'all'
      ? baseVisible
      : baseVisible.filter((g) => g.tier === 'quick' && g.ageGroups.includes(ageFilter));
  const filtering = query.trim() !== '' || group !== 'all' || proOnly || favOnly || ageFilter !== 'all';

  // Nguồn từ có thể chọn
  const allWords = useMemo(() => topics.flatMap((tp) => tp.words), [topics]);
  const hardWords = useMemo(() => filterHardWords(allWords, stats, DEFAULT_FILTER), [allWords, stats]);
  const resume = useMemo(() => {
    const learning = topics
      .filter((tp) => !lockedTopicIds.has(tp.id))
      .map((tp) => ({ tp, p: topicProgress(tp, done) }))
      .filter((x) => x.p.status === 'learning')
      .sort((a, b) => b.p.pct - a.p.pct)[0];
    return learning ?? null;
  }, [topics, lockedTopicIds, done]);
  const bandTopics = topics.filter((tp) => tp.band === band);

  const supportFor = (g: GameDefinition, words: VocabWord[]) => topicGameSupport(g.id, words);
  const resolve = (key: SourceKey): { words: VocabWord[]; topic: Topic | null; locked: boolean } | null => {
    if (key === 'hard') return { words: hardWords, topic: null, locked: false };
    if (key === 'resume') return resume ? { words: resume.tp.words, topic: resume.tp, locked: false } : null;
    const tp = topics.find((x) => `topic:${x.id}` === key);
    return tp ? { words: tp.words, topic: tp, locked: lockedTopicIds.has(tp.id) } : null;
  };
  const usableFor = (g: GameDefinition, key: SourceKey): boolean => {
    const r = resolve(key);
    return !!r && !r.locked && supportFor(g, r.words).ok;
  };
  // Nguồn thực dùng cho một game: nguồn dùng gần nhất nếu còn hợp lệ, không thì chủ đề đang học dở, rồi chủ đề đầu tiên dùng được của cấp độ
  const effectiveFor = (g: GameDefinition): SourceKey | null => {
    if (!needsSource(g)) return null;
    if (sourceKey && usableFor(g, sourceKey)) return sourceKey;
    if (resume && usableFor(g, 'resume')) return 'resume';
    const first = bandTopics.find((tp) => usableFor(g, `topic:${tp.id}`));
    return first ? `topic:${first.id}` : usableFor(g, 'hard') ? 'hard' : null;
  };
  const effective = effectiveFor(game);
  const source = effective ? resolve(effective) : null;

  const rememberSource = (key: SourceKey) => {
    setSourceKey(key);
    try {
      localStorage.setItem(LAST_SOURCE_KEY, key);
    } catch {
      // bỏ qua
    }
  };

  const launchGame = (g: GameDefinition) => {
    if (!needsSource(g)) return onLaunchSpecial(g);
    const key = effectiveFor(g);
    const r = key ? resolve(key) : null;
    if (key && r) {
      rememberSource(key);
      onLaunch(g, r.words, r.topic);
    }
  };

  // Bấm một lần: chọn game rồi mở bảng nguồn từ sau một nhịp (chờ xem có bấm đúp không). Bấm đúp: chơi ngay.
  const pickGame = (g: GameDefinition) => {
    setGameId(g.id);
    if (clickTimer.current) clearTimeout(clickTimer.current);
    clickTimer.current = setTimeout(() => setDrawer(true), SINGLE_CLICK_MS);
  };
  const quickPlay = (g: GameDefinition) => {
    if (clickTimer.current) clearTimeout(clickTimer.current);
    setGameId(g.id);
    setDrawer(false);
    launchGame(g);
  };

  const launchLocked = proEnabled && game.access === 'pro' && !isPro;
  const records = personalRecords(stats);
  const specialInfo = (): { lines: string[]; best?: [string, string | number] } => {
    if (game.source === 'learned') return { lines: [t('Dùng các từ bạn đã học. Chưa đủ 10 từ thì lấy từ cấp độ đang chọn.')], best: [t('Kỷ lục'), records.endless] };
    if (game.id === 'weekly-boss') return { lines: [t('Trùm tuần này hỏi những từ bạn sai nhiều nhất trong tuần.')], best: [t('Điểm trùm cao nhất'), records.bossBest] };
    if (game.id === 'wordle') return { lines: [t('Mỗi ngày một từ theo cấp độ, cả thế giới cùng một từ. Giữ chuỗi ngày thắng.')] };
    if (game.id === 'garden') return { lines: [t('Mỗi từ đã học là một cây, tưới đúng hạn để cây lớn. Đây chính là ôn tập ngắt quãng.')], best: [t('Từ đã thuộc'), records.learned] };
    return { lines: [t('Lấy từ toàn bộ kho từ vựng, mỗi chủ đề là một đảo với 5 chặng.')] };
  };

  const toggleFav = (id: string) => setFavs((cur) => toggleFavoriteGame(cur, id));
  const reason = (r: TopicGameSupport) => t('Chưa đủ {noun}: có {have}, cần {need}.', { noun: t(NOUN[r.kind]), have: r.have, need: r.need });

  // Hàng nổi bật: game yêu thích được ghim lên đầu, rồi đến danh sách nổi bật mặc định; tối đa 8 ô
  const byId = (id: GameId) => GAMES.find((g) => g.id === id);
  const flagshipArenas: GameDefinition[] = PIXEL_ARENA_IDS.map((id) => byId(id)).filter((g): g is GameDefinition => !!g);
  // Trò chơi nhiều lượt nhất chiếm ô lớn (2×2), ít chơi thì ô nhỏ (1×1)
  const featured: GameDefinition[] = rankFeatured(stats.gamePlays, favs, FEATURED.map((f) => f.id), GAMES.map((g) => g.id), FEATURED.length)
    .map((id) => byId(id as GameId))
    .filter((g): g is GameDefinition => !!g);
  const rest = GAMES.filter((g) => !featured.includes(g));

  const favButton = (g: GameDefinition, tint?: string) => {
    const fav = favs.includes(g.id);
    return (
      <button
        type="button"
        onClick={() => toggleFav(g.id)}
        aria-pressed={fav}
        aria-label={fav ? t('Bỏ yêu thích {name}', { name: t(g.nameKey) }) : t('Yêu thích {name}', { name: t(g.nameKey) })}
        className="pointer-events-auto relative z-[2] flex h-11 w-11 items-center justify-center rounded-full transition hover:bg-black/10 active:scale-90"
        style={tint ? { color: tint } : undefined}
      >
        <Heart aria-hidden className={`h-5 w-5 ${fav ? 'fill-current' : ''}`} />
      </button>
    );
  };

  const tile = (g: GameDefinition, size: Size, i: number, solid: boolean) => {
    const col = GAME_COLOR[g.id];
    const scene = GAME_POSTER_SCENE[g.id];
    const isSel = g.id === game.id;
    const locked = proEnabled && g.access === 'pro' && !isPro;
    const sizeCls = size === 'big' ? 'c2 r2' : size === 'wide' ? 'c2' : '';
    const ink = solid ? col.ink : undefined;
    const footer = isSel ? t('Đang chọn ✓') : needsSource(g) ? t('Chọn →') : `${t('Chơi ngay')} ▶`;
    const gg = gameGroup(g);
    const voxelStyle: React.CSSProperties | undefined = solid
      ? {
          background: col.bg,
          color: col.ink,
          borderColor: 'rgba(0,0,0,0.14)',
        }
      : undefined;

    return (
      <li key={g.id} className={`${sizeCls} flex`}>
        <Widget
          i={Math.min(i, 12)}
          className={`group flex w-full flex-col overflow-hidden rounded-2xl! border p-3.5! shadow-xs transition hover:-translate-y-0.5 hover:shadow-sm ${
            solid
              ? isSel
                ? 'ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--bg)]'
                : ''
              : isSel
              ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/20'
              : 'border-line'
          }`}
          style={voxelStyle}
          dataset={{ game: g.id }}
        >
          <button
            type="button"
            data-testid="game-card"
            data-selected={isSel}
            aria-pressed={isSel}
            aria-label={t(g.nameKey)}
            onClick={() => pickGame(g)}
            onDoubleClick={() => quickPlay(g)}
            className="absolute inset-0 z-0 rounded-2xl"
          />

          <div className="pointer-events-none relative z-[1] flex h-full flex-col gap-3">
            {/* Top Poster Visual Stage */}
            <div
              className={`relative flex items-center justify-center overflow-hidden rounded-xl border border-black/15 bg-gradient-to-br ${scene.grad} ${
                size === 'big' ? 'min-h-[140px] px-4 py-4' : 'min-h-[90px] px-3 py-3'
              }`}
            >
              <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[0.12]" style={PIXEL_GRID_BG} />

              <span
                aria-hidden
                className="absolute left-2 top-2 rounded-lg border border-white/25 bg-black/35 px-2 py-0.5 text-[10px] font-black tabular-nums text-white"
              >
                {ageRangeBadge(g.ageGroups)}t
              </span>

              <div className="absolute right-1.5 top-1.5 flex items-center gap-1">
                {locked && (
                  <span
                    data-testid="pro-badge"
                    data-locked
                    className="inline-flex items-center gap-1 rounded-lg border border-black/50 bg-[#1c1008]/90 px-2 py-0.5 text-[10px] font-black text-amber-300"
                  >
                    <Lock aria-hidden className="h-2.5 w-2.5" />
                    PRO
                  </span>
                )}
                <div className="rounded-full bg-black/25 backdrop-blur-xs">{favButton(g, '#ffffff')}</div>
              </div>

              <div className="relative z-[1] flex items-center gap-2.5">
                <span
                  className="app-icon rounded-xl! border border-black/20 shadow-xs transition-transform group-hover:-translate-y-0.5"
                  style={{
                    background: col.bg,
                    color: col.ink,
                    width: size === 'big' ? 54 : 42,
                    height: size === 'big' ? 54 : 42,
                  }}
                >
                  <g.icon aria-hidden className={size === 'big' ? 'h-6 w-6' : 'h-5 w-5'} />
                </span>
                <span
                  aria-hidden
                  className={`select-none tracking-wide ${
                    size === 'big' ? 'text-[32px]' : 'text-[22px]'
                  }`}
                >
                  {scene.emojis}
                </span>
              </div>
            </div>

            {/* Bottom Clean Poster Info + 1-Tap Play */}
            <div className="mt-auto flex flex-col">
              <div className="flex items-center gap-1.5">
                <p
                  className="widget-label inline-flex items-center rounded-lg border px-2 py-0.5 text-[10px]! font-extrabold! tracking-[0.06em]!"
                  style={
                    solid
                      ? {
                          color: col.ink,
                          borderColor: `color-mix(in srgb, ${col.ink} 24%, transparent)`,
                          background: `color-mix(in srgb, ${col.ink} 12%, transparent)`,
                        }
                      : {
                          color: 'var(--ink-soft)',
                          borderColor: 'var(--line)',
                          background: 'var(--soft)',
                        }
                  }
                >
                  {t(GROUP_TAG_KEY[gg])}
                </p>
              </div>
              <p className={`mt-1.5 font-extrabold leading-tight tracking-[-0.02em] ${size === 'big' ? 'text-[26px] sm:text-[30px]' : size === 'wide' ? 'text-[20px]' : 'text-[16.5px]'}`}>
                {t(g.nameKey)}
              </p>
              {size === 'big' && (
                <ul className="mt-2 flex flex-wrap gap-1.5" aria-hidden>
                  {RULE_PILLS[g.id].map((p) => (
                    <li
                      key={p}
                      className="rounded-lg border px-2 py-0.5 text-[11px] font-bold"
                      style={{
                        borderColor: `color-mix(in srgb, ${col.ink} 24%, transparent)`,
                        background: `color-mix(in srgb, ${col.ink} 14%, transparent)`,
                      }}
                    >
                      {t(p)}
                    </li>
                  ))}
                </ul>
              )}

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  quickPlay(g);
                }}
                className={`pointer-events-auto relative z-[2] mt-3 inline-flex h-9 w-full items-center justify-center rounded-xl border px-4 text-[12.5px] font-extrabold transition hover:brightness-105 active:scale-[0.98] ${
                  solid
                    ? ''
                    : isSel
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                    : 'border-line bg-soft text-ink'
                }`}
                style={
                  solid
                    ? {
                        borderColor: `color-mix(in srgb, ${col.ink} 28%, transparent)`,
                        background: `color-mix(in srgb, ${col.ink} 16%, transparent)`,
                        color: ink,
                      }
                    : undefined
                }
              >
                {footer}
              </button>
            </div>
          </div>
        </Widget>
      </li>
    );
  };

  const sourceRowCls = (active: boolean, disabled: boolean) =>
    `flex w-full items-center justify-between gap-2 rounded-xl border p-3 text-left text-[13.5px] transition ${
      disabled
        ? 'cursor-not-allowed border-line/60 bg-soft opacity-50'
        : active
        ? 'border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_12%,transparent)] text-ink active:scale-[0.99]'
        : 'border-line bg-soft text-ink hover:border-ink/30 active:scale-[0.99]'
    }`;

  const resetFilters = () => {
    setQuery('');
    setGroup('all');
    setProOnly(false);
    setFavOnly(false);
    setAgeFilter('all');
  };

  const gcol = GAME_COLOR[game.id];
  const activeBandInfo = LEVEL_BANDS.find((b) => b.id === band);
  const activeSourceLabel =
    source?.topic?.title ??
    (effective === 'hard'
      ? t('Từ khó trong Sổ tay ({n} từ)', { n: hardWords.length })
      : resume?.tp.title ?? bandTopics[0]?.title ?? t('Sẵn sàng khởi hành'));

  return (
    <section className="flex h-full min-h-0 flex-col gap-3 overflow-hidden">
      {/* Compact Top Header + Filter Bar (shrink-0) */}
      <div className="shrink-0 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-line bg-surface px-3.5 py-2.5 shadow-xs">
          <div className="flex min-w-0 flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent)]/30 bg-[var(--accent)]/12 px-2.5 py-0.5 text-[11px] font-black uppercase tracking-wider text-[var(--accent)]">
              <Gamepad2 aria-hidden className="h-3.5 w-3.5" />
              {t('Game vui')}
            </span>
            <h1 className="text-[19px] font-extrabold leading-tight tracking-[-0.025em] sm:text-[22px]">
              {t('Đấu trường Từ vựng ({n} chế độ)', { n: GAMES.length })}
            </h1>
          </div>

          <div data-testid="arcade-context-bar" className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setDrawer(true)}
              className="inline-flex h-9 items-center gap-2 rounded-xl border border-line bg-soft px-3 text-[12.5px] font-extrabold text-ink transition hover:border-[var(--accent)] active:scale-[0.98]"
            >
              <Compass aria-hidden className="h-4 w-4 shrink-0 text-[var(--ok)]" />
              <span className="max-w-[160px] truncate">{activeSourceLabel}</span>
              <span className="rounded-md bg-[var(--accent)]/14 px-1.5 py-0.5 text-[11px] font-black text-[var(--accent)]">
                {activeBandInfo ? activeBandInfo.title.replace('Band ', '') : band}
              </span>
            </button>

            {onOpenLeaderboard && (
              <button
                type="button"
                onClick={onOpenLeaderboard}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-amber-500/40 bg-gradient-to-b from-[#ffe082] to-[#ffd46b] px-3.5 text-[12.5px] font-black text-[#1c1008] shadow-2xs transition hover:brightness-105 active:scale-[0.98]"
              >
                <Trophy aria-hidden className="h-3.5 w-3.5" />
                {t('Bảng xếp hạng')}
              </button>
            )}
          </div>
        </div>

        {/* Single Clean Filter Card (Age + Search + Compact Skill Pills) */}
        <div
          data-testid="quick-games-section"
          className="space-y-2 rounded-2xl border border-line bg-surface px-3.5 py-2.5 shadow-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t('Lọc theo nhóm tuổi')}>
              <button
                type="button"
                data-testid="launcher-age-all"
                aria-pressed={ageFilter === 'all'}
                onClick={() => setAgeFilter('all')}
                className={chip(ageFilter === 'all')}
              >
                {t('Tất cả')}
              </button>
              {([0, 1, 2] as const).map((age) => (
                <button
                  key={age}
                  type="button"
                  data-testid={`launcher-age-${age}`}
                  aria-pressed={ageFilter === age}
                  onClick={() => setAgeFilter(age)}
                  className={chip(ageFilter === age)}
                >
                  {t(AGE_GROUP_LABELS[age])}
                </button>
              ))}
            </div>

            <label className="relative block w-full sm:w-60">
              <span className="sr-only">{t('Tìm trò chơi')}</span>
              <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('Tìm trò chơi')}
                className="h-8 w-full rounded-full border border-line bg-soft pl-8 pr-3 text-[12.5px] font-bold text-ink outline-none placeholder:text-muted transition focus:border-[var(--accent)]"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 border-t border-line/70 pt-2" role="group" aria-label={t('Lọc trò chơi')}>
            {(['all', ...GROUP_ORDER] as const).map((g) => (
              <button key={g} type="button" onClick={() => setGroup(g)} aria-pressed={group === g} className={chip(group === g)}>
                {g === 'all' ? t('Tất cả') : t(GROUP_TAB_KEY[g])} ({counts[g]})
              </button>
            ))}
            {proEnabled && (
              <button type="button" onClick={() => setProOnly((v) => !v)} aria-pressed={proOnly} className={chip(proOnly)}>
                <Crown aria-hidden className="h-3.5 w-3.5" />
                Pro
              </button>
            )}
            <button type="button" onClick={() => setFavOnly((v) => !v)} aria-pressed={favOnly} className={chip(favOnly)}>
              <Heart aria-hidden className="h-3.5 w-3.5" />
              {t('Yêu thích')}
            </button>
          </div>
        </div>
      </div>

      {/* Scrollable Arcade Body (flex-1 min-h-0 overflow-y-auto) */}
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1 pb-2">
        {/* Flagship Spotlight (7-col Dragon Hero + 5-col 3 Stacked Flagships) */}
        {!filtering && (
          <section data-testid="flagship-arenas-section">
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
              {flagshipArenas.map((g) => {
                const arenaId = g.id as PixelArenaId;
                const isBossHero = arenaId === 'weekly-boss';
                const col = GAME_COLOR[g.id];
                const scene = GAME_POSTER_SCENE[g.id];
                const locked = proEnabled && g.access === 'pro' && !isPro;
                const meta = arenaMetaMap[arenaId];
                const bestScore =
                  meta && meta.bestScore > 0
                    ? meta.bestScore
                    : arenaId === 'weekly-boss'
                    ? records.bossBest
                    : arenaId === 'endless'
                    ? records.endless
                    : 0;
                if (isBossHero) {
                  return (
                    <div
                      key={g.id}
                      data-testid="flagship-card"
                      data-arena-id={g.id}
                      className="lg:order-first lg:col-span-7 lg:row-span-3"
                    >
                      <WeeklyBossBanner
                        stats={stats}
                        isPro={isPro}
                        variant="launcher"
                        compact
                        ctaTestId={`flagship-enter-${g.id}`}
                        showPixelArenaTag
                        onOpenGame={() => launchGame(g)}
                      />
                    </div>
                  );
                }

                return (
                  <article
                    key={g.id}
                    data-testid="flagship-card"
                    data-arena-id={g.id}
                    className={`group relative flex items-center justify-between gap-3 overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-r ${scene.grad} p-3 text-white shadow-xs transition hover:-translate-y-0.5 lg:col-span-5`}
                  >
                    <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[0.1]" style={PIXEL_GRID_BG} />

                    <div className="relative z-[1] flex min-w-0 items-center gap-3">
                      <span
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-black/20 shadow-xs"
                        style={{ background: col.bg, color: col.ink }}
                      >
                        <g.icon aria-hidden className="h-5 w-5" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="rounded-md bg-black/35 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-amber-200">
                            Pixel Arena
                          </span>
                          {locked && (
                            <span
                              data-testid="pro-badge"
                              data-locked="true"
                              className="inline-flex items-center gap-0.5 rounded-md bg-black/70 px-1.5 py-0.5 text-[9px] font-black text-amber-300"
                            >
                              <Lock aria-hidden className="h-2.5 w-2.5" />
                              PRO
                            </span>
                          )}
                        </div>
                        <h3 className="mt-0.5 truncate text-[15.5px] font-black leading-tight">{t(g.nameKey)}</h3>
                        <p className="truncate text-[11px] font-bold text-white/80">
                          {bestScore > 0 ? t('Kỷ lục: {n}', { n: bestScore }) : scene.emojis}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      data-testid={`flagship-enter-${g.id}`}
                      onClick={() => {
                        if (needsSource(g) && !effectiveFor(g)) {
                          pickGame(g);
                        } else {
                          launchGame(g);
                        }
                      }}
                      className="relative z-[1] inline-flex h-9 shrink-0 items-center justify-center gap-1 rounded-xl bg-[#ffd46b] px-3.5 text-[12px] font-black text-[#1c1008] shadow-xs transition hover:brightness-105 active:scale-[0.98]"
                    >
                      <span>{locked ? t('Mở khoá Pro') : t('Chơi ngay')}</span>
                      <span aria-hidden>▶</span>
                    </button>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {visible.length === 0 ? (
          <div className="widget flex flex-col items-center justify-center gap-3 rounded-2xl! border border-line bg-surface p-8 text-center shadow-xs">
            <p role="status" className="text-[15px] font-semibold text-muted">
              {favOnly && !query && group === 'all' ? t('Chưa có game yêu thích. Bấm biểu tượng trái tim trên một game để ghim nó lên đầu.') : t('Không tìm thấy trò chơi phù hợp.')}
            </p>
            {(query || group !== 'all' || proOnly || favOnly || ageFilter !== 'all') && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex h-9 items-center justify-center rounded-full border border-line bg-soft px-4 text-[13px] font-extrabold text-ink transition hover:border-[var(--accent)] hover:brightness-105 active:scale-[0.98]"
              >
                Xoá bộ lọc
              </button>
            )}
          </div>
        ) : filtering ? (
          <ul className="bento">{visible.map((g, i) => tile(g, 'small', i, false))}</ul>
        ) : (
          <ul className="bento">
            {featured.map((g, i) => tile(g, FEATURED[i].size, i, true))}
            <li className="c2 flex">
              <Widget
                i={featured.length}
                onClick={() => setShowAll((v) => !v)}
                className="flex w-full flex-col justify-between rounded-2xl! border border-dashed border-line shadow-xs"
                testId="show-all"
              >
                <span className="widget-label">{showAll ? t('Thu gọn') : t('Xem tất cả')}</span>
                <span>
                  <span className="block text-[24px] font-extrabold leading-tight tracking-[-0.02em]">{showAll ? t('Chỉ hiện chế độ nổi bật') : t('Xem tất cả {n} chế độ', { n: GAMES.length })}</span>
                  {!showAll && <span className="mt-1.5 block text-[13.5px] font-medium text-muted">{t('Còn {n} chế độ khác', { n: rest.length })}</span>}
                </span>
              </Widget>
            </li>
            {showAll && rest.map((g, i) => tile(g, 'small', featured.length + 1 + i, false))}
          </ul>
        )}
      </div>

      {drawer && (
        <Drawer
          label={t('Bảng khởi hành')}
          onClose={() => setDrawer(false)}
          header={
            <div className="flex items-start gap-3">
              <span
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-black/15 shadow-xs"
                style={{ background: gcol.bg, color: gcol.ink }}
              >
                <game.icon aria-hidden className="h-6 w-6" />
              </span>
              <div className="min-w-0">
                <p className="widget-label">{t(GROUP_TAG_KEY[grp])}</p>
                <h2 className="text-[24px] font-extrabold leading-tight tracking-[-0.02em]">{t(game.nameKey)}</h2>
              </div>
            </div>
          }
          footer={
            <button
              type="button"
              data-testid="launch"
              onClick={() => {
                setDrawer(false);
                launchGame(game);
              }}
              disabled={needsSource(game) && !source}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] text-[15px] font-extrabold text-white shadow-xs transition hover:brightness-105 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {launchLocked ? <Lock aria-hidden className="h-5 w-5" /> : <Play aria-hidden className="h-5 w-5 fill-current" />}
              <span className="truncate">{launchLocked ? t('Mở khoá Pro để chơi {name}', { name: t(game.nameKey) }) : t('BẮT ĐẦU CHƠI: {name}', { name: t(game.nameKey) })}</span>
            </button>
          }
        >
          <p className="text-[14px] font-medium leading-relaxed text-muted">{t(game.descKey)}</p>
          <ul className="mt-3 flex flex-wrap gap-2" aria-label={t('Luật chơi nhanh')}>
            {RULE_PILLS[game.id].map((p) => (
              <li key={p} className="rounded-xl border border-line bg-soft px-3 py-1 text-[12px] font-bold text-ink/80">
                {t(p)}
              </li>
            ))}
          </ul>

          {needsSource(game) ? (
            <div className="mt-5">
              <h3 className="widget-label">{t('Chọn nguồn từ vựng để chơi')}</h3>
              <div className="mt-2.5 space-y-2">
                {(() => {
                  const sup = supportFor(game, hardWords);
                  const dis = !sup.ok;
                  return (
                    <button type="button" data-testid="source-hard" disabled={dis} onClick={() => rememberSource('hard')} aria-pressed={effective === 'hard'} className={sourceRowCls(effective === 'hard', dis)}>
                      <span className="flex min-w-0 items-center gap-2 font-bold">
                        <Flame aria-hidden className="h-4 w-4 shrink-0 text-bad" />
                        <span className="truncate">{t('Từ khó trong Sổ tay ({n} từ)', { n: hardWords.length })}</span>
                      </span>
                      {dis && <span className="shrink-0 text-[11px] font-bold text-bad">{hardWords.length === 0 ? t('Chưa có') : t('Chưa đủ từ')}</span>}
                    </button>
                  );
                })()}
                {resume &&
                  (() => {
                    const dis = !supportFor(game, resume.tp.words).ok;
                    return (
                      <button type="button" data-testid="source-resume" disabled={dis} onClick={() => rememberSource('resume')} aria-pressed={effective === 'resume'} className={sourceRowCls(effective === 'resume', dis)}>
                        <span className="flex min-w-0 items-center gap-2 font-bold">
                          <Zap aria-hidden className="h-4 w-4 shrink-0 text-[var(--meaning)]" />
                          <span className="truncate">{t('Từ đang học dở ({title} • {done}/{total})', { title: resume.tp.title, done: resume.p.done, total: resume.p.total })}</span>
                        </span>
                      </button>
                    );
                  })()}
              </div>

              <div className="mt-4 flex gap-1.5" role="tablist" aria-label={t('Cấp độ')}>
                {LEVEL_BANDS.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    role="tab"
                    aria-selected={b.id === band}
                    onClick={() => onSelectBand(b.id)}
                    className={`h-9 flex-1 rounded-xl border text-[12px] font-extrabold tabular-nums transition active:scale-[0.98] ${
                      b.id === band
                        ? 'border-[var(--pill-on-bg)] bg-[var(--pill-on-bg)] text-[var(--pill-on-fg)]'
                        : 'border-line bg-soft text-muted hover:text-ink'
                    }`}
                  >
                    {b.title.replace('Band ', '')}
                  </button>
                ))}
              </div>
              <ul className="mt-3 space-y-2" aria-label={t('Chủ đề')}>
                {bandTopics.map((tp) => {
                  const sup = supportFor(game, tp.words);
                  const locked = proEnabled && lockedTopicIds.has(tp.id);
                  const p = topicProgress(tp, done);
                  const key: SourceKey = `topic:${tp.id}`;
                  return (
                    <li key={tp.id}>
                      <button
                        type="button"
                        data-testid="source-topic"
                        disabled={!sup.ok && !locked}
                        onClick={() => (locked ? onLockedClick() : rememberSource(key))}
                        aria-pressed={effective === key}
                        title={!sup.ok ? reason(sup) : undefined}
                        className={sourceRowCls(effective === key, !sup.ok && !locked)}
                      >
                        <span className="min-w-0">
                          <span className="block truncate font-bold" title={tp.title}>
                            {tp.title}
                          </span>
                          {!sup.ok && !locked && <span className="block truncate text-[11px] font-medium text-bad">{reason(sup)}</span>}
                        </span>
                        {locked ? <Lock aria-hidden className="h-3.5 w-3.5 shrink-0 text-muted" /> : <span className="shrink-0 rounded-lg border border-line bg-surface px-2 py-0.5 text-[11px] font-extrabold tabular-nums text-muted">{p.done}/{p.total}</span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : (
            <div data-testid="special-info" className="mt-5 rounded-2xl border border-line bg-soft p-5">
              <h3 className="widget-label">{t('Thông tin đấu trường')}</h3>
              {specialInfo().lines.map((l) => (
                <p key={l} className="mt-2 text-[14px] font-medium leading-relaxed">
                  {l}
                </p>
              ))}
              {specialInfo().best && (
                <p className="mt-4 flex items-center justify-between rounded-xl border border-line bg-surface px-4 py-3 text-[14px]">
                  <span className="font-bold text-muted">{specialInfo().best![0]}</span>
                  <span className="text-[20px] font-black tabular-nums">{specialInfo().best![1]}</span>
                </p>
              )}
              <p className="mt-4 inline-flex items-center gap-1.5 text-[13px] font-extrabold text-ok">
                <Rocket aria-hidden className="h-3.5 w-3.5" />
                {t('Sẵn sàng khởi hành')}
              </p>
            </div>
          )}
        </Drawer>
      )}
    </section>
  );
};
