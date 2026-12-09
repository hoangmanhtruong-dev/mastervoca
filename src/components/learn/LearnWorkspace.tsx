'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import type { LevelBand, Topic, UserStats, VocabWord } from '@/types/vocab';
import type { ChapterTheme } from '@/config/chapters';
import { LEVEL_BANDS } from '@/data/vocabData';
import { StorageService } from '@/services/storageService';
import { useLocale } from '@/i18n/LocaleProvider';
import { fold } from '@/lib/core/search';
import {
  groupTopicsByChapter,
  pickFeaturedTopic,
  readSavedStudySessions,
  searchTopicLibrary,
  topicProgress,
  topicStars,
  type CurriculumFilter,
  type StatusFilter,
} from '@/lib/learning/learn';
import { BAND_COLOR, BAND_LABEL } from '@/config/bandColors';
import { isProFeatureEnabled } from '@/config/features';
import { TopicGlyph } from '@/components/learn/topicIcons';
import { ChapterArt } from '@/components/learn/ChapterArt';
import { TopicDetailPanel } from '@/components/learn/TopicDetailPanel';
import {
  ArrowRight,
  BookOpen,
  Brain,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Crosshair,
  Library,
  Lock,
  Map as MapIcon,
  Puzzle,
  Search,
  SlidersHorizontal,
  Sparkles,
  Sprout,
  Star,
  X,
  Zap,
} from 'lucide-react';

const RootTreeExplorer = dynamic(
  () => import('@/components/study/RootTreeExplorer').then((m) => ({ default: m.RootTreeExplorer })),
  { ssr: false }
);
const ReverseRecallArena = dynamic(
  () => import('@/components/study/ReverseRecallArena').then((m) => ({ default: m.ReverseRecallArena })),
  { ssr: false }
);
const SentenceBuilder = dynamic(
  () => import('@/components/study/SentenceBuilder').then((m) => ({ default: m.SentenceBuilder })),
  { ssr: false }
);

export type LearnMode = 'roadmap' | 'library' | 'roots';

export interface LearnViewState {
  mode: LearnMode;
  openChapterId: string | null;
  libraryScope: 'band' | 'all';
  status: StatusFilter;
  query: string;
  page: number;
  scrollTop: number;
}

export const DEFAULT_LEARN_STATE: LearnViewState = {
  mode: 'roadmap',
  openChapterId: null,
  libraryScope: 'band',
  status: 'all',
  query: '',
  page: 1,
  scrollTop: 0,
};

const PAGE_SIZE = 20;

export interface LearnWorkspaceProps {
  band: LevelBand;
  onSelectBand: (band: LevelBand) => void;
  topics: Topic[];
  completedWordIds: string[];
  lockedTopicIds: Set<string>;
  savedWordIds?: ReadonlySet<string>;
  onStartStudy: (topic: Topic) => void;
  /** Mở danh sách trò luyện tập của chủ đề */
  onPractice: (topic: Topic) => void;
  onLockedClick: () => void;
  /** Game đã chọn trước ở trung tâm game (nếu có) */
  preferredGameName?: string;
  onClearPreferred?: () => void;
  /** Trạng thái lưu giữa các lần mở bài học để khôi phục khi quay lại */
  savedState?: LearnViewState;
  onStateChange?: (state: LearnViewState) => void;
  /** Dữ liệu tiến độ SRS (tùy chọn, fallback về StorageService.getStats()) */
  stats?: UserStats;
  onStatsUpdate?: (stats: UserStats) => void;
}

const BAND_SHORT_NAME: Record<LevelBand, string> = {
  '0-3.0': 'Mẫu giáo & Lớp 1–2',
  '3.5-5.0': 'Tiểu học Lớp 3–5',
};

const CURRICULUM_PILLS: { id: CurriculumFilter; label: string }[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'sgk', label: 'SGK Lớp 1–5' },
  { id: 'yle', label: 'Cambridge YLE' },
];

const CHAPTER_ACCENT: Record<ChapterTheme, string> = {
  greetings: '#2B5CFF',
  family: '#EC4899',
  food: '#F97316',
  home: '#14B8A6',
  travel: '#0EA5E9',
  nature: '#22C55E',
  verbs: '#A855F7',
  work: '#3B82F6',
  society: '#6366F1',
  tech: '#06B6D4',
  academic: '#F59E0B',
  science: '#8B5CF6',
  policy: '#64748B',
  custom: '#F43F5E',
};

