'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Compass, Network, Sparkles, Volume2, X } from 'lucide-react';
import type { LevelBand, VocabWord, WordEnrichment } from '@/types/vocab';
import {
  getWordEnrichmentSync,
  loadBandEnrichment,
  type BandEnrichmentMap,
} from '@/lib/learning/vocabLoader';
import { soundService } from '@/services/soundService';

export interface WordWebModalProps {
  word: VocabWord;
  allWords: VocabWord[];
  onClose: () => void;
  onSelectWord?: (word: VocabWord) => void;
}

export type WordWebBranch = 'synonym' | 'antonym' | 'wordFamily' | 'collocation' | 'related';

interface SatelliteNode {
  id: string;
  label: string;
  sublabel?: string;
  meaningVi?: string;
  branch: WordWebBranch;
  matchedWord?: VocabWord;
  x: number;
  y: number;
}

const BRANCH_META: Record<
  WordWebBranch,
  { label: string; emoji: string; color: string; pillClass: string }
> = {
  synonym: {
    label: 'Đồng nghĩa',
    emoji: '🤝',
    color: '#10B981',
    pillClass: 'border-ok/40 border-b-ok/70 bg-ok/15 text-ok',
  },
  antonym: {
    label: 'Trái nghĩa',
    emoji: '⚡',
    color: '#EF4444',
    pillClass: 'border-bad/40 border-b-bad/70 bg-bad/15 text-bad',
  },
  wordFamily: {
    label: 'Gia đình từ',
    emoji: '👨‍👩‍👧',
    color: '#8B5CF6',
    pillClass: 'border-[#8B5CF6]/40 border-b-[#7C3AED]/75 bg-[#8B5CF6]/15 text-[#7C3AED] dark:text-[#C4B5FD]',
  },
  collocation: {
    label: 'Collocation',
    emoji: '🧩',
    color: '#F59E0B',
    pillClass: 'border-[#F59E0B]/45 border-b-[#D97706]/80 bg-sun/20 text-sun-ink',
  },
  related: {
    label: 'Cùng chủ đề',
    emoji: '🌟',
    color: 'var(--accent)',
    pillClass: 'border-[var(--accent)]/40 border-b-[var(--accent)]/75 bg-[var(--accent)]/15 text-[var(--accent)]',
  },
};

const SVG_W = 640;
const SVG_H = 400;
const CX = SVG_W / 2;
const CY = SVG_H / 2;
const MAX_SATELLITES = 10;

function truncateLabel(text: string, max = 16): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

