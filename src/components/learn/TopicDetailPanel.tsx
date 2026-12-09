'use client';

import React, { useState } from 'react';
import dynamic from 'next/dynamic';
import type { Topic, UserStats, VocabWord } from '@/types/vocab';
import { GAMES } from '@/games/registry';
import { topicGameSupport } from '@/lib/games/gameSupport';
import { soundService } from '@/services/soundService';
import { StorageService } from '@/services/storageService';
import { useLocale } from '@/i18n/LocaleProvider';
import { useDialog } from '@/hooks/useDialog';
import { topicProgress, topicStars, type SavedStudySessionInfo } from '@/lib/learning/learn';
import { chapterMetaForTopic } from '@/config/chapters';
import { BAND_COLOR } from '@/config/bandColors';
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
  Printer,
  Puzzle,
  Star,
  Volume2,
  X,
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

const PhonicsStudio = dynamic(
  () => import('@/components/study/PhonicsStudio').then((m) => ({ default: m.PhonicsStudio })),
  { ssr: false }
);
const PrintableDeckModal = dynamic(
  () => import('@/components/study/PrintableDeckModal').then((m) => ({ default: m.PrintableDeckModal })),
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
  /** Kiểu hiển thị: 'responsive' (Bottom Sheet trên mobile + Bento 3D sticky card bên phải trên lg+) hoặc 'drawer' */
  variant?: 'responsive' | 'drawer';
}

