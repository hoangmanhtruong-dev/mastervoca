'use client';

import React, { useEffect, useMemo, useState } from 'react';
import type { LevelBand, Topic } from '@/types/vocab';
import type { World } from '@/lib/profiles';
import { useLocale } from '@/i18n/LocaleProvider';
import { BAND_COLOR } from '@/config/bandColors';
import { FREE_EXAM_TOPICS_PER_EXAM } from '@/config/pricing';
import { Mascot } from '@/components/Mascot';
import { IslandDock, IslandShell } from '@/components/island/IslandShell';
import { PACK_TITLE } from '@/components/roadmap/GoalSetupModal';
import { localDateString } from '@/lib/dates';
import { PlacementInvite } from '@/components/onboarding/PlacementInvite';
import type { ExamStart } from '@/components/examroom/ExamRoom';
import { examOfGoal, targetText } from '@/lib/exam/target';
import { readJson, writeJson } from '@/lib/store';
import { BAND_ORDER, buildRoadmap, GOAL_MINUTES, placementQuiz, WORDS_PER_DAY, type GoalMinutes, type GoalPack, type LearningGoal } from '@/lib/roadmap';
import {
  agesFor,
  AGE_WORLD,
  answer,
  buildGoal,
  canContinue,
  DRAFT_KEY,
  EXAM_WITHIN,
  goalsFor,
  KIDS_LIMITS,
  onboardingSteps,
  packsFor,
  placementStop,
  sanitizeDraft,
  TARGETS,
  type AgeId,
  type GoalId,
  type OnboardingAnswers,
  type StepId,
  type Who,
} from '@/lib/onboarding';
import {
  ArrowLeft,
  ArrowRight,
  Backpack,
  Baby,
  Briefcase,
  Building2,
  Coffee,
  Flame,
  Globe,
  GraduationCap,
  Laptop,
  Mail,
  MessageCircle,
  Monitor,
  Puzzle,
  Rocket,
  Sprout,
  Target,
  TrendingUp,
  UserRound,
  Zap,
} from 'lucide-react';

export interface OnboardingResult {
  name: string;
  world: World;
  goal: LearningGoal | null;
  /** Bé học: phút mỗi ngày, 0 = không giới hạn */
  kidsLimit: number;
  /** Người ôn thi chọn làm đề ngắn ngay thay vì học bài đầu tiên */
  placementTest?: ExamStart;
}

interface OnboardingProps {
  /** Mọi chủ đề, gồm cả bộ luyện thi (để xem trước lộ trình và làm bài kiểm tra) */
  topics: Topic[];
  lockedTopicIds: ReadonlySet<string>;
  onFinish: (result: OnboardingResult) => void;
  onSkip: () => void;
}

type Icon = React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
interface Option {
  id: string;
  title: string;
  desc: string;
  Icon?: Icon;
  tint?: string;
  selected: boolean;
  pick: () => void;
}

