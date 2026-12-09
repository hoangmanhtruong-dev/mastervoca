import { describe, expect, it } from 'vitest';
import {
  altitudePercent,
  applyHint,
  characterMood,
  guessLetter,
  HINT_PENALTY,
  HINTS_PER_ROUND,
  initBalloon,
  isSolved,
  levelForBalloons,
  maskWord,
  MAX_WRONG,
  pickHintLetter,
  summarize,
  wordScore,
  wordScoreWithHints,
  wrongLetters,
} from '@/lib/games/balloon';

describe('balloon pure logic (Cứu khinh khí cầu)', () => {
  it('hằng số cơ bản', () => {
    expect(MAX_WRONG).toBe(6);
    expect(HINTS_PER_ROUND).toBe(2);
    expect(HINT_PENALTY).toBe(25);
  });

  describe('initBalloon & maskWord & isSolved & guessLetter', () => {
    it('khởi tạo với từ viết thường', () => {
      const state = initBalloon('Apple');
      expect(state.word).toBe('apple');
      expect(state.guessed).toEqual([]);
      expect(state.wrong).toBe(0);
      expect(state.status).toBe('playing');
    });

    it('maskWord: che chữ cái, để lộ dấu cách và ký tự đặc biệt', () => {
      const state = initBalloon('ice-cream box');
      const masked = maskWord(state);
      expect(masked[3]).toEqual({ ch: '-', revealed: true });
      expect(masked[9]).toEqual({ ch: ' ', revealed: true });
      expect(masked[0]).toEqual({ ch: 'i', revealed: false });
    });

    it('guessLetter: đoán đúng, sai, lặp, ký tự không phải chữ', () => {
      const state = initBalloon('cat');
      let res = guessLetter(state, 'C');
      expect(res.result).toBe('hit');
      expect(res.state.guessed).toEqual(['c']);
      expect(res.state.wrong).toBe(0);
      expect(res.state.status).toBe('playing');

      // Đoán lặp
      res = guessLetter(res.state, 'c');
      expect(res.result).toBe('repeat');

      // Đoán ký tự không phải chữ
      res = guessLetter(res.state, '1');
      expect(res.result).toBe('ignored');

      // Đoán sai
      res = guessLetter(res.state, 'z');
      expect(res.result).toBe('miss');
      expect(res.state.wrong).toBe(1);
      expect(wrongLetters(res.state)).toEqual(['z']);

      // Đoán hết các chữ đúng -> won
      res = guessLetter(res.state, 'a');
      res = guessLetter(res.state, 't');
      expect(res.result).toBe('hit');
      expect(res.state.status).toBe('won');
      expect(isSolved(res.state)).toBe(true);

      // Khi đã won, đoán tiếp bị ignored
      res = guessLetter(res.state, 'x');
      expect(res.result).toBe('ignored');
    });

    it('guessLetter: sai 6 lần thì lost và maskWord để lộ toàn bộ từ', () => {
      let state = initBalloon('dog');
      const wrongs = ['a', 'b', 'c', 'e', 'f', 'h'];
      for (let i = 0; i < 5; i++) {
        const res = guessLetter(state, wrongs[i]);
        expect(res.result).toBe('miss');
        expect(res.state.status).toBe('playing');
        state = res.state;
      }
      const finalRes = guessLetter(state, wrongs[5]);
      expect(finalRes.result).toBe('miss');
      expect(finalRes.state.status).toBe('lost');
      expect(finalRes.state.wrong).toBe(6);

      const masked = maskWord(finalRes.state);
      expect(masked.every((m) => m.revealed)).toBe(true);
    });
  });

  describe('pickHintLetter', () => {
    it('ưu tiên chữ xuất hiện nhiều lần nhất trong từ', () => {
      const state = initBalloon('banana'); // a: 3, n: 2, b: 1
      const hint = pickHintLetter(state);
      expect(hint).toBe('a');
    });

    it('khi chữ nhiều nhất đã đoán, chọn chữ nhiều tiếp theo', () => {
      let state = initBalloon('banana');
      state = guessLetter(state, 'a').state; // còn n: 2, b: 1
      const hint = pickHintLetter(state);
      expect(hint).toBe('n');
    });

    it('khi hoà tần suất, dùng rng để chọn', () => {
      const state = initBalloon('cat'); // c: 1, a: 1, t: 1
      // rng trả về 0 -> candidate đầu ('c')
      expect(pickHintLetter(state, () => 0)).toBe('c');
      // rng trả về 0.4 -> candidate thứ 2 ('a')
      expect(pickHintLetter(state, () => 0.4)).toBe('a');
      // rng trả về 0.99 -> candidate thứ 3 ('t')
      expect(pickHintLetter(state, () => 0.99)).toBe('t');
    });

    it('trả về null nếu không còn chữ nào chưa đoán', () => {
      let state = initBalloon('hi');
      state = guessLetter(state, 'h').state;
      state = guessLetter(state, 'i').state;
      expect(pickHintLetter(state)).toBeNull();
    });

    it('trả về null nếu từ chỉ có ký tự đặc biệt', () => {
      const state = initBalloon('123- ');
      expect(pickHintLetter(state)).toBeNull();
    });
  });

  describe('applyHint', () => {
    it('lộ chữ gợi ý mà không tính sai wrong', () => {
      const state = initBalloon('moon');
      const { state: next, letter } = applyHint(state);
      expect(letter).toBe('o');
      expect(next.guessed).toEqual(['o']);
      expect(next.wrong).toBe(0);
      expect(next.status).toBe('playing');
    });

    it('nếu gợi ý làm đủ chữ thì thắng status: won', () => {
      let state = initBalloon('sun');
      state = guessLetter(state, 's').state;
      state = guessLetter(state, 'u').state;
      const { state: next, letter } = applyHint(state);
      expect(letter).toBe('n');
      expect(next.status).toBe('won');
    });

    it('nếu từ đã kết thúc thì trả về letter: null và state không đổi', () => {
      const wonState = { ...initBalloon('cat'), status: 'won' as const };
      const resWon = applyHint(wonState);
      expect(resWon.letter).toBeNull();
      expect(resWon.state).toBe(wonState);

      const lostState = { ...initBalloon('cat'), status: 'lost' as const };
      const resLost = applyHint(lostState);
      expect(resLost.letter).toBeNull();
      expect(resLost.state).toBe(lostState);
    });
  });

  describe('wordScore & wordScoreWithHints', () => {
    it('wordScore chuẩn', () => {
      // 0 sai, 0 combo: 100 + 25*6 + 10*0 = 250
      expect(wordScore(0, 0)).toBe(250);
      // 1 sai, 3 combo: 100 + 25*5 + 10*3 = 255
      expect(wordScore(1, 3)).toBe(255);
      // 6 sai, 0 combo: 100 + 25*0 + 0 = 100
      expect(wordScore(6, 0)).toBe(100);
    });

    it('wordScoreWithHints trừ 25 mỗi gợi ý và chặn tối thiểu 25', () => {
      // 0 sai, 0 combo = 250, 1 hint -> 225
      expect(wordScoreWithHints(0, 0, 1)).toBe(225);
      // 0 sai, 0 combo = 250, 2 hints -> 200
      expect(wordScoreWithHints(0, 0, 2)).toBe(200);
      // 6 sai = 100, 4 hints -> 100 - 100 = 0 -> tối thiểu 25
      expect(wordScoreWithHints(6, 0, 4)).toBe(25);
      // Nhiều hint hơn vẫn tối thiểu 25
      expect(wordScoreWithHints(6, 0, 10)).toBe(25);
    });
  });

  describe('levelForBalloons', () => {
    it('trả về warn khi còn <= 1 bóng, ngược lại ok', () => {
      expect(levelForBalloons(6)).toBe('ok');
      expect(levelForBalloons(3)).toBe('ok');
      expect(levelForBalloons(2)).toBe('ok');
      expect(levelForBalloons(1)).toBe('warn');
      expect(levelForBalloons(0)).toBe('warn');
      expect(levelForBalloons(-1)).toBe('warn');
    });
  });

  describe('altitudePercent & characterMood', () => {
    it('tính độ cao theo tỷ lệ phần trăm an toàn', () => {
      expect(altitudePercent(0)).toBe(100);
      expect(altitudePercent(3)).toBe(50);
      expect(altitudePercent(6)).toBe(0);
      expect(altitudePercent(10)).toBe(0);
    });

    it('xác định biểu cảm nhân vật theo số bóng nổ và trạng thái', () => {
      expect(characterMood(0, 'playing')).toBe('calm');
      expect(characterMood(2, 'playing')).toBe('calm');
      expect(characterMood(3, 'playing')).toBe('worried');
      expect(characterMood(4, 'playing')).toBe('worried');
      expect(characterMood(5, 'playing')).toBe('panicked');
      expect(characterMood(6, 'lost')).toBe('crashed');
      expect(characterMood(0, 'won')).toBe('celebrating');
    });
  });

  describe('summarize', () => {
    it('tính toán số lượt đoán, đúng, sai, độ chính xác', () => {
      const history = [
        { hit: true },
        { hit: true },
        { hit: false },
        { hit: true },
      ];
      const summary = summarize(history, 2, 1);
      expect(summary).toEqual({
        guesses: 4,
        hits: 3,
        misses: 1,
        accuracy: 75,
        solved: 2,
        lost: 1,
      });
    });

    it('biên: chưa có lượt đoán nào', () => {
      const summary = summarize([], 0, 0);
      expect(summary).toEqual({
        guesses: 0,
        hits: 0,
        misses: 0,
        accuracy: 0,
        solved: 0,
        lost: 0,
      });
    });
  });
});
