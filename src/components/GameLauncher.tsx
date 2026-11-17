'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { GAMES } from '@/games/registry';
import type { GameDefinition, GameId } from '@/games/types';
import type { LevelBand, Topic, UserStats, VocabWord } from '@/types/vocab';
import { LEVEL_BANDS } from '@/data/vocabData';
import { useLocale } from '@/i18n/LocaleProvider';
import { loadFavoriteGames, toggleFavoriteGame } from '@/lib/favorites';
import { filterCatalog, GROUP_ORDER, GROUP_TAB_KEY, GROUP_TAG_KEY, gameGroup, groupCounts, needsSource, RULE_PILLS, type GameGroup } from '@/lib/gameCatalog';
import { topicGameSupport, type TopicGameSupport } from '@/lib/gameSupport';
import { topicProgress } from '@/lib/learn';
import { DEFAULT_FILTER, filterHardWords } from '@/lib/notebook';
import { personalRecords } from '@/lib/records';
import { FEATURED, GAME_COLOR } from '@/config/gameColors';
import { rankFeatured } from '@/lib/gameRank';
import { Widget } from '@/components/widgets/primitives';
import { Drawer } from '@/components/widgets/Drawer';
import { Crown, Flame, Heart, Lock, Play, Rocket, Search, Trophy, Zap } from 'lucide-react';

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

const chip = (active: boolean) => `inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold tabular-nums transition active:scale-95 ${active ? 'bg-[var(--pill-on-bg)] text-[var(--pill-on-fg)]' : 'bg-surface text-muted hover:text-ink'}`;

/**
 * Trang Chơi: hàng chế độ nổi bật dạng widget lớn nhỏ xen kẽ, phần còn lại sau "Xem tất cả".
 * Bấm một lần để chọn và mở bảng chọn nguồn từ (trượt từ phải); bấm đúp để chơi ngay với nguồn từ dùng gần nhất.
 */
