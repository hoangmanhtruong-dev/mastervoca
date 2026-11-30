'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useLocale } from '@/i18n/LocaleProvider';
import { Bar, Widget } from '@/components/widgets/primitives';
import { EXAM_INFO, EXAM_PARTS, loadPaper, PAPERS, type PaperEntry } from '@/lib/exam/catalog';
import { getAttempts, type Attempt } from '@/lib/exam/attempts';
import { clearDraft, getDraft, type ExamDraft } from '@/lib/exam/draft';
import { examAccess, roundsToday } from '@/lib/exam/access';
import { weakestPart } from '@/lib/exam/insights';
import { ProgressChart } from '@/components/examroom/ProgressChart';
import { VstepOverview } from '@/components/examroom/VstepOverview';
import { FREE_EXAM_PART_ROUNDS_PER_DAY } from '@/config/pricing';
import { rowsOf, toeicText } from '@/lib/exam/scoring';
import type { ExamId, ExamPaper } from '@/lib/exam/types';
import { ClipboardList, Clock, Headphones, History, Lock, Play, BookOpenText, Timer } from 'lucide-react';

export type ExamMode = 'exam' | 'practice';

export interface ExamStart {
  entry: PaperEntry;
  paper: ExamPaper;
  mode: ExamMode;
  partId?: string;
  /** Làm tiếp bài đang dở */
  resume?: ExamDraft;
}

interface ExamRoomProps {
  isPro: boolean;
  onStart: (s: ExamStart) => void;
  onUpgrade: () => void;
  /** Tab "Từ vựng luyện thi" (trang bộ từ sẵn có) */
  vocab: React.ReactNode;
  /** Đổi giá trị này để đọc lại lịch sử (sau khi làm xong một đề) */
  refreshKey?: number;
  /** Kỳ thi mở sẵn (theo mục tiêu của người học) */
  initialExam?: ExamId;
  /** Điểm hoặc bậc mục tiêu để hiện cạnh kết quả gần nhất */
  target?: { exam: ExamId; text: string; value?: number };
}

const EXAM_STYLE: Record<ExamId, { color: string; ink: string }> = {
  toeic: { color: '#2B5CFF', ink: '#fff' },
  vstep: { color: '#30D158', ink: '#04210F' },
};
const KIND_LABEL: Record<string, string> = { full: 'Đề đầy đủ', mini: 'Đề ngắn', practice: 'Bài luyện', pilot: 'Đề mẫu' };

const chip = (on: boolean) => `h-10 rounded-full px-4 text-[13px] font-bold transition ${on ? 'bg-[var(--pill-on-bg)] text-[var(--pill-on-fg)]' : 'bg-surface text-muted hover:text-ink'}`;
const btn = 'inline-flex h-11 items-center justify-center gap-2 rounded-full px-5 text-[14px] font-bold transition disabled:pointer-events-none disabled:opacity-40';

export const minutesOf = (paper: ExamPaper): number => Math.max(1, Math.round(paper.sections.reduce((n, s) => n + s.seconds, 0) / 60));

export function scoreText(a: Pick<Attempt, 'estimate' | 'correct' | 'total'>): string {
  const e = a.estimate;
  if (e?.exam === 'toeic' && e.total !== undefined) return toeicText(e.total, e.approx, 'total');
  if (e?.exam === 'toeic' && (e.listening ?? e.reading) !== undefined) return toeicText((e.listening ?? e.reading)!, e.approx, 'section');
  if (e?.exam === 'vstep' && (e.listening ?? e.reading) !== undefined)
    return [e.listening, e.reading].filter((v) => v !== undefined).map((v) => v.toLocaleString('vi-VN')).join(' · ');
  return `${a.correct}/${a.total}`;
}

