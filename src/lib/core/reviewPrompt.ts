import { readJson, writeJson } from '@/lib/core/store';

export const REVIEW_STORAGE_KEY = 'mv_review_prompt_v1';
export const REVIEW_COOLDOWN_DAYS = 30;
export const REVIEW_COOLDOWN_MS = REVIEW_COOLDOWN_DAYS * 24 * 60 * 60 * 1000;
export const MAX_REVIEW_PROMPTS = 3;
export const MIN_STREAK_FOR_REVIEW = 5;
export const MIN_BOSS_VICTORIES_FOR_REVIEW = 1;

export interface ReviewPromptState {
  shownCount: number;
  lastShownAt: number | null;
  lastDismissedAt: number | null;
  completedAt: number | null;
}

export interface ReviewEligibilityContext {
  /** Tổng số lần thắng Trùm Cuối Tuần */
  bossVictories?: number;
  /** Cờ rút gọn cho biết bé đã thắng ít nhất 1 trận Trùm */
  hasBossVictory?: boolean;
  /** Chuỗi ngày học liên tiếp hiện tại */
  streakDays?: number;
}

export interface ParentGateMath {
  a: number;
  b: number;
  question: string;
  answer: number;
}

const DEFAULT_STATE: ReviewPromptState = {
  shownCount: 0,
  lastShownAt: null,
  lastDismissedAt: null,
  completedAt: null,
};

function sanitizeState(raw: unknown): ReviewPromptState {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_STATE };
  const obj = raw as Record<string, unknown>;
  const numOrNull = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const shownCount = typeof obj.shownCount === 'number' && Number.isFinite(obj.shownCount) && obj.shownCount >= 0
    ? Math.floor(obj.shownCount)
    : 0;
  return {
    shownCount,
    lastShownAt: numOrNull(obj.lastShownAt),
    lastDismissedAt: numOrNull(obj.lastDismissedAt),
    completedAt: numOrNull(obj.completedAt),
  };
}

export function getReviewPromptState(): ReviewPromptState {
  return sanitizeState(readJson(REVIEW_STORAGE_KEY));
}

function saveState(next: ReviewPromptState): void {
  writeJson(REVIEW_STORAGE_KEY, next);
}

/**
 * Kiểm tra xem có nên gợi ý phụ huynh đánh giá app trên Microsoft Store không.
 * Chỉ kích hoạt sau khi bé đạt cột mốc: thắng Trùm Cuối Tuần đầu tiên HOẶC đạt chuỗi 5 ngày học.
 * Tôn trọng thời gian chờ 30 ngày, tối đa 3 lần trọn đời, và tắt vĩnh viễn sau khi đã đánh giá.
 */
export function shouldShowReviewPrompt(
  ctx: ReviewEligibilityContext,
  now: number = Date.now(),
): boolean {
  const reachedBoss = Boolean(ctx.hasBossVictory) || (ctx.bossVictories ?? 0) >= MIN_BOSS_VICTORIES_FOR_REVIEW;
  const reachedStreak = (ctx.streakDays ?? 0) >= MIN_STREAK_FOR_REVIEW;
  if (!reachedBoss && !reachedStreak) return false;

  const state = getReviewPromptState();
  if (state.completedAt !== null) return false;
  if (state.shownCount >= MAX_REVIEW_PROMPTS) return false;

  const lastInteraction = Math.max(state.lastShownAt ?? 0, state.lastDismissedAt ?? 0);
  if (lastInteraction > 0 && now - lastInteraction < REVIEW_COOLDOWN_MS) {
    return false;
  }

  return true;
}

/** Ghi nhận đã hiển thị thẻ gợi ý đánh giá (tăng bộ đếm trọn đời và bắt đầu cooldown 30 ngày) */
export function markReviewPromptShown(now: number = Date.now()): ReviewPromptState {
  const prev = getReviewPromptState();
  const next: ReviewPromptState = {
    ...prev,
    shownCount: prev.shownCount + 1,
    lastShownAt: now,
  };
  saveState(next);
  return next;
}

/** Ghi nhận phụ huynh đã hoàn tất mở trang đánh giá (không bao giờ nhắc lại) */
export function markReviewCompleted(now: number = Date.now()): ReviewPromptState {
  const prev = getReviewPromptState();
  const next: ReviewPromptState = {
    ...prev,
    completedAt: now,
  };
  saveState(next);
  return next;
}

/** Ghi nhận phụ huynh chọn "Để sau" (áp dụng cooldown 30 ngày) */
export function markReviewDismissed(now: number = Date.now()): ReviewPromptState {
  const prev = getReviewPromptState();
  const next: ReviewPromptState = {
    ...prev,
    lastDismissedAt: now,
  };
  saveState(next);
  return next;
}

/**
 * Tạo phép nhân cho Cổng Phụ Huynh (a × b = ?), độ khó phù hợp người lớn (6..12 × 6..12)
 * để đảm bảo chỉ phụ huynh mới mở liên kết ngoài Microsoft Store.
 */
export function generateParentGateMath(rng: () => number = Math.random): ParentGateMath {
  const pick = (min: number, max: number): number => {
    const r = Math.min(0.999999, Math.max(0, rng()));
    return min + Math.floor(r * (max - min + 1));
  };
  const a = pick(6, 12);
  const b = pick(6, 12);
  return {
    a,
    b,
    question: `${a} × ${b} = ?`,
    answer: a * b,
  };
}
