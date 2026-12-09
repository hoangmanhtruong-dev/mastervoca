'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, RotateCcw, Sparkles, Volume2 } from 'lucide-react';

/* -------------------------------------------------------------------------- */
/*  Shared Types & Helpers                                                    */
/* -------------------------------------------------------------------------- */

export interface BossSpecialOption {
  wordId: string;
  word: string;
  meaning: string;
  emoji: string;
  imageUrl?: string;
}

export interface MysteryBoxRoundProps {
  targetWord: string;
  targetMeaning: string;
  options: BossSpecialOption[];
  disabled?: boolean;
  onSpeak: (word: string) => void;
  onSubmit: (wordId: string) => void;
}

export interface FeedDragonRoundProps {
  dragonName?: string;
  targetWord: string;
  targetMeaning: string;
  options: BossSpecialOption[];
  disabled?: boolean;
  onSpeak: (word: string) => void;
  onSubmit: (wordId: string) => void;
}

export interface PhonicsMissingRoundProps {
  word: string;
  meaning: string;
  emoji?: string;
  imageUrl?: string;
  maskedWord: string;
  letterChoices: string[];
  disabled?: boolean;
  onSpeak: (word: string) => void;
  onSubmit: (char: string) => void;
}

export interface PairMatchItem {
  id: string;
  leftLabel: string;
  leftEmoji?: string;
  leftImageUrl?: string;
  rightLabel: string;
}

export interface PairMatchRoundProps {
  pairs: PairMatchItem[];
  disabled?: boolean;
  onSubmit: (resultToken: string) => void;
}

export interface GroupSortBucket {
  id: string;
  label: string;
}

export interface GroupSortCard {
  id: string;
  label: string;
  emoji?: string;
  imageUrl?: string;
  bucketId: string;
}

export interface GroupSortRoundProps {
  buckets: [GroupSortBucket, GroupSortBucket];
  cards: GroupSortCard[];
  disabled?: boolean;
  onSubmit: (resultToken: string) => void;
}

export interface OddOneOutOption {
  id: string;
  label: string;
  emoji?: string;
  imageUrl?: string;
  isOdd: boolean;
}

export interface OddOneOutRoundProps {
  groupLabel: string;
  options: OddOneOutOption[];
  disabled?: boolean;
  onSubmit: (optionId: string) => void;
}

export interface AnagramRoundProps {
  meaning: string;
  emoji?: string;
  imageUrl?: string;
  letters: string[];
  disabled?: boolean;
  onSubmit: (assembledWord: string) => void;
}

