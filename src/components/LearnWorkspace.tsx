'use client';

import React, { useMemo, useState } from 'react';
import type { LevelBand, Topic } from '@/types/vocab';
import { LEVEL_BANDS } from '@/data/vocabData';
import { GAMES } from '@/games/registry';
import { soundService } from '@/services/soundService';
import { useLocale } from '@/i18n/LocaleProvider';
import { suggestNext } from '@/lib/suggest';
import { topicGameSupport } from '@/lib/gameSupport';
import { filterTopics, statusCounts, topicProgress, type StatusFilter } from '@/lib/learn';
import { BAND_COLOR, BAND_LABEL } from '@/config/bandColors';
import { TopicGlyph } from '@/components/topicIcons';
import { Bar, Ring, Widget } from '@/components/widgets/primitives';
import { Drawer } from '@/components/widgets/Drawer';
import { BookOpen, Check, Crosshair, Gamepad2, Lock, Search, Volume2, Zap } from 'lucide-react';

interface LearnWorkspaceProps {
  band: LevelBand;
  onSelectBand: (band: LevelBand) => void;
  topics: Topic[];
  completedWordIds: string[];
  lockedTopicIds: Set<string>;
  onStartStudy: (topic: Topic) => void;
  /** Mở danh sách trò luyện tập của chủ đề */
  onPractice: (topic: Topic) => void;
  onLockedClick: () => void;
  /** Game đã chọn trước ở trung tâm game (nếu có) */
  preferredGameName?: string;
  onClearPreferred?: () => void;
}

const chip = (active: boolean) =>
  `h-10 rounded-full px-4 text-[13px] font-semibold tabular-nums transition active:scale-95 ${active ? 'bg-[var(--pill-on-bg)] text-[var(--pill-on-fg)]' : 'bg-surface text-muted hover:text-ink'}`;
const quick = 'h-9 rounded-full bg-soft px-3.5 text-[13px] font-semibold text-ink transition hover:brightness-110 active:scale-95';

