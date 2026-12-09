'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Flame,
  RotateCcw,
  Star,
  Trophy,
  Volume2,
  X,
  XCircle,
} from 'lucide-react';
import type { LevelBand, SentenceBuilderItem, VocabWord } from '@/types/vocab';
import {
  getWordEnrichmentSync,
  loadBandEnrichment,
  type BandEnrichmentMap,
} from '@/lib/learning/vocabLoader';
import { soundService } from '@/services/soundService';

export interface SentenceBuilderProps {
  words: VocabWord[];
  onComplete?: (summary: { correct: number; total: number }) => void;
  onWordResult?: (wordId: string, ok: boolean) => void;
  onClose: () => void;
}

interface ChipToken {
  id: string;
  text: string;
  isDistractor: boolean;
}

function fallbackSentenceItem(word: VocabWord): SentenceBuilderItem {
  const rawSentence = (word.example || `I like ${word.word}.`).trim();
  const cleanCore = rawSentence.replace(/[.!?]+$/, '').trim();
  const parts = cleanCore.split(/\s+/).filter(Boolean);
  const chunks = parts.length >= 2 ? parts : ['I', 'see', word.word];
  return {
    sentence: rawSentence,
    vi: word.exampleVi || word.vietnamese,
    chunks,
    distractorChunks: [],
  };
}

function deterministicShuffle<T>(items: readonly T[], seed: string): T[] {
  const arr = [...items];
  if (arr.length <= 1) return arr;

  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const nextRand = () => {
    hash = Math.imul(hash ^ (hash >>> 15), 2246822507);
    hash ^= hash >>> 13;
    return (hash >>> 0) / 4294967296;
  };

  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(nextRand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }

  // Đảm bảo thứ tự đã xáo trộn khác thứ tự gốc nếu có >= 2 phần tử
  const sameOrder = arr.every((val, idx) => val === items[idx]);
  if (sameOrder && arr.length >= 2) {
    [arr[0], arr[arr.length - 1]] = [arr[arr.length - 1], arr[0]];
  }
  return arr;
}

function normalizeChunk(text: string): string {
  return text.trim().toLowerCase().replace(/[.!?]+$/, '');
}

