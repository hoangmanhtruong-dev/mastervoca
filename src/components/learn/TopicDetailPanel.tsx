'use client';

import React, { useState } from 'react';
import dynamic from 'next/dynamic';
import type { Topic, UserStats, VocabWord } from '@/types/vocab';
import { GAMES } from '@/games/registry';
import { topicGameSupport } from '@/lib/games/gameSupport';
import { soundService } from '@/services/soundService';
import { StorageService } from '@/services/storageService';
import { useLocale } from '@/i18n/LocaleProvider';
import { topicProgress, type SavedStudySessionInfo } from '@/lib/learning/learn';
import { chapterMetaForTopic } from '@/config/chapters';
import { TopicGlyph } from '@/components/learn/topicIcons';
import { Drawer } from '@/components/widgets/Drawer';
import { MemoryStrengthBar } from '@/components/study/MemoryStrengthBar';
import {
  AlertCircle,
  Bookmark,
  BookOpen,
  Brain,
  Check,
  Crosshair,
  Gamepad2,
  Lock,
  Network,
  Puzzle,
  Volume2,
} from 'lucide-react';

const WordWebModal = dynamic(
  () => import('@/components/study/WordWebModal').then((m) => ({ default: m.WordWebModal })),
  { ssr: false }
);
const SentenceBuilder = dynamic(
  () => import('@/components/study/SentenceBuilder').then((m) => ({ default: m.SentenceBuilder })),
  { ssr: false }
);
const ReverseRecallArena = dynamic(
  () => import('@/components/study/ReverseRecallArena').then((m) => ({ default: m.ReverseRecallArena })),
  { ssr: false }
);

const POS_LABEL: Record<VocabWord['partOfSpeech'], string> = {
  noun: 'n',
  verb: 'v',
  adjective: 'adj',
  adverb: 'adv',
  phrase: 'phr',
};

export interface TopicDetailPanelProps {
  topic: Topic;
  done: ReadonlySet<string>;
  savedWordIds?: ReadonlySet<string>;
  locked: boolean;
  savedSession?: SavedStudySessionInfo;
  onClose: () => void;
  onStartStudy: (topic: Topic) => void;
  onPractice: (topic: Topic) => void;
  onLockedClick: () => void;
  /** Toàn bộ từ vựng để tra cứu chéo trong Word Web (mặc định dùng topic.words) */
  allWords?: VocabWord[];
  /** Dữ liệu SRS/thống kê (tùy chọn, fallback StorageService.getStats()) */
  stats?: UserStats;
  onStatsUpdate?: (stats: UserStats) => void;
}

/**
 * Panel Chi tiết chủ đề dùng chung (Lộ trình, Thư viện chủ đề, Home):
 * - Desktop: panel trượt bên phải 480px (Drawer), mobile: toàn chiều rộng.
 * - Esc / nền mờ / nút Đóng đều trả focus về đúng phần tử đã mở (qua useDialog trong Drawer).
 * - Danh sách từ xem trước có phát âm + xử lý lỗi tại chỗ, footer cố định 2 chế độ học rõ ràng.
 */
