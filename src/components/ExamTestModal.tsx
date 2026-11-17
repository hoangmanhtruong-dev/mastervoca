'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useDialog } from '@/hooks/useDialog';
import { useLocale } from '@/i18n/LocaleProvider';
import { buildExamTest, scoreExamTest, SECONDS_PER_QUESTION, type ExamQuestion, type ExamResult } from '@/lib/examTest';
import type { Topic } from '@/types/vocab';
import { soundService } from '@/services/soundService';
import { Bar, Ring } from '@/components/widgets/primitives';
import { ArrowLeft, ArrowRight, Check, Clock, Flag, Volume2, X } from 'lucide-react';

interface ExamTestModalProps {
  title: string;
  /** Các chủ đề tạo đề (Free: chỉ chủ đề mở; Pro: cả bộ) */
  topics: Topic[];
  size: number;
  onFinish: (result: ExamResult, questions: ExamQuestion[], elapsedMs: number) => void;
  onClose: () => void;
}

const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
const LETTERS = ['A', 'B', 'C', 'D'];

/** Bài thi thử từ vựng theo kỳ thi: có giờ, đánh dấu câu, nộp bài, xem lại; điểm và chủ đề cần ôn */
export const ExamTestModal: React.FC<ExamTestModalProps> = ({ title, topics, size, onFinish, onClose }) => {
  const { t } = useLocale();
  const dialogRef = useDialog(onClose);
  const [attempt, setAttempt] = useState(0);
  const questions = useMemo(() => buildExamTest(topics, `test-${attempt}-${topics.length}`, size), [topics, attempt, size]);
  const total = questions.length * SECONDS_PER_QUESTION;

  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<(number | undefined)[]>([]);
  const [flags, setFlags] = useState<Set<number>>(new Set());
  const [left, setLeft] = useState(total);
  const [result, setResult] = useState<ExamResult | null>(null);
  const [confirming, setConfirming] = useState(false);
  const startedAt = useRef(0);
  const finishRef = useRef(onFinish);
  useEffect(() => {
    finishRef.current = onFinish;
  });

  // Đề mới: về trạng thái ban đầu (điều chỉnh state theo props khi `attempt` đổi, không dùng effect)
  const [seenAttempt, setSeenAttempt] = useState(attempt);
  if (seenAttempt !== attempt) {
    setSeenAttempt(attempt);
    setIndex(0);
    setAnswers([]);
    setFlags(new Set());
    setLeft(total);
    setResult(null);
    setConfirming(false);
  }

  useEffect(() => {
    startedAt.current = Date.now();
  }, [attempt]);

  const submit = React.useCallback(() => {
    const r = scoreExamTest(questions, answers);
    setResult(r);
    setConfirming(false);
    finishRef.current(r, questions, Date.now() - startedAt.current);
  }, [questions, answers]);

  // Đồng hồ đếm ngược; hết giờ tự nộp
  useEffect(() => {
    if (result || questions.length === 0) return;
    const id = setInterval(() => setLeft((s) => s - 1), 1000);
    return () => clearInterval(id);
  }, [result, questions.length, attempt]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- hết giờ thì tự nộp bài (đồng bộ với đồng hồ)
    if (!result && questions.length > 0 && left <= 0) submit();
  }, [left, result, questions.length, submit]);

  const q = questions[index];
  const answeredCount = answers.filter((a) => a !== undefined).length;
  const pick = (i: number) => setAnswers((cur) => {
    const next = [...cur];
    next[index] = i;
    return next;
  });
  const toggleFlag = () => setFlags((f) => {
    const n = new Set(f);
    if (n.has(index)) n.delete(index);
    else n.add(index);
    return n;
  });

  const btn = 'inline-flex h-11 items-center justify-center gap-2 rounded-full px-5 text-[14px] font-semibold transition active:scale-95 disabled:opacity-40';
  const shell = 'fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm outline-none sm:items-center sm:p-4';
  const card = 'flex max-h-[94vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-[36px] bg-bg text-ink shadow-2xl sm:rounded-[36px]';

  if (questions.length === 0) {
    return (
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} className={shell}>
        <div className={`${card} p-8 text-center`}>
          <p className="text-[16px] font-semibold">{t('Chưa đủ từ để tạo đề. Hãy mở thêm chủ đề.')}</p>
          <button type="button" onClick={onClose} className={`${btn} mx-auto mt-5 bg-surface`}>
            {t('Đóng')}
          </button>
        </div>
      </div>
    );
  }

  // ---------- Kết quả ----------
  if (result) {
    return (
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={t('Kết quả đề {title}', { title })} tabIndex={-1} className={shell}>
        <div className={card}>
          <div className="flex items-start justify-between gap-3 px-6 pb-3 pt-6 sm:px-8 sm:pt-8">
            <div className="min-w-0">
              <p className="widget-label">{title}</p>
              <h2 className="mt-1 text-[28px] font-extrabold leading-tight tracking-[-0.03em]">{t('Kết quả')}</h2>
            </div>
            <button type="button" onClick={onClose} aria-label={t('Đóng')} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface transition hover:bg-soft active:scale-95">
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="overflow-y-auto px-6 pb-6 pt-2 sm:px-8 sm:pb-8">
            <div className="flex flex-wrap items-center gap-6 rounded-[26px] bg-surface p-5" data-testid="test-score">
              <Ring value={result.pct / 100} size={104} stroke={11} color={result.pct >= 60 ? 'var(--ok)' : 'var(--accent)'} label={`${result.pct}%`}>
                <span className="widget-num text-[26px]">{result.pct}%</span>
              </Ring>
              <div>
                <p className="text-[22px] font-extrabold tracking-[-0.02em]">{t('{c}/{n} câu đúng', { c: result.correct, n: result.total })}</p>
                <p className="mt-1 text-[13px] font-medium text-muted">{t('Bỏ trống {n} câu', { n: result.total - result.answered })}</p>
                <p className="mt-2 max-w-md text-[12px] font-medium text-muted">{t('Đề luyện từ vựng theo định dạng, không phải đề thi thật và không quy đổi điểm.')}</p>
              </div>
            </div>

            <h3 className="mb-2 mt-6 text-[15px] font-extrabold">{t('Điểm theo chủ đề')}</h3>
            <ul className="space-y-2" data-testid="test-topics">
              {result.byTopic.map((tp) => (
                <li key={tp.topicId} className="rounded-[20px] bg-surface px-4 py-3" data-weak={tp.pct < 60}>
                  <div className="flex items-center justify-between gap-2 text-[13px] font-semibold">
                    <span className="truncate">{tp.topicName}</span>
                    <span className={`shrink-0 tabular-nums ${tp.pct < 60 ? 'text-bad' : 'text-muted'}`}>
                      {tp.correct}/{tp.total}
                    </span>
                  </div>
                  <Bar pct={tp.pct} color={tp.pct < 60 ? 'var(--bad)' : 'var(--ok)'} className="mt-2" label={tp.topicName} />
                </li>
              ))}
            </ul>
            {result.weak.length > 0 && <p className="mt-3 text-[13px] font-medium text-muted">{t('Các từ làm sai đã được thêm vào Sổ tay để ôn lại.')}</p>}

            <h3 className="mb-2 mt-6 text-[15px] font-extrabold">{t('Xem lại từng câu')}</h3>
            <ol className="space-y-2" data-testid="test-review">
              {questions.map((qq, i) => {
                const a = answers[i];
                const ok = a === qq.answer;
                return (
                  <li key={qq.id} data-correct={ok} className="rounded-[20px] bg-surface px-4 py-3">
                    <p className="flex items-start gap-2 text-[14px] font-semibold">
                      <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-white ${ok ? 'bg-ok' : 'bg-bad'}`}>{ok ? <Check aria-hidden className="h-3 w-3" /> : <X aria-hidden className="h-3 w-3" />}</span>
                      <span>
                        {i + 1}. {qq.word.word} <span className="font-medium text-muted">· {qq.word.vietnamese}</span>
                      </span>
                    </p>
                    {!ok && (
                      <p className="mt-1 pl-7 text-[12px] font-medium text-muted">
                        {a === undefined ? t('Bạn bỏ trống câu này.') : t('Bạn chọn: {w}', { w: qq.options[a] })}
                      </p>
                    )}
                    <p className="mt-1 pl-7 text-[12px] font-medium text-muted">{qq.word.example}</p>
                  </li>
                );
              })}
            </ol>

            <div className="mt-6 flex flex-wrap justify-between gap-3">
              <button type="button" onClick={onClose} className={`${btn} bg-surface`}>
                {t('Đóng')}
              </button>
              <button type="button" data-testid="retake" onClick={() => setAttempt((n) => n + 1)} className={`${btn} bg-[#2B5CFF] text-white shadow-[0_8px_22px_-8px_rgba(43,92,255,0.8)] hover:brightness-110`}>
                {t('Làm đề khác')}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ---------- Đang làm bài ----------
  const typeLabel = q.type === 'cloze' ? t('Chọn từ điền vào chỗ trống') : q.type === 'definition' ? t('Chọn từ có nghĩa tiếng Anh này') : t('Chọn từ có nghĩa tiếng Việt này');
  return (
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} className={shell}>
      <div className={card}>
        <div className="flex items-center justify-between gap-3 px-6 pb-3 pt-6 sm:px-8 sm:pt-8">
          <div className="min-w-0">
            <p className="widget-label">{title}</p>
            <p className="mt-1 text-[15px] font-bold tabular-nums">{t('Câu {n}/{m}', { n: index + 1, m: questions.length })}</p>
          </div>
          <div className="flex items-center gap-2">
            <span data-testid="timer" className={`inline-flex h-11 items-center gap-1.5 rounded-full bg-surface px-4 text-[15px] font-bold tabular-nums ${left <= 60 ? 'text-bad' : ''}`}>
              <Clock aria-hidden className="h-4 w-4" />
              {mmss(Math.max(0, left))}
            </span>
            <button type="button" onClick={onClose} aria-label={t('Đóng')} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface transition hover:bg-soft active:scale-95">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="overflow-y-auto px-6 pb-6 pt-1 sm:px-8 sm:pb-8">
          <Bar pct={(answeredCount / questions.length) * 100} color="var(--accent)" label={t('Đã trả lời')} />
          <ul className="mt-3 flex flex-wrap gap-1.5" aria-label={t('Danh sách câu hỏi')}>
            {questions.map((_, i) => (
              <li key={i}>
                <button
                  type="button"
                  data-testid="q-dot"
                  data-answered={answers[i] !== undefined}
                  data-flagged={flags.has(i)}
                  aria-current={i === index ? 'true' : undefined}
                  aria-label={t('Câu {n}', { n: i + 1 })}
                  onClick={() => setIndex(i)}
                  className={`h-8 w-8 rounded-full text-[12px] font-bold tabular-nums transition ${i === index ? 'bg-[var(--pill-on-bg)] text-[var(--pill-on-fg)]' : flags.has(i) ? 'bg-[#FF9F0A] text-[#1C1400]' : answers[i] !== undefined ? 'bg-[var(--accent)] text-white' : 'bg-surface text-muted hover:text-ink'}`}
                >
                  {i + 1}
                </button>
              </li>
            ))}
          </ul>

          <p className="mt-6 text-[12px] font-semibold text-muted">{typeLabel}</p>
          <p data-testid="prompt" className="mt-2 text-[22px] font-bold leading-snug tracking-[-0.01em]">
            {q.prompt}
          </p>
          {q.type !== 'cloze' && (
            <button type="button" onClick={() => soundService.speakWord(q.prompt)} aria-label={t('Nghe')} className="mt-2 inline-flex h-8 items-center gap-1.5 rounded-full bg-soft px-3 text-[12px] font-semibold text-muted hover:text-ink" hidden={q.type === 'meaning'}>
              <Volume2 aria-hidden className="h-3.5 w-3.5" />
              {t('Nghe')}
            </button>
          )}

          <div role="radiogroup" aria-label={t('Đáp án')} className="mt-5 grid gap-2.5 sm:grid-cols-2">
            {q.options.map((o, i) => {
              const on = answers[index] === i;
              return (
                <button
                  key={o + i}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  data-testid="option"
                  onClick={() => pick(i)}
                  className={`flex min-h-14 items-center gap-3 rounded-[20px] px-4 py-3 text-left text-[16px] font-semibold transition active:scale-[0.98] ${on ? 'bg-[var(--pill-on-bg)] text-[var(--pill-on-fg)]' : 'bg-surface hover:bg-soft'}`}
                >
                  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[12px] font-bold ${on ? 'bg-white/20' : 'bg-soft text-muted'}`}>{LETTERS[i]}</span>
                  {o}
                </button>
              );
            })}
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-2">
              <button type="button" onClick={() => setIndex((i) => Math.max(0, i - 1))} disabled={index === 0} className={`${btn} bg-surface`}>
                <ArrowLeft aria-hidden className="h-4 w-4" />
                {t('Câu trước')}
              </button>
              <button type="button" data-testid="flag" aria-pressed={flags.has(index)} onClick={toggleFlag} className={`${btn} ${flags.has(index) ? 'bg-[#FF9F0A] text-[#1C1400]' : 'bg-surface text-muted'}`}>
                <Flag aria-hidden className="h-4 w-4" />
                {t('Đánh dấu')}
              </button>
            </div>
            {index < questions.length - 1 ? (
              <button type="button" data-testid="next" onClick={() => setIndex((i) => i + 1)} className={`${btn} bg-[var(--pill-on-bg)] text-[var(--pill-on-fg)]`}>
                {t('Câu sau')}
                <ArrowRight aria-hidden className="h-4 w-4" />
              </button>
            ) : (
              <button type="button" data-testid="submit" onClick={() => setConfirming(true)} className={`${btn} bg-[#2B5CFF] text-white shadow-[0_8px_22px_-8px_rgba(43,92,255,0.8)] hover:brightness-110`}>
                {t('Nộp bài')}
              </button>
            )}
          </div>

          {index < questions.length - 1 && (
            <div className="mt-3 text-right">
              <button type="button" data-testid="submit-early" onClick={() => setConfirming(true)} className="rounded-full px-1 text-[13px] font-semibold text-accent hover:underline">
                {t('Nộp bài sớm')}
              </button>
            </div>
          )}

          {confirming && (
            <div role="alertdialog" aria-label={t('Xác nhận nộp bài')} className="mt-5 rounded-[26px] bg-soft p-5" data-testid="confirm">
              <p className="text-[15px] font-bold">{t('Nộp bài ngay?')}</p>
              <p className="mt-1 text-[13px] font-medium text-muted">
                {t('Bạn đã trả lời {a}/{n} câu.', { a: answeredCount, n: questions.length })}
                {flags.size > 0 ? ` ${t('{f} câu đang được đánh dấu.', { f: flags.size })}` : ''}
              </p>
              <div className="mt-3 flex gap-2">
                <button type="button" onClick={() => setConfirming(false)} className={`${btn} bg-surface`}>
                  {t('Làm tiếp')}
                </button>
                <button type="button" data-testid="confirm-submit" onClick={submit} className={`${btn} bg-[#2B5CFF] text-white`}>
                  {t('Nộp bài')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