export const CEFR_LABEL: Record<LevelBand, string> = { '0-3.0': 'A1–A2', '3.5-5.0': 'B1', '5.5-6.5': 'B2', '7.0-8.0': 'C1+' };
const LEVEL_DESC: Record<LevelBand, string> = {
  '0-3.0': 'Mình biết rất ít từ',
  '3.5-5.0': 'Hiểu các chủ đề quen thuộc',
  '5.5-6.5': 'Đọc được bài khá dài',
  '7.0-8.0': 'Muốn học từ nâng cao',
};
const AGE_VIEW: Record<AgeId, { label: string; desc: string; Icon: Icon }> = {
  kid: { label: '2–6', desc: 'Chạm hình để nghe, không gõ phím', Icon: Puzzle },
  arena: { label: '7–14', desc: 'Trò chơi và nhiệm vụ mỗi ngày', Icon: Rocket },
  teen: { label: '15–17', desc: 'Học trên lớp và luyện thi', Icon: Backpack },
  adult: { label: '18+', desc: 'Thi, công việc, giao tiếp', Icon: Briefcase },
};
const GOAL_VIEW: Record<GoalId, { title: string; desc: string; Icon: Icon; tint: string }> = {
  basic: { title: 'Lấy lại gốc', desc: 'Từ nền tảng cho người mới', Icon: Sprout, tint: '#30D158' },
  talk: { title: 'Giao tiếp', desc: 'Đời sống, du lịch, trường lớp', Icon: MessageCircle, tint: '#5AA2FF' },
  exam: { title: 'Luyện thi', desc: 'TOEIC, IELTS, VSTEP', Icon: Target, tint: '#FF9F0A' },
  work: { title: 'Công việc', desc: 'IT, email, tài chính', Icon: Laptop, tint: '#C98BFF' },
};
const PACK_VIEW: Record<GoalPack, { title: string; Icon: Icon }> = {
  toeic: { title: 'TOEIC', Icon: Building2 },
  ielts: { title: 'IELTS', Icon: Globe },
  vstep: { title: 'VSTEP', Icon: GraduationCap },
  it: { title: 'IT', Icon: Monitor },
  email: { title: 'Email', Icon: Mail },
  finance: { title: 'Tài chính', Icon: TrendingUp },
};
const TIME_ICON: Record<GoalMinutes, Icon> = { 5: Coffee, 10: Flame, 20: Rocket };
const WITHIN_TEXT: Record<number, string> = { 1: 'Trong 1 tháng', 3: '2–3 tháng', 6: '6 tháng trở lên', 0: 'Chưa biết' };
const STEP_HINT: Record<StepId, string> = { who: 'Xin chào', age: 'Độ tuổi', goal: 'Mục tiêu', detail: 'Chi tiết', level: 'Trình độ', time: 'Nhịp học', name: 'Tên', plan: 'Kế hoạch' };

const card = (on: boolean) =>
  `fx-lift flex min-h-[112px] flex-col items-start rounded-[26px] p-5 text-left transition-colors active:scale-[0.98] ${on ? 'bg-[var(--pill-on-bg)] text-[var(--pill-on-fg)]' : 'bg-surface hover:bg-soft'}`;
const chip = (on: boolean) => `h-11 rounded-full px-5 text-[14px] font-bold transition active:scale-95 ${on ? 'bg-[var(--pill-on-bg)] text-[var(--pill-on-fg)]' : 'bg-surface text-muted hover:text-ink'}`;
const btn = 'inline-flex h-12 items-center justify-center gap-2 rounded-full px-6 text-[15px] font-bold transition active:scale-95 disabled:pointer-events-none disabled:opacity-35';

