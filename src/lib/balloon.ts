/** Cứu khinh khí cầu: kiểu treo cổ, mỗi chữ đoán sai làm nổ một quả bóng, hết bóng thì rơi xuống gai. */

export const MAX_WRONG = 6; // số bóng
export const HINTS_PER_ROUND = 2;
export const HINT_PENALTY = 25;

export interface BalloonState {
  word: string;
  guessed: string[];
  wrong: number;
  status: 'playing' | 'won' | 'lost';
}

export type GuessResult = 'hit' | 'miss' | 'repeat' | 'ignored';

export const initBalloon = (word: string): BalloonState => ({
  word: word.toLowerCase(),
  guessed: [],
  wrong: 0,
  status: 'playing',
});

const isLetter = (c: string) => /^[a-z]$/.test(c);

/** Dấu cách và gạch nối luôn hiện sẵn, chỉ chữ cái mới bị che */
export function maskWord(state: BalloonState): { ch: string; revealed: boolean }[] {
  return state.word.split('').map((ch) => ({
    ch,
    revealed: !isLetter(ch) || state.guessed.includes(ch) || state.status === 'lost',
  }));
}

export const isSolved = (state: BalloonState): boolean =>
  state.word.split('').every((c) => !isLetter(c) || state.guessed.includes(c));

/** Đoán một chữ. Chữ đã đoán rồi hoặc ký tự không phải chữ cái không bị phạt. */
export function guessLetter(
  state: BalloonState,
  raw: string
): { state: BalloonState; result: GuessResult } {
  const letter = raw.toLowerCase();
  if (state.status !== 'playing' || !isLetter(letter)) return { state, result: 'ignored' };
  if (state.guessed.includes(letter)) return { state, result: 'repeat' };

  const guessed = [...state.guessed, letter];
  if (state.word.includes(letter)) {
    const next: BalloonState = { ...state, guessed };
    return { state: { ...next, status: isSolved(next) ? 'won' : 'playing' }, result: 'hit' };
  }
  const wrong = state.wrong + 1;
  return {
    state: { ...state, guessed, wrong, status: wrong >= MAX_WRONG ? 'lost' : 'playing' },
    result: 'miss',
  };
}

export const wrongLetters = (state: BalloonState): string[] =>
  state.guessed.filter((c) => !state.word.includes(c));

/** Điểm một từ giải cứu thành công: càng ít bóng nổ càng cao, cộng thêm theo chuỗi */
export const wordScore = (wrong: number, combo: number): number =>
  100 + 25 * Math.max(0, MAX_WRONG - wrong) + 10 * Math.min(combo, 10);

/** Chọn một chữ cái CHƯA đoán nằm trong từ (ưu tiên chữ xuất hiện nhiều lần nhất, hoà thì chọn theo rng); trả null nếu không còn. */
export function pickHintLetter(state: BalloonState, rng?: () => number): string | null {
  const unrevealedLetters = state.word
    .split('')
    .filter((c) => isLetter(c) && !state.guessed.includes(c));
  if (unrevealedLetters.length === 0) return null;

  // Đếm tần suất mỗi chữ cái chưa đoán
  const counts = new Map<string, number>();
  for (const c of unrevealedLetters) {
    counts.set(c, (counts.get(c) ?? 0) + 1);
  }

  let maxCount = 0;
  for (const count of counts.values()) {
    if (count > maxCount) maxCount = count;
  }

  // Gom các chữ có tần suất cao nhất theo thứ tự xuất hiện đầu tiên trong từ
  const candidates: string[] = [];
  for (const c of unrevealedLetters) {
    if (counts.get(c) === maxCount && !candidates.includes(c)) {
      candidates.push(c);
    }
  }

  if (candidates.length === 1) return candidates[0];
  const r = (rng ?? Math.random)();
  const idx = Math.floor(r * candidates.length);
  return candidates[Math.max(0, Math.min(candidates.length - 1, idx))];
}

/** Dùng pickHintLetter rồi thêm chữ đó vào guessed KHÔNG tính sai; nếu việc đó làm đủ chữ thì status: 'won'; trả { state, letter | null }. */
export function applyHint(
  state: BalloonState,
  rng?: () => number
): { state: BalloonState; letter: string | null } {
  if (state.status !== 'playing') return { state, letter: null };
  const letter = pickHintLetter(state, rng);
  if (!letter) return { state, letter: null };

  const guessed = [...state.guessed, letter];
  const next: BalloonState = { ...state, guessed };
  return {
    state: { ...next, status: isSolved(next) ? 'won' : 'playing' },
    letter,
  };
}

/** Điểm từ có tính phạt gợi ý: tối thiểu 25 */
export function wordScoreWithHints(wrong: number, combo: number, hintsUsed: number): number {
  return Math.max(25, wordScore(wrong, combo) - HINT_PENALTY * hintsUsed);
}

/** Mức cảnh báo bóng còn lại: <= 1 là 'warn', còn lại 'ok' */
export function levelForBalloons(left: number): 'ok' | 'warn' {
  return left <= 1 ? 'warn' : 'ok';
}

/** Độ cao còn lại theo % (100% khi đủ 6 bóng, 0% khi hết bóng) */
export function altitudePercent(wrong: number): number {
  return Math.max(0, Math.min(100, Math.round(((MAX_WRONG - wrong) / MAX_WRONG) * 100)));
}

export type CharacterMood = 'calm' | 'worried' | 'panicked' | 'crashed' | 'celebrating';

/** Xác định tâm trạng nhân vật theo số bóng nổ và trạng thái ván */
export function characterMood(wrong: number, status: 'playing' | 'won' | 'lost'): CharacterMood {
  if (status === 'won') return 'celebrating';
  if (status === 'lost') return 'crashed';
  const left = MAX_WRONG - wrong;
  if (left <= 1) return 'panicked';
  if (left <= 3) return 'worried';
  return 'calm';
}

export interface BalloonSummary {
  guesses: number;
  hits: number;
  misses: number;
  accuracy: number;
  solved: number;
  lost: number;
}

/** Tóm tắt kết quả ván chơi */
export function summarize(
  history: { hit: boolean }[],
  solvedWords: number,
  lostWords: number
): BalloonSummary {
  const guesses = history.length;
  const hits = history.filter((h) => h.hit).length;
  const misses = guesses - hits;
  const accuracy = guesses > 0 ? Math.round((hits / guesses) * 100) : 0;
  return {
    guesses,
    hits,
    misses,
    accuracy,
    solved: solvedWords,
    lost: lostWords,
  };
}