export const GameLauncher: React.FC<GameLauncherProps> = ({ selected, isPro, topics, stats, band, onSelectBand, lockedTopicIds, onLaunch, onLaunchSpecial, onLockedClick, onOpenLeaderboard }) => {
  const { t } = useLocale();
  const [gameId, setGameId] = useState<GameId>(selected);
  const [drawer, setDrawer] = useState(false);
  const [group, setGroup] = useState<GameGroup | 'all'>('all');
  const [query, setQuery] = useState('');
  const [proOnly, setProOnly] = useState(false);
  const [favOnly, setFavOnly] = useState(false);
  const [favs, setFavs] = useState<string[]>([]);
  const [showAll, setShowAll] = useState(false);
  const [sourceKey, setSourceKey] = useState<SourceKey | null>(null);
  const clickTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- đọc localStorage (hệ thống ngoài) sau hydration
    setFavs(loadFavoriteGames());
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
  const visible = filterCatalog(GAMES, { group, query, proOnly, favOnly, favs }, t);
  const filtering = query.trim() !== '' || group !== 'all' || proOnly || favOnly;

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

  const launchLocked = game.access === 'pro' && !isPro;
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
    const isSel = g.id === game.id;
    const locked = g.access === 'pro' && !isPro;
    const sizeCls = size === 'big' ? 'c2 r2' : size === 'wide' ? 'c2' : '';
    const ink = solid ? col.ink : undefined;
    const footer = isSel ? t('Đang chọn ✓') : needsSource(g) ? t('Chọn →') : `${t('Chơi ngay')} ▶`;
    const gg = gameGroup(g);
    return (
      <li key={g.id} className={`${sizeCls} flex`}>
        <Widget i={Math.min(i, 12)} className="group flex w-full flex-col" style={solid ? { background: col.bg, color: col.ink } : undefined} dataset={{ game: g.id }}>
          <button
            type="button"
            data-testid="game-card"
            data-selected={isSel}
            aria-pressed={isSel}
            aria-label={t(g.nameKey)}
            onClick={() => pickGame(g)}
            onDoubleClick={() => quickPlay(g)}
            className="absolute inset-0 z-0 rounded-[36px]"
          />
          <div className="pointer-events-none relative z-[1] flex h-full flex-col">
            <div className="flex items-start justify-between gap-2">
              <span className="app-icon" style={{ background: solid ? `color-mix(in srgb, ${col.ink} 14%, transparent)` : col.bg, color: solid ? col.ink : col.ink, width: size === 'big' ? 72 : 56, height: size === 'big' ? 72 : 56 }}>
                <g.icon aria-hidden className={size === 'big' ? 'h-9 w-9' : 'h-7 w-7'} />
              </span>
              <span className="flex items-center gap-1">
                {locked && (
                  <span data-testid="pro-badge" data-locked className="inline-flex items-center gap-1 rounded-full bg-black/80 px-2.5 py-1 text-[11px] font-bold text-white">
                    <Lock aria-hidden className="h-3 w-3" />
                    PRO
                  </span>
                )}
                {favButton(g, ink)}
              </span>
            </div>
            <div className="mt-auto pt-5">
              <p className="widget-label" style={{ color: 'inherit', opacity: 0.72 }}>
                {t(GROUP_TAG_KEY[gg])}
              </p>
              <p className={`mt-1 font-extrabold leading-tight tracking-[-0.02em] ${size === 'big' ? 'text-[36px]' : size === 'wide' ? 'text-[26px]' : 'text-[20px]'}`}>{t(g.nameKey)}</p>
              {size !== 'small' && <p className="mt-1.5 line-clamp-2 text-[14px] font-medium opacity-85">{t(g.descKey)}</p>}
              {size === 'big' && (
                <ul className="mt-3 flex flex-wrap gap-2" aria-hidden>
                  {RULE_PILLS[g.id].map((p) => (
                    <li key={p} className="rounded-full px-3 py-1 text-[12px] font-semibold" style={{ background: `color-mix(in srgb, ${col.ink} 14%, transparent)` }}>
                      {t(p)}
                    </li>
                  ))}
                </ul>
              )}
              <span className="mt-4 inline-flex h-10 items-center rounded-full px-4 text-[13px] font-bold" style={{ background: solid ? `color-mix(in srgb, ${col.ink} 16%, transparent)` : 'var(--soft)' }}>
                {footer}
              </span>
            </div>
          </div>
        </Widget>
      </li>
    );
  };

  const sourceRowCls = (active: boolean, disabled: boolean) =>
    `flex w-full items-center justify-between gap-2 rounded-[20px] p-3.5 text-left text-[14px] transition ${disabled ? 'cursor-not-allowed bg-soft opacity-50' : active ? 'bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] ring-2 ring-[var(--accent)]' : 'bg-soft hover:brightness-110'}`;

  const gcol = GAME_COLOR[game.id];

  return (
    <section className="pb-2">
      <div className="mb-7 mt-2 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="widget-label">{t('Chơi')}</p>
          <h1 className="mt-2 text-[36px] font-extrabold leading-[1.08] tracking-[-0.03em] sm:text-[44px]">{t('Đấu trường Từ vựng ({n} chế độ)', { n: GAMES.length })}</h1>
          <p className="mt-2 text-[15px] font-medium text-muted">{t('Bấm một lần để chọn nguồn từ, bấm đúp để chơi ngay với nguồn từ dùng gần nhất')}</p>
        </div>
        {onOpenLeaderboard && (
          <button type="button" onClick={onOpenLeaderboard} className="inline-flex h-12 items-center gap-2 rounded-full bg-surface px-5 text-[14px] font-bold transition hover:bg-soft active:scale-95">
            <Trophy aria-hidden className="h-4 w-4 text-[var(--meaning)]" />
            {t('Bảng xếp hạng')}
          </button>
        )}
      </div>

      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <label className="relative block">
          <span className="sr-only">{t('Tìm trò chơi')}</span>
          <Search aria-hidden className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('Tìm trò chơi')}
            className="h-11 w-72 max-w-full rounded-full bg-surface pl-10 pr-4 text-[14px] font-medium text-ink outline-none placeholder:text-muted focus:ring-2 focus:ring-[var(--accent)]"
          />
        </label>
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t('Lọc trò chơi')}>
          {(['all', ...GROUP_ORDER] as const).map((g) => (
            <button key={g} type="button" onClick={() => setGroup(g)} aria-pressed={group === g} className={chip(group === g)}>
              {g === 'all' ? t('Tất cả') : t(GROUP_TAB_KEY[g])} ({counts[g]})
            </button>
          ))}
          <button type="button" onClick={() => setProOnly((v) => !v)} aria-pressed={proOnly} className={chip(proOnly)}>
            <Crown aria-hidden className="h-3.5 w-3.5" />
            Pro
          </button>
          <button type="button" onClick={() => setFavOnly((v) => !v)} aria-pressed={favOnly} className={chip(favOnly)}>
            <Heart aria-hidden className="h-3.5 w-3.5" />
            {t('Yêu thích')}
          </button>
        </div>
      </div>

      {visible.length === 0 ? (
        <p role="status" className="widget p-8 text-center text-[15px] font-medium text-muted">
          {favOnly && !query && group === 'all' ? t('Chưa có game yêu thích. Bấm biểu tượng trái tim trên một game để ghim nó lên đầu.') : t('Không tìm thấy trò chơi phù hợp.')}
        </p>
      ) : filtering ? (
        <ul className="bento">{visible.map((g, i) => tile(g, 'small', i, false))}</ul>
      ) : (
        <ul className="bento">
          {featured.map((g, i) => tile(g, FEATURED[i].size, i, true))}
          <li className="c2 flex">
            <Widget i={featured.length} onClick={() => setShowAll((v) => !v)} className="flex w-full flex-col justify-between" testId="show-all">
              <span className="widget-label">{showAll ? t('Thu gọn') : t('Xem tất cả')}</span>
              <span>
                <span className="block text-[28px] font-extrabold leading-tight tracking-[-0.02em]">{showAll ? t('Chỉ hiện chế độ nổi bật') : t('Xem tất cả {n} chế độ', { n: GAMES.length })}</span>
                {!showAll && <span className="mt-1.5 block text-[14px] font-medium text-muted">{t('Còn {n} chế độ khác', { n: rest.length })}</span>}
              </span>
            </Widget>
          </li>
          {showAll && rest.map((g, i) => tile(g, 'small', featured.length + 1 + i, false))}
        </ul>
      )}

      {drawer && (
        <Drawer
          label={t('Bảng khởi hành')}
          onClose={() => setDrawer(false)}
          header={
            <div className="flex items-start gap-3">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[20px]" style={{ background: gcol.bg, color: gcol.ink }}>
                <game.icon aria-hidden className="h-7 w-7" />
              </span>
              <div className="min-w-0">
                <p className="widget-label">{t(GROUP_TAG_KEY[grp])}</p>
                <h2 className="text-[26px] font-extrabold leading-tight tracking-[-0.02em]">{t(game.nameKey)}</h2>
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
              className="flex h-14 w-full items-center justify-center gap-2 rounded-full bg-[#2B5CFF] text-[16px] font-extrabold text-white transition hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {launchLocked ? <Lock aria-hidden className="h-5 w-5" /> : <Play aria-hidden className="h-5 w-5 fill-current" />}
              <span className="truncate">{launchLocked ? t('Mở khoá Pro để chơi {name}', { name: t(game.nameKey) }) : t('BẮT ĐẦU CHƠI: {name}', { name: t(game.nameKey) })}</span>
            </button>
          }
        >
          <p className="text-[14px] font-medium leading-relaxed text-muted">{t(game.descKey)}</p>
          <ul className="mt-3 flex flex-wrap gap-2" aria-label={t('Luật chơi nhanh')}>
            {RULE_PILLS[game.id].map((p) => (
              <li key={p} className="rounded-full bg-soft px-3 py-1 text-[12px] font-semibold text-muted">
                {t(p)}
              </li>
            ))}
          </ul>

          {needsSource(game) ? (
            <div className="mt-6">
              <h3 className="widget-label">{t('Chọn nguồn từ vựng để chơi')}</h3>
              <div className="mt-3 space-y-2">
                {(() => {
                  const sup = supportFor(game, hardWords);
                  const dis = !sup.ok;
                  return (
                    <button type="button" data-testid="source-hard" disabled={dis} onClick={() => rememberSource('hard')} aria-pressed={effective === 'hard'} className={sourceRowCls(effective === 'hard', dis)}>
                      <span className="flex min-w-0 items-center gap-2 font-semibold">
                        <Flame aria-hidden className="h-4 w-4 shrink-0 text-bad" />
                        <span className="truncate">{t('Từ khó trong Sổ tay ({n} từ)', { n: hardWords.length })}</span>
                      </span>
                      {dis && <span className="shrink-0 text-[11px] font-semibold text-bad">{hardWords.length === 0 ? t('Chưa có') : t('Chưa đủ từ')}</span>}
                    </button>
                  );
                })()}
                {resume &&
                  (() => {
                    const dis = !supportFor(game, resume.tp.words).ok;
                    return (
                      <button type="button" data-testid="source-resume" disabled={dis} onClick={() => rememberSource('resume')} aria-pressed={effective === 'resume'} className={sourceRowCls(effective === 'resume', dis)}>
                        <span className="flex min-w-0 items-center gap-2 font-semibold">
                          <Zap aria-hidden className="h-4 w-4 shrink-0 text-[var(--meaning)]" />
                          <span className="truncate">{t('Từ đang học dở ({title} • {done}/{total})', { title: resume.tp.title, done: resume.p.done, total: resume.p.total })}</span>
                        </span>
                      </button>
                    );
                  })()}
              </div>

              <div className="mt-4 flex gap-1.5" role="tablist" aria-label={t('Cấp độ')}>
                {LEVEL_BANDS.map((b) => (
                  <button key={b.id} type="button" role="tab" aria-selected={b.id === band} onClick={() => onSelectBand(b.id)} className={`h-9 flex-1 rounded-full text-[12px] font-bold tabular-nums transition ${b.id === band ? 'bg-[var(--pill-on-bg)] text-[var(--pill-on-fg)]' : 'bg-soft text-muted hover:text-ink'}`}>
                    {b.title.replace('Band ', '')}
                  </button>
                ))}
              </div>
              <ul className="mt-3 space-y-2" aria-label={t('Chủ đề')}>
                {bandTopics.map((tp) => {
                  const sup = supportFor(game, tp.words);
                  const locked = lockedTopicIds.has(tp.id);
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
                          <span className="block truncate font-semibold" title={tp.title}>
                            {tp.title}
                          </span>
                          {!sup.ok && !locked && <span className="block truncate text-[11px] font-medium text-bad">{reason(sup)}</span>}
                        </span>
                        {locked ? <Lock aria-hidden className="h-3.5 w-3.5 shrink-0 text-muted" /> : <span className="shrink-0 text-[12px] font-semibold tabular-nums text-muted">{p.done}/{p.total}</span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : (
            <div data-testid="special-info" className="mt-6 rounded-[26px] bg-soft p-5">
              <h3 className="widget-label">{t('Thông tin đấu trường')}</h3>
              {specialInfo().lines.map((l) => (
                <p key={l} className="mt-2 text-[14px] font-medium leading-relaxed">
                  {l}
                </p>
              ))}
              {specialInfo().best && (
                <p className="mt-4 flex items-center justify-between rounded-[18px] bg-surface px-4 py-3 text-[14px]">
                  <span className="font-medium text-muted">{specialInfo().best![0]}</span>
                  <span className="text-[20px] font-extrabold tabular-nums">{specialInfo().best![1]}</span>
                </p>
              )}
              <p className="mt-4 inline-flex items-center gap-1.5 text-[13px] font-semibold text-ok">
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
