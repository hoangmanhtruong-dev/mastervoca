'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Brain,
  CheckCircle2,
  Eye,
  Lightbulb,
  RotateCcw,
  Sparkles,
  Volume2,
  X,
  XCircle,
} from 'lucide-react';
import type { LevelBand, UserStats, VocabWord, WordEnrichment } from '@/types/vocab';
import type { BossRecallGrade } from '@/lib/learning/memory';
import {
  getWordEnrichmentSync,
  loadBandEnrichment,
  type BandEnrichmentMap,
} from '@/lib/learning/vocabLoader';
import { soundService } from '@/services/soundService';
import { StorageService } from '@/services/storageService';
import { VocabSvgArt } from '@/components/study/VocabSvgArt';

export interface ReverseRecallArenaProps {
  words: VocabWord[];
  stats: UserStats;
  onStatsUpdate: (stats: UserStats) => void;
  onClose: () => void;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Ẩn hoàn toàn mặt chữ tiếng Anh trong câu ví dụ bằng `___`.
 */
export function maskTargetWordInSentence(sentence: string, targetWord: string): string {
  const cleanWord = targetWord.trim();
  if (!sentence.trim()) return '___';
  if (!cleanWord) return sentence;

  const exactRegex = new RegExp(`\\b${escapeRegExp(cleanWord)}(?:s|es|ed|ing|d)?\\b`, 'gi');
  if (exactRegex.test(sentence)) {
    return sentence.replace(exactRegex, '___');
  }

  // Trường hợp từ ghép hoặc biến thể không khớp ranh giới từ
  const looseRegex = new RegExp(escapeRegExp(cleanWord), 'gi');
  if (looseRegex.test(sentence)) {
    return sentence.replace(looseRegex, '___');
  }

  return `${sentence} (___)`;
}

function normalizeAnswer(input: string): string {
  return input.trim().toLowerCase().replace(/\s+/g, ' ');
}

export const ReverseRecallArena: React.FC<ReverseRecallArenaProps> = ({
  words,
  stats,
  onStatsUpdate,
  onClose,
}) => {
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState('');
  const [showHint, setShowHint] = useState(false);
  const [phase, setPhase] = useState<'recall' | 'rate'>('recall');
  const [verdict, setVerdict] = useState<'correct' | 'wrong' | 'revealed' | null>(null);
  const [counts, setCounts] = useState<{ self: number; assisted: number; wrong: number }>({
    self: 0,
    assisted: 0,
    wrong: 0,
  });
  const [finished, setFinished] = useState(false);
  const [bandMaps, setBandMaps] = useState<Partial<Record<LevelBand, BandEnrichmentMap>>>({});

  // Tải lazy enrichment cho Dual Coding visualCue và mnemonic.soundBridge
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
          // Tiếp tục mượt mà với fallback emoji
        });
    }

    return () => {
      cancelled = true;
    };
  }, [words, bandMaps]);

  const currentWord = words[index];

  const enrichment: WordEnrichment | undefined = useMemo(() => {
    if (!currentWord) return undefined;
    return (
      bandMaps[currentWord.band]?.[currentWord.id] ??
      getWordEnrichmentSync(currentWord.id)
    );
  }, [bandMaps, currentWord]);

  const maskedExample = useMemo(() => {
    if (!currentWord) return '';
    return maskTargetWordInSentence(currentWord.example, currentWord.word);
  }, [currentWord]);

  const currentSrsBox = currentWord ? (stats.srs?.[currentWord.id]?.box ?? 0) : 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentWord || phase !== 'recall') return;
    if (!answer.trim()) return;

    const isCorrect = normalizeAnswer(answer) === normalizeAnswer(currentWord.word);
    setVerdict(isCorrect ? 'correct' : 'wrong');
    setPhase('rate');
    if (isCorrect) {
      soundService.speakWord(currentWord.word);
    } else {
      soundService.playErrorSound();
    }
  };

  const handleReveal = () => {
    if (!currentWord || phase !== 'recall') return;
    setVerdict('revealed');
    setPhase('rate');
    soundService.speakWord(currentWord.word);
  };

  const handleRateConfidence = (grade: BossRecallGrade) => {
    if (!currentWord) return;
    const updatedStats = StorageService.recordBossWordOutcome(currentWord.id, grade);
    onStatsUpdate(updatedStats);

    setCounts((prev) => ({ ...prev, [grade]: prev[grade] + 1 }));

    if (index + 1 >= words.length) {
      setFinished(true);
      return;
    }

    setIndex((prev) => prev + 1);
    setAnswer('');
    setShowHint(false);
    setPhase('recall');
    setVerdict(null);
  };

  if (words.length === 0) {
    return (
      <section
        data-testid="reverse-recall-arena"
        className="rounded-[28px] bg-surface p-6 text-center text-ink ring-1 ring-line"
      >
        <p className="text-[15px] font-bold text-muted">
          Chưa có từ vựng để bắt đầu Truy hồi ngược.
        </p>
        <button
          type="button"
          onClick={onClose}
          className="mt-4 rounded-full bg-soft px-5 py-2.5 text-[14px] font-bold text-ink"
        >
          Quay lại
        </button>
      </section>
    );
  }

  if (finished) {
    return (
      <section
        data-testid="reverse-recall-summary"
        className="mx-auto w-full max-w-xl rounded-[32px] bg-surface p-6 text-center text-ink shadow-[var(--shadow)] ring-1 ring-line"
      >
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[var(--accent)]/15 text-[var(--accent)]">
          <Sparkles className="h-7 w-7" />
        </div>
        <h2 className="mt-3 text-[22px] font-extrabold tracking-tight">
          Hoàn thành Truy hồi ngược!
        </h2>
        <p className="mt-1 text-[13px] font-medium text-muted">
          Toàn bộ mức tự tin đã được cập nhật thẳng vào hộp SRS của bạn.
        </p>

        <div className="mt-5 grid grid-cols-3 gap-2.5">
          <div className="rounded-[18px] bg-ok/12 p-3">
            <p className="text-[22px] font-extrabold text-ok">{counts.self}</p>
            <p className="text-[11px] font-bold text-ok">Nhớ ngay</p>
          </div>
          <div className="rounded-[18px] bg-sun/20 p-3">
            <p className="text-[22px] font-extrabold text-sun-ink">{counts.assisted}</p>
            <p className="text-[11px] font-bold text-sun-ink">Ngập ngừng</p>
          </div>
          <div className="rounded-[18px] bg-bad/12 p-3">
            <p className="text-[22px] font-extrabold text-bad">{counts.wrong}</p>
            <p className="text-[11px] font-bold text-bad">Quên / Sai</p>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => {
              setIndex(0);
              setAnswer('');
              setShowHint(false);
              setPhase('recall');
              setVerdict(null);
              setCounts({ self: 0, assisted: 0, wrong: 0 });
              setFinished(false);
            }}
            className="inline-flex items-center gap-2 rounded-full bg-soft px-5 py-2.5 text-[14px] font-bold text-ink"
          >
            <RotateCcw className="h-4 w-4" />
            Luyện lại
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-6 py-2.5 text-[14px] font-bold text-white"
          >
            Hoàn tất
          </button>
        </div>
      </section>
    );
  }

  return (
    <section
      data-testid="reverse-recall-arena"
      aria-label="Đấu trường Truy hồi ngược"
      className="mx-auto w-full max-w-2xl rounded-[32px] bg-surface p-5 text-ink shadow-[var(--shadow)] ring-1 ring-line sm:p-6"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Brain aria-hidden className="h-4 w-4 text-[var(--accent)]" />
            <span className="text-[11px] font-bold tracking-[0.12em] uppercase text-muted">
              Reverse Recall · Truy hồi ngược
            </span>
          </div>
          <h2 className="mt-0.5 text-[18px] font-extrabold tracking-tight">
            Từ {index + 1} / {words.length}{' '}
            <span className="text-[12px] font-semibold text-muted">
              · Hộp SRS {currentSrsBox}
            </span>
          </h2>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng truy hồi ngược"
          className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-soft text-ink transition hover:bg-soft/80"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Progress bar */}
      <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-soft">
        <div
          className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-300"
          style={{ width: `${Math.round(((index + 1) / words.length) * 100)}%` }}
        />
      </div>

      {/* Dual Coding Prompt Card (English word is completely hidden in recall phase) */}
      {currentWord && (
        <div className="mt-5 rounded-[24px] bg-bg p-5 text-center ring-1 ring-line/70">
          {/* Visual Cue */}
          <div className="mx-auto flex flex-col items-center justify-center gap-2">
            <VocabSvgArt
              testId="reverse-recall-emoji"
              emoji={enrichment?.visualCue?.emoji ?? '🧠'}
              imageUrl={enrichment?.visualCue?.imageUrl}
              alt=""
              palette={enrichment?.visualCue?.palette}
              topicId={currentWord.topicId}
              topicName={currentWord.topicName}
              size="lg"
            />
            <span className="rounded-full bg-soft px-2.5 py-0.5 text-[11px] font-bold text-muted">
              {currentWord.partOfSpeech}
            </span>
          </div>

          {/* Vietnamese Meaning */}
          <p
            data-testid="reverse-recall-meaning"
            className="mt-3 text-[24px] font-extrabold tracking-tight text-ink"
          >
            {currentWord.vietnamese}
          </p>

          {/* Cloze Context Sentence */}
          <div className="mt-3 rounded-[16px] bg-surface px-4 py-3 text-left ring-1 ring-line/60">
            <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-muted">
              Ngữ cảnh khuyết chỗ
            </p>
            <p
              data-testid="reverse-recall-cloze"
              className="mt-1 text-[15px] font-bold text-ink"
            >
              {maskedExample}
            </p>
            {currentWord.exampleVi && (
              <p className="mt-0.5 text-[12px] font-medium text-muted">
                {currentWord.exampleVi}
              </p>
            )}
          </div>

          {/* Sound Bridge Hint Toggle */}
          {phase === 'recall' && (
            <div className="mt-3 flex flex-col items-center">
              <button
                type="button"
                data-testid="reverse-recall-hint-toggle"
                onClick={() => setShowHint((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-full bg-sun/20 px-3.5 py-1.5 text-[12px] font-bold text-sun-ink transition hover:bg-sun/30"
              >
                <Lightbulb className="h-3.5 w-3.5" />
                {showHint ? 'Ẩn gợi ý cầu âm thanh' : 'Mở gợi ý cầu âm thanh'}
              </button>

              {showHint && (
                <div
                  data-testid="reverse-recall-hint-box"
                  className="mt-2.5 w-full rounded-[16px] bg-sun/15 px-4 py-2.5 text-left text-[13px] font-semibold text-sun-ink"
                >
                  {enrichment?.mnemonic?.soundBridge ??
                    currentWord.hint ??
                    `Bắt đầu bằng chữ "${currentWord.word.slice(0, 1).toUpperCase()}" (${currentWord.word.length} ký tự).`}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Phase 1: Recall Input */}
      {phase === 'recall' && currentWord && (
        <form onSubmit={handleSubmit} className="mt-5 space-y-3">
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <input
              type="text"
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              placeholder="Gõ từ tiếng Anh bạn nhớ ra…"
              aria-label="Nhập từ tiếng Anh"
              data-testid="reverse-recall-input"
              autoComplete="off"
              spellCheck={false}
              className="flex-1 rounded-[18px] bg-soft px-4 py-3 text-[16px] font-bold text-ink placeholder:text-muted focus:ring-2 focus:ring-[var(--accent)] focus:outline-none"
            />
            <button
              type="submit"
              data-testid="reverse-recall-submit"
              disabled={!answer.trim()}
              className="rounded-[18px] bg-[var(--accent)] px-6 py-3 text-[14px] font-extrabold text-white transition hover:opacity-95 disabled:opacity-40"
            >
              Kiểm tra
            </button>
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              data-testid="reverse-recall-reveal"
              onClick={handleReveal}
              className="inline-flex items-center gap-1.5 text-[12px] font-bold text-muted transition hover:text-ink"
            >
              <Eye className="h-3.5 w-3.5" />
              Chưa nhớ ra — Xem đáp án
            </button>
          </div>
        </form>
      )}

      {/* Phase 2: Answer Reveal + 3-level SRS Confidence Rating */}
      {phase === 'rate' && currentWord && (
        <div data-testid="reverse-recall-result" className="mt-5 space-y-4">
          <div
            className={`flex flex-wrap items-center justify-between gap-3 rounded-[22px] p-4 ${
              verdict === 'correct'
                ? 'bg-ok/12 text-ok'
                : 'bg-bad/12 text-bad'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {verdict === 'correct' ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
              ) : (
                <XCircle className="mt-0.5 h-5 w-5 shrink-0" />
              )}
              <div>
                <p className="text-[13px] font-extrabold">
                  {verdict === 'correct'
                    ? 'Truy hồi chính xác!'
                    : verdict === 'revealed'
                      ? 'Đáp án đúng là:'
                      : `Bạn gõ "${answer}" — Đáp án đúng:`}
                </p>
                <div className="mt-1 flex flex-wrap items-baseline gap-2">
                  <span className="text-[22px] font-extrabold text-ink">
                    {currentWord.word}
                  </span>
                  <span className="text-[13px] font-medium text-muted">
                    {currentWord.ipa}
                  </span>
                </div>
                <p className="mt-1 text-[13px] font-medium text-ink/85">
                  {currentWord.example}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => soundService.speakWord(currentWord.word)}
              aria-label={`Phát âm ${currentWord.word}`}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-surface text-ink ring-1 ring-line"
            >
              <Volume2 className="h-4 w-4" />
            </button>
          </div>

          {/* 3-level Confidence SRS Buttons */}
          <div>
            <p className="mb-2 text-center text-[12px] font-bold text-muted">
              Đánh giá mức tự tin để cập nhật lịch ôn SRS:
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <button
                type="button"
                data-testid="rate-self"
                onClick={() => handleRateConfidence('self')}
                className="flex flex-col items-center rounded-[18px] bg-ok/15 px-4 py-3 text-ok ring-1 ring-ok/40 transition hover:bg-ok/20 active:scale-[0.98]"
              >
                <span className="text-[14px] font-extrabold">Nhớ ngay</span>
                <span className="text-[11px] font-semibold opacity-80">Tăng hộp SRS</span>
              </button>

              <button
                type="button"
                data-testid="rate-assisted"
                onClick={() => handleRateConfidence('assisted')}
                className="flex flex-col items-center rounded-[18px] bg-sun/20 px-4 py-3 text-sun-ink ring-1 ring-sun/50 transition hover:bg-sun/30 active:scale-[0.98]"
              >
                <span className="text-[14px] font-extrabold">Hơi ngập ngừng</span>
                <span className="text-[11px] font-semibold opacity-80">Ôn lại sớm</span>
              </button>

              <button
                type="button"
                data-testid="rate-wrong"
                onClick={() => handleRateConfidence('wrong')}
                className="flex flex-col items-center rounded-[18px] bg-bad/15 px-4 py-3 text-bad ring-1 ring-bad/40 transition hover:bg-bad/20 active:scale-[0.98]"
              >
                <span className="text-[14px] font-extrabold">Quên / Sai</span>
                <span className="text-[11px] font-semibold opacity-80">Về Hộp 1</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