export const SentenceBuilder: React.FC<SentenceBuilderProps> = ({
  words,
  onComplete,
  onWordResult,
  onClose,
}) => {
  const [index, setIndex] = useState(0);
  const [includeDistractors, setIncludeDistractors] = useState(false);
  const [placedIds, setPlacedIds] = useState<string[]>([]);
  const [checked, setChecked] = useState<'idle' | 'correct' | 'wrong'>('idle');
  const [correctCount, setCorrectCount] = useState(0);
  const [streak, setStreak] = useState(0);
  const [finished, setFinished] = useState(false);
  const [reportedIds, setReportedIds] = useState<Record<string, boolean>>({});
  const [bandMaps, setBandMaps] = useState<Partial<Record<LevelBand, BandEnrichmentMap>>>({});

  // Tải enrichment cho các band xuất hiện trong danh sách từ
  useEffect(() => {
    const bands = Array.from(new Set(words.map((w) => w.band)));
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
          // Dùng fallback từ word.example
        });
    }

    return () => {
      cancelled = true;
    };
  }, [words, bandMaps]);

  const currentWord = words[index];

  const currentItem: SentenceBuilderItem | null = useMemo(() => {
    if (!currentWord) return null;
    const enriched =
      bandMaps[currentWord.band]?.[currentWord.id] ??
      getWordEnrichmentSync(currentWord.id);
    if (enriched?.sentenceBuilder?.chunks?.length) {
      return enriched.sentenceBuilder;
    }
    return fallbackSentenceItem(currentWord);
  }, [bandMaps, currentWord]);

  const hasDistractors = (currentItem?.distractorChunks?.length ?? 0) > 0;

  const allChips: ChipToken[] = useMemo(() => {
    if (!currentWord || !currentItem) return [];
    const base: ChipToken[] = currentItem.chunks.map((text, idx) => ({
      id: `${currentWord.id}-c-${idx}`,
      text,
      isDistractor: false,
    }));
    const extras: ChipToken[] = includeDistractors
      ? (currentItem.distractorChunks ?? []).map((text, idx) => ({
          id: `${currentWord.id}-d-${idx}`,
          text,
          isDistractor: true,
        }))
      : [];
    return deterministicShuffle([...base, ...extras], `${currentWord.id}-${includeDistractors ? 'd' : 'n'}`);
  }, [currentWord, currentItem, includeDistractors]);

  const chipMap = useMemo(() => {
    const map = new Map<string, ChipToken>();
    for (const chip of allChips) map.set(chip.id, chip);
    return map;
  }, [allChips]);

  const placedChips = useMemo(
    () => placedIds.map((id) => chipMap.get(id)).filter((c): c is ChipToken => Boolean(c)),
    [placedIds, chipMap]
  );

  const availableChips = useMemo(() => {
    const placedSet = new Set(placedIds);
    return allChips.filter((c) => !placedSet.has(c.id));
  }, [allChips, placedIds]);

  const handlePlaceChip = (chipId: string) => {
    if (checked === 'correct') return;
    if (checked === 'wrong') setChecked('idle');
    setPlacedIds((prev) => (prev.includes(chipId) ? prev : [...prev, chipId]));
  };

  const handleRemoveChip = (chipId: string) => {
    if (checked === 'correct') return;
    if (checked === 'wrong') setChecked('idle');
    setPlacedIds((prev) => prev.filter((id) => id !== chipId));
  };

  const handleResetTray = () => {
    setPlacedIds([]);
    setChecked('idle');
  };

  const handleToggleDistractors = () => {
    setIncludeDistractors((prev) => !prev);
    setPlacedIds([]);
    setChecked('idle');
  };

  const handleCheck = useCallback(() => {
    if (!currentWord || !currentItem || placedChips.length === 0) return;

    const expected = currentItem.chunks;
    const isExact =
      placedChips.length === expected.length &&
      placedChips.every(
        (chip, idx) => normalizeChunk(chip.text) === normalizeChunk(expected[idx])
      );

    if (isExact) {
      setChecked('correct');
      setStreak((prev) => prev + 1);
      soundService.speakWord(currentItem.sentence);
      if (reportedIds[currentWord.id] === undefined) {
        setCorrectCount((prev) => prev + 1);
        setReportedIds((prev) => ({ ...prev, [currentWord.id]: true }));
        onWordResult?.(currentWord.id, true);
      }
    } else {
      setChecked('wrong');
      setStreak(0);
      soundService.playErrorSound();
      if (reportedIds[currentWord.id] === undefined) {
        setReportedIds((prev) => ({ ...prev, [currentWord.id]: false }));
        onWordResult?.(currentWord.id, false);
      }
    }
  }, [currentWord, currentItem, placedChips, reportedIds, onWordResult]);

  const handleNext = useCallback(() => {
    if (index + 1 >= words.length) {
      setFinished(true);
      onComplete?.({ correct: correctCount, total: words.length });
      return;
    }
    setIndex((prev) => prev + 1);
    setPlacedIds([]);
    setChecked('idle');
  }, [index, words.length, correctCount, onComplete]);

  // Hỗ trợ nhấn Enter để kiểm tra hoặc sang câu tiếp
  useEffect(() => {
    if (finished) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Enter') return;
      if (e.target instanceof HTMLButtonElement) return;
      e.preventDefault();
      if (checked === 'idle') {
        handleCheck();
      } else {
        handleNext();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [checked, finished, handleCheck, handleNext]);

  if (words.length === 0) {
    return (
      <section
        data-testid="sentence-builder"
        className="mx-auto w-full max-w-xl rounded-[32px] border-2 border-line border-b-4 bg-surface p-7 text-center text-ink shadow-[var(--shadow)]"
      >
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-line border-b-4 bg-soft text-2xl">
          🧩
        </div>
        <p className="mt-3 text-[15px] font-extrabold text-muted">
          Chưa có từ vựng để luyện ghép câu.
        </p>
        <button
          type="button"
          onClick={onClose}
          className="mt-5 rounded-full border-2 border-line border-b-4 bg-soft px-6 py-2.5 text-[14px] font-extrabold text-ink transition hover:bg-soft/80 active:translate-y-0.5 active:border-b-2"
        >
          Quay lại
        </button>
      </section>
    );
  }

  if (finished) {
    const percent = Math.round((correctCount / words.length) * 100);
    const earnedStars = percent >= 85 ? 3 : percent >= 50 ? 2 : correctCount > 0 ? 1 : 0;

    return (
      <section
        data-testid="sentence-builder-summary"
        className="mx-auto w-full max-w-xl rounded-[32px] border-2 border-line border-b-4 bg-surface p-6 text-center text-ink shadow-[var(--shadow)] sm:p-7"
      >
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-[26px] border-2 border-[#D4A800]/60 border-b-4 border-b-[#B58900] bg-sun text-[#1C1400] shadow-md">
          <Trophy className="h-10 w-10" />
        </div>

        <div
          className="mt-4 flex items-center justify-center gap-2"
          role="img"
          aria-label={`${earnedStars} trên 3 sao`}
        >
          {[1, 2, 3].map((n) => (
            <Star
              key={n}
              aria-hidden
              className={`h-9 w-9 transition-transform ${
                n <= earnedStars
                  ? 'scale-105 fill-[#FFD60A] text-[#D97706] drop-shadow-xs'
                  : 'text-line'
              }`}
            />
          ))}
        </div>

        <h2 className="mt-3 text-[24px] font-extrabold tracking-tight">
          Hoàn thành Ghép câu!
        </h2>
        <p className="mt-1.5 text-[14px] font-semibold text-muted">
          Bạn ghép đúng{' '}
          <strong className="font-extrabold text-ink">
            {correctCount}/{words.length}
          </strong>{' '}
          câu ({percent}%).
        </p>

        <div className="mt-5 grid grid-cols-2 gap-3">
          <div className="rounded-[20px] border-2 border-ok/35 border-b-4 border-b-ok/60 bg-ok/12 p-3">
            <p className="text-[22px] font-extrabold text-ok">{correctCount}</p>
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-ok">
              Câu chuẩn
            </p>
          </div>
          <div className="rounded-[20px] border-2 border-[#FF9F0A]/40 border-b-4 border-b-[#D97706]/60 bg-sun/20 p-3">
            <p className="text-[22px] font-extrabold text-sun-ink">{percent}%</p>
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-sun-ink">
              Độ chính xác
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => {
              setIndex(0);
              setPlacedIds([]);
              setChecked('idle');
              setCorrectCount(0);
              setStreak(0);
              setReportedIds({});
              setFinished(false);
            }}
            className="inline-flex items-center gap-2 rounded-full border-2 border-line border-b-4 bg-soft px-6 py-3 text-[14px] font-extrabold text-ink transition hover:bg-soft/80 active:translate-y-0.5 active:border-b-2"
          >
            <RotateCcw aria-hidden className="h-4 w-4" />
            Luyện lại
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-2 rounded-full border-2 border-[#1F45C8] border-b-4 bg-[var(--accent)] px-7 py-3 text-[14px] font-extrabold text-white transition hover:brightness-105 active:translate-y-0.5 active:border-b-2"
          >
            Hoàn tất
          </button>
        </div>
      </section>
    );
  }

  const mascot =
    checked === 'correct'
      ? {
          emoji: '🦉',
          text:
            streak >= 2
              ? `Siêu đỉnh! Chuỗi ${streak} câu chuẩn liên tiếp!`
              : 'Tuyệt vời! Bé ghép câu chuẩn xác quá!',
          tone: 'border-ok/40 bg-ok/10 text-ok',
        }
      : checked === 'wrong'
        ? {
            emoji: '🦊',
            text: 'Suýt đúng rồi! Đổi lại vị trí các mảnh đỏ nhé!',
            tone: 'border-bad/40 bg-bad/10 text-bad',
          }
        : placedChips.length > 0
          ? {
              emoji: '🐥',
              text: 'Sắp xong rồi! Bấm Kiểm tra để xem kết quả nào!',
              tone: 'border-[var(--accent)]/35 bg-[var(--accent)]/10 text-[var(--accent)]',
            }
          : {
              emoji: '🦉',
              text: 'Chạm từng mảnh từ bên dưới để xếp thành câu nhé!',
              tone: 'border-line bg-surface text-muted',
            };

  return (
    <section
      data-testid="sentence-builder"
      aria-label="Luyện ghép câu"
      className="mx-auto w-full max-w-2xl rounded-[32px] border-2 border-line border-b-4 bg-surface p-5 text-ink shadow-[var(--shadow)] sm:p-6"
    >
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-extrabold tracking-[0.12em] uppercase text-muted">
            🧩 Sentence Builder · Ghép khối câu
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h2 className="text-[20px] font-extrabold tracking-tight">
              Câu {index + 1} / {words.length}
            </h2>
            <span
              data-testid="sentence-builder-streak"
              className={`inline-flex items-center gap-1 rounded-full border-2 border-b-[3px] px-2.5 py-0.5 text-[12px] font-extrabold transition ${
                streak > 0
                  ? 'border-[#FF9F0A]/50 border-b-[#D97706] bg-sun/25 text-sun-ink'
                  : 'border-line bg-soft text-muted'
              }`}
            >
              <Flame aria-hidden className="h-3.5 w-3.5 fill-current" />
              🔥 Combo x{streak}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {hasDistractors && (
            <button
              type="button"
              data-testid="sentence-builder-distractor-toggle"
              aria-pressed={includeDistractors}
              onClick={handleToggleDistractors}
              className={`rounded-full border-2 border-b-4 px-3.5 py-1.5 text-[12px] font-extrabold transition active:translate-y-0.5 active:border-b-2 ${
                includeDistractors
                  ? 'border-[#D97706]/60 border-b-[#B45309] bg-sun/25 text-sun-ink'
                  : 'border-line bg-soft text-muted hover:text-ink'
              }`}
            >
              Mảnh nhiễu: {includeDistractors ? 'Bật' : 'Tắt'}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng luyện ghép câu"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border-2 border-line border-b-4 bg-soft text-ink transition hover:bg-soft/80 active:translate-y-0.5 active:border-b-2"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Chunky 3D Progress Bar */}
      <div className="mt-3.5 h-3.5 w-full overflow-hidden rounded-full border-2 border-line bg-soft p-0.5">
        <div
          className="h-full rounded-full bg-ok transition-[width] duration-300"
          style={{ width: `${Math.round(((index + 1) / words.length) * 100)}%` }}
        />
      </div>

      {/* Prompt (Vietnamese meaning) + Mini Mascot Bubble */}
      {currentItem && currentWord && (
        <div className="mt-5 space-y-3">
          <div className="rounded-[24px] border-2 border-line border-b-4 bg-soft/80 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-[0.1em] text-muted">
                Ghép thành câu tiếng Anh tương ứng
              </span>
              <span className="rounded-full border-2 border-[var(--accent)]/35 bg-surface px-3 py-0.5 text-[12px] font-extrabold text-[var(--accent)]">
                Từ trọng tâm: {currentWord.word}
              </span>
            </div>
            <p className="mt-2 text-[19px] font-extrabold leading-snug text-ink">
              {currentItem.vi}
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <span
              aria-hidden
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border-2 border-line border-b-4 bg-bg text-[20px]"
            >
              {mascot.emoji}
            </span>
            <p
              className={`rounded-2xl border-2 px-3.5 py-2 text-[13px] font-bold ${mascot.tone}`}
            >
              {mascot.text}
            </p>
          </div>
        </div>
      )}

      {/* Tactile 3D Answer Tray */}
      <div
        data-testid="sentence-builder-tray"
        className={`mt-4 min-h-[88px] rounded-[24px] border-2 border-dashed border-b-4 p-4 transition ${
          checked === 'correct'
            ? 'border-ok/70 bg-ok/10'
            : checked === 'wrong'
              ? 'border-bad/70 bg-bad/10'
              : 'border-line bg-bg/75'
        }`}
      >
        {placedChips.length === 0 ? (
          <p className="py-3 text-center text-[13px] font-bold text-muted">
            Bấm vào các mảnh từ bên dưới để xếp thành câu hoàn chỉnh…
          </p>
        ) : (
          <div className="flex flex-wrap gap-2.5">
            {placedChips.map((chip, pos) => {
              const expectedText = currentItem?.chunks[pos];
              const isPosCorrect =
                expectedText !== undefined &&
                normalizeChunk(chip.text) === normalizeChunk(expectedText);

              const stateClass =
                checked === 'idle'
                  ? 'border-[var(--accent)]/45 border-b-[var(--accent)] bg-surface text-ink hover:border-[var(--accent)]'
                  : isPosCorrect
                    ? 'border-ok/60 border-b-ok bg-ok/15 text-ok'
                    : 'border-bad/60 border-b-bad bg-bad/15 text-bad';

              return (
                <button
                  key={chip.id}
                  type="button"
                  data-testid={`tray-chip-${pos}`}
                  data-chip-status={
                    checked === 'idle' ? 'idle' : isPosCorrect ? 'correct' : 'wrong'
                  }
                  onClick={() => handleRemoveChip(chip.id)}
                  className={`rounded-[16px] border-2 border-b-4 px-4 py-2 text-[15px] font-extrabold shadow-xs transition active:translate-y-0.5 active:border-b-2 ${stateClass}`}
                >
                  {chip.text}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Feedback Banner */}
      {checked !== 'idle' && currentItem && (
        <div
          data-testid="sentence-builder-feedback"
          className={`mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[22px] border-2 border-b-4 px-4 py-3.5 ${
            checked === 'correct'
              ? 'border-ok/50 border-b-ok bg-ok/12 text-ok'
              : 'border-bad/50 border-b-bad bg-bad/12 text-bad'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {checked === 'correct' ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
            ) : (
              <XCircle className="mt-0.5 h-5 w-5 shrink-0" />
            )}
            <div>
              <p className="text-[14px] font-extrabold">
                {checked === 'correct' ? 'Chính xác tuyệt đối!' : 'Chưa đúng vị trí một vài mảnh'}
              </p>
              <p className="mt-0.5 text-[14px] font-bold text-ink">
                {currentItem.sentence}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => soundService.speakWord(currentItem.sentence)}
            aria-label="Nghe lại cả câu"
            className="inline-flex items-center gap-1.5 rounded-full border-2 border-line border-b-4 bg-surface px-3.5 py-1.5 text-[12px] font-extrabold text-ink transition hover:bg-soft active:translate-y-0.5 active:border-b-2"
          >
            <Volume2 aria-hidden className="h-3.5 w-3.5" />
            Nghe câu
          </button>
        </div>
      )}

      {/* Available 3D Word Chips Bank — CRITICAL: button text must equal chip.text */}
      <div data-testid="sentence-builder-bank" className="mt-5 flex flex-wrap gap-2.5">
        {availableChips.map((chip) => (
          <button
            key={chip.id}
            type="button"
            data-testid="bank-chip"
            onClick={() => handlePlaceChip(chip.id)}
            className="rounded-[16px] border-2 border-line border-b-4 bg-surface px-4 py-2 text-[15px] font-extrabold text-ink shadow-xs transition hover:-translate-y-0.5 hover:border-[var(--accent)] hover:border-b-[var(--accent)] active:translate-y-0.5 active:border-b-2"
          >
            {chip.text}
          </button>
        ))}
      </div>

      {/* Action Footer */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t-2 border-line pt-4">
        <button
          type="button"
          onClick={handleResetTray}
          disabled={placedChips.length === 0 || checked === 'correct'}
          className="inline-flex items-center gap-1.5 rounded-full border-2 border-line border-b-4 bg-soft px-4 py-2 text-[13px] font-extrabold text-ink transition hover:bg-soft/80 active:translate-y-0.5 active:border-b-2 disabled:opacity-40"
        >
          <RotateCcw aria-hidden className="h-4 w-4" />
          Xếp lại
        </button>

        <div className="flex items-center gap-2">
          {checked === 'idle' ? (
            <button
              type="button"
              data-testid="sentence-builder-check"
              disabled={placedChips.length === 0}
              onClick={handleCheck}
              className="inline-flex items-center gap-2 rounded-full border-2 border-[#1F45C8] border-b-4 bg-[var(--accent)] px-6 py-2.5 text-[14px] font-extrabold text-white transition hover:brightness-105 active:translate-y-0.5 active:border-b-2 disabled:opacity-40"
            >
              Kiểm tra
            </button>
          ) : (
            <button
              type="button"
              data-testid="sentence-builder-next"
              onClick={handleNext}
              className="inline-flex items-center gap-2 rounded-full border-2 border-[#1F45C8] border-b-4 bg-[var(--accent)] px-6 py-2.5 text-[14px] font-extrabold text-white transition hover:brightness-105 active:translate-y-0.5 active:border-b-2"
            >
              {index + 1 >= words.length ? 'Xem kết quả' : 'Câu tiếp'}
              <ArrowRight aria-hidden className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </section>
  );
};
