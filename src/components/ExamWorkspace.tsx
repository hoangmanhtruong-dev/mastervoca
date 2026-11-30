'use client';

import React, { useMemo, useState } from 'react';
import type { Topic, UserStats } from '@/types/vocab';
import { EXAMS, examTopicsOf, type ExamId } from '@/data/exam';
import { FREE_EXAM_TOPICS_PER_EXAM } from '@/config/pricing';
import { StorageService } from '@/services/storageService';
import { DEFAULT_TEST_SIZE, SECONDS_PER_QUESTION, type ExamResult } from '@/lib/examTest';
import { ExamTestModal } from '@/components/ExamTestModal';
import { useLocale } from '@/i18n/LocaleProvider';
import { filterTopics, statusCounts, topicProgress, type StatusFilter } from '@/lib/learn';
import { BAND_COLOR, BAND_LABEL } from '@/config/bandColors';
import { TopicGlyph } from '@/components/topicIcons';
import { Bar, Ring, Widget } from '@/components/widgets/primitives';
import { ClipboardCheck, Lock, Search } from 'lucide-react';

interface ExamWorkspaceProps {
  /** Chủ đề của các bộ luyện thi (không lẫn vào danh sách theo cấp độ) */
  topics: Topic[];
  completedWordIds: string[];
  lockedTopicIds: Set<string>;
  isPro: boolean;
  onStartStudy: (topic: Topic) => void;
  onPractice: (topic: Topic) => void;
  onLockedClick: () => void;
  onUpgrade: () => void;
  /** Cập nhật hồ sơ sau khi nộp bài (từ sai vào Sổ tay, từ đúng lên hộp ôn tập) */
  onStatsUpdate: (stats: UserStats) => void;
}

const EXAM_STYLE: Record<ExamId, { color: string; ink: string }> = {
  toeic: { color: '#2B5CFF', ink: '#fff' },
  ielts: { color: '#FF453A', ink: '#fff' },
  vstep: { color: '#30D158', ink: '#04210F' },
  it: { color: '#5E5CE6', ink: '#fff' },
  email: { color: '#FF9F0A', ink: '#1C1400' },
  finance: { color: '#0A84A6', ink: '#fff' },
};

const chip = (active: boolean) =>
  `h-10 rounded-full px-4 text-[13px] font-semibold tabular-nums transition active:scale-95 ${active ? 'bg-[var(--pill-on-bg)] text-[var(--pill-on-fg)]' : 'bg-surface text-muted hover:text-ink'}`;
const quick = 'h-9 rounded-full bg-soft px-3.5 text-[13px] font-semibold text-ink transition hover:brightness-110 active:scale-95';

