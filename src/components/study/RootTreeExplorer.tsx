'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  GitBranch,
  Play,
  Search,
  Sprout,
  Volume2,
} from 'lucide-react';
import type {
  EtymologyOrigin,
  LevelBand,
  RootTreeEntry,
  UserStats,
  VocabWord,
} from '@/types/vocab';
import {
  getWordEnrichmentSync,
  loadBandEnrichment,
  loadRootsIndex,
  type BandEnrichmentMap,
} from '@/lib/learning/vocabLoader';
import { soundService } from '@/services/soundService';

export interface RootTreeExplorerProps {
  allWords: VocabWord[];
  stats: UserStats;
  onPracticeWords?: (words: VocabWord[], title: string) => void;
  className?: string;
}

type OriginFilter = 'all' | 'Latin' | 'Greek' | 'Old English';

const ORIGIN_FILTERS: { id: OriginFilter; label: string }[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'Latin', label: 'Latin' },
  { id: 'Greek', label: 'Greek' },
  { id: 'Old English', label: 'Old English' },
];

const ORIGIN_BADGE: Record<EtymologyOrigin, string> = {
  Latin: 'bg-[#2B5CFF]/15 text-[#2B5CFF] dark:bg-[#5AA2FF]/20 dark:text-[#5AA2FF]',
  Greek: 'bg-[#8B5CF6]/15 text-[#8B5CF6]',
  'Old English': 'bg-ok/15 text-ok',
  French: 'bg-sun/20 text-sun-ink',
};

