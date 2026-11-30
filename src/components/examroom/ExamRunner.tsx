'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { UserStats } from '@/types/vocab';
import { useLocale } from '@/i18n/LocaleProvider';
import { StorageService } from '@/services/storageService';
import { Bar, Ring, Widget } from '@/components/widgets/primitives';
import { Passage } from '@/components/examroom/Passage';
import { PartNav, type PartTab } from '@/components/examroom/PartNav';
import { VstepScale } from '@/components/examroom/VstepScale';
import { readJson, writeJson } from '@/lib/store';
import { IslandDock, IslandShell } from '@/components/island/IslandShell';
import { Waveform } from '@/components/island/Waveform';
import { EXAM_INFO, EXAM_PARTS, paperUrl } from '@/lib/exam/catalog';
import { grade, pct, rowsOf, toeicText, wrongWordIds, type Answers, type Graded, type Row } from '@/lib/exam/scoring';
import { saveAttempt } from '@/lib/exam/attempts';
import { clearDraft, saveDraft } from '@/lib/exam/draft';
import { formatClock } from '@/lib/pomodoro';
import type { ExamPart, ItemGroup } from '@/lib/exam/types';
import type { ExamStart } from '@/components/examroom/ExamRoom';
import { ArrowLeft, ArrowRight, BookMarked, Check, ChevronDown, Flag, Gauge, Headphones, ListChecks, Pause, Play, RotateCcw, Send, X } from 'lucide-react';

interface ExamRunnerProps extends ExamStart {
  onExit: () => void;
  /** Bấm Bắt đầu một lượt mới (không gọi khi làm tiếp bài dở) */
  onBegin?: () => void;
  /** Gọi sau khi lưu lượt làm (để trang Phòng thi đọc lại lịch sử) */
  onSaved?: () => void;
  onStatsUpdate: (stats: UserStats) => void;
}

type Phase = 'intro' | 'run' | 'result' | 'review';

interface GroupView {
  group: ItemGroup;
  part: ExamPart;
  section: 'listening' | 'reading';
  rows: Row[];
}

export const SKILL_LABEL: Record<string, string> = {
  'wh-question': 'Câu hỏi Wh-',
  'negative-question': 'Câu hỏi phủ định',
  suggestion: 'Lời đề nghị',
  statement: 'Câu trần thuật',
  'choice-question': 'Câu hỏi lựa chọn',
  'indirect-answer': 'Câu đáp gián tiếp',
  request: 'Lời nhờ, yêu cầu',
  purpose: 'Mục đích',
  detail: 'Chi tiết',
  'next-action': 'Việc sắp làm',
  problem: 'Vấn đề được nêu',
  offer: 'Lời đề xuất',
  'speaker-place': 'Người nói, nơi chốn',
  'implied-meaning': 'Hàm ý',
  'main-idea': 'Ý chính',
  'grammar-wordform': 'Từ loại',
  'grammar-tense': 'Thì của động từ',
  conjunction: 'Liên từ',
  preposition: 'Giới từ',
  'relative-clause': 'Mệnh đề quan hệ',
  vocabulary: 'Từ vựng',
  collocation: 'Cụm từ cố định',
  'sentence-insertion': 'Điền câu',
  inference: 'Suy luận',
  'vocabulary-in-context': 'Từ trong ngữ cảnh',
  'cross-reference': 'Đối chiếu nhiều văn bản',
  advice: 'Lời khuyên',
  cause: 'Nguyên nhân',
  definition: 'Định nghĩa',
  'not-mentioned': 'Thông tin không được nhắc',
  reference: 'Đại từ quy chiếu',
  attitude: 'Thái độ, quan điểm',
  'photo-people': 'Tranh có người',
  'photo-objects': 'Tranh đồ vật',
  'photo-scenery': 'Tranh phong cảnh',
};
const VOICE_LABEL: Record<string, string> = { narrator: 'Dẫn', 'man-us': 'Nam', 'woman-us': 'Nữ', 'woman2-us': 'Nữ 2', 'man-uk': 'Nam', 'woman-uk': 'Nữ' };
const LETTERS = 'ABCD';
const SPEEDS = [0.75, 1, 1.25] as const;
/** Thi thật: nghỉ giữa hai bài nghe (ms), được cộng vào tổng giờ để không ăn vào phần đọc */
const LISTENING_GAP_MS = 1200;
/** Cỡ chữ bài đọc (px), người làm bài tự chỉnh; nhớ trên máy */
const TEXT_SIZES = [14, 15, 17, 19] as const;
const TEXT_SIZE_KEY = 'mastervoca_exam_text';
const btn = 'inline-flex h-11 items-center justify-center gap-2 rounded-full px-5 text-[14px] font-bold transition disabled:pointer-events-none disabled:opacity-40';
const iconBtn = 'fx-icon flex h-10 w-10 items-center justify-center rounded-full';

