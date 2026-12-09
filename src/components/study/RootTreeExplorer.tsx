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

const ORIGIN_FILTERS: { id: OriginFilter; label: string; emoji: string }[] = [
  { id: 'all', label: 'Tất cả', emoji: '🌱' },
  { id: 'Latin', label: 'Latin', emoji: '🏛️' },
  { id: 'Greek', label: 'Greek', emoji: '🏺' },
  { id: 'Old English', label: 'Old English', emoji: '🛡️' },
];

const ORIGIN_BADGE: Record<EtymologyOrigin, string> = {
  Latin: 'border-[#2B5CFF]/35 bg-[#2B5CFF]/15 text-[#2B5CFF] dark:border-[#5AA2FF]/40 dark:bg-[#5AA2FF]/20 dark:text-[#5AA2FF]',
  Greek: 'border-[#8B5CF6]/35 bg-[#8B5CF6]/15 text-[#7C3AED] dark:text-[#C4B5FD]',
  'Old English': 'border-ok/35 bg-ok/15 text-ok',
  French: 'border-[#FF9F0A]/40 bg-sun/20 text-sun-ink',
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
      className={`rounded-[32px] border-2 border-line border-b-4 bg-surface p-5 text-ink shadow-[var(--shadow)] sm:p-6 ${className}`}
    >
      {/* Header + Search */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Sprout aria-hidden className="h-4 w-4 text-ok" />
            <span className="text-[11px] font-extrabold tracking-[0.12em] uppercase text-muted">
              🌳 Etymology · Cây gốc từ
            </span>
          </div>
          <h2 className="mt-0.5 text-[21px] font-extrabold tracking-tight text-ink">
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
            className="w-full rounded-full border-2 border-line border-b-4 bg-soft py-2 pr-4 pl-9 text-[13px] font-bold text-ink placeholder:text-muted focus:border-[var(--accent)] focus:bg-surface focus:outline-none"
          />
        </div>
      </div>

      {/* 3D Origin Filter Pills */}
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
              className={`inline-flex items-center gap-1.5 rounded-full border-2 border-b-4 px-4 py-1.5 text-[12px] font-extrabold transition active:translate-y-0.5 active:border-b-2 ${
                active
                  ? 'border-[#1F45C8] bg-[var(--accent)] text-white'
                  : 'border-line bg-soft text-muted hover:text-ink'
              }`}
            >
              <span aria-hidden>{f.emoji}</span>
              {f.label}
            </button>
          );
        })}
      </div>

      {/* Content */}
      {loading ? (
        <div className="mt-6 rounded-[24px] border-2 border-line border-b-4 bg-soft/60 p-8 text-center text-[14px] font-bold text-muted">
          🌱 Đang tải cây gốc từ…
        </div>
      ) : loadError ? (
        <div className="mt-6 rounded-[24px] border-2 border-bad/40 border-b-4 border-b-bad bg-bad/10 p-6 text-center text-[14px] font-bold text-bad">
          {loadError}
        </div>
      ) : filteredRoots.length === 0 ? (
        <div className="mt-6 rounded-[24px] border-2 border-line border-b-4 bg-soft/60 p-8 text-center text-[14px] font-bold text-muted">
          Không tìm thấy gốc từ phù hợp với bộ lọc hiện tại.
        </div>
      ) : (
        <div className="mt-5 grid gap-5 lg:grid-cols-[280px_minmax(0,1fr)]">
          {/* Left Column: Root List with Mastery Progress Bar */}
          <div
            data-testid="root-list"
            className="flex max-h-[460px] flex-col gap-2.5 overflow-y-auto pr-1"
          >
            {filteredRoots.map((entry) => {
              const isSelected = selectedRoot?.id === entry.id;
              let matchedCount = 0;
              let learnedCount = 0;
              for (const id of entry.wordIds) {
                if (wordById.has(id)) {
                  matchedCount += 1;
                  if (learnedSet.has(id)) learnedCount += 1;
                }
              }
              const pct = matchedCount > 0 ? Math.round((learnedCount / matchedCount) * 100) : 0;

              return (
                <button
                  key={entry.id}
                  type="button"
                  data-testid={`root-item-${entry.id}`}
                  aria-current={isSelected ? 'true' : undefined}
                  onClick={() => setSelectedRootId(entry.id)}
                  className={`flex flex-col rounded-[20px] border-2 border-b-4 p-3.5 text-left transition active:translate-y-0.5 active:border-b-2 ${
                    isSelected
                      ? 'border-[var(--accent)] bg-[var(--accent)]/12'
                      : 'border-line bg-soft/75 hover:bg-soft'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[16px] font-extrabold text-ink">{entry.root}</span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${ORIGIN_BADGE[entry.origin]}`}
                    >
                      {entry.origin}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[12px] font-bold text-muted">
                    {entry.meaningVi}
                  </p>
                  <div className="mt-2.5 space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-extrabold text-muted">
                      <span>{matchedCount} từ trong kho</span>
                      <span className={learnedCount > 0 ? 'text-ok' : 'text-muted'}>
                        {learnedCount}/{matchedCount}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-surface ring-1 ring-line/70">
                      <div
                        className="h-full rounded-full bg-ok transition-[width] duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Column: Botanical Visual Root -> Trunk -> Branch Tree */}
          {selectedRoot && (
            <div
              data-testid="root-tree-canvas"
              className="rounded-[26px] border-2 border-line border-b-4 bg-bg p-4 sm:p-5"
            >
              {/* RỄ (Root Node) */}
              <div className="flex flex-col items-center text-center">
                <span className="mb-1.5 text-[10px] font-extrabold uppercase tracking-[0.14em] text-ok">
                  🌱 Rễ gốc
                </span>
                <div className="inline-flex flex-wrap items-center justify-center gap-2 rounded-full border-2 border-[#1F45C8] border-b-4 bg-[var(--accent)] px-5 py-2 text-white shadow-sm">
                  <Sprout aria-hidden className="h-4 w-4" />
                  <span className="text-[17px] font-extrabold">{selectedRoot.root}</span>
                  <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-extrabold">
                    {selectedRoot.origin}
                  </span>
                </div>
                <p className="mt-2.5 text-[15px] font-extrabold text-ink">
                  Nghĩa gốc: “{selectedRoot.meaningVi}”
                </p>

                {/* THÂN (Botanical Trunk connector) */}
                <div
                  aria-hidden
                  className="my-2 h-6 w-1.5 rounded-full bg-ok/50"
                />

                <div className="w-full max-w-xl rounded-[20px] border-2 border-line border-b-4 bg-surface px-4 py-3 text-[13px] font-semibold text-muted">
                  <span className="mr-1.5 font-extrabold text-ok">🌿 Thân cây:</span>
                  {selectedRoot.description}
                </div>

                <div
                  aria-hidden
                  className="my-2 h-5 w-1.5 rounded-full bg-ok/50"
                />
              </div>

              {/* Action bar for branches */}
              <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 rounded-full border-2 border-line bg-surface px-3 py-1 text-[12px] font-extrabold text-muted">
                  <GitBranch aria-hidden className="h-4 w-4 text-ok" />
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
                    className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#1F45C8] border-b-4 bg-[var(--accent)] px-4 py-2 text-[12px] font-extrabold text-white transition hover:brightness-105 active:translate-y-0.5 active:border-b-2"
                  >
                    <Play aria-hidden className="h-3.5 w-3.5 fill-current" />
                    Luyện nhanh nhánh gốc từ này
                  </button>
                )}
              </div>

              {/* CÀNH (Branch Word Cards) */}
              {branchWords.length === 0 ? (
                <p className="rounded-[18px] border-2 border-line bg-surface p-4 text-center text-[13px] font-bold text-muted">
                  Chưa có từ tương ứng trong phạm vi từ vựng hiện tại.
                </p>
              ) : (
                <ul className="relative space-y-3 pl-5 before:absolute before:top-2 before:bottom-2 before:left-1.5 before:w-1 before:rounded-full before:bg-ok/45">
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
                        className={`relative rounded-[20px] border-2 border-b-4 bg-surface p-4 before:absolute before:top-7 before:-left-3.5 before:h-1 before:w-3.5 before:rounded-full before:bg-ok/50 ${
                          isLearned
                            ? 'border-ok/45 border-b-ok/75'
                            : 'border-line'
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2.5">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[17px] font-extrabold text-ink">
                                {w.word}
                              </span>
                              <span className="text-[12px] font-semibold text-muted">
                                {w.ipa}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${
                                  isLearned
                                    ? 'border-ok/40 bg-ok/15 text-ok'
                                    : 'border-line bg-soft text-muted'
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
                            <p className="mt-1 text-[14px] font-extrabold text-ink/90">
                              {w.vietnamese}
                            </p>
                            <p className="mt-2 inline-block rounded-xl bg-soft px-3 py-1.5 text-[12px] font-bold text-muted">
                              🍃 {breakdown}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => soundService.speakWord(w.word)}
                            aria-label={`Nghe phát âm ${w.word}`}
                            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-line border-b-4 bg-soft text-ink transition hover:bg-soft/80 active:translate-y-0.5 active:border-b-2"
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