/** Trang Học (Playful Bento 3D): Lộ trình theo chương + Thư viện chủ đề + Cây gốc từ + Cột chi tiết 4 bước */
export const LearnWorkspace: React.FC<LearnWorkspaceProps> = ({
  band,
  onSelectBand,
  topics: allTopics,
  completedWordIds,
  lockedTopicIds,
  savedWordIds,
  onStartStudy,
  onPractice,
  onLockedClick,
  preferredGameName,
  onClearPreferred,
  savedState,
  onStateChange,
  stats,
  onStatsUpdate,
}) => {
  const { t, locale } = useLocale();
  const proEnabled = isProFeatureEnabled();
  const effectiveLockedTopicIds = useMemo(
    () => (proEnabled ? lockedTopicIds : new Set<string>()),
    [proEnabled, lockedTopicIds]
  );
  const initial = savedState ?? DEFAULT_LEARN_STATE;

  const [mode, setMode] = useState<LearnMode>(initial.mode);
  const [openChapterId, setOpenChapterId] = useState<string | null>(initial.openChapterId);
  const [libraryScope, setLibraryScope] = useState<'band' | 'all'>(initial.libraryScope);
  const [status, setStatus] = useState<StatusFilter>(initial.status);
  const [curriculum, setCurriculum] = useState<CurriculumFilter>('all');
  const [roadmapQuery, setRoadmapQuery] = useState<string>('');
  const [query, setQuery] = useState<string>(initial.query);
  const [page, setPage] = useState<number>(Math.max(1, initial.page));
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [localStats, setLocalStats] = useState<UserStats>(() => StorageService.getStats());
  const [rootPractice, setRootPractice] = useState<{
    words: VocabWord[];
    title: string;
    mode: 'recall' | 'sentence';
  } | null>(null);

  const effectiveStats = stats ?? localStats;
  const handleStatsUpdate = (next: UserStats) => {
    setLocalStats(next);
    onStatsUpdate?.(next);
  };

  const allWords = useMemo(() => {
    const seen = new Set<string>();
    const out: VocabWord[] = [];
    for (const tp of allTopics) {
      for (const w of tp.words) {
        if (!seen.has(w.id)) {
          seen.add(w.id);
          out.push(w);
        }
      }
    }
    return out;
  }, [allTopics]);

  const restoredScrollRef = useRef(false);
  const savedScrollTopRef = useRef(initial.scrollTop);

  useEffect(() => {
    if (restoredScrollRef.current) return;
    restoredScrollRef.current = true;
    const top = savedScrollTopRef.current;
    if (top > 0 && typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo({ top, behavior: 'instant' as ScrollBehavior });
    }
  }, []);

  useEffect(() => {
    onStateChange?.({
      mode,
      openChapterId,
      libraryScope,
      status,
      query,
      page,
      scrollTop: typeof window !== 'undefined' ? window.scrollY : 0,
    });
  }, [mode, openChapterId, libraryScope, status, query, page, onStateChange]);

  const persistScrollNow = () => {
    onStateChange?.({
      mode,
      openChapterId,
      libraryScope,
      status,
      query,
      page,
      scrollTop: typeof window !== 'undefined' ? window.scrollY : 0,
    });
  };

  const done = useMemo(() => new Set(completedWordIds), [completedWordIds]);
  const savedSessions = useMemo(() => readSavedStudySessions(), []);
  const bandInfo = LEVEL_BANDS.find((b) => b.id === band) ?? LEVEL_BANDS[0];

  const bandStats = useMemo(
    () =>
      LEVEL_BANDS.map((b) => {
        const list = allTopics.filter((tp) => tp.band === b.id && !tp.id.startsWith('custom-'));
        const total = list.reduce((n, tp) => n + tp.words.length, 0);
        const got = list.reduce((n, tp) => n + tp.words.filter((w) => done.has(w.id)).length, 0);
        return {
          b,
          shortName: BAND_SHORT_NAME[b.id],
          total,
          got,
          topics: list.length,
          pct: total ? Math.round((got / total) * 100) : 0,
        };
      }),
    [allTopics, done]
  );

  const activeBandStat = bandStats.find((s) => s.b.id === band) ?? bandStats[0];

  const chapters = useMemo(
    () => groupTopicsByChapter(allTopics, band, done, effectiveLockedTopicIds, savedSessions, curriculum),
    [allTopics, band, done, effectiveLockedTopicIds, savedSessions, curriculum]
  );

  const normalizedRoadmapQuery = useMemo(() => fold(roadmapQuery), [roadmapQuery]);

  const visibleChapters = useMemo(() => {
    if (!normalizedRoadmapQuery) return chapters;
    return chapters
      .map((ch) => {
        const matched = ch.topics.filter(
          (tp) =>
            fold(tp.title).includes(normalizedRoadmapQuery) ||
            fold(tp.titleVi).includes(normalizedRoadmapQuery) ||
            tp.words.some(
              (w) =>
                fold(w.word).includes(normalizedRoadmapQuery) ||
                fold(w.vietnamese).includes(normalizedRoadmapQuery)
            )
        );
        return { ...ch, topics: matched };
      })
      .filter((ch) => ch.topics.length > 0);
  }, [chapters, normalizedRoadmapQuery]);

  const effectiveOpenChapterId = useMemo(() => {
    if (openChapterId === '__none__') return null;
    if (openChapterId && chapters.some((c) => c.id === openChapterId)) return openChapterId;
    return chapters.find((c) => c.isCurrent)?.id ?? chapters[0]?.id ?? null;
  }, [openChapterId, chapters]);

  const featured = useMemo(
    () => pickFeaturedTopic(allTopics, band, done, effectiveLockedTopicIds, savedSessions, curriculum),
    [allTopics, band, done, effectiveLockedTopicIds, savedSessions, curriculum]
  );

  const libraryResults = useMemo(
    () =>
      searchTopicLibrary(allTopics, {
        band: libraryScope === 'all' ? 'all' : band,
        status,
        query,
        done,
        curriculum,
      }),
    [allTopics, libraryScope, band, status, query, done, curriculum]
  );

  const visibleLibrary = useMemo(
    () => libraryResults.slice(0, page * PAGE_SIZE),
    [libraryResults, page]
  );
  const remainingLibrary = Math.max(0, libraryResults.length - visibleLibrary.length);

  const picked = useMemo(() => allTopics.find((tp) => tp.id === pickedId) ?? null, [allTopics, pickedId]);

  const activeFilterCount =
    (libraryScope === 'all' ? 1 : 0) +
    (status !== 'all' ? 1 : 0) +
    (curriculum !== 'all' ? 1 : 0) +
    (query.trim() ? 1 : 0);

  const handleSelectBand = (next: LevelBand) => {
    setOpenChapterId(null);
    setPage(1);
    onSelectBand(next);
  };

  const handleStartStudyWithState = (topic: Topic) => {
    persistScrollNow();
    if (effectiveLockedTopicIds.has(topic.id)) {
      onLockedClick();
      return;
    }
    onStartStudy(topic);
  };

  const handlePracticeWithState = (topic: Topic) => {
    persistScrollNow();
    if (effectiveLockedTopicIds.has(topic.id)) {
      onLockedClick();
      return;
    }
    onPractice(topic);
  };

  const toggleChapter = (chapterId: string) => {
    setOpenChapterId((curr) => {
      const currentlyOpen =
        curr === '__none__'
          ? null
          : curr && chapters.some((c) => c.id === curr)
            ? curr
            : effectiveOpenChapterId;
      return currentlyOpen === chapterId ? '__none__' : chapterId;
    });
  };

  const clearFilters = () => {
    setQuery('');
    setStatus('all');
    setCurriculum('all');
    setLibraryScope('band');
    setPage(1);
  };

  const STATUS_OPTIONS: { id: StatusFilter; label: string }[] = [
    { id: 'all', label: t('Tất cả') },
    { id: 'learning', label: t('Đang học') },
    { id: 'done', label: t('Hoàn thành') },
    { id: 'new', label: t('Chưa học') },
  ];

  const bandColor = BAND_COLOR[band];

  return (
    <section id="levels" className="flex h-full min-h-0 flex-col gap-3 overflow-hidden">
      {/* Compact macOS 1-Row Header + Unified Toolbar */}
      <div className="shrink-0 space-y-2 rounded-2xl border border-line bg-surface px-3.5 py-2.5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
            <h1 className="text-[19px] font-extrabold leading-tight tracking-[-0.025em] text-ink sm:text-[21px]">
              {t('Lộ trình từ vựng')}
            </h1>
            <p className="text-[12px] font-semibold text-muted">
              <span className="font-extrabold" style={{ color: bandColor }}>
                {t(activeBandStat.shortName)} ({BAND_LABEL[band]})
              </span>
              <span aria-hidden className="mx-1.5">·</span>
              <span className="tabular-nums text-ink">
                {t('{got}/{total} từ · {n} chủ đề ({pct}%)', {
                  got: activeBandStat.got,
                  total: activeBandStat.total,
                  n: activeBandStat.topics,
                  pct: activeBandStat.pct,
                })}
              </span>
              <span className="hidden 2xl:inline"> · {t(bandInfo.subtitle)}</span>
            </p>
          </div>

          {/* Bộ chọn ĐÚNG 2 cấp độ (role="tablist" với 2 role="tab") */}
          <div
            role="tablist"
            aria-label={t('Cấp độ')}
            className="flex flex-wrap items-center gap-1.5"
          >
            {bandStats.map(({ b, shortName, pct }) => {
              const active = b.id === band;
              const c = BAND_COLOR[b.id];
              return (
                <button
                  key={b.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleSelectBand(b.id)}
                  style={
                    active
                      ? {
                          background: `color-mix(in srgb, ${c} 16%, var(--surface))`,
                          borderColor: c,
                        }
                      : undefined
                  }
                  className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[12px] font-extrabold transition active:scale-[0.98] ${
                    active
                      ? 'text-ink shadow-2xs'
                      : 'border-line bg-soft text-muted hover:text-ink'
                  }`}
                >
                  <span
                    aria-hidden
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ background: c }}
                  />
                  <span>{t(shortName)}</span>
                  <span className="rounded-full bg-surface/80 px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums">
                    {pct}%
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Unified 1-Row Controls: Mode Switcher + Curriculum Group + Search */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-2">
          {/* Chuyển 3 chế độ */}
          <div
            role="group"
            aria-label={t('Chế độ xem Học')}
            className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-line/70 bg-soft p-0.5"
          >
            <button
              type="button"
              data-testid="mode-roadmap"
              aria-pressed={mode === 'roadmap'}
              onClick={() => setMode('roadmap')}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[12.5px] font-extrabold transition active:scale-[0.98] ${
                mode === 'roadmap'
                  ? 'bg-[var(--accent)] text-white shadow-2xs'
                  : 'text-muted hover:text-ink'
              }`}
            >
              <MapIcon aria-hidden className="h-3.5 w-3.5" />
              {t('Lộ trình')}
            </button>
            <button
              type="button"
              data-testid="mode-library"
              aria-pressed={mode === 'library'}
              onClick={() => setMode('library')}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[12.5px] font-extrabold transition active:scale-[0.98] ${
                mode === 'library'
                  ? 'bg-[var(--accent)] text-white shadow-2xs'
                  : 'text-muted hover:text-ink'
              }`}
            >
              <Library aria-hidden className="h-3.5 w-3.5" />
              {t('Thư viện chủ đề')}
            </button>
            <button
              type="button"
              data-testid="mode-roots"
              aria-pressed={mode === 'roots'}
              onClick={() => setMode('roots')}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[12.5px] font-extrabold transition active:scale-[0.98] ${
                mode === 'roots'
                  ? 'bg-[var(--accent)] text-white shadow-2xs'
                  : 'text-muted hover:text-ink'
              }`}
            >
              <Sprout aria-hidden className="h-3.5 w-3.5" />
              {t('Cây gốc từ')}
            </button>
          </div>

          {mode !== 'roots' && (
            <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
              <div
                role="group"
                aria-label="Chương trình học"
                className="flex flex-wrap items-center gap-1.5"
              >
                {CURRICULUM_PILLS.map((pill) => {
                  const active = curriculum === pill.id;
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setCurriculum(pill.id);
                        setOpenChapterId(null);
                        setPage(1);
                      }}
                      className={`inline-flex h-8 items-center rounded-full border px-2.5 text-[11.5px] font-extrabold transition active:scale-[0.98] ${
                        active
                          ? 'border-amber-500/70 bg-amber-400/20 text-ink'
                          : 'border-line bg-soft text-muted hover:text-ink'
                      }`}
                    >
                      {pill.label}
                    </button>
                  );
                })}
              </div>

              {/* Ô tìm nhanh trực tiếp trên thanh điều khiển */}
              <label className="relative min-w-[180px] flex-1 sm:max-w-[240px]">
                <span className="sr-only">Tìm nhanh chủ đề hoặc từ vựng</span>
                <Search
                  aria-hidden
                  className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted"
                />
                <input
                  type="text"
                  inputMode="search"
                  data-testid="roadmap-search"
                  value={roadmapQuery}
                  onChange={(e) => setRoadmapQuery(e.target.value)}
                  placeholder="Tìm nhanh chủ đề, từ vựng…"
                  className="h-8 w-full rounded-full border border-line bg-soft pl-8 pr-7 text-[12.5px] font-semibold text-ink outline-none placeholder:text-muted focus:border-[var(--accent)]"
                />
                {roadmapQuery && (
                  <button
                    type="button"
                    aria-label="Xóa tìm nhanh"
                    onClick={() => setRoadmapQuery('')}
                    className="absolute right-1.5 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full text-muted hover:bg-surface hover:text-ink"
                  >
                    <X aria-hidden className="h-3 w-3" />
                  </button>
                )}
              </label>
            </div>
          )}
        </div>
      </div>

      {preferredGameName && (
        <div
          role="status"
          className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-soft px-4 py-2 text-[13px]"
        >
          <span className="font-semibold">
            {t('Bạn đã chọn game {name}. Bấm Luyện tập ở một chủ đề để chơi.', { name: preferredGameName })}
          </span>
          {onClearPreferred && (
            <button
              type="button"
              onClick={onClearPreferred}
              className="rounded-full px-2.5 py-0.5 font-extrabold text-accent hover:underline"
            >
              {t('Bỏ chọn')}
            </button>
          )}
        </div>
      )}

      {/* ===================== CHẾ ĐỘ 3: CÂY GỐC TỪ ===================== */}
      {mode === 'roots' ? (
        <div className="min-h-0 flex-1 overflow-y-auto pr-1">
          <RootTreeExplorer
            allWords={allWords}
            stats={effectiveStats}
            onPracticeWords={(words, title) =>
              setRootPractice({ words, title, mode: 'recall' })
            }
          />
        </div>
      ) : (
        /* ===================== BỐ CỤC 2 CỘT macOS SPLIT VIEW ===================== */
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-hidden lg:grid-cols-[minmax(0,1fr)_400px]">
          {/* CỘT TRÁI: Lộ trình hoặc Thư viện */}
          <div className="min-h-0 min-w-0 overflow-y-auto pr-1">
            {mode === 'roadmap' ? (
              <div className="space-y-4 pb-2">
                {/* Thẻ Bài học nổi bật macOS Kids */}
                {featured === null ? (
                  <div
                    role="status"
                    className="rounded-2xl border border-line bg-surface p-8 text-center shadow-xs"
                  >
                    <p className="text-[15px] font-bold text-muted">
                      {curriculum !== 'all'
                        ? 'Chưa có chủ đề nào thuộc chương trình này ở cấp độ hiện tại.'
                        : t('Chưa có chủ đề nào trong cấp độ này.')}
                    </p>
                    {curriculum !== 'all' && (
                      <button
                        type="button"
                        onClick={() => setCurriculum('all')}
                        className="mt-3 inline-flex h-9 items-center rounded-full bg-[var(--accent)] px-4 text-[13px] font-extrabold text-white shadow-xs transition hover:brightness-105 active:scale-[0.98]"
                      >
                        Xem tất cả chương trình
                      </button>
                    )}
                  </div>
                ) : featured.kind === 'completed-band' ? (
                  <div
                    data-testid="featured-lesson"
                    className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-emerald-500/35 bg-surface p-5 shadow-xs"
                  >
                    <div className="min-w-0 max-w-xl">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[color-mix(in_srgb,var(--ok)_18%,transparent)] px-3 py-1 text-[12px] font-extrabold text-ok">
                        <CheckCircle2 aria-hidden className="h-3.5 w-3.5" />
                        {t('Đã hoàn thành cấp độ')}
                      </span>
                      <h2 className="mt-2.5 text-[21px] font-extrabold leading-tight tracking-[-0.02em] text-ink">
                        {t('Bạn đã hoàn thành toàn bộ cấp độ này')}
                      </h2>
                      <p className="mt-1 text-[13.5px] font-medium text-muted">
                        {t('Đã thuộc {n} chủ đề ({words} từ). Bạn có thể ôn lại hoặc chuyển sang cấp độ tiếp theo.', {
                          n: featured.totalTopics,
                          words: featured.totalWords,
                        })}
                      </p>
                      {featured.nextBand && (
                        <button
                          type="button"
                          onClick={() => handleSelectBand(featured.nextBand!)}
                          className="mt-3.5 inline-flex h-10 items-center gap-2 rounded-full bg-[var(--accent)] px-5 text-[13.5px] font-extrabold text-white shadow-xs transition hover:brightness-105 active:scale-[0.98]"
                        >
                          <span>{t('Chuyển sang {name}', { name: t(BAND_SHORT_NAME[featured.nextBand]) })}</span>
                          <ArrowRight aria-hidden className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                    <ChapterArt
                      theme="academic"
                      accent="var(--ok)"
                      className="hidden h-[120px] w-[176px] shrink-0 sm:block"
                    />
                  </div>
                ) : (
                  <div
                    data-testid="featured-lesson"
                    className="relative flex min-h-[164px] items-center justify-between gap-4 overflow-hidden rounded-2xl border border-[var(--accent)]/30 bg-surface p-4 shadow-xs sm:px-5 sm:py-4"
                    style={{
                      background: `linear-gradient(135deg, color-mix(in srgb, var(--accent) 10%, var(--surface)) 0%, var(--surface) 60%, color-mix(in srgb, ${bandColor} 10%, var(--surface)) 100%)`,
                    }}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-[12px] font-extrabold">
                        <span
                          className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5"
                          style={{
                            color: bandColor,
                            background: `color-mix(in srgb, ${bandColor} 16%, transparent)`,
                          }}
                        >
                          <Sparkles aria-hidden className="h-3 w-3" />
                          {featured.kind === 'continue' ? t('Đang học dở') : t('Bài học tiếp theo')}
                        </span>
                        <span className="truncate text-muted">{t(featured.chapterTitle)}</span>
                      </div>

                      <h2 className="mt-1.5 break-words text-[21px] font-extrabold leading-tight tracking-[-0.02em] text-ink sm:text-[24px]">
                        {featured.topic.title}
                      </h2>
                      {locale === 'vi' && (
                        <p className="mt-0.5 truncate text-[13.5px] font-semibold text-muted">
                          {featured.topic.titleVi}
                        </p>
                      )}

                      <p className="mt-1.5 text-[12.5px] font-bold tabular-nums text-muted">
                        {featured.kind === 'continue'
                          ? featured.done > 0
                            ? t('Đã thuộc {done}/{total} từ trong bài', {
                                done: featured.done,
                                total: featured.total,
                              })
                            : t('Đã xem {n}/{m} thẻ', {
                                n: featured.seenCount ?? 0,
                                m: featured.total,
                              })
                          : t('{total} từ trong bài', { total: featured.total })}
                      </p>

                      <div className="mt-3.5 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          data-testid="featured-cta"
                          onClick={() => handleStartStudyWithState(featured.topic)}
                          className="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--accent)] px-5 text-[13.5px] font-extrabold text-white shadow-xs transition hover:brightness-105 active:scale-[0.98]"
                        >
                          <Zap aria-hidden className="h-4 w-4 shrink-0" />
                          <span>
                            {featured.kind === 'continue' ? t('Tiếp tục bài học') : t('Bắt đầu bài học')}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setPickedId(featured.topic.id)}
                          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 text-[12.5px] font-extrabold text-ink transition hover:bg-soft active:scale-[0.98]"
                        >
                          <BookOpen aria-hidden className="h-3.5 w-3.5 text-muted" />
                          <span>{t('Xem nội dung bài')}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handlePracticeWithState(featured.topic)}
                          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 text-[12.5px] font-extrabold text-ink transition hover:bg-soft active:scale-[0.98]"
                        >
                          <Crosshair aria-hidden className="h-3.5 w-3.5 text-muted" />
                          <span>{t('Luyện tập')}</span>
                        </button>
                      </div>
                    </div>

                    <ChapterArt
                      theme={featured.theme}
                      accent={bandColor}
                      className="hidden h-[124px] w-[180px] shrink-0 sm:block"
                    />
                  </div>
                )}

                {/* Kết quả tìm nhanh rỗng trên Lộ trình */}
                {normalizedRoadmapQuery && visibleChapters.length === 0 && (
                  <div
                    role="status"
                    className="rounded-2xl border border-line bg-surface p-6 text-center shadow-xs"
                  >
                    <p className="text-[15px] font-extrabold text-ink">
                      Không tìm thấy chủ đề khớp với “{roadmapQuery.trim()}”
                    </p>
                    <button
                      type="button"
                      onClick={() => setRoadmapQuery('')}
                      className="mt-3 inline-flex h-9 items-center rounded-full border border-line bg-soft px-4 text-[13px] font-extrabold text-ink transition hover:brightness-105 active:scale-[0.98]"
                    >
                      Xóa từ khóa
                    </button>
                  </div>
                )}

                {/* Danh sách Chương Accordion macOS */}
                {visibleChapters.length > 0 && (
                  <div className="space-y-3" aria-label={t('Danh sách chương học')}>
                    {visibleChapters.map((ch, idx) => {
                      const isOpen = Boolean(normalizedRoadmapQuery) || effectiveOpenChapterId === ch.id;
                      const chapterDone = ch.doneTopics === ch.totalTopics && ch.totalTopics > 0;
                      const chColor = chapterDone ? 'var(--ok)' : CHAPTER_ACCENT[ch.theme] ?? bandColor;
                      return (
                        <div
                          key={ch.id}
                          data-testid="chapter-accordion"
                          data-chapter-id={ch.id}
                          className="overflow-hidden rounded-2xl border border-line bg-surface shadow-xs transition"
                          style={
                            isOpen
                              ? {
                                  borderColor: `color-mix(in srgb, ${chColor} 38%, var(--line))`,
                                }
                              : undefined
                          }
                        >
                          <button
                            type="button"
                            aria-expanded={isOpen}
                            onClick={() => toggleChapter(ch.id)}
                            className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-soft/50 sm:px-4"
                          >
                            <span
                              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border"
                              style={{
                                background: `color-mix(in srgb, ${chColor} 14%, var(--surface))`,
                                borderColor: `color-mix(in srgb, ${chColor} 35%, var(--line))`,
                                color: chColor,
                              }}
                            >
                              <TopicGlyph topicId={ch.id} iconName={ch.icon} className="h-5 w-5" />
                            </span>

                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className="text-[11px] font-extrabold uppercase tracking-wider"
                                  style={{ color: chColor }}
                                >
                                  {t('Chương {n}', { n: idx + 1 })}
                                </span>
                                {ch.isCurrent && (
                                  <span className="rounded-full bg-[#2B5CFF]/15 px-2 py-0.5 text-[10px] font-extrabold text-[#2B5CFF] dark:text-[#7AA2FF]">
                                    {t('Hiện tại')}
                                  </span>
                                )}
                              </div>
                              <h3 className="mt-0.5 break-words text-[16px] font-extrabold leading-snug text-ink sm:text-[17px]">
                                {t(ch.title)}
                              </h3>
                            </div>

                            <div className="hidden shrink-0 items-center gap-3 sm:flex">
                              <div className="text-right">
                                <p className="text-[12px] font-extrabold tabular-nums text-ink">
                                  {t('{done}/{total} chủ đề', { done: ch.doneTopics, total: ch.totalTopics })}
                                </p>
                                <div className="mt-1 h-2 w-24 overflow-hidden rounded-full bg-soft p-[1px]">
                                  <div
                                    className="h-full rounded-full transition-[width] duration-300"
                                    style={{
                                      width: `${ch.pct}%`,
                                      background: chColor,
                                    }}
                                  />
                                </div>
                              </div>
                            </div>

                            <ChevronDown
                              aria-hidden
                              className={`h-5 w-5 shrink-0 text-muted transition-transform duration-200 ${
                                isOpen ? 'rotate-180' : ''
                              }`}
                            />
                          </button>

                          {isOpen && (
                            <ul className="grid grid-cols-1 gap-3 border-t border-line/70 bg-soft/30 p-3 sm:grid-cols-2 sm:p-3.5">
                              {ch.topics.map((topic) => {
                                const p = topicProgress(topic, done);
                                const stars = topicStars(p.pct);
                                const locked = effectiveLockedTopicIds.has(topic.id);
                                const sess = savedSessions[topic.id];
                                const isLearning =
                                  !locked &&
                                  (p.status === 'learning' ||
                                    (p.status === 'new' && Boolean(sess && sess.seenCount > 0)));
                                const isDone = !locked && p.status === 'done';
                                const isSelected = pickedId === topic.id;

                                return (
                                  <li
                                    key={topic.id}
                                    data-testid="topic-row"
                                    data-status={p.status}
                                    className={`group relative flex flex-col justify-between rounded-2xl border bg-surface p-3.5 shadow-2xs transition hover:border-muted/60 active:scale-[0.98] ${
                                      isSelected
                                        ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/20'
                                        : isLearning
                                          ? 'border-[var(--accent)]/45 bg-[color-mix(in_srgb,var(--accent)_5%,var(--surface))] hover:border-[var(--accent)]'
                                          : isDone
                                            ? 'border-[color-mix(in_srgb,var(--ok)_40%,var(--line))] bg-[color-mix(in_srgb,var(--ok)_5%,var(--surface))]'
                                            : 'border-line'
                                    }`}
                                  >
                                    {/* Nút chính mở Chi tiết chủ đề */}
                                    <button
                                      type="button"
                                      onClick={() => setPickedId(topic.id)}
                                      aria-haspopup="dialog"
                                      className="flex w-full flex-col gap-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-[14px]"
                                    >
                                      <div className="flex items-start justify-between gap-2">
                                        <span
                                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] border border-line/80"
                                          style={{
                                            background: isDone
                                              ? 'color-mix(in srgb, var(--ok) 16%, var(--surface))'
                                              : `color-mix(in srgb, ${chColor} 14%, var(--surface))`,
                                            color: isDone ? 'var(--ok)' : chColor,
                                          }}
                                        >
                                          <TopicGlyph topicId={topic.id} iconName={topic.icon} className="h-5 w-5" />
                                        </span>

                                        <div className="flex items-center gap-1.5">
                                          {locked ? (
                                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-600 dark:text-amber-400">
                                              <Lock aria-hidden className="h-3 w-3" />
                                              PRO
                                            </span>
                                          ) : (
                                            <>
                                              {isDone && (
                                                <span
                                                  aria-label={t('Hoàn thành')}
                                                  className="flex h-6 w-6 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--ok)_20%,transparent)] text-ok"
                                                >
                                                  <Check aria-hidden className="h-3.5 w-3.5" />
                                                </span>
                                              )}
                                              <span
                                                data-testid="status-badge"
                                                className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold tabular-nums ${
                                                  isDone
                                                    ? 'bg-[color-mix(in_srgb,var(--ok)_16%,transparent)] text-ok'
                                                    : isLearning
                                                      ? 'bg-[#2B5CFF]/15 text-[#2B5CFF] dark:text-[#7AA2FF]'
                                                      : 'bg-soft text-muted'
                                                }`}
                                              >
                                                {p.done}/{p.total}
                                              </span>
                                            </>
                                          )}
                                        </div>
                                      </div>

                                      <div className="min-w-0">
                                        <span className="block break-words text-[15px] font-extrabold leading-snug text-ink">
                                          {topic.title}
                                        </span>
                                        {locale === 'vi' && (
                                          <span className="mt-0.5 block truncate text-[12px] font-semibold text-muted">
                                            {topic.titleVi}
                                          </span>
                                        )}
                                      </div>

                                      {/* Hàng 3 sao theo topicStars */}
                                      <div className="flex items-center justify-between pt-0.5">
                                        <span className="inline-flex items-center gap-0.5" aria-label={`${stars}/3 sao`}>
                                          {[1, 2, 3].map((n) => (
                                            <Star
                                              key={n}
                                              aria-hidden
                                              className={`h-3.5 w-3.5 ${
                                                n <= stars
                                                  ? 'fill-[#FFB800] text-[#E09F00]'
                                                  : 'fill-transparent text-muted/35'
                                              }`}
                                            />
                                          ))}
                                        </span>
                                        <ChevronRight
                                          aria-hidden
                                          className="h-4 w-4 text-muted transition group-hover:translate-x-0.5 group-hover:text-ink"
                                        />
                                      </div>
                                    </button>

                                    {/* Lối tắt "Tiếp tục" CHỈ hiện khi đang học dở */}
                                    {isLearning && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleStartStudyWithState(topic);
                                        }}
                                        className="mt-3 inline-flex h-8 w-full items-center justify-center rounded-full bg-[var(--accent)] px-3 text-[12px] font-extrabold text-white shadow-2xs transition hover:brightness-105 active:scale-[0.98]"
                                      >
                                        {t('Tiếp tục')}
                                      </button>
                                    )}
                                  </li>
                                );
                              })}
                            </ul>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              /* ===================== CHẾ ĐỘ 2: THƯ VIỆN CHỦ ĐỀ ===================== */
              <div className="space-y-3.5 pb-2">
                <div className="rounded-2xl border border-line bg-surface p-3.5 shadow-xs">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <label className="relative min-w-[220px] flex-1">
                      <span className="sr-only">
                        {t('Tìm chủ đề hoặc từ vựng, ví dụ: gia đình, family…')}
                      </span>
                      <Search
                        aria-hidden
                        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
                      />
                      <input
                        type="text"
                        inputMode="search"
                        data-testid="library-search"
                        value={query}
                        onChange={(e) => {
                          setQuery(e.target.value);
                          setPage(1);
                        }}
                        placeholder={t('Tìm chủ đề hoặc từ vựng, ví dụ: gia đình, family…')}
                        className="h-10 w-full rounded-full border border-line bg-soft pl-10 pr-9 text-[13.5px] font-semibold text-ink outline-none placeholder:text-muted focus:border-[var(--accent)]"
                      />
                      {query && (
                        <button
                          type="button"
                          aria-label={t('Xóa từ khóa')}
                          onClick={() => {
                            setQuery('');
                            setPage(1);
                          }}
                          className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-muted hover:bg-surface hover:text-ink"
                        >
                          <X aria-hidden className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </label>

                    <button
                      type="button"
                      aria-expanded={mobileFiltersOpen}
                      onClick={() => setMobileFiltersOpen((o) => !o)}
                      className="inline-flex h-10 items-center gap-1.5 rounded-full border border-line bg-soft px-4 text-[13px] font-extrabold text-ink transition active:scale-[0.98] sm:hidden"
                    >
                      <SlidersHorizontal aria-hidden className="h-4 w-4" />
                      <span>
                        {activeFilterCount > 0
                          ? t('Bộ lọc ({n})', { n: activeFilterCount })
                          : t('Bộ lọc')}
                      </span>
                    </button>
                  </div>

                  <div
                    className={`${
                      mobileFiltersOpen ? 'mt-3 flex' : 'hidden sm:mt-3 sm:flex'
                    } flex-wrap items-center justify-between gap-2.5`}
                  >
                    <div role="group" aria-label={t('Phạm vi cấp độ')} className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        aria-pressed={libraryScope === 'band'}
                        onClick={() => {
                          setLibraryScope('band');
                          setPage(1);
                        }}
                        className={`h-8 rounded-full px-3 text-[12px] font-extrabold transition ${
                          libraryScope === 'band'
                            ? 'bg-[var(--pill-on-bg)] text-[var(--pill-on-fg)]'
                            : 'bg-soft text-muted hover:text-ink'
                        }`}
                      >
                        {t('Trong {name}', { name: t(activeBandStat.shortName) })}
                      </button>
                      <button
                        type="button"
                        aria-pressed={libraryScope === 'all'}
                        onClick={() => {
                          setLibraryScope('all');
                          setPage(1);
                        }}
                        className={`h-8 rounded-full px-3 text-[12px] font-extrabold transition ${
                          libraryScope === 'all'
                            ? 'bg-[var(--pill-on-bg)] text-[var(--pill-on-fg)]'
                            : 'bg-soft text-muted hover:text-ink'
                        }`}
                      >
                        {t('Tất cả cấp độ')}
                      </button>
                    </div>

                    <div role="group" aria-label={t('Lọc theo trạng thái')} className="flex flex-wrap gap-1.5">
                      {STATUS_OPTIONS.map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          aria-pressed={status === f.id}
                          onClick={() => {
                            setStatus(f.id);
                            setPage(1);
                          }}
                          className={`h-8 rounded-full px-3 text-[12px] font-extrabold transition ${
                            status === f.id
                              ? 'bg-[#2B5CFF] text-white'
                              : 'bg-soft text-muted hover:text-ink'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {activeFilterCount > 0 && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line/60 pt-2.5 text-[12px]">
                      <span className="font-semibold text-muted">{t('Đang lọc:')}</span>
                      {libraryScope === 'all' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-soft px-2.5 py-0.5 font-semibold text-ink">
                          {t('Tất cả cấp độ')}
                          <button
                            type="button"
                            aria-label={t('Bỏ lọc Tất cả cấp độ')}
                            onClick={() => {
                              setLibraryScope('band');
                              setPage(1);
                            }}
                            className="text-muted hover:text-ink"
                          >
                            <X aria-hidden className="h-3 w-3" />
                          </button>
                        </span>
                      )}
                      {status !== 'all' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-soft px-2.5 py-0.5 font-semibold text-ink">
                          {STATUS_OPTIONS.find((s) => s.id === status)?.label}
                          <button
                            type="button"
                            aria-label={t('Bỏ lọc trạng thái')}
                            onClick={() => {
                              setStatus('all');
                              setPage(1);
                            }}
                            className="text-muted hover:text-ink"
                          >
                            <X aria-hidden className="h-3 w-3" />
                          </button>
                        </span>
                      )}
                      {query.trim() && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-soft px-2.5 py-0.5 font-semibold text-ink">
                          “{query.trim()}”
                          <button
                            type="button"
                            aria-label={t('Xóa từ khóa')}
                            onClick={() => {
                              setQuery('');
                              setPage(1);
                            }}
                            className="text-muted hover:text-ink"
                          >
                            <X aria-hidden className="h-3 w-3" />
                          </button>
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={clearFilters}
                        className="ml-auto font-extrabold text-accent hover:underline"
                      >
                        {t('Xóa bộ lọc')}
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between px-1 text-[13px] font-bold text-muted">
                  <span data-testid="library-count">
                    {t('{n} chủ đề', { n: libraryResults.length })}
                  </span>
                </div>

                {libraryResults.length === 0 ? (
                  <div
                    role="status"
                    data-testid="library-empty"
                    className="rounded-2xl border border-line bg-surface p-8 text-center shadow-xs"
                  >
                    {status === 'learning' && !query.trim() ? (
                      <>
                        <p className="text-[16px] font-extrabold text-ink">
                          {t('Bạn chưa bắt đầu chủ đề nào ở cấp này')}
                        </p>
                        <p className="mt-1 text-[13px] font-medium text-muted">
                          {t('Hãy chọn một chủ đề để bắt đầu học và theo dõi tiến độ tại đây.')}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setStatus('all');
                            setPage(1);
                          }}
                          className="mt-4 inline-flex h-10 items-center rounded-full bg-[var(--accent)] px-5 text-[13px] font-extrabold text-white shadow-xs transition hover:brightness-105 active:scale-[0.98]"
                        >
                          {t('Xem các chủ đề')}
                        </button>
                      </>
                    ) : query.trim() ? (
                      <>
                        <p className="text-[16px] font-extrabold text-ink">
                          {t("Chưa tìm thấy chủ đề khớp với '{q}'", { q: query.trim() })}
                        </p>
                        <p className="mt-1 text-[13px] font-medium text-muted">
                          {t('Thử tìm với từ khóa ngắn hơn hoặc mở rộng phạm vi tìm kiếm.')}
                        </p>
                        <div className="mt-4 flex flex-wrap justify-center gap-2">
                          {libraryScope === 'band' && (
                            <button
                              type="button"
                              onClick={() => {
                                setLibraryScope('all');
                                setPage(1);
                              }}
                              className="inline-flex h-10 items-center rounded-full bg-[var(--accent)] px-5 text-[13px] font-extrabold text-white shadow-xs transition hover:brightness-105 active:scale-[0.98]"
                            >
                              {t('Tìm ở mọi cấp độ')}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={clearFilters}
                            className="inline-flex h-10 items-center rounded-full border border-line bg-soft px-5 text-[13px] font-extrabold text-ink transition hover:brightness-105 active:scale-[0.98]"
                          >
                            {t('Xóa bộ lọc')}
                          </button>
                        </div>
                      </>
                    ) : (
                      <>
                        <p className="text-[16px] font-extrabold text-ink">
                          {t('Chưa có chủ đề nào khớp bộ lọc hiện tại.')}
                        </p>
                        <button
                          type="button"
                          onClick={clearFilters}
                          className="mt-4 inline-flex h-10 items-center rounded-full border border-line bg-soft px-5 text-[13px] font-extrabold text-ink transition hover:brightness-105 active:scale-[0.98]"
                        >
                          {t('Xóa bộ lọc')}
                        </button>
                      </>
                    )}
                  </div>
                ) : (
                  <>
                    <ul className="space-y-2.5" aria-label={t('Kết quả thư viện chủ đề')}>
                      {visibleLibrary.map(({ topic, progress: p, chapterTitle, matchReason }) => {
                        const locked = effectiveLockedTopicIds.has(topic.id);
                        const c = BAND_COLOR[topic.band];
                        const isSelected = pickedId === topic.id;
                        return (
                          <li key={topic.id} data-testid="library-row" data-status={p.status}>
                            <button
                              type="button"
                              onClick={() => setPickedId(topic.id)}
                              aria-haspopup="dialog"
                              className={`group flex w-full items-start gap-3.5 rounded-2xl border bg-surface p-3.5 text-left shadow-2xs transition hover:bg-soft/60 active:scale-[0.99] sm:items-center sm:px-4 ${
                                isSelected ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/20' : 'border-line'
                              }`}
                            >
                              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-soft text-ink">
                                <TopicGlyph topicId={topic.id} iconName={topic.icon} className="h-5 w-5" />
                              </span>

                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                                  <span className="line-clamp-2 text-[15px] font-extrabold leading-snug text-ink">
                                    {topic.title}
                                  </span>
                                  {locale === 'vi' && (
                                    <span className="line-clamp-1 text-[13px] font-semibold text-muted">
                                      · {topic.titleVi}
                                    </span>
                                  )}
                                </div>

                                <div className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-muted">
                                  <span className="inline-flex items-center gap-1 font-bold">
                                    <span aria-hidden className="h-1.5 w-1.5 rounded-full" style={{ background: c }} />
                                    {t(BAND_SHORT_NAME[topic.band])}
                                  </span>
                                  <span aria-hidden>·</span>
                                  <span className="truncate">{t(chapterTitle)}</span>
                                  <span aria-hidden>·</span>
                                  <span className="tabular-nums">{t('{n} từ', { n: p.total })}</span>
                                </div>

                                {matchReason && (
                                  <p
                                    data-testid="match-reason"
                                    className="mt-1.5 inline-flex max-w-full items-center gap-1.5 rounded-full bg-[color-mix(in_srgb,#2B5CFF_16%,transparent)] px-2.5 py-0.5 text-[12px] font-bold text-[#2B5CFF] dark:text-[#7AA2FF]"
                                  >
                                    <span className="truncate">
                                      {t("Có từ '{word}' trong bài", { word: matchReason.word })}
                                    </span>
                                    <span className="truncate text-muted">({matchReason.meaning})</span>
                                  </p>
                                )}
                              </div>

                              <div className="flex shrink-0 items-center gap-2">
                                {locked ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2.5 py-1 text-[11px] font-extrabold text-amber-600 dark:text-amber-400">
                                    <Lock aria-hidden className="h-3 w-3" />
                                    PRO
                                  </span>
                                ) : p.status === 'done' ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-[color-mix(in_srgb,var(--ok)_20%,transparent)] px-2.5 py-1 text-[11px] font-extrabold text-ok">
                                    <Check aria-hidden className="h-3 w-3" />
                                    {t('Hoàn thành')}
                                  </span>
                                ) : p.status === 'learning' ? (
                                  <span className="rounded-full bg-[#2B5CFF]/15 px-2.5 py-1 text-[11px] font-extrabold tabular-nums text-[#2B5CFF] dark:text-[#7AA2FF]">
                                    {p.done}/{p.total}
                                  </span>
                                ) : (
                                  <span className="rounded-full bg-soft px-2.5 py-1 text-[11px] font-bold text-muted">
                                    {t('Chưa học')}
                                  </span>
                                )}
                                <ChevronRight
                                  aria-hidden
                                  className="h-4 w-4 text-muted transition group-hover:translate-x-0.5 group-hover:text-ink"
                                />
                              </div>
                            </button>
                          </li>
                        );
                      })}
                    </ul>

                    {remainingLibrary > 0 && (
                      <div className="flex justify-center pt-2">
                        <button
                          type="button"
                          data-testid="library-load-more"
                          onClick={() => setPage((p) => p + 1)}
                          className="inline-flex h-10 items-center gap-2 rounded-full border border-line bg-surface px-5 text-[13px] font-extrabold text-ink shadow-2xs transition hover:bg-soft active:scale-[0.98]"
                        >
                          {t('Xem thêm ({n})', { n: remainingLibrary })}
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          {/* CỘT PHẢI: Guide Card thân thiện khi chưa chọn bài | TopicDetailPanel responsive khi đã chọn */}
          <div className="min-h-0 overflow-y-auto pr-0.5">
            {picked ? (
              <TopicDetailPanel
                variant="responsive"
                topic={picked}
                done={done}
                savedWordIds={savedWordIds}
                locked={effectiveLockedTopicIds.has(picked.id)}
                savedSession={savedSessions[picked.id]}
                allWords={allWords}
                stats={effectiveStats}
                onStatsUpdate={handleStatsUpdate}
                onClose={() => setPickedId(null)}
                onStartStudy={handleStartStudyWithState}
                onPractice={handlePracticeWithState}
                onLockedClick={onLockedClick}
              />
            ) : (
              <aside
                aria-label="Hướng dẫn chọn chủ đề"
                className="hidden flex-col gap-3.5 rounded-2xl border border-line bg-surface p-5 shadow-xs lg:flex"
              >
                <div className="flex items-center justify-center rounded-xl bg-soft/70 p-3.5">
                  <ChapterArt theme="greetings" accent={bandColor} className="h-[112px] w-[168px]" />
                </div>

                <div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-600 dark:text-amber-400">
                    <Sparkles aria-hidden className="h-3 w-3" />
                    Bắt đầu hành trình 4 bước
                  </span>
                  <h2 className="mt-2 text-[18px] font-extrabold leading-snug text-ink">
                    Chọn một chủ đề bên trái để xem chi tiết
                  </h2>
                  <p className="mt-1 text-[12.5px] font-medium leading-relaxed text-muted">
                    Mỗi chủ đề đều có đầy đủ 4 bước luyện siêu vui, nghe phát âm chuẩn và tích lũy 3 sao vàng!
                  </p>
                </div>

                <ol className="space-y-2 text-[12.5px] font-bold text-ink">
                  <li className="flex items-center gap-2.5 rounded-xl border border-line/80 bg-soft/60 px-3 py-2">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#2B5CFF] text-white">
                      <BookOpen aria-hidden className="h-3.5 w-3.5" />
                    </span>
                    <span>① Lý thuyết &amp; Flashcard</span>
                  </li>
                  <li className="flex items-center gap-2.5 rounded-xl border border-line/80 bg-soft/60 px-3 py-2">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#FF9F0A] text-white">
                      <Puzzle aria-hidden className="h-3.5 w-3.5" />
                    </span>
                    <span>② Ghép Câu thông minh</span>
                  </li>
                  <li className="flex items-center gap-2.5 rounded-xl border border-line/80 bg-soft/60 px-3 py-2">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#8E4FD8] text-white">
                      <Brain aria-hidden className="h-3.5 w-3.5" />
                    </span>
                    <span>③ Hồi Tưởng Ngược</span>
                  </li>
                  <li className="flex items-center gap-2.5 rounded-xl border border-line/80 bg-soft/60 px-3 py-2">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--ok)] text-white">
                      <Crosshair aria-hidden className="h-3.5 w-3.5" />
                    </span>
                    <span>④ Chơi Game Chủ Đề</span>
                  </li>
                </ol>
              </aside>
            )}
          </div>
        </div>
      )}

      {/* Modal luyện nhanh nhánh gốc từ (Truy hồi ngược / Ghép câu) */}
      {rootPractice && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={rootPractice.title}
          data-testid="root-practice-modal"
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/60 p-3 backdrop-blur-sm sm:p-5"
          onClick={(e) => {
            if (e.target === e.currentTarget) setRootPractice(null);
          }}
        >
          <div className="my-auto w-full max-w-2xl space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-full bg-surface px-4 py-2 ring-1 ring-line">
              <span className="truncate text-[13px] font-extrabold text-ink">
                {rootPractice.title}
              </span>
              <div className="inline-flex rounded-full bg-soft p-0.5">
                <button
                  type="button"
                  onClick={() =>
                    setRootPractice((prev) => (prev ? { ...prev, mode: 'recall' } : null))
                  }
                  className={`rounded-full px-3 py-1 text-[12px] font-bold transition ${
                    rootPractice.mode === 'recall'
                      ? 'bg-[#2B5CFF] text-white'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  {t('Truy hồi ngược')}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setRootPractice((prev) => (prev ? { ...prev, mode: 'sentence' } : null))
                  }
                  className={`rounded-full px-3 py-1 text-[12px] font-bold transition ${
                    rootPractice.mode === 'sentence'
                      ? 'bg-[#2B5CFF] text-white'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  {t('Ghép câu')}
                </button>
              </div>
            </div>

            {rootPractice.mode === 'recall' ? (
              <ReverseRecallArena
                words={rootPractice.words}
                stats={effectiveStats}
                onStatsUpdate={handleStatsUpdate}
                onClose={() => setRootPractice(null)}
              />
            ) : (
              <SentenceBuilder
                words={rootPractice.words}
                onClose={() => setRootPractice(null)}
              />
            )}
          </div>
        </div>
      )}
    </section>
  );
};
