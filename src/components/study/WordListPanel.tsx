'use client';

import React from 'react';
import type { VocabWord } from '@/types/vocab';
import type { StudyModeTab, StudyRating, WordTestResult } from '@/lib/learning/studySession';
import { useLocale } from '@/i18n/LocaleProvider';
import { Drawer } from '@/components/widgets/Drawer';
import { VocabSvgArt } from '@/components/study/VocabSvgArt';
import { KIDS_IMAGES } from '@/data/kidsImages';
import { getWordEnrichmentSync } from '@/lib/learning/vocabLoader';
import { soundService } from '@/services/soundService';
import { CheckCircle2, Circle, Eye, HelpCircle, Star, Volume2 } from 'lucide-react';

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
      return { label: t('Đang xem'), tone: 'text-[#2B5CFF] bg-[#2B5CFF]/15 ring-1 ring-[#2B5CFF]/25', starred: completedWordIds.has(w.id) };
    }
    if (completedWordIds.has(w.id)) {
      return { label: t('Đã thuộc'), tone: 'text-ok bg-ok/15 ring-1 ring-ok/25', starred: true };
    }
    if (seenIds.has(w.id)) {
      return { label: t('Đã xem'), tone: 'text-muted bg-soft', starred: false };
    }
    return { label: t('Chưa xem'), tone: 'text-muted/75 bg-soft/50', starred: false };
  };

  const getTestStatus = (w: VocabWord, idx: number) => {
    const res = results[w.id];
    const rat = ratings[w.id];
    if (res === 'first-try' || res === 'with-hint') {
      return { label: t('Đúng'), tone: 'text-ok bg-ok/15 ring-1 ring-ok/25', icon: CheckCircle2 };
    }
    if (res === 'wrong' || rat === 'hard' || rat === 'review') {
      return { label: t('Cần ôn'), tone: 'text-bad bg-bad/15 ring-1 ring-bad/25', icon: HelpCircle };
    }
    if (res === 'revealed') {
      return { label: t('Đã xem đáp án'), tone: 'text-sun-ink bg-sun/15 ring-1 ring-sun/30', icon: Eye };
    }
    if (idx === currentIndex) {
      return { label: t('Đang làm'), tone: 'text-[#2B5CFF] bg-[#2B5CFF]/15 ring-1 ring-[#2B5CFF]/25', icon: Circle };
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
      <ul data-testid="study-word-list" className="space-y-2.5">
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
                  className={`fc-bento-3d-btn flex w-full items-center justify-between gap-3 rounded-[18px] border-2 border-b-4 px-3.5 py-3 text-left transition ${
                    isCurrent
                      ? 'border-[#2B5CFF]/55 border-b-[#2B5CFF] bg-[#2B5CFF]/10'
                      : 'border-line bg-surface hover:border-[#2B5CFF]/35'
                  }`}
                >
                  <span className="flex items-center gap-2.5 text-[14px] font-extrabold text-ink">
                    <Icon aria-hidden className={`h-4 w-4 ${isCurrent ? 'text-[#2B5CFF]' : 'text-muted'}`} />
                    {t('Câu {n}', { n: idx + 1 })}
                  </span>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${st.tone}`}>
                    {st.label}
                  </span>
                </button>
              </li>
            );
          }

          const st = getExploreStatus(w, idx);
          const enriched = getWordEnrichmentSync(w.id);
          const artImage = KIDS_IMAGES[w.word.toLowerCase()] ?? enriched?.visualCue?.imageUrl;
          const artEmoji = enriched?.visualCue?.emoji ?? '✨';

          return (
            <li
              key={w.id}
              className={`flex items-center gap-2 rounded-[20px] border-2 border-b-4 p-2 transition ${
                isCurrent
                  ? 'border-[#2B5CFF]/60 border-b-[#2B5CFF] bg-[#2B5CFF]/10'
                  : 'border-line bg-surface hover:border-[#2B5CFF]/35'
              }`}
            >
              <button
                type="button"
                data-testid="study-word-item"
                aria-current={isCurrent ? 'true' : undefined}
                onClick={() => {
                  onSelect(idx);
                  onClose();
                }}
                className="flex min-w-0 flex-1 items-center gap-3 rounded-[14px] px-1 py-0.5 text-left transition active:scale-[0.99]"
              >
                <VocabSvgArt
                  emoji={artEmoji}
                  imageUrl={artImage}
                  alt={w.word}
                  palette={enriched?.visualCue?.palette ?? 'sky'}
                  topicId={w.topicId}
                  topicName={w.topicName}
                  size="sm"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-[11px] font-bold tabular-nums text-muted">
                      {idx + 1}.
                    </span>
                    <span className="truncate text-[15px] font-extrabold text-ink">{w.word}</span>
                  </div>
                  <p className="mt-0.5 truncate text-[12px] font-medium text-muted">{meaning(w)}</p>
                  <div className="mt-1.5 flex items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${st.tone}`}
                    >
                      {st.starred && <Star aria-hidden className="h-3 w-3 fill-amber-400 text-amber-500" />}
                      {st.label}
                    </span>
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  soundService.speakWord(w.word);
                }}
                aria-label={t('Nghe phát âm của từ')}
                title={t('Nghe phát âm của từ')}
                className="fc-bento-3d-btn flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border-2 border-b-4 border-line bg-soft text-ink transition hover:border-[#2B5CFF]/45 hover:text-[#2B5CFF]"
              >
                <Volume2 aria-hidden className="h-4 w-4" />
              </button>
            </li>
          );
        })}
      </ul>
    </Drawer>
  );
};
