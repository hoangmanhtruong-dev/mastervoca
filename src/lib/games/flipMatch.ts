import type { VocabWord } from '@/types/vocab';
import type { Rng } from '@/lib/core/rng';
import { shuffle } from '@/lib/core/rng';

export const MAX_PAIRS = 8; // bàn 4x4

export interface FlipCard {
  /** id duy nhất của thẻ */
  id: string;
  /** Hai thẻ cùng pairId thì là một cặp đúng */
  pairId: string;
  kind: 'word' | 'meaning';
  text: string;
}

/** Dựng bàn: mỗi từ cho một thẻ "từ" và một thẻ "nghĩa", trộn ngẫu nhiên. */
export function buildBoard(
  words: readonly VocabWord[],
  meaningOf: (w: VocabWord) => string,
  rng: Rng = Math.random,
  maxPairs = MAX_PAIRS
): FlipCard[] {
  const chosen = words.slice(0, maxPairs);
  const cards: FlipCard[] = [];
  for (const w of chosen) {
    cards.push({ id: `${w.id}:w`, pairId: w.id, kind: 'word', text: w.word });
    cards.push({ id: `${w.id}:m`, pairId: w.id, kind: 'meaning', text: meaningOf(w) });
  }
  return shuffle(cards, rng);
}

/** Thời gian tối đa cho một bàn (giây). Hết giờ thì ván kết thúc với số cặp đã ghép. */
export const TIME_LIMIT = 120;
/** Còn chừng này giây thì Dynamic Island báo "sắp hết giờ" và đồng hồ chuyển đỏ */
export const WARN_AT = 15;
/** Còn chừng này giây thì mỗi giây có nhịp đếm */
export const CRITICAL_AT = 5;
/** Điểm trừ mỗi lần lật nhầm (không xuống dưới 0) */
export const MISS_PENALTY = 10;

/** Điểm một cặp ghép đúng: 100, cộng thêm 25 cho mỗi cặp liên tiếp (tối đa chuỗi 6 → 225) */
export function matchGain(streak: number): number {
  return 100 + 25 * (Math.min(Math.max(1, Math.floor(streak)), 6) - 1);
}

/** Thưởng thời gian khi ghép hết bàn: 5 điểm cho mỗi giây còn lại */
export function timeBonus(secondsLeft: number): number {
  return 5 * Math.max(0, Math.floor(secondsLeft));
}
