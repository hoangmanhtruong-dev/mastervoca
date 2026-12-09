'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useDialog } from '@/hooks/useDialog';
import { useLocale } from '@/i18n/LocaleProvider';
import { formatInt } from '@/lib/core/format';
import { searchWords } from '@/lib/core/search';
import { soundService } from '@/services/soundService';
import { StorageService } from '@/services/storageService';
import type { UserStats, VocabWord } from '@/types/vocab';
import { Bookmark, Search, Volume2, X } from 'lucide-react';

export interface DictionaryPaletteProps {
  /** Toàn bộ từ để tìm */
  words: VocabWord[];
  /** Hồ sơ hiện tại (để biết từ nào đã trong Sổ tay: stats.mistypedWordIds) */
  stats: UserStats;
  onStatsUpdate: (stats: UserStats) => void;
  onClose: () => void;
  /** Từ điền sẵn vào ô tìm (ví dụ từ clipboard khi bấm phím tắt toàn cục) */
  initialQuery?: string;
}

const POS: Record<VocabWord['partOfSpeech'], string> = {
  noun: 'n',
  verb: 'v',
  adjective: 'adj',
  adverb: 'adv',
  phrase: 'phr',
};

export const DictionaryPalette: React.FC<DictionaryPaletteProps> = ({
  words,
  stats,
  onStatsUpdate,
  onClose,
  initialQuery = '',
}) => {
  const dialogRef = useDialog<HTMLDivElement>(onClose);
  const { t, locale, meaning } = useLocale();
  const [query, setQuery] = useState(initialQuery);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [prevQuery, setPrevQuery] = useState(query);
  const listRef = useRef<HTMLUListElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // useDialog đưa focus vào khung hộp thoại khi mở; trả focus về ô nhập để gõ được ngay
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Điều chỉnh state khi query đổi (React Compiler compliant: adjust state during render)
  if (prevQuery !== query) {
    setPrevQuery(query);
    setSelectedIndex(0);
  }

  const results = useMemo(() => {
    if (!query.trim()) return [];
    return searchWords(words, query, 20);
  }, [words, query]);

  const clampedIndex = results.length > 0 ? Math.min(selectedIndex, results.length - 1) : 0;

  useEffect(() => {
    if (!listRef.current) return;
    const activeEl = listRef.current.querySelector<HTMLElement>('[data-active="true"]');
    activeEl?.scrollIntoView?.({ block: 'nearest' });
  }, [clampedIndex]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      if (results.length > 0) {
        e.preventDefault();
        setSelectedIndex((prev) => Math.min(prev + 1, results.length - 1));
      }
    } else if (e.key === 'ArrowUp') {
      if (results.length > 0) {
        e.preventDefault();
        setSelectedIndex((prev) => Math.max(0, prev - 1));
      }
    } else if (e.key === 'Enter') {
      const isButton = (e.target as HTMLElement)?.tagName === 'BUTTON';
      if (!isButton && results.length > 0 && results[clampedIndex]) {
        e.preventDefault();
        soundService.speakWord(results[clampedIndex].word);
      }
    }
  };

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={t('Tra từ nhanh')}
      tabIndex={-1}
      onKeyDown={handleKeyDown}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 p-4 pt-[12vh] backdrop-blur-sm outline-none"
    >
      <div
        className="flex w-full max-w-xl flex-col overflow-hidden rounded-[28px] bg-bg text-ink shadow-2xl ring-1 ring-black/5 dark:ring-white/10"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative flex items-center border-b border-soft px-5 py-4">
          <Search className="h-5 w-5 shrink-0 text-muted" aria-hidden />
          <input
            type="text"
            ref={inputRef}
            data-testid="dict-input"
            aria-label={t('Tra từ')}
            placeholder={t('Gõ từ tiếng Anh hoặc nghĩa tiếng Việt...')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="ml-3 w-full bg-transparent text-[16px] font-semibold text-ink placeholder:text-muted/60 outline-none"
          />
          {query.length > 0 && (
            <button
              type="button"
              data-testid="dict-clear"
              aria-label={locale === 'en' ? 'Clear search' : 'Xoá từ khoá'}
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              className="ml-2 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-soft text-muted transition hover:text-ink active:scale-95"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          )}
        </div>

        {!query.trim() ? (
          <p className="px-6 py-8 text-center text-[14px] font-semibold text-muted">
            {t('Gõ để tìm trong {n} từ.', { n: formatInt(words.length, locale) })}
          </p>
        ) : results.length === 0 ? (
          <div role="status" className="flex flex-col items-center gap-3 px-6 py-8 text-center">
            <p className="text-[14px] font-semibold text-muted">
              {t('Không tìm thấy từ nào.')}
            </p>
            <button
              type="button"
              data-testid="dict-empty-clear"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-surface px-4 text-[13px] font-bold text-ink transition hover:bg-soft active:scale-95"
            >
              <X className="h-3.5 w-3.5" aria-hidden />
              {locale === 'en' ? 'Clear keyword' : 'Xoá từ khoá'}
            </button>
          </div>
        ) : (
          <ul
            ref={listRef}
            role="listbox"
            className="max-h-[55vh] overflow-y-auto p-2"
          >
            {results.map((word, i) => {
              const isSelected = i === clampedIndex;
              const isSaved = stats.mistypedWordIds.includes(word.id);
              const posLabel = POS[word.partOfSpeech] ?? word.partOfSpeech;

              return (
                <li
                  key={word.id}
                  data-testid="dict-result"
                  role="option"
                  aria-selected={isSelected}
                  data-active={isSelected ? 'true' : undefined}
                  onClick={() => setSelectedIndex(i)}
                  className={`group flex items-center justify-between gap-3 rounded-[20px] p-3.5 transition cursor-pointer ${
                    isSelected
                      ? 'bg-soft ring-2 ring-inset ring-[var(--accent)]'
                      : 'hover:bg-soft/60'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2.5">
                      <span className="text-[17px] font-bold tracking-tight text-ink">
                        {word.word}
                      </span>
                      {word.ipa && (
                        <span className="text-[13px] font-medium text-muted">
                          {word.ipa}
                        </span>
                      )}
                      <span className="rounded-full bg-soft px-2 py-0.5 text-[11px] font-bold text-muted">
                        {posLabel}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-[14px] font-semibold text-[var(--meaning)]">
                      {meaning(word)}
                    </p>
                    {word.example && (
                      <p className="mt-0.5 truncate text-[12px] font-medium text-muted/70">
                        {word.example}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      aria-label={t('Nghe phát âm {w}', { w: word.word })}
                      onClick={(e) => {
                        e.stopPropagation();
                        soundService.speakWord(word.word);
                      }}
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-soft text-ink transition hover:brightness-110 active:scale-95"
                    >
                      <Volume2 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      aria-pressed={isSaved}
                      aria-label={
                        isSaved
                          ? t('Bỏ khỏi Sổ tay từ khó')
                          : t('Lưu vào Sổ tay từ khó')
                      }
                      onClick={(e) => {
                        e.stopPropagation();
                        const nextStats = isSaved
                          ? StorageService.removeMistypedWord(word.id)
                          : StorageService.addMistypedWord(word.id);
                        onStatsUpdate(nextStats);
                      }}
                      className={`flex h-9 w-9 items-center justify-center rounded-full bg-soft transition hover:brightness-110 active:scale-95 ${
                        isSaved ? 'text-accent' : 'text-ink'
                      }`}
                    >
                      <Bookmark
                        className={`h-4 w-4 ${isSaved ? 'fill-current' : ''}`}
                      />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
};
