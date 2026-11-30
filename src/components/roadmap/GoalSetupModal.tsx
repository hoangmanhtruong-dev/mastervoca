'use client';

import React, { useMemo, useState } from 'react';
import type { LevelBand, Topic } from '@/types/vocab';
import { useDialog } from '@/hooks/useDialog';
import { useLocale } from '@/i18n/LocaleProvider';
import { BAND_COLOR, BAND_LABEL } from '@/config/bandColors';
import { addDays, localDateString } from '@/lib/dates';
import {
  BAND_ORDER,
  GOAL_MINUTES,
  GOAL_OPTIONS,
  GOAL_PACKS,
  WORDS_PER_DAY,
  buildRoadmap,
  clampTarget,
  estimateBand,
  placementQuiz,
  type GoalKind,
  type GoalPack,
  type GoalMinutes,
  type LearningGoal,
} from '@/lib/roadmap';
import { packKind, TARGETS } from '@/lib/onboarding';
import { targetText } from '@/lib/exam/target';
import { FREE_EXAM_TOPICS_PER_EXAM } from '@/config/pricing';
import { ArrowLeft, ArrowRight, Check, Target, X } from 'lucide-react';

interface GoalSetupModalProps {
  topics: Topic[];
  completedWordIds: readonly string[];
  /** Mục tiêu hiện có (đổi mục tiêu) */
  existing?: LearningGoal;
  /** Gợi ý ban đầu khi chưa có mục tiêu (theo thế giới của hồ sơ) */
  initialKind?: GoalKind;
  initialMinutes?: GoalMinutes;
  /** Cho chọn bộ thi và bộ chuyên ngành (chỉ hồ sơ người lớn, giống onboarding) */
  allowPacks?: boolean;
  onSave: (goal: LearningGoal) => void;
  onClose: () => void;
}

/** Nhãn và mô tả từng mục tiêu */
export const GOAL_TEXT: Record<GoalKind, { title: string; desc: string }> = {
  basic: { title: 'Nền tảng vững', desc: 'Từ vựng nhập môn cho người mới bắt đầu (A1–A2)' },
  talk: { title: 'Giao tiếp tự tin', desc: 'Du lịch, công việc, đời sống hằng ngày (B1)' },
  ielts65: { title: 'IELTS 5.5 – 6.5', desc: 'Từ vựng học thuật cho Writing và Speaking (B2)' },
  ielts8: { title: 'IELTS 7.0+', desc: 'Từ vựng chuyên sâu cấp cao (C1–C2)' },
};

/** Tên mục tiêu để hiển thị: mục tiêu theo bộ thi/chuyên ngành thì là tên bộ đó */
export const PACK_TITLE: Record<GoalPack, string> = { toeic: 'Luyện thi TOEIC', ielts: 'Luyện thi IELTS', vstep: 'Luyện thi VSTEP', it: 'Tiếng Anh ngành IT', email: 'Email công việc', finance: 'Tiếng Anh tài chính' };
export const goalTitleKey = (goal: Pick<LearningGoal, 'kind' | 'pack'>): string => (goal.pack ? PACK_TITLE[goal.pack] : GOAL_TEXT[goal.kind].title);

const BAND_DESC: Record<LevelBand, string> = {
  '0-3.0': 'Mình mới bắt đầu',
  '3.5-5.0': 'Mình giao tiếp được các chủ đề quen thuộc',
  '5.5-6.5': 'Mình đọc được văn bản học thuật',
  '7.0-8.0': 'Mình đã khá vững, muốn học từ nâng cao',
};

type Step = 'goal' | 'level' | 'time';
type LevelPhase = 'choose' | 'quiz' | 'result';

