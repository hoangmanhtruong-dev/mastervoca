'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Check, Lightbulb, Swords, Volume2, X, Zap } from 'lucide-react';
import type { TowerBossPrompt } from '@/lib/games/survivalTower';

export interface TowerBossStageProps {
  wave: number;
  biomeName: string;
  prompts: TowerBossPrompt[];
  currentIndex: number;
  shieldsLeft: number;
  maxShields: number;
  ageGroup: 0 | 1 | 2;
  disabled?: boolean;
  hintActive?: boolean;
  onStrike: (correct: boolean) => void;
  onSpeak: (word: string) => void;
}

export function TowerBossStage({
  wave,
  biomeName,
  prompts,
  currentIndex,
  shieldsLeft,
  maxShields,
  ageGroup,
  disabled = false,
  hintActive = false,
  onStrike,
  onSpeak,
}: TowerBossStageProps) {
  const prompt = prompts[currentIndex];
  const [failedImageIds, setFailedImageIds] = useState<Record<string, boolean>>({});
  const [typed, setTyped] = useState('');

  const dimmedChoiceId = useMemo(() => {
    if (!hintActive || !prompt || prompt.promptType !== 'pick-word' || !prompt.choices) {
      return null;
    }
    const wrong = prompt.choices.find((c) => c.id !== prompt.target.id);
    return wrong?.id ?? null;
  }, [hintActive, prompt]);

  const dimmedLetters = useMemo(() => {
    if (!hintActive || !prompt || prompt.promptType !== 'phonics-gap' || !prompt.letterOptions) {
      return new Set<string>();
    }
    const missing = (prompt.missingLetter ?? '').toLowerCase();
    const wrong = prompt.letterOptions.filter((ch) => ch.toLowerCase() !== missing);
    return new Set(wrong.slice(0, Math.min(2, wrong.length)).map((c) => c.toLowerCase()));
  }, [hintActive, prompt]);

  useEffect(() => {
    if (disabled || !prompt) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const idx = Number(e.key) - 1;
      if (prompt.promptType === 'pick-word' && prompt.choices) {
        if (idx >= 0 && idx < prompt.choices.length) {
          const choice = prompt.choices[idx];
          if (!choice || choice.id === dimmedChoiceId) return;
          e.preventDefault();
          onStrike(choice.id === prompt.target.id);
        }
      } else if (prompt.promptType === 'speed-tf') {
        if (e.key === '1') {
          e.preventDefault();
          onStrike(prompt.isMatch === true);
        } else if (e.key === '2') {
          e.preventDefault();
          onStrike(prompt.isMatch === false);
        }
      } else if (prompt.promptType === 'phonics-gap' && prompt.letterOptions) {
        if (idx >= 0 && idx < prompt.letterOptions.length) {
          const opt = prompt.letterOptions[idx];
          if (!opt || dimmedLetters.has(opt.toLowerCase())) return;
          e.preventDefault();
          onStrike(opt.toLowerCase() === (prompt.missingLetter ?? '').toLowerCase());
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dimmedChoiceId, dimmedLetters, disabled, onStrike, prompt]);

  const safeMaxShields = Math.max(1, maxShields);
  const safeShieldsLeft = Math.max(0, Math.min(safeMaxShields, shieldsLeft));

  return (
    <div
      data-testid="tower-boss-stage"
      data-boss-wave={wave}
      className="wb-wood-board space-y-4 rounded-2xl border-[3px] p-4"
      style={{
        borderColor: 'var(--tower-accent, #f59e0b)',
        boxShadow: '0 0 24px rgba(244, 63, 94, 0.25)',
      }}
    >
      {/* Mini-Boss Header + Shield HP Pips */}
      <div className="wb-row-box flex flex-wrap items-center justify-between gap-3 border-[#fb7185]/70 bg-[#2d0f17]/90 px-4 py-3">
        <div>
          <p className="text-sm font-black uppercase tracking-wider text-[#ffd46b] sm:text-base">
            👑 TẦNG MINI-BOSS · Tầng {wave}
          </p>
          <p className="mt-0.5 text-xs font-bold text-[#fecdd3]">
            {biomeName} · Đòn phá khiên {Math.min(currentIndex + 1, prompts.length)}/
            {Math.max(1, prompts.length)}
          </p>
        </div>

        <div
          data-testid="tower-boss-shields"
          aria-label={`Còn ${safeShieldsLeft} trên ${safeMaxShields} khiên Boss`}
          className="flex items-center gap-1.5"
        >
          {Array.from({ length: safeMaxShields }).map((_, idx) => {
            const intact = idx < safeShieldsLeft;
            return (
              <span
                key={idx}
                data-testid={`boss-shield-${idx}`}
                data-intact={intact ? 'true' : 'false'}
                className={`flex h-9 w-9 items-center justify-center rounded-lg border-2 text-lg transition-all ${
                  intact
                    ? 'border-[#ffd46b] bg-[#4a1c1c] shadow-sm'
                    : 'scale-90 border-[#4b5563] bg-[#1f1614] opacity-45'
                }`}
              >
                {intact ? '🛡️' : '💥'}
              </span>
            );
          })}
        </div>
      </div>

      {/* Rapid Strike Prompt Card */}
      {!prompt ? (
        <div className="wb-row-box py-6 text-center text-base font-black text-[#a7f3d0]">
          💥 KHIÊN BOSS ĐÃ VỠ HOÀN TOÀN!
        </div>
      ) : prompt.promptType === 'pick-word' ? (
        <div className="space-y-3.5">
          <div className="wb-row-box flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
            <div className="flex items-center gap-3">
              {prompt.target.imageUrl && !failedImageIds[prompt.target.id] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={prompt.target.imageUrl}
                  alt={prompt.target.vi}
                  onError={() =>
                    setFailedImageIds((prev) => ({ ...prev, [prompt.target.id]: true }))
                  }
                  className="h-14 w-14 rounded-xl border-2 border-[#1c1008] bg-[#2a180d] object-contain p-1"
                />
              ) : (
                <span aria-hidden className="text-4xl">
                  {prompt.target.emoji || '⚔️'}
                </span>
              )}
              <div>
                <p className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-[#fda4af]">
                  <Swords className="h-3.5 w-3.5" />
                  <span>Đòn phá khiên · Chọn từ đúng</span>
                </p>
                <p className="mt-0.5 text-xl font-black text-[#fff3de] sm:text-2xl">
                  {prompt.target.vi}
                </p>
              </div>
            </div>
            <button
              type="button"
              data-testid="boss-speak-btn"
              onClick={() => onSpeak(prompt.target.word)}
              className="wb-btn inline-flex items-center gap-1.5 px-3 py-2 text-xs"
            >
              <Volume2 className="h-4 w-4" />
              <span>Nghe</span>
            </button>
          </div>

          <div
            className={`grid gap-3 ${
              (prompt.choices?.length ?? 0) <= 2 ? 'grid-cols-2' : 'grid-cols-1 sm:grid-cols-3'
            }`}
          >
            {(prompt.choices ?? []).map((choice, idx) => {
              const isDimmed = choice.id === dimmedChoiceId;
              return (
                <button
                  key={choice.id}
                  type="button"
                  data-testid={`boss-choice-${idx}`}
                  data-word={choice.word}
                  disabled={disabled || isDimmed}
                  onClick={() => onStrike(choice.id === prompt.target.id)}
                  className={`wb-btn flex items-center justify-center gap-2 px-4 py-4 text-lg font-black transition-all ${
                    isDimmed
                      ? 'opacity-30 grayscale line-through text-[#9c826b]'
                      : 'text-[#fff3de]'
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

          {ageGroup === 2 && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (disabled || !typed.trim()) return;
                const ok = typed.trim().toLowerCase() === prompt.target.word.trim().toLowerCase();
                setTyped('');
                onStrike(ok);
              }}
              className="flex flex-col gap-2 pt-1 sm:flex-row"
            >
              <input
                type="text"
                autoComplete="off"
                spellCheck={false}
                data-testid="boss-quick-input"
                aria-label="Hoặc gõ nhanh từ tiếng Anh để phá khiên"
                value={typed}
                disabled={disabled}
                onChange={(e) => setTyped(e.target.value)}
                placeholder="Hoặc gõ nhanh từ tiếng Anh rồi Enter..."
                className="flex-1 rounded-xl border-[3px] border-[#1c1008] bg-[#25150b] px-3.5 py-2.5 font-mono text-sm font-bold text-[#fff3de] placeholder-[#9c826b] focus:border-[#ffd46b] focus:outline-none"
              />
              <button
                type="submit"
                disabled={disabled || !typed.trim()}
                className="wb-btn wb-btn-cta inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs disabled:opacity-50"
              >
                <Zap className="h-3.5 w-3.5" />
                <span>Chém khiên</span>
              </button>
            </form>
          )}
        </div>
      ) : prompt.promptType === 'speed-tf' ? (
        <div className="space-y-3.5">
          <div className="wb-row-box flex flex-col items-center justify-center gap-3 px-4 py-4 text-center">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[#fda4af]">
                ⚔️ Đòn Phán Xét · Cặp nghĩa này đúng hay sai?
              </span>
              <button
                type="button"
                data-testid="boss-speak-btn"
                onClick={() => onSpeak(prompt.target.word)}
                className="wb-btn inline-flex items-center gap-1 px-2.5 py-1 text-xs"
              >
                <Volume2 className="h-3.5 w-3.5" />
                <span>Nghe</span>
              </button>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <span className="rounded-xl border-[3px] border-[#1c1008] bg-[#25150b] px-4 py-2 text-2xl font-black text-[#fff3de]">
                {prompt.target.word}
              </span>
              <span aria-hidden className="text-xl font-black text-[#ffd46b]">
                ↔
              </span>
              <span className="rounded-xl border-[3px] border-[#1c1008] bg-[#25150b] px-4 py-2 text-2xl font-black text-[#ffd46b]">
                {prompt.shownVi}
              </span>
            </div>
            {hintActive && (
              <p className="inline-flex items-center gap-1 text-xs font-bold text-[#ffd46b]">
                <Lightbulb className="h-3.5 w-3.5" />
                <span>
                  Gợi ý: {prompt.target.emoji}{' '}
                  {prompt.isMatch ? 'Khớp (ĐÚNG)' : 'Không khớp (SAI)'}
                </span>
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              data-testid="boss-tf-true"
              disabled={disabled}
              onClick={() => onStrike(prompt.isMatch === true)}
              className={`wb-btn flex items-center justify-center gap-2 border-[#34d399] bg-[#064e3b]/85 px-4 py-4 text-lg font-black text-[#a7f3d0] ${
                hintActive && prompt.isMatch ? 'ring-2 ring-[#ffd46b]' : ''
              }`}
            >
              <Check className="h-5 w-5" />
              <span>✅ ĐÚNG [1]</span>
            </button>
            <button
              type="button"
              data-testid="boss-tf-false"
              disabled={disabled}
              onClick={() => onStrike(prompt.isMatch === false)}
              className={`wb-btn flex items-center justify-center gap-2 border-[#fb7185] bg-[#881337]/85 px-4 py-4 text-lg font-black text-[#fecdd3] ${
                hintActive && !prompt.isMatch ? 'ring-2 ring-[#ffd46b]' : ''
              }`}
            >
              <X className="h-5 w-5" />
              <span>❌ SAI [2]</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3.5">
          <div className="wb-row-box flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
            <div className="flex items-center gap-3">
              <span aria-hidden className="text-4xl">
                {prompt.target.emoji || '⚔️'}
              </span>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#fda4af]">
                  ⚔️ Phá Khiên · Điền chữ cái thiếu
                </p>
                <p className="mt-0.5 text-xl font-black text-[#fff3de]">{prompt.target.vi}</p>
              </div>
            </div>
            <button
              type="button"
              data-testid="boss-speak-btn"
              onClick={() => onSpeak(prompt.target.word)}
              className="wb-btn inline-flex items-center gap-1.5 px-3 py-2 text-xs"
            >
              <Volume2 className="h-4 w-4" />
              <span>Nghe</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 py-2">
            {Array.from(prompt.maskedWord ?? '').map((ch, idx) => {
              const isBlank = ch === '_';
              return (
                <div
                  key={`${idx}-${ch}`}
                  className={`flex h-12 w-11 items-center justify-center rounded-lg border-[3px] font-mono text-2xl font-black uppercase ${
                    isBlank
                      ? 'animate-pulse border-[#ffd46b] bg-[#4a1c1c] text-[#ffd46b]'
                      : 'border-[#1c1008] bg-[#25150b] text-[#fff3de]'
                  }`}
                >
                  {isBlank ? '?' : ch}
                </div>
              );
            })}
          </div>

          <div
            className={`grid gap-3 ${
              (prompt.letterOptions?.length ?? 0) === 4 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'
            }`}
          >
            {(prompt.letterOptions ?? []).map((opt, idx) => {
              const isDimmed = dimmedLetters.has(opt.toLowerCase());
              return (
                <button
                  key={`${opt}-${idx}`}
                  type="button"
                  data-testid={`boss-letter-${idx}`}
                  data-letter={opt}
                  disabled={disabled || isDimmed}
                  onClick={() =>
                    onStrike(opt.toLowerCase() === (prompt.missingLetter ?? '').toLowerCase())
                  }
                  className={`wb-btn relative flex flex-col items-center justify-center py-3.5 font-mono text-2xl font-black uppercase transition-all ${
                    isDimmed
                      ? 'opacity-30 grayscale line-through text-[#9c826b]'
                      : 'text-[#fff3de]'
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
      )}
    </div>
  );
}

export default TowerBossStage;