/** Màn làm đề toàn màn hình: giới thiệu, làm bài (thi thật hoặc luyện), kết quả, xem lại */
export const ExamRunner: React.FC<ExamRunnerProps> = ({ entry, paper, mode, partId, resume, onBegin, onExit, onSaved, onStatsUpdate }) => {
  const { t } = useLocale();
  const rows = useMemo(() => rowsOf(paper, partId), [paper, partId]);
  const groups = useMemo<GroupView[]>(() => {
    const out: GroupView[] = [];
    for (const r of rows) {
      const last = out[out.length - 1];
      if (last && last.group.id === r.group.id) last.rows.push(r);
      else out.push({ group: r.group, part: r.part, section: r.section, rows: [r] });
    }
    return out;
  }, [rows]);
  const groupOf = useMemo(() => new Map(groups.flatMap((g, gi) => g.rows.map((r) => [r.item.id, gi] as const))), [groups]);
  const exam = mode === 'exam';
  const partTitle = partId ? EXAM_PARTS[paper.exam].find((p) => p.id === partId)?.title : undefined;
  const title = partTitle ? t(partTitle) : paper.title;
  const totalSeconds = useMemo(() => {
    const clips = groups.filter((g) => g.section === 'listening' && g.group.audio);
    const listening = clips.reduce((n, g) => n + g.group.audio!.end, 0) + (Math.max(0, clips.length - 1) * LISTENING_GAP_MS) / 1000;
    // Chỉ tính giờ đọc khi lượt này có câu đọc (luyện riêng một phần nghe thì không)
    const reading = groups.some((g) => g.section === 'reading') ? paper.sections.filter((s) => s.id === 'reading').reduce((n, s) => n + s.seconds, 0) : 0;
    return Math.round(listening + reading);
  }, [groups, paper]);

  const vstep = paper.exam === 'vstep';
  const partInfo = (id: string) => EXAM_PARTS[paper.exam].find((p) => p.id === id);
  /** VSTEP: số thứ tự bài đọc của mỗi nhóm câu đọc */
  const passageNo = useMemo(() => new Map(vstep ? groups.filter((g) => g.section === 'reading').map((g, i) => [g.group.id, i + 1] as const) : []), [groups, vstep]);
  const [textSize, setTextSize] = useState(() => {
    const v = readJson(TEXT_SIZE_KEY);
    return typeof v === 'number' && TEXT_SIZES[v] !== undefined ? v : 1;
  });
  const resize = (step: number) => {
    const next = Math.min(TEXT_SIZES.length - 1, Math.max(0, textSize + step));
    setTextSize(next);
    writeJson(TEXT_SIZE_KEY, next);
  };
  const [partFilter, setPartFilter] = useState('all');

  const [phase, setPhase] = useState<Phase>('intro');
  const [answers, setAnswers] = useState<Answers>(resume?.answers ?? {});
  const [flags, setFlags] = useState<string[]>(resume?.flags ?? []);
  const [view, setView] = useState(() => Math.min(resume?.view ?? 0, Math.max(0, groups.length - 1)));
  /** Thi thật: nhóm đang phát; null khi phần nghe đã hết */
  const [playIdx, setPlayIdx] = useState<number | null>(null);
  const [audio, setAudio] = useState<{ state: 'idle' | 'playing' | 'paused' | 'error'; pos: number }>({ state: 'idle', pos: 0 });
  const [speed, setSpeed] = useState<number>(1);
  const [transcript, setTranscript] = useState(false);
  const [confirm, setConfirm] = useState<'submit' | 'exit' | null>(null);
  const [startedAt, setStartedAt] = useState(0);
  /** Lúc bắt đầu thật (giữ nguyên qua các lần làm tiếp) */
  const startedIso = useRef(resume?.startedAt ?? '');
  const [now, setNow] = useState(0);
  const [result, setResult] = useState<Graded | null>(null);
  const [wordsAdded, setWordsAdded] = useState(0);
  const [filter, setFilter] = useState<'all' | 'wrong' | 'flag'>('all');
  const el = useRef<HTMLAudioElement | null>(null);
  const stopAt = useRef<number | null>(null);

  const elapsed = startedAt ? Math.max(0, Math.round((now - startedAt) / 1000)) : 0;
  const answered = rows.filter((r) => answers[r.item.id] !== undefined && answers[r.item.id] !== null).length;
  const listeningLeft = exam && playIdx !== null;

  /* ===== Âm thanh ===== */
  const play = useCallback(
    (gi: number, opts: { from0?: boolean; until?: number } = {}) => {
      const a = el.current;
      const g = groups[gi];
      if (!a || !g?.group.audio) return;
      const src = paperUrl(entry, g.group.audio.file);
      stopAt.current = opts.until ?? null;
      if (!a.src.endsWith(src)) a.src = src;
      else if (opts.from0) a.currentTime = 0;
      a.playbackRate = exam ? 1 : speed;
      // play() có thể trả về undefined hoặc ném lỗi ngay (trình duyệt cũ, môi trường test)
      try {
        Promise.resolve(a.play()).catch(() => setAudio((s) => ({ ...s, state: 'error' })));
      } catch {
        setAudio((s) => ({ ...s, state: 'error' }));
      }
    },
    [groups, entry, exam, speed]
  );

  useEffect(() => {
    const a = el.current;
    if (!a) return;
    const onTime = () => {
      if (stopAt.current !== null && a.currentTime >= stopAt.current) {
        a.pause();
        stopAt.current = null;
      }
      setAudio((s) => ({ ...s, pos: a.currentTime }));
    };
    const onPlay = () => setAudio((s) => ({ ...s, state: 'playing' }));
    const onPause = () => setAudio((s) => ({ ...s, state: a.ended ? 'idle' : 'paused' }));
    const onError = () => setAudio((s) => ({ ...s, state: 'error' }));
    a.addEventListener('timeupdate', onTime);
    a.addEventListener('play', onPlay);
    a.addEventListener('pause', onPause);
    a.addEventListener('error', onError);
    return () => {
      a.removeEventListener('timeupdate', onTime);
      a.removeEventListener('play', onPlay);
      a.removeEventListener('pause', onPause);
      a.removeEventListener('error', onError);
    };
  }, []);

  // Thi thật: hết một bài nghe thì tự sang bài kế tiếp
  useEffect(() => {
    const a = el.current;
    if (!a || !exam || phase !== 'run') return;
    const onEnded = () => {
      setAudio({ state: 'idle', pos: 0 });
      setPlayIdx((cur) => {
        if (cur === null) return null;
        const next = cur + 1;
        if (groups[next]?.section === 'listening' && groups[next].group.audio) {
          setTimeout(() => play(next), LISTENING_GAP_MS);
          setView((v) => (v === cur ? next : v));
          return next;
        }
        // Hết phần nghe: chuyển sang phần đọc nếu có
        const reading = groups.findIndex((g) => g.section === 'reading');
        if (reading >= 0) setView(reading);
        return null;
      });
    };
    a.addEventListener('ended', onEnded);
    return () => a.removeEventListener('ended', onEnded);
  }, [exam, phase, groups, play]);

  // Đồng hồ; thi thật có phần đọc thì hết giờ tự nộp (submitRef khai báo bên dưới)
  const submitRef = useRef<() => void>(() => {});
  const deadline = useRef(0);
  useEffect(() => {
    if (phase !== 'run') return;
    const id = setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (deadline.current && t >= deadline.current) {
        deadline.current = 0;
        submitRef.current();
      }
    }, 500);
    return () => clearInterval(id);
  }, [phase]);

  const begin = () => {
    // Làm tiếp bài dở: lùi mốc bắt đầu theo số giây đã làm (thời gian app tắt không tính)
    const start = Date.now() - (resume?.elapsed ?? 0) * 1000;
    // Chỉ đề có phần đọc mới có giờ nộp cứng; phần nghe kết thúc theo âm thanh
    deadline.current = exam && groups.some((g) => g.section === 'reading') && totalSeconds > 0 ? start + totalSeconds * 1000 : 0;
    if (!startedIso.current) startedIso.current = new Date().toISOString();
    setStartedAt(start);
    setNow(Date.now());
    setPhase('run');
    if (!resume) onBegin?.();
    // Thi thật: bài nghe bị ngắt giữa chừng thì phát lại từ đầu bài đó
    const from = resume ? resume.playIdx : 0;
    if (exam && from !== null && groups[from]?.section === 'listening' && groups[from].group.audio) {
      setPlayIdx(from);
      play(from, { from0: true });
    }
  };

  // Lưu bài đang làm sau mỗi thay đổi (kể cả mỗi giây trôi qua)
  useEffect(() => {
    if (phase !== 'run') return;
    saveDraft({ paperPath: entry.path, paperVersion: paper.version, paperTitle: paper.title, mode, ...(partId ? { partId } : {}), startedAt: startedIso.current, elapsed, answers, flags, view, playIdx });
  }, [phase, entry.path, paper.version, paper.title, mode, partId, elapsed, answers, flags, view, playIdx]);

  const submit = useCallback(() => {
    el.current?.pause();
    const g = grade(paper, answers, rows);
    setResult(g);
    setConfirm(null);
    setPhase('result');
    saveAttempt({
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      paperPath: entry.path,
      paperId: paper.id,
      paperVersion: paper.version,
      paperTitle: paper.title,
      exam: paper.exam,
      mode,
      ...(partId ? { partId } : {}),
      startedAt: startedIso.current || new Date().toISOString(),
      finishedAt: new Date().toISOString(),
      seconds: elapsed,
      correct: g.correct,
      total: g.total,
      estimate: g.estimate,
      answers,
      byPart: g.byPart,
      ...(resume ? { interrupted: true } : {}),
    });
    clearDraft();
    onSaved?.();
  }, [paper, answers, rows, entry, mode, partId, elapsed, resume, onSaved]);

  useEffect(() => {
    submitRef.current = submit;
  }, [submit]);

  const choose = (itemId: string, i: number) => {
    if (phase !== 'run') return;
    if (!exam && answers[itemId] !== undefined) return; // chế độ luyện: chọn một lần rồi xem đáp án
    setAnswers((s) => ({ ...s, [itemId]: i }));
  };
  const toggleFlag = (itemId: string) => setFlags((f) => (f.includes(itemId) ? f.filter((x) => x !== itemId) : [...f, itemId]));
  /** Thi thật: chưa phát tới bài nghe nào thì chưa xem được */
  const canView = (gi: number) => !exam || groups[gi].section === 'reading' || playIdx === null || gi <= playIdx;
  const go = (gi: number) => {
    if (gi < 0 || gi >= groups.length || !canView(gi)) return;
    if (!exam) el.current?.pause();
    setView(gi);
    setTranscript(false);
  };

  // Phím tắt khi làm bài
  const keyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    keyRef.current = (e) => {
      if (phase !== 'run' || confirm || e.ctrlKey || e.metaKey || e.altKey) return;
      const g = groups[view];
      if (!g) return;
      const active = g.rows.find((r) => answers[r.item.id] === undefined) ?? g.rows[g.rows.length - 1];
      const k = e.key.toLowerCase();
      const n = '1234'.indexOf(k) >= 0 ? Number(k) - 1 : 'abcd'.indexOf(k);
      if (n >= 0 && n < active.item.options.length) return choose(active.item.id, n);
      if (k === 'f') return toggleFlag(active.item.id);
      if (e.key === 'ArrowRight') return go(view + 1);
      if (e.key === 'ArrowLeft') return go(view - 1);
      if (e.key === ' ' && !exam && g.group.audio) {
        e.preventDefault();
        if (audio.state === 'playing') el.current?.pause();
        else play(view);
      }
    };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => keyRef.current(e);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  /* ===== Giao diện ===== */
  const current = groups[view];
  const notchLeft = exam ? formatClock(Math.max(0, totalSeconds - elapsed) * 1000) : formatClock(elapsed * 1000);

  const notch = (
    <IslandDock>
      <div className="flex h-12 w-full justify-center">
        <IslandShell data-testid="exam-notch" width={340} height={40} radius={20} className="pointer-events-auto">
          <span className="grid h-full grid-cols-[1fr_auto_1fr] items-center gap-3 px-5 text-[12px] font-bold tabular-nums">
            <span className="justify-self-start">{phase === 'run' ? notchLeft : EXAM_INFO[paper.exam].title}</span>
            <span className="truncate">{phase === 'run' && current ? t(EXAM_PARTS[paper.exam].find((p) => p.id === current.part.id)?.title.split(' · ')[0] ?? current.part.title) : exam ? t('Thi thật') : t('Luyện')}</span>
            <span className="justify-self-end">{audio.state === 'playing' ? <Waveform beat={0} /> : `${answered}/${rows.length}`}</span>
          </span>
        </IslandShell>
      </div>
    </IslandDock>
  );

  const audioEl = <audio ref={el} preload="auto" className="hidden" data-testid="exam-audio" />;

  /* ----- Giới thiệu ----- */
  if (phase === 'intro') {
    const parts = [...new Map(rows.map((r) => [r.part.id, r.part])).values()];
    const hasListening = rows.some((r) => r.section === 'listening');
    const hasReading = rows.some((r) => r.section === 'reading');
    const readingSeconds = hasReading ? paper.sections.filter((s) => s.id === 'reading').reduce((n, s) => n + s.seconds, 0) : 0;
    const minutes = { listening: Math.max(1, Math.round((totalSeconds - readingSeconds) / 60)), reading: Math.round(readingSeconds / 60) };
    const rules = exam
      ? [
          ...(hasListening ? ['Mỗi bài nghe chỉ phát một lần, không tạm dừng, không tua.', 'Âm thanh tự chuyển sang bài kế tiếp.'] : []),
          ...(rows.some((r) => r.item.spokenOptions) ? ['Câu hỏi phần 1 và 2 chỉ được đọc, không in ra.'] : []),
          ...(vstep && hasListening ? ['Câu hỏi được in sẵn: hãy tranh thủ đọc trước khi nghe.'] : []),
          ...(hasReading ? ['Hết tổng thời gian thì bài tự nộp. Phần Đọc làm câu nào trước cũng được.'] : []),
          'Có thể đánh dấu câu để xem lại trước khi nộp.',
        ]
      : ['Nghe lại bao nhiêu lần cũng được, chỉnh được tốc độ.', 'Chọn đáp án là thấy ngay đúng sai và giải thích.', 'Xem được lời thoại sau khi trả lời.'];
    return (
      <div data-testid="exam-runner" data-phase="intro" className="flex min-h-screen flex-col bg-bg text-ink">
        {notch}
        {audioEl}
        <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-5 pb-10 pt-20">
          <button type="button" onClick={onExit} className={`${btn} mb-6 self-start bg-surface`}>
            <ArrowLeft aria-hidden className="h-4 w-4" />
            {t('Phòng thi')}
          </button>
          <p className="widget-label">{EXAM_INFO[paper.exam].title} · {exam ? t('Thi thật') : t('Luyện')}</p>
          <h1 className="mt-2 text-[36px] font-extrabold leading-[1.1] tracking-[-0.03em]">{title}</h1>
          <p className="mt-2 text-[15px] font-medium text-muted">
            {t('{n} câu', { n: rows.length })} · {exam ? t('khoảng {m} phút', { m: Math.max(1, Math.round(totalSeconds / 60)) }) : t('không giới hạn thời gian')}
          </p>
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            <div className="rounded-[26px] bg-surface p-5">
              <p className="widget-label">{t('Quy tắc')}</p>
              <ul className="mt-2 space-y-1.5 text-[14px] font-medium">
                {rules.map((s) => (
                  <li key={s} className="flex gap-2">
                    <Check aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ok)]" />
                    {t(s)}
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-[26px] bg-surface p-5">
              <p className="widget-label">{t('Nội dung')}</p>
              {(['listening', 'reading'] as const).map((section) => {
                const inside = parts.filter((p) => partInfo(p.id)?.section === section);
                if (inside.length === 0) return null;
                return (
                  <div key={section} className="mt-2">
                    <p className="flex justify-between gap-2 text-[13px] font-extrabold">
                      <span>{section === 'listening' ? t('Nghe') : t('Đọc')}</span>
                      {exam && <span className="tabular-nums text-muted">{t('khoảng {m} phút', { m: minutes[section] })}</span>}
                    </p>
                    <ul className="mt-1 space-y-1.5 text-[14px] font-medium">
                      {inside.map((p) => (
                        <li key={p.id} className="flex justify-between gap-2">
                          <span>{t(partInfo(p.id)?.title ?? p.title)}</span>
                          <span className="tabular-nums text-muted">{t('{n} câu', { n: rows.filter((r) => r.part.id === p.id).length })}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
              <p className="mt-3 flex items-center gap-2 text-[13px] font-medium text-muted">
                <Headphones aria-hidden className="h-4 w-4" />
                {t('Nên đeo tai nghe và chỉnh âm lượng trước khi bắt đầu.')}
              </p>
            </div>
          </div>
          {resume && (
            <p data-testid="exam-resume-note" className="mt-4 rounded-[18px] bg-[#2B5CFF]/15 px-4 py-3 text-[13px] font-semibold">
              {t('Đang làm dở: {a} câu đã trả lời, đã làm {t}.', { a: Object.keys(resume.answers).length, t: formatClock(resume.elapsed * 1000) })}
              {exam ? ` ${t('Bài nghe đang dở sẽ phát lại từ đầu, và lượt này được ghi là bị gián đoạn.')}` : ''}
            </p>
          )}
          {paper.status === 'draft' && <p className="mt-4 rounded-[18px] bg-[#FF9F0A]/15 px-4 py-3 text-[13px] font-semibold">{t('Đây là đề thử nghiệm để xem trước giao diện; nội dung còn đang được duyệt.')}</p>}
          <button type="button" data-testid="exam-begin" onClick={begin} className={`${btn} fx-lift fx-glow mt-6 h-12 self-start bg-[#2B5CFF] px-7 text-[15px] text-white`}>
            <Play aria-hidden className="h-4 w-4" />
            {resume ? t('Làm tiếp') : t('Bắt đầu')}
          </button>
        </main>
      </div>
    );
  }

  /* ----- Kết quả ----- */
  if ((phase === 'result' || phase === 'review') && result) {
    const words = wrongWordIds(paper, result.wrongIds);
    const est = result.estimate;
    const addWords = () => {
      for (const id of words) StorageService.addMistypedWord(id);
      onStatsUpdate(StorageService.getStats());
      setWordsAdded(words.length);
    };
    const shown = rows.filter((r) => (partFilter === 'all' || r.part.id === partFilter) && (filter === 'wrong' ? answers[r.item.id] !== r.item.answer : filter === 'flag' ? flags.includes(r.item.id) : true));
    const reviewParts = [...new Set(rows.map((r) => r.part.id))];
    return (
      <div data-testid="exam-runner" data-phase={phase} className="min-h-screen bg-bg text-ink">
        {notch}
        {audioEl}
        <main className="mx-auto w-full max-w-[1100px] px-5 pb-12 pt-20">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="widget-label">{t('Kết quả')} · {exam ? t('Thi thật') : t('Luyện')}{resume && exam ? ` · ${t('Bị gián đoạn')}` : ''}</p>
              <h1 className="mt-1 text-[32px] font-extrabold leading-tight tracking-[-0.03em]">{title}</h1>
            </div>
            <div className="flex flex-wrap gap-2">
              {phase === 'result' ? (
                <button type="button" data-testid="exam-review" onClick={() => setPhase('review')} className={`${btn} bg-surface`}>
                  <ListChecks aria-hidden className="h-4 w-4" />
                  {t('Xem lại từng câu')}
                </button>
              ) : (
                <button type="button" onClick={() => setPhase('result')} className={`${btn} bg-surface`}>
                  <ArrowLeft aria-hidden className="h-4 w-4" />
                  {t('Kết quả')}
                </button>
              )}
              <button type="button" onClick={onExit} className={`${btn} fx-lift bg-[#2B5CFF] text-white`}>{t('Về phòng thi')}</button>
            </div>
          </div>

          {phase === 'result' ? (
            <div className="bento" data-testid="exam-result">
              <Widget tone="blue" className="c2 r2" i={0} label={t('Điểm')}>
                <div className="flex h-full flex-col">
                  <p className="widget-label">{est ? t('Điểm ước lượng') : t('Số câu đúng')}</p>
                  <div className="mt-3 flex items-center gap-6">
                    <Ring value={result.total ? result.correct / result.total : 0} size={132} stroke={14} color="#fff" track="rgb(255 255 255 / 0.25)" label={t('Tỉ lệ đúng')}>
                      <span className="text-[30px] font-extrabold tabular-nums">{pct(result)}%</span>
                    </Ring>
                    <div>
                      {est?.exam === 'toeic' ? (
                        <p data-testid="exam-toeic-score" className={`${est.approx ? 'text-[40px]' : 'text-[56px]'} font-extrabold leading-none tabular-nums`}>
                          {toeicText((est.total ?? est.listening ?? est.reading)!, est.approx, est.total !== undefined ? 'total' : 'section')}
                        </p>
                      ) : est?.exam === 'vstep' ? (
                        <p className="text-[18px] font-extrabold leading-snug">{t('Thang 10, chỉ tính Nghe và Đọc')}</p>
                      ) : (
                        <p className="text-[56px] font-extrabold leading-none tabular-nums">
                          {result.correct}
                          <span className="text-[24px] opacity-70">/{result.total}</span>
                        </p>
                      )}
                      <p className="mt-2 text-[14px] font-semibold text-white/80">
                        {est?.exam === 'toeic' && est.listening !== undefined && t('Nghe {n}', { n: toeicText(est.listening, est.approx, 'section') })}
                        {est?.exam === 'toeic' && est.listening !== undefined && est.reading !== undefined && ' · '}
                        {est?.exam === 'toeic' && est.reading !== undefined && t('Đọc {n}', { n: toeicText(est.reading, est.approx, 'section') })}
                        {!est && t('{c} câu đúng trên {n} câu', { c: result.correct, n: result.total })}
                      </p>
                    </div>
                  </div>
                  {est?.exam === 'vstep' && (
                    <div className="mt-6">
                      <VstepScale
                        skills={(['listening', 'reading'] as const).flatMap((id) => {
                          const score = est[id];
                          const tally = result.bySection[id];
                          return score === undefined || !tally ? [] : [{ id, score, tally }];
                        })}
                      />
                    </div>
                  )}
                  <dl className="mt-auto grid grid-cols-2 gap-2 pt-6 sm:grid-cols-4" data-testid="exam-result-stats">
                    {(
                      [
                        [t('Câu đúng'), result.correct],
                        [t('Câu sai'), result.answered - result.correct],
                        [t('Bỏ trống'), result.total - result.answered],
                        [t('Thời gian'), formatClock(elapsed * 1000)],
                      ] as const
                    ).map(([k, v]) => (
                      <div key={k} className="rounded-[18px] bg-white/12 px-3 py-2.5">
                        <dt className="text-[11px] font-bold uppercase tracking-[0.08em] text-white/70">{k}</dt>
                        <dd className="text-[22px] font-extrabold tabular-nums">{v}</dd>
                      </div>
                    ))}
                  </dl>
                  <p className="pt-4 text-[12px] font-medium text-white/75">
                    {est
                      ? est.exam === 'toeic' && est.approx
                        ? t('Đề ngắn chỉ cho khoảng điểm ước lượng, không phải điểm chính thức.')
                        : t('Điểm ước lượng theo số câu đúng, không phải điểm chính thức.')
                      : partId
                        ? t('Luyện từng phần không quy đổi điểm.')
                        : t('Đề ngắn: chưa đủ câu để quy đổi điểm.')}
                  </p>
                </div>
              </Widget>
              <Widget className="c2" i={1} label={t('Theo phần')}>
                <p className="widget-label">{t('Theo phần')}</p>
                <ul className="mt-3 space-y-3">
                  {Object.entries(result.byPart).map(([id, v]) => (
                    <li key={id}>
                      <p className="flex justify-between text-[14px] font-bold">
                        <span>{t(EXAM_PARTS[paper.exam].find((p) => p.id === id)?.title ?? id)}</span>
                        <span className="tabular-nums">{v.correct}/{v.total}</span>
                      </p>
                      <Bar pct={pct(v)} color={pct(v) >= 70 ? 'var(--ok)' : pct(v) >= 50 ? '#FF9F0A' : 'var(--bad)'} className="mt-1.5" label={id} />
                    </li>
                  ))}
                </ul>
              </Widget>
              <Widget className="c1" i={2} label={t('Theo dạng câu')}>
                <p className="widget-label">{t('Theo dạng câu')}</p>
                <ul className="mt-3 space-y-1.5 text-[13px] font-semibold">
                  {Object.entries(result.bySkill)
                    .sort((a, b) => pct(a[1]) - pct(b[1]))
                    .map(([id, v]) => (
                      <li key={id} className="flex justify-between gap-2">
                        <span className="truncate">{t(SKILL_LABEL[id] ?? id)}</span>
                        <span className={`tabular-nums ${pct(v) < 50 ? 'text-[var(--bad)]' : 'text-muted'}`}>{v.correct}/{v.total}</span>
                      </li>
                    ))}
                </ul>
              </Widget>
              <Widget className="c1" tone="yellow" i={3} label={t('Từ cần ôn')}>
                <p className="widget-label">{t('Từ cần ôn')}</p>
                <p className="mt-2 text-[44px] font-extrabold leading-none tabular-nums">{words.length}</p>
                <p className="mt-1 text-[13px] font-semibold opacity-75">{t('từ gắn với các câu sai')}</p>
                <button type="button" data-testid="exam-add-words" disabled={words.length === 0 || wordsAdded > 0} onClick={addWords} className={`${btn} mt-4 h-10 w-full bg-[#1C1400] text-[#FFD60A]`}>
                  <BookMarked aria-hidden className="h-4 w-4" />
                  {wordsAdded ? t('Đã thêm vào Sổ tay') : t('Thêm vào Sổ tay')}
                </button>
              </Widget>
            </div>
          ) : (
            <div data-testid="exam-review-list">
              <div role="group" aria-label={t('Lọc câu')} className="mb-4 flex flex-wrap gap-2">
                {(
                  [
                    ['all', t('Tất cả ({n})', { n: rows.length })],
                    ['wrong', t('Sai ({n})', { n: result.wrongIds.length })],
                    ['flag', t('Đã đánh dấu ({n})', { n: flags.length })],
                  ] as const
                ).map(([id, label]) => (
                  <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)} className={`h-10 rounded-full px-4 text-[13px] font-bold ${filter === id ? 'bg-[var(--pill-on-bg)] text-[var(--pill-on-fg)]' : 'bg-surface text-muted hover:text-ink'}`}>
                    {label}
                  </button>
                ))}
              </div>
              {reviewParts.length > 1 && (
                <div role="group" aria-label={t('Lọc theo phần')} data-testid="exam-review-parts" className="mb-4 flex flex-wrap gap-2">
                  {['all', ...reviewParts].map((id) => (
                    <button key={id} type="button" aria-pressed={partFilter === id} onClick={() => setPartFilter(id)} className={`h-9 rounded-full px-3.5 text-[12px] font-bold ${partFilter === id ? 'bg-[var(--pill-on-bg)] text-[var(--pill-on-fg)]' : 'bg-surface text-muted hover:text-ink'}`}>
                      {id === 'all' ? t('Mọi phần') : t(partInfo(id)?.title ?? id)}
                    </button>
                  ))}
                </div>
              )}
              {shown.length === 0 && <p data-testid="exam-review-empty" className="rounded-[26px] bg-surface p-5 text-[14px] font-medium text-muted">{t('Không có câu nào khớp bộ lọc.')}</p>}
              <ul className="space-y-3">
                {shown.map((r) => {
                  const mine = answers[r.item.id];
                  const ok = mine === r.item.answer;
                  const gi = groupOf.get(r.item.id) ?? 0;
                  return (
                    <li key={r.item.id} className="rounded-[26px] bg-surface p-5" data-testid="exam-review-item" data-ok={ok}>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`flex h-7 w-7 items-center justify-center rounded-full ${ok ? 'bg-[var(--ok)] text-[#04210F]' : 'bg-[var(--bad)] text-white'}`}>
                          {ok ? <Check aria-hidden className="h-4 w-4" /> : <X aria-hidden className="h-4 w-4" />}
                        </span>
                        <span className="text-[15px] font-extrabold">{t('Câu {n}', { n: r.no })}</span>
                        <span className="rounded-full bg-soft px-2.5 py-0.5 text-[11px] font-bold text-muted">{t(EXAM_PARTS[paper.exam].find((p) => p.id === r.part.id)?.title ?? r.part.title)}</span>
                        <span className="rounded-full bg-soft px-2.5 py-0.5 text-[11px] font-bold text-muted">{t(SKILL_LABEL[r.item.skill] ?? r.item.skill)}</span>
                        {mine === undefined && <span className="text-[12px] font-bold text-[var(--bad)]">{t('Bỏ trống')}</span>}
                        {r.item.audio && (
                          <button type="button" onClick={() => play(gi, { from0: true, until: r.item.audio!.end })} className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-full bg-soft px-3.5 text-[13px] font-bold">
                            <Headphones aria-hidden className="h-4 w-4" />
                            {t('Nghe lại')}
                          </button>
                        )}
                      </div>
                      {r.group.image && (
                        <figure className="mt-3">
                          {/* eslint-disable-next-line @next/next/no-img-element -- ảnh tĩnh trong gói đề */}
                          <img src={paperUrl(entry, r.group.image.file)} alt={t('Tranh của câu {n}', { n: r.no })} className="max-h-64 w-auto max-w-full rounded-[18px]" />
                          <figcaption className="mt-1 break-all text-[11px] font-medium text-muted">{t('Nguồn ảnh: {s}', { s: r.group.image.credit })}</figcaption>
                        </figure>
                      )}
                      {r.group.passage && (
                        <details className="mt-3">
                          <summary className="flex cursor-pointer items-center gap-1.5 text-[13px] font-bold text-muted">
                            <ChevronDown aria-hidden className="h-4 w-4" />
                            {t('Bài đọc, bảng')}
                          </summary>
                          <Passage text={r.group.passage} numbered={vstep} className="mt-2 rounded-[16px] bg-soft p-4" />
                        </details>
                      )}
                      {r.item.prompt && <p className="mt-3 text-[15px] font-bold">{r.item.prompt}</p>}
                      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                        {r.item.options.map((o, i) => (
                          <li key={i} className={`flex gap-2 rounded-[14px] border-2 px-3 py-2 text-[14px] font-medium ${i === r.item.answer ? 'border-[var(--ok)] bg-[var(--ok)]/10' : i === mine ? 'border-[var(--bad)] bg-[var(--bad)]/10' : 'border-transparent bg-soft'}`}>
                            <b>{LETTERS[i]}</b>
                            {o}
                          </li>
                        ))}
                      </ul>
                      <p className="mt-3 rounded-[16px] bg-soft px-4 py-3 text-[14px] font-medium">{r.item.explanationVi}</p>
                      {r.group.script && (
                        <details className="mt-3">
                          <summary className="flex cursor-pointer items-center gap-1.5 text-[13px] font-bold text-muted">
                            <ChevronDown aria-hidden className="h-4 w-4" />
                            {t('Lời thoại')}
                          </summary>
                          <Transcript group={r.group} />
                        </details>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </main>
      </div>
    );
  }

  /* ----- Làm bài ----- */
  const g = current;
  const dur = g?.group.audio?.end ?? 0;
  const status = !g?.group.audio
    ? null
    : exam
      ? playIdx === view
        ? 'playing'
        : playIdx === null || view < playIdx
          ? 'done'
          : 'waiting'
      : null;
  const groupIdxFirstReading = groups.findIndex((x) => x.section === 'reading');
  const tabs: PartTab[] = [];
  groups.forEach((x, gi) => {
    const no = passageNo.get(x.group.id);
    const key = no ? x.group.id : x.part.id;
    let tab = tabs[tabs.length - 1];
    if (!tab || tab.key !== key) {
      tab = { key, label: no ? t('Bài {n}', { n: no }) : t(partInfo(x.part.id)?.title ?? x.part.title).split(' · ')[0], section: x.section, first: gi, last: gi, done: 0, total: 0 };
      tabs.push(tab);
    }
    tab.last = gi;
    tab.total += x.rows.length;
    tab.done += x.rows.filter((r) => answers[r.item.id] !== undefined).length;
  });
  const secondsLeft = Math.max(0, totalSeconds - elapsed);
  const readingLength = paper.sections.filter((s) => s.id === 'reading').reduce((n, s) => n + s.seconds, 0);
  // Chỉ cảnh báo khi có giờ nộp cứng (đề có phần đọc) và phần nghe đã xong
  const warning = !exam || groupIdxFirstReading < 0 || listeningLeft ? null : secondsLeft <= 300 ? 5 : secondsLeft <= 600 && readingLength > 900 ? 10 : null;
  const sheetBlocks: { key: string; title: string; rows: Row[] }[] = [];
  for (const r of rows) {
    const no = passageNo.get(r.group.id);
    const key = no ? r.group.id : r.part.id;
    let block = sheetBlocks[sheetBlocks.length - 1];
    if (!block || block.key !== key) {
      block = { key, title: no ? t('Đọc · Bài {n}', { n: no }) : t(partInfo(r.part.id)?.title ?? r.part.title), rows: [] };
      sheetBlocks.push(block);
    }
    block.rows.push(r);
  }
  const unanswered = rows.filter((r) => answers[r.item.id] === undefined);
  const firstOpen = unanswered.find((r) => canView(groupOf.get(r.item.id) ?? 0));

  return (
    <div data-testid="exam-runner" data-phase="run" data-mode={mode} className="flex min-h-screen flex-col bg-bg text-ink">
      {notch}
      {audioEl}
      <header className="mx-auto flex w-full max-w-[1200px] flex-wrap items-center justify-between gap-3 px-5 pb-3 pt-16">
        <div className="flex min-w-0 items-center gap-3">
          <button type="button" aria-label={t('Thoát')} title={t('Thoát')} onClick={() => setConfirm('exit')} className={`${iconBtn} bg-surface`}>
            <X aria-hidden className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <p className="truncate text-[16px] font-extrabold">{title}</p>
            <p className="text-[12px] font-semibold text-muted">{exam ? t('Thi thật') : t('Luyện')} · {t('{a}/{n} câu đã làm', { a: answered, n: rows.length })}</p>
          </div>
        </div>
        <button type="button" data-testid="exam-submit" onClick={() => setConfirm('submit')} className={`${btn} fx-lift bg-[#2B5CFF] text-white`}>
          <Send aria-hidden className="h-4 w-4" />
          {exam ? t('Nộp bài') : t('Kết thúc')}
        </button>
      </header>

      {tabs.length > 1 && (
        <div className="mx-auto w-full max-w-[1200px] px-5 pb-3">
          <PartNav tabs={tabs} view={view} canView={canView} onGo={go} label={t('Các phần của đề')} />
        </div>
      )}
      {warning && (
        <div className="mx-auto w-full max-w-[1200px] px-5 pb-3">
          <p role="status" data-testid="exam-time-warning" data-minutes={warning} className={`rounded-[18px] px-4 py-3 text-[14px] font-bold ${warning === 5 ? 'bg-[var(--bad)]/18' : 'bg-[#FF9F0A]/18'}`}>
            {t('Còn dưới {m} phút. {n} câu chưa làm.', { m: warning, n: unanswered.length })}
          </p>
        </div>
      )}

      <main className="mx-auto grid w-full max-w-[1200px] flex-1 gap-4 px-5 pb-8 lg:grid-cols-[minmax(0,1fr)_300px]">
        {g && (
          // Bài đọc: văn bản cố định bên trái, câu hỏi bên phải (màn hình rộng)
          <section key={g.group.id} data-testid="exam-group" className={`island-in ${g.group.passage ? 'grid items-start gap-4 xl:grid-cols-2' : 'flex flex-col gap-4'}`}>
            <div className={`rounded-[28px] bg-surface p-5 ${g.group.passage ? 'xl:sticky xl:top-16 xl:max-h-[calc(100vh-5.5rem)] xl:overflow-y-auto' : ''}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="widget-label">{passageNo.get(g.group.id) ? t('Đọc · Bài {a}/{n}', { a: passageNo.get(g.group.id)!, n: passageNo.size }) : t(partInfo(g.part.id)?.title ?? g.part.title)}</p>
                <div className="flex items-center gap-3">
                  <p className="text-[12px] font-semibold text-muted">
                    {g.rows.length > 1 ? t('Câu {a}–{b}', { a: g.rows[0].no, b: g.rows[g.rows.length - 1].no }) : t('Câu {n}', { n: g.rows[0].no })}
                  </p>
                  {g.group.passage && (
                    <div role="group" aria-label={t('Cỡ chữ bài đọc')} className="flex items-center gap-1 rounded-full bg-soft p-1">
                      <button type="button" data-testid="exam-text-smaller" aria-label={t('Chữ nhỏ hơn')} title={t('Chữ nhỏ hơn')} disabled={textSize === 0} onClick={() => resize(-1)} className="h-8 w-9 rounded-full text-[12px] font-extrabold disabled:opacity-35">A−</button>
                      <button type="button" data-testid="exam-text-larger" aria-label={t('Chữ lớn hơn')} title={t('Chữ lớn hơn')} disabled={textSize === TEXT_SIZES.length - 1} onClick={() => resize(1)} className="h-8 w-9 rounded-full text-[15px] font-extrabold disabled:opacity-35">A+</button>
                    </div>
                  )}
                </div>
              </div>
              <p className="mt-1.5 text-[13px] font-medium text-muted">{g.part.directionsVi}</p>

              {g.group.image && (
                // eslint-disable-next-line @next/next/no-img-element -- ảnh tĩnh trong gói đề, app xuất tĩnh
                <img data-testid="exam-image" src={paperUrl(entry, g.group.image.file)} alt={t('Tranh của câu {n}', { n: g.rows[0].no })} className="mx-auto mt-3 max-h-[30vh] w-auto max-w-full rounded-[20px] object-contain" />
              )}

              {g.group.audio && (
                <div className="mt-4 rounded-[20px] bg-soft p-4" data-testid="exam-audio-panel" data-status={status ?? audio.state}>
                  {exam ? (
                    <div className="flex items-center gap-3">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#2B5CFF] text-white">
                        <Headphones aria-hidden className="h-5 w-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-2 text-[14px] font-bold">
                          {status === 'playing' ? (audio.state === 'error' ? t('Không phát được âm thanh') : t('Đang phát')) : status === 'done' ? t('Bài nghe này đã phát xong') : t('Chưa tới lượt bài nghe này')}
                          {status === 'playing' && audio.state === 'playing' && <Waveform beat={0} />}
                        </p>
                        <Bar pct={status === 'done' ? 100 : status === 'playing' && dur ? (audio.pos / dur) * 100 : 0} color="#2B5CFF" className="mt-2" label={t('Tiến độ bài nghe')} />
                      </div>
                      {status === 'playing' && audio.state === 'error' && (
                        <button type="button" onClick={() => play(view)} className={`${btn} h-10 bg-surface`}>{t('Thử lại')}</button>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        data-testid="exam-play"
                        aria-label={audio.state === 'playing' ? t('Tạm dừng') : t('Phát')}
                        onClick={() => (audio.state === 'playing' ? el.current?.pause() : play(view))}
                        className="fx-icon flex h-12 w-12 items-center justify-center rounded-full bg-[#2B5CFF] text-white"
                      >
                        {audio.state === 'playing' ? <Pause aria-hidden className="h-5 w-5" /> : <Play aria-hidden className="h-5 w-5" />}
                      </button>
                      <button type="button" aria-label={t('Nghe lại từ đầu')} title={t('Nghe lại từ đầu')} onClick={() => play(view, { from0: true })} className={`${iconBtn} bg-surface`}>
                        <RotateCcw aria-hidden className="h-4 w-4" />
                      </button>
                      <div className="min-w-[140px] flex-1">
                        <Bar pct={dur ? (audio.pos / dur) * 100 : 0} color="#2B5CFF" label={t('Tiến độ bài nghe')} />
                        <p className="mt-1 text-[11px] font-semibold tabular-nums text-muted">
                          {formatClock(audio.pos * 1000)} / {formatClock(dur * 1000)}
                        </p>
                      </div>
                      <div role="group" aria-label={t('Tốc độ')} className="flex items-center gap-1 rounded-full bg-surface p-1">
                        <Gauge aria-hidden className="ml-1.5 h-4 w-4 text-muted" />
                        {SPEEDS.map((s) => (
                          <button
                            key={s}
                            type="button"
                            aria-pressed={speed === s}
                            onClick={() => {
                              setSpeed(s);
                              if (el.current) el.current.playbackRate = s;
                            }}
                            className={`h-8 rounded-full px-2.5 text-[12px] font-bold tabular-nums ${speed === s ? 'bg-[var(--pill-on-bg)] text-[var(--pill-on-fg)]' : 'text-muted'}`}
                          >
                            {s}×
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {g.group.passage && <Passage testId="exam-passage" text={g.group.passage} numbered={vstep} size={TEXT_SIZES[textSize]} className="mt-4 rounded-[20px] bg-soft p-5" />}
              {/* Chế độ luyện: xem lời thoại sau khi đã trả lời hết nhóm câu */}
              {!exam && g.group.script && g.rows.every((r) => answers[r.item.id] !== undefined) && (
                <div className="mt-3">
                  <button type="button" onClick={() => setTranscript((v) => !v)} className="inline-flex items-center gap-1.5 text-[13px] font-bold text-muted hover:text-ink">
                    <ChevronDown aria-hidden className={`h-4 w-4 transition ${transcript ? 'rotate-180' : ''}`} />
                    {transcript ? t('Ẩn lời thoại') : t('Xem lời thoại')}
                  </button>
                  {transcript && <Transcript group={g.group} />}
                </div>
              )}
            </div>

            <div className="flex min-w-0 flex-col gap-4">
            {g.rows.map((r) => {
              const mine = answers[r.item.id];
              const revealed = !exam && mine !== undefined;
              const hideText = r.item.spokenOptions && !revealed;
              return (
                <div key={r.item.id} data-testid="exam-item" className="rounded-[28px] bg-surface p-5">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-[16px] font-extrabold">
                      <span className="mr-2 text-muted">{r.no}.</span>
                      {r.item.prompt ?? (!r.item.spokenOptions ? '' : g.group.image ? t('Chọn câu mô tả đúng bức tranh.') : t('Chọn câu đáp phù hợp với câu bạn vừa nghe.'))}
                    </p>
                    <button type="button" aria-pressed={flags.includes(r.item.id)} aria-label={t('Đánh dấu câu {n}', { n: r.no })} title={t('Đánh dấu để xem lại (F)')} onClick={() => toggleFlag(r.item.id)} className={`${iconBtn} shrink-0 ${flags.includes(r.item.id) ? 'bg-[#FF9F0A] text-[#2A1700]' : 'bg-soft'}`}>
                      <Flag aria-hidden className="h-4 w-4" />
                    </button>
                  </div>
                  <div role="radiogroup" aria-label={t('Đáp án câu {n}', { n: r.no })} className={`mt-3 grid gap-2 ${hideText ? (r.item.options.length === 4 ? 'grid-cols-4 sm:max-w-md' : 'grid-cols-3 sm:max-w-sm') : g.group.passage ? '' : 'sm:grid-cols-2'}`}>
                    {r.item.options.map((o, i) => {
                      const picked = mine === i;
                      const state = revealed ? (i === r.item.answer ? 'right' : picked ? 'wrong' : 'idle') : picked ? 'picked' : 'idle';
                      return (
                        <button
                          key={i}
                          type="button"
                          role="radio"
                          aria-checked={picked}
                          data-testid="exam-option"
                          data-state={state}
                          onClick={() => choose(r.item.id, i)}
                          className={`flex min-h-12 items-center gap-3 rounded-[16px] border-2 px-4 py-2.5 text-left text-[15px] font-semibold transition ${hideText ? 'justify-center' : ''} ${
                            state === 'right' ? 'border-[var(--ok)] bg-[var(--ok)]/15' : state === 'wrong' ? 'border-[var(--bad)] bg-[var(--bad)]/15' : state === 'picked' ? 'border-transparent bg-[var(--pill-on-bg)] text-[var(--pill-on-fg)]' : 'border-transparent bg-soft hover:brightness-110'
                          }`}
                        >
                          <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[13px] font-extrabold ${state === 'picked' ? 'bg-white/20' : 'bg-surface'}`}>{LETTERS[i]}</span>
                          {!hideText && <span>{o}</span>}
                        </button>
                      );
                    })}
                  </div>
                  {revealed && (
                    <p data-testid="exam-explain" className={`mt-3 rounded-[16px] px-4 py-3 text-[14px] font-medium ${mine === r.item.answer ? 'bg-[var(--ok)]/10' : 'bg-[var(--bad)]/10'}`}>
                      <b>{mine === r.item.answer ? t('Chính xác.') : t('Chưa đúng: đáp án {x}.', { x: LETTERS[r.item.answer] })}</b> {r.item.explanationVi}
                    </p>
                  )}
                </div>
              );
            })}

            <div className="flex items-center justify-between gap-3">
              <button type="button" data-testid="exam-prev" onClick={() => go(view - 1)} disabled={view === 0 || !canView(view - 1)} className={`${btn} bg-surface`}>
                <ArrowLeft aria-hidden className="h-4 w-4" />
                {t('Trước')}
              </button>
              {exam && listeningLeft && g.section === 'listening' && playIdx !== null && view < playIdx && (
                <button type="button" onClick={() => setView(playIdx)} className={`${btn} bg-[#2B5CFF]/15 text-[#2B5CFF]`}>
                  {t('Về bài đang phát')}
                </button>
              )}
              <button type="button" data-testid="exam-next" onClick={() => go(view + 1)} disabled={view >= groups.length - 1 || !canView(view + 1)} className={`${btn} bg-surface`}>
                {t('Tiếp')}
                <ArrowRight aria-hidden className="h-4 w-4" />
              </button>
            </div>
            {exam && !listeningLeft && groupIdxFirstReading < 0 && (
              <p data-testid="exam-listening-done" className="rounded-[20px] bg-[var(--ok)]/12 px-5 py-4 text-[14px] font-semibold">
                {t('Phần nghe đã kết thúc. Kiểm tra lại các câu đã đánh dấu rồi bấm Nộp bài.')}
              </p>
            )}
            </div>
          </section>
        )}

        <aside className="lg:sticky lg:top-16 lg:self-start" data-testid="exam-sheet">
          <div className="rounded-[28px] bg-surface p-5">
            <p className="widget-label">{t('Phiếu trả lời')}</p>
            {sheetBlocks.map((block) => (
              <div key={block.key} className="mt-3">
                <p className="mb-1.5 text-[12px] font-bold text-muted">{block.title}</p>
                <div className="grid grid-cols-6 gap-1.5">
                  {block.rows.map((r) => {
                    const gi = groupOf.get(r.item.id) ?? 0;
                    const mine = answers[r.item.id];
                    const done = mine !== undefined;
                    const right = !exam && done && mine === r.item.answer;
                    const wrong = !exam && done && mine !== r.item.answer;
                    return (
                      <button
                        key={r.item.id}
                        type="button"
                        disabled={!canView(gi)}
                        onClick={() => go(gi)}
                        aria-label={t('Câu {n}', { n: r.no })}
                        className={`relative flex h-9 items-center justify-center rounded-full text-[12px] font-bold tabular-nums transition disabled:opacity-35 ${gi === view ? 'ring-2 ring-[#2B5CFF]' : ''} ${
                          right ? 'bg-[var(--ok)] text-[#04210F]' : wrong ? 'bg-[var(--bad)] text-white' : done ? 'bg-[var(--pill-on-bg)] text-[var(--pill-on-fg)]' : 'bg-soft text-muted'
                        }`}
                      >
                        {r.no}
                        {flags.includes(r.item.id) && <i aria-hidden className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-[#FF9F0A]" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
            <p className="mt-4 text-[11px] font-medium text-muted">{t('Phím 1–4 hoặc A–D để chọn, F để đánh dấu, ← → để chuyển bài.')}</p>
          </div>
        </aside>
      </main>

      {confirm && (
        <div role="dialog" aria-modal="true" aria-label={confirm === 'submit' ? t('Nộp bài') : t('Thoát')} className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-[28px] bg-bg p-6 text-ink shadow-2xl">
            <h2 className="text-[22px] font-extrabold">{confirm === 'submit' ? (exam ? t('Nộp bài?') : t('Kết thúc lượt luyện?')) : t('Thoát khỏi bài làm?')}</h2>
            <p className="mt-2 text-[14px] font-medium text-muted">
              {confirm === 'submit'
                ? rows.length - answered > 0
                  ? t('Còn {n} câu chưa làm. Câu bỏ trống tính là sai.', { n: rows.length - answered })
                  : t('Bạn đã làm hết các câu.')
                : t('Bài làm này sẽ không được lưu.')}
            </p>
            {confirm === 'submit' && unanswered.length > 0 && (
              <div data-testid="exam-unanswered" className="mt-3">
                <ul className="space-y-1 rounded-[16px] bg-surface px-4 py-3 text-[13px] font-semibold">
                  {tabs.filter((x) => x.done < x.total).map((x) => (
                    <li key={x.key} className="flex justify-between gap-3">
                      <span>{x.label}</span>
                      <span className="tabular-nums text-muted">{t('còn {n} câu', { n: x.total - x.done })}</span>
                    </li>
                  ))}
                </ul>
                {firstOpen && (
                  <button
                    type="button"
                    data-testid="exam-goto-open"
                    onClick={() => {
                      setConfirm(null);
                      go(groupOf.get(firstOpen.item.id) ?? 0);
                    }}
                    className="mt-2 text-[13px] font-bold text-[var(--accent)]"
                  >
                    {t('Tới câu {n}, câu đầu tiên chưa làm', { n: firstOpen.no })}
                  </button>
                )}
              </div>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setConfirm(null)} className={`${btn} bg-surface`}>{t('Ở lại')}</button>
              <button
                type="button"
                data-testid="exam-confirm"
                onClick={() => {
                  if (confirm === 'submit') submit();
                  else {
                    el.current?.pause();
                    clearDraft();
                    onExit();
                  }
                }}
                className={`${btn} ${confirm === 'submit' ? 'bg-[#2B5CFF] text-white' : 'bg-[var(--bad)] text-white'}`}
              >
                {confirm === 'submit' ? (exam ? t('Nộp bài') : t('Kết thúc')) : t('Thoát')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const Transcript: React.FC<{ group: ItemGroup }> = ({ group }) => {
  const { t } = useLocale();
  return (
    <div className="mt-2 space-y-1.5 rounded-[16px] bg-soft p-4 text-[14px]">
      {group.script?.map((l, i) => (
        <p key={i} className={l.voice === 'narrator' ? 'text-muted' : ''}>
          <span className="mr-2 inline-block min-w-10 text-[11px] font-bold uppercase text-muted">{t(VOICE_LABEL[l.voice] ?? l.voice)}</span>
          {l.text}
        </p>
      ))}
    </div>
  );
};