/** Onboarding toàn màn hình: mỗi màn một câu hỏi, tai thỏ trên đỉnh là thanh tiến trình */
export const Onboarding: React.FC<OnboardingProps> = ({ topics, lockedTopicIds, onFinish, onSkip }) => {
  const { t, locale, setLocale, meaning } = useLocale();
  const today = localDateString();
  const [{ step, answers: a }, setState] = useState(() => sanitizeDraft(readJson(DRAFT_KEY)) ?? { step: 'who' as StepId, answers: {} as OnboardingAnswers });
  const [phase, setPhase] = useState<'choose' | 'quiz' | 'result'>('choose');
  const [attempt, setAttempt] = useState(0);
  const [picks, setPicks] = useState<number[]>([]);

  useEffect(() => writeJson(DRAFT_KEY, { step, answers: a }), [step, a]);

  const steps = onboardingSteps(a);
  const at = Math.max(0, steps.indexOf(step));
  const set = <K extends keyof OnboardingAnswers>(key: K, value: OnboardingAnswers[K]) => setState((s) => ({ ...s, answers: answer(s.answers, key, value) }));
  const go = (to: StepId) => {
    setPhase('choose');
    setState((s) => ({ ...s, step: to }));
  };
  const quizzing = step === 'level' && phase === 'quiz';
  const ready = canContinue(step, a) && !quizzing;

  const goal = useMemo(() => buildGoal(a, today), [a, today]);
  const plan = useMemo(() => (goal ? buildRoadmap(topics, goal, [], today, lockedTopicIds) : null), [topics, goal, today, lockedTopicIds]);
  const packWords = useMemo(() => {
    const out: Partial<Record<GoalPack, number>> = {};
    for (const tp of topics) if (tp.exam) out[tp.exam] = (out[tp.exam] ?? 0) + tp.words.length;
    return out;
  }, [topics]);
  const quiz = useMemo(() => placementQuiz(topics, meaning, `onboarding-${attempt}`), [topics, meaning, attempt]);

  const finish = (placementTest?: ExamStart) => {
    writeJson(DRAFT_KEY, null);
    const world = AGE_WORLD[a.age ?? 'adult'];
    const name = a.name?.trim() || (world === 'kid' ? t('Bé') : t('Tôi'));
    onFinish({ name, world, goal, kidsLimit: a.kidsLimit ?? 0, ...(placementTest ? { placementTest } : {}) });
  };
  const next = () => {
    if (!ready) return;
    if (step === 'plan') finish();
    else go(steps[at + 1]);
  };
  const back = () => {
    if (quizzing) return setPhase('choose');
    if (at > 0) go(steps[at - 1]);
  };
  const skip = () => {
    writeJson(DRAFT_KEY, null);
    onSkip();
  };

  const startQuiz = () => {
    setPicks([]);
    setAttempt((n) => n + 1);
    setPhase('quiz');
  };
  const answerQuiz = (i: number) => {
    const done = [...picks, i];
    setPicks(done);
    const level = placementStop(quiz, done);
    if (level) {
      set('level', level);
      setPhase('result');
    }
  };

  // Các lựa chọn của bước hiện tại (dùng chung cho chuột và phím số)
  const options: Option[] =
    step === 'who'
      ? (['me', 'child'] as Who[]).map((w) => ({
          id: w,
          title: w === 'me' ? t('Tôi học') : t('Cho con tôi'),
          desc: w === 'me' ? t('Từ 7 tuổi trở lên tự học') : t('Phụ huynh thiết lập giúp bé'),
          Icon: w === 'me' ? UserRound : Baby,
          selected: a.who === w,
          pick: () => set('who', w),
        }))
      : step === 'age'
        ? agesFor(a.who).map((g) => ({ id: g, title: AGE_VIEW[g].label, desc: t(AGE_VIEW[g].desc), Icon: AGE_VIEW[g].Icon, selected: a.age === g, pick: () => set('age', g) }))
        : step === 'goal'
          ? goalsFor(a.age).map((g) => ({ id: g, title: t(GOAL_VIEW[g].title), desc: t(GOAL_VIEW[g].desc), Icon: GOAL_VIEW[g].Icon, tint: GOAL_VIEW[g].tint, selected: a.goal === g, pick: () => set('goal', g) }))
          : step === 'detail'
            ? packsFor(a.goal).map((p) => ({ id: p, title: t(PACK_VIEW[p].title), desc: p === 'ielts' ? t('{n} mục từ · phòng thi sắp có', { n: packWords[p] ?? 0 }) : t('{n} mục từ', { n: packWords[p] ?? 0 }), Icon: PACK_VIEW[p].Icon, selected: a.pack === p, pick: () => set('pack', p) }))
            : step === 'level' && phase !== 'quiz'
              ? BAND_ORDER.map((b) => ({ id: b, title: CEFR_LABEL[b], desc: t(LEVEL_DESC[b]), tint: BAND_COLOR[b], selected: a.level === b, pick: () => set('level', b) }))
              : step === 'time'
                ? GOAL_MINUTES.map((m) => ({ id: String(m), title: t('{n} phút', { n: m }), desc: t('Tối đa {n} từ mới mỗi ngày', { n: WORDS_PER_DAY[m] }), Icon: TIME_ICON[m], selected: a.minutes === m, pick: () => set('minutes', m) }))
                : [];

  // Phím: số để chọn, Enter để tiếp, Backspace để quay lại (trừ khi đang gõ tên)
  const keyRef = React.useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    keyRef.current = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const typing = (e.target as HTMLElement | null)?.tagName === 'INPUT';
      const n = Number(e.key);
      if (!typing && Number.isInteger(n) && n >= 1) {
        if (quizzing && quiz[picks.length]) {
          if (n <= quiz[picks.length].options.length) answerQuiz(n - 1);
          else if (n === quiz[picks.length].options.length + 1) answerQuiz(-1);
        } else options[n - 1]?.pick();
        return;
      }
      // Enter trên thẻ lựa chọn cũng là "Tiếp tục"; Enter trên các nút khác giữ hành vi của nút đó
      const onButton = (e.target as HTMLElement | null)?.closest?.('button');
      if (e.key === 'Enter' && (!onButton || onButton.getAttribute('role') === 'radio')) {
        e.preventDefault();
        next();
      } else if (e.key === 'Backspace' && !typing) back();
    };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => keyRef.current(e);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const head = (label: string, title: string, sub?: string) => (
    <header className="mb-7">
      <p className="widget-label">{label}</p>
      <h1 className="mt-2 text-[34px] font-extrabold leading-[1.1] tracking-[-0.03em] sm:text-[40px]">{title}</h1>
      {sub && <p className="mt-2 text-[15px] font-medium text-muted">{sub}</p>}
    </header>
  );

  const grid = (cols: string) => (
    <div role="radiogroup" aria-label={t(STEP_HINT[step])} className={`grid gap-3 ${cols}`}>
      {options.map((o, i) => (
        <button key={o.id} type="button" role="radio" aria-checked={o.selected} data-testid={`onb-${step}-${o.id}`} onClick={o.pick} className={card(o.selected)}>
          <span className="flex w-full items-start justify-between gap-2">
            {o.Icon ? (
              <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-full" style={{ background: o.selected ? 'rgb(127 127 127 / 0.2)' : o.tint ? `color-mix(in srgb, ${o.tint} 20%, transparent)` : 'var(--soft)', color: o.selected ? 'inherit' : o.tint }}>
                <o.Icon aria-hidden className="h-5 w-5" />
              </span>
            ) : (
              <span className="mb-3 rounded-full px-3 py-1 text-[12px] font-bold" style={{ background: o.tint, color: 'var(--on-band)' }}>
                {o.title}
              </span>
            )}
            <kbd aria-hidden className="hidden text-[12px] font-bold opacity-40 sm:block">{i + 1}</kbd>
          </span>
          {o.Icon && <span className="text-[19px] font-extrabold tracking-[-0.01em]">{o.title}</span>}
          <span className={`mt-1 text-[13px] font-medium ${o.selected ? 'opacity-75' : 'text-muted'}`}>{o.desc}</span>
        </button>
      ))}
    </div>
  );

  const body = () => {
    if (step === 'who')
      return (
        <>
          <div className="mb-6 flex items-center justify-between gap-3">
            <Mascot mood="wave" size={64} />
            <div role="group" aria-label={t('Ngôn ngữ giao diện')} className="flex rounded-full bg-surface p-1">
              {(['vi', 'en'] as const).map((l) => (
                <button key={l} type="button" aria-pressed={locale === l} onClick={() => setLocale(l)} className={`h-9 rounded-full px-4 text-[13px] font-bold ${locale === l ? 'bg-[var(--pill-on-bg)] text-[var(--pill-on-fg)]' : 'text-muted'}`}>
                  {l === 'vi' ? 'Tiếng Việt' : 'English'}
                </button>
              ))}
            </div>
          </div>
          {head(t('Chào mừng đến MasterVoca'), t('Ai sẽ học?'), t('Mất khoảng 1 phút. Không cần tài khoản.'))}
          {grid('sm:grid-cols-2')}
          <button type="button" data-testid="onb-skip" onClick={skip} className="mt-6 text-[13px] font-semibold text-muted hover:text-ink">
            {t('Bỏ qua, dùng thiết lập mặc định')}
          </button>
        </>
      );
    if (step === 'age')
      return (
        <>
          {head(t('Độ tuổi'), a.who === 'child' ? t('Bé bao nhiêu tuổi?') : t('Bạn bao nhiêu tuổi?'), t('Để chọn giao diện và nội dung phù hợp.'))}
          {grid(a.who === 'child' ? 'sm:grid-cols-2' : 'sm:grid-cols-3')}
        </>
      );
    if (step === 'goal')
      return (
        <>
          {head(t('Mục tiêu'), t('Bạn học tiếng Anh để làm gì?'), t('Quyết định bộ từ bạn học trước. Đổi được bất cứ lúc nào.'))}
          {grid('sm:grid-cols-2')}
        </>
      );
    if (step === 'detail')
      return (
        <>
          {a.goal === 'exam' ? head(t('Kỳ thi'), t('Bạn đang ôn kỳ thi nào?'), t('Ngày thi giúp app chia số từ mỗi ngày.')) : head(t('Công việc'), t('Lĩnh vực của bạn?'), t('Chọn một, thêm sau cũng được.'))}
          {grid('sm:grid-cols-3')}
          {a.goal === 'exam' && (
            <div className="mt-6">
              <p className="mb-2 text-[13px] font-semibold text-muted">{t('Khi nào bạn thi?')}</p>
              <div role="radiogroup" aria-label={t('Khi nào bạn thi?')} className="flex flex-wrap gap-2">
                {EXAM_WITHIN.map((w) => (
                  <button key={w} type="button" role="radio" aria-checked={a.within === w} onClick={() => set('within', w)} className={chip(a.within === w)}>
                    {t(WITHIN_TEXT[w])}
                  </button>
                ))}
              </div>
            </div>
          )}
          {a.pack && TARGETS[a.pack] && (
            <div className="mt-5">
              <p className="mb-2 text-[13px] font-semibold text-muted">{t('Mục tiêu của bạn (không bắt buộc)')}</p>
              <div role="radiogroup" aria-label={t('Mục tiêu của bạn (không bắt buộc)')} className="flex flex-wrap gap-2">
                {TARGETS[a.pack]!.map((v) => (
                  <button key={v} type="button" role="radio" aria-checked={a.target === v} data-testid={`onb-target-${v}`} onClick={() => set('target', v)} className={chip(a.target === v)}>
                    {a.pack === 'vstep' ? t('Bậc {n}', { n: v }) : v === 900 ? '900+' : v}
                  </button>
                ))}
              </div>
            </div>
          )}
          <p className="mt-5 text-[13px] font-medium text-muted">{t('Gói miễn phí học được {n} chủ đề đầu của mỗi bộ. Các chủ đề còn lại thuộc gói Pro.', { n: FREE_EXAM_TOPICS_PER_EXAM })}</p>
        </>
      );
    if (step === 'level') {
      if (phase === 'quiz') {
        const q = quiz[picks.length];
        if (!q) return null;
        return (
          <>
            {head(t('Kiểm tra nhanh · câu {n}', { n: picks.length + 1 }), q.word, t('Chọn nghĩa đúng. Không chắc thì bấm "Không biết" để kết quả chính xác hơn.'))}
            <div role="group" aria-label={t('Đáp án')} className="grid gap-2.5 sm:grid-cols-2">
              {q.options.map((o, i) => (
                <button key={`${q.id}-${i}`} type="button" data-testid="onb-quiz-option" onClick={() => answerQuiz(i)} className="fx-lift flex min-h-14 items-center gap-3 rounded-[20px] bg-surface px-4 text-left text-[15px] font-semibold hover:bg-soft">
                  <kbd aria-hidden className="text-[12px] font-bold text-muted">{i + 1}</kbd>
                  {o}
                </button>
              ))}
            </div>
            <button type="button" data-testid="onb-quiz-unknown" onClick={() => answerQuiz(-1)} className="mt-4 text-[14px] font-bold text-muted hover:text-ink">
              {t('Không biết')}
            </button>
          </>
        );
      }
      if (phase === 'result' && a.level)
        return (
          <>
            {head(t('Kết quả'), t('Trình độ ước lượng: {level}', { level: CEFR_LABEL[a.level] }), t('Bạn sẽ bắt đầu từ cấp này. Đổi được bất cứ lúc nào.'))}
            <button type="button" onClick={startQuiz} className={`${btn} bg-surface`}>
              {t('Làm lại')}
            </button>
          </>
        );
      return (
        <>
          {head(t('Trình độ'), t('Bạn đang ở đâu?'), t('Làm bài kiểm tra hoặc tự chọn.'))}
          {quiz.length > 0 && (
            <button type="button" data-testid="onb-quiz-start" onClick={startQuiz} className="fx-lift fx-glow mb-3 flex w-full items-center gap-4 rounded-[26px] bg-[#2B5CFF] p-5 text-left text-white">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/20">
                <Zap aria-hidden className="h-5 w-5" />
              </span>
              <span>
                <span className="block text-[18px] font-extrabold">{t('Kiểm tra nhanh')}</span>
                <span className="block text-[13px] font-medium text-white/80">{t('Dừng ngay khi tới đúng trình độ của bạn, khoảng 1 phút.')}</span>
              </span>
            </button>
          )}
          {grid('sm:grid-cols-2')}
        </>
      );
    }
    if (step === 'time')
      return (
        <>
          {head(t('Nhịp học'), t('Mỗi ngày bạn dành bao lâu?'), t('Chọn mức giữ được lâu dài.'))}
          {grid('sm:grid-cols-3')}
        </>
      );
    if (step === 'name')
      return (
        <>
          {head(t('Gần xong'), a.age === 'kid' ? t('Tên của bé?') : t('Mình gọi bạn là gì?'), t('Có thể bỏ trống. Tên chỉ dùng để chào.'))}
          <input
            data-testid="onb-name"
            value={a.name ?? ''}
            maxLength={20}
            autoFocus
            onChange={(e) => set('name', e.target.value)}
            placeholder={t('Ví dụ: Minh')}
            aria-label={t('Tên hiển thị')}
            className="h-14 w-full rounded-[18px] bg-surface px-5 text-[18px] font-bold outline-none placeholder:font-medium placeholder:text-muted focus:ring-2 focus:ring-[var(--accent)]"
          />
          {a.age === 'kid' && (
            <div className="mt-6">
              <p className="mb-2 text-[13px] font-semibold text-muted">{t('Giới hạn mỗi ngày')}</p>
              <div role="radiogroup" aria-label={t('Giới hạn mỗi ngày')} className="flex flex-wrap gap-2">
                {KIDS_LIMITS.map((m) => (
                  <button key={m} type="button" role="radio" aria-checked={(a.kidsLimit ?? 0) === m} onClick={() => set('kidsLimit', m)} className={chip((a.kidsLimit ?? 0) === m)}>
                    {m ? t('{n} phút', { n: m }) : t('Không giới hạn')}
                  </button>
                ))}
              </div>
              <p className="mt-3 text-[13px] font-medium text-muted">{t('Hồ sơ của trẻ chỉ lưu trên máy này, không đăng nhập, không bảng xếp hạng công khai.')}</p>
            </div>
          )}
        </>
      );
    // Kế hoạch
    if (a.age === 'kid')
      return (
        <>
          <Mascot mood="cheer" size={72} className="mb-4" />
          {head(t('Sẵn sàng'), t('Chào {name}!', { name: a.name?.trim() || t('Bé') }), t('Mình bắt đầu bằng hình và âm thanh nhé.'))}
        </>
      );
    const free = plan ? plan.weeks.flatMap((w) => w.topics).filter((x) => !x.locked).length : 0;
    const exam = goal ? examOfGoal(goal) : null;
    return (
      <>
        {head(t('Kế hoạch của bạn'), t('{name}, mọi thứ đã sẵn sàng.', { name: a.name?.trim() || t('Bạn') }), t('Học thử bài đầu tiên ngay, tài khoản để sau.'))}
        {goal && plan && (
          <div data-testid="onb-plan" className="grid gap-3 sm:grid-cols-[1.4fr_1fr]">
            <div className="rounded-[28px] bg-[#2B5CFF] p-6 text-white sm:row-span-2">
              <p className="text-[12px] font-bold uppercase tracking-[0.1em] text-white/70">{t('Mỗi ngày')}</p>
              <p className="mt-1 text-[38px] font-extrabold leading-tight tracking-[-0.03em]">{t('{n} phút', { n: goal.minutes })}</p>
              <ol className="mt-4 space-y-2 text-[14px] font-semibold">
                <li>① {t('Ôn từ sắp quên')}</li>
                <li>② {t('Học tối đa {n} từ mới', { n: WORDS_PER_DAY[goal.minutes] })}</li>
                <li>③ {t('Chơi một ván để nhớ lâu')}</li>
              </ol>
            </div>
            <div className="rounded-[28px] bg-[var(--sun)] p-6 text-[#1C1400]">
              <p className="text-[12px] font-bold uppercase tracking-[0.1em] opacity-60">{t('Mục tiêu')}</p>
              <p className="mt-1 text-[22px] font-extrabold leading-tight">{goal.pack ? t(PACK_TITLE[goal.pack]) : t(GOAL_VIEW[a.goal ?? 'talk'].title)}</p>
              <p className="mt-1 text-[13px] font-semibold opacity-70">
                {goal.pack ? t('{n} mục từ', { n: packWords[goal.pack] ?? 0 }) : t('Bắt đầu từ {level}', { level: CEFR_LABEL[goal.start] })}
                {targetText(goal, t) ? ` · ${t('Mục tiêu {v}', { v: targetText(goal, t)! })}` : ''}
              </p>
            </div>
            <div className="rounded-[28px] bg-surface p-6">
              <p className="widget-label">{t('Bài đầu tiên')}</p>
              <p className="mt-1 truncate text-[20px] font-extrabold" title={plan.nextTopic?.title}>{plan.nextTopic?.title ?? t('Chưa có chủ đề mở')}</p>
            </div>
            {plan.lockedTopics > 0 && (
              <p data-testid="onb-plan-pro" className="text-[13px] font-medium text-muted sm:col-span-2">
                {t('Gói miễn phí mở {n} chủ đề trên lộ trình này. {m} chủ đề còn lại thuộc gói Pro.', { n: free, m: plan.lockedTopics })}
              </p>
            )}
          </div>
        )}
        {exam && <PlacementInvite exam={exam} onTake={finish} />}
      </>
    );
  };

  const nextLabel = step === 'plan' ? (a.age === 'kid' ? t('Vào Bé học') : t('Bắt đầu bài đầu tiên')) : t('Tiếp tục');

  return (
    <div data-testid="onboarding" data-step={step} className="flex min-h-screen flex-col bg-bg text-ink">
      <IslandDock>
        <div className="flex h-12 w-full justify-center">
          <IslandShell data-testid="onb-progress" width={320} height={40} radius={20} className="pointer-events-auto">
            <span className="flex h-full items-center justify-center gap-3 px-5 text-[12px] font-bold">
              <span className="tabular-nums">
                {at + 1}/{steps.length}
              </span>
              <span aria-hidden className="flex items-center gap-1">
                {steps.map((s, i) => (
                  <i key={s} className={`block h-[7px] rounded-full transition-all duration-500 ${i === at ? 'w-5 bg-white' : i < at ? 'w-[7px] bg-[#30D158]' : 'w-[7px] bg-white/25'}`} />
                ))}
              </span>
              <span>{t(STEP_HINT[step])}</span>
            </span>
          </IslandShell>
        </div>
      </IslandDock>

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-5 pb-32 pt-20">
        <div key={`${step}-${phase}`} className="island-in">
          {body()}
        </div>
      </main>

      <footer className="fixed inset-x-0 bottom-0 z-10 bg-gradient-to-t from-[var(--bg)] from-60% to-transparent">
        <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-3 px-5 pb-6 pt-8">
          <button type="button" data-testid="onb-back" onClick={back} className={`${btn} bg-surface ${at === 0 && !quizzing ? 'invisible' : ''}`}>
            <ArrowLeft aria-hidden className="h-4 w-4" />
            {t('Quay lại')}
          </button>
          {!quizzing && (
            <button type="button" data-testid="onb-next" onClick={next} disabled={!ready} className={`${btn} fx-lift fx-glow bg-[#2B5CFF] text-white`}>
              {nextLabel}
              <ArrowRight aria-hidden className="h-4 w-4" />
            </button>
          )}
        </div>
      </footer>
    </div>
  );
};