export const WordWebModal: React.FC<WordWebModalProps> = ({
  word,
  allWords,
  onClose,
  onSelectWord,
}) => {
  const [centerWord, setCenterWord] = useState<VocabWord>(word);
  const [history, setHistory] = useState<VocabWord[]>([]);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [bandMaps, setBandMaps] = useState<Partial<Record<LevelBand, BandEnrichmentMap>>>({});

  const wordById = useMemo(() => {
    const map = new Map<string, VocabWord>();
    for (const item of allWords) {
      map.set(item.id, item);
    }
    return map;
  }, [allWords]);

  const wordByLower = useMemo(() => {
    const map = new Map<string, VocabWord>();
    for (const item of allWords) {
      const key = item.word.trim().toLowerCase();
      if (!map.has(key)) map.set(key, item);
    }
    return map;
  }, [allWords]);

  // Tải lazy dữ liệu làm giàu cho band của từ trung tâm
  useEffect(() => {
    const band = centerWord.band;
    if (bandMaps[band]) return;

    let cancelled = false;
    loadBandEnrichment(band)
      .then((data) => {
        if (!cancelled) {
          setBandMaps((prev) => ({ ...prev, [band]: data }));
        }
      })
      .catch(() => {
        // Fallback mượt từ dữ liệu có sẵn trong allWords
      });

    return () => {
      cancelled = true;
    };
  }, [centerWord.band, bandMaps]);

  // Đóng bằng phím Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const enrichment: WordEnrichment | undefined = useMemo(() => {
    return bandMaps[centerWord.band]?.[centerWord.id] ?? getWordEnrichmentSync(centerWord.id);
  }, [bandMaps, centerWord.band, centerWord.id]);

  const satellites: SatelliteNode[] = useMemo(() => {
    const raw: Omit<SatelliteNode, 'x' | 'y'>[] = [];
    const seenKeys = new Set<string>([centerWord.word.trim().toLowerCase()]);

    const pushItem = (
      branch: WordWebBranch,
      label: string,
      opts: { sublabel?: string; meaningVi?: string; matchedWord?: VocabWord } = {}
    ) => {
      if (raw.length >= MAX_SATELLITES) return;
      const clean = label.trim();
      if (!clean) return;
      const key = `${branch}:${clean.toLowerCase()}`;
      if (seenKeys.has(key)) return;
      if (branch !== 'collocation' && seenKeys.has(clean.toLowerCase())) return;
      seenKeys.add(key);
      if (branch !== 'collocation') seenKeys.add(clean.toLowerCase());

      const matched = opts.matchedWord ?? wordByLower.get(clean.toLowerCase());
      raw.push({
        id: `${branch}-${clean.toLowerCase().replace(/\s+/g, '-')}`,
        label: clean,
        sublabel: opts.sublabel ?? matched?.partOfSpeech,
        meaningVi: opts.meaningVi ?? matched?.vietnamese,
        branch,
        matchedWord: matched,
      });
    };

    const web = enrichment?.wordWeb;
    if (web) {
      for (const syn of (web.synonyms ?? []).slice(0, 2)) {
        const matched = wordById.get(syn) ?? wordByLower.get(syn.toLowerCase());
        pushItem('synonym', matched?.word ?? syn, { matchedWord: matched });
      }
      for (const ant of (web.antonyms ?? []).slice(0, 2)) {
        const matched = wordById.get(ant) ?? wordByLower.get(ant.toLowerCase());
        pushItem('antonym', matched?.word ?? ant, { matchedWord: matched });
      }
      for (const fam of (web.wordFamily ?? []).slice(0, 2)) {
        const matched = wordByLower.get(fam.word.toLowerCase());
        pushItem('wordFamily', fam.word, {
          sublabel: fam.pos,
          meaningVi: fam.vi,
          matchedWord: matched,
        });
      }
      for (const col of (web.collocations ?? []).slice(0, 2)) {
        pushItem('collocation', col);
      }
      for (const relId of (web.relatedIds ?? []).slice(0, 4)) {
        const relWord = wordById.get(relId);
        if (relWord) {
          pushItem('related', relWord.word, {
            sublabel: relWord.partOfSpeech,
            meaningVi: relWord.vietnamese,
            matchedWord: relWord,
          });
        }
      }
    }

    // Fallback mượt nếu chưa có enrichment hoặc ít node
    if (centerWord.collocation) {
      pushItem('collocation', centerWord.collocation);
    }

    if (raw.length < 6) {
      const sameTopic = allWords.filter(
        (w) => w.topicId === centerWord.topicId && w.id !== centerWord.id
      );
      for (const w of sameTopic) {
        if (raw.length >= 8) break;
        pushItem('related', w.word, {
          sublabel: w.partOfSpeech,
          meaningVi: w.vietnamese,
          matchedWord: w,
        });
      }
    }

    const total = raw.length;
    const rx = total > 7 ? 228 : 206;
    const ry = total > 7 ? 148 : 134;

    return raw.map((item, idx) => {
      const angle = (idx / Math.max(1, total)) * Math.PI * 2 - Math.PI / 2;
      return {
        ...item,
        x: Math.round(CX + Math.cos(angle) * rx),
        y: Math.round(CY + Math.sin(angle) * ry),
      };
    });
  }, [allWords, centerWord, enrichment, wordById, wordByLower]);

  const selectedNode = useMemo(
    () => satellites.find((n) => n.id === selectedNodeId) ?? null,
    [satellites, selectedNodeId]
  );

  const handleSelectSatellite = (node: SatelliteNode) => {
    setSelectedNodeId(node.id);
    soundService.speakWord(node.label);
  };

  const handleMakeCenter = (nextWord: VocabWord) => {
    setHistory((prev) => [...prev.slice(-5), centerWord]);
    setCenterWord(nextWord);
    setSelectedNodeId(null);
    soundService.speakWord(nextWord.word);
    onSelectWord?.(nextWord);
  };

  const handleGoBack = () => {
    if (history.length === 0) return;
    const prevWord = history[history.length - 1];
    setHistory((prev) => prev.slice(0, -1));
    setCenterWord(prevWord);
    setSelectedNodeId(null);
    onSelectWord?.(prevWord);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Mạng lưới từ: ${centerWord.word}`}
      data-testid="word-web-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 backdrop-blur-sm sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-[32px] border-2 border-line border-b-4 bg-surface text-ink shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b-2 border-line px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            {history.length > 0 && (
              <button
                type="button"
                onClick={handleGoBack}
                aria-label="Quay lại từ trước"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-line border-b-4 bg-soft text-ink transition hover:bg-soft/80 active:translate-y-0.5 active:border-b-2"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Network aria-hidden className="h-4 w-4 text-[var(--accent)]" />
                <span className="text-[11px] font-extrabold tracking-[0.12em] uppercase text-muted">
                  Mạng lưới từ · Word Web
                </span>
              </div>
              <h2 className="truncate text-[21px] font-extrabold tracking-tight text-ink">
                {enrichment?.visualCue?.emoji ? `${enrichment.visualCue.emoji} ` : '🕸️ '}
                {centerWord.word}{' '}
                <span className="text-[14px] font-bold text-muted">
                  — {centerWord.vietnamese}
                </span>
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => soundService.speakWord(centerWord.word)}
              aria-label={`Phát âm ${centerWord.word}`}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border-2 border-line border-b-4 bg-soft text-ink transition hover:bg-soft/80 active:translate-y-0.5 active:border-b-2"
            >
              <Volume2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng mạng lưới từ"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border-2 border-line border-b-4 bg-soft text-ink transition hover:bg-soft/80 active:translate-y-0.5 active:border-b-2"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {/* Vivid Color-Coded Legend Pills */}
          <div className="mb-3.5 flex flex-wrap items-center gap-2">
            {(Object.keys(BRANCH_META) as WordWebBranch[]).map((branchKey) => {
              const meta = BRANCH_META[branchKey];
              return (
                <span
                  key={branchKey}
                  className={`inline-flex items-center gap-1.5 rounded-full border-2 border-b-[3px] px-3 py-1 text-[12px] font-extrabold ${meta.pillClass}`}
                >
                  <span aria-hidden>{meta.emoji}</span>
                  {meta.label}
                </span>
              );
            })}
          </div>

          {/* Interactive SVG Mindmap */}
          <div className="relative overflow-hidden rounded-[26px] border-2 border-line border-b-4 bg-bg p-2.5">
            <svg
              viewBox={`0 0 ${SVG_W} ${SVG_H}`}
              className="h-auto w-full select-none"
              role="img"
              aria-label={`Sơ đồ liên kết từ ${centerWord.word} gồm ${satellites.length} nhánh`}
            >
              {/* Kid-friendly thick connecting lines */}
              {satellites.map((node) => {
                const meta = BRANCH_META[node.branch];
                const isSelected = selectedNode?.id === node.id;
                return (
                  <g key={`line-${node.id}`}>
                    {isSelected && (
                      <line
                        x1={CX}
                        y1={CY}
                        x2={node.x}
                        y2={node.y}
                        stroke={meta.color}
                        strokeWidth={9}
                        strokeOpacity={0.2}
                        strokeLinecap="round"
                      />
                    )}
                    <line
                      x1={CX}
                      y1={CY}
                      x2={node.x}
                      y2={node.y}
                      stroke={meta.color}
                      strokeWidth={isSelected ? 4.5 : 3}
                      strokeOpacity={isSelected ? 0.98 : 0.55}
                      strokeLinecap="round"
                      strokeDasharray={node.branch === 'collocation' ? '7 6' : undefined}
                    />
                  </g>
                );
              })}

              {/* Glossy 3D Center Orb (tap-to-speak) */}
              <g
                role="button"
                tabIndex={0}
                aria-label={`Từ trung tâm: ${centerWord.word}`}
                className="cursor-pointer"
                onClick={() => soundService.speakWord(centerWord.word)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    soundService.speakWord(centerWord.word);
                  }
                }}
              >
                <circle
                  cx={CX}
                  cy={CY}
                  r={62}
                  fill="var(--accent)"
                  fillOpacity={0.14}
                />
                {/* 3D bottom lip shadow */}
                <circle
                  cx={CX}
                  cy={CY + 4}
                  r={48}
                  fill="var(--accent-strong)"
                />
                {/* Main orb */}
                <circle
                  cx={CX}
                  cy={CY}
                  r={48}
                  fill="var(--accent)"
                  stroke="#ffffff"
                  strokeOpacity={0.45}
                  strokeWidth={2.5}
                />
                {/* Glossy top sheen */}
                <ellipse
                  cx={CX}
                  cy={CY - 22}
                  rx={28}
                  ry={13}
                  fill="#ffffff"
                  fillOpacity={0.22}
                />
                <text
                  x={CX}
                  y={CY - 3}
                  textAnchor="middle"
                  fill="#ffffff"
                  fontSize="16"
                  fontWeight="800"
                >
                  {truncateLabel(centerWord.word, 12)}
                </text>
                <text
                  x={CX}
                  y={CY + 15}
                  textAnchor="middle"
                  fill="#ffffff"
                  fillOpacity={0.9}
                  fontSize="11.5"
                  fontWeight="700"
                >
                  {truncateLabel(centerWord.vietnamese, 14)}
                </text>
              </g>

              {/* Chunky 3D Satellite Pills */}
              {satellites.map((node) => {
                const meta = BRANCH_META[node.branch];
                const isSelected = selectedNode?.id === node.id;
                const pillW = Math.min(146, Math.max(94, node.label.length * 8 + 30));
                const pillH = 42;

                return (
                  <g
                    key={node.id}
                    data-testid={`word-web-node-${node.label.toLowerCase().replace(/\s+/g, '-')}`}
                    role="button"
                    tabIndex={0}
                    aria-label={`${meta.label}: ${node.label}`}
                    className="cursor-pointer transition-transform"
                    onClick={() => handleSelectSatellite(node)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleSelectSatellite(node);
                      }
                    }}
                  >
                    {/* 3D pill bottom lip */}
                    <rect
                      x={node.x - pillW / 2}
                      y={node.y - pillH / 2 + 3.5}
                      width={pillW}
                      height={pillH}
                      rx={21}
                      fill={meta.color}
                      fillOpacity={isSelected ? 0.9 : 0.45}
                    />
                    {/* Main pill */}
                    <rect
                      x={node.x - pillW / 2}
                      y={node.y - pillH / 2}
                      width={pillW}
                      height={pillH}
                      rx={21}
                      fill="var(--surface)"
                      stroke={meta.color}
                      strokeWidth={isSelected ? 3.5 : 2.25}
                    />
                    <circle
                      cx={node.x - pillW / 2 + 14}
                      cy={node.y}
                      r={5}
                      fill={meta.color}
                    />
                    <text
                      x={node.x + 6}
                      y={node.y + 4.5}
                      textAnchor="middle"
                      fill="var(--ink)"
                      fontSize="12.5"
                      fontWeight="800"
                    >
                      {truncateLabel(node.label, 14)}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Bento Quick Meaning Detail Card */}
          {selectedNode ? (
            <div
              data-testid="word-web-detail-card"
              className="mt-4 flex flex-col gap-3 rounded-[24px] border-2 border-line border-b-4 bg-soft p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border-2 border-b-[3px] px-2.5 py-0.5 text-[11px] font-extrabold ${BRANCH_META[selectedNode.branch].pillClass}`}
                  >
                    <span aria-hidden>{BRANCH_META[selectedNode.branch].emoji}</span>
                    {BRANCH_META[selectedNode.branch].label}
                  </span>
                  {selectedNode.sublabel && (
                    <span className="rounded-full bg-surface px-2 py-0.5 text-[11px] font-bold text-muted">
                      {selectedNode.sublabel}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-baseline gap-2">
                  <span className="text-[20px] font-extrabold text-ink">
                    {selectedNode.label}
                  </span>
                  {selectedNode.matchedWord?.ipa && (
                    <span className="text-[13px] font-semibold text-muted">
                      {selectedNode.matchedWord.ipa}
                    </span>
                  )}
                </div>
                <p className="text-[13px] font-semibold text-muted">
                  {selectedNode.meaningVi ??
                    'Cụm từ / liên kết ngữ cảnh đi kèm với từ trung tâm.'}
                </p>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => soundService.speakWord(selectedNode.label)}
                  className="inline-flex items-center gap-1.5 rounded-full border-2 border-line border-b-4 bg-surface px-4 py-2 text-[13px] font-extrabold text-ink transition hover:bg-bg active:translate-y-0.5 active:border-b-2"
                >
                  <Volume2 aria-hidden className="h-4 w-4" />
                  🔊 Nghe
                </button>
                {selectedNode.matchedWord && (
                  <button
                    type="button"
                    data-testid="word-web-make-center"
                    onClick={() => handleMakeCenter(selectedNode.matchedWord!)}
                    className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#1F45C8] border-b-4 bg-[var(--accent)] px-4 py-2 text-[13px] font-extrabold text-white transition hover:brightness-105 active:translate-y-0.5 active:border-b-2"
                  >
                    <Compass aria-hidden className="h-4 w-4" />
                    🧭 Đặt làm tâm
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="mt-4 flex items-center gap-2.5 rounded-[22px] border-2 border-line border-b-4 bg-soft/75 px-4 py-3.5 text-[13px] font-bold text-muted">
              <Sparkles aria-hidden className="h-4 w-4 shrink-0 text-[var(--accent)]" />
              <span>
                Bấm vào bất kỳ nhánh vệ tinh nào để nghe phát âm, xem nghĩa nhanh hoặc đặt làm tâm để khám phá chuỗi từ liên hoàn.
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
