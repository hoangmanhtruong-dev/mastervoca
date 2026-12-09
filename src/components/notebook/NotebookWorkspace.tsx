'use client';

import React, { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import type { UserStats, VocabWord } from '@/types/vocab';
import { LEVEL_BANDS } from '@/data/vocabData';
import { StorageService } from '@/services/storageService';
import { soundService } from '@/services/soundService';
import { useLocale } from '@/i18n/LocaleProvider';
import { buildCloze } from '@/lib/games/cloze';
import { topicGameSupport } from '@/lib/games/gameSupport';
import { DEFAULT_FILTER, filterHardWords, hardWordsOf, notebookSummary, type NotebookFilter } from '@/lib/learning/notebook';
import { fold } from '@/lib/core/search';
import { BAND_COLOR } from '@/config/bandColors';
import { Widget } from '@/components/widgets/primitives';
import { MemoryStrengthBar } from '@/components/study/MemoryStrengthBar';
import {
  classifySrsBucket,
  SrsDistributionChart,
  type SrsBucket,
} from '@/components/study/SrsDistributionChart';
import { Brain, CheckCircle2, Crosshair, Lock, Network, Puzzle, RotateCcw, Search, Sparkles, Volume2 } from 'lucide-react';

const WordWebModal = dynamic(
  () => import('@/components/study/WordWebModal').then((m) => ({ default: m.WordWebModal })),
  { ssr: false }
);
const SentenceBuilder = dynamic(
  () => import('@/components/study/SentenceBuilder').then((m) => ({ default: m.SentenceBuilder })),
  { ssr: false }
);
const ReverseRecallArena = dynamic(
  () => import('@/components/study/ReverseRecallArena').then((m) => ({ default: m.ReverseRecallArena })),
  { ssr: false }
);

export type DrillMode = 'shoot' | 'flashcard' | 'spell';

interface NotebookWorkspaceProps {
  words: VocabWord[];
  stats: UserStats;
  isPro: boolean;
  onStatsUpdate: (stats: UserStats) => void;
  /** Bắt đầu luyện các từ đang hiển thị theo chế độ đã chọn */
  onStartDrill: (mode: DrillMode, words: VocabWord[]) => void;
}

const POS: Record<VocabWord['partOfSpeech'], string> = { noun: 'n.', verb: 'v.', adjective: 'adj.', adverb: 'adv.', phrase: 'phr.' };
const selectCls = 'h-9 rounded-xl border border-line bg-surface px-3 text-[13px] font-semibold text-ink outline-none focus:ring-2 focus:ring-[var(--accent)]';
const WEEKS_SHOWN = 6;
const FAMILY_MAX = 6;

/**
 * Sổ tay từ khó: lưới thẻ từ; thẻ đang chọn nở thành 2×2 ngay trong lưới và hiện thêm lịch sử sai và từ cùng chủ đề.
 * Một widget hành động duy nhất dính ở đáy: chọn chế độ rồi "Ôn N từ này".
 */
export const NotebookWorkspace: React.FC<NotebookWorkspaceProps> = ({ words, stats, isPro, onStatsUpdate, onStartDrill }) => {
  const { t, locale, meaning } = useLocale();
  const [filter, setFilter] = useState<NotebookFilter>(DEFAULT_FILTER);
  const [srsBucket, setSrsBucket] = useState<SrsBucket | null>(null);
  const [query, setQuery] = useState('');
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [mode, setMode] = useState<DrillMode>('shoot');
  const [webWord, setWebWord] = useState<VocabWord | null>(null);
  const [quickMode, setQuickMode] = useState<'sentence' | 'recall' | null>(null);
  // Mốc thời gian cố định khi mở trang để phép tính "mới thêm gần đây" ổn định giữa các lần vẽ lại
  const [now] = useState(() => Date.now());

  // Cùng một nguồn với huy hiệu ở thanh trên và Tổng quan
  const everyHard = useMemo(() => hardWordsOf(words, stats), [words, stats]);
  const sorted = useMemo(() => filterHardWords(words, stats, filter), [words, stats, filter]);
  const q = fold(query);
  const list = useMemo(() => {
    const byQuery = q
      ? sorted.filter(
          (w) =>
            fold(w.word).includes(q) ||
            fold(w.vietnamese).includes(q) ||
            fold(w.meanings?.en ?? '').includes(q)
        )
      : sorted;
    if (!srsBucket) return byQuery;
    return byQuery.filter((w) => classifySrsBucket(stats.srs?.[w.id]?.box) === srsBucket);
  }, [sorted, q, srsBucket, stats.srs]);
  const selected = list.find((w) => w.id === pickedId) ?? list[0];
  const summary = notebookSummary(everyHard, stats, now);
  const wrongOf = (w: VocabWord) => stats.srs?.[w.id]?.wrong ?? 0;
  const hardIds = useMemo(() => new Set(everyHard.map((w) => w.id)), [everyHard]);

  const remove = (id: string) => onStatsUpdate(StorageService.removeMistypedWord(id));

  const gameFor = (m: DrillMode) => (m === 'shoot' ? 'falling' : m === 'spell' ? 'listen-shoot' : null);
  const support = gameFor(mode) ? topicGameSupport(gameFor(mode)!, list) : null;
  const proLocked = mode === 'spell' && !isPro;
  const canStart = list.length > 0 && (support ? support.ok : true);

  const MODES: { id: DrillMode; label: string; lock?: boolean }[] = [
    { id: 'shoot', label: t('Bắn tập trung') },
    { id: 'flashcard', label: t('Flashcard ngắt quãng') },
    { id: 'spell', label: t('Nghe & gõ chính tả'), lock: !isPro },
  ];

  // dd/mm cố định (định dạng theo locale của Windows/ICU có thể đổi dấu phân cách)
  const dateOf = (ms: number) => {
    const d = new Date(ms);
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    return locale === 'en' ? `${mm}/${dd}` : `${dd}/${mm}`;
  };

  // Lịch sử sai theo tuần (các tuần đã ghi nhận gần nhất) của một từ
  const weeksOf = (id: string) =>
    Object.keys(stats.weeklyMisses ?? {})
      .sort()
      .slice(-WEEKS_SHOWN)
      .map((wk) => ({ week: wk, n: stats.weeklyMisses?.[wk]?.[id] ?? 0 }));

  const card = (w: VocabWord, i: number) => {
    const isSel = selected?.id === w.id;
    const wrong = wrongOf(w);
    const entry = stats.srs?.[w.id];
    const example = isSel ? buildCloze(w.word, w.example) : null;
    const weeks = isSel ? weeksOf(w.id) : [];
    const maxWeek = Math.max(1, ...weeks.map((x) => x.n));
    const family = isSel ? words.filter((x) => x.topicId === w.topicId && x.id !== w.id).slice(0, FAMILY_MAX) : [];
    const bandColor = BAND_COLOR[w.band];

    return (
      <li key={w.id} className={`${isSel ? 'c2 r2' : ''} flex`}>
        <Widget i={Math.min(i, 12)} dataset={{ selected: isSel }} testId="hard-card" className="flex w-full flex-col !rounded-2xl border border-line">
          <div className="flex items-start justify-between gap-3">
            <button type="button" onClick={() => setPickedId(w.id)} aria-pressed={isSel} className="min-w-0 rounded-lg text-left">
              {isSel ? (
                <h2 className="truncate text-[34px] font-extrabold leading-tight tracking-[-0.03em]" title={w.word}>
                  {w.word}
                </h2>
              ) : (
                <span className="block truncate text-[24px] font-extrabold leading-tight tracking-[-0.02em]" title={w.word}>
                  {w.word}
                </span>
              )}
            </button>
            <span data-testid="wrong-badge" className="shrink-0 rounded-full bg-[color-mix(in_srgb,var(--bad)_16%,transparent)] px-3 py-1 text-[12px] font-bold text-bad">
              {wrong > 0 ? t('Sai {n} lần', { n: wrong }) : t('Mới thêm')}
            </span>
          </div>

          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => soundService.speakWord(w.word)} aria-label={t('Nghe phát âm {w}', { w: w.word })} className="flex h-9 w-9 items-center justify-center rounded-full bg-soft text-ink transition hover:brightness-110 active:scale-95">
              <Volume2 aria-hidden className="h-4 w-4" />
            </button>
            <span className="text-[13px] font-medium text-muted">{w.ipa}</span>
            <span className="rounded-full bg-soft px-2.5 py-0.5 text-[11px] font-bold text-muted">{POS[w.partOfSpeech]}</span>
            <span className="rounded-full px-2.5 py-0.5 text-[11px] font-bold" style={{ color: bandColor, background: `color-mix(in srgb, ${bandColor} 16%, transparent)` }}>
              {w.band}
            </span>
          </div>

          <p className={`mt-3 font-bold text-[var(--meaning)] ${isSel ? 'text-[20px]' : 'text-[16px]'}`} title={meaning(w)}>
            {meaning(w)}
          </p>

          <div className="mt-2">
            <MemoryStrengthBar srsEntry={entry} compact />
          </div>

          {isSel ? (
            <div data-testid="inspector" className="mt-3 flex min-h-0 flex-1 flex-col">
              <p data-testid="inspector-example" className="text-[15px] font-medium leading-relaxed text-[var(--ink-soft)]">
                {example ? (
                  <>
                    {example.before}
                    <mark className="rounded bg-[color-mix(in_srgb,var(--meaning)_30%,transparent)] px-0.5 font-bold text-ink">{example.token}</mark>
                    {example.after}
                  </>
                ) : (
                  w.example
                )}
              </p>

              <div data-testid="wrong-history" className="mt-4 rounded-[24px] bg-soft p-4">
                <p className="widget-label">{t('Lịch sử sai')}</p>
                <p className="mt-2 text-[14px] font-semibold tabular-nums">
                  {entry && entry.seen > 0 ? t('Sai {n}/{m} lượt', { n: Math.min(wrong, entry.seen), m: entry.seen }) : t('Sai {n} lần', { n: wrong })}
                  {entry?.u ? <span className="font-medium text-muted"> · {t('Lần sai gần nhất: {date}', { date: dateOf(entry.u) })}</span> : null}
                </p>
                {entry && (
                  <p className="mt-0.5 text-[12px] font-medium text-muted">
                    {t('Hộp ôn tập {n}/5', { n: Math.max(1, entry.box) })}
                    {entry.due ? ` · ${t('Ôn lại vào {date}', { date: entry.due.slice(8) + '/' + entry.due.slice(5, 7) })}` : ''}
                  </p>
                )}
                {weeks.length > 0 && (
                  <div className="mt-3 flex h-14 items-end gap-2" role="img" aria-label={t('Số lần sai theo tuần')}>
                    {weeks.map((x) => (
                      <div key={x.week} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${x.week}: ${x.n}`}>
                        <div data-testid="history-bar" data-count={x.n} className="w-full max-w-8 rounded-t-lg" style={{ height: `${x.n === 0 ? 6 : Math.max(14, (x.n / maxWeek) * 100)}%`, background: x.n === 0 ? 'var(--line)' : 'var(--bad)' }} />
                        <span className="text-[10px] font-semibold tabular-nums text-muted">{x.week.split('-W')[1] ?? ''}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {family.length > 0 && (
                <div data-testid="family" className="mt-3">
                  <p className="widget-label">{t('Từ cùng chủ đề')}</p>
                  <ul className="mt-2 flex flex-wrap gap-2">
                    {family.map((f) => (
                      <li key={f.id}>
                        <button
                          type="button"
                          onClick={() => soundService.speakWord(f.word)}
                          title={meaning(f)}
                          aria-label={t('Nghe phát âm {w}', { w: f.word })}
                          className="inline-flex h-9 items-center gap-1.5 rounded-full bg-soft px-3.5 text-[13px] font-semibold transition hover:brightness-110 active:scale-95"
                        >
                          {hardIds.has(f.id) && <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-bad" />}
                          {f.word}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ) : (
            <p className="mt-2 line-clamp-2 text-[13px] font-medium italic text-muted" title={w.example}>
              {w.example}
            </p>
          )}

          <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
            <button type="button" onClick={() => remove(w.id)} className="h-11 rounded-full bg-[var(--pill-on-bg)] px-5 text-[14px] font-bold text-[var(--pill-on-fg)] transition active:scale-95">
              {t('Đánh dấu đã thuộc')}
            </button>
            <button
              type="button"
              data-testid={`notebook-word-web-${w.id}`}
              onClick={() => setWebWord(w)}
              aria-label={t('Mạng lưới từ {w}', { w: w.word })}
              className="inline-flex h-11 items-center gap-1.5 rounded-full bg-soft px-4 text-[13px] font-bold text-ink transition hover:brightness-110 active:scale-95"
            >
              <Network aria-hidden className="h-4 w-4 text-accent" />
              <span>{t('Mạng lưới từ')}</span>
            </button>
          </div>
        </Widget>
      </li>
    );
  };

  const resetFilters = () => {
    setFilter(DEFAULT_FILTER);
    setQuery('');
    setSrsBucket(null);
  };
  const hasActiveFilter = filter.band !== 'all' || filter.pos !== 'all' || query.length > 0 || srsBucket !== null;

  return (
    <section className="flex h-full min-h-0 flex-col overflow-hidden">
      <header className="shrink-0 border-b border-line pb-3 pt-1">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <p className="widget-label">{t('Sổ tay')}</p>
              <span data-testid="notebook-count" className="rounded-full bg-[#FF453A] px-2.5 py-0.5 text-[12px] font-bold tabular-nums tracking-normal text-white">
                {t('{n} từ', { n: everyHard.length })}
              </span>
            </div>
            <h1 className="mt-0.5 truncate text-[24px] font-extrabold leading-tight tracking-[-0.03em] sm:text-[28px]">
              {t('Sổ tay từ khó cần ôn')}
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[12px] font-semibold">
            <span data-testid="repeated-pill" className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-line bg-surface px-3">
              <span aria-hidden className="h-2 w-2 rounded-full bg-bad" />
              {t('Sai nhiều lần: {n} từ', { n: summary.repeated })}
            </span>
            <span data-testid="recent-pill" className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-line bg-surface px-3">
              <span aria-hidden className="h-2 w-2 rounded-full bg-[var(--meaning)]" />
              {t('Mới thêm gần đây: {n} từ', { n: summary.recent })}
            </span>
          </div>
        </div>

        {everyHard.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <label className="relative block">
              <span className="sr-only">{t('Tìm từ hoặc nghĩa trong sổ tay...')}</span>
              <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('Tìm từ hoặc nghĩa trong sổ tay...')}
                className="h-9 w-72 max-w-full rounded-xl border border-line bg-surface pl-9 pr-3 text-[13px] font-medium text-ink outline-none placeholder:text-muted focus:ring-2 focus:ring-[var(--accent)]"
              />
            </label>
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t('Bộ lọc')}>
              <select aria-label={t('Sắp xếp')} value={filter.sort} onChange={(e) => setFilter({ ...filter, sort: e.target.value as NotebookFilter['sort'] })} className={selectCls}>
                <option value="wrong">{t('Hay sai nhất')}</option>
                <option value="new">{t('Mới thêm')}</option>
                <option value="forget">{t('Sắp quên')}</option>
              </select>
              <select aria-label={t('Cấp độ')} value={filter.band} onChange={(e) => setFilter({ ...filter, band: e.target.value as NotebookFilter['band'] })} className={selectCls}>
                <option value="all">{t('Mọi cấp độ')}</option>
                {LEVEL_BANDS.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.title}
                  </option>
                ))}
              </select>
              <select aria-label={t('Loại từ')} value={filter.pos} onChange={(e) => setFilter({ ...filter, pos: e.target.value as NotebookFilter['pos'] })} className={selectCls}>
                <option value="all">{t('Mọi loại từ')}</option>
                <option value="noun">n.</option>
                <option value="verb">v.</option>
                <option value="adjective">adj.</option>
                <option value="adverb">adv.</option>
                <option value="phrase">phr.</option>
              </select>
              {hasActiveFilter && list.length > 0 && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex h-9 items-center gap-1 rounded-xl border border-line bg-surface px-3 text-[12px] font-semibold text-accent transition hover:bg-soft"
                >
                  <RotateCcw aria-hidden className="h-3.5 w-3.5" />
                  {t('Xoá bộ lọc')}
                </button>
              )}
              {list.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="notebook-quick-sentence"
                    onClick={() => setQuickMode('sentence')}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-[12px] font-bold text-ink transition hover:bg-soft active:scale-95"
                  >
                    <Puzzle aria-hidden className="h-3.5 w-3.5 text-accent" />
                    {t('Ghép câu')}
                  </button>
                  <button
                    type="button"
                    data-testid="notebook-quick-recall"
                    onClick={() => setQuickMode('recall')}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-[12px] font-bold text-ink transition hover:bg-soft active:scale-95"
                  >
                    <Brain aria-hidden className="h-3.5 w-3.5 text-accent" />
                    {t('Truy hồi ngược')}
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </header>

      {everyHard.length === 0 ? (
        <div className="flex min-h-0 flex-1 items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-8 text-center shadow-sm">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[color-mix(in_srgb,var(--ok)_16%,transparent)] text-ok">
              <CheckCircle2 aria-hidden className="h-7 w-7" />
            </div>
            <h2 className="mt-4 text-[20px] font-extrabold">{t('Chưa có từ khó nào!')}</h2>
            <p className="mt-1.5 text-[14px] font-medium text-muted">{t('Nếu gõ sai hoặc để rơi từ nào, từ đó sẽ tự động được lưu vào đây để bạn ôn luyện lại.')}</p>
            {words.length > 0 && (
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onStartDrill('flashcard', words.slice(0, 12))}
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--accent)] px-4 text-[13px] font-bold text-white transition hover:brightness-110 active:scale-95"
                >
                  <Sparkles aria-hidden className="h-4 w-4" />
                  {t('Flashcard ngắt quãng')}
                </button>
                <button
                  type="button"
                  onClick={() => onStartDrill('shoot', words.slice(0, 12))}
                  className="inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-soft px-4 text-[13px] font-bold text-ink transition hover:brightness-95 active:scale-95"
                >
                  <Crosshair aria-hidden className="h-4 w-4 text-accent" />
                  {t('Bắn tập trung')}
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        <>
          <div className="min-h-0 flex-1 overflow-y-auto py-3 pr-1">
            {/* Biểu đồ phân bổ SRS (bấm cột để lọc nhóm từ) */}
            <div className="mb-3">
              <SrsDistributionChart
                words={everyHard}
                stats={stats}
                activeBucket={srsBucket}
                onSelectBucket={(b) => setSrsBucket((cur) => (cur === b ? null : b))}
              />
            </div>

            {list.length === 0 ? (
              <div role="status" className="mx-auto mt-4 flex max-w-md flex-col items-center gap-3 rounded-2xl border border-line bg-surface p-8 text-center">
                <p className="text-[15px] font-semibold text-muted">
                  {t('Không có từ nào khớp bộ lọc.')}
                </p>
                {hasActiveFilter && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 text-[13px] font-bold text-white transition hover:brightness-110 active:scale-95"
                  >
                    <RotateCcw aria-hidden className="h-4 w-4" />
                    {t('Xoá bộ lọc')}
                  </button>
                )}
              </div>
            ) : (
              <ul className="bento">{list.map((w, i) => card(w, i))}</ul>
            )}
          </div>

          {/* Thanh hành động ghim ở đáy (docked shrink-0, không đè danh sách) */}
          <div data-testid="drill-bar" className="sticky bottom-0 z-20 shrink-0 border-t border-line bg-bg/95 pt-3 backdrop-blur-md">
            <div className="widget widget--blue flex flex-wrap items-center justify-between gap-3 !rounded-2xl !p-3 sm:!px-5">
              <div className="min-w-0">
                <div role="radiogroup" aria-label={t('Chế độ ôn từ khó')} className="flex flex-wrap gap-1.5">
                  {MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      role="radio"
                      aria-checked={mode === m.id}
                      onClick={() => setMode(m.id)}
                      className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-[13px] font-bold transition active:scale-95 ${mode === m.id ? 'bg-white text-[#1B3FD1]' : 'bg-white/15 text-white hover:bg-white/25'}`}
                    >
                      {m.lock && <Lock aria-hidden className="h-3 w-3" />}
                      {m.label}
                    </button>
                  ))}
                </div>
                {support && !support.ok && list.length > 0 && (
                  <p role="status" className="mt-1.5 text-[12px] font-semibold text-white/90">
                    {t('Cần ít nhất {need} từ để chơi chế độ này, bộ lọc hiện có {have}.', { need: support.need, have: support.have })}
                  </p>
                )}
              </div>
              <button
                type="button"
                data-testid="drill-cta"
                disabled={!canStart}
                onClick={() => onStartDrill(mode, list)}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-white px-5 text-[14px] font-extrabold text-[#1B3FD1] transition hover:bg-white/90 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {proLocked ? <Lock aria-hidden className="h-4 w-4" /> : <Crosshair aria-hidden className="h-4 w-4" />}
                <span className="truncate">{proLocked ? t('Mở khoá Pro để luyện nghe & gõ') : t('Ôn {n} từ này', { n: list.length })}</span>
              </button>
            </div>
          </div>
        </>
      )}

      {webWord && (
        <WordWebModal
          word={webWord}
          allWords={words}
          onClose={() => setWebWord(null)}
        />
      )}

      {quickMode && list.length > 0 && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={quickMode === 'sentence' ? t('Ghép câu') : t('Truy hồi ngược')}
          data-testid="notebook-quick-practice-modal"
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/60 p-3 backdrop-blur-sm sm:p-5"
          onClick={(e) => {
            if (e.target === e.currentTarget) setQuickMode(null);
          }}
        >
          <div className="my-auto w-full max-w-2xl">
            {quickMode === 'sentence' ? (
              <SentenceBuilder
                words={list}
                onClose={() => setQuickMode(null)}
              />
            ) : (
              <ReverseRecallArena
                words={list}
                stats={stats}
                onStatsUpdate={onStatsUpdate}
                onClose={() => setQuickMode(null)}
              />
            )}
          </div>
        </div>
      )}
    </section>
  );
};
