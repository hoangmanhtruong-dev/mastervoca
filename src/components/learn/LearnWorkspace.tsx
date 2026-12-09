'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import type { LevelBand, Topic, UserStats, VocabWord } from '@/types/vocab';
import { LEVEL_BANDS } from '@/data/vocabData';
import { StorageService } from '@/services/storageService';
import { useLocale } from '@/i18n/LocaleProvider';
import {
  groupTopicsByChapter,
  pickFeaturedTopic,
  readSavedStudySessions,
  searchTopicLibrary,
  topicProgress,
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
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Crosshair,
  Library,
  Lock,
  Map as MapIcon,
  Search,
  SlidersHorizontal,
  Sparkles,
  Sprout,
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

/** Trang Học: 2 chế độ ngang hàng Lộ trình (theo chương) & Thư viện chủ đề (tìm kiếm + lọc) + Panel Chi tiết chủ đề */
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
  const [query, setQuery] = useState<string>(initial.query);
  const [page, setPage] = useState<number>(Math.max(1, initial.page));
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [bandMenuOpen, setBandMenuOpen] = useState(false);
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

  // Khôi phục vị trí cuộn khi quay lại từ màn học
  useEffect(() => {
    if (restoredScrollRef.current) return;
    restoredScrollRef.current = true;
    const top = savedScrollTopRef.current;
    if (top > 0 && typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo({ top, behavior: 'instant' as ScrollBehavior });
    }
  }, []);

  // Đồng bộ trạng thái ra ngoài để khôi phục khi quay lại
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
    () => groupTopicsByChapter(allTopics, band, done, effectiveLockedTopicIds, savedSessions),
    [allTopics, band, done, effectiveLockedTopicIds, savedSessions]
  );

  // Chương mở mặc định: ưu tiên chương người dùng đã chọn nếu thuộc cấp hiện tại, không thì chương hiện tại
  const effectiveOpenChapterId = useMemo(() => {
    if (openChapterId === '__none__') return null;
    if (openChapterId && chapters.some((c) => c.id === openChapterId)) return openChapterId;
    return chapters.find((c) => c.isCurrent)?.id ?? chapters[0]?.id ?? null;
  }, [openChapterId, chapters]);

  const featured = useMemo(
    () => pickFeaturedTopic(allTopics, band, done, effectiveLockedTopicIds, savedSessions),
    [allTopics, band, done, effectiveLockedTopicIds, savedSessions]
  );

  const libraryResults = useMemo(
    () =>
      searchTopicLibrary(allTopics, {
        band: libraryScope === 'all' ? 'all' : band,
        status,
        query,
        done,
      }),
    [allTopics, libraryScope, band, status, query, done]
  );

  const visibleLibrary = useMemo(
    () => libraryResults.slice(0, page * PAGE_SIZE),
    [libraryResults, page]
  );
  const remainingLibrary = Math.max(0, libraryResults.length - visibleLibrary.length);

  const picked = useMemo(() => allTopics.find((tp) => tp.id === pickedId) ?? null, [allTopics, pickedId]);

  const activeFilterCount =
    (libraryScope === 'all' ? 1 : 0) + (status !== 'all' ? 1 : 0) + (query.trim() ? 1 : 0);

  const handleSelectBand = (next: LevelBand) => {
    setBandMenuOpen(false);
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
      const currentlyOpen = curr === '__none__' ? null : curr && chapters.some((c) => c.id === curr) ? curr : effectiveOpenChapterId;
      return currentlyOpen === chapterId ? '__none__' : chapterId;
    });
  };

  const clearFilters = () => {
    setQuery('');
    setStatus('all');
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
    <section id="levels" className="pb-4">
      {/* Đầu trang gọn: tiêu đề + chuyển chế độ ngang hàng sticky */}
      <div className="mb-4 mt-1 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[28px] font-extrabold leading-[1.1] tracking-[-0.03em] text-ink sm:text-[34px]">
          {t('Lộ trình từ vựng')}
        </h1>
      </div>

      {/* Thanh sticky gọn trong vùng nội dung, né Dynamic Island (cao 60px ở đỉnh) */}
      <div className="sticky top-[62px] z-20 -mx-2 mb-4 rounded-[20px] bg-bg/92 px-2 py-2 backdrop-blur-md">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="group"
            aria-label={t('Chế độ xem Học')}
            className="inline-flex rounded-full bg-surface p-1 ring-1 ring-line"
          >
            <button
              type="button"
              data-testid="mode-roadmap"
              aria-pressed={mode === 'roadmap'}
              onClick={() => setMode('roadmap')}
              className={`inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-[13px] font-bold transition ${
                mode === 'roadmap'
                  ? 'bg-[#2B5CFF] text-white shadow-sm'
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
              className={`inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-[13px] font-bold transition ${
                mode === 'library'
                  ? 'bg-[#2B5CFF] text-white shadow-sm'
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
              className={`inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-[13px] font-bold transition ${
                mode === 'roots'
                  ? 'bg-[#2B5CFF] text-white shadow-sm'
                  : 'text-muted hover:text-ink'
              }`}
            >
              <Sprout aria-hidden className="h-3.5 w-3.5" />
              {t('Cây gốc từ')}
            </button>
          </div>

          {/* Bộ chọn 4 cấp độ gọn: 4 pill 1 hàng trên desktop, dropdown trên cửa sổ hẹp */}
          <div className="relative">
            {/* Desktop 1 hàng */}
            <div
              role="tablist"
              aria-label={t('Cấp độ')}
              className="hidden items-center gap-1.5 md:flex"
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
                            background: `color-mix(in srgb, ${c} 18%, var(--surface))`,
                            borderColor: c,
                          }
                        : undefined
                    }
                    className={`inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-[13px] font-bold transition ${
                      active
                        ? 'text-ink'
                        : 'border-transparent bg-surface text-muted hover:text-ink'
                    }`}
                  >
                    <span
                      aria-hidden
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ background: c }}
                    />
                    <span>{t(shortName)}</span>
                    <span className="text-[11px] font-semibold opacity-75 tabular-nums">{pct}%</span>
                  </button>
                );
              })}
            </div>

            {/* Màn hình hẹp: dropdown gọn */}
            <div className="md:hidden">
              <button
                type="button"
                aria-expanded={bandMenuOpen}
                aria-haspopup="listbox"
                data-testid="band-dropdown-trigger"
                onClick={() => setBandMenuOpen((o) => !o)}
                className="inline-flex h-9 items-center gap-2 rounded-full border border-line bg-surface px-3.5 text-[13px] font-bold text-ink"
              >
                <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: bandColor }} />
                <span>{t(activeBandStat.shortName)}</span>
                <ChevronDown aria-hidden className="h-3.5 w-3.5 text-muted" />
              </button>
              {bandMenuOpen && (
                <div
                  role="listbox"
                  aria-label={t('Chọn cấp độ')}
                  className="absolute right-0 top-11 z-30 w-56 rounded-[20px] border border-line bg-surface p-1.5 shadow-xl"
                >
                  {bandStats.map(({ b, shortName, pct, topics: n }) => {
                    const active = b.id === band;
                    const c = BAND_COLOR[b.id];
                    return (
                      <button
                        key={b.id}
                        type="button"
                        role="option"
                        aria-selected={active}
                        onClick={() => handleSelectBand(b.id)}
                        className={`flex w-full items-center justify-between gap-2 rounded-[14px] px-3 py-2 text-left text-[13px] font-semibold transition ${
                          active ? 'bg-soft text-ink' : 'text-muted hover:bg-soft/60 hover:text-ink'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: c }} />
                          <span>{t(shortName)}</span>
                        </span>
                        <span className="text-[11px] tabular-nums opacity-75">
                          {n} · {pct}%
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Dòng thông tin gọn của cấp đang xem */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-[18px] bg-surface px-4 py-2.5 text-[13px]">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 min-w-0">
          <span
            className="inline-flex items-center gap-1.5 font-bold"
            style={{ color: bandColor }}
          >
            <span>{t(activeBandStat.shortName)}</span>
            <span className="text-[11px] font-semibold opacity-80">({BAND_LABEL[band]})</span>
          </span>
          <span aria-hidden className="text-muted">·</span>
          <span className="font-semibold tabular-nums text-ink">
            {t('{got}/{total} từ · {n} chủ đề ({pct}%)', {
              got: activeBandStat.got,
              total: activeBandStat.total,
              n: activeBandStat.topics,
              pct: activeBandStat.pct,
            })}
          </span>
          <span className="hidden text-muted xl:inline">· {t(bandInfo.subtitle)}</span>
        </div>
        <span className="text-[11px] font-medium text-muted">
          {t('Phân loại bộ từ tham khảo')}
        </span>
      </div>

      {preferredGameName && (
        <div
          role="status"
          className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-[20px] bg-soft px-4 py-2.5 text-[13px]"
        >
          <span className="font-medium">
            {t('Bạn đã chọn game {name}. Bấm Luyện tập ở một chủ đề để chơi.', { name: preferredGameName })}
          </span>
          {onClearPreferred && (
            <button
              type="button"
              onClick={onClearPreferred}
              className="rounded-full px-2 py-0.5 font-semibold text-accent hover:underline"
            >
              {t('Bỏ chọn')}
            </button>
          )}
        </div>
      )}

      {/* ===================== CHẾ ĐỘ 3: CÂY GỐC TỪ ===================== */}
      {mode === 'roots' ? (
        <RootTreeExplorer
          allWords={allWords}
          stats={effectiveStats}
          onPracticeWords={(words, title) =>
            setRootPractice({ words, title, mode: 'recall' })
          }
        />
      ) : mode === 'roadmap' ? (
        <div className="space-y-5">
          {/* Thẻ Bài học nổi bật (~190-210px trên desktop để thấy tiêu đề chương đầu ngay ở 1366x768) */}
          {featured === null ? (
            <p role="status" className="rounded-[24px] bg-surface p-8 text-center text-[15px] font-medium text-muted">
              {t('Chưa có chủ đề nào trong cấp độ này.')}
            </p>
          ) : featured.kind === 'completed-band' ? (
            <div
              data-testid="featured-lesson"
              className="flex flex-wrap items-center justify-between gap-4 rounded-[26px] border border-line bg-surface p-5 sm:p-6"
            >
              <div className="min-w-0 max-w-xl">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[color-mix(in_srgb,var(--ok)_18%,transparent)] px-3 py-1 text-[12px] font-bold text-ok">
                  <CheckCircle2 aria-hidden className="h-3.5 w-3.5" />
                  {t('Đã hoàn thành cấp độ')}
                </span>
                <h2 className="mt-2.5 text-[22px] font-extrabold leading-tight tracking-[-0.02em] text-ink">
                  {t('Bạn đã hoàn thành toàn bộ cấp độ này')}
                </h2>
                <p className="mt-1 text-[14px] font-medium text-muted">
                  {t('Đã thuộc {n} chủ đề ({words} từ). Bạn có thể ôn lại hoặc chuyển sang cấp độ tiếp theo.', {
                    n: featured.totalTopics,
                    words: featured.totalWords,
                  })}
                </p>
                {featured.nextBand && (
                  <button
                    type="button"
                    onClick={() => handleSelectBand(featured.nextBand!)}
                    className="mt-4 inline-flex h-10 items-center gap-2 rounded-full bg-[#2B5CFF] px-5 text-[14px] font-bold text-white transition hover:brightness-110 active:scale-95"
                  >
                    <span>{t('Chuyển sang {name}', { name: t(BAND_SHORT_NAME[featured.nextBand]) })}</span>
                    <ArrowRight aria-hidden className="h-4 w-4" />
                  </button>
                )}
              </div>
              <ChapterArt
                theme="academic"
                accent="var(--ok)"
                className="hidden h-[136px] w-[200px] shrink-0 sm:block"
              />
            </div>
          ) : (
            <div
              data-testid="featured-lesson"
              className="relative flex min-h-[184px] items-center justify-between gap-5 overflow-hidden rounded-[26px] border border-line bg-surface p-5 sm:px-6 sm:py-5 lg:min-h-[196px]"
              style={{
                background: `linear-gradient(135deg, color-mix(in srgb, #2B5CFF 12%, var(--surface)) 0%, var(--surface) 60%, color-mix(in srgb, ${bandColor} 10%, var(--surface)) 100%)`,
              }}
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-[12px] font-bold">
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

                <h2 className="mt-2 break-words text-[22px] font-extrabold leading-tight tracking-[-0.02em] text-ink sm:text-[26px]">
                  {featured.topic.title}
                </h2>
                {locale === 'vi' && (
                  <p className="mt-0.5 truncate text-[14px] font-medium text-muted">
                    {featured.topic.titleVi}
                  </p>
                )}

                <p className="mt-2 text-[13px] font-semibold tabular-nums text-muted">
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

                <div className="mt-4 flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    data-testid="featured-cta"
                    onClick={() => handleStartStudyWithState(featured.topic)}
                    className="inline-flex h-10 items-center gap-2 rounded-full bg-[#2B5CFF] px-5 text-[14px] font-bold text-white transition hover:brightness-110 active:scale-95"
                  >
                    <Zap aria-hidden className="h-4 w-4 shrink-0" />
                    <span>
                      {featured.kind === 'continue' ? t('Tiếp tục bài học') : t('Bắt đầu bài học')}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPickedId(featured.topic.id)}
                    className="inline-flex h-10 items-center gap-1.5 rounded-full bg-soft px-4 text-[13px] font-semibold text-ink transition hover:brightness-110 active:scale-95"
                  >
                    <BookOpen aria-hidden className="h-3.5 w-3.5 text-muted" />
                    <span>{t('Xem nội dung bài')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handlePracticeWithState(featured.topic)}
                    className="inline-flex h-10 items-center gap-1.5 rounded-full bg-soft px-4 text-[13px] font-semibold text-ink transition hover:brightness-110 active:scale-95"
                  >
                    <Crosshair aria-hidden className="h-3.5 w-3.5 text-muted" />
                    <span>{t('Luyện tập')}</span>
                  </button>
                </div>
              </div>

              <ChapterArt
                theme={featured.theme}
                accent={bandColor}
                className="hidden h-[142px] w-[204px] shrink-0 sm:block lg:h-[150px] lg:w-[220px]"
              />
            </div>
          )}

          {/* Mục lục dọc 1 cột theo chương (Accordion) */}
          {chapters.length > 0 && (
            <div className="space-y-3" aria-label={t('Danh sách chương học')}>
              {chapters.map((ch, idx) => {
                const isOpen = effectiveOpenChapterId === ch.id;
                const chapterDone = ch.doneTopics === ch.totalTopics && ch.totalTopics > 0;
                return (
                  <div
                    key={ch.id}
                    data-testid="chapter-accordion"
                    data-chapter-id={ch.id}
                    className="overflow-hidden rounded-[22px] border border-line bg-surface"
                  >
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => toggleChapter(ch.id)}
                      className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition hover:bg-soft/60 sm:px-5"
                    >
                      <span
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px]"
                        style={{
                          background: chapterDone
                            ? 'color-mix(in srgb, var(--ok) 18%, transparent)'
                            : `color-mix(in srgb, ${bandColor} 16%, transparent)`,
                          color: chapterDone ? 'var(--ok)' : bandColor,
                        }}
                      >
                        <TopicGlyph topicId={ch.id} iconName={ch.icon} className="h-5 w-5" />
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-muted">
                            {t('Chương {n}', { n: idx + 1 })}
                          </span>
                          {ch.isCurrent && (
                            <span className="rounded-full bg-[color-mix(in_srgb,#2B5CFF_18%,transparent)] px-2 py-0.5 text-[10px] font-bold text-[#6B92FF]">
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
                          <p className="text-[12px] font-bold tabular-nums text-ink">
                            {t('{done}/{total} chủ đề', { done: ch.doneTopics, total: ch.totalTopics })}
                          </p>
                          <div className="mt-1 h-1.5 w-24 overflow-hidden rounded-full bg-soft">
                            <div
                              className="h-full rounded-full transition-[width] duration-200"
                              style={{
                                width: `${ch.pct}%`,
                                background: chapterDone ? 'var(--ok)' : bandColor,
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
                      <ul className="divide-y divide-line/60 border-t border-line/70 px-2 py-1.5 sm:px-3">
                        {ch.topics.map((topic) => {
                          const p = topicProgress(topic, done);
                          const locked = effectiveLockedTopicIds.has(topic.id);
                          const sess = savedSessions[topic.id];
                          const isLearning =
                            !locked && (p.status === 'learning' || (p.status === 'new' && Boolean(sess && sess.seenCount > 0)));
                          const isDone = !locked && p.status === 'done';

                          return (
                            <li
                              key={topic.id}
                              data-testid="topic-row"
                              data-status={p.status}
                              className="py-1"
                            >
                              <div
                                className={`group relative flex items-center gap-3 rounded-[16px] px-3 py-2.5 transition ${
                                  isLearning
                                    ? 'bg-[color-mix(in_srgb,#2B5CFF_10%,var(--soft))] hover:bg-[color-mix(in_srgb,#2B5CFF_15%,var(--soft))]'
                                    : 'bg-transparent hover:bg-soft/80'
                                }`}
                              >
                                {isLearning && (
                                  <span
                                    aria-hidden
                                    className="absolute bottom-2.5 left-0 top-2.5 w-1 rounded-r-full bg-[#2B5CFF]"
                                  />
                                )}

                                {/* Nút chính của hàng: mở Panel Chi tiết chủ đề */}
                                <button
                                  type="button"
                                  onClick={() => setPickedId(topic.id)}
                                  aria-haspopup="dialog"
                                  className="flex min-w-0 flex-1 items-center gap-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-[12px]"
                                >
                                  {/* Chỉ báo trạng thái bên trái */}
                                  <span className="flex w-14 shrink-0 items-center justify-center">
                                    {locked ? (
                                      <span className="inline-flex items-center gap-1 rounded-full bg-soft px-2 py-0.5 text-[11px] font-bold text-muted">
                                        <Lock aria-hidden className="h-3 w-3" />
                                        PRO
                                      </span>
                                    ) : isDone ? (
                                      <span
                                        aria-label={t('Hoàn thành')}
                                        className="flex h-7 w-7 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--ok)_20%,transparent)] text-ok"
                                      >
                                        <Check aria-hidden className="h-4 w-4" />
                                      </span>
                                    ) : isLearning ? (
                                      <span className="inline-flex items-center gap-1 rounded-full bg-[#2B5CFF]/20 px-2 py-0.5 text-[11px] font-bold text-[#7AA2FF]">
                                        {t('Đang học')}
                                      </span>
                                    ) : (
                                      <span className="rounded-full bg-soft px-2 py-0.5 text-[11px] font-semibold tabular-nums text-muted">
                                        {t('{n} từ', { n: p.total })}
                                      </span>
                                    )}
                                  </span>

                                  {/* Tên Anh + Việt */}
                                  <span className="min-w-0 flex-1">
                                    <span className="block break-words text-[15px] font-bold leading-snug text-ink">
                                      {topic.title}
                                    </span>
                                    {locale === 'vi' && (
                                      <span className="mt-0.5 block break-words text-[13px] font-medium text-muted">
                                        {topic.titleVi}
                                      </span>
                                    )}
                                  </span>

                                  {/* Tiến độ phải */}
                                  {!locked && (
                                    <span
                                      data-testid="status-badge"
                                      className={`shrink-0 text-[12px] font-bold tabular-nums ${
                                        isDone ? 'text-ok' : isLearning ? 'text-ink' : 'text-muted'
                                      }`}
                                    >
                                      {p.done}/{p.total}
                                    </span>
                                  )}
                                  <ChevronRight
                                    aria-hidden
                                    className="h-4 w-4 shrink-0 text-muted transition group-hover:translate-x-0.5 group-hover:text-ink"
                                  />
                                </button>

                                {/* Lối tắt "Tiếp tục" chỉ hiện trên hàng đang học dở */}
                                {isLearning && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleStartStudyWithState(topic);
                                    }}
                                    className="shrink-0 rounded-full bg-[#2B5CFF] px-3.5 py-1.5 text-[12px] font-bold text-white transition hover:brightness-110 active:scale-95"
                                  >
                                    {t('Tiếp tục')}
                                  </button>
                                )}
                              </div>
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
        <div className="space-y-4">
          {/* Thanh tìm kiếm + bộ lọc */}
          <div className="rounded-[22px] border border-line bg-surface p-3.5 sm:p-4">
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
                  className="h-11 w-full rounded-full bg-soft pl-10 pr-9 text-[14px] font-medium text-ink outline-none placeholder:text-muted focus:ring-2 focus:ring-[var(--accent)]"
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

              {/* Nút Bộ lọc trên màn hình hẹp */}
              <button
                type="button"
                aria-expanded={mobileFiltersOpen}
                onClick={() => setMobileFiltersOpen((o) => !o)}
                className="inline-flex h-11 items-center gap-1.5 rounded-full bg-soft px-4 text-[13px] font-bold text-ink sm:hidden"
              >
                <SlidersHorizontal aria-hidden className="h-4 w-4" />
                <span>
                  {activeFilterCount > 0
                    ? t('Bộ lọc ({n})', { n: activeFilterCount })
                    : t('Bộ lọc')}
                </span>
              </button>
            </div>

            {/* Nhóm bộ lọc: luôn hiện trên sm+, bật/tắt trên màn hình hẹp */}
            <div
              className={`${
                mobileFiltersOpen ? 'mt-3 flex' : 'hidden sm:mt-3 sm:flex'
              } flex-wrap items-center justify-between gap-2.5`}
            >
              {/* Phạm vi cấp độ */}
              <div role="group" aria-label={t('Phạm vi cấp độ')} className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  aria-pressed={libraryScope === 'band'}
                  onClick={() => {
                    setLibraryScope('band');
                    setPage(1);
                  }}
                  className={`h-8 rounded-full px-3 text-[12px] font-bold transition ${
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
                  className={`h-8 rounded-full px-3 text-[12px] font-bold transition ${
                    libraryScope === 'all'
                      ? 'bg-[var(--pill-on-bg)] text-[var(--pill-on-fg)]'
                      : 'bg-soft text-muted hover:text-ink'
                  }`}
                >
                  {t('Tất cả cấp độ')}
                </button>
              </div>

              {/* Trạng thái */}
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
                    className={`h-8 rounded-full px-3 text-[12px] font-bold transition ${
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

            {/* Chip bộ lọc đang áp dụng + nút Xóa bộ lọc */}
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
                  className="ml-auto font-bold text-accent hover:underline"
                >
                  {t('Xóa bộ lọc')}
                </button>
              </div>
            )}
          </div>

          {/* Số lượng kết quả */}
          <div className="flex items-center justify-between px-1 text-[13px] font-semibold text-muted">
            <span data-testid="library-count">
              {t('{n} chủ đề', { n: libraryResults.length })}
            </span>
          </div>

          {/* Trạng thái rỗng phân biệt rõ 2 tình huống */}
          {libraryResults.length === 0 ? (
            <div
              role="status"
              data-testid="library-empty"
              className="rounded-[24px] border border-line bg-surface p-8 text-center"
            >
              {status === 'learning' && !query.trim() ? (
                <>
                  <p className="text-[16px] font-bold text-ink">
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
                    className="mt-4 inline-flex h-10 items-center rounded-full bg-[#2B5CFF] px-5 text-[13px] font-bold text-white transition hover:brightness-110"
                  >
                    {t('Xem các chủ đề')}
                  </button>
                </>
              ) : query.trim() ? (
                <>
                  <p className="text-[16px] font-bold text-ink">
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
                        className="inline-flex h-10 items-center rounded-full bg-[#2B5CFF] px-5 text-[13px] font-bold text-white transition hover:brightness-110"
                      >
                        {t('Tìm ở mọi cấp độ')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="inline-flex h-10 items-center rounded-full bg-soft px-5 text-[13px] font-bold text-ink transition hover:brightness-110"
                    >
                      {t('Xóa bộ lọc')}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p className="text-[16px] font-bold text-ink">
                    {t('Chưa có chủ đề nào khớp bộ lọc hiện tại.')}
                  </p>
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="mt-4 inline-flex h-10 items-center rounded-full bg-soft px-5 text-[13px] font-bold text-ink transition hover:brightness-110"
                  >
                    {t('Xóa bộ lọc')}
                  </button>
                </>
              )}
            </div>
          ) : (
            <>
              <ul className="space-y-2" aria-label={t('Kết quả thư viện chủ đề')}>
                {visibleLibrary.map(({ topic, progress: p, chapterTitle, matchReason }) => {
                  const locked = effectiveLockedTopicIds.has(topic.id);
                  const c = BAND_COLOR[topic.band];
                  return (
                    <li key={topic.id} data-testid="library-row" data-status={p.status}>
                      <button
                        type="button"
                        onClick={() => setPickedId(topic.id)}
                        aria-haspopup="dialog"
                        className="group flex w-full items-start gap-3.5 rounded-[20px] border border-line bg-surface p-3.5 text-left transition hover:bg-soft/70 sm:items-center sm:px-4"
                      >
                        <span
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-soft text-ink"
                        >
                          <TopicGlyph topicId={topic.id} iconName={topic.icon} className="h-5 w-5" />
                        </span>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                            <span className="line-clamp-2 text-[15px] font-bold leading-snug text-ink">
                              {topic.title}
                            </span>
                            {locale === 'vi' && (
                              <span className="line-clamp-1 text-[13px] font-medium text-muted">
                                · {topic.titleVi}
                              </span>
                            )}
                          </div>

                          <div className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-muted">
                            <span className="inline-flex items-center gap-1 font-semibold">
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
                              className="mt-1.5 inline-flex max-w-full items-center gap-1.5 rounded-full bg-[color-mix(in_srgb,#2B5CFF_16%,transparent)] px-2.5 py-0.5 text-[12px] font-semibold text-[#7AA2FF]"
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
                            <span className="inline-flex items-center gap-1 rounded-full bg-soft px-2.5 py-1 text-[11px] font-bold text-muted">
                              <Lock aria-hidden className="h-3 w-3" />
                              PRO
                            </span>
                          ) : p.status === 'done' ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[color-mix(in_srgb,var(--ok)_20%,transparent)] px-2.5 py-1 text-[11px] font-bold text-ok">
                              <Check aria-hidden className="h-3 w-3" />
                              {t('Hoàn thành')}
                            </span>
                          ) : p.status === 'learning' ? (
                            <span className="rounded-full bg-[#2B5CFF]/20 px-2.5 py-1 text-[11px] font-bold tabular-nums text-[#7AA2FF]">
                              {p.done}/{p.total}
                            </span>
                          ) : (
                            <span className="rounded-full bg-soft px-2.5 py-1 text-[11px] font-semibold text-muted">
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
                    className="inline-flex h-10 items-center gap-2 rounded-full bg-surface px-5 text-[13px] font-bold text-ink ring-1 ring-line transition hover:bg-soft active:scale-95"
                  >
                    {t('Xem thêm ({n})', { n: remainingLibrary })}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Panel Chi tiết chủ đề dùng chung */}
      {picked && (
        <TopicDetailPanel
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
