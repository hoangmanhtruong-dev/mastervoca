'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { LevelBand, Topic } from '@/types/vocab';
import type { World } from '@/lib/core/profiles';
import { useLocale } from '@/i18n/LocaleProvider';
import { BAND_COLOR } from '@/config/bandColors';
import { Mascot } from '@/components/widgets/Mascot';
import { IslandDock, IslandShell } from '@/components/island/IslandShell';
import { localDateString } from '@/lib/core/dates';
import { readJson, writeJson } from '@/lib/core/store';
import {
  BAND_ORDER,
  buildRoadmap,
  placementQuiz,
  WORDS_PER_DAY,
  type LearningGoal,
} from '@/lib/learning/roadmap';
import {
  AGE_DEFAULT_BAND,
  AGE_WORLD,
  answer,
  buildGoal,
  canContinue,
  DRAFT_KEY,
  isQuizSkipped,
  KIDS_AGES,
  KIDS_AVATARS,
  KIDS_MINUTES,
  KIDS_TRACKS,
  onboardingSteps,
  placementStop,
  sanitizeDraft,
  type KidsAgeId,
  type KidsMinutes,
  type KidsTrackId,
  type OnboardingAnswers,
  type StepId,
} from '@/lib/learning/onboarding';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Baby,
  BookOpen,
  Clock,
  Flame,
  Gamepad2,
  MessageCircle,
  Puzzle,
  Rocket,
  Sparkles,
  Zap,
} from 'lucide-react';

export interface OnboardingResult {
  name: string;
  avatar: string;
  world: World;
  band: LevelBand;
  goal: LearningGoal;
  kidsLimit: number;
}

interface OnboardingProps {
  /** Mọi chủ đề để xem trước lộ trình và làm bài kiểm tra mini 4 câu */
  topics: Topic[];
  lockedTopicIds: ReadonlySet<string>;
  onFinish: (result: OnboardingResult) => void;
  onSkip: () => void;
}

type Icon = React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;

export const CEFR_LABEL: Record<LevelBand, string> = {
  '0-3.0': '0–3.0',
  '3.5-5.0': '3.5–4.5',
};

const LEVEL_VIEW: Record<LevelBand, { title: string; desc: string; emoji: string }> = {
  '0-3.0': {
    title: 'Làm quen (0–3.0)',
    desc: 'Bé mới bắt đầu, học từ vựng quen thuộc qua hình ảnh & âm thanh',
    emoji: '🌱',
  },
  '3.5-5.0': {
    title: 'Cơ bản vững (3.5–4.5)',
    desc: 'Bé đã biết một số từ đơn giản, sẵn sàng mở rộng câu & phản xạ',
    emoji: '🌟',
  },
};

const AGE_VIEW: Record<KidsAgeId, { title: string; badge: string; desc: string; emoji: string; tint: string; Icon: Icon }> = {
  toddler: {
    title: '0–3 tuổi',
    badge: 'Nhũ nhi & Nhà trẻ',
    desc: 'Chạm hình to, nghe phát âm chuẩn, không cần gõ phím',
    emoji: '🍼',
    tint: '#FF7A59',
    Icon: Baby,
  },
  preschool: {
    title: '4–6 tuổi',
    badge: 'Mẫu giáo',
    desc: 'Học bảng chữ cái, con vật, màu sắc qua trò chơi vui nhộn',
    emoji: '🧸',
    tint: '#FF9F0A',
    Icon: Puzzle,
  },
  grade12: {
    title: '7–8 tuổi',
    badge: 'Lớp 1–2',
    desc: 'Từ vựng tiểu học cơ bản, ghép chữ & mini game săn sao',
    emoji: '🎒',
    tint: '#30D158',
    Icon: Gamepad2,
  },
  grade35: {
    title: '9–10 tuổi',
    badge: 'Lớp 3–5',
    desc: 'Chinh phục từ vựng nâng cao, đấu trường phản xạ & Cambridge',
    emoji: '🚀',
    tint: '#5AA2FF',
    Icon: Rocket,
  },
};

