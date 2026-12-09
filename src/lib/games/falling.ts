/**
 * Logic tính toán thuần cho trò chơi Chữ rơi (FallingWordsArena)
 */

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
 * Mức khẩn cấp của mạng: còn <= 1 mạng thì trả về 'warn'.
 */
export function livesLevel(lives: number): 'ok' | 'warn' {
  return lives <= 1 ? 'warn' : 'ok';
}

/**
 * Số điểm nhận được trong lần hạ từ.
 */
export function killDelta(prevScore: number, nextScore: number): number {
  return Math.max(0, nextScore - prevScore);
}

/**
 * Khoảng thời gian mặc định lặp lại phát âm từ mục tiêu trong chế độ nghe (3.5 giây = 3500ms).
 */
export const DEFAULT_AUDIO_REPEAT_INTERVAL_MS = 3500;

/**
 * Chọn từ mục tiêu âm thanh trong chế độ nghe:
 * Là từ thấp nhất trên sân (toạ độ y lớn nhất - gần vạch thua nhất).
 * Trả về null nếu danh sách rỗng.
 */
export function pickAudioFocus<T extends { y: number }>(falling: readonly T[]): T | null {
  if (!falling || falling.length === 0) return null;
  let lowest = falling[0];
  for (let i = 1; i < falling.length; i++) {
    if (falling[i].y > lowest.y) {
      lowest = falling[i];
    }
  }
  return lowest;
}

/**
 * Kiểm tra xem đã đến lúc lặp lại phát âm từ mục tiêu hay chưa.
 * - Không lặp lại nếu đang trong quá trình phát âm (isSpeaking = true).
 * - Lặp lại khi khoảng thời gian trôi qua từ lần phát gần nhất (now - lastSpokenAt) >= intervalMs.
 */
export function shouldRepeatAudio(
  now: number,
  lastSpokenAt: number,
  intervalOrOptions?: number | { intervalMs?: number; isSpeaking?: boolean } | boolean,
  isSpeakingArg?: boolean
): boolean {
  let intervalMs = DEFAULT_AUDIO_REPEAT_INTERVAL_MS;
  let isSpeaking = false;

  if (typeof intervalOrOptions === 'number') {
    intervalMs = intervalOrOptions;
    if (typeof isSpeakingArg === 'boolean') {
      isSpeaking = isSpeakingArg;
    }
  } else if (typeof intervalOrOptions === 'boolean') {
    isSpeaking = intervalOrOptions;
  } else if (intervalOrOptions && typeof intervalOrOptions === 'object') {
    if (typeof intervalOrOptions.intervalMs === 'number') {
      intervalMs = intervalOrOptions.intervalMs;
    }
    if (typeof intervalOrOptions.isSpeaking === 'boolean') {
      isSpeaking = intervalOrOptions.isSpeaking;
    }
  }

  if (isSpeaking) return false;
  return now - lastSpokenAt >= intervalMs;
}

