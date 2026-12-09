/**
 * Logic tính toán thuần cho trò chơi Chính tả (TypingLauncherArena)
 */

export const INITIAL_LIVES = 3;
export const WORDS_PER_ROUND = 10;
export const MAX_HINTS_PER_ROUND = 2;
export const HINT_PENALTY_XP = 5;
export const BASE_WORD_XP = 10;
export const MAX_TIME_BONUS_XP = 15;
export const FIRST_LETTER_AUTO_HINT_THRESHOLD = 2;

/**
 * Tính số từ gõ mỗi phút (Words Per Minute) theo chuẩn 5 phím = 1 từ.
 * Trả về 0 nếu thời gian < 5 giây hoặc không có phím đúng.
 */
export function wpm(correctKeys: number, seconds: number): number {
  if (seconds < 5 || correctKeys <= 0) return 0;
  return Math.round((correctKeys / 5) * (60 / seconds));
}

/**
 * Tính độ chính xác dạng % làm tròn (0..100).
 * Trả về 100 nếu chưa gõ phím nào (keys <= 0).
 */
export function accuracyPct(correct: number, keys: number): number {
  if (keys <= 0) return 100;
  return Math.round((Math.max(0, correct) / keys) * 100);
}

const COMBO_MILESTONES = new Set([3, 5, 8, 10, 15, 20, 30, 50]);

/**
 * Kiểm tra combo có chạm các mốc đặc biệt: 3, 5, 8, 10, 15, 20, 30, 50.
 */
export function comboMilestone(combo: number): boolean {
  return COMBO_MILESTONES.has(combo);
}

/**
 * Cấp độ ngọn lửa streak cho đảo thông báo:
 * 2-4: 'warm', 5-9: 'hot', >= 10: 'blaze'.
 */
export function streakLevel(combo: number): 'warm' | 'hot' | 'blaze' {
  if (combo >= 10) return 'blaze';
  if (combo >= 5) return 'hot';
  return 'warm';
}

/**
 * Giới hạn tần suất phát sự kiện (throttle), mặc định tối thiểu cách nhau minIntervalMs (400ms).
 */
export function canTriggerEvent(lastTime: number, now: number, minIntervalMs = 400): boolean {
  if (lastTime <= 0) return true;
  return now - lastTime >= minIntervalMs;
}

/**
 * Tiến độ hoàn thành từ dạng % làm tròn (0..100).
 */
export function wordProgressPct(currentWordIndex: number, totalWords: number): number {
  if (totalWords <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((currentWordIndex / totalWords) * 100)));
}

/**
 * Thời gian tối đa (giây) cho một từ tỉ lệ thuận với độ dài từ.
 * Tối thiểu 8 giây, mỗi chữ cái +2 giây, trần tối đa 30 giây.
 */
export function timeForWord(len: number): number {
  if (len <= 0) return 8;
  return Math.min(30, Math.max(8, 5 + len * 2));
}

/**
 * Tính điểm thưởng khi hoàn thành từ:
 * - Điểm cơ bản: 10 XP
 * - Thưởng thời gian: tỉ lệ với thời gian còn lại, có TRẦN (tối đa 15 XP)
 * - Hệ số nhân combo: combo >= 10: 2.5x, combo >= 5: 2.0x, combo >= 2: 1.5x, còn lại 1x
 */
export function calculateWordScore(
  timeLeftSeconds: number,
  maxTimeSeconds: number,
  combo: number
): {
  base: number;
  timeBonus: number;
  multiplier: number;
  total: number;
} {
  const base = BASE_WORD_XP;
  let timeBonus = 0;
  if (maxTimeSeconds > 0 && timeLeftSeconds > 0) {
    const ratio = Math.min(1, Math.max(0, timeLeftSeconds / maxTimeSeconds));
    timeBonus = Math.min(MAX_TIME_BONUS_XP, Math.round(ratio * MAX_TIME_BONUS_XP));
  }
  let multiplier = 1;
  if (combo >= 10) multiplier = 2.5;
  else if (combo >= 5) multiplier = 2;
  else if (combo >= 2) multiplier = 1.5;

  const total = Math.round((base + timeBonus) * multiplier);
  return { base, timeBonus, multiplier, total };
}

/**
 * Mức cảnh báo mạng sống cho Dynamic Island:
 * <= 1 tim: 'critical', 2 tim: 'warn', 3 tim: 'ok'
 */
export function livesLevel(lives: number): 'ok' | 'warn' | 'critical' {
  if (lives <= 1) return 'critical';
  if (lives === 2) return 'warn';
  return 'ok';
}

/**
 * Kiểm tra xem có nên tự động gợi ý chữ đầu sau nhiều lần gõ sai không.
 */
export function shouldAutoHintFirstLetter(firstLetterErrors: number): boolean {
  return firstLetterErrors >= FIRST_LETTER_AUTO_HINT_THRESHOLD;
}

/**
 * Rung nhẹ haptic qua navigator.vibrate, bọc try/catch và bỏ qua nếu bật giảm chuyển động.
 */
export function triggerHaptic(durationMs: number): void {
  try {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return;
    const mm =
      typeof window.matchMedia === 'function'
        ? window.matchMedia
        : typeof matchMedia === 'function'
          ? matchMedia
          : undefined;
    if (mm && mm('(prefers-reduced-motion: reduce)')?.matches) {
      return;
    }
    if (typeof navigator.vibrate === 'function') {
      navigator.vibrate(durationMs);
    }
  } catch {
    // bỏ qua nếu thiết bị không hỗ trợ rung
  }
}
