// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildSafeCloze,
  canAwardWordXp,
  clearStudySession,
  createInitialSession,
  diffChars,
  evaluateAnswer,
  getCollapsibleTips,
  getSpellingHint,
  loadStudySession,
  normalizeAnswer,
  resolveAvailableTestFormat,
  saveStudySession,
  STUDY_SESSION_KEY,
  summarizeSession,
} from '@/lib/learning/studySession';
import { makeWord } from './helpers';

beforeEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('normalizeAnswer, evaluateAnswer & diffChars', () => {
  it('chuẩn hóa khoảng trắng thừa, hoa/thường và dấu gạch nối', () => {
    expect(normalizeAnswer('  Check-In  ')).toBe('check in');
    expect(evaluateAnswer('  HELLO ', 'hello').correct).toBe(true);
    expect(evaluateAnswer('check in', 'check-in').correct).toBe(true);
    expect(evaluateAnswer('', 'hello').correct).toBe(false);
  });

  it('diffChars làm nổi ký tự thiếu và ký tự thừa/sai', () => {
    const missingL = diffChars('helo', 'hello');
    expect(missingL.filter((d) => d.kind === 'missing').map((d) => d.char)).toEqual(['l']);
    expect(missingL.filter((d) => d.kind === 'extra')).toHaveLength(0);

    const wrongA = diffChars('hallo', 'hello');
    expect(wrongA.filter((d) => d.kind === 'extra').map((d) => d.char)).toEqual(['a']);
    expect(wrongA.filter((d) => d.kind === 'missing').map((d) => d.char)).toEqual(['e']);
  });
});

describe('buildSafeCloze (chống lộ đáp án tuyệt đối)', () => {
  it('che toàn bộ các lần xuất hiện khi từ xuất hiện >= 2 lần trong câu', () => {
    const cloze = buildSafeCloze('hello', 'Say hello when you meet someone, and hello again on the phone.');
    expect(cloze).not.toBeNull();
    expect(cloze!.blankCount).toBe(2);
    expect(cloze!.maskedSentence.toLowerCase()).not.toContain('hello');
    expect(cloze!.maskedSentence).toBe('Say [ ___ ] when you meet someone, and [ ___ ] again on the phone.');
  });

  it('bắt được biến thể chia thì / số nhiều theo gốc từ và che hết', () => {
    const cloze = buildSafeCloze('recommend', 'Doctors recommended rest and also recommend daily walks.');
    expect(cloze).not.toBeNull();
    expect(cloze!.blankCount).toBe(2);
    expect(cloze!.maskedSentence.toLowerCase()).not.toContain('recommend');
  });

  it('trả về null khi câu ví dụ không chứa từ', () => {
    expect(buildSafeCloze('harbor', 'The boats stayed near the coast.')).toBeNull();
  });
});

describe('getCollapsibleTips & getSpellingHint', () => {
  it('chỉ giữ collocation, mẹo compound/prefix/suffix và từ liên quan; loại shape khỏi mẹo nhớ', () => {
    const airport = makeWord('1', 'airport', { collocation: 'international airport' });
    const station = makeWord('2', 'station', { collocation: undefined });
    const tips1 = getCollapsibleTips(airport, [airport, station], [airport, station]);
    expect(tips1.collocation).toBe('international airport');
    expect(tips1.mnemonic?.kind).toBe('compound');
    expect(tips1.related.words.map((w) => w.word)).toEqual(['station']);
    expect(tips1.hasAny).toBe(true);

    const solo = makeWord('3', 'cat', { collocation: '' });
    const tips2 = getCollapsibleTips(solo, [solo], [solo]);
    expect(tips2.collocation).toBeNull();
    expect(tips2.mnemonic).toBeNull(); // 'shape' bị loại
    expect(tips2.related.words).toHaveLength(0);
    expect(tips2.hasAny).toBe(false);
  });

  it('getSpellingHint trả về gợi ý cấp 1 (chữ đầu + độ dài) và cấp 2 (spellHint)', () => {
    expect(getSpellingHint('airport', 1)).toBe('a… (7)');
    expect(getSpellingHint('airport', 2)).toBe('a _ _ p o r t');
  });
});

describe('resolveAvailableTestFormat', () => {
  it('tự chuyển về meaning khi không có Cloze an toàn hoặc khi lỗi phát âm ở Nghe & gõ', () => {
    const w = makeWord('1', 'harbor', { example: 'Boats rest quietly.' });
    expect(resolveAvailableTestFormat('cloze', w, false)).toEqual({
      format: 'meaning',
      fallbackReason: 'no-cloze',
    });
    expect(resolveAvailableTestFormat('listen', w, true)).toEqual({
      format: 'meaning',
      fallbackReason: 'audio-error',
    });
    expect(resolveAvailableTestFormat('meaning', w, true)).toEqual({ format: 'meaning' });
  });
});

describe('Lưu / khôi phục phiên học, chống cộng trùng XP và bài 11 từ', () => {
  it('lưu và khôi phục đúng vị trí, chế độ, dạng bài và kết quả cho chủ đề 11 từ', () => {
    const elevenWords = Array.from({ length: 11 }, (_, i) => makeWord(`w${i + 1}`, `word${i + 1}`));
    const init = createInitialSession('topic-11', elevenWords, []);
    expect(init.restored).toBe(false);
    expect(init.session.index).toBe(0);
    expect(init.session.seenIds).toEqual(['w1']);

    const updated = {
      ...init.session,
      index: 10,
      mode: 'test' as const,
      testKind: 'cloze' as const,
      seenIds: elevenWords.map((w) => w.id),
      results: { w1: 'first-try' as const, w2: 'wrong' as const },
      ratings: { w2: 'hard' as const },
      xpAwardedIds: ['w1'],
      xpEarned: 15,
    };
    const res = saveStudySession('topic-11', updated);
    expect(res.ok).toBe(true);
    expect(localStorage.getItem(STUDY_SESSION_KEY)).toBeTruthy();

    const loaded = loadStudySession('topic-11');
    expect(loaded?.index).toBe(10);
    expect(loaded?.mode).toBe('test');
    expect(loaded?.testKind).toBe('cloze');

    const restored = createInitialSession('topic-11', elevenWords, []);
    expect(restored.restored).toBe(true);
    expect(restored.session.index).toBe(10);
    expect(canAwardWordXp(restored.session, 'w1')).toBe(false);
    expect(canAwardWordXp(restored.session, 'w2')).toBe(true);

    const summary = summarizeSession(elevenWords, restored.session);
    expect(summary.totalWords).toBe(11);
    expect(summary.viewedCount).toBe(11);
    expect(summary.answeredCount).toBe(2);
    expect(summary.firstTryCount).toBe(1);
    expect(summary.xpEarned).toBe(15);
    expect(summary.reviewWords.map((w) => w.id)).toEqual(['w2']);

    clearStudySession('topic-11');
    expect(loadStudySession('topic-11')).toBeNull();
  });

  it('trả về ok: false khi localStorage.setItem ném lỗi', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    const init = createInitialSession('t-err', [makeWord('1', 'hello')], []);
    const res = saveStudySession('t-err', init.session);
    expect(res.ok).toBe(false);
  });
});