/** Thiết lập mục tiêu 3 bước (mục tiêu → trình độ hiện tại → thời gian) để tạo lộ trình */
export const GoalSetupModal: React.FC<GoalSetupModalProps> = ({ topics, completedWordIds, existing, initialKind, initialMinutes, allowPacks = true, onSave, onClose }) => {
  const { t, meaning } = useLocale();
  const dialogRef = useDialog(onClose);
  const today = localDateString();

  const [step, setStep] = useState<Step>('goal');
  const [chosenKind, setKind] = useState<GoalKind>(existing?.kind ?? initialKind ?? 'ielts65');
  const [pack, setPack] = useState<GoalPack | null>(existing?.pack ?? null);
  const [aim, setAim] = useState<number | null>(existing?.targetScore ?? existing?.targetLevel ?? null);
  const [start, setStart] = useState<LevelBand>(existing?.start ?? '0-3.0');
  const [minutes, setMinutes] = useState<GoalMinutes>(existing?.minutes ?? initialMinutes ?? 10);
  const [examDate, setExamDate] = useState(existing?.examDate ?? '');

  const [phase, setPhase] = useState<LevelPhase>('choose');
  const [attempt, setAttempt] = useState(0);
  const [answers, setAnswers] = useState<number[]>([]);
  const quiz = useMemo(() => placementQuiz(topics, meaning, `placement-${attempt}`), [topics, meaning, attempt]);

  const kind = pack ? packKind(pack, start) : chosenKind;
  const target = clampTarget(start, GOAL_OPTIONS.find((o) => o.kind === kind)!.target);
  const setAt = existing?.setAt ?? today;
  const goal = useMemo<LearningGoal>(
    () => ({
      kind,
      start,
      target,
      minutes,
      ...(examDate > today ? { examDate } : {}),
      setAt,
      ...(pack ? { pack } : {}),
      ...(pack === 'toeic' && aim && TARGETS.toeic!.includes(aim) ? { targetScore: aim } : {}),
      ...(pack === 'vstep' && aim && TARGETS.vstep!.includes(aim) ? { targetLevel: aim as 3 | 4 | 5 } : {}),
    }),
    [kind, start, target, minutes, examDate, today, setAt, pack, aim]
  );
  const preview = useMemo(() => buildRoadmap(topics, goal, completedWordIds, today), [topics, goal, completedWordIds, today]);

  const answer = (i: number) => {
    const next = [...answers, i];
    setAnswers(next);
    if (next.length >= quiz.length) {
      setStart(estimateBand(quiz, next));
      setPhase('result');
    }
  };
  const startQuiz = () => {
    setAnswers([]);
    setAttempt((n) => n + 1);
    setPhase('quiz');
  };
  const q = quiz[answers.length];

  const stepNo = step === 'goal' ? 1 : step === 'level' ? 2 : 3;
  const btn = 'inline-flex h-12 items-center justify-center gap-2 rounded-full px-6 text-[15px] font-bold transition active:scale-95 disabled:opacity-40';

  return (
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={t('Đặt mục tiêu học')} tabIndex={-1} className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm outline-none sm:items-center sm:p-4">
      <div className="flex max-h-[94vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-[36px] bg-bg text-ink shadow-2xl sm:rounded-[36px]">
        <div className="flex items-start justify-between gap-3 px-6 pb-3 pt-6 sm:px-8 sm:pt-8">
          <div className="min-w-0">
            <p className="widget-label flex items-center gap-1.5">
              <Target aria-hidden className="h-4 w-4" />
              {t('Bước {n}/3', { n: stepNo })}
            </p>
            <h2 className="mt-1 text-[28px] font-extrabold leading-tight tracking-[-0.03em]">
              {step === 'goal' ? t('Bạn học để làm gì?') : step === 'level' ? t('Trình độ hiện tại của bạn?') : t('Bạn dành bao nhiêu thời gian mỗi ngày?')}
            </h2>
          </div>
          <button type="button" onClick={onClose} aria-label={t('Đóng')} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface transition hover:bg-soft active:scale-95">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto px-6 pb-6 pt-2 sm:px-8 sm:pb-8">
          {step === 'goal' && (
            <>
              <div role="radiogroup" aria-label={t('Mục tiêu')} className="grid gap-3 sm:grid-cols-2">
                {GOAL_OPTIONS.map((o) => (
                  <button
                    key={o.kind}
                    type="button"
                    role="radio"
                    aria-checked={!pack && kind === o.kind}
                    data-testid={`goal-${o.kind}`}
                    onClick={() => {
                      setKind(o.kind);
                      setPack(null);
                      setAim(null);
                    }}
                    className={`rounded-[24px] p-5 text-left transition active:scale-[0.98] ${!pack && kind === o.kind ? 'bg-[var(--pill-on-bg)] text-[var(--pill-on-fg)]' : 'bg-surface hover:bg-soft'}`}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="text-[18px] font-extrabold tracking-[-0.02em]">{t(GOAL_TEXT[o.kind].title)}</span>
                      <span className="rounded-full px-2.5 py-0.5 text-[11px] font-bold" style={{ background: BAND_COLOR[o.target], color: 'var(--on-band)' }}>
                        {BAND_LABEL[o.target]}
                      </span>
                    </span>
                    <span className={`mt-1.5 block text-[13px] font-medium ${!pack && kind === o.kind ? 'opacity-80' : 'text-muted'}`}>{t(GOAL_TEXT[o.kind].desc)}</span>
                  </button>
                ))}
              </div>

              {allowPacks && (
                <div className="mt-5">
                  <p className="mb-2 text-[13px] font-semibold text-muted">{t('Hoặc học theo bộ thi, chuyên ngành:')}</p>
                  <div role="radiogroup" aria-label={t('Bộ thi và chuyên ngành')} className="flex flex-wrap gap-2">
                    {GOAL_PACKS.map((p) => (
                      <button
                        key={p}
                        type="button"
                        role="radio"
                        aria-checked={pack === p}
                        data-testid={`goal-pack-${p}`}
                        onClick={() => {
                          if (pack !== p) setAim(null);
                          setPack(p);
                        }}
                        className={`h-11 rounded-full px-4 text-[14px] font-bold transition active:scale-95 ${pack === p ? 'bg-[var(--pill-on-bg)] text-[var(--pill-on-fg)]' : 'bg-surface hover:bg-soft'}`}
                      >
                        {t(PACK_TITLE[p])}
                      </button>
                    ))}
                  </div>
                  {pack && TARGETS[pack] && (
                    <>
                      <p className="mb-2 mt-4 text-[13px] font-semibold text-muted">{t('Mục tiêu của bạn (không bắt buộc)')}</p>
                      <div role="group" aria-label={t('Mục tiêu của bạn (không bắt buộc)')} className="flex flex-wrap gap-2">
                        {TARGETS[pack]!.map((v) => (
                          <button
                            key={v}
                            type="button"
                            aria-pressed={aim === v}
                            data-testid={`goal-aim-${v}`}
                            onClick={() => setAim(aim === v ? null : v)}
                            className={`h-10 rounded-full px-4 text-[13px] font-bold tabular-nums transition active:scale-95 ${aim === v ? 'bg-[#2B5CFF] text-white' : 'bg-surface hover:bg-soft'}`}
                          >
                            {pack === 'vstep' ? t('Bậc {n}', { n: v }) : v === 900 ? '900+' : v}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                  {pack && <p className="mt-3 text-[13px] font-medium text-muted">{t('Gói miễn phí học được {n} chủ đề đầu của mỗi bộ. Các chủ đề còn lại thuộc gói Pro.', { n: FREE_EXAM_TOPICS_PER_EXAM })}</p>}
                </div>
              )}
              <div className="mt-6 flex justify-end">
                <button type="button" onClick={() => setStep('level')} className={`${btn} bg-[var(--pill-on-bg)] text-[var(--pill-on-fg)]`}>
                  {t('Tiếp tục')}
                  <ArrowRight aria-hidden className="h-4 w-4" />
                </button>
              </div>
            </>
          )}

          {step === 'level' && phase === 'choose' && (
            <>
              <button type="button" data-testid="start-quiz" onClick={startQuiz} className="w-full rounded-[24px] bg-[#2B5CFF] p-5 text-left text-white transition hover:brightness-110 active:scale-[0.99]">
                <span className="block text-[18px] font-extrabold tracking-[-0.02em]">{t('Kiểm tra nhanh {n} câu', { n: quiz.length })}</span>
                <span className="mt-1 block text-[13px] font-medium text-white/80">{t('Chọn nghĩa đúng của từ. Khoảng 1 phút, app tự ước lượng trình độ giúp bạn.')}</span>
              </button>
              <p className="mb-2 mt-5 text-[13px] font-semibold text-muted">{t('Hoặc tự chọn:')}</p>
              <div role="radiogroup" aria-label={t('Trình độ hiện tại')} className="grid gap-2 sm:grid-cols-2">
                {BAND_ORDER.map((b) => (
                  <button
                    key={b}
                    type="button"
                    role="radio"
                    aria-checked={start === b}
                    data-testid={`level-${b}`}
                    onClick={() => setStart(b)}
                    className={`rounded-[20px] p-4 text-left transition active:scale-[0.98] ${start === b ? 'bg-[var(--pill-on-bg)] text-[var(--pill-on-fg)]' : 'bg-surface hover:bg-soft'}`}
                  >
                    <span className="inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold" style={{ background: BAND_COLOR[b], color: 'var(--on-band)' }}>
                      {BAND_LABEL[b]}
                    </span>
                    <span className="mt-1.5 block text-[13px] font-semibold">{t(BAND_DESC[b])}</span>
                  </button>
                ))}
              </div>
              <div className="mt-6 flex justify-between">
                <button type="button" onClick={() => setStep('goal')} className={`${btn} bg-surface`}>
                  <ArrowLeft aria-hidden className="h-4 w-4" />
                  {t('Quay lại')}
                </button>
                <button type="button" onClick={() => setStep('time')} className={`${btn} bg-[var(--pill-on-bg)] text-[var(--pill-on-fg)]`}>
                  {t('Tiếp tục')}
                  <ArrowRight aria-hidden className="h-4 w-4" />
                </button>
              </div>
            </>
          )}

          {step === 'level' && phase === 'quiz' && q && (
            <div data-testid="quiz">
              <div className="flex items-center justify-between text-[13px] font-semibold text-muted">
                <span>{t('Câu {n}/{m}', { n: answers.length + 1, m: quiz.length })}</span>
                <button type="button" onClick={() => setPhase('choose')} className="rounded-full px-2 hover:underline">
                  {t('Bỏ qua')}
                </button>
              </div>
              <div role="progressbar" aria-label={t('Tiến độ')} aria-valuenow={answers.length} aria-valuemin={0} aria-valuemax={quiz.length} className="mt-2 h-1.5 overflow-hidden rounded-full bg-soft">
                <div className="h-full rounded-full bg-[var(--accent)] transition-all" style={{ width: `${(answers.length / quiz.length) * 100}%` }} />
              </div>
              <p className="mt-8 text-center text-[44px] font-extrabold tracking-[-0.04em]" data-testid="quiz-word">
                {q.word}
              </p>
              <p className="mt-1 text-center text-[13px] font-medium text-muted">{t('Nghĩa của từ này là gì?')}</p>
              <ul className="mt-6 grid gap-2.5 sm:grid-cols-2">
                {q.options.map((o, i) => (
                  <li key={i}>
                    <button type="button" data-testid="quiz-option" onClick={() => answer(i)} className="min-h-14 w-full rounded-[20px] bg-surface px-4 py-3 text-left text-[15px] font-semibold transition hover:bg-soft active:scale-[0.98]">
                      {o}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {step === 'level' && phase === 'result' && (
            <div className="text-center" data-testid="quiz-result">
              <p className="text-[13px] font-semibold text-muted">{t('Trình độ ước lượng của bạn')}</p>
              <p className="mt-3">
                <span className="inline-flex rounded-full px-5 py-2 text-[28px] font-extrabold" style={{ background: BAND_COLOR[start], color: 'var(--on-band)' }}>
                  {BAND_LABEL[start]}
                </span>
              </p>
              <p className="mx-auto mt-3 max-w-sm text-[14px] font-medium text-muted">{t(BAND_DESC[start])}</p>
              <div className="mt-6 flex justify-center gap-3">
                <button type="button" onClick={() => setPhase('choose')} className={`${btn} bg-surface`}>
                  {t('Chọn lại')}
                </button>
                <button type="button" data-testid="use-result" onClick={() => { setPhase('choose'); setStep('time'); }} className={`${btn} bg-[var(--pill-on-bg)] text-[var(--pill-on-fg)]`}>
                  {t('Dùng kết quả này')}
                  <ArrowRight aria-hidden className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {step === 'time' && (
            <>
              <div role="radiogroup" aria-label={t('Thời gian mỗi ngày')} className="grid grid-cols-3 gap-3">
                {GOAL_MINUTES.map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="radio"
                    aria-checked={minutes === m}
                    data-testid={`minutes-${m}`}
                    onClick={() => setMinutes(m)}
                    className={`rounded-[24px] p-4 text-center transition active:scale-[0.98] ${minutes === m ? 'bg-[var(--pill-on-bg)] text-[var(--pill-on-fg)]' : 'bg-surface hover:bg-soft'}`}
                  >
                    <span className="block text-[32px] font-extrabold leading-none tracking-[-0.03em]">{m}</span>
                    <span className="mt-1 block text-[12px] font-semibold opacity-80">{t('phút / ngày')}</span>
                    <span className="mt-1 block text-[12px] font-medium opacity-70">{t('~{n} từ mới', { n: WORDS_PER_DAY[m] })}</span>
                  </button>
                ))}
              </div>

              <label className="mt-5 block">
                <span className="text-[13px] font-semibold text-muted">{t('Ngày thi / hạn chót (không bắt buộc)')}</span>
                <input
                  type="date"
                  data-testid="exam-date"
                  value={examDate}
                  min={addDays(today, 1)}
                  onChange={(e) => setExamDate(e.target.value)}
                  className="mt-1.5 h-12 w-full rounded-[16px] bg-surface px-4 text-[15px] font-semibold outline-none focus:ring-2 focus:ring-[var(--accent)]"
                />
              </label>

              <div data-testid="goal-preview" className="mt-5 rounded-[24px] bg-surface p-5">
                <p className="text-[13px] font-semibold text-muted">{t('Lộ trình của bạn')}</p>
                <p className="mt-1 text-[18px] font-extrabold tracking-[-0.02em]">
                  {t(goalTitleKey(goal))}
                  {pack ? (targetText(goal, t) ? ` · ${t('Mục tiêu {v}', { v: targetText(goal, t)! })}` : '') : ` · ${BAND_LABEL[start]} → ${BAND_LABEL[target]}`}
                </p>
                <p className="mt-1 text-[14px] font-medium text-muted">
                  {preview.remaining === 0
                    ? t('Bạn đã học hết các chủ đề trên đường đi này.')
                    : t('{w} từ cần học, khoảng {d} từ mỗi ngày, dự kiến xong ngày {date}.', { w: preview.remaining, d: preview.daily, date: preview.finishDate ?? '' })}
                </p>
                {preview.behind && (
                  <p data-testid="goal-behind" className="mt-2 text-[13px] font-semibold text-bad">
                    {t('Với {m} phút/ngày bạn sẽ không kịp hạn chót. Hãy chọn thời gian nhiều hơn hoặc lùi hạn.', { m: minutes })}
                  </p>
                )}
              </div>

              <div className="mt-6 flex justify-between">
                <button type="button" onClick={() => setStep('level')} className={`${btn} bg-surface`}>
                  <ArrowLeft aria-hidden className="h-4 w-4" />
                  {t('Quay lại')}
                </button>
                <button type="button" data-testid="save-goal" onClick={() => onSave(goal)} className={`${btn} bg-[#2B5CFF] text-white shadow-[0_8px_22px_-8px_rgba(43,92,255,0.8)] hover:brightness-110`}>
                  <Check aria-hidden className="h-4 w-4" />
                  {t('Bắt đầu lộ trình')}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