export const RootTreeExplorer: React.FC<RootTreeExplorerProps> = ({
  allWords,
  stats,
  onPracticeWords,
  className = '',
}) => {
  const [roots, setRoots] = useState<RootTreeEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [originFilter, setOriginFilter] = useState<OriginFilter>('all');
  const [selectedRootId, setSelectedRootId] = useState<string | null>(null);
  const [bandMaps, setBandMaps] = useState<Partial<Record<LevelBand, BandEnrichmentMap>>>({});

  const wordById = useMemo(() => {
    const map = new Map<string, VocabWord>();
    for (const w of allWords) map.set(w.id, w);
    return map;
  }, [allWords]);

  const learnedSet = useMemo(() => {
    const set = new Set<string>(stats.completedWordIds);
    for (const [id, entry] of Object.entries(stats.srs ?? {})) {
      if (entry.box >= 3) set.add(id);
    }
    return set;
  }, [stats.completedWordIds, stats.srs]);

  // Tải danh mục gốc từ
  useEffect(() => {
    let cancelled = false;
    loadRootsIndex()
      .then((data) => {
        if (cancelled) return;
        setRoots(data);
        setLoading(false);
        setLoadError(null);
      })
      .catch(() => {
        if (cancelled) return;
        setLoading(false);
        setLoadError('Không thể tải dữ liệu cây gốc từ lúc này.');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredRoots = useMemo(() => {
    const q = search.trim().toLowerCase();
    return roots.filter((entry) => {
      if (originFilter !== 'all' && entry.origin !== originFilter) return false;
      if (!q) return true;
      if (
        entry.root.toLowerCase().includes(q) ||
        entry.meaningVi.toLowerCase().includes(q) ||
        entry.description.toLowerCase().includes(q)
      ) {
        return true;
      }
      return entry.wordIds.some((id) => {
        const w = wordById.get(id);
        return (
          w &&
          (w.word.toLowerCase().includes(q) || w.vietnamese.toLowerCase().includes(q))
        );
      });
    });
  }, [roots, originFilter, search, wordById]);

  const selectedRoot = useMemo(() => {
    if (filteredRoots.length === 0) return null;
    if (selectedRootId) {
      const found = filteredRoots.find((r) => r.id === selectedRootId);
      if (found) return found;
    }
    return filteredRoots[0];
  }, [filteredRoots, selectedRootId]);

  const branchWords = useMemo(() => {
    if (!selectedRoot) return [];
    const seen = new Set<string>();
    const out: VocabWord[] = [];
    for (const id of selectedRoot.wordIds) {
      const w = wordById.get(id);
      if (w && !seen.has(w.id)) {
        seen.add(w.id);
        out.push(w);
      }
    }
    return out;
  }, [selectedRoot, wordById]);

  // Tải lazy enrichment cho các band có trong nhánh đang xem để hiện breakdown chuẩn
  useEffect(() => {
    const bands = Array.from(new Set(branchWords.map((w) => w.band)));
    let cancelled = false;

    for (const band of bands) {
      if (bandMaps[band]) continue;
      loadBandEnrichment(band)
        .then((data) => {
          if (!cancelled) {
            setBandMaps((prev) => ({ ...prev, [band]: data }));
          }
        })
        .catch(() => {
          // Dùng fallback breakdown từ RootTreeEntry
        });
    }

    return () => {
      cancelled = true;
    };
  }, [branchWords, bandMaps]);

  const learnedInBranch = useMemo(
    () => branchWords.filter((w) => learnedSet.has(w.id)).length,
    [branchWords, learnedSet]
  );

  return (
    <section
      data-testid="root-tree-explorer"
      aria-label="Khám phá cây gốc từ"
      className={`rounded-[28px] bg-surface p-5 text-ink shadow-[var(--shadow)] ring-1 ring-line/70 ${className}`}
    >
      {/* Header + Search + Origin Filter */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Sprout aria-hidden className="h-4 w-4 text-ok" />
            <span className="text-[11px] font-bold tracking-[0.12em] uppercase text-muted">
              Etymology · Cây gốc từ
            </span>
          </div>
          <h2 className="mt-0.5 text-[20px] font-extrabold tracking-tight text-ink">
            Học 1 gốc từ, mở khóa cả nhánh từ vựng
          </h2>
        </div>

        <div className="relative w-full sm:w-64">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm gốc từ hoặc nghĩa…"
            aria-label="Tìm gốc từ"
            data-testid="root-search-input"
            className="w-full rounded-full bg-soft py-2 pr-4 pl-9 text-[13px] font-semibold text-ink placeholder:text-muted focus:ring-2 focus:ring-[var(--accent)] focus:outline-none"
          />
        </div>
      </div>

      {/* Origin Filter Pills */}
      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Lọc theo nguồn gốc">
        {ORIGIN_FILTERS.map((f) => {
          const active = originFilter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              data-testid={`root-origin-${f.id}`}
              aria-pressed={active}
              onClick={() => setOriginFilter(f.id)}
              className={`rounded-full px-3.5 py-1.5 text-[12px] font-bold transition ${
                active
                  ? 'bg-[var(--accent)] text-white'
                  : 'bg-soft text-muted hover:text-ink'
              }`}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      {/* Content */}
      {loading ? (
        <div className="mt-6 rounded-[22px] bg-soft/60 p-8 text-center text-[14px] font-semibold text-muted">
          Đang tải cây gốc từ…
        </div>
      ) : loadError ? (
        <div className="mt-6 rounded-[22px] bg-bad/10 p-6 text-center text-[14px] font-semibold text-bad">
          {loadError}
        </div>
      ) : filteredRoots.length === 0 ? (
        <div className="mt-6 rounded-[22px] bg-soft/60 p-8 text-center text-[14px] font-semibold text-muted">
          Không tìm thấy gốc từ phù hợp với bộ lọc hiện tại.
        </div>
      ) : (
        <div className="mt-5 grid gap-5 lg:grid-cols-[270px_minmax(0,1fr)]">
          {/* Root List */}
          <div
            data-testid="root-list"
            className="flex max-h-[440px] flex-col gap-2 overflow-y-auto pr-1"
          >
            {filteredRoots.map((entry) => {
              const isSelected = selectedRoot?.id === entry.id;
              const matchedCount = entry.wordIds.reduce(
                (acc, id) => acc + (wordById.has(id) ? 1 : 0),
                0
              );
              return (
                <button
                  key={entry.id}
                  type="button"
                  data-testid={`root-item-${entry.id}`}
                  aria-current={isSelected ? 'true' : undefined}
                  onClick={() => setSelectedRootId(entry.id)}
                  className={`flex flex-col rounded-[18px] p-3 text-left transition ${
                    isSelected
                      ? 'bg-[var(--accent)]/12 ring-2 ring-[var(--accent)]'
                      : 'bg-soft/75 hover:bg-soft'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[15px] font-extrabold text-ink">{entry.root}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${ORIGIN_BADGE[entry.origin]}`}
                    >
                      {entry.origin}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[12px] font-semibold text-muted">
                    {entry.meaningVi}
                  </p>
                  <span className="mt-1.5 text-[11px] font-bold text-muted">
                    {matchedCount} từ trong kho
                  </span>
                </button>
              );
            })}
          </div>

          {/* Visual Root -> Trunk -> Branch Tree */}
          {selectedRoot && (
            <div
              data-testid="root-tree-canvas"
              className="rounded-[24px] bg-bg p-4 ring-1 ring-line/70 sm:p-5"
            >
              {/* RỄ (Root Node) */}
              <div className="flex flex-col items-center text-center">
                <div className="inline-flex flex-wrap items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-5 py-2 text-white shadow-sm">
                  <Sprout aria-hidden className="h-4 w-4" />
                  <span className="text-[16px] font-extrabold">{selectedRoot.root}</span>
                  <span className="rounded-full bg-white/20 px-2 py-0.5 text-[11px] font-bold">
                    {selectedRoot.origin}
                  </span>
                </div>
                <p className="mt-2 text-[14px] font-extrabold text-ink">
                  Nghĩa gốc: “{selectedRoot.meaningVi}”
                </p>

                {/* THÂN (Trunk connector) */}
                <div aria-hidden className="my-2 h-6 w-0.5 rounded-full bg-[var(--accent)]/45" />

                <div className="w-full max-w-xl rounded-[18px] bg-surface px-4 py-3 text-[13px] font-medium text-muted ring-1 ring-line/70">
                  {selectedRoot.description}
                </div>

                <div aria-hidden className="my-2 h-5 w-0.5 rounded-full bg-[var(--accent)]/45" />
              </div>

              {/* Action bar for branches */}
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[12px] font-bold text-muted">
                  <GitBranch aria-hidden className="h-4 w-4 text-[var(--accent)]" />
                  <span>
                    {branchWords.length} nhánh từ ·{' '}
                    <strong className="text-ok">{learnedInBranch} đã thuộc</strong>
                  </span>
                </div>

                {onPracticeWords && branchWords.length > 0 && (
                  <button
                    type="button"
                    data-testid="root-practice-btn"
                    onClick={() =>
                      onPracticeWords(branchWords, `Gốc từ: ${selectedRoot.root}`)
                    }
                    className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2 text-[12px] font-bold text-white transition hover:opacity-95 active:scale-95"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    Luyện nhanh nhánh gốc từ này
                  </button>
                )}
              </div>

              {/* CÀNH (Branch Word Cards) */}
              {branchWords.length === 0 ? (
                <p className="rounded-[16px] bg-surface p-4 text-center text-[13px] font-medium text-muted">
                  Chưa có từ tương ứng trong phạm vi từ vựng hiện tại.
                </p>
              ) : (
                <ul className="relative space-y-2.5 pl-4 before:absolute before:top-2 before:bottom-2 before:left-1.5 before:w-0.5 before:rounded-full before:bg-[var(--accent)]/35">
                  {branchWords.map((w) => {
                    const isLearned = learnedSet.has(w.id);
                    const enriched =
                      bandMaps[w.band]?.[w.id] ?? getWordEnrichmentSync(w.id);
                    const breakdown =
                      enriched?.etymology?.breakdown ??
                      `${selectedRoot.root} (${selectedRoot.meaningVi}) → ${w.word} (${w.vietnamese})`;

                    return (
                      <li
                        key={w.id}
                        data-testid={`root-branch-word-${w.id}`}
                        className="relative rounded-[18px] bg-surface p-3.5 ring-1 ring-line/70 before:absolute before:top-6 before:-left-2.5 before:h-0.5 before:w-2.5 before:bg-[var(--accent)]/45"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[16px] font-extrabold text-ink">
                                {w.word}
                              </span>
                              <span className="text-[12px] font-medium text-muted">
                                {w.ipa}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                                  isLearned
                                    ? 'bg-ok/15 text-ok'
                                    : 'bg-soft text-muted'
                                }`}
                              >
                                {isLearned ? (
                                  <CheckCircle2 aria-hidden className="h-3 w-3" />
                                ) : (
                                  <Circle aria-hidden className="h-3 w-3" />
                                )}
                                {isLearned ? 'Đã thuộc' : 'Chưa học'}
                              </span>
                            </div>
                            <p className="mt-0.5 text-[13px] font-bold text-ink/90">
                              {w.vietnamese}
                            </p>
                            <p className="mt-1 text-[12px] font-medium text-muted">
                              {breakdown}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => soundService.speakWord(w.word)}
                            aria-label={`Nghe phát âm ${w.word}`}
                            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-soft text-ink transition hover:bg-soft/80 active:scale-95"
                          >
                            <Volume2 className="h-4 w-4" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