function RoundMedia({
  imageUrl,
  emoji,
  alt,
  className = 'h-16 w-16',
  emojiClassName = 'text-4xl',
  silhouette = false,
}: {
  imageUrl?: string;
  emoji?: string;
  alt: string;
  className?: string;
  emojiClassName?: string;
  silhouette?: boolean;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const failed = Boolean(imageUrl && failedUrl === imageUrl);
  const silhouetteStyle: React.CSSProperties | undefined = silhouette
    ? { filter: 'brightness(0)' }
    : undefined;

  if (imageUrl && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- Static /kids/*.png asset with immediate onError emoji fallback
      <img
        src={imageUrl}
        alt={alt}
        style={silhouetteStyle}
        className={`${className} mx-auto rounded-md object-contain select-none`}
        onError={() => setFailedUrl(imageUrl)}
      />
    );
  }

  return (
    <span
      className={`${emojiClassName} inline-block leading-none select-none`}
      style={silhouetteStyle}
      role="img"
      aria-label={alt}
    >
      {emoji ?? '🌟'}
    </span>
  );
}

function deterministicHash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function shuffleRightColumnDeterministic(pairs: PairMatchItem[]): PairMatchItem[] {
  if (pairs.length <= 1) return [...pairs];
  const scored = pairs.map((item, idx) => ({
    item,
    idx,
    key: deterministicHash(`${item.id}:${item.rightLabel}:${idx}`),
  }));
  scored.sort((a, b) => a.key - b.key || a.idx - b.idx);
  const arranged = scored.map((entry) => entry.item);
  const unchanged = arranged.every((item, idx) => item.id === pairs[idx]?.id);
  if (unchanged) {
    return [...arranged.slice(1), arranged[0]];
  }
  return arranged;
}

/* -------------------------------------------------------------------------- */
/*  1. MysteryBoxRound — Hộp Bí Mật                                           */
/* -------------------------------------------------------------------------- */

export function MysteryBoxRound({
  targetWord,
  targetMeaning,
  options,
  disabled = false,
  onSpeak,
  onSubmit,
}: MysteryBoxRoundProps) {
  const [opened, setOpened] = useState(false);

  const targetOption = useMemo(
    () =>
      options.find((opt) => opt.word.toLowerCase() === targetWord.toLowerCase()) ??
      options[0],
    [options, targetWord],
  );

  const handleOpen = () => {
    if (disabled || opened) return;
    setOpened(true);
    onSpeak(targetWord);
  };

  return (
    <div className="space-y-4">
      <div className="wb-row-box p-4 text-center border-2 border-[#1c1008]">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-[#2a170c] px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-[var(--wb-accent,#f6b447)] border border-[#1c1008]">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          Hộp Bí Mật
        </div>

        {!opened ? (
          <div className="mt-4 flex flex-col items-center gap-3">
            <div
              className="relative flex h-28 w-28 items-center justify-center rounded-2xl border-3 border-[#1c1008] bg-gradient-to-b from-[#6d452b] to-[#3f2515] shadow-inner animate-pulse"
              aria-hidden="true"
            >
              <div className="opacity-35">
                <RoundMedia
                  imageUrl={targetOption?.imageUrl}
                  emoji={targetOption?.emoji ?? '🎁'}
                  alt="Hình bóng bí mật"
                  className="h-16 w-16"
                  emojiClassName="text-5xl"
                  silhouette
                />
              </div>
              <span className="absolute -top-2 -right-2 rounded-full border-2 border-[#1c1008] bg-[#f5a638] px-2 py-0.5 text-sm font-black text-[#261408]">
                ?
              </span>
            </div>

            <p className="text-sm font-bold text-[var(--wb-mut,#d6bfa3)]">
              Bên trong hộp có món gì đang ẩn nấp nhỉ?
            </p>

            <button
              type="button"
              data-testid="wb-mystery-open"
              disabled={disabled}
              onClick={handleOpen}
              className="wb-btn wb-btn-cta px-6 py-3 text-base font-black tracking-wide disabled:opacity-50"
            >
              🎁 Chạm mở hộp!
            </button>
          </div>
        ) : (
          <div className="mt-3 flex flex-col items-center gap-2.5">
            <div className="flex h-20 w-20 items-center justify-center rounded-xl border-2 border-[#1c1008] bg-[#2a170c]/80">
              <RoundMedia
                imageUrl={targetOption?.imageUrl}
                emoji={targetOption?.emoji ?? '🌟'}
                alt={targetMeaning}
                className="h-16 w-16"
                emojiClassName="text-5xl"
              />
            </div>

            <p className="text-lg font-black text-[var(--wb-ink,#fff3de)]">
              {targetWord}
            </p>
            <p className="text-sm font-semibold text-[var(--wb-mut,#d6bfa3)]">
              Chạm đúng hình của <span className="text-[var(--wb-ink,#fff3de)] font-bold">{targetMeaning}</span>
            </p>

            <button
              type="button"
              disabled={disabled}
              onClick={() => onSpeak(targetWord)}
              className="wb-btn inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold disabled:opacity-50"
            >
              <Volume2 className="h-4 w-4" aria-hidden="true" />
              Nghe lại
            </button>
          </div>
        )}
      </div>

      {opened && (
        <div className="grid grid-cols-2 gap-3">
          {options.map((opt) => (
            <button
              key={opt.wordId}
              type="button"
              data-testid={`wb-opt-${opt.wordId}`}
              disabled={disabled}
              onClick={() => onSubmit(opt.wordId)}
              className="wb-btn flex flex-col items-center justify-center gap-2 p-4 text-center disabled:opacity-50"
            >
              <RoundMedia
                imageUrl={opt.imageUrl}
                emoji={opt.emoji}
                alt={opt.meaning}
                className="h-20 w-20"
                emojiClassName="text-5xl"
              />
              <span className="text-sm font-black text-[var(--wb-ink,#fff3de)]">
                {opt.meaning}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  2. FeedDragonRound — Cho Rồng Ăn                                          */
/* -------------------------------------------------------------------------- */

export function FeedDragonRound({
  dragonName = 'Rồng con',
  targetWord,
  targetMeaning,
  options,
  disabled = false,
  onSpeak,
  onSubmit,
}: FeedDragonRoundProps) {
  return (
    <div className="space-y-4">
      <div className="wb-row-box p-4 border-2 border-[#1c1008]">
        <div className="flex flex-col items-center gap-2 text-center sm:flex-row sm:text-left sm:justify-between">
          <div className="flex items-center gap-3">
            <div
              className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border-2 border-[#1c1008] bg-[#2a170c] text-4xl"
              role="img"
              aria-label={dragonName}
            >
              🐉
            </div>
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--wb-accent,#f6b447)]">
                {dragonName} đang đói bụng!
              </p>
              <p className="mt-0.5 text-base font-black text-[var(--wb-ink,#fff3de)]">
                “Cho tớ món <span className="text-[#ffd46b]">{targetWord}</span> nhé!”
              </p>
              <p className="text-xs font-semibold text-[var(--wb-mut,#d6bfa3)]">
                ({targetMeaning})
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={disabled}
            onClick={() => onSpeak(targetWord)}
            className="wb-btn inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold shrink-0 disabled:opacity-50"
          >
            <Volume2 className="h-4 w-4" aria-hidden="true" />
            Nghe lại
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {options.map((opt) => (
          <button
            key={opt.wordId}
            type="button"
            data-testid={`wb-opt-${opt.wordId}`}
            disabled={disabled}
            onClick={() => onSubmit(opt.wordId)}
            className="wb-btn flex flex-col items-center justify-center gap-2 p-4 text-center disabled:opacity-50"
          >
            <RoundMedia
              imageUrl={opt.imageUrl}
              emoji={opt.emoji}
              alt={opt.meaning}
              className="h-20 w-20"
              emojiClassName="text-5xl"
            />
            <span className="text-sm font-black text-[var(--wb-ink,#fff3de)]">
              {opt.meaning}
            </span>
            <span className="rounded-full border border-[#1c1008] bg-[#2a170c]/80 px-2.5 py-0.5 text-[11px] font-extrabold text-[var(--wb-accent,#f6b447)]">
              Cho Rồng ăn
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  3. PhonicsMissingRound — Điền Chữ Cái Thiếu                               */
/* -------------------------------------------------------------------------- */

export function PhonicsMissingRound({
  word,
  meaning,
  emoji,
  imageUrl,
  maskedWord,
  letterChoices,
  disabled = false,
  onSpeak,
  onSubmit,
}: PhonicsMissingRoundProps) {
  const chars = Array.from(maskedWord);

  return (
    <div className="space-y-4">
      <div className="wb-row-box p-4 text-center border-2 border-[#1c1008]">
        <div className="flex flex-col items-center gap-2.5">
          {(imageUrl || emoji) && (
            <div className="flex h-20 w-20 items-center justify-center rounded-xl border-2 border-[#1c1008] bg-[#2a170c]/80">
              <RoundMedia
                imageUrl={imageUrl}
                emoji={emoji}
                alt={meaning}
                className="h-16 w-16"
                emojiClassName="text-5xl"
              />
            </div>
          )}

          <p className="text-sm font-bold text-[var(--wb-mut,#d6bfa3)]">
            {meaning}
          </p>

          <button
            type="button"
            disabled={disabled}
            onClick={() => onSpeak(word)}
            className="wb-btn inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold disabled:opacity-50"
          >
            <Volume2 className="h-4 w-4" aria-hidden="true" />
            Nghe phát âm
          </button>

          <div
            className="mt-1 flex flex-wrap items-center justify-center gap-1.5"
            aria-label={`Từ cần điền: ${maskedWord}`}
          >
            {chars.map((ch, idx) => {
              const isBlank = ch === '_';
              if (ch === ' ') {
                return <span key={`space-${idx}`} className="w-3" aria-hidden="true" />;
              }
              return (
                <span
                  key={`${ch}-${idx}`}
                  className={
                    isBlank
                      ? 'flex h-12 w-10 items-center justify-center rounded-lg border-2 border-[#f6b447] bg-[#2a170c] text-xl font-black text-[#ffd46b] shadow-[0_0_14px_rgba(246,180,71,0.55)] animate-pulse'
                      : 'flex h-12 w-10 items-center justify-center rounded-lg border-2 border-[#1c1008] bg-[#4a2e1b] text-xl font-black text-[var(--wb-ink,#fff3de)]'
                  }
                >
                  {isBlank ? '?' : ch}
                </span>
              );
            })}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {letterChoices.map((char) => (
          <button
            key={char}
            type="button"
            data-testid={`wb-letter-${char}`}
            disabled={disabled}
            onClick={() => onSubmit(char)}
            className="wb-btn wb-btn-cta py-3.5 text-2xl font-black uppercase disabled:opacity-50"
          >
            {char}
          </button>
        ))}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  4. PairMatchRound — Ghép Cặp Dọn Sạch                                     */
/* -------------------------------------------------------------------------- */

export function PairMatchRound({
  pairs,
  disabled = false,
  onSubmit,
}: PairMatchRoundProps) {
  const shuffledRight = useMemo(
    () => shuffleRightColumnDeterministic(pairs),
    [pairs],
  );

  const [selectedLeftId, setSelectedLeftId] = useState<string | null>(null);
  const [selectedRightId, setSelectedRightId] = useState<string | null>(null);
  const [matchedIds, setMatchedIds] = useState<string[]>([]);
  const [mistakes, setMistakes] = useState(0);
  const [mismatchPair, setMismatchPair] = useState<{ leftId: string; rightId: string } | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const triggerMismatchFlash = (leftId: string, rightId: string) => {
    setMismatchPair({ leftId, rightId });
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      setMismatchPair(null);
    }, 450);
  };

  const evaluatePair = (leftId: string, rightId: string) => {
    if (leftId === rightId) {
      const nextMatched = matchedIds.includes(leftId) ? matchedIds : [...matchedIds, leftId];
      setMatchedIds(nextMatched);
      setSelectedLeftId(null);
      setSelectedRightId(null);
      setMismatchPair(null);

      if (nextMatched.length === pairs.length && !submitted) {
        setSubmitted(true);
        onSubmit(`mistakes:${mistakes}`);
      }
    } else {
      setMistakes((prev) => prev + 1);
      setSelectedLeftId(null);
      setSelectedRightId(null);
      triggerMismatchFlash(leftId, rightId);
    }
  };

  const handleSelectLeft = (id: string) => {
    if (disabled || submitted || matchedIds.includes(id)) return;
    if (selectedRightId) {
      evaluatePair(id, selectedRightId);
      return;
    }
    setMismatchPair(null);
    setSelectedLeftId((prev) => (prev === id ? null : id));
  };

  const handleSelectRight = (id: string) => {
    if (disabled || submitted || matchedIds.includes(id)) return;
    if (selectedLeftId) {
      evaluatePair(selectedLeftId, id);
      return;
    }
    setMismatchPair(null);
    setSelectedRightId((prev) => (prev === id ? null : id));
  };

  return (
    <div className="space-y-3">
      <div className="wb-row-box flex items-center justify-between px-3.5 py-2.5 border-2 border-[#1c1008]">
        <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--wb-accent,#f6b447)]">
          Ghép cặp ăn khớp
        </span>
        <span
          data-testid="wb-pair-counter"
          className="text-xs font-black text-[var(--wb-ink,#fff3de)]"
        >
          Đã ghép {matchedIds.length}/{pairs.length} · Lỗi: {mistakes}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2.5">
          {pairs.map((pair) => {
            const isMatched = matchedIds.includes(pair.id);
            const isSelected = selectedLeftId === pair.id;
            const isWrong = mismatchPair?.leftId === pair.id;

            return (
              <button
                key={pair.id}
                type="button"
                data-testid={`wb-pair-left-${pair.id}`}
                disabled={disabled || isMatched}
                onClick={() => handleSelectLeft(pair.id)}
                className={[
                  'wb-btn flex w-full items-center gap-2.5 px-3 py-3 text-left transition-opacity',
                  isMatched
                    ? 'wb-correct-pulse opacity-45 border-[#4ade80] bg-[#1f4d2b]'
                    : isSelected
                      ? 'wb-row-highlight ring-2 ring-[#f6b447]'
                      : '',
                  isWrong ? 'wb-wrong-shake border-[#f87171]' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                {(pair.leftImageUrl || pair.leftEmoji) && (
                  <span className="shrink-0">
                    <RoundMedia
                      imageUrl={pair.leftImageUrl}
                      emoji={pair.leftEmoji}
                      alt={pair.leftLabel}
                      className="h-9 w-9"
                      emojiClassName="text-2xl"
                    />
                  </span>
                )}
                <span className="flex-1 text-sm font-black text-[var(--wb-ink,#fff3de)]">
                  {pair.leftLabel}
                </span>
                {isMatched && (
                  <Check className="h-4 w-4 shrink-0 text-[#4ade80]" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>

        <div className="space-y-2.5">
          {shuffledRight.map((pair) => {
            const isMatched = matchedIds.includes(pair.id);
            const isSelected = selectedRightId === pair.id;
            const isWrong = mismatchPair?.rightId === pair.id;

            return (
              <button
                key={pair.id}
                type="button"
                data-testid={`wb-pair-right-${pair.id}`}
                disabled={disabled || isMatched}
                onClick={() => handleSelectRight(pair.id)}
                className={[
                  'wb-btn flex w-full items-center justify-between gap-2 px-3 py-3 text-left transition-opacity',
                  isMatched
                    ? 'wb-correct-pulse opacity-45 border-[#4ade80] bg-[#1f4d2b]'
                    : isSelected
                      ? 'wb-row-highlight ring-2 ring-[#f6b447]'
                      : '',
                  isWrong ? 'wb-wrong-shake border-[#f87171]' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                <span className="text-sm font-black text-[var(--wb-ink,#fff3de)]">
                  {pair.rightLabel}
                </span>
                {isMatched && (
                  <Check className="h-4 w-4 shrink-0 text-[#4ade80]" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  5. GroupSortRound — Phân Loại 2 Rổ                                        */
/* -------------------------------------------------------------------------- */

export function GroupSortRound({
  buckets,
  cards,
  disabled = false,
  onSubmit,
}: GroupSortRoundProps) {
  const [cardIndex, setCardIndex] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [wrongFlash, setWrongFlash] = useState(false);
  const [completed, setCompleted] = useState(false);

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const currentCard = cards[cardIndex];
  const displayCardNumber = Math.min(cardIndex + 1, cards.length);

  const handlePickBucket = (bucketId: string) => {
    if (disabled || completed || !currentCard) return;

    if (bucketId === currentCard.bucketId) {
      setWrongFlash(false);
      if (cardIndex + 1 >= cards.length) {
        setCompleted(true);
        onSubmit(`mistakes:${mistakes}`);
      } else {
        setCardIndex((prev) => prev + 1);
      }
    } else {
      setMistakes((prev) => prev + 1);
      setWrongFlash(true);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        setWrongFlash(false);
      }, 450);
    }
  };

  return (
    <div className="space-y-4">
      <div className="wb-row-box flex items-center justify-between px-3.5 py-2.5 border-2 border-[#1c1008]">
        <span className="text-xs font-extrabold text-[var(--wb-accent,#f6b447)]">
          Thẻ {displayCardNumber} / {cards.length}
        </span>
        <span className="text-xs font-black text-[var(--wb-mut,#d6bfa3)]">
          Lỗi: {mistakes}
        </span>
      </div>

      {currentCard && (
        <div
          className={[
            'wb-row-box mx-auto flex max-w-xs flex-col items-center gap-2.5 p-5 text-center border-2 border-[#1c1008]',
            wrongFlash ? 'wb-wrong-shake border-[#f87171]' : '',
          ]
            .filter(Boolean)
            .join(' ')}
        >
          {(currentCard.imageUrl || currentCard.emoji) && (
            <RoundMedia
              imageUrl={currentCard.imageUrl}
              emoji={currentCard.emoji}
              alt={currentCard.label}
              className="h-20 w-20"
              emojiClassName="text-5xl"
            />
          )}
          <p className="text-lg font-black text-[var(--wb-ink,#fff3de)]">
            {currentCard.label}
          </p>
          {wrongFlash && (
            <p className="text-xs font-bold text-[#fca5a5]">
              Chưa đúng nhóm, thử rổ kia nhé!
            </p>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        {buckets.map((bucket, idx) => (
          <button
            key={bucket.id}
            type="button"
            data-testid={`wb-bucket-${idx}`}
            disabled={disabled || completed}
            onClick={() => handlePickBucket(bucket.id)}
            className="wb-btn wb-btn-cta flex flex-col items-center justify-center gap-1 px-4 py-4 text-center disabled:opacity-50"
          >
            <span className="text-xs font-extrabold uppercase tracking-wider opacity-75">
              Rổ {idx + 1}
            </span>
            <span className="text-base font-black">{bucket.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  6. OddOneOutRound — Tìm Món Khác Nhóm                                     */
/* -------------------------------------------------------------------------- */

export function OddOneOutRound({
  groupLabel,
  options,
  disabled = false,
  onSubmit,
}: OddOneOutRoundProps) {
  return (
    <div className="space-y-4">
      <div className="wb-row-box p-3.5 text-center border-2 border-[#1c1008]">
        <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--wb-mut,#d6bfa3)]">
          Tìm 1 món khác nhóm
        </p>
        <p className="mt-1 text-base font-black text-[var(--wb-ink,#fff3de)]">
          Nhóm chính: <span className="text-[var(--wb-accent,#f6b447)]">{groupLabel}</span>
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {options.map((opt) => (
          <button
            key={opt.id}
            type="button"
            data-testid={`wb-odd-${opt.id}`}
            disabled={disabled}
            onClick={() => onSubmit(opt.id)}
            className="wb-btn flex flex-col items-center justify-center gap-2 p-4 text-center disabled:opacity-50"
          >
            {(opt.imageUrl || opt.emoji) && (
              <RoundMedia
                imageUrl={opt.imageUrl}
                emoji={opt.emoji}
                alt={opt.label}
                className="h-16 w-16"
                emojiClassName="text-4xl"
              />
            )}
            <span className="text-sm font-black text-[var(--wb-ink,#fff3de)]">
              {opt.label}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  7. AnagramRound — Xếp Chữ Thành Từ                                        */
/* -------------------------------------------------------------------------- */

export function AnagramRound({
  meaning,
  emoji,
  imageUrl,
  letters,
  disabled = false,
  onSubmit,
}: AnagramRoundProps) {
  const [pickedIndices, setPickedIndices] = useState<number[]>([]);

  const assembledWord = pickedIndices.map((idx) => letters[idx] ?? '').join('');

  const handlePickTile = (tileIdx: number) => {
    if (disabled || pickedIndices.includes(tileIdx)) return;
    setPickedIndices((prev) => [...prev, tileIdx]);
  };

  const handleReturnSlot = (slotPos: number) => {
    if (disabled) return;
    setPickedIndices((prev) => prev.filter((_, idx) => idx !== slotPos));
  };

  const handleClear = () => {
    if (disabled) return;
    setPickedIndices([]);
  };

  const handleSubmit = () => {
    if (disabled || pickedIndices.length === 0) return;
    onSubmit(assembledWord);
  };

  return (
    <div className="space-y-4">
      <div className="wb-row-box p-4 text-center border-2 border-[#1c1008]">
        <div className="flex flex-col items-center gap-2">
          {(imageUrl || emoji) && (
            <RoundMedia
              imageUrl={imageUrl}
              emoji={emoji}
              alt={meaning}
              className="h-16 w-16"
              emojiClassName="text-4xl"
            />
          )}
          <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--wb-mut,#d6bfa3)]">
            Xếp chữ theo nghĩa
          </p>
          <p className="text-lg font-black text-[var(--wb-ink,#fff3de)]">
            {meaning}
          </p>
        </div>

        <div
          className="mt-4 flex flex-wrap items-center justify-center gap-2"
          aria-label="Khay chữ đã chọn"
        >
          {letters.map((_, slotIdx) => {
            const tileIdx = pickedIndices[slotIdx];
            const hasChar = tileIdx !== undefined;
            const char = hasChar ? letters[tileIdx] : '';

            return (
              <button
                key={`slot-${slotIdx}`}
                type="button"
                data-testid={`wb-anagram-slot-${slotIdx}`}
                disabled={disabled || !hasChar}
                onClick={() => handleReturnSlot(slotIdx)}
                className={
                  hasChar
                    ? 'wb-btn wb-btn-cta flex h-11 w-10 items-center justify-center text-lg font-black uppercase'
                    : 'flex h-11 w-10 items-center justify-center rounded-lg border-2 border-dashed border-[#8b5a3c] bg-[#2a170c]/70 text-lg font-black text-[var(--wb-mut,#d6bfa3)]'
                }
              >
                {hasChar ? char : '·'}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2">
        {letters.map((char, idx) => {
          const used = pickedIndices.includes(idx);
          return (
            <button
              key={`tile-${idx}-${char}`}
              type="button"
              data-testid={`wb-anagram-tile-${idx}`}
              disabled={disabled || used}
              onClick={() => handlePickTile(idx)}
              className={[
                'wb-btn flex h-12 w-11 items-center justify-center text-lg font-black uppercase',
                used ? 'opacity-30' : '',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              {char}
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-center gap-3">
        <button
          type="button"
          disabled={disabled || pickedIndices.length === 0}
          onClick={handleClear}
          className="wb-btn inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-extrabold disabled:opacity-50"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          Xóa chọn
        </button>

        <button
          type="button"
          data-testid="wb-anagram-submit"
          disabled={disabled || pickedIndices.length === 0}
          onClick={handleSubmit}
          className="wb-btn wb-btn-cta px-5 py-2.5 text-sm font-black disabled:opacity-50"
        >
          Gửi đáp án
        </button>
      </div>
    </div>
  );
}
