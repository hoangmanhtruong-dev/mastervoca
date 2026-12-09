/**
 * Logic onboarding 100% dành cho trẻ 0–10 tuổi (hàm thuần, cố định 5 bước).
 * Các bước: profile (tên & nhân vật) -> age (độ tuổi) -> track (lộ trình) -> level (trình độ & thời lượng) -> plan (kế hoạch).
 */
import type { LevelBand } from '@/types/vocab';
import type { World } from '@/lib/core/profiles';
import { BAND_ORDER, clampTarget, type GoalKind, type LearningGoal, type PlacementQuestion } from '@/lib/learning/roadmap';

export type KidsAgeId = 'toddler' | 'preschool' | 'grade12' | 'grade35';
export type KidsTrackId = 'sgk' | 'cambridge' | 'talk';
export type KidsMinutes = 10 | 15 | 20;
export type StepId = 'profile' | 'age' | 'track' | 'level' | 'plan';

export const KIDS_AVATARS = ['🦊', '🐼', '🐯', '🐸', '🦄', '🐙', '🐰', '🦁'] as const;
export const KIDS_MINUTES = [10, 15, 20] as const;
export const KIDS_AGES: readonly KidsAgeId[] = ['toddler', 'preschool', 'grade12', 'grade35'];
export const KIDS_TRACKS: readonly KidsTrackId[] = ['sgk', 'cambridge', 'talk'];
export const ONBOARDING_STEPS: readonly StepId[] = ['profile', 'age', 'track', 'level', 'plan'];

export const AGE_WORLD: Record<KidsAgeId, World> = {
  toddler: 'kid',
  preschool: 'kid',
  grade12: 'arena',
  grade35: 'arena',
};

export const AGE_DEFAULT_BAND: Record<KidsAgeId, LevelBand> = {
  toddler: '0-3.0',
  preschool: '0-3.0',
  grade12: '0-3.0',
  grade35: '3.5-5.0',
};

export interface OnboardingAnswers {
  name?: string;
  avatar?: string;
  age?: KidsAgeId;
  track?: KidsTrackId;
  level?: LevelBand;
  minutes?: 10 | 15 | 20;
}

/** Luồng onboarding luôn cố định 5 bước cho trẻ 0–10 tuổi */
export function onboardingSteps(a?: OnboardingAnswers): StepId[] {
  void a;
  return [...ONBOARDING_STEPS];
}

/** Bé 0–3 tuổi tự động bỏ qua bài kiểm tra trình độ và bắt đầu từ cấp làm quen 0–3.0 */
export function isQuizSkipped(age: KidsAgeId | undefined): boolean {
  return age === 'toddler';
}

export function canContinue(step: StepId, a: OnboardingAnswers): boolean {
  switch (step) {
    case 'profile':
      return true;
    case 'age':
      return !!a.age && KIDS_AGES.includes(a.age);
    case 'track':
      return !!a.track && KIDS_TRACKS.includes(a.track);
    case 'level':
      return !!a.minutes && (isQuizSkipped(a.age) || !!a.level);
    case 'plan':
      return true;
  }
}

/** Cập nhật một câu trả lời; khi chọn 0–3 tuổi sẽ tự gán cấp làm quen 0–3.0 */
export function answer<K extends keyof OnboardingAnswers>(
  a: OnboardingAnswers,
  key: K,
  value: OnboardingAnswers[K]
): OnboardingAnswers {
  if (a[key] === value) return a;
  const next: OnboardingAnswers = { ...a, [key]: value };
  if (key === 'age' && value === 'toddler') {
    next.level = '0-3.0';
  }
  return next;
}

/** Luôn trả về một LearningGoal hợp lệ cho mọi độ tuổi 0–10 */
export function buildGoal(a: OnboardingAnswers, today: string): LearningGoal {
  const start: LevelBand = isQuizSkipped(a.age)
    ? '0-3.0'
    : (a.level ?? (a.age ? AGE_DEFAULT_BAND[a.age] : '0-3.0'));
  const kind: GoalKind =
    a.age === 'toddler' || (a.age === 'preschool' && start === '0-3.0' && a.track !== 'cambridge')
      ? 'basic'
      : 'talk';
  const target = clampTarget(start, kind === 'basic' ? '0-3.0' : '3.5-5.0');
  return {
    kind,
    start,
    target,
    minutes: a.minutes ?? 10,
    setAt: today,
  };
}

/** Bỏ qua: thiết lập mặc định thân thiện cho bé */
export const SKIP_ANSWERS: OnboardingAnswers = {
  name: 'Bé',
  avatar: '🦊',
  age: 'preschool',
  track: 'talk',
  level: '0-3.0',
  minutes: 10,
};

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

export function sanitizeDraft(v: unknown): { step: StepId; answers: OnboardingAnswers } | null {
  const d = v as { step?: unknown; answers?: Record<string, unknown> } | null;
  if (!d || typeof d !== 'object' || !ONBOARDING_STEPS.includes(d.step as StepId) || !d.answers || typeof d.answers !== 'object') {
    return null;
  }
  const r = d.answers;
  const pick = <T,>(val: unknown, ok: readonly T[]): T | undefined => (ok.includes(val as T) ? (val as T) : undefined);
  const answers: OnboardingAnswers = {
    name: typeof r.name === 'string' ? r.name.slice(0, 20) : undefined,
    avatar: pick(r.avatar, KIDS_AVATARS),
    age: pick(r.age, KIDS_AGES),
    track: pick(r.track, KIDS_TRACKS),
    level: pick(r.level, BAND_ORDER),
    minutes: pick(r.minutes, KIDS_MINUTES),
  };
  (Object.keys(answers) as (keyof OnboardingAnswers)[]).forEach((k) => {
    if (answers[k] === undefined) delete answers[k];
  });
  if (answers.age === 'toddler') {
    answers.level = '0-3.0';
  }
  const steps = onboardingSteps(answers);
  let step = d.step as StepId;
  const at = steps.indexOf(step);
  const firstOpen = steps.findIndex((s) => !canContinue(s, answers));
  if (at < 0 || (firstOpen >= 0 && firstOpen < at)) {
    step = steps[Math.max(0, firstOpen)];
  }
  return { step, answers };
}