/** Trang Luyện thi: 3 bộ từ (TOEIC, IELTS, VSTEP), mỗi bộ một danh sách chủ đề; Free học thử vài chủ đề đầu, còn lại thuộc Pro */
export const ExamWorkspace: React.FC<ExamWorkspaceProps> = ({ topics, completedWordIds, lockedTopicIds, isPro, onStartStudy, onPractice, onLockedClick, onUpgrade, onStatsUpdate }) => {
  const { t, locale } = useLocale();
  const [exam, setExam] = useState<ExamId>('toeic');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [query, setQuery] = useState('');
  const [testing, setTesting] = useState(false);
  const done = useMemo(() => new Set(completedWordIds), [completedWordIds]);

  const stats = EXAMS.map((e) => {
    const list = examTopicsOf(e.id, topics);
    const total = list.reduce((n, tp) => n + tp.words.length, 0);
    const got = list.reduce((n, tp) => n + tp.words.filter((w) => done.has(w.id)).length, 0);
    return { e, total, got, n: list.length, pct: total ? Math.round((got / total) * 100) : 0 };
  });

  const current = examTopicsOf(exam, topics);
  const counts = statusCounts(current, done);
  const visible = filterTopics(current, done, status, query);
  const info = EXAMS.find((e) => e.id === exam)!;
  const lockedInExam = current.filter((tp) => lockedTopicIds.has(tp.id)).length;

  // Đề thử: Free chỉ dùng từ của các chủ đề đang mở; Pro dùng cả bộ và đề dài hơn
  const testTopics = current.filter((tp) => !lockedTopicIds.has(tp.id));
  const testSize = isPro ? DEFAULT_TEST_SIZE + 10 : DEFAULT_TEST_SIZE;
  const testMinutes = Math.round((Math.min(testSize, testTopics.reduce((n, tp) => n + tp.words.length, 0)) * SECONDS_PER_QUESTION) / 60);

  // Nộp bài: từ đúng lên hộp ôn tập (không tính vào mục tiêu ngày), từ sai vào Sổ tay
  const finishTest = (r: ExamResult, _q: unknown, ms: number) => {
    for (const id of r.rightIds) StorageService.recordWordSuccess(id, 0, { countDaily: false });
    for (const id of r.wrongIds) StorageService.recordWordError(id);
    StorageService.recordSession({ keys: r.total, correct: r.correct, ms });
    onStatsUpdate(StorageService.getStats());
  };

  const FILTERS: { id: StatusFilter; label: string }[] = [
    { id: 'all', label: t('Tất cả') },
    { id: 'learning', label: t('Đang học') },
    { id: 'done', label: t('Hoàn thành') },
    { id: 'new', label: t('Chưa học') },
  ];

  return (
    <section id="exam" className="pb-2" data-testid="exam-workspace">
      <div className="mb-7 mt-2">
        <p className="widget-label">{t('Luyện thi')}</p>
        <h1 className="mt-2 text-[36px] font-extrabold leading-[1.08] tracking-[-0.03em] sm:text-[44px]">{t('Từ vựng luyện thi')}</h1>
        <p className="mt-2 max-w-2xl text-[15px] font-medium text-muted">{t('Bộ từ riêng cho từng kỳ thi (TOEIC, IELTS, VSTEP) và từng lĩnh vực (IT, email, tài chính), tách khỏi lộ trình theo cấp độ. Học nhanh bằng thẻ, rồi luyện bằng trò chơi.')}</p>
      </div>

      <div role="tablist" aria-label={t('Chọn kỳ thi')} className="bento">
        {stats.map(({ e, total, got, n, pct }, i) => {
          const active = e.id === exam;
          const { color, ink } = EXAM_STYLE[e.id];
          return (
            <Widget
              key={e.id}
              i={i}
              tabSelected={active}
              testId={`exam-card-${e.id}`}
              onClick={() => {
                setExam(e.id);
                setStatus('all');
                setQuery('');
              }}
              className={active ? 'widget--band' : ''}
              style={active ? { background: color, color: ink } : undefined}
              label={`${e.title}: ${t(e.description)}`}
            >
              <div className="flex h-full min-h-[150px] flex-col">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full px-3 py-1 text-[12px] font-bold" style={active ? { background: 'color-mix(in srgb, currentColor 18%, transparent)' } : { color, background: `color-mix(in srgb, ${color} 16%, transparent)` }}>
                    {e.title}
                  </span>
                  <span className="text-[13px] font-bold tabular-nums">{pct}%</span>
                </div>
                <p className="mt-3 text-[15px] font-semibold leading-snug">{t(e.description)}</p>
                <p className={`mt-2 text-[12px] font-medium tabular-nums ${active ? 'opacity-80' : 'text-muted'}`}>{t('{got}/{total} từ • {n} chủ đề', { got, total, n })}</p>
                <Bar pct={pct} color={active ? ink : color} track={active ? 'color-mix(in srgb, currentColor 25%, transparent)' : undefined} i={i} className="mt-auto" label={t('Tiến độ bộ từ')} />
              </div>
            </Widget>
          );
        })}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[26px] bg-surface p-5" data-testid="exam-test-card">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-[16px] font-extrabold tracking-[-0.01em]">
            <ClipboardCheck aria-hidden className="h-5 w-5 text-accent" />
            {t('Kiểm tra từ vựng {exam}', { exam: info.title })}
          </p>
          <p className="mt-1 text-[13px] font-medium text-muted">
            {t('{n} câu trắc nghiệm có giờ ({m} phút): điền từ, chọn từ theo nghĩa. Có báo cáo điểm theo chủ đề.', { n: Math.min(testSize, testTopics.reduce((a, tp) => a + tp.words.length, 0)), m: testMinutes })}
            {!isPro ? ` ${t('Gói miễn phí thi trên các chủ đề đang mở.')}` : ''}
          </p>
        </div>
        <button type="button" data-testid="start-test" onClick={() => setTesting(true)} className="inline-flex h-12 items-center gap-2 rounded-full bg-[#2B5CFF] px-6 text-[15px] font-bold text-white shadow-[0_8px_22px_-8px_rgba(43,92,255,0.8)] transition hover:brightness-110 active:scale-95">
          {t('Kiểm tra từ vựng')}
        </button>
      </div>

      {!isPro && lockedInExam > 0 && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-[26px] bg-soft px-5 py-3 text-[14px]" data-testid="exam-free-note">
          <span className="font-medium">{t('Gói miễn phí học thử {n} chủ đề đầu của mỗi bộ. Còn {m} chủ đề của {exam} thuộc gói Pro.', { n: FREE_EXAM_TOPICS_PER_EXAM, m: lockedInExam, exam: info.title })}</span>
          <button type="button" onClick={onUpgrade} className="rounded-full px-1 font-semibold text-accent hover:underline">
            {t('Nâng cấp')}
          </button>
        </div>
      )}

      <div className="mb-5 mt-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label={t('Lọc theo trạng thái')}>
          {FILTERS.map((f) => (
            <button key={f.id} type="button" onClick={() => setStatus(f.id)} aria-pressed={status === f.id} className={chip(status === f.id)}>
              {f.label} ({counts[f.id]})
            </button>
          ))}
        </div>
        <label className="relative block">
          <span className="sr-only">{t('Lọc chủ đề hoặc từ vựng...')}</span>
          <Search aria-hidden className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('Lọc chủ đề hoặc từ vựng...')}
            className="h-11 w-72 max-w-full rounded-full bg-surface pl-10 pr-4 text-[14px] font-medium text-ink outline-none placeholder:text-muted focus:ring-2 focus:ring-[var(--accent)]"
          />
        </label>
      </div>

      {visible.length === 0 ? (
        <p role="status" className="widget p-8 text-center text-[15px] font-medium text-muted">
          {current.length === 0 ? t('Chưa có chủ đề nào trong bộ này.') : t('Không có chủ đề nào khớp.')}
        </p>
      ) : (
        <ul className="bento">
          {visible.map((topic, idx) => {
            const p = topicProgress(topic, done);
            const locked = lockedTopicIds.has(topic.id);
            return (
              <li key={topic.id} className="flex">
                <Widget i={Math.min(idx, 12)} dataset={{ status: p.status }} testId="exam-topic-card" className="group flex w-full flex-col">
                  <div className="flex items-start justify-between gap-3">
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[18px] bg-soft text-ink">
                      <TopicGlyph topicId={topic.id} iconName={topic.icon} className="h-6 w-6" />
                    </span>
                    {locked ? (
                      <span data-testid="exam-pro-badge" className="inline-flex items-center gap-1 rounded-full bg-soft px-2.5 py-1 text-[11px] font-bold text-muted">
                        <Lock aria-hidden className="h-3 w-3" />
                        PRO
                      </span>
                    ) : (
                      <Ring value={p.pct / 100} size={54} stroke={6} color={p.status === 'done' ? 'var(--ok)' : 'var(--accent)'} label={t('Đã thuộc {done}/{total} từ', { done: p.done, total: p.total })}>
                        <span className="text-[11px] font-bold tabular-nums">
                          {p.done}/{p.total}
                        </span>
                      </Ring>
                    )}
                  </div>
                  <span className="mt-3 block truncate text-[19px] font-bold leading-tight tracking-[-0.01em]" title={topic.title}>
                    {topic.title}
                  </span>
                  {locale === 'vi' && (
                    <span className="mt-0.5 block truncate text-[13px] font-medium text-muted" title={topic.titleVi}>
                      {topic.titleVi}
                    </span>
                  )}
                  <span className="mt-2 inline-flex w-fit rounded-full px-2.5 py-0.5 text-[11px] font-bold" style={{ background: BAND_COLOR[topic.band], color: 'var(--on-band)' }}>
                    {BAND_LABEL[topic.band]}
                  </span>
                  <div className="mt-auto flex gap-2 pt-4 opacity-60 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
                    <button type="button" onClick={() => (locked ? onLockedClick() : onStartStudy(topic))} className={quick}>
                      {t('Học nhanh')}
                    </button>
                    <button type="button" onClick={() => (locked ? onLockedClick() : onPractice(topic))} className={quick}>
                      {t('Luyện tập')}
                    </button>
                  </div>
                </Widget>
              </li>
            );
          })}
        </ul>
      )}
      {testing && <ExamTestModal key={exam} title={info.title} topics={testTopics} size={testSize} onFinish={finishTest} onClose={() => setTesting(false)} />}
    </section>
  );
};