const TRACK_VIEW: Record<KidsTrackId, { title: string; badge: string; desc: string; emoji: string; tint: string; Icon: Icon }> = {
  sgk: {
    title: 'SGK Lớp 1–5',
    badge: 'Bám sát trên lớp',
    desc: 'Ôn từ vựng theo chương trình tiếng Anh tiểu học, tự tin giơ tay phát biểu',
    emoji: '📚',
    tint: '#30D158',
    Icon: BookOpen,
  },
  cambridge: {
    title: 'Cambridge Starters / Movers / Flyers',
    badge: 'Chuẩn quốc tế',
    desc: 'Xây nền từ vựng chuẩn Cambridge YLE cho bé thi lấy chứng chỉ quốc tế',
    emoji: '🏅',
    tint: '#FF9F0A',
    Icon: Award,
  },
  talk: {
    title: 'Giao tiếp & Phản xạ vui',
    badge: 'Nói tự nhiên',
    desc: 'Nghe – nói phản xạ nhanh qua chủ đề đời sống gần gũi và trò chơi tốc độ',
    emoji: '💬',
    tint: '#5AA2FF',
    Icon: MessageCircle,
  },
};

const TIME_VIEW: Record<KidsMinutes, { label: string; desc: string; tint: string; Icon: Icon }> = {
  10: { label: '10 phút / ngày', desc: 'Nhẹ nhàng, dễ giữ thói quen', tint: '#30D158', Icon: Clock },
  15: { label: '15 phút / ngày', desc: 'Cân bằng giữa học & chơi', tint: '#FF9F0A', Icon: Flame },
  20: { label: '20 phút / ngày', desc: 'Bứt phá vốn từ nhanh chóng', tint: '#5AA2FF', Icon: Rocket },
};

const STEP_HINT: Record<StepId, string> = {
  profile: 'Hồ sơ bé',
  age: 'Độ tuổi',
  track: 'Lộ trình',
  level: 'Trình độ',
  plan: 'Kế hoạch',
};

const cardClass = (on: boolean) =>
  `fx-lift flex min-h-[118px] flex-col items-start rounded-[26px] border-2 p-5 text-left transition-all active:scale-[0.98] ${
    on
      ? 'border-[#2B5CFF] bg-[var(--pill-on-bg)] text-[var(--pill-on-fg)] shadow-lg'
      : 'border-transparent bg-surface hover:border-[var(--soft)] hover:bg-soft'
  }`;

const btn =
  'inline-flex h-12 items-center justify-center gap-2 rounded-full px-6 text-[15px] font-bold transition active:scale-95 disabled:pointer-events-none disabled:opacity-35';

const INITIAL_ANSWERS: OnboardingAnswers = { avatar: KIDS_AVATARS[0] };

