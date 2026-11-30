/**
 * Logic onboarding (hàm thuần). Chia người dùng theo 4 trục: độ tuổi (đổi giao diện), mục tiêu (bộ từ),
 * trình độ (điểm bắt đầu), thời gian (lượng mỗi ngày). Xem docs/ONBOARDING-PLAN.md.
 */
import type { LevelBand } from '@/types/vocab';
import type { World } from '@/lib/profiles';
import { addDays } from '@/lib/dates';
import { BAND_ORDER, clampTarget, GOAL_MINUTES, GOAL_PACKS, type GoalKind, type GoalMinutes, type GoalPack, type LearningGoal, type PlacementQuestion } from '@/lib/roadmap';

export type Who = 'me' | 'child';
export type AgeId = 'kid' | 'arena' | 'teen' | 'adult';
export type GoalId = 'basic' | 'talk' | 'exam' | 'work';
export type StepId = 'who' | 'age' | 'goal' | 'detail' | 'level' | 'time' | 'name' | 'plan';
export type ExamWithin = 1 | 3 | 6 | 0;

export interface OnboardingAnswers {
  who?: Who;
  age?: AgeId;
  goal?: GoalId;
  pack?: GoalPack;
  /** Điểm TOEIC hoặc bậc VSTEP mục tiêu (tuỳ chọn) */
  target?: number;
  /** Thi trong khoảng bao nhiêu tháng nữa; 0 = chưa biết */
  within?: ExamWithin;
  level?: LevelBand;
  minutes?: GoalMinutes;
  name?: string;
  /** Bé học: giới hạn phút mỗi ngày (0 = không giới hạn) */
  kidsLimit?: 0 | 10 | 20;
}

export const AGE_WORLD: Record<AgeId, World> = { kid: 'kid', arena: 'arena', teen: 'warrior', adult: 'warrior' };
export const EXAM_PACKS: readonly GoalPack[] = ['toeic', 'ielts', 'vstep'];
export const WORK_PACKS: readonly GoalPack[] = ['it', 'email', 'finance'];
export const EXAM_WITHIN: readonly ExamWithin[] = [1, 3, 6, 0];
export const KIDS_LIMITS = [10, 20, 0] as const;
/** Các mức mục tiêu chọn được theo kỳ thi */
export const TARGETS: Partial<Record<GoalPack, readonly number[]>> = { toeic: [450, 600, 750, 900], vstep: [3, 4, 5] };

export const agesFor = (who: Who | undefined): AgeId[] => (who === 'child' ? ['kid', 'arena'] : ['arena', 'teen', 'adult']);
/** Trẻ 7–14 chỉ chọn nền tảng và giao tiếp */
export const goalsFor = (age: AgeId | undefined): GoalId[] => (age === 'arena' ? ['basic', 'talk'] : ['exam', 'basic', 'talk', 'work']);
export const packsFor = (goal: GoalId | undefined): readonly GoalPack[] => (goal === 'exam' ? EXAM_PACKS : goal === 'work' ? WORK_PACKS : []);

/** Các bước theo câu trả lời hiện tại (đổi câu trả lời trước thì các bước sau đổi theo) */
export function onboardingSteps(a: OnboardingAnswers): StepId[] {
  if (a.age === 'kid') return ['who', 'age', 'name', 'plan'];
  const steps: StepId[] = ['who', 'age', 'goal'];
  if (a.goal === 'exam' || a.goal === 'work') steps.push('detail');
  steps.push('level', 'time', 'name', 'plan');
  return steps;
}

export function canContinue(step: StepId, a: OnboardingAnswers): boolean {
  switch (step) {
    case 'who':
      return !!a.who;
    case 'age':
      return !!a.age && agesFor(a.who).includes(a.age);
    case 'goal':
      return !!a.goal && goalsFor(a.age).includes(a.goal);
    case 'detail':
      return !!a.pack && packsFor(a.goal).includes(a.pack);
    case 'level':
      return !!a.level;
    case 'time':
      return !!a.minutes;
    default:
      return true;
  }
}

/** Đổi một câu trả lời thì xoá các câu phụ thuộc vào nó */
export function answer<K extends keyof OnboardingAnswers>(a: OnboardingAnswers, key: K, value: OnboardingAnswers[K]): OnboardingAnswers {
  if (a[key] === value) return a;
  const next: OnboardingAnswers = { ...a, [key]: value };
  if (key === 'who') {
    delete next.age;
    delete next.goal;
    delete next.pack;
    delete next.within;
    delete next.target;
  }
  if (key === 'pack') delete next.target;
  if (key === 'age') {
    if (next.goal && !goalsFor(next.age).includes(next.goal)) delete next.goal;
    if (!next.goal) {
      delete next.pack;
      delete next.within;
      delete next.target;
    }
  }
  if (key === 'goal') {
    delete next.pack;
    delete next.within;
    delete next.target;
  }
  return next;
}

