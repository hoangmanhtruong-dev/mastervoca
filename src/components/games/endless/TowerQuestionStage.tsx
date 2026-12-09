'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Check, Lightbulb, RotateCcw, Sparkles, Volume2, X, Zap } from 'lucide-react';
import type {
  ContextClozeQuestion,
  LetterScrambleQuestion,
  ListenPictureQuestion,
  PhonicsGapQuestion,
  PickWordQuestion,
  QuickPairsQuestion,
  ReverseRecallQuestion,
  SpeedTfQuestion,
  TowerQuestion,
  TowerWordItem,
} from '@/lib/games/survivalTower';

export interface TowerQuestionAnswerDetail {
  assisted?: boolean;
  typedWord?: string;
}

export interface TowerQuestionStageProps {
  question: TowerQuestion;
  ageGroup: 0 | 1 | 2;
  disabled?: boolean;
  hintActive?: boolean;
  onAnswer: (correct: boolean, detail?: TowerQuestionAnswerDetail) => void;
  onSpeak: (word: string) => void;
}

function WordVisual({
  item,
  failed,
  onFail,
  sizeClass = 'h-20 w-20 sm:h-24 sm:w-24',
  emojiClass = 'text-5xl sm:text-6xl',
}: {
  item: TowerWordItem;
  failed: boolean;
  onFail: () => void;
  sizeClass?: string;
  emojiClass?: string;
}) {
  if (item.imageUrl && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={item.imageUrl}
        alt={item.vi}
        onError={onFail}
        className={`${sizeClass} rounded-xl border-2 border-[#1c1008] bg-[#2a180d] object-contain p-1`}
      />
    );
  }
  return (
    <span aria-hidden className={emojiClass}>
      {item.emoji || '✨'}
    </span>
  );
}

function AudioWaveform() {
  const heights = [12, 22, 16, 26, 14, 20, 10];
  return (
    <div aria-hidden className="flex items-end gap-1 px-1">
      {heights.map((h, i) => (
        <span
          key={i}
          className="w-1.5 rounded-sm transition-all"
          style={{
            height: `${h}px`,
            backgroundColor: 'var(--tower-accent, #f59e0b)',
            opacity: i % 2 === 0 ? 0.95 : 0.65,
          }}
        />
      ))}
    </div>
  );
}