export const TopicDetailPanel: React.FC<TopicDetailPanelProps> = ({
  topic,
  done,
  savedWordIds,
  locked,
  savedSession,
  onClose,
  onStartStudy,
  onPractice,
  onLockedClick,
  allWords,
  stats,
  onStatsUpdate,
}) => {
  const { t, locale, meaning } = useLocale();
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [audioErrorId, setAudioErrorId] = useState<string | null>(null);
  const [webWord, setWebWord] = useState<VocabWord | null>(null);
  const [quickMode, setQuickMode] = useState<'sentence' | 'recall' | null>(null);
  const [localStats, setLocalStats] = useState<UserStats>(() => StorageService.getStats());

  const effectiveStats = stats ?? localStats;
  const handleStatsUpdate = (next: UserStats) => {
    setLocalStats(next);
    onStatsUpdate?.(next);
  };
  const webPool = allWords && allWords.length > 0 ? allWords : topic.words;

  const progress = topicProgress(topic, done);
  const chapter = chapterMetaForTopic(topic.id, topic.band);
  const playable = GAMES.filter((g) => g.source === 'topic' && topicGameSupport(g.id, topic.words).ok).length;
  const hasResume = progress.status === 'learning' || Boolean(savedSession && savedSession.seenCount > 0);

  const handleSpeak = (word: VocabWord) => {
    setAudioErrorId(null);
    setSpeakingId(word.id);
    try {
      soundService.speakWord(word.word);
      window.setTimeout(() => {
        setSpeakingId((curr) => (curr === word.id ? null : curr));
      }, 900);
    } catch {
      setSpeakingId(null);
      setAudioErrorId(word.id);
    }
  };

  const act = (fn: () => void) => () => {
    onClose();
    fn();
  };

  return (
    <>
    <Drawer
      label={t('Chi tiết chủ đề')}
      onClose={onClose}
      header={
        <div className="space-y-3">
          <div className="flex items-start gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[18px] bg-soft text-ink">
              <TopicGlyph topicId={topic.id} iconName={topic.icon} className="h-6 w-6" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted">{t(chapter.title)}</p>
              <h2 className="mt-0.5 break-words text-[22px] font-extrabold leading-tight tracking-[-0.02em] text-ink">
                {topic.title}
              </h2>
              {locale === 'vi' && (
                <p className="mt-0.5 break-words text-[14px] font-medium text-muted">{topic.titleVi}</p>
              )}
            </div>
          </div>

          {!locked && topic.words.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="topic-quick-sentence"
                onClick={() => setQuickMode('sentence')}
                className="inline-flex h-8 items-center gap-1.5 rounded-full bg-soft px-3 text-[12px] font-bold text-ink transition hover:brightness-110 active:scale-95"
              >
                <Puzzle aria-hidden className="h-3.5 w-3.5 text-accent" />
                {t('Ghép câu')}
              </button>
              <button
                type="button"
                data-testid="topic-quick-recall"
                onClick={() => setQuickMode('recall')}
                className="inline-flex h-8 items-center gap-1.5 rounded-full bg-soft px-3 text-[12px] font-bold text-ink transition hover:brightness-110 active:scale-95"
              >
                <Brain aria-hidden className="h-3.5 w-3.5 text-accent" />
                {t('Truy hồi ngược')}
              </button>
            </div>
          )}
        </div>
      }
      footer={
        locked ? (
          <button
            type="button"
            onClick={act(onLockedClick)}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[var(--pill-on-bg)] text-[15px] font-bold text-[var(--pill-on-fg)] transition active:scale-95"
          >
            <Lock aria-hidden className="h-4 w-4" />
            {t('Mở khoá Pro')}
          </button>
        ) : (
          <div className="grid gap-2.5">
            <button
              type="button"
              onClick={act(() => onStartStudy(topic))}
              className="flex w-full items-center gap-3 rounded-[20px] bg-[#2B5CFF] px-4 py-3 text-left text-white transition hover:brightness-110 active:scale-[0.99]"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15">
                <BookOpen aria-hidden className="h-4 w-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2 text-[15px] font-bold leading-snug">
                  <span>{t('Học & Tự kiểm tra')}</span>
                  <span className="rounded-full bg-white/20 px-2 py-0.5 text-[11px] font-semibold">
                    {hasResume ? t('Tiếp tục bài học') : t('Bắt đầu bài học')}
                  </span>
                </span>
                <span className="mt-0.5 block text-[12px] font-medium text-white/80">
                  {t('Khám phá từ, nghe phát âm và tự kiểm tra ngay')}
                </span>
              </span>
            </button>

            <button
              type="button"
              onClick={act(() => onPractice(topic))}
              className="flex w-full items-center gap-3 rounded-[20px] bg-soft px-4 py-3 text-left text-ink transition hover:brightness-110 active:scale-[0.99]"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface">
                <Crosshair aria-hidden className="h-4 w-4 text-accent" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-bold leading-snug">{t('Luyện phản xạ (Trò chơi)')}</span>
                <span className="mt-0.5 block text-[12px] font-medium text-muted">
                  {t('Ôn tốc độ với {n} trò chơi tương thích', { n: playable })}
                </span>
              </span>
            </button>
          </div>
        )
      }
    >
      {locale === 'vi' && topic.description?.trim() && (
        <p className="text-[14px] font-medium leading-relaxed text-muted">{topic.description}</p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2 text-[13px]">
        <span className="font-bold tabular-nums text-ink" data-testid="inspector-progress">
          {t('Đã thuộc {n}/{m} từ', { n: progress.done, m: progress.total })}
        </span>
        {savedSession && savedSession.seenCount > 0 && progress.status !== 'done' && (
          <span className="rounded-full bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] px-2.5 py-0.5 text-[12px] font-semibold text-accent tabular-nums">
            {t('Đã xem {n}/{m} thẻ', { n: Math.min(savedSession.seenCount, progress.total), m: progress.total })}
          </span>
        )}
        <span
          data-testid="playable-badge"
          className="inline-flex items-center gap-1.5 rounded-full bg-soft px-3 py-1 font-semibold text-muted"
        >
          <Gamepad2 aria-hidden className="h-3.5 w-3.5" />
          {t('{n} chế độ luyện tập khả dụng', { n: playable })}
        </span>
      </div>

      <ul className="mt-5 space-y-2 pb-2" aria-label={t('Từ vựng của chủ đề')}>
        {topic.words.map((w) => {
          const known = done.has(w.id);
          const inNotebook = Boolean(savedWordIds?.has(w.id));
          const isSpeaking = speakingId === w.id;
          const hasAudioErr = audioErrorId === w.id;
          const srsEntry = effectiveStats.srs?.[w.id];
          return (
            <li
              key={w.id}
              data-testid="word-row"
              data-known={known}
              className={`rounded-[20px] p-3 ${
                known ? 'bg-[color-mix(in_srgb,var(--ok)_14%,transparent)]' : 'bg-soft'
              }`}
            >
              <div className="flex items-start gap-3">
                <button
                  type="button"
                  onClick={() => handleSpeak(w)}
                  aria-label={t('Nghe phát âm {w}', { w: w.word })}
                  className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition active:scale-95 ${
                    isSpeaking ? 'bg-[#2B5CFF] text-white' : 'bg-surface text-ink hover:brightness-110'
                  }`}
                >
                  <Volume2 aria-hidden className="h-4 w-4" />
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <p className="break-words text-[15px] font-bold leading-snug text-ink">{w.word}</p>
                    {w.ipa && <span className="text-[12px] font-medium text-muted">{w.ipa}</span>}
                    {w.partOfSpeech && (
                      <span className="text-[11px] font-semibold text-muted">
                        ({POS_LABEL[w.partOfSpeech] ?? w.partOfSpeech})
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 break-words text-[13px] font-medium leading-snug text-[var(--meaning)]">
                    {meaning(w)}
                  </p>
                  {(known || srsEntry) && (
                    <div className="mt-1.5">
                      <MemoryStrengthBar srsEntry={srsEntry} compact />
                    </div>
                  )}
                  {hasAudioErr && (
                    <p role="alert" className="mt-1 inline-flex items-center gap-1 text-[12px] font-medium text-amber-400">
                      <AlertCircle aria-hidden className="h-3.5 w-3.5 shrink-0" />
                      <span>{t('Chưa phát được âm thanh')}</span>
                      <button
                        type="button"
                        onClick={() => handleSpeak(w)}
                        className="ml-1 underline hover:text-amber-300"
                      >
                        {t('Thử lại')}
                      </button>
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      data-testid={`topic-word-web-${w.id}`}
                      onClick={() => setWebWord(w)}
                      aria-label={t('Mạng lưới từ {w}', { w: w.word })}
                      title={t('Mạng lưới từ')}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-surface text-muted transition hover:text-accent active:scale-95"
                    >
                      <Network aria-hidden className="h-3.5 w-3.5" />
                    </button>
                    <span
                      className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                        known
                          ? 'bg-[color-mix(in_srgb,var(--ok)_22%,transparent)] text-ok'
                          : 'bg-surface text-muted'
                      }`}
                    >
                      {known ? (
                        <>
                          <Check aria-hidden className="mr-0.5 inline h-3 w-3" />
                          {t('Đã thuộc')}
                        </>
                      ) : (
                        t('Chưa học')
                      )}
                    </span>
                  </div>
                  {inNotebook && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-surface px-2 py-0.5 text-[10px] font-semibold text-muted">
                      <Bookmark aria-hidden className="h-2.5 w-2.5" />
                      {t('Sổ tay')}
                    </span>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </Drawer>

    {webWord && (
      <WordWebModal
        word={webWord}
        allWords={webPool}
        onClose={() => setWebWord(null)}
      />
    )}

    {quickMode && (
      <div
        role="dialog"
        aria-modal="true"
        aria-label={quickMode === 'sentence' ? t('Ghép câu') : t('Truy hồi ngược')}
        data-testid="topic-quick-practice-modal"
        className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/60 p-3 backdrop-blur-sm sm:p-5"
        onClick={(e) => {
          if (e.target === e.currentTarget) setQuickMode(null);
        }}
      >
        <div className="my-auto w-full max-w-2xl">
          {quickMode === 'sentence' ? (
            <SentenceBuilder
              words={topic.words}
              onClose={() => setQuickMode(null)}
            />
          ) : (
            <ReverseRecallArena
              words={topic.words}
              stats={effectiveStats}
              onStatsUpdate={handleStatsUpdate}
              onClose={() => setQuickMode(null)}
            />
          )}
        </div>
      </div>
    )}
    </>
  );
};