/** Onboarding 100% dành cho trẻ 0–10 tuổi: 5 bước cố định, sinh động, thân thiện */
export const Onboarding: React.FC<OnboardingProps> = ({ topics, lockedTopicIds, onFinish, onSkip }) => {
  const { meaning } = useLocale();
  const today = localDateString();
  const [{ step, answers: a }, setState] = useState<{ step: StepId; answers: OnboardingAnswers }>(() => {
    const saved = sanitizeDraft(readJson(DRAFT_KEY));
    if (saved) return { step: saved.step, answers: { avatar: KIDS_AVATARS[0], ...saved.answers } };
    return { step: 'profile', answers: INITIAL_ANSWERS };
  });
  const [phase, setPhase] = useState<'choose' | 'quiz' | 'result'>('choose');
  const [attempt, setAttempt] = useState(0);
  const [picks, setPicks] = useState<number[]>([]);

  useEffect(() => writeJson(DRAFT_KEY, { step, answers: a }), [step, a]);

  const steps = onboardingSteps(a);
  const at = Math.max(0, steps.indexOf(step));
  const set = <K extends keyof OnboardingAnswers>(key: K, value: OnboardingAnswers[K]) =>
    setState((s) => ({ ...s, answers: answer(s.answers, key, value) }));
  const go = (to: StepId) => {
    setPhase('choose');
    setState((s) => ({ ...s, step: to }));
  };

  const quizzing = step === 'level' && phase === 'quiz';
  const ready = canContinue(step, a) && !quizzing;

  const goal = useMemo(() => buildGoal(a, today), [a, today]);
  const plan = useMemo(() => buildRoadmap(topics, goal, [], today, lockedTopicIds), [topics, goal, today, lockedTopicIds]);

  // Mini test 4 câu nhanh (lấy 4 câu cấp làm quen 0-3.0; đúng ≥ 3/4 -> đặt ở 3.5-5.0, ngược lại 0-3.0)
  const miniQuiz = useMemo(() => {
    const all = placementQuiz(topics, meaning, `onboarding-kids-${attempt}`);
    const starter = all.filter((q) => q.band === '0-3.0').slice(0, 4);
    return starter.length > 0 ? starter : all.slice(0, 4);
  }, [topics, meaning, attempt]);

  const avatar = a.avatar || KIDS_AVATARS[0];
  const ageId: KidsAgeId = a.age ?? 'preschool';
  const world: World = AGE_WORLD[ageId];
  const band: LevelBand = isQuizSkipped(ageId) ? '0-3.0' : (a.level ?? AGE_DEFAULT_BAND[ageId]);

  const finish = () => {
    writeJson(DRAFT_KEY, null);
    const trimmed = a.name?.trim() ?? '';
    onFinish({
      name: trimmed || 'Bé',
      avatar,
      world,
      band,
      goal,
      kidsLimit: 0,
    });
  };

  const next = () => {
    if (!ready) return;
    if (step === 'plan') finish();
    else go(steps[at + 1]);
  };

  const back = () => {
    if (quizzing) {
      setPhase('choose');
      return;
    }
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

  const answerQuiz = (choiceIdx: number) => {
    const done = [...picks, choiceIdx];
    setPicks(done);
    const estimated = placementStop(miniQuiz, done);
    if (estimated) {
      set('level', estimated);
      setPhase('result');
    }
  };

  // Phím tắt: Enter để tiếp tục, Backspace để quay lại (khi không gõ input)
  const keyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    keyRef.current = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const typing = (e.target as HTMLElement | null)?.tagName === 'INPUT';
      const n = Number(e.key);
      if (!typing && quizzing && Number.isInteger(n) && n >= 1) {
        const q = miniQuiz[picks.length];
        if (q) {
          if (n <= q.options.length) answerQuiz(n - 1);
          else if (n === q.options.length + 1) answerQuiz(-1);
        }
        return;
      }
      const onButton = (e.target as HTMLElement | null)?.closest?.('button');
      if (e.key === 'Enter' && (!onButton || onButton.getAttribute('role') === 'radio')) {
        e.preventDefault();
        next();
      } else if (e.key === 'Backspace' && !typing) {
        back();
      }
    };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => keyRef.current(e);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const head = (label: string, title: string, sub?: string) => (
    <header className="mb-6">
      <p className="widget-label">{label}</p>
      <h1 className="mt-2 text-[32px] font-extrabold leading-[1.12] tracking-[-0.03em] sm:text-[40px]">{title}</h1>
      {sub && <p className="mt-2 text-[15px] font-medium text-muted">{sub}</p>}
    </header>
  );

  const renderBody = () => {
    // Bước 1: Hồ sơ bé (tên + chọn 1 trong 8 nhân vật động vật)
    if (step === 'profile') {
      return (
        <>
          <div className="mb-5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Mascot mood="wave" size={64} />
              <span className="inline-flex items-center gap-1.5 rounded-full bg-surface px-3.5 py-1.5 text-[13px] font-bold text-ink shadow-sm">
                <span aria-hidden className="text-[18px]">{avatar}</span>
                <span>MasterVoca Kids 0–10</span>
              </span>
            </div>
            <button
              type="button"
              data-testid="onb-skip"
              onClick={skip}
              className="rounded-full bg-surface px-4 py-2 text-[13px] font-bold text-muted transition hover:bg-soft hover:text-ink"
            >
              Bỏ qua
            </button>
          </div>
          {head(
            'Bước 1 · Làm quen',
            'Bé tên là gì nhỉ?',
            'Chọn một bạn thú đồng hành cùng bé khám phá tiếng Anh mỗi ngày nhé!'
          )}
          <div className="mb-6">
            <label htmlFor="onb-name-input" className="mb-2 block text-[13px] font-bold text-muted">
              Tên hoặc biệt danh của bé (không bắt buộc)
            </label>
            <input
              id="onb-name-input"
              data-testid="onb-name"
              value={a.name ?? ''}
              maxLength={20}
              autoFocus
              onChange={(e) => set('name', e.target.value)}
              placeholder="Ví dụ: Bông, Ken, Minh..."
              aria-label="Tên của bé"
              className="h-14 w-full rounded-[20px] border-2 border-transparent bg-surface px-5 text-[18px] font-bold outline-none transition placeholder:font-medium placeholder:text-muted focus:border-[#2B5CFF]"
            />
          </div>
          <div>
            <p className="mb-3 text-[13px] font-bold text-muted">Chọn bạn đồng hành yêu thích</p>
            <div role="radiogroup" aria-label="Chọn nhân vật đại diện" className="grid grid-cols-4 gap-3 sm:grid-cols-8">
              {KIDS_AVATARS.map((emoji, i) => {
                const selected = avatar === emoji;
                return (
                  <button
                    key={emoji}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-label={`Nhân vật ${emoji}`}
                    data-testid={`onb-avatar-${i}`}
                    onClick={() => set('avatar', emoji)}
                    className={`fx-lift flex aspect-square items-center justify-center rounded-[22px] border-2 text-[32px] transition active:scale-95 ${
                      selected
                        ? 'border-[#2B5CFF] bg-[var(--pill-on-bg)] shadow-md ring-2 ring-[#2B5CFF]/25'
                        : 'border-transparent bg-surface hover:bg-soft'
                    }`}
                  >
                    <span aria-hidden>{emoji}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </>
      );
    }

    // Bước 2: Độ tuổi của bé (0–10 tuổi)
    if (step === 'age') {
      return (
        <>
          {head(
            'Bước 2 · Độ tuổi',
            `${a.name?.trim() ? `Bé ${a.name.trim()}` : 'Bé'} bao nhiêu tuổi?`,
            'MasterVoca tự động điều chỉnh giao diện, kích thước nút và trò chơi phù hợp nhất.'
          )}
          <div role="radiogroup" aria-label="Độ tuổi của bé" className="grid gap-3 sm:grid-cols-2">
            {KIDS_AGES.map((id) => {
              const v = AGE_VIEW[id];
              const selected = a.age === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  data-testid={`onb-age-${id}`}
                  onClick={() => set('age', id)}
                  className={cardClass(selected)}
                >
                  <div className="mb-3 flex w-full items-center justify-between gap-2">
                    <span
                      className="flex h-12 w-12 items-center justify-center rounded-2xl text-[24px]"
                      style={{
                        background: selected ? 'rgb(255 255 255 / 0.18)' : `color-mix(in srgb, ${v.tint} 18%, transparent)`,
                      }}
                    >
                      <span aria-hidden>{v.emoji}</span>
                    </span>
                    <span
                      className={`rounded-full px-3 py-1 text-[12px] font-bold ${
                        selected ? 'bg-white/20 text-inherit' : 'bg-soft text-muted'
                      }`}
                    >
                      {v.badge}
                    </span>
                  </div>
                  <span className="text-[20px] font-extrabold tracking-[-0.01em]">{v.title}</span>
                  <span className={`mt-1 text-[13px] font-medium ${selected ? 'opacity-80' : 'text-muted'}`}>
                    {v.desc}
                  </span>
                </button>
              );
            })}
          </div>
        </>
      );
    }

    // Bước 3: Lộ trình học
    if (step === 'track') {
      return (
        <>
          {head(
            'Bước 3 · Mục tiêu',
            'Bé muốn học theo lộ trình nào?',
            'Bé có thể đổi hoặc học xen kẽ các chủ đề khác bất cứ lúc nào.'
          )}
          <div role="radiogroup" aria-label="Lộ trình học" className="grid gap-3 sm:grid-cols-3">
            {KIDS_TRACKS.map((id) => {
              const v = TRACK_VIEW[id];
              const selected = a.track === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  data-testid={`onb-track-${id}`}
                  onClick={() => set('track', id)}
                  className={cardClass(selected)}
                >
                  <div className="mb-3 flex w-full items-center justify-between gap-2">
                    <span
                      className="flex h-12 w-12 items-center justify-center rounded-2xl text-[24px]"
                      style={{
                        background: selected ? 'rgb(255 255 255 / 0.18)' : `color-mix(in srgb, ${v.tint} 18%, transparent)`,
                      }}
                    >
                      <span aria-hidden>{v.emoji}</span>
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                        selected ? 'bg-white/20 text-inherit' : 'bg-soft text-muted'
                      }`}
                    >
                      {v.badge}
                    </span>
                  </div>
                  <span className="text-[18px] font-extrabold leading-snug tracking-[-0.01em]">{v.title}</span>
                  <span className={`mt-1.5 text-[13px] font-medium ${selected ? 'opacity-80' : 'text-muted'}`}>
                    {v.desc}
                  </span>
                </button>
              );
            })}
          </div>
        </>
      );
    }

    // Bước 4: Trình độ & Thời lượng mỗi ngày
    if (step === 'level') {
      if (phase === 'quiz' && !isQuizSkipped(a.age)) {
        const q = miniQuiz[picks.length];
        if (!q) return null;
        return (
          <>
            {head(
              `Kiểm tra mini · Câu ${picks.length + 1}/${miniQuiz.length}`,
              q.word,
              'Chọn nghĩa tiếng Việt đúng nhất. Không chắc thì bấm "Bé chưa biết từ này" nhé!'
            )}
            <div role="group" aria-label="Đáp án" className="grid gap-3 sm:grid-cols-2">
              {q.options.map((opt, i) => (
                <button
                  key={`${q.id}-${i}`}
                  type="button"
                  data-testid="onb-quiz-option"
                  onClick={() => answerQuiz(i)}
                  className="fx-lift flex min-h-14 items-center gap-3 rounded-[20px] bg-surface px-4 py-3 text-left text-[15px] font-bold transition hover:bg-soft active:scale-[0.98]"
                >
                  <kbd aria-hidden className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-soft text-[12px] font-extrabold text-muted">
                    {i + 1}
                  </kbd>
                  <span>{opt}</span>
                </button>
              ))}
            </div>
            <button
              type="button"
              data-testid="onb-quiz-unknown"
              onClick={() => answerQuiz(-1)}
              className="mt-4 text-[14px] font-bold text-muted transition hover:text-ink"
            >
              Bé chưa biết từ này
            </button>
          </>
        );
      }

      const toddler = isQuizSkipped(a.age);

      return (
        <>
          {head(
            'Bước 4 · Trình độ & Thời lượng',
            toddler ? 'Chọn thời gian chơi & học mỗi ngày' : 'Trình độ hiện tại & thời gian mỗi ngày',
            toddler
              ? 'Bé 0–3 tuổi không cần kiểm tra trình độ — tự động bắt đầu từ cấp làm quen 0–3.0!'
              : 'Bé có thể làm bài kiểm tra mini 4 câu hoặc chọn nhanh cấp độ bên dưới.'
          )}

          {toddler ? (
            <div className="mb-6 flex items-center gap-4 rounded-[24px] bg-surface p-5">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#FF7A59]/15 text-[24px]">
                <span aria-hidden>🍼</span>
              </span>
              <div>
                <p className="text-[16px] font-extrabold">Cấp độ tự động: Làm quen (0–3.0)</p>
                <p className="mt-0.5 text-[13px] font-medium text-muted">
                  Tập trung vào hình ảnh to rõ, âm thanh vui tai và phát âm chuẩn cho bé.
                </p>
              </div>
            </div>
          ) : (
            <div className="mb-6">
              {phase === 'result' && a.level ? (
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-[24px] bg-[#30D158]/15 p-4">
                  <div className="flex items-center gap-3">
                    <Sparkles aria-hidden className="h-5 w-5 text-[#30D158]" />
                    <p className="text-[15px] font-extrabold">
                      Gợi ý sau bài test mini: <span className="text-[#2B5CFF]">{CEFR_LABEL[a.level]}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={startQuiz}
                    className="rounded-full bg-surface px-4 py-1.5 text-[13px] font-bold hover:bg-soft"
                  >
                    Làm lại
                  </button>
                </div>
              ) : (
                miniQuiz.length > 0 && (
                  <button
                    type="button"
                    data-testid="onb-quiz-start"
                    onClick={startQuiz}
                    className="fx-lift fx-glow mb-3 flex w-full items-center gap-4 rounded-[24px] bg-gradient-to-r from-[#2B5CFF] to-[#5AA2FF] p-4 text-left text-white"
                  >
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/20">
                      <Zap aria-hidden className="h-5 w-5" />
                    </span>
                    <span>
                      <span className="block text-[17px] font-extrabold">Kiểm tra nhanh 4 câu</span>
                      <span className="block text-[13px] font-medium text-white/85">
                        Chỉ mất 30 giây để xếp đúng cấp độ cho bé!
                      </span>
                    </span>
                  </button>
                )
              )}

              <div role="radiogroup" aria-label="Chọn cấp độ" className="grid gap-3 sm:grid-cols-2">
                {BAND_ORDER.map((b) => {
                  const v = LEVEL_VIEW[b];
                  const selected = a.level === b;
                  return (
                    <button
                      key={b}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      data-testid={`onb-level-${b}`}
                      onClick={() => set('level', b)}
                      className={cardClass(selected)}
                    >
                      <div className="mb-2 flex w-full items-center justify-between gap-2">
                        <span className="text-[24px]" aria-hidden>{v.emoji}</span>
                        <span
                          className="rounded-full px-3 py-1 text-[12px] font-extrabold"
                          style={{ background: BAND_COLOR[b], color: 'var(--on-band)' }}
                        >
                          {CEFR_LABEL[b]}
                        </span>
                      </div>
                      <span className="text-[17px] font-extrabold">{v.title}</span>
                      <span className={`mt-1 text-[13px] font-medium ${selected ? 'opacity-80' : 'text-muted'}`}>
                        {v.desc}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <p className="mb-3 text-[13px] font-bold text-muted">Thời gian học mỗi ngày</p>
            <div role="radiogroup" aria-label="Thời gian học mỗi ngày" className="grid gap-3 sm:grid-cols-3">
              {KIDS_MINUTES.map((m) => {
                const v = TIME_VIEW[m];
                const selected = a.minutes === m;
                const TimeIcon = v.Icon;
                return (
                  <button
                    key={m}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    data-testid={`onb-time-${m}`}
                    onClick={() => set('minutes', m)}
                    className={cardClass(selected)}
                  >
                    <span
                      className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-2xl"
                      style={{
                        background: selected ? 'rgb(255 255 255 / 0.18)' : `color-mix(in srgb, ${v.tint} 18%, transparent)`,
                        color: selected ? 'inherit' : v.tint,
                      }}
                    >
                      <TimeIcon aria-hidden className="h-5 w-5" />
                    </span>
                    <span className="text-[18px] font-extrabold">{v.label}</span>
                    <span className={`mt-0.5 text-[12px] font-bold ${selected ? 'opacity-85' : 'text-ink'}`}>
                      ~{WORDS_PER_DAY[m]} từ mới / ngày
                    </span>
                    <span className={`mt-0.5 text-[12px] font-medium ${selected ? 'opacity-75' : 'text-muted'}`}>
                      {v.desc}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </>
      );
    }

    // Bước 5: Kế hoạch cá nhân hóa & CTA vào Trang Chủ
    const displayName = a.name?.trim() || 'Bé';
    const trackInfo = TRACK_VIEW[a.track ?? 'talk'];
    const ageInfo = AGE_VIEW[ageId];

    return (
      <>
        <div className="mb-4 flex items-center gap-3">
          <Mascot mood="cheer" size={68} />
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-surface text-[32px] shadow-sm">
            <span aria-hidden>{avatar}</span>
          </span>
        </div>
        {head(
          'Bước 5 · Lộ trình riêng của bé',
          `Chào ${displayName}! Mọi thứ đã sẵn sàng`,
          'Lộ trình được thiết kế riêng theo độ tuổi và mục tiêu của bé.'
        )}
        <div data-testid="onb-plan" className="grid gap-3 sm:grid-cols-[1.35fr_1fr]">
          <div className="rounded-[28px] bg-gradient-to-br from-[#2B5CFF] to-[#4A7CFF] p-6 text-white sm:row-span-2">
            <p className="text-[12px] font-bold uppercase tracking-[0.1em] text-white/75">Nhịp học mỗi ngày</p>
            <p className="mt-1 text-[36px] font-extrabold leading-tight tracking-[-0.03em]">
              {goal.minutes} phút
            </p>
            <ol className="mt-4 space-y-2.5 text-[14px] font-semibold">
              <li>① Nghe & chạm học ~{WORDS_PER_DAY[goal.minutes]} từ mới vui nhộn</li>
              <li>② Ôn nhanh từ sắp quên để nhớ lâu</li>
              <li>③ Chơi mini game săn sao & mở khóa phần thưởng</li>
            </ol>
          </div>
          <div className="rounded-[28px] bg-[var(--sun)] p-5 text-[#1C1400]">
            <p className="text-[12px] font-bold uppercase tracking-[0.1em] opacity-65">Lộ trình & Độ tuổi</p>
            <p className="mt-1 text-[19px] font-extrabold leading-tight">
              {trackInfo.emoji} {trackInfo.title}
            </p>
            <p className="mt-1 text-[13px] font-semibold opacity-75">
              {ageInfo.title} ({ageInfo.badge}) · Cấp {CEFR_LABEL[band]}
            </p>
          </div>
          <div className="rounded-[28px] bg-surface p-5">
            <p className="widget-label">Bài học đầu tiên</p>
            <p className="mt-1 truncate text-[19px] font-extrabold" title={plan.nextTopic?.title}>
              {plan.nextTopic?.title ?? 'Khám phá chủ đề đầu tiên'}
            </p>
          </div>
        </div>

        <button
          type="button"
          data-testid="onb-finish"
          onClick={finish}
          className="fx-lift fx-glow mt-6 flex h-16 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#FF7A59] via-[#FF9F0A] to-[#2B5CFF] px-8 text-[19px] font-extrabold text-white shadow-xl transition active:scale-[0.98]"
        >
          🚀 Vào Trang Chủ ngay!
        </button>
      </>
    );
  };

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
                  <i
                    key={s}
                    className={`block h-[7px] rounded-full transition-all duration-500 ${
                      i === at ? 'w-5 bg-white' : i < at ? 'w-[7px] bg-[#30D158]' : 'w-[7px] bg-white/25'
                    }`}
                  />
                ))}
              </span>
              <span>{STEP_HINT[step]}</span>
            </span>
          </IslandShell>
        </div>
      </IslandDock>

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-5 pb-32 pt-20">
        <div key={`${step}-${phase}`} className="island-in">
          {renderBody()}
        </div>
      </main>

      <footer className="fixed inset-x-0 bottom-0 z-10 bg-gradient-to-t from-[var(--bg)] from-60% to-transparent">
        <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-3 px-5 pb-6 pt-8">
          <button
            type="button"
            data-testid="onb-back"
            onClick={back}
            className={`${btn} bg-surface ${at === 0 && !quizzing ? 'invisible' : ''}`}
          >
            <ArrowLeft aria-hidden className="h-4 w-4" />
            Quay lại
          </button>
          {!quizzing && step !== 'plan' && (
            <button
              type="button"
              data-testid="onb-next"
              onClick={next}
              disabled={!ready}
              className={`${btn} fx-lift fx-glow bg-[#2B5CFF] text-white`}
            >
              Tiếp tục
              <ArrowRight aria-hidden className="h-4 w-4" />
            </button>
          )}
        </div>
      </footer>
    </div>
  );
};