/** Trang Học: 4 widget cấp độ ở trên, lưới widget chủ đề (chủ đề đang học dở lên đầu, to hơn), chi tiết trượt từ phải */
export const LearnWorkspace: React.FC<LearnWorkspaceProps> = ({ band, onSelectBand, topics: allTopics, completedWordIds, lockedTopicIds, onStartStudy, onPractice, onLockedClick, preferredGameName, onClearPreferred }) => {
  const { t, locale, meaning } = useLocale();
  const [status, setStatus] = useState<StatusFilter>('all');
  const [query, setQuery] = useState('');
  const [pickedId, setPickedId] = useState<string | null>(null);

  const done = useMemo(() => new Set(completedWordIds), [completedWordIds]);
  const bandTopics = useMemo(() => allTopics.filter((tp) => tp.band === band), [allTopics, band]);
  const counts = statusCounts(bandTopics, done);
  const filtered = filterTopics(bandTopics, done, status, query);
  // Chủ đề đang học dở lên đầu (nhiều nhất trước), phần còn lại giữ thứ tự gốc
  const visible = [...filtered].sort((a, b) => {
    const pa = topicProgress(a, done);
    const pb = topicProgress(b, done);
    if ((pa.status === 'learning') !== (pb.status === 'learning')) return pa.status === 'learning' ? -1 : 1;
    return pa.status === 'learning' ? pb.pct - pa.pct : 0;
  });
  const picked = allTopics.find((tp) => tp.id === pickedId) ?? null;
  const bandInfo = LEVEL_BANDS.find((b) => b.id === band)!;

  // Chủ đề nên học tiếp: chủ đề dang dở nhiều nhất ở bất kỳ cấp độ nào, không thì chủ đề mới đầu tiên của cấp đang xem
  const resume = useMemo(() => {
    const started = allTopics
      .filter((tp) => !lockedTopicIds.has(tp.id))
      .map((tp) => ({ tp, p: topicProgress(tp, done) }))
      .filter((x) => x.p.status === 'learning')
      .sort((a, b) => b.p.pct - a.p.pct)[0];
    if (started) return { kind: 'continue' as const, topic: started.tp, done: started.p.done, total: started.p.total };
    const s = suggestNext({ topics: allTopics, band, completedWordIds, dueCount: 0, lockedTopicIds });
    return s && s.kind === 'start' ? { kind: 'start' as const, topic: s.topic } : null;
  }, [allTopics, band, completedWordIds, lockedTopicIds, done]);

  const bandStats = LEVEL_BANDS.map((b) => {
    const list = allTopics.filter((tp) => tp.band === b.id && !tp.id.startsWith('custom-'));
    const total = list.reduce((n, tp) => n + tp.words.length, 0);
    const got = list.reduce((n, tp) => n + tp.words.filter((w) => done.has(w.id)).length, 0);
    return { b, total, got, topics: list.length, pct: total ? Math.round((got / total) * 100) : 0 };
  });

  const pickedProgress = picked ? topicProgress(picked, done) : null;
  const pickedLocked = picked ? lockedTopicIds.has(picked.id) : false;
  const playable = picked ? GAMES.filter((g) => g.source === 'topic' && topicGameSupport(g.id, picked.words).ok).length : 0;

  const FILTERS: { id: StatusFilter; label: string }[] = [
    { id: 'all', label: t('Tất cả') },
    { id: 'learning', label: t('Đang học') },
    { id: 'done', label: t('Hoàn thành') },
    { id: 'new', label: t('Chưa học') },
  ];

  // Mọi hành động trong drawer đóng drawer trước để hộp thoại mở sau không bị che
  const act = (fn: () => void) => () => {
    setPickedId(null);
    fn();
  };

  return (
    <section id="levels" className="pb-2">
      <div className="mb-7 mt-2 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="widget-label">{t('Học')}</p>
          <h1 className="mt-2 text-[36px] font-extrabold leading-[1.08] tracking-[-0.03em] sm:text-[44px]">{t('Lộ trình Học từ vựng')}</h1>
          <p className="mt-2 text-[15px] font-medium text-muted">{t('Chọn cấp độ và chủ đề để học Flashcard hoặc luyện phản xạ bắn chữ')}</p>
        </div>
        {resume && (
          <button
            type="button"
            onClick={() => {
              onSelectBand(resume.topic.band);
              setPickedId(null);
              onStartStudy(resume.topic);
            }}
            className="inline-flex h-12 max-w-full items-center gap-2 rounded-full bg-[#2B5CFF] px-6 text-[15px] font-bold text-white transition hover:brightness-110 active:scale-95"
          >
            <Zap aria-hidden className="h-4 w-4 shrink-0" />
            <span className="truncate" title={resume.topic.title}>
              {resume.kind === 'continue'
                ? t('Học tiếp: {title} ({done}/{total})', { title: resume.topic.title, done: resume.done, total: resume.total })
                : t('Bắt đầu: {title}', { title: resume.topic.title })}
            </span>
          </button>
        )}
      </div>

      {/* 4 cấp độ: widget chọn được, đang chọn thì tô màu cấp độ */}
      <div role="tablist" aria-label={t('Cấp độ')} className="bento">
        {bandStats.map(({ b, total, got, topics: n, pct }, i) => {
          const active = b.id === band;
          const color = BAND_COLOR[b.id];
          return (
            <Widget
              key={b.id}
              i={i}
              tabSelected={active}
              onClick={() => onSelectBand(b.id)}
              className={active ? 'widget--band' : ''}
              style={active ? { background: color, color: 'var(--on-band)' } : undefined}
              label={`${b.title}: ${t(b.badge.replace(/\s*\(.*\)/, ''))}`}
            >
              <div className="flex h-full min-h-[140px] flex-col">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full px-3 py-1 text-[12px] font-bold" style={active ? { background: 'color-mix(in srgb, var(--on-band) 18%, transparent)' } : { color, background: `color-mix(in srgb, ${color} 16%, transparent)` }}>
                    {BAND_LABEL[b.id]}
                  </span>
                  <span className="text-[13px] font-bold tabular-nums">{pct}%</span>
                </div>
                <p className="mt-3 text-[22px] font-extrabold leading-tight tracking-[-0.02em]">{t(b.badge.replace(/\s*\(.*\)/, ''))}</p>
                <p className={`mt-1 text-[12px] font-medium tabular-nums ${active ? 'opacity-80' : 'text-muted'}`}>{t('{got}/{total} từ • {n} chủ đề', { got, total, n })}</p>
                <Bar pct={pct} color={active ? 'var(--on-band)' : color} track={active ? 'color-mix(in srgb, var(--on-band) 25%, transparent)' : undefined} i={i} className="mt-auto" label={t('Tiến độ cấp độ')} />
              </div>
            </Widget>
          );
        })}
      </div>
      <p className="mt-4 truncate text-[13px] font-medium text-muted" title={`${t(bandInfo.subtitle)} · ${t(bandInfo.description)}`}>
        {t(bandInfo.subtitle)} · {t(bandInfo.description)}
      </p>

      {preferredGameName && (
        <div role="status" className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-[26px] bg-soft px-5 py-3 text-[14px]">
          <span className="font-medium">{t('Bạn đã chọn game {name}. Bấm Luyện tập ở một chủ đề để chơi.', { name: preferredGameName })}</span>
          {onClearPreferred && (
            <button type="button" onClick={onClearPreferred} className="rounded-full px-1 font-semibold text-accent hover:underline">
              {t('Bỏ chọn')}
            </button>
          )}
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
          {bandTopics.length === 0 ? t('Chưa có chủ đề nào trong cấp độ này.') : t('Không có chủ đề nào khớp.')}
        </p>
      ) : (
        <ul className="bento">
          {visible.map((topic, idx) => {
            const p = topicProgress(topic, done);
            const locked = lockedTopicIds.has(topic.id);
            const wide = p.status === 'learning';
            return (
              <li key={topic.id} className={wide ? 'c2 flex' : 'flex'}>
                <Widget i={Math.min(idx, 12)} dataset={{ status: p.status, selected: pickedId === topic.id }} testId="topic-card" className="group flex w-full flex-col">
                  <div className="flex items-start justify-between gap-3">
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[18px] bg-soft text-ink">
                      <TopicGlyph topicId={topic.id} iconName={topic.icon} className="h-6 w-6" />
                    </span>
                    {locked ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-soft px-2.5 py-1 text-[11px] font-bold text-muted">
                        <Lock aria-hidden className="h-3 w-3" />
                        PRO
                      </span>
                    ) : (
                      <Ring value={p.pct / 100} size={54} stroke={6} color={p.status === 'done' ? 'var(--ok)' : 'var(--accent)'} label={t('Đã thuộc {done}/{total} từ', { done: p.done, total: p.total })}>
                        <span data-testid="status-badge" className="text-[11px] font-bold tabular-nums">
                          {p.done}/{p.total}
                        </span>
                      </Ring>
                    )}
                  </div>
                  <button type="button" onClick={() => setPickedId(topic.id)} aria-haspopup="dialog" className="mt-3 block min-w-0 rounded-lg text-left">
                    <span className="block truncate text-[19px] font-bold leading-tight tracking-[-0.01em]" title={topic.title}>
                      {topic.title}
                    </span>
                    {locale === 'vi' && (
                      <span className="mt-0.5 block truncate text-[13px] font-medium text-muted" title={topic.titleVi}>
                        {topic.titleVi}
                      </span>
                    )}
                  </button>
                  {wide && <p className="mt-2 text-[12px] font-medium text-muted">{t('Còn {n} từ để thuộc hết chủ đề', { n: p.total - p.done })}</p>}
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

      {picked && pickedProgress && (
        <Drawer
          label={t('Chi tiết chủ đề')}
          onClose={() => setPickedId(null)}
          header={
            <div className="flex items-start gap-3">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[20px] bg-soft">
                <TopicGlyph topicId={picked.id} iconName={picked.icon} className="h-7 w-7" />
              </span>
              <div className="min-w-0">
                <h2 className="text-[24px] font-extrabold leading-tight tracking-[-0.02em]">{picked.title}</h2>
                {locale === 'vi' && <p className="text-[14px] font-medium text-muted">{picked.titleVi}</p>}
              </div>
            </div>
          }
          footer={
            pickedLocked ? (
              <button type="button" onClick={act(onLockedClick)} className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[var(--pill-on-bg)] text-[15px] font-bold text-[var(--pill-on-fg)] transition active:scale-95">
                <Lock aria-hidden className="h-4 w-4" />
                {t('Mở khoá Pro')}
              </button>
            ) : (
              <div className="grid gap-3">
                <button type="button" onClick={act(() => onStartStudy(picked))} className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#2B5CFF] text-[15px] font-bold text-white transition hover:brightness-110 active:scale-95">
                  <BookOpen aria-hidden className="h-4 w-4" />
                  {t('Học Flashcard')}
                </button>
                <button type="button" onClick={act(() => onPractice(picked))} className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-soft text-[15px] font-bold text-ink transition hover:brightness-110 active:scale-95">
                  <Crosshair aria-hidden className="h-4 w-4" />
                  {t('Luyện tập (Game)')}
                </button>
              </div>
            )
          }
        >
          {locale === 'vi' && <p className="text-[14px] font-medium leading-relaxed text-muted">{picked.description}</p>}
          <div className="mt-3 flex flex-wrap items-center gap-2 text-[13px]">
            <span className="font-bold tabular-nums" data-testid="inspector-progress">
              {t('Đã thuộc {n}/{m} từ', { n: pickedProgress.done, m: pickedProgress.total })}
            </span>
            <span data-testid="playable-badge" className="inline-flex items-center gap-1.5 rounded-full bg-soft px-3 py-1 font-semibold text-muted">
              <Gamepad2 aria-hidden className="h-3.5 w-3.5" />
              {t('{n} chế độ luyện tập khả dụng', { n: playable })}
            </span>
          </div>

          <ul className="mt-5 space-y-2" aria-label={t('Từ vựng của chủ đề')}>
            {picked.words.map((w) => {
              const known = done.has(w.id);
              return (
                <li key={w.id} data-testid="word-row" data-known={known} className={`flex items-center gap-3 rounded-[22px] p-3 ${known ? 'bg-[color-mix(in_srgb,var(--ok)_14%,transparent)]' : 'bg-soft'}`}>
                  <button type="button" onClick={() => soundService.speakWord(w.word)} aria-label={t('Nghe phát âm {w}', { w: w.word })} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface text-ink transition hover:brightness-110 active:scale-95">
                    <Volume2 aria-hidden className="h-4 w-4" />
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-bold" title={w.word}>
                      {w.word}
                    </p>
                    <p className="truncate text-[13px] font-medium text-[var(--meaning)]" title={meaning(w)}>
                      {meaning(w)}
                    </p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${known ? 'bg-[color-mix(in_srgb,var(--ok)_22%,transparent)] text-ok' : 'bg-surface text-muted'}`}>
                    {known ? (
                      <>
                        <Check aria-hidden className="mr-0.5 inline h-3 w-3" />
                        {t('Đã thuộc')}
                      </>
                    ) : (
                      t('Chưa học')
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        </Drawer>
      )}
    </section>
  );
};