/** `kind` đi kèm mục tiêu theo bộ: bản app cũ không biết `pack` thì vẫn hiểu được mục tiêu này */
export const packKind = (pack: GoalPack, start: LevelBand): GoalKind => (pack !== 'ielts' ? 'talk' : start === '7.0-8.0' ? 'ielts8' : 'ielts65');

/** Mục tiêu học tạo từ câu trả lời; Bé học không có mục tiêu */
export function buildGoal(a: OnboardingAnswers, today: string): LearningGoal | null {
  if (a.age === 'kid') return null;
  const start = a.level ?? '0-3.0';
  const pack = a.goal === 'exam' || a.goal === 'work' ? a.pack : undefined;
  // Bản app cũ không biết `pack`: chọn kind gần nhất để mục tiêu vẫn có nghĩa ở đó
  const kind: GoalKind = a.goal === 'basic' ? 'basic' : pack ? packKind(pack, start) : 'talk';
  const target = clampTarget(start, kind === 'basic' ? '0-3.0' : kind === 'talk' ? '3.5-5.0' : kind === 'ielts65' ? '5.5-6.5' : '7.0-8.0');
  const months = a.goal === 'exam' ? a.within : 0;
  return {
    kind,
    start,
    target,
    minutes: a.minutes ?? 10,
    ...(months ? { examDate: addDays(today, months * 30) } : {}),
    setAt: today,
    ...(pack ? { pack } : {}),
    ...(pack === 'toeic' && a.target && TARGETS.toeic!.includes(a.target) ? { targetScore: a.target } : {}),
    ...(pack === 'vstep' && a.target && TARGETS.vstep!.includes(a.target) ? { targetLevel: a.target as 3 | 4 | 5 } : {}),
  };
}

/** Bỏ qua: mặc định nhẹ nhàng, không đoán người dùng thi gì */
export const SKIP_ANSWERS: OnboardingAnswers = { who: 'me', age: 'adult', goal: 'talk', level: '0-3.0', minutes: 10 };

/**
 * Kiểm tra trình độ thích ứng: đi từ cấp thấp lên, cấp nào sai quá 1/4 thì dừng và trả về cấp đó.
 * Trả null khi cần hỏi tiếp. Đáp án -1 là "Không biết".
 */
export function placementStop(questions: readonly PlacementQuestion[], answers: readonly number[]): LevelBand | null {
  for (const band of BAND_ORDER) {
    const qs = questions.map((q, i) => ({ q, i })).filter((x) => x.q.band === band);
    if (qs.length === 0) continue;
    if (qs.some((x) => x.i >= answers.length)) return null;
    const right = qs.filter((x) => answers[x.i] === x.q.answer).length;
    if (right < Math.ceil(qs.length * 0.75)) return band;
  }
  return BAND_ORDER[BAND_ORDER.length - 1];
}

/* ===== Lưu dở dang: đóng app giữa chừng thì lần sau tiếp tục ===== */

export const DRAFT_KEY = 'mastervoca_onboarding_draft';
const STEPS: readonly StepId[] = ['who', 'age', 'goal', 'detail', 'level', 'time', 'name', 'plan'];

export function sanitizeDraft(v: unknown): { step: StepId; answers: OnboardingAnswers } | null {
  const d = v as { step?: unknown; answers?: Record<string, unknown> } | null;
  if (!d || typeof d !== 'object' || !STEPS.includes(d.step as StepId) || !d.answers || typeof d.answers !== 'object') return null;
  const r = d.answers;
  const pick = <T,>(val: unknown, ok: readonly T[]): T | undefined => (ok.includes(val as T) ? (val as T) : undefined);
  const answers: OnboardingAnswers = {
    who: pick(r.who, ['me', 'child'] as const),
    age: pick(r.age, ['kid', 'arena', 'teen', 'adult'] as const),
    goal: pick(r.goal, ['basic', 'talk', 'exam', 'work'] as const),
    pack: pick(r.pack, GOAL_PACKS),
    within: pick(r.within, EXAM_WITHIN),
    target: pick(r.target, TARGETS[pick(r.pack, GOAL_PACKS) ?? 'it'] ?? []),
    level: pick(r.level, BAND_ORDER),
    minutes: pick(r.minutes, GOAL_MINUTES),
    name: typeof r.name === 'string' ? r.name.slice(0, 20) : undefined,
    kidsLimit: pick(r.kidsLimit, KIDS_LIMITS),
  };
  (Object.keys(answers) as (keyof OnboardingAnswers)[]).forEach((k) => answers[k] === undefined && delete answers[k]);
  // Bước đã lưu phải còn nằm trong luồng và mọi bước trước nó đã trả lời xong
  const steps = onboardingSteps(answers);
  let step = d.step as StepId;
  const at = steps.indexOf(step);
  const firstOpen = steps.findIndex((s) => !canContinue(s, answers));
  if (at < 0 || (firstOpen >= 0 && firstOpen < at)) step = steps[Math.max(0, firstOpen)];
  return { step, answers };
}