/**
 * Panel Chi tiết chủ đề (Playful Bento 3D):
 * - variant='responsive' (mặc định): Mobile < lg là Bottom Sheet có nền mờ & thanh kéo; Desktop lg+ là thẻ Bento 3D sticky cột phải.
 * - variant='drawer': Panel trượt bên phải dùng Drawer truyền thống.
 * - Hiển thị 4 bước học rõ ràng (Lý thuyết & Flashcard, Ghép Câu, Hồi Tưởng Ngược, Chơi Game Chủ Đề) + danh sách từ có phát âm.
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
  variant = 'responsive',
}) => {
  const { t, locale, meaning } = useLocale();
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [audioErrorId, setAudioErrorId] = useState<string | null>(null);
  const [webWord, setWebWord] = useState<VocabWord | null>(null);
  const [showPhonics, setShowPhonics] = useState(false);
  const [showPrint, setShowPrint] = useState(false);
  const [quickMode, setQuickMode] = useState<'sentence' | 'recall' | null>(null);
  const [localStats, setLocalStats] = useState<UserStats>(() => StorageService.getStats());

  const effectiveStats = stats ?? localStats;
  const handleStatsUpdate = (next: UserStats) => {
    setLocalStats(next);
    onStatsUpdate?.(next);
  };
  const webPool = allWords && allWords.length > 0 ? allWords : topic.words;

  const progress = topicProgress(topic, done);
  const stars = topicStars(progress.pct);
  const chapter = chapterMetaForTopic(topic.id, topic.band);
  const bandColor = BAND_COLOR[topic.band];
  const playable = GAMES.filter((g) => g.source === 'topic' && topicGameSupport(g.id, topic.words).ok).length;
  const hasResume = progress.status === 'learning' || Boolean(savedSession && savedSession.seenCount > 0);

  const handleEscapeOrClose = () => {
    if (showPhonics || showPrint) return;
    if (webWord) {
      setWebWord(null);
      return;
    }
    if (quickMode) {
      setQuickMode(null);
      return;
    }
    onClose();
  };

  const responsiveDialogRef = useDialog<HTMLDivElement>(handleEscapeOrClose);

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

  const headerContent = (
    <div className="space-y-2.5">
      <div className="flex items-start gap-3">
        <span
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[18px] border-2 border-b-4"
          style={{
            background: `color-mix(in srgb, ${bandColor} 16%, var(--surface))`,
            borderColor: `color-mix(in srgb, ${bandColor} 45%, var(--line))`,
            color: bandColor,
          }}
        >
          <TopicGlyph topicId={topic.id} iconName={topic.icon} className="h-6 w-6" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-muted">{t(chapter.title)}</p>
          <h2 className="mt-0.5 break-words text-[20px] font-extrabold leading-tight tracking-[-0.02em] text-ink sm:text-[22px]">
            {topic.title}
          </h2>
          {locale === 'vi' && (
            <p className="mt-0.5 break-words text-[13px] font-semibold text-muted">{topic.titleVi}</p>
          )}
        </div>
      </div>

      {/* Hàng 3 sao + thanh tiến độ mềm mại */}
      <div className="flex items-center gap-3">
        <div className="inline-flex items-center gap-0.5" aria-label={`${stars}/3 sao`}>
          {[1, 2, 3].map((n) => (
            <Star
              key={n}
              aria-hidden
              className={`h-4 w-4 ${
                n <= stars
                  ? 'fill-[#FFB800] text-[#E09F00]'
                  : 'fill-transparent text-muted/40'
              }`}
            />
          ))}
        </div>
        <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-soft p-0.5 ring-1 ring-line/70">
          <div
            className="h-full rounded-full transition-[width] duration-300"
            style={{
              width: `${progress.pct}%`,
              background: progress.status === 'done' ? 'var(--ok)' : bandColor,
            }}
          />
        </div>
        <span className="text-[12px] font-extrabold tabular-nums text-ink">{progress.pct}%</span>
      </div>
    </div>
  );

  const stepsContent = locked ? (
    <button
      type="button"
      onClick={act(onLockedClick)}
      className="flex h-12 w-full items-center justify-center gap-2 rounded-[20px] border-2 border-b-4 border-amber-600/80 bg-amber-400 text-[15px] font-extrabold text-zinc-950 transition hover:brightness-105 active:translate-y-[2px] active:border-b-2"
    >
      <Lock aria-hidden className="h-4 w-4" />
      {t('Mở khoá Pro')}
    </button>
  ) : (
    <div className="space-y-2.5">
      <p className="text-[11px] font-extrabold uppercase tracking-wider text-muted">
        4 bước chinh phục chủ đề
      </p>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          data-testid="topic-open-phonics"
          onClick={act(() => setShowPhonics(true))}
          className="inline-flex items-center gap-1.5 rounded-2xl border border-line bg-soft px-3 py-1.5 text-[12px] font-bold text-ink transition hover:brightness-105"
        >
          <Volume2 aria-hidden className="h-3.5 w-3.5" />
          Ghép vần Phonics
        </button>
        <button
          type="button"
          data-testid="topic-open-print"
          onClick={act(() => setShowPrint(true))}
          className="inline-flex items-center gap-1.5 rounded-2xl border border-line bg-soft px-3 py-1.5 text-[12px] font-bold text-ink transition hover:brightness-105"
        >
          <Printer aria-hidden className="h-3.5 w-3.5" />
          In thẻ PDF
        </button>
      </div>

      {/* Bước 1: Lý thuyết & Flashcard */}
      <button
        type="button"
        onClick={act(() => onStartStudy(topic))}
        className="flex w-full items-center gap-3 rounded-[20px] border-2 border-b-4 border-[#1C41C7] bg-[#2B5CFF] px-4 py-3 text-left text-white transition hover:brightness-110 active:translate-y-[2px] active:border-b-2"
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-white/20">
          <BookOpen aria-hidden className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center justify-between gap-1.5 text-[14px] font-extrabold leading-snug">
            <span>① Lý thuyết &amp; Flashcard</span>
            <span className="rounded-full bg-white/20 px-2 py-0.5 text-[11px] font-bold">
              {hasResume ? t('Tiếp tục bài học') : t('Bắt đầu bài học')}
            </span>
          </span>
          <span className="mt-0.5 block text-[12px] font-semibold text-white/85">
            {t('Học & Tự kiểm tra')}
          </span>
        </span>
      </button>

      {/* Bước 2 & 3: Ghép Câu + Hồi Tưởng Ngược (2 cột Bento 3D) */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          data-testid="topic-quick-sentence"
          disabled={topic.words.length === 0}
          onClick={() => setQuickMode('sentence')}
          className="flex flex-col items-start gap-1.5 rounded-[20px] border-2 border-b-4 border-amber-500/50 bg-[color-mix(in_srgb,#FF9F0A_14%,var(--surface))] p-3 text-left text-ink transition hover:brightness-105 active:translate-y-[2px] active:border-b-2 disabled:opacity-50"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-[12px] bg-[#FF9F0A] text-white">
            <Puzzle aria-hidden className="h-4 w-4" />
          </span>
          <span className="text-[13px] font-extrabold leading-tight">② Ghép Câu</span>
          <span className="text-[11px] font-semibold leading-snug text-muted">
            Xếp từ thành câu
          </span>
        </button>

        <button
          type="button"
          data-testid="topic-quick-recall"
          disabled={topic.words.length === 0}
          onClick={() => setQuickMode('recall')}
          className="flex flex-col items-start gap-1.5 rounded-[20px] border-2 border-b-4 border-violet-500/50 bg-[color-mix(in_srgb,#8E4FD8_14%,var(--surface))] p-3 text-left text-ink transition hover:brightness-105 active:translate-y-[2px] active:border-b-2 disabled:opacity-50"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-[12px] bg-[#8E4FD8] text-white">
            <Brain aria-hidden className="h-4 w-4" />
          </span>
          <span className="text-[13px] font-extrabold leading-tight">③ Hồi Tưởng Ngược</span>
          <span className="text-[11px] font-semibold leading-snug text-muted">
            Nhìn nghĩa gõ từ
          </span>
        </button>
      </div>

      {/* Bước 4: Chơi Game Chủ Đề */}
      <button
        type="button"
        onClick={act(() => onPractice(topic))}
        className="flex w-full items-center gap-3 rounded-[20px] border-2 border-b-4 border-emerald-600/60 bg-[color-mix(in_srgb,var(--ok)_16%,var(--surface))] px-4 py-3 text-left text-ink transition hover:brightness-105 active:translate-y-[2px] active:border-b-2"
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-[var(--ok)] text-white">
          <Crosshair aria-hidden className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[14px] font-extrabold leading-snug text-ink">
            ④ Chơi Game Chủ Đề
          </span>
          <span className="mt-0.5 block text-[12px] font-semibold text-muted">
            {t('Luyện phản xạ (Trò chơi)')} · {playable}
          </span>
        </span>
      </button>
    </div>
  );

  const bodyContent = (
    <>
      {locale === 'vi' && topic.description?.trim() && (
        <p className="text-[13px] font-medium leading-relaxed text-muted">{topic.description}</p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2 text-[12px]">
        <span className="rounded-full bg-soft px-3 py-1 font-extrabold tabular-nums text-ink" data-testid="inspector-progress">
          {t('Đã thuộc {n}/{m} từ', { n: progress.done, m: progress.total })}
        </span>
        {savedSession && savedSession.seenCount > 0 && progress.status !== 'done' && (
          <span className="rounded-full bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] px-2.5 py-1 font-bold text-accent tabular-nums">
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

      {/* 4 bước học nổi bật ngay đầu nội dung khi dùng responsive card */}
      {variant === 'responsive' && <div className="mt-4">{stepsContent}</div>}

      <div className="mt-5 flex items-center justify-between">
        <p className="text-[11px] font-extrabold uppercase tracking-wider text-muted">
          {t('Từ vựng của chủ đề')}
        </p>
        <span className="text-[11px] font-bold tabular-nums text-muted">
          {topic.words.length}
        </span>
      </div>

      <ul className="mt-2.5 space-y-2 pb-2" aria-label={t('Từ vựng của chủ đề')}>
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
              className={`rounded-[18px] border-2 p-3 transition ${
                known
                  ? 'border-[color-mix(in_srgb,var(--ok)_35%,var(--line))] bg-[color-mix(in_srgb,var(--ok)_12%,var(--surface))]'
                  : 'border-line/80 bg-soft/70'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <button
                  type="button"
                  onClick={() => handleSpeak(w)}
                  aria-label={t('Nghe phát âm {w}', { w: w.word })}
                  className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-b-[3px] transition active:translate-y-[1px] active:border-b-2 ${
                    isSpeaking
                      ? 'border-[#1C41C7] bg-[#2B5CFF] text-white'
                      : 'border-line bg-surface text-ink hover:brightness-105'
                  }`}
                >
                  <Volume2 aria-hidden className="h-4 w-4" />
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <p className="break-words text-[15px] font-extrabold leading-snug text-ink">{w.word}</p>
                    {w.ipa && <span className="text-[12px] font-medium text-muted">{w.ipa}</span>}
                    {w.partOfSpeech && (
                      <span className="text-[11px] font-semibold text-muted">
                        ({POS_LABEL[w.partOfSpeech] ?? w.partOfSpeech})
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 break-words text-[13px] font-semibold leading-snug text-[var(--meaning)]">
                    {meaning(w)}
                  </p>
                  {(known || srsEntry) && (
                    <div className="mt-1.5">
                      <MemoryStrengthBar srsEntry={srsEntry} compact />
                    </div>
                  )}
                  {hasAudioErr && (
                    <p role="alert" className="mt-1 inline-flex items-center gap-1 text-[12px] font-semibold text-amber-500">
                      <AlertCircle aria-hidden className="h-3.5 w-3.5 shrink-0" />
                      <span>{t('Chưa phát được âm thanh')}</span>
                      <button
                        type="button"
                        onClick={() => handleSpeak(w)}
                        className="ml-1 underline hover:opacity-80"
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
                      className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-line bg-surface text-muted transition hover:text-accent active:scale-95"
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
    </>
  );

  return (
    <>
      {variant === 'drawer' ? (
        <Drawer
          label={t('Chi tiết chủ đề')}
          onClose={onClose}
          header={headerContent}
          footer={stepsContent}
        >
          {bodyContent}
        </Drawer>
      ) : (
        <div className="fixed inset-0 z-[45] flex flex-col justify-end lg:static lg:inset-auto lg:z-auto lg:block">
          {/* Nền mờ chỉ hiện trên mobile (< lg) */}
          <div
            aria-hidden
            onClick={onClose}
            className="fixed inset-0 bg-black/55 backdrop-blur-sm lg:hidden"
          />

          {/* Mobile: Bottom Sheet có thanh kéo | Desktop lg+: Thẻ Bento 3D sticky cột phải */}
          <div
            ref={responsiveDialogRef}
            role="dialog"
            aria-label={t('Chi tiết chủ đề')}
            tabIndex={-1}
            className="relative z-10 flex max-h-[88vh] w-full flex-col overflow-hidden rounded-t-[32px] border-2 border-b-0 border-line bg-surface text-ink shadow-2xl outline-none lg:sticky lg:top-[132px] lg:max-h-[calc(100vh-148px)] lg:rounded-[28px] lg:border-b-4 lg:shadow-md"
          >
            {/* Thanh kéo Bottom Sheet trên mobile */}
            <div aria-hidden className="mx-auto mt-2.5 h-1.5 w-12 shrink-0 rounded-full bg-line lg:hidden" />

            <div className="flex items-start justify-between gap-3 border-b border-line/70 px-5 pb-3.5 pt-4">
              <div className="min-w-0 flex-1">{headerContent}</div>
              <button
                type="button"
                onClick={onClose}
                aria-label={t('Đóng')}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-b-[3px] border-line bg-soft text-ink transition hover:brightness-105 active:translate-y-[1px] active:border-b-2"
              >
                <X aria-hidden className="h-5 w-5" />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5 pt-4">
              {bodyContent}
            </div>
          </div>
        </div>
      )}

      {webWord && (
        <WordWebModal
          word={webWord}
          allWords={webPool}
          onClose={() => setWebWord(null)}
        />
      )}

      {showPhonics && <PhonicsStudio onClose={() => setShowPhonics(false)} />}
      {showPrint && <PrintableDeckModal topic={topic} onClose={() => setShowPrint(false)} />}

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
