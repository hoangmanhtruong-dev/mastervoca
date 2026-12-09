'use client';

import React from 'react';
import type { VocabWord } from '@/types/vocab';
import type { StudyModeTab, StudyRating, WordTestResult } from '@/lib/learning/studySession';
import { useLocale } from '@/i18n/LocaleProvider';
import { Drawer } from '@/components/widgets/Drawer';
import { CheckCircle2, Circle, Eye, HelpCircle } from 'lucide-react';

export interface WordListPanelProps {
  words: readonly VocabWord[];
  currentIndex: number;
  mode: StudyModeTab;
  seenIds: ReadonlySet<string>;
  completedWordIds: ReadonlySet<string>;
  results: Record<string, WordTestResult>;
  ratings: Record<string, StudyRating>;
  onSelect: (index: number) => void;
  onClose: () => void;
}

export const WordListPanel: React.FC<WordListPanelProps> = ({
  words,
  currentIndex,
  mode,
  seenIds,
  completedWordIds,
  results,
  ratings,
  onSelect,
  onClose,
}) => {
  const { t, meaning } = useLocale();
  const isTest = mode === 'test';

  const getExploreStatus = (w: VocabWord, idx: number) => {
    if (idx === currentIndex) {
      return { label: t('Đang xem'), tone: 'text-[#2B5CFF] bg-[#2B5CFF]/15' };
    }
    if (completedWordIds.has(w.id)) {
      return { label: t('Đã thuộc'), tone: 'text-ok bg-ok/15' };
    }
    if (seenIds.has(w.id)) {
      return { label: t('Đã xem'), tone: 'text-muted bg-soft' };
    }
    return { label: t('Chưa xem'), tone: 'text-muted/70 bg-transparent' };
  };

  const getTestStatus = (w: VocabWord, idx: number) => {
    const res = results[w.id];
    const rat = ratings[w.id];
    if (res === 'first-try' || res === 'with-hint') {
      return { label: t('Đúng'), tone: 'text-ok bg-ok/15', icon: CheckCircle2 };
    }
    if (res === 'wrong' || rat === 'hard' || rat === 'review') {
      return { label: t('Cần ôn'), tone: 'text-bad bg-bad/15', icon: HelpCircle };
    }
    if (res === 'revealed') {
      return { label: t('Đã xem đáp án'), tone: 'text-sun-ink bg-sun/15', icon: Eye };
    }
    if (idx === currentIndex) {
      return { label: t('Đang làm'), tone: 'text-[#2B5CFF] bg-[#2B5CFF]/15', icon: Circle };
    }
    return { label: t('Chưa làm'), tone: 'text-muted bg-soft', icon: Circle };
  };

  return (
    <Drawer
      label={isTest ? t('Danh sách câu hỏi') : t('Danh sách từ')}
      onClose={onClose}
      header={
        <div>
          <h2 className="text-[20px] font-extrabold tracking-tight">
            {isTest ? t('Danh sách câu hỏi') : t('Danh sách từ')}
          </h2>
          <p className="mt-0.5 text-[12px] font-medium text-muted">
            {isTest
              ? t('Ẩn từ và nghĩa trong chế độ Tự kiểm tra để không lộ đáp án')
              : t('{n} từ trong chủ đề này', { n: words.length })}
          </p>
        </div>
      }
    >
      <ul data-testid="study-word-list" className="space-y-1.5">
        {words.map((w, idx) => {
          const isCurrent = idx === currentIndex;
          if (isTest) {
            const st = getTestStatus(w, idx);
            const Icon = st.icon;
            return (
              <li key={w.id}>
                <button
                  type="button"
                  data-testid="study-word-item"
                  aria-current={isCurrent ? 'true' : undefined}
                  onClick={() => {
                    onSelect(idx);
                    onClose();
                  }}
                  className={`flex w-full items-center justify-between gap-3 rounded-[16px] px-3.5 py-3 text-left transition active:scale-[0.99] ${
                    isCurrent
                      ? 'bg-[#2B5CFF]/12 ring-1 ring-[#2B5CFF]/50'
                      : 'hover:bg-soft'
                  }`}
                >
                  <span className="flex items-center gap-2.5 text-[14px] font-bold">
                    <Icon aria-hidden className="h-4 w-4 text-muted" />
                    {t('Câu {n}', { n: idx + 1 })}
                  </span>
                  <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${st.tone}`}>
                    {st.label}
                  </span>
                </button>
              </li>
            );
          }

          const st = getExploreStatus(w, idx);
          return (
            <li key={w.id}>
              <button
                type="button"
                data-testid="study-word-item"
                aria-current={isCurrent ? 'true' : undefined}
                onClick={() => {
                  onSelect(idx);
                  onClose();
                }}
                className={`flex w-full items-center justify-between gap-3 rounded-[16px] px-3.5 py-2.5 text-left transition active:scale-[0.99] ${
                  isCurrent
                    ? 'bg-[#2B5CFF]/12 ring-1 ring-[#2B5CFF]/50'
                    : 'hover:bg-soft'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2">
                    <span className="text-[11px] font-semibold tabular-nums text-muted">
                      {idx + 1}.
                    </span>
                    <span className="truncate text-[14px] font-bold text-ink">{w.word}</span>
                  </div>
                  <p className="mt-0.5 truncate pl-5 text-[12px] text-muted">{meaning(w)}</p>
                </div>
                <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${st.tone}`}>
                  {st.label}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </Drawer>
  );
};