function ListenPictureStage({
  question,
  ageGroup,
  disabled,
  hintActive,
  onAnswer,
  onSpeak,
}: {
  question: ListenPictureQuestion;
  ageGroup: 0 | 1 | 2;
  disabled?: boolean;
  hintActive?: boolean;
  onAnswer: (correct: boolean, detail?: TowerQuestionAnswerDetail) => void;
  onSpeak: (word: string) => void;
}) {
  const [failedIds, setFailedIds] = useState<Record<string, boolean>>({});

  const dimmedIds = useMemo(() => {
    if (!hintActive) return new Set<string>();
    const wrong = question.choices.filter((c) => c.id !== question.target.id);
    const dimCount = wrong.length >= 2 ? 2 : wrong.length;
    return new Set(wrong.slice(0, dimCount).map((c) => c.id));
  }, [hintActive, question.choices, question.target.id]);

  useEffect(() => {
    if (disabled) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const idx = Number(e.key) - 1;
      if (idx >= 0 && idx < question.choices.length) {
        const choice = question.choices[idx];
        if (!choice || dimmedIds.has(choice.id)) return;
        e.preventDefault();
        onAnswer(choice.id === question.target.id, { assisted: Boolean(hintActive) });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [disabled, dimmedIds, hintActive, onAnswer, question.choices, question.target.id]);

  return (
    <div
      data-testid={ageGroup === 0 ? 'endless-mode-age-0' : 'tower-stage-listen-picture'}
      data-question-type="listen-picture"
      className="space-y-4"
    >
      <div
        className="wb-row-box flex flex-wrap items-center justify-between gap-3 px-4 py-3"
        style={{ borderColor: 'var(--tower-accent, #f59e0b)' }}
      >
        <div className="flex items-center gap-3">
          <AudioWaveform />
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#ffd46b]">
              Nghe từ tiếng Anh &amp; chạm đúng hình
            </p>
            <p className="mt-0.5 text-lg font-black text-[#fff3de]">
              &ldquo;{question.target.word}&rdquo;
            </p>
          </div>
        </div>
        <button
          type="button"
          data-testid="endless-speak-btn"
          onClick={() => onSpeak(question.target.word)}
          className="wb-btn wb-btn-cta inline-flex items-center gap-1.5 px-4 py-2 text-sm"
        >
          <Volume2 className="h-4 w-4" />
          <span>🔊 Nghe lại</span>
        </button>
      </div>

      <div
        className={`grid gap-3 sm:gap-4 ${
          question.choices.length === 2 ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3'
        }`}
      >
        {question.choices.map((choice, idx) => {
          const isDimmed = dimmedIds.has(choice.id);
          return (
            <button
              key={choice.id}
              type="button"
              data-testid={`endless-choice-${idx}`}
              data-word={choice.word}
              disabled={disabled || isDimmed}
              onClick={() =>
                onAnswer(choice.id === question.target.id, { assisted: Boolean(hintActive) })
              }
              className={`wb-btn relative flex flex-col items-center justify-center gap-2 p-4 text-center transition-all sm:p-6 ${
                isDimmed ? 'opacity-30 grayscale' : ''
              }`}
            >
              <span className="absolute left-2 top-2 rounded border border-[#1c1008] bg-[#2a180d] px-1.5 py-0.5 font-mono text-[10px] font-black text-[#ffd46b]">
                [{idx + 1}]
              </span>
              <WordVisual
                item={choice}
                failed={Boolean(failedIds[choice.id])}
                onFail={() => setFailedIds((prev) => ({ ...prev, [choice.id]: true }))}
              />
              <span
                className={`text-base font-black sm:text-lg ${
                  isDimmed ? 'text-[#9c826b] line-through' : 'text-[#fff3de]'
                }`}
              >
                {choice.vi}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function PickWordStage({
  question,
  ageGroup,
  disabled,
  hintActive,
  onAnswer,
  onSpeak,
}: {
  question: PickWordQuestion;
  ageGroup: 0 | 1 | 2;
  disabled?: boolean;
  hintActive?: boolean;
  onAnswer: (correct: boolean, detail?: TowerQuestionAnswerDetail) => void;
  onSpeak: (word: string) => void;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  const eliminatedId = useMemo(() => {
    if (!hintActive) return null;
    const wrong = question.choices.find((c) => c.id !== question.target.id);
    return wrong?.id ?? null;
  }, [hintActive, question.choices, question.target.id]);

  useEffect(() => {
    if (disabled) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const idx = Number(e.key) - 1;
      if (idx >= 0 && idx < question.choices.length) {
        const choice = question.choices[idx];
        if (!choice || choice.id === eliminatedId) return;
        e.preventDefault();
        onAnswer(choice.id === question.target.id, { assisted: Boolean(hintActive) });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [disabled, eliminatedId, hintActive, onAnswer, question.choices, question.target.id]);

  return (
    <div
      data-testid={ageGroup === 1 ? 'endless-mode-age-1' : 'tower-stage-pick-word'}
      data-question-type="pick-word"
      className="space-y-4"
    >
      <div className="wb-row-box flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
        <div className="flex items-center gap-3">
          <WordVisual
            item={question.target}
            failed={imgFailed}
            onFail={() => setImgFailed(true)}
            sizeClass="h-14 w-14"
            emojiClass="text-4xl"
          />
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#ffd46b]">
              Chọn từ tiếng Anh đúng
            </p>
            <p className="mt-0.5 text-xl font-black text-[#fff3de] sm:text-2xl">
              {question.promptVi || question.target.vi}
            </p>
          </div>
        </div>
        <button
          type="button"
          data-testid="endless-speak-btn"
          onClick={() => onSpeak(question.target.word)}
          className="wb-btn inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm"
        >
          <Volume2 className="h-4 w-4" />
          <span>Nghe gợi ý</span>
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {question.choices.map((choice, idx) => {
          const isEliminated = choice.id === eliminatedId;
          return (
            <button
              key={choice.id}
              type="button"
              data-testid={`endless-choice-${idx}`}
              data-word={choice.word}
              disabled={disabled || isEliminated}
              onClick={() =>
                onAnswer(choice.id === question.target.id, { assisted: Boolean(hintActive) })
              }
              className={`wb-btn relative flex items-center justify-center gap-2 px-4 py-4 text-center text-lg font-black transition-all ${
                isEliminated ? 'opacity-30 grayscale line-through text-[#9c826b]' : 'text-[#fff3de]'
              }`}
            >
              <span className="rounded border border-[#1c1008] bg-[#2a180d] px-1.5 py-0.5 font-mono text-[11px] font-black text-[#ffd46b]">
                {idx + 1}
              </span>
              <span>{choice.word}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function PhonicsGapStage({
  question,
  disabled,
  hintActive,
  onAnswer,
  onSpeak,
}: {
  question: PhonicsGapQuestion;
  disabled?: boolean;
  hintActive?: boolean;
  onAnswer: (correct: boolean, detail?: TowerQuestionAnswerDetail) => void;
  onSpeak: (word: string) => void;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  const dimmedLetters = useMemo(() => {
    if (!hintActive) return new Set<string>();
    const wrong = question.options.filter(
      (opt) => opt.toLowerCase() !== question.missingLetter.toLowerCase()
    );
    return new Set(wrong.slice(0, Math.min(2, wrong.length)).map((c) => c.toLowerCase()));
  }, [hintActive, question.missingLetter, question.options]);

  useEffect(() => {
    if (disabled) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const idx = Number(e.key) - 1;
      if (idx >= 0 && idx < question.options.length) {
        const opt = question.options[idx];
        if (!opt || dimmedLetters.has(opt.toLowerCase())) return;
        e.preventDefault();
        onAnswer(opt.toLowerCase() === question.missingLetter.toLowerCase(), {
          assisted: Boolean(hintActive),
          typedWord: opt,
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [disabled, dimmedLetters, hintActive, onAnswer, question.missingLetter, question.options]);

  const chars = Array.from(question.maskedWord);

  return (
    <div
      data-testid="tower-stage-phonics-gap"
      data-question-type="phonics-gap"
      className="space-y-4"
    >
      <div className="wb-row-box flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
        <div className="flex items-center gap-3">
          <WordVisual
            item={question.target}
            failed={imgFailed}
            onFail={() => setImgFailed(true)}
            sizeClass="h-14 w-14"
            emojiClass="text-4xl"
          />
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#ffd46b]">
              Điền chữ cái còn thiếu
            </p>
            <p className="mt-0.5 text-xl font-black text-[#fff3de]">{question.target.vi}</p>
          </div>
        </div>
        <button
          type="button"
          data-testid="endless-speak-btn"
          onClick={() => onSpeak(question.target.word)}
          className="wb-btn inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm"
        >
          <Volume2 className="h-4 w-4" />
          <span>Nghe phát âm</span>
        </button>
      </div>

      {/* Letter boxes with glowing ? slot */}
      <div className="wb-wood-board flex flex-wrap items-center justify-center gap-2 rounded-xl px-4 py-5">
        {chars.map((ch, idx) => {
          const isMissing = idx === question.missingIndex || ch === '_';
          return (
            <div
              key={`${idx}-${ch}`}
              className={`flex h-12 w-11 items-center justify-center rounded-lg border-[3px] font-mono text-2xl font-black uppercase sm:h-14 sm:w-12 ${
                isMissing
                  ? 'animate-pulse bg-[#3b210e] text-[#ffd46b]'
                  : 'border-[#1c1008] bg-[#25150b] text-[#fff3de]'
              }`}
              style={
                isMissing
                  ? {
                      borderColor: 'var(--tower-accent, #f59e0b)',
                      boxShadow: '0 0 14px var(--tower-accent, rgba(245, 158, 11, 0.55))',
                    }
                  : undefined
              }
            >
              {isMissing ? '?' : ch}
            </div>
          );
        })}
      </div>

      {/* Letter tiles [1]-[4] */}
      <div
        className={`grid gap-3 ${
          question.options.length === 4 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'
        }`}
      >
        {question.options.map((opt, idx) => {
          const isDimmed = dimmedLetters.has(opt.toLowerCase());
          return (
            <button
              key={`${opt}-${idx}`}
              type="button"
              data-testid={`phonics-option-${idx}`}
              data-letter={opt}
              disabled={disabled || isDimmed}
              onClick={() =>
                onAnswer(opt.toLowerCase() === question.missingLetter.toLowerCase(), {
                  assisted: Boolean(hintActive),
                  typedWord: opt,
                })
              }
              className={`wb-btn relative flex flex-col items-center justify-center gap-1 py-4 font-mono text-2xl font-black uppercase transition-all ${
                isDimmed ? 'opacity-30 grayscale line-through text-[#9c826b]' : 'text-[#fff3de]'
              }`}
            >
              <span className="absolute left-2 top-1.5 rounded border border-[#1c1008] bg-[#2a180d] px-1.5 py-0.5 text-[10px] font-black text-[#ffd46b]">
                [{idx + 1}]
              </span>
              <span>{opt}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function LetterScrambleStage({
  question,
  disabled,
  hintActive,
  onAnswer,
  onSpeak,
}: {
  question: LetterScrambleQuestion;
  disabled?: boolean;
  hintActive?: boolean;
  onAnswer: (correct: boolean, detail?: TowerQuestionAnswerDetail) => void;
  onSpeak: (word: string) => void;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const [userPickedIds, setUserPickedIds] = useState<string[]>([]);

  const tileById = useMemo(
    () => new Map(question.tiles.map((t) => [t.id, t])),
    [question.tiles]
  );

  // When hintActive is true, greedily lock the first 2 letters of answer to matching tiles
  const lockedHintIds = useMemo(() => {
    if (!hintActive) return [] as string[];
    const prefixLen = Math.min(2, question.answer.length);
    const chosen: string[] = [];
    const used = new Set<string>();
    for (let i = 0; i < prefixLen; i++) {
      const targetChar = question.answer[i];
      const match = question.tiles.find(
        (t) => !used.has(t.id) && t.char.toLowerCase() === targetChar.toLowerCase()
      );
      if (match) {
        used.add(match.id);
        chosen.push(match.id);
      }
    }
    return chosen;
  }, [hintActive, question.answer, question.tiles]);

  const lockedSet = useMemo(() => new Set(lockedHintIds), [lockedHintIds]);

  const effectiveFilledIds = useMemo(() => {
    const filteredUser = userPickedIds.filter((id) => !lockedSet.has(id));
    return [...lockedHintIds, ...filteredUser].slice(0, question.answer.length);
  }, [lockedHintIds, lockedSet, question.answer.length, userPickedIds]);

  const filledSet = useMemo(() => new Set(effectiveFilledIds), [effectiveFilledIds]);

  const handleBankTap = (tileId: string) => {
    if (disabled || filledSet.has(tileId)) return;
    const nextFilled = [...effectiveFilledIds, tileId];
    setUserPickedIds((prev) => [...prev.filter((id) => !lockedSet.has(id)), tileId]);

    if (nextFilled.length === question.answer.length) {
      const assembled = nextFilled
        .map((id) => tileById.get(id)?.char ?? '')
        .join('')
        .toLowerCase();
      onAnswer(assembled === question.answer.toLowerCase(), {
        assisted: Boolean(hintActive),
        typedWord: assembled,
      });
    }
  };

  const handleSlotTap = (tileId: string) => {
    if (disabled || lockedSet.has(tileId)) return;
    setUserPickedIds((prev) => prev.filter((id) => id !== tileId));
  };

  const handleClear = () => {
    if (disabled) return;
    setUserPickedIds([]);
  };

  const isAutoFilledComplete =
    effectiveFilledIds.length === question.answer.length && userPickedIds.length === 0;

  return (
    <div
      data-testid="tower-stage-letter-scramble"
      data-question-type="letter-scramble"
      className="space-y-4"
    >
      <div className="wb-row-box flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
        <div className="flex items-center gap-3">
          <WordVisual
            item={question.target}
            failed={imgFailed}
            onFail={() => setImgFailed(true)}
            sizeClass="h-14 w-14"
            emojiClass="text-4xl"
          />
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#ffd46b]">
              Ghép các chữ cái thành từ đúng
            </p>
            <p className="mt-0.5 text-xl font-black text-[#fff3de]">{question.promptVi}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="endless-speak-btn"
            onClick={() => onSpeak(question.target.word)}
            className="wb-btn inline-flex items-center gap-1.5 px-3 py-2 text-xs"
          >
            <Volume2 className="h-4 w-4" />
            <span>Nghe</span>
          </button>
          <button
            type="button"
            data-testid="scramble-clear-btn"
            disabled={disabled || userPickedIds.length === 0}
            onClick={handleClear}
            className="wb-btn inline-flex items-center gap-1.5 px-3 py-2 text-xs disabled:opacity-45"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Xoá lại</span>
          </button>
        </div>
      </div>

      {/* Magnetic answer slots */}
      <div className="wb-wood-board flex flex-wrap items-center justify-center gap-2 rounded-xl px-4 py-4">
        {Array.from({ length: question.answer.length }).map((_, slotIdx) => {
          const tileId = effectiveFilledIds[slotIdx];
          const tile = tileId ? tileById.get(tileId) : undefined;
          const isLocked = Boolean(tileId && lockedSet.has(tileId));

          if (tile && tileId) {
            return (
              <button
                key={`slot-${slotIdx}`}
                type="button"
                data-testid={`scramble-slot-${slotIdx}`}
                disabled={disabled || isLocked}
                onClick={() => handleSlotTap(tileId)}
                title={isLocked ? 'Chữ gợi ý đã khoá' : 'Chạm để trả chữ về khay'}
                className={`flex h-12 w-11 items-center justify-center rounded-lg border-[3px] font-mono text-xl font-black uppercase transition-transform active:scale-95 sm:h-13 sm:w-12 ${
                  isLocked
                    ? 'border-[#ffd46b] bg-[#4a2b10] text-[#ffd46b]'
                    : 'border-[#34d399] bg-[#16362b] text-[#fff3de] hover:brightness-110'
                }`}
              >
                {tile.char}
              </button>
            );
          }

          return (
            <div
              key={`slot-${slotIdx}`}
              data-testid={`scramble-slot-${slotIdx}`}
              className="flex h-12 w-11 items-center justify-center rounded-lg border-[3px] border-dashed border-[#6b4d35] bg-[#21130a]/80 font-mono text-lg font-black text-[#6b4d35] sm:h-13 sm:w-12"
            >
              _
            </div>
          );
        })}
      </div>

      {isAutoFilledComplete && (
        <div className="flex justify-center">
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              const assembled = effectiveFilledIds
                .map((id) => tileById.get(id)?.char ?? '')
                .join('')
                .toLowerCase();
              onAnswer(assembled === question.answer.toLowerCase(), {
                assisted: Boolean(hintActive),
                typedWord: assembled,
              });
            }}
            className="wb-btn wb-btn-cta inline-flex items-center gap-1.5 px-5 py-2.5 text-sm"
          >
            <Zap className="h-4 w-4" />
            <span>Xác nhận từ ghép</span>
          </button>
        </div>
      )}

      {/* Shuffled letter bank */}
      <div className="flex flex-wrap items-center justify-center gap-2.5">
        {question.tiles.map((tile, idx) => {
          const isUsed = filledSet.has(tile.id);
          return (
            <button
              key={tile.id}
              type="button"
              data-testid={`scramble-tile-${idx}`}
              data-char={tile.char}
              disabled={disabled || isUsed}
              onClick={() => handleBankTap(tile.id)}
              className={`wb-btn flex h-12 w-12 items-center justify-center font-mono text-xl font-black uppercase transition-all sm:h-14 sm:w-14 ${
                isUsed ? 'scale-90 opacity-25' : 'text-[#fff3de]'
              }`}
            >
              {tile.char}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ContextClozeStage({
  question,
  disabled,
  hintActive,
  onAnswer,
  onSpeak,
}: {
  question: ContextClozeQuestion;
  disabled?: boolean;
  hintActive?: boolean;
  onAnswer: (correct: boolean, detail?: TowerQuestionAnswerDetail) => void;
  onSpeak: (word: string) => void;
}) {
  const dimmedIds = useMemo(() => {
    if (!hintActive) return new Set<string>();
    const wrong = question.choices.filter((c) => c.id !== question.target.id);
    return new Set(wrong.slice(0, Math.min(2, wrong.length)).map((c) => c.id));
  }, [hintActive, question.choices, question.target.id]);

  useEffect(() => {
    if (disabled) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const idx = Number(e.key) - 1;
      if (idx >= 0 && idx < question.choices.length) {
        const choice = question.choices[idx];
        if (!choice || dimmedIds.has(choice.id)) return;
        e.preventDefault();
        onAnswer(choice.id === question.target.id, { assisted: Boolean(hintActive) });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [disabled, dimmedIds, hintActive, onAnswer, question.choices, question.target.id]);

  const sentenceParts = question.sentence.split(/_{3,}/);

  return (
    <div
      data-testid="tower-stage-context-cloze"
      data-question-type="context-cloze"
      className="space-y-4"
    >
      <div className="wb-row-box space-y-2.5 px-4 py-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-bold uppercase tracking-wider text-[#ffd46b]">
            Điền từ vào cầu ngữ cảnh
          </p>
          <button
            type="button"
            data-testid="endless-speak-btn"
            onClick={() => onSpeak(question.target.word)}
            className="wb-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
          >
            <Volume2 className="h-3.5 w-3.5" />
            <span>Nghe từ</span>
          </button>
        </div>

        <p className="text-lg font-black leading-relaxed text-[#fff3de] sm:text-xl">
          {sentenceParts.length >= 2 ? (
            <>
              {sentenceParts[0]}
              <span
                className="mx-1 inline-block rounded-md border-2 px-3 py-0.5 font-mono text-base font-black text-[#ffd46b]"
                style={{
                  borderColor: 'var(--tower-accent, #f59e0b)',
                  backgroundColor: 'rgba(245, 158, 11, 0.16)',
                  boxShadow: '0 0 12px var(--tower-accent, rgba(245, 158, 11, 0.4))',
                }}
              >
                ______
              </span>
              {sentenceParts.slice(1).join('______')}
            </>
          ) : (
            question.sentence
          )}
        </p>

        <p className="text-sm font-bold text-[#d6bfa3]">
          <span className="mr-1.5 text-[#ffd46b]">🇻🇳</span>
          {question.sentenceVi}
        </p>
      </div>

      <div
        className={`grid gap-3 ${
          question.choices.length === 4 ? 'grid-cols-2' : 'grid-cols-1 sm:grid-cols-3'
        }`}
      >
        {question.choices.map((choice, idx) => {
          const isDimmed = dimmedIds.has(choice.id);
          return (
            <button
              key={choice.id}
              type="button"
              data-testid={`cloze-choice-${idx}`}
              data-word={choice.word}
              disabled={disabled || isDimmed}
              onClick={() =>
                onAnswer(choice.id === question.target.id, { assisted: Boolean(hintActive) })
              }
              className={`wb-btn flex items-center justify-center gap-2 px-4 py-3.5 text-base font-black transition-all sm:text-lg ${
                isDimmed ? 'opacity-30 grayscale line-through text-[#9c826b]' : 'text-[#fff3de]'
              }`}
            >
              <span className="rounded border border-[#1c1008] bg-[#2a180d] px-1.5 py-0.5 font-mono text-[11px] font-black text-[#ffd46b]">
                {idx + 1}
              </span>
              <span>{choice.word}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function SpeedTfStage({
  question,
  disabled,
  hintActive,
  onAnswer,
  onSpeak,
}: {
  question: SpeedTfQuestion;
  disabled?: boolean;
  hintActive?: boolean;
  onAnswer: (correct: boolean, detail?: TowerQuestionAnswerDetail) => void;
  onSpeak: (word: string) => void;
}) {
  useEffect(() => {
    if (disabled) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === '1') {
        e.preventDefault();
        onAnswer(question.isMatch === true, { assisted: Boolean(hintActive) });
      } else if (e.key === '2') {
        e.preventDefault();
        onAnswer(question.isMatch === false, { assisted: Boolean(hintActive) });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [disabled, hintActive, onAnswer, question.isMatch]);

  return (
    <div
      data-testid="tower-stage-speed-tf"
      data-question-type="speed-tf"
      className="space-y-4"
    >
      <div
        className="wb-row-box flex flex-col items-center justify-center gap-3 px-4 py-5 text-center"
        style={{ borderColor: 'var(--tower-accent, #f59e0b)' }}
      >
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-[#ffd46b]">
            Phán Xét Nhanh · Nghĩa có khớp không?
          </span>
          <button
            type="button"
            data-testid="endless-speak-btn"
            onClick={() => onSpeak(question.target.word)}
            className="wb-btn inline-flex items-center gap-1 px-2.5 py-1 text-xs"
          >
            <Volume2 className="h-3.5 w-3.5" />
            <span>Nghe</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-5">
          <span className="rounded-xl border-[3px] border-[#1c1008] bg-[#25150b] px-4 py-2 text-2xl font-black text-[#fff3de] sm:text-3xl">
            {question.target.word}
          </span>
          <span
            aria-hidden
            className="text-2xl font-black"
            style={{ color: 'var(--tower-accent, #f59e0b)' }}
          >
            ↔
          </span>
          <span className="rounded-xl border-[3px] border-[#1c1008] bg-[#25150b] px-4 py-2 text-2xl font-black text-[#ffd46b] sm:text-3xl">
            {question.shownVi}
          </span>
        </div>

        {hintActive && (
          <p className="inline-flex items-center gap-1.5 rounded-lg border border-[#ffd46b]/50 bg-[#3b210e] px-3 py-1 text-xs font-bold text-[#ffd46b]">
            <Lightbulb className="h-3.5 w-3.5" />
            <span>
              Biểu tượng gợi ý: {question.target.emoji}{' '}
              {question.isMatch ? '(Cặp này ĐÚNG!)' : '(Cặp này SAI!)'}
            </span>
          </p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        <button
          type="button"
          data-testid="speed-tf-true"
          disabled={disabled}
          onClick={() => onAnswer(question.isMatch === true, { assisted: Boolean(hintActive) })}
          className={`wb-btn flex items-center justify-center gap-2 border-[#34d399] bg-[#064e3b]/85 px-4 py-5 text-lg font-black text-[#a7f3d0] sm:text-xl ${
            hintActive && question.isMatch ? 'ring-2 ring-[#ffd46b]' : ''
          }`}
        >
          <Check className="h-6 w-6" />
          <span>✅ ĐÚNG [1]</span>
        </button>

        <button
          type="button"
          data-testid="speed-tf-false"
          disabled={disabled}
          onClick={() => onAnswer(question.isMatch === false, { assisted: Boolean(hintActive) })}
          className={`wb-btn flex items-center justify-center gap-2 border-[#fb7185] bg-[#881337]/85 px-4 py-5 text-lg font-black text-[#fecdd3] sm:text-xl ${
            hintActive && !question.isMatch ? 'ring-2 ring-[#ffd46b]' : ''
          }`}
        >
          <X className="h-6 w-6" />
          <span>❌ SAI [2]</span>
        </button>
      </div>
    </div>
  );
}

function QuickPairsStage({
  question,
  disabled,
  hintActive,
  onAnswer,
  onSpeak,
}: {
  question: QuickPairsQuestion;
  disabled?: boolean;
  hintActive?: boolean;
  onAnswer: (correct: boolean, detail?: TowerQuestionAnswerDetail) => void;
  onSpeak: (word: string) => void;
}) {
  const [matchedByUser, setMatchedByUser] = useState<string[]>([]);
  const [selectedLeft, setSelectedLeft] = useState<string | null>(null);
  const [selectedRight, setSelectedRight] = useState<string | null>(null);
  const [wrongFlash, setWrongFlash] = useState<{ left: string; right: string } | null>(null);

  // Invariant: autoMatchedId is the first pair not in matchedByUser; because auto-matched
  // items are disabled, the user never adds it to matchedByUser, so it remains stable.
  const autoMatchedId = useMemo(() => {
    if (!hintActive) return null;
    const matchedSet = new Set(matchedByUser);
    const candidate = question.pairs.find((p) => !matchedSet.has(p.id));
    return candidate?.id ?? null;
  }, [hintActive, matchedByUser, question.pairs]);

  const effectiveMatchedSet = useMemo(() => {
    const next = new Set(matchedByUser);
    if (autoMatchedId) next.add(autoMatchedId);
    return next;
  }, [autoMatchedId, matchedByUser]);

  const tryPair = (leftId: string, rightId: string) => {
    if (leftId === rightId) {
      const nextUser = [...matchedByUser, leftId];
      setMatchedByUser(nextUser);
      setSelectedLeft(null);
      setSelectedRight(null);
      setWrongFlash(null);

      const nextSet = new Set(nextUser);
      if (autoMatchedId) nextSet.add(autoMatchedId);
      if (nextSet.size >= question.pairs.length) {
        onAnswer(true, { assisted: Boolean(hintActive) });
      }
    } else {
      setWrongFlash({ left: leftId, right: rightId });
      setSelectedLeft(null);
      setSelectedRight(null);
    }
  };

  const handleLeftClick = (id: string, word: string) => {
    if (disabled || effectiveMatchedSet.has(id)) return;
    onSpeak(word);
    setWrongFlash(null);
    if (selectedRight) {
      tryPair(id, selectedRight);
    } else {
      setSelectedLeft((prev) => (prev === id ? null : id));
    }
  };

  const handleRightClick = (id: string) => {
    if (disabled || effectiveMatchedSet.has(id)) return;
    setWrongFlash(null);
    if (selectedLeft) {
      tryPair(selectedLeft, id);
    } else {
      setSelectedRight((prev) => (prev === id ? null : id));
    }
  };

  const allMatchedByHint =
    effectiveMatchedSet.size >= question.pairs.length &&
    matchedByUser.length < question.pairs.length;

  return (
    <div
      data-testid="tower-stage-quick-pairs"
      data-question-type="quick-pairs"
      className="space-y-4"
    >
      <div className="wb-row-box flex flex-wrap items-center justify-between gap-2 px-4 py-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#ffd46b]">
            Ghép nhanh 3 cặp từ Anh – Việt
          </p>
          <p className="mt-0.5 text-xs font-bold text-[#d6bfa3]">
            Đã ghép: {effectiveMatchedSet.size}/{question.pairs.length} cặp
          </p>
        </div>
        {wrongFlash && (
          <span className="rounded-md border border-[#fb7185] bg-[#881337]/80 px-2.5 py-1 text-xs font-black text-[#fecdd3]">
            Chưa khớp — thử cặp khác!
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        {/* Left column: EN */}
        <div className="space-y-2.5">
          {question.leftItems.map((item, idx) => {
            const isMatched = effectiveMatchedSet.has(item.id);
            const isSelected = selectedLeft === item.id;
            const isWrong = wrongFlash?.left === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`pairs-left-${idx}`}
                data-pair-id={item.id}
                disabled={disabled || isMatched}
                onClick={() => handleLeftClick(item.id, item.label)}
                className={`wb-btn flex w-full items-center justify-between px-3.5 py-3.5 text-left text-base font-black transition-all ${
                  isMatched
                    ? 'border-[#34d399] bg-[#064e3b]/60 text-[#a7f3d0] opacity-65'
                    : isWrong
                    ? 'border-[#fb7185] bg-[#881337]/75 text-[#fecdd3]'
                    : isSelected
                    ? 'ring-2 ring-[#ffd46b] text-[#ffd46b]'
                    : 'text-[#fff3de]'
                }`}
              >
                <span className="truncate">{item.label}</span>
                {isMatched && <Check className="h-4 w-4 shrink-0 text-[#34d399]" />}
              </button>
            );
          })}
        </div>

        {/* Right column: VI */}
        <div className="space-y-2.5">
          {question.rightItems.map((item, idx) => {
            const isMatched = effectiveMatchedSet.has(item.id);
            const isSelected = selectedRight === item.id;
            const isWrong = wrongFlash?.right === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`pairs-right-${idx}`}
                data-pair-id={item.id}
                disabled={disabled || isMatched}
                onClick={() => handleRightClick(item.id)}
                className={`wb-btn flex w-full items-center justify-between gap-2 px-3.5 py-3.5 text-left text-base font-black transition-all ${
                  isMatched
                    ? 'border-[#34d399] bg-[#064e3b]/60 text-[#a7f3d0] opacity-65'
                    : isWrong
                    ? 'border-[#fb7185] bg-[#881337]/75 text-[#fecdd3]'
                    : isSelected
                    ? 'ring-2 ring-[#ffd46b] text-[#ffd46b]'
                    : 'text-[#fff3de]'
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  <span aria-hidden>{item.emoji}</span>
                  <span className="truncate">{item.label}</span>
                </span>
                {isMatched && <Check className="h-4 w-4 shrink-0 text-[#34d399]" />}
              </button>
            );
          })}
        </div>
      </div>

      {allMatchedByHint && (
        <div className="flex justify-center">
          <button
            type="button"
            disabled={disabled}
            onClick={() => onAnswer(true, { assisted: true })}
            className="wb-btn wb-btn-cta inline-flex items-center gap-1.5 px-5 py-2.5 text-sm"
          >
            <Sparkles className="h-4 w-4" />
            <span>Hoàn thành ghép cặp!</span>
          </button>
        </div>
      )}
    </div>
  );
}

function ReverseRecallStage({
  question,
  ageGroup,
  disabled,
  hintActive,
  onAnswer,
  onSpeak,
}: {
  question: ReverseRecallQuestion;
  ageGroup: 0 | 1 | 2;
  disabled?: boolean;
  hintActive?: boolean;
  onAnswer: (correct: boolean, detail?: TowerQuestionAnswerDetail) => void;
  onSpeak: (word: string) => void;
}) {
  const [typed, setTyped] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (disabled) return;
    const cleaned = typed.trim();
    if (!cleaned) return;
    const isCorrect = cleaned.toLowerCase() === question.answer.trim().toLowerCase();
    onAnswer(isCorrect, { assisted: Boolean(hintActive), typedWord: cleaned });
  };

  const mnemonic = question.target.enrichment?.mnemonic;
  const prefixHint = question.hintPrefix || question.answer.slice(0, 2);

  return (
    <form
      data-testid={ageGroup === 2 ? 'endless-mode-age-2' : 'tower-stage-reverse-recall'}
      data-question-type="reverse-recall"
      onSubmit={handleSubmit}
      className="space-y-4"
    >
      <div className="wb-row-box space-y-2.5 px-4 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#ffd46b]">
              Gõ từ tiếng Anh để bắn hạ thiên thạch
            </p>
            <p
              data-testid="endless-prompt-vi"
              className="mt-1 text-xl font-black text-[#fff3de] sm:text-2xl"
            >
              {question.promptVi || question.target.vi}
            </p>
            <p className="mt-1 font-mono text-xs font-bold text-[#d6bfa3]">
              {typed.trim().length}/{question.wordLength} chữ cái
              {hintActive ? ` · Gợi ý: "${prefixHint}..."` : ''}
            </p>
          </div>
          <button
            type="button"
            data-testid="endless-speak-btn"
            onClick={() => onSpeak(question.target.word)}
            className="wb-btn inline-flex items-center gap-1.5 px-3 py-2 text-xs"
          >
            <Volume2 className="h-4 w-4" />
            <span>Nghe</span>
          </button>
        </div>

        {hintActive && (
          <div className="rounded-lg border border-[#ffd46b]/50 bg-[#3b210e]/85 px-3 py-2 text-xs text-[#fff3de]">
            <p className="flex items-center gap-1.5 font-black text-[#ffd46b]">
              <Lightbulb className="h-3.5 w-3.5 shrink-0" />
              <span>
                Chữ đầu: <span className="font-mono uppercase">{prefixHint}</span>
                {'_'.repeat(Math.max(0, question.wordLength - prefixHint.length))}
              </span>
            </p>
            {mnemonic?.soundBridge && (
              <p className="mt-1 font-semibold text-[#fde68a]">
                💡 Mẹo âm thanh: {mnemonic.soundBridge}
              </p>
            )}
            {mnemonic?.visualStory && (
              <p className="mt-0.5 text-[#d6bfa3]">{mnemonic.visualStory}</p>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-2.5 sm:flex-row">
        <input
          type="text"
          autoFocus
          autoComplete="off"
          spellCheck={false}
          data-testid="endless-type-input"
          aria-label="Nhập từ tiếng Anh"
          value={typed}
          disabled={disabled}
          onChange={(e) => setTyped(e.target.value)}
          placeholder="Gõ từ tiếng Anh rồi nhấn Enter..."
          className="flex-1 rounded-xl border-[3px] border-[#1c1008] bg-[#25150b] px-4 py-3 font-mono text-base font-bold text-[#fff3de] placeholder-[#9c826b] focus:border-[#ffd46b] focus:outline-none"
        />
        <button
          type="submit"
          data-testid="endless-submit-btn"
          disabled={disabled || !typed.trim()}
          className="wb-btn wb-btn-cta inline-flex items-center justify-center gap-1.5 px-6 py-3 text-sm disabled:opacity-50 sm:text-base"
        >
          <Zap className="h-4 w-4" />
          <span>Bắn tia</span>
        </button>
      </div>
    </form>
  );
}

export function TowerQuestionStage({
  question,
  ageGroup,
  disabled = false,
  hintActive = false,
  onAnswer,
  onSpeak,
}: TowerQuestionStageProps) {
  switch (question.type) {
    case 'listen-picture':
      return (
        <ListenPictureStage
          question={question}
          ageGroup={ageGroup}
          disabled={disabled}
          hintActive={hintActive}
          onAnswer={onAnswer}
          onSpeak={onSpeak}
        />
      );
    case 'pick-word':
      return (
        <PickWordStage
          question={question}
          ageGroup={ageGroup}
          disabled={disabled}
          hintActive={hintActive}
          onAnswer={onAnswer}
          onSpeak={onSpeak}
        />
      );
    case 'phonics-gap':
      return (
        <PhonicsGapStage
          question={question}
          disabled={disabled}
          hintActive={hintActive}
          onAnswer={onAnswer}
          onSpeak={onSpeak}
        />
      );
    case 'letter-scramble':
      return (
        <LetterScrambleStage
          question={question}
          disabled={disabled}
          hintActive={hintActive}
          onAnswer={onAnswer}
          onSpeak={onSpeak}
        />
      );
    case 'context-cloze':
      return (
        <ContextClozeStage
          question={question}
          disabled={disabled}
          hintActive={hintActive}
          onAnswer={onAnswer}
          onSpeak={onSpeak}
        />
      );
    case 'speed-tf':
      return (
        <SpeedTfStage
          question={question}
          disabled={disabled}
          hintActive={hintActive}
          onAnswer={onAnswer}
          onSpeak={onSpeak}
        />
      );
    case 'quick-pairs':
      return (
        <QuickPairsStage
          question={question}
          disabled={disabled}
          hintActive={hintActive}
          onAnswer={onAnswer}
          onSpeak={onSpeak}
        />
      );
    case 'reverse-recall':
      return (
        <ReverseRecallStage
          question={question}
          ageGroup={ageGroup}
          disabled={disabled}
          hintActive={hintActive}
          onAnswer={onAnswer}
          onSpeak={onSpeak}
        />
      );
  }
}

export default TowerQuestionStage;