/** Trang Phòng thi: chọn kỳ thi, thi thử, luyện từng phần, lịch sử; tab thứ hai là bộ từ vựng luyện thi */
export const ExamRoom: React.FC<ExamRoomProps> = ({ isPro, onStart, onUpgrade, vocab, refreshKey = 0, initialExam = 'toeic', target }) => {
  const { t, locale } = useLocale();
  const [exam, setExam] = useState<ExamId>(initialExam);
  const [draft, setDraft] = useState<ExamDraft | null>(() => getDraft());
  const [limited, setLimited] = useState(false);
  const [tab, setTab] = useState<'tests' | 'vocab'>('tests');
  const [papers, setPapers] = useState<Record<string, ExamPaper | 'error'>>({});
  const attempts = useMemo(() => {
    void refreshKey;
    return getAttempts();
  }, [refreshKey]);

  useEffect(() => {
    let alive = true;
    for (const entry of PAPERS)
      loadPaper(entry).then(
        (p) => alive && setPapers((m) => ({ ...m, [entry.path]: p })),
        () => alive && setPapers((m) => ({ ...m, [entry.path]: 'error' }))
      );
    return () => {
      alive = false;
    };
  }, []);

  const entries = PAPERS.filter((e) => e.exam === exam);
  const ready = entries.map((e) => ({ entry: e, paper: papers[e.path] })).filter((x): x is { entry: PaperEntry; paper: ExamPaper } => !!x.paper && x.paper !== 'error');
  // Ô thi thử ưu tiên đề đầy đủ; người dùng Free thấy đề ngắn khi đề đầy đủ còn khoá
  const byKind = [...ready].sort((a, b) => Number(b.entry.kind === 'full') - Number(a.entry.kind === 'full'));
  const featured = byKind.find((x) => examAccess(x.entry, x.paper, undefined, isPro, 0) === 'ok') ?? byKind[0];
  const mine = attempts.filter((a) => a.exam === exam);
  const last = mine[0];
  const { color, ink } = EXAM_STYLE[exam];
  // Số câu có sẵn cho từng phần, lấy từ các đề đã tải
  function partStock(partId: string) {
    const from = ready.filter((x) => x.paper.sections.some((s) => s.parts.some((p) => p.id === partId)));
    // Mỗi lượt luyện một đề: ưu tiên đề dùng được ngay, rồi đề có nhiều câu nhất. Số câu hiển thị là của đề đó
    const size = (x: (typeof from)[number]) => rowsOf(x.paper, partId).length;
    const open = from.filter((x) => x.entry.access === 'free' || isPro || x.paper.status === 'draft');
    const pick = [...(open.length ? open : from)].sort((a, b) => size(b) - size(a)).at(0);
    return { count: pick ? size(pick) : 0, pick };
  }
  const dateFmt = (iso: string) => new Date(iso).toLocaleDateString(locale === 'en' ? 'en-US' : 'vi-VN', { day: 'numeric', month: 'short' });

  const start = (entry: PaperEntry, paper: ExamPaper, mode: 'exam' | 'practice', partId?: string) => {
    const access = examAccess(entry, paper, partId, isPro, roundsToday());
    if (access === 'pro') return onUpgrade();
    if (access === 'limit') return setLimited(true);
    onStart({ entry, paper, mode, partId });
  };

  // Bài đang dở chỉ làm tiếp được khi đề vẫn đúng phiên bản đã làm
  const draftEntry = draft ? PAPERS.find((p) => p.path === draft.paperPath) : undefined;
  const draftPaper = draftEntry ? papers[draftEntry.path] : undefined;
  const resumable = draft && draftEntry && draftPaper && draftPaper !== 'error' && draftPaper.version === draft.paperVersion ? { draft, entry: draftEntry, paper: draftPaper } : null;
  const weak = weakestPart(attempts, exam);
  const weakInfo = weak ? EXAM_PARTS[exam].find((p) => p.id === weak.partId) : undefined;
  const weakStock = weak ? partStock(weak.partId) : undefined;

  return (
    <section data-testid="exam-room" className="pb-2">
      <div className="mb-6 mt-2 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="widget-label">{t('Luyện thi')}</p>
          <h1 className="mt-2 text-[36px] font-extrabold leading-[1.08] tracking-[-0.03em] sm:text-[44px]">{t('Phòng thi')}</h1>
          <p className="mt-2 max-w-2xl text-[15px] font-medium text-muted">{t('Làm đề Nghe và Đọc theo đúng định dạng, đúng giờ. Xem lại từng câu và đưa từ còn yếu vào Sổ tay.')}</p>
        </div>
        <div role="tablist" aria-label={t('Nội dung phòng thi')} className="flex rounded-full bg-surface p-1">
          {(['tests', 'vocab'] as const).map((id) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} data-testid={`examroom-tab-${id}`} onClick={() => setTab(id)} className={`h-10 rounded-full px-4 text-[13px] font-bold ${tab === id ? 'bg-[var(--pill-on-bg)] text-[var(--pill-on-fg)]' : 'text-muted hover:text-ink'}`}>
              {id === 'tests' ? t('Đề thi') : t('Từ vựng luyện thi')}
            </button>
          ))}
        </div>
      </div>

      {tab === 'vocab' ? (
        vocab
      ) : (
        <>
          {resumable && (
            <div data-testid="examroom-resume" className="mb-4 flex flex-wrap items-center gap-3 rounded-[26px] bg-[#2B5CFF] p-5 text-white">
              <div className="min-w-0 flex-1">
                <p className="text-[16px] font-extrabold">{t('Bạn có một bài đang làm dở')}</p>
                <p className="mt-0.5 text-[13px] font-medium text-white/80">
                  {resumable.paper.title} · {resumable.draft.mode === 'exam' ? t('Thi thật') : t('Luyện')} · {t('{a}/{n} câu đã làm', { a: Object.keys(resumable.draft.answers).length, n: rowsOf(resumable.paper, resumable.draft.partId).length })}
                </p>
              </div>
              <button type="button" onClick={() => { clearDraft(); setDraft(null); }} className={`${btn} bg-white/15`}>
                {t('Bỏ bài này')}
              </button>
              <button type="button" data-testid="examroom-resume-go" onClick={() => onStart({ entry: resumable.entry, paper: resumable.paper, mode: resumable.draft.mode, partId: resumable.draft.partId, resume: resumable.draft })} className={`${btn} fx-lift bg-white text-[#111113]`}>
                <Play aria-hidden className="h-4 w-4" />
                {t('Làm tiếp')}
              </button>
            </div>
          )}
          {limited && (
            <div role="status" data-testid="examroom-limit" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[26px] bg-soft px-5 py-4">
              <p className="text-[14px] font-semibold">{t('Hôm nay bạn đã dùng hết {n} lượt luyện từng phần của gói miễn phí.', { n: FREE_EXAM_PART_ROUNDS_PER_DAY })}</p>
              <button type="button" onClick={onUpgrade} className={`${btn} h-10 bg-[#2B5CFF] text-white`}>{t('Nâng cấp')}</button>
            </div>
          )}
          <div role="group" aria-label={t('Chọn kỳ thi')} className="mb-4 flex flex-wrap gap-2">
            {(Object.keys(EXAM_INFO) as ExamId[]).map((id) => (
              <button key={id} type="button" aria-pressed={exam === id} data-testid={`examroom-exam-${id}`} onClick={() => setExam(id)} className={chip(exam === id)}>
                {EXAM_INFO[id].title}
              </button>
            ))}
            <span className="flex h-10 items-center gap-1.5 rounded-full bg-surface px-4 text-[13px] font-bold text-muted opacity-60" title={t('Sắp có ở bản sau')}>
              IELTS · {t('Sắp có')}
            </span>
          </div>

          <div className="bento">
            <Widget className="c2" i={0} testId="examroom-featured" style={{ background: color, color: ink }} label={t('Thi thử')}>
              <div className="flex h-full min-h-[200px] flex-col">
                <p className="widget-label" style={{ color: 'inherit', opacity: 0.75 }}>{t('Thi thử {exam}', { exam: EXAM_INFO[exam].title })}</p>
                {featured ? (
                  <>
                    <h2 className="mt-2 text-[28px] font-extrabold leading-tight tracking-[-0.02em]">{featured.paper.title}</h2>
                    <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] font-semibold opacity-80">
                      <span className="flex items-center gap-1.5"><ClipboardList aria-hidden className="h-4 w-4" />{t('{n} câu', { n: rowsOf(featured.paper).length })}</span>
                      <span className="flex items-center gap-1.5"><Clock aria-hidden className="h-4 w-4" />{t('{n} phút', { n: minutesOf(featured.paper) })}</span>
                      <span className="flex items-center gap-1.5"><Headphones aria-hidden className="h-4 w-4" />{t('Nghe một lần')}</span>
                    </p>
                    <div className="mt-auto flex flex-wrap gap-2 pt-5">
                      <button type="button" data-testid="examroom-start-exam" onClick={() => start(featured.entry, featured.paper, 'exam')} className={`${btn} fx-lift bg-white text-[#111113]`}>
                        <Timer aria-hidden className="h-4 w-4" />
                        {t('Thi thật')}
                      </button>
                      <button type="button" data-testid="examroom-start-practice" onClick={() => start(featured.entry, featured.paper, 'practice')} className={`${btn}`} style={{ background: 'color-mix(in srgb, currentColor 18%, transparent)' }}>
                        <Play aria-hidden className="h-4 w-4" />
                        {t('Luyện, có đáp án ngay')}
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <h2 className="mt-2 text-[26px] font-extrabold leading-tight">{t('Đề {exam} đang được biên soạn', { exam: EXAM_INFO[exam].title })}</h2>
                    <p className="mt-2 text-[14px] font-medium opacity-80">{EXAM_INFO[exam].tagline}</p>
                    <p className="mt-auto pt-5 text-[13px] font-semibold opacity-75">{t('Trong lúc chờ, hãy học bộ từ vựng {exam} ở tab Từ vựng luyện thi.', { exam: EXAM_INFO[exam].title })}</p>
                  </>
                )}
              </div>
            </Widget>

            <Widget className="c2" i={1} tone="yellow" testId="examroom-last" label={t('Kết quả gần nhất')}>
              <div className="flex h-full min-h-[200px] flex-col">
                <p className="widget-label">
                  {t('Kết quả gần nhất')}
                  {target && target.exam === exam ? ` · ${t('Mục tiêu {v}', { v: target.text })}` : ''}
                </p>
                {last ? (
                  <>
                    <p className="mt-2 text-[56px] font-extrabold leading-none tracking-[-0.04em] tabular-nums">{scoreText(last)}</p>
                    <p className="mt-2 text-[13px] font-semibold opacity-75">
                      {last.estimate ? t('Điểm ước lượng') : t('Số câu đúng')} · {last.paperTitle} · {dateFmt(last.finishedAt)}
                    </p>
                    {last.interrupted && last.mode === 'exam' && <p className="mt-1 text-[12px] font-bold opacity-70">{t('Bị gián đoạn')}</p>}
                    {weak && weakInfo && (
                      <button type="button" data-testid="examroom-weak" disabled={!weakStock?.pick} onClick={() => weakStock?.pick && start(weakStock.pick.entry, weakStock.pick.paper, 'practice', weak.partId)} className={`${btn} mt-3 h-10 self-start bg-[#1C1400] text-[#FFD60A]`}>
                        {t('Luyện phần yếu: {p} ({n}% đúng)', { p: t(weakInfo.title), n: weak.pct })}
                      </button>
                    )}
                    <div className="mt-auto pt-3">
                      <Bar pct={(last.correct / Math.max(1, last.total)) * 100} color="#1C1400" track="rgb(28 20 0 / 0.15)" label={t('Tỉ lệ đúng')} />
                    </div>
                  </>
                ) : (
                  <>
                    <p className="mt-2 text-[24px] font-extrabold leading-tight">{t('Chưa có lượt thi nào')}</p>
                    <p className="mt-2 text-[14px] font-medium opacity-75">{t('Làm một đề để biết bạn đang ở đâu và phần nào cần luyện thêm.')}</p>
                  </>
                )}
              </div>
            </Widget>
          </div>

          {exam === 'vstep' && <VstepOverview />}

          <ProgressChart key={exam} attempts={attempts} exam={exam} target={target && target.exam === exam && target.value ? { value: target.value, label: t('Mục tiêu {v}', { v: target.text }) } : undefined} />

          <h2 className="mb-3 mt-8 text-[20px] font-extrabold tracking-[-0.02em]">{t('Luyện từng phần')}</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" data-testid="examroom-parts">
            {EXAM_PARTS[exam].map((p, i) => {
              const { count, pick } = partStock(p.id);
              const open = count > 0 && !!pick;
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={!open}
                  data-testid={`examroom-part-${p.id}`}
                  onClick={() => pick && start(pick.entry, pick.paper, 'practice', p.id)}
                  style={{ '--i': i + 2 } as React.CSSProperties}
                  className="widget rise flex min-h-[132px] flex-col items-start text-left disabled:cursor-default disabled:opacity-60"
                >
                  <span className="flex w-full items-center justify-between gap-2">
                    <span className="flex h-9 w-9 items-center justify-center rounded-full" style={{ background: `color-mix(in srgb, ${color} 18%, transparent)`, color }}>
                      {p.section === 'listening' ? <Headphones aria-hidden className="h-4 w-4" /> : <BookOpenText aria-hidden className="h-4 w-4" />}
                    </span>
                    <span className="rounded-full bg-soft px-2.5 py-0.5 text-[11px] font-bold text-muted">{open ? t('{n} câu', { n: count }) : t('Sắp có')}</span>
                  </span>
                  <span className="mt-3 text-[16px] font-extrabold leading-tight">{t(p.title)}</span>
                  <span className="mt-1 text-[12px] font-medium text-muted">{t(p.desc)}</span>
                  <span className="mt-auto pt-2 text-[11px] font-semibold text-muted">{t('Đề thật: {n} câu', { n: p.official })}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-8 grid gap-4 lg:grid-cols-[1.3fr_1fr]">
            <div>
              <h2 className="mb-3 text-[20px] font-extrabold tracking-[-0.02em]">{t('Đề có sẵn')}</h2>
              <ul className="space-y-2" data-testid="examroom-papers">
                {entries.length === 0 && <li className="rounded-[22px] bg-surface p-5 text-[14px] font-medium text-muted">{t('Chưa có đề nào cho kỳ thi này.')}</li>}
                {entries.map((entry) => {
                  const paper = papers[entry.path];
                  const locked = !!paper && paper !== 'error' && examAccess(entry, paper, undefined, isPro, 0) === 'pro';
                  return (
                    <li key={entry.path} className="flex flex-wrap items-center gap-3 rounded-[22px] bg-surface p-4">
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-2 text-[15px] font-bold">
                          {paper && paper !== 'error' ? paper.title : entry.path}
                          <span className="rounded-full bg-soft px-2 py-0.5 text-[11px] font-bold text-muted">{t(KIND_LABEL[entry.kind])}</span>
                          {paper && paper !== 'error' && paper.status === 'draft' && <span className="rounded-full bg-[#FF9F0A]/20 px-2 py-0.5 text-[11px] font-bold text-[#C27400] dark:text-[#FFB340]">{t('Bản thử nghiệm')}</span>}
                        </p>
                        <p className="mt-0.5 text-[12px] font-medium text-muted">
                          {paper === 'error' ? t('Không tải được đề.') : paper ? t('{n} câu · {m} phút', { n: rowsOf(paper).length, m: minutesOf(paper) }) : t('Đang tải…')}
                        </p>
                      </div>
                      {paper && paper !== 'error' && (
                        <div className="flex gap-2">
                          <button type="button" onClick={() => start(entry, paper, 'practice')} className={`${btn} h-10 bg-soft`}>{t('Luyện')}</button>
                          <button type="button" onClick={() => start(entry, paper, 'exam')} className={`${btn} fx-lift h-10 bg-[#2B5CFF] text-white`}>
                            {locked && <Lock aria-hidden className="h-4 w-4" />}
                            {t('Thi thật')}
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
            <div>
              <h2 className="mb-3 flex items-center gap-2 text-[20px] font-extrabold tracking-[-0.02em]">
                <History aria-hidden className="h-5 w-5" />
                {t('Lịch sử')}
              </h2>
              <ul className="space-y-2" data-testid="examroom-history">
                {mine.length === 0 && <li className="rounded-[22px] bg-surface p-5 text-[14px] font-medium text-muted">{t('Các lượt làm bài sẽ hiện ở đây.')}</li>}
                {mine.slice(0, 6).map((a) => (
                  <li key={a.id} className="flex items-center gap-3 rounded-[22px] bg-surface px-4 py-3">
                    <span className="min-w-16 shrink-0 whitespace-nowrap text-[22px] font-extrabold tabular-nums">{scoreText(a)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-bold">{a.partId ? t(EXAM_PARTS[a.exam].find((p) => p.id === a.partId)?.title ?? a.partId) : a.paperTitle}</span>
                      <span className="block text-[12px] font-medium text-muted">
                        {a.mode === 'exam' ? t('Thi thật') : t('Luyện')} · {t('{c}/{n} câu đúng', { c: a.correct, n: a.total })} · {dateFmt(a.finishedAt)}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <p className="mt-8 text-[12px] font-medium text-muted">
            {t('Đề do MasterVoca tự soạn theo định dạng của kỳ thi, không liên kết và không được chứng nhận bởi ETS hay Trung tâm Khảo thí ĐHQGHN. Điểm hiển thị là ước lượng, không phải điểm chính thức.')}
          </p>
        </>
      )}
    </section>
  );
};
