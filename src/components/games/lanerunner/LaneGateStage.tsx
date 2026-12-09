'use client';

import React, { useMemo, useState } from 'react';
import { HelpCircle, RotateCcw, Sparkles, Volume2 } from 'lucide-react';
import type { PixelArenaAgeGroup } from '@/lib/games/pixelArenaMeta';
import {
  resolveKidsImageUrl,
  type LaneCheckpointPrompt,
  type LaneGateV2,
  type LaneOptionV2,
} from '@/lib/games/laneRunnerV2';

export interface LaneGateStageProps {
  gate: LaneGateV2;
  ageGroup: PixelArenaAgeGroup;
  selectedLane: number;
  phase: 'approach' | 'feedback';
  pickedLane: number | null;
  usedHint: boolean;
  showHintBtn?: boolean;
  magnetActive?: boolean;
  disabled?: boolean;
  checkpointStep?: number;
  checkpointResults?: readonly ('ok' | 'bad' | null)[];
  onSelectLane: (laneIndex: number) => void;
  onScrambleSubmit?: (builtWord: string, isCorrect: boolean) => void;
  onSpeak: (word: string) => void;
  onUseHint?: () => void;
}

const GateVisualThumb: React.FC<{
  imageUrl?: string | null;
  slug?: string;
  word?: string;
  emoji?: string;
  size?: 'md' | 'lg' | 'xl';
}> = ({ imageUrl, slug, word, emoji = '✨', size = 'md' }) => {
  const resolvedUrl = imageUrl ?? resolveKidsImageUrl(slug, word);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  const boxClass =
    size === 'xl'
      ? 'h-24 w-24 text-5xl sm:h-28 sm:w-28'
      : size === 'lg'
      ? 'h-16 w-16 text-4xl'
      : 'h-11 w-11 text-2xl';

  if (resolvedUrl && failedUrl !== resolvedUrl) {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-xl border-2 border-[#1c1008] bg-[#fff7e6] ${boxClass}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={resolvedUrl}
          alt=""
          className="h-full w-full object-contain p-1.5"
          onError={() => setFailedUrl(resolvedUrl)}
        />
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-xl border-2 border-[#1c1008] bg-[#2a180d] ${boxClass}`}
    >
      {emoji}
    </span>
  );
};

function renderMaskedWord(maskedWord: string) {
  const chars = maskedWord.split('');
  return (
    <span className="inline-flex flex-wrap items-center gap-1 font-mono text-2xl font-black tracking-widest sm:text-3xl">
      {chars.map((ch, idx) =>
        ch === '_' ? (
          <span
            key={idx}
            className="inline-flex h-9 w-8 items-center justify-center rounded-lg border-2 border-[#38bdf8] bg-[#0c4a6e]/70 text-[#fde047] shadow-[0_0_12px_rgba(56,189,248,0.65)] sm:h-10 sm:w-9"
          >
            ?
          </span>
        ) : (
          <span key={idx} className="text-[#fff3de]">
            {ch}
          </span>
        )
      )}
    </span>
  );
}

function renderClozeSentence(sentence: string) {
  const parts = sentence.split(/_{3,}/);
  if (parts.length < 2) {
    return <span className="text-base font-black text-[#fff3de] sm:text-lg">{sentence}</span>;
  }
  return (
    <span className="text-base font-black leading-relaxed text-[#fff3de] sm:text-lg">
      {parts.map((part, idx) => (
        <React.Fragment key={idx}>
          {part}
          {idx < parts.length - 1 && (
            <span className="mx-1 inline-block rounded-md border-2 border-[#38bdf8] bg-[#0c4a6e]/75 px-2.5 py-0.5 font-mono text-sm font-black tracking-wider text-[#fde047] shadow-[0_0_10px_rgba(56,189,248,0.55)]">
              ______
            </span>
          )}
        </React.Fragment>
      ))}
    </span>
  );
}

export const LaneGateStage: React.FC<LaneGateStageProps> = ({
  gate,
  ageGroup,
  selectedLane,
  phase,
  pickedLane,
  usedHint,
  showHintBtn = false,
  magnetActive = false,
  disabled = false,
  checkpointStep = 0,
  checkpointResults = [],
  onSelectLane,
  onScrambleSubmit,
  onSpeak,
  onUseHint,
}) => {
  // State cho Turbo Scramble (parent nên key={<LaneGateStage key={gateKey} />} để reset sạch)
  const [pickedTileIds, setPickedTileIds] = useState<string[]>([]);
  const [scrambleSubmitted, setScrambleSubmitted] = useState(false);

  const isInteractive = !disabled && phase === 'approach';

  // Dữ liệu câu hỏi hiện tại (hỗ trợ Checkpoint Sprint lấy câu theo step)
  const activeCheckpoint: LaneCheckpointPrompt | null =
    gate.type === 'checkpoint-sprint' && gate.checkpointPrompts?.length
      ? gate.checkpointPrompts[Math.min(checkpointStep, gate.checkpointPrompts.length - 1)]
      : null;

  const activeOptions: readonly LaneOptionV2[] = activeCheckpoint
    ? activeCheckpoint.options
    : gate.options;
  const activeCorrectLane = activeCheckpoint ? activeCheckpoint.correctLane : gate.correctLane;
  const activeWord = activeCheckpoint ? activeCheckpoint.word : gate.word;
  const activeMeaning = activeCheckpoint ? activeCheckpoint.meaning : gate.meaning;
  const activeLaneCount = activeOptions.length === 2 ? 2 : 3;

  // Khi kích hoạt Nam Châm: loại 1 làn sai (ở chế độ 3 làn) hoặc phát sáng làn đúng (ở 2 làn)
  const magnetEliminatedLane = useMemo(() => {
    if (!magnetActive || activeOptions.length < 3) return null;
    for (let i = 0; i < activeOptions.length; i++) {
      if (i !== activeCorrectLane) return i;
    }
    return null;
  }, [magnetActive, activeOptions.length, activeCorrectLane]);

  const magnetHighlightLane = useMemo(() => {
    if (!magnetActive || activeOptions.length !== 2) return null;
    return activeCorrectLane;
  }, [magnetActive, activeOptions.length, activeCorrectLane]);

  // Turbo Scramble: tính danh sách tile đã chọn (tự điền chữ cái đầu tiên khi Nam Châm bật, không dùng setState trong useEffect)
  const scrambleAnswer = (gate.scrambleAnswer ?? gate.word).toLowerCase();
  const scrambleTiles = useMemo(() => gate.scrambleTiles ?? [], [gate.scrambleTiles]);
  const magnetFirstTileId = useMemo(() => {
    if (!magnetActive || gate.type !== 'turbo-scramble' || !scrambleAnswer) return null;
    const firstChar = scrambleAnswer[0];
    return scrambleTiles.find((t) => t.char.toLowerCase() === firstChar)?.id ?? null;
  }, [magnetActive, gate.type, scrambleAnswer, scrambleTiles]);

  const effectivePickedTileIds = useMemo(() => {
    if (magnetFirstTileId && !pickedTileIds.includes(magnetFirstTileId)) {
      return [magnetFirstTileId, ...pickedTileIds];
    }
    return pickedTileIds;
  }, [magnetFirstTileId, pickedTileIds]);

  const tileById = useMemo(
    () => new Map(scrambleTiles.map((t) => [t.id, t])),
    [scrambleTiles]
  );

  const handlePickScrambleTile = (tileId: string) => {
    if (!isInteractive || scrambleSubmitted) return;
    if (effectivePickedTileIds.includes(tileId)) return;

    const nextIds = [...effectivePickedTileIds, tileId];
    setPickedTileIds(nextIds);

    if (nextIds.length >= scrambleAnswer.length) {
      setScrambleSubmitted(true);
      const builtWord = nextIds
        .map((id) => tileById.get(id)?.char ?? '')
        .join('')
        .toLowerCase();
      const isCorrect = builtWord === scrambleAnswer;

      if (onScrambleSubmit) {
        onScrambleSubmit(builtWord, isCorrect);
      } else {
        const fallbackWrong = activeCorrectLane === 0 ? 1 : 0;
        onSelectLane(isCorrect ? activeCorrectLane : fallbackWrong);
      }
    }
  };

  const handleRemoveScrambleSlot = (slotIdx: number) => {
    if (!isInteractive || scrambleSubmitted) return;
    const targetId = effectivePickedTileIds[slotIdx];
    if (!targetId) return;
    if (targetId === magnetFirstTileId && slotIdx === 0) return;
    setPickedTileIds(effectivePickedTileIds.filter((_, idx) => idx !== slotIdx));
  };

  const handleResetScramble = () => {
    if (!isInteractive || scrambleSubmitted) return;
    setPickedTileIds(magnetFirstTileId ? [magnetFirstTileId] : []);
  };

  const canShowHint =
    (gate.promptMode === 'listen' || showHintBtn) &&
    !usedHint &&
    phase === 'approach' &&
    Boolean(onUseHint);

  const renderPromptBody = () => {
    if (gate.type === 'checkpoint-sprint') {
      const totalSteps = gate.checkpointPrompts?.length ?? 3;
      const displayStep = Math.min(totalSteps, checkpointStep + 1);
      return (
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full border border-[#fde047] bg-[#713f12]/80 px-2.5 py-0.5 font-mono text-[11px] font-black uppercase tracking-wider text-[#fde047] shadow-[0_0_10px_rgba(253,224,71,0.4)]">
              🏁 CHECKPOINT SPRINT {displayStep}/{totalSteps}
            </span>
            <div className="flex items-center gap-1" aria-label={`Tiến độ Checkpoint ${displayStep}/${totalSteps}`}>
              {Array.from({ length: totalSteps }).map((_, idx) => {
                const res = checkpointResults[idx];
                const isCurrent = idx === checkpointStep;
                const pipClass =
                  res === 'ok'
                    ? 'bg-[#4ade80] border-[#166534]'
                    : res === 'bad'
                    ? 'bg-[#f87171] border-[#991b1b]'
                    : isCurrent
                    ? 'bg-[#fde047] border-[#ca8a04] animate-pulse'
                    : 'bg-[#2a180d] border-[#5c4033]';
                return <span key={idx} className={`h-2.5 w-6 rounded-full border ${pipClass}`} />;
              })}
            </div>
          </div>

          {activeCheckpoint?.promptType === 'phonics-gate' && activeCheckpoint.maskedWord ? (
            <div className="flex flex-wrap items-center gap-3">
              {renderMaskedWord(activeCheckpoint.maskedWord)}
              <span className="text-sm font-bold text-[#d6bfa3]">({activeCheckpoint.meaning})</span>
            </div>
          ) : activeCheckpoint?.promptType === 'tf-split' ? (
            <p className="text-base font-black text-[#fff3de] sm:text-xl">
              <span className="text-[#38bdf8]">{activeCheckpoint.word}</span>
              <span className="mx-2 text-[#ffd46b]">↔</span>
              <span>{activeCheckpoint.tfShownMeaning}</span>
            </p>
          ) : (
            <p className="truncate text-lg font-black text-[#fff3de] sm:text-2xl">
              {activeCheckpoint ? activeCheckpoint.promptText : gate.promptText}
            </p>
          )}
        </div>
      );
    }

    if (gate.type === 'phonics-gate') {
      return (
        <div className="flex min-w-0 items-center gap-3">
          <GateVisualThumb
            imageUrl={gate.imageUrl}
            slug={gate.slug}
            word={gate.word}
            emoji={gate.emoji}
            size={ageGroup === 0 ? 'lg' : 'md'}
          />
          <div className="min-w-0 space-y-1">
            <p className="font-mono text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#ffd46b]">
              🔤 Cổng Âm Vị — Chọn chữ cái còn thiếu
            </p>
            <div className="flex flex-wrap items-center gap-2.5">
              {renderMaskedWord(gate.maskedWord ?? gate.word)}
              <span className="rounded-md bg-[#2a180d] px-2 py-0.5 text-xs font-bold text-[#d6bfa3]">
                {gate.meaning}
              </span>
            </div>
          </div>
        </div>
      );
    }

    if (gate.type === 'cloze-gate') {
      return (
        <div className="min-w-0 space-y-1">
          <p className="font-mono text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#ffd46b]">
            🌉 Cầu Ngữ Cảnh — Điền từ vào chỗ trống
          </p>
          <div>{renderClozeSentence(gate.clozeSentence ?? gate.promptText)}</div>
          {gate.clozeSentenceVi && (
            <p className="text-xs font-semibold text-[#d6bfa3] sm:text-sm">
              💡 {gate.clozeSentenceVi}
            </p>
          )}
        </div>
      );
    }

    if (gate.type === 'tf-split') {
      return (
        <div className="flex min-w-0 items-center gap-3">
          <GateVisualThumb
            imageUrl={gate.imageUrl}
            slug={gate.slug}
            word={gate.word}
            emoji={gate.emoji}
            size="md"
          />
          <div className="min-w-0">
            <p className="font-mono text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#ffd46b]">
              ⚡ Ngã Rẽ Đúng / Sai — Khớp nghĩa có chuẩn không?
            </p>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-lg font-black text-[#fff3de] sm:text-2xl">
              <span className="text-[#38bdf8]">{gate.word}</span>
              <span className="text-[#ffd46b]">↔</span>
              <span>{gate.tfShownMeaning ?? gate.meaning}</span>
            </p>
          </div>
        </div>
      );
    }

    if (gate.type === 'turbo-scramble') {
      return (
        <div className="flex min-w-0 items-center gap-3">
          <GateVisualThumb
            imageUrl={gate.imageUrl}
            slug={gate.slug}
            word={gate.word}
            emoji={gate.emoji}
            size="md"
          />
          <div className="min-w-0">
            <p className="font-mono text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#ffd46b]">
              🧲 Turbo Xếp Chữ — Ghép đúng từ tiếng Anh
            </p>
            <p className="mt-0.5 truncate text-lg font-black text-[#fff3de] sm:text-2xl">
              {gate.meaning}
            </p>
          </div>
        </div>
      );
    }

    if (gate.type === 'listen-picture') {
      return (
        <div className="flex min-w-0 items-center gap-3">
          <GateVisualThumb
            imageUrl={gate.imageUrl}
            slug={gate.slug}
            word={gate.word}
            emoji={gate.emoji}
            size={ageGroup === 0 ? 'lg' : 'md'}
          />
          <div className="min-w-0">
            <p className="font-mono text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#ffd46b]">
              🔊 Nghe & chạm đúng hình
            </p>
            <p className="mt-0.5 truncate text-lg font-black text-[#fff3de] sm:text-2xl">
              {gate.meaning}
            </p>
          </div>
        </div>
      );
    }

    // Default: 'lane-choice'
    return (
      <div className="flex min-w-0 items-center gap-3">
        {(ageGroup === 0 || ageGroup === 1) && (
          <GateVisualThumb
            imageUrl={gate.imageUrl}
            slug={gate.slug}
            word={gate.word}
            emoji={gate.emoji}
            size={ageGroup === 0 ? 'lg' : 'md'}
          />
        )}
        <div className="min-w-0">
          <p className="font-mono text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#ffd46b]">
            {gate.promptMode === 'kids-audio'
              ? 'Nghe & chạm đúng hình'
              : gate.promptMode === 'listen'
              ? 'Câu nghe ẩn chữ — chọn đúng làn!'
              : 'Chọn làn có từ đúng với nghĩa'}
          </p>
          {gate.promptMode === 'listen' && !usedHint ? (
            <p className="mt-0.5 text-lg font-black text-[#fff3de] sm:text-xl">
              🎧 Nghe phát âm để chọn từ đúng
            </p>
          ) : (
            <p className="mt-0.5 truncate text-lg font-black text-[#fff3de] sm:text-2xl">
              {activeMeaning}
            </p>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-3">
      {/* Thẻ đề bài thống nhất */}
      <div
        data-testid="lane-prompt-card"
        data-prompt-mode={gate.promptMode}
        data-gate-type={gate.type}
        className="wb-row-highlight flex flex-wrap items-center justify-between gap-3 px-4 py-3"
      >
        {renderPromptBody()}

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            data-testid="lane-speak-btn"
            onClick={() => onSpeak(activeWord)}
            className="wb-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
          >
            <Volume2 className="h-4 w-4 text-[#ffd46b]" />
            <span>Nghe lại</span>
          </button>

          {canShowHint && (
            <button
              type="button"
              data-testid="lane-hint-btn"
              onClick={onUseHint}
              className="wb-btn inline-flex items-center gap-1 px-3 py-1.5 text-xs"
            >
              <HelpCircle className="h-3.5 w-3.5 text-[#38bdf8]" />
              <span>Gợi ý nghĩa</span>
            </button>
          )}
        </div>
      </div>

      {/* Khu vực tương tác đáp án theo từng dạng cổng */}
      {gate.type === 'turbo-scramble' ? (
        <div
          data-testid="lane-scramble-area"
          className="wb-row-box space-y-3 rounded-xl border-2 p-3.5"
        >
          {/* Ô từ tính chứa chữ cái đã ghép */}
          <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
            {Array.from({ length: scrambleAnswer.length }).map((_, slotIdx) => {
              const tileId = effectivePickedTileIds[slotIdx];
              const tile = tileId ? tileById.get(tileId) : null;
              const isLockedMagnet = Boolean(tileId && tileId === magnetFirstTileId && slotIdx === 0);
              const feedbackClass =
                phase === 'feedback'
                  ? pickedLane === activeCorrectLane
                    ? 'border-[#22c55e] bg-[#14532d]/85 text-[#4ade80]'
                    : 'border-[#ef4444] bg-[#7f1d1d]/85 text-[#fca5a5]'
                  : isLockedMagnet
                  ? 'border-[#38bdf8] bg-[#0c4a6e]/80 text-[#fde047] shadow-[0_0_8px_rgba(56,189,248,0.6)]'
                  : tile
                  ? 'border-[#ffd46b] bg-[#3b2111] text-[#fff3de]'
                  : 'border-dashed border-[#8d725b] bg-[#1a0f08] text-[#5c4033]';

              return (
                <button
                  key={slotIdx}
                  type="button"
                  data-testid={`lane-scramble-slot-${slotIdx}`}
                  disabled={!isInteractive || !tile || isLockedMagnet}
                  onClick={() => handleRemoveScrambleSlot(slotIdx)}
                  className={`flex h-11 w-10 items-center justify-center rounded-lg border-2 font-mono text-lg font-black uppercase transition sm:h-12 sm:w-11 sm:text-xl ${feedbackClass}`}
                >
                  {tile ? tile.char : '·'}
                </button>
              );
            })}
          </div>

          {/* Ngân hàng thẻ chữ xáo trộn */}
          <div className="flex flex-wrap items-center justify-center gap-2">
            {scrambleTiles.map((tile, idx) => {
              const used = effectivePickedTileIds.includes(tile.id);
              return (
                <button
                  key={tile.id}
                  type="button"
                  data-testid={`lane-scramble-tile-${idx}`}
                  disabled={!isInteractive || used || scrambleSubmitted}
                  onClick={() => handlePickScrambleTile(tile.id)}
                  className={`flex h-11 min-w-[44px] items-center justify-center rounded-lg border-2 px-3 font-mono text-lg font-black uppercase transition active:scale-95 ${
                    used
                      ? 'border-[#1c1008] bg-[#1a0f08] text-[#5c4033] opacity-35'
                      : 'wb-btn text-[#fff3de] hover:border-[#ffd46b]'
                  }`}
                >
                  {tile.char}
                </button>
              );
            })}
            {effectivePickedTileIds.length > (magnetFirstTileId ? 1 : 0) && isInteractive && (
              <button
                type="button"
                data-testid="lane-scramble-reset-btn"
                onClick={handleResetScramble}
                className="wb-btn inline-flex items-center gap-1 px-2.5 py-2 text-xs text-[#d6bfa3]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Xếp lại</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div
          className={`grid gap-2.5 sm:gap-3 ${
            activeLaneCount === 2 ? 'grid-cols-2' : 'grid-cols-3'
          }`}
        >
          {activeOptions.map((opt, idx) => {
            const isSelected = selectedLane === idx;
            const isCorrectOpt = phase === 'feedback' && idx === activeCorrectLane;
            const isWrongPicked =
              phase === 'feedback' && idx === pickedLane && idx !== activeCorrectLane;
            const isEliminated = magnetEliminatedLane === idx && phase === 'approach';
            const isMagnetHighlighted = magnetHighlightLane === idx && phase === 'approach';

            const isTfSplit =
              gate.type === 'tf-split' || activeCheckpoint?.promptType === 'tf-split';
            const isPhonics =
              gate.type === 'phonics-gate' || activeCheckpoint?.promptType === 'phonics-gate';
            const isListenPicture = gate.type === 'listen-picture';

            const cardStyle = isCorrectOpt
              ? 'border-[#22c55e] bg-[#14532d]/85 ring-2 ring-[#4ade80]'
              : isWrongPicked
              ? 'border-[#ef4444] bg-[#7f1d1d]/85 ring-2 ring-[#f87171]'
              : isEliminated
              ? 'border-[#1c1008] bg-[#1a0f08] opacity-35'
              : isMagnetHighlighted
              ? 'wb-row-highlight border-[#38bdf8] ring-2 ring-[#38bdf8] shadow-[0_0_14px_rgba(56,189,248,0.5)]'
              : isSelected
              ? 'wb-row-highlight ring-2 ring-[#ffd46b]'
              : 'wb-row-box hover:brightness-110';

            return (
              <button
                key={opt.id}
                type="button"
                data-testid={`lane-opt-${idx}`}
                data-selected={isSelected ? 'true' : 'false'}
                data-magnet-eliminated={isEliminated ? 'true' : 'false'}
                data-magnet-hint={isMagnetHighlighted ? 'true' : 'false'}
                disabled={!isInteractive || isEliminated}
                onClick={() => onSelectLane(idx)}
                className={`relative flex flex-col items-center justify-center gap-1.5 rounded-xl border-2 px-3 py-3 text-center transition active:scale-[0.98] ${cardStyle}`}
              >
                <span className="font-mono text-[10px] font-extrabold uppercase tracking-wider text-[#d6bfa3]">
                  Làn {idx + 1}
                </span>

                {isListenPicture ? (
                  <>
                    <GateVisualThumb
                      imageUrl={opt.imageUrl}
                      slug={opt.slug}
                      word={opt.word}
                      emoji={opt.emoji}
                      size="xl"
                    />
                    <span className="text-base font-black text-[#fff3de] sm:text-lg">
                      {opt.word}
                    </span>
                  </>
                ) : isTfSplit ? (
                  <span
                    className={`inline-flex items-center gap-2 py-2 text-lg font-black sm:text-2xl ${
                      idx === 0 ? 'text-[#4ade80]' : 'text-[#f87171]'
                    }`}
                  >
                    <span aria-hidden="true">{idx === 0 ? '✅' : '❌'}</span>
                    <span>{idx === 0 ? 'ĐÚNG' : 'SAI'}</span>
                  </span>
                ) : isPhonics ? (
                  <span className="py-1 font-mono text-2xl font-black uppercase text-[#fde047] sm:text-3xl">
                    {opt.label || opt.word.toUpperCase()}
                  </span>
                ) : (
                  <>
                    {ageGroup === 0 && (
                      <GateVisualThumb
                        imageUrl={opt.imageUrl}
                        slug={opt.slug}
                        word={opt.word}
                        emoji={opt.emoji}
                        size="md"
                      />
                    )}
                    <span
                      className={`text-base font-black text-[#fff3de] sm:text-lg ${
                        isEliminated ? 'line-through' : ''
                      }`}
                    >
                      {opt.label || opt.word}
                    </span>
                  </>
                )}

                {isMagnetHighlighted && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#38bdf8] px-2 py-0.5 text-[10px] font-black text-[#082f49]">
                    <Sparkles className="h-3 w-3" />
                    <span>Gợi ý Nam Châm</span>
                  </span>
                )}

                {!isMagnetHighlighted && isSelected && phase === 'approach' && !isEliminated && (
                  <span className="rounded-full bg-[#ffd46b] px-2 py-0.5 text-[10px] font-black text-[#1c1008]">
                    Đang chọn
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default LaneGateStage;
