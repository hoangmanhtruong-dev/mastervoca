/**
 * Tiện ích và cấu hình chuyển câu tự động khi người chơi trả lời đúng.
 */

export const AUTO_ADVANCE_MS = 1100;

/**
 * Xác định xem có nên tự động chuyển câu hay không.
 * Trả về true khi người chơi trả lời đúng.
 */
export function shouldAutoAdvance(correct: boolean): boolean {
  return correct;
}
