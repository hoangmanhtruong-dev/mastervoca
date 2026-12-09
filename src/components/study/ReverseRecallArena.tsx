'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Brain,
  CheckCircle2,
  Eye,
  Lightbulb,
  RotateCcw,
  Star,
  Trophy,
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
  const [streak, setStreak] = useState(0);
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
      setStreak((prev) => prev + 1);
      soundService.speakWord(currentWord.word);
    } else {
      setStreak(0);
      soundService.playErrorSound();
    }
  };

  const handleReveal = () => {
    if (!currentWord || phase !== 'recall') return;
    setVerdict('revealed');
    setStreak(0);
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
        className="mx-auto w-full max-w-xl rounded-[32px] border-2 border-line border-b-4 bg-surface p-7 text-center text-ink shadow-[var(--shadow)]"
      >
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-line border-b-4 bg-soft text-2xl">
          🧠
        </div>
        <p className="mt-3 text-[15px] font-extrabold text-muted">
          Chưa có từ vựng để bắt đầu Truy hồi ngược.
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
    const totalDone = counts.self + counts.assisted + counts.wrong;
    const scorePct = totalDone > 0 ? Math.round(((counts.self + counts.assisted * 0.5) / totalDone) * 100) : 0;
    const earnedStars = scorePct >= 85 ? 3 : scorePct >= 50 ? 2 : counts.self + counts.assisted > 0 ? 1 : 0;

    return (
      <section
        data-testid="reverse-recall-summary"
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
              className={`h-9 w-9 ${
                n <= earnedStars
                  ? 'scale-105 fill-[#FFD60A] text-[#D97706] drop-shadow-xs'
                  : 'text-line'
              }`}
            />
          ))}
        </div>

        <h2 className="mt-3 text-[24px] font-extrabold tracking-tight">
          Hoàn thành Truy hồi ngược!
        </h2>
        <p className="mt-1 text-[13px] font-semibold text-muted">
          Toàn bộ mức tự tin đã được cập nhật thẳng vào hộp SRS của bạn.
        </p>

        <div className="mt-5 grid grid-cols-3 gap-2.5">
          <div className="rounded-[20px] border-2 border-ok/40 border-b-4 border-b-ok bg-ok/12 p-3">
            <p className="text-[24px] font-extrabold text-ok">{counts.self}</p>
            <p className="text-[11px] font-extrabold text-ok">Nhớ ngay</p>
          </div>
          <div className="rounded-[20px] border-2 border-[#FF9F0A]/45 border-b-4 border-b-[#D97706] bg-sun/20 p-3">
            <p className="text-[24px] font-extrabold text-sun-ink">{counts.assisted}</p>
            <p className="text-[11px] font-extrabold text-sun-ink">Ngập ngừng</p>
          </div>
          <div className="rounded-[20px] border-2 border-bad/40 border-b-4 border-b-bad bg-bad/12 p-3">
            <p className="text-[24px] font-extrabold text-bad">{counts.wrong}</p>
            <p className="text-[11px] font-extrabold text-bad">Quên / Sai</p>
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
              setStreak(0);
              setCounts({ self: 0, assisted: 0, wrong: 0 });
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

  return (
    <section
      data-testid="reverse-recall-arena"
      aria-label="Đấu trường Truy hồi ngược"
      className="mx-auto w-full max-w-2xl rounded-[32px] border-2 border-line border-b-4 bg-surface p-5 text-ink shadow-[var(--shadow)] sm:p-6"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Brain aria-hidden className="h-4 w-4 text-[var(--accent)]" />
            <span className="text-[11px] font-extrabold tracking-[0.12em] uppercase text-muted">
              Reverse Recall · Truy hồi ngược
            </span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h2 className="text-[20px] font-extrabold tracking-tight">
              Từ {index + 1} / {words.length}
            </h2>
            <span
              className={`inline-flex items-center gap-1 rounded-full border-2 border-b-[3px] px-2.5 py-0.5 text-[12px] font-extrabold ${
                streak > 0
                  ? 'border-[#FF9F0A]/50 border-b-[#D97706] bg-sun/25 text-sun-ink'
                  : 'border-line bg-soft text-muted'
              }`}
            >
              🔥 Combo x{streak}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border-2 border-[var(--accent)]/35 border-b-[3px] border-b-[var(--accent)]/60 bg-[var(--accent)]/12 px-2.5 py-0.5 text-[12px] font-extrabold text-[var(--accent)]">
              📦 Hộp SRS {currentSrsBox}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng truy hồi ngược"
          className="inline-flex h-10 w-10 items-center justify-center rounded-full border-2 border-line border-b-4 bg-soft text-ink transition hover:bg-soft/80 active:translate-y-0.5 active:border-b-2"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Chunky 3D Progress bar */}
      <div className="mt-3.5 h-3.5 w-full overflow-hidden rounded-full border-2 border-line bg-soft p-0.5">
        <div
          className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-300"
          style={{ width: `${Math.round(((index + 1) / words.length) * 100)}%` }}
        />
      </div>

      {/* Dual Coding Prompt Card (English word is completely hidden in recall phase) */}
      {currentWord && (
        <div className="mt-5 rounded-[26px] border-2 border-line border-b-4 bg-bg p-5 text-center">
          {/* Visual Cue */}
          <div className="mx-auto flex flex-col items-center justify-center gap-2.5">
            <VocabSvgArt
              testId="reverse-recall-emoji"
              emoji={enrichment?.visualCue?.emoji ?? '🧠'}
              imageUrl={enrichment?.visualCue?.imageUrl}
              alt=""
              palette={enrichment?.visualCue?.palette}
              topicId={currentWord.topicId}
              topicName={currentWord.topicName}
              size="lg"
              className="h-24 w-24 rounded-[26px] border-2 border-black/10 border-b-4 shadow-sm dark:border-white/15"
            />
            <span className="rounded-full border-2 border-line bg-surface px-3 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-muted">
              {currentWord.partOfSpeech}
            </span>
          </div>

          {/* Vietnamese Meaning */}
          <p
            data-testid="reverse-recall-meaning"
            className="mt-3 text-[26px] font-extrabold tracking-tight text-ink"
          >
            {currentWord.vietnamese}
          </p>

          {/* Cloze Context Sentence */}
          <div className="mt-3.5 rounded-[20px] border-2 border-line border-b-4 bg-surface px-4 py-3.5 text-left">
            <p className="text-[11px] font-extrabold uppercase tracking-[0.1em] text-muted">
              Ngữ cảnh khuyết chỗ
            </p>
            <p
              data-testid="reverse-recall-cloze"
              className="mt-1 text-[16px] font-extrabold text-ink"
            >
              {maskedExample}
            </p>
            {currentWord.exampleVi && (
              <p className="mt-1 text-[12px] font-semibold text-muted">
                {currentWord.exampleVi}
              </p>
            )}
          </div>

          {/* 3D Sound Bridge Hint Toggle */}
          {phase === 'recall' && (
            <div className="mt-3.5 flex flex-col items-center">
              <button
                type="button"
                data-testid="reverse-recall-hint-toggle"
                onClick={() => setShowHint((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#FF9F0A]/55 border-b-4 border-b-[#D97706] bg-sun/25 px-4 py-2 text-[12px] font-extrabold text-sun-ink transition hover:bg-sun/35 active:translate-y-0.5 active:border-b-2"
              >
                <Lightbulb aria-hidden className="h-3.5 w-3.5" />
                {showHint ? 'Ẩn gợi ý cầu âm thanh' : 'Mở gợi ý cầu âm thanh'}
              </button>

              {showHint && (
                <div
                  data-testid="reverse-recall-hint-box"
                  className="mt-3 w-full rounded-[18px] border-2 border-[#FF9F0A]/45 border-b-4 border-b-[#D97706]/70 bg-sun/15 px-4 py-3 text-left text-[13px] font-bold text-sun-ink"
                >
                  💡{' '}
                  {enrichment?.mnemonic?.soundBridge ??
                    currentWord.hint ??
                    `Bắt đầu bằng chữ "${currentWord.word.slice(0, 1).toUpperCase()}" (${currentWord.word.length} ký tự).`}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Phase 1: Chunky 3D Recall Input */}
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
              className="flex-1 rounded-[20px] border-2 border-line border-b-4 bg-soft px-4 py-3.5 text-[17px] font-extrabold text-ink placeholder:text-muted focus:border-[var(--accent)] focus:bg-surface focus:outline-none"
            />
            <button
              type="submit"
              data-testid="reverse-recall-submit"
              disabled={!answer.trim()}
              className="rounded-[20px] border-2 border-[#1F45C8] border-b-4 bg-[var(--accent)] px-7 py-3.5 text-[15px] font-extrabold text-white transition hover:brightness-105 active:translate-y-0.5 active:border-b-2 disabled:opacity-40"
            >
              Kiểm tra
            </button>
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              data-testid="reverse-recall-reveal"
              onClick={handleReveal}
              className="inline-flex items-center gap-1.5 rounded-full border-2 border-line bg-soft px-3.5 py-1.5 text-[12px] font-extrabold text-muted transition hover:text-ink active:scale-95"
            >
              <Eye aria-hidden className="h-3.5 w-3.5" />
              Chưa nhớ ra — Xem đáp án
            </button>
          </div>
        </form>
      )}

      {/* Phase 2: Answer Reveal + 3-level 3D SRS Confidence Rating */}
      {phase === 'rate' && currentWord && (
        <div data-testid="reverse-recall-result" className="mt-5 space-y-4">
          <div
            className={`flex flex-wrap items-center justify-between gap-3 rounded-[24px] border-2 border-b-4 p-4 ${
              verdict === 'correct'
                ? 'border-ok/50 border-b-ok bg-ok/12 text-ok'
                : 'border-bad/50 border-b-bad bg-bad/12 text-bad'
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
                  <span className="text-[24px] font-extrabold text-ink">
                    {currentWord.word}
                  </span>
                  <span className="text-[13px] font-semibold text-muted">
                    {currentWord.ipa}
                  </span>
                </div>
                <p className="mt-1 text-[13px] font-semibold text-ink/85">
                  {currentWord.example}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => soundService.speakWord(currentWord.word)}
              aria-label={`Phát âm ${currentWord.word}`}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full border-2 border-line border-b-4 bg-surface text-ink transition hover:bg-soft active:translate-y-0.5 active:border-b-2"
            >
              <Volume2 className="h-4 w-4" />
            </button>
          </div>

          {/* 3-level 3D Confidence SRS Buttons */}
          <div>
            <p className="mb-2.5 text-center text-[12px] font-extrabold text-muted">
              Đánh giá mức tự tin để cập nhật lịch ôn SRS:
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <button
                type="button"
                data-testid="rate-self"
                onClick={() => handleRateConfidence('self')}
                className="flex flex-col items-center rounded-[20px] border-2 border-ok/50 border-b-4 border-b-ok bg-ok/15 px-4 py-3.5 text-ok transition hover:bg-ok/22 active:translate-y-0.5 active:border-b-2"
              >
                <span className="text-[15px] font-extrabold">⚡ Nhớ ngay</span>
                <span className="text-[11px] font-bold opacity-85">Tăng hộp SRS</span>
              </button>

              <button
                type="button"
                data-testid="rate-assisted"
                onClick={() => handleRateConfidence('assisted')}
                className="flex flex-col items-center rounded-[20px] border-2 border-[#FF9F0A]/55 border-b-4 border-b-[#D97706] bg-sun/20 px-4 py-3.5 text-sun-ink transition hover:bg-sun/30 active:translate-y-0.5 active:border-b-2"
              >
                <span className="text-[15px] font-extrabold">🤔 Hơi ngập ngừng</span>
                <span className="text-[11px] font-bold opacity-85">Ôn lại sớm</span>
              </button>

              <button
                type="button"
                data-testid="rate-wrong"
                onClick={() => handleRateConfidence('wrong')}
                className="flex flex-col items-center rounded-[20px] border-2 border-bad/50 border-b-4 border-b-bad bg-bad/15 px-4 py-3.5 text-bad transition hover:bg-bad/22 active:translate-y-0.5 active:border-b-2"
              >
                <span className="text-[15px] font-extrabold">🔄 Quên / Sai</span>
                <span className="text-[11px] font-bold opacity-85">Về Hộp 1</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
