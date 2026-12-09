import type { VocabWord } from '@/types/vocab';
import { mnemonicFor, spellHint, wordFamily, type Mnemonic } from '@/lib/learning/flashcard';

export type StudyModeTab = 'explore' | 'test';
export type TestFormat = 'meaning' | 'cloze' | 'listen' | 'recall';
export type WordTestResult = 'first-try' | 'with-hint' | 'revealed' | 'wrong';
export type StudyRating = 'hard' | 'review' | 'known';

export const STUDY_SESSION_KEY = 'study_voca_study_session_v1';

export interface StudySessionState {
  topicId: string;
  index: number;
  mode: StudyModeTab;
  testKind: TestFormat;
  seenIds: string[];
  results: Record<string, WordTestResult>;
  ratings: Record<string, StudyRating>;
  xpAwardedIds: string[];
  xpEarned: number;
  updatedAt: number;
}

export interface SaveSessionResult {
  ok: boolean;
  error?: string;
}

const VALID_MODES: readonly StudyModeTab[] = ['explore', 'test'];
const VALID_FORMATS: readonly TestFormat[] = ['meaning', 'cloze', 'listen', 'recall'];
const VALID_RESULTS: readonly WordTestResult[] = ['first-try', 'with-hint', 'revealed', 'wrong'];
const VALID_RATINGS: readonly StudyRating[] = ['hard', 'review', 'known'];

function sanitizeSession(topicId: string, raw: unknown): StudySessionState | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Partial<StudySessionState>;
  if (typeof o.index !== 'number' || !Number.isFinite(o.index) || o.index < 0) return null;
  const mode: StudyModeTab = VALID_MODES.includes(o.mode as StudyModeTab) ? (o.mode as StudyModeTab) : 'explore';
  const testKind: TestFormat = VALID_FORMATS.includes(o.testKind as TestFormat) ? (o.testKind as TestFormat) : 'meaning';
  const seenIds = Array.isArray(o.seenIds) ? o.seenIds.filter((x): x is string => typeof x === 'string') : [];
  const xpAwardedIds = Array.isArray(o.xpAwardedIds) ? o.xpAwardedIds.filter((x): x is string => typeof x === 'string') : [];
  const results: Record<string, WordTestResult> = {};
  if (o.results && typeof o.results === 'object') {
    for (const [k, v] of Object.entries(o.results)) {
      if (VALID_RESULTS.includes(v as WordTestResult)) results[k] = v as WordTestResult;
    }
  }
  const ratings: Record<string, StudyRating> = {};
  if (o.ratings && typeof o.ratings === 'object') {
    for (const [k, v] of Object.entries(o.ratings)) {
      if (VALID_RATINGS.includes(v as StudyRating)) ratings[k] = v as StudyRating;
    }
  }
  const xpEarned = typeof o.xpEarned === 'number' && Number.isFinite(o.xpEarned) && o.xpEarned >= 0 ? Math.floor(o.xpEarned) : 0;
  const updatedAt = typeof o.updatedAt === 'number' && Number.isFinite(o.updatedAt) ? o.updatedAt : Date.now();
  return {
    topicId,
    index: Math.floor(o.index),
    mode,
    testKind,
    seenIds: [...new Set(seenIds)],
    results,
    ratings,
    xpAwardedIds: [...new Set(xpAwardedIds)],
    xpEarned,
    updatedAt,
  };
}

export function loadAllStudySessions(): Record<string, StudySessionState> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(STUDY_SESSION_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Record<string, StudySessionState> = {};
    for (const [topicId, entry] of Object.entries(parsed)) {
      const clean = sanitizeSession(topicId, entry);
      if (clean) out[topicId] = clean;
    }
    return out;
  } catch {
    return {};
  }
}

export function loadStudySession(topicId: string): StudySessionState | null {
  if (typeof window === 'undefined' || !topicId || topicId === 'notebook-drill') return null;
  const all = loadAllStudySessions();
  return all[topicId] ?? null;
}

export function saveStudySession(topicId: string, state: StudySessionState): SaveSessionResult {
  if (typeof window === 'undefined' || !topicId || topicId === 'notebook-drill') {
    return { ok: true };
  }
  try {
    const raw = localStorage.getItem(STUDY_SESSION_KEY);
    const map: Record<string, StudySessionState> = raw ? JSON.parse(raw) : {};
    map[topicId] = { ...state, topicId, updatedAt: Date.now() };
    localStorage.setItem(STUDY_SESSION_KEY, JSON.stringify(map));
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'storage-error' };
  }
}

export function clearStudySession(topicId: string): void {
  if (typeof window === 'undefined' || !topicId || topicId === 'notebook-drill') return;
  try {
    const raw = localStorage.getItem(STUDY_SESSION_KEY);
    if (!raw) return;
    const map = JSON.parse(raw) as Record<string, StudySessionState>;
    delete map[topicId];
    localStorage.setItem(STUDY_SESSION_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export function createInitialSession(
  topicId: string,
  words: readonly VocabWord[],
  completedWordIds: readonly string[],
  savedOverride?: StudySessionState | null
): { session: StudySessionState; restored: boolean } {
  const validIds = new Set(words.map((w) => w.id));
  const saved = savedOverride !== undefined ? savedOverride : loadStudySession(topicId);

  if (saved && words.length > 0) {
    const clampedIndex = Math.max(0, Math.min(words.length - 1, saved.index));
    const filteredSeen = saved.seenIds.filter((id) => validIds.has(id));
    const currentId = words[clampedIndex]?.id;
    if (currentId && !filteredSeen.includes(currentId)) filteredSeen.push(currentId);

    const results: Record<string, WordTestResult> = {};
    for (const [id, r] of Object.entries(saved.results)) {
      if (validIds.has(id)) results[id] = r;
    }
    const ratings: Record<string, StudyRating> = {};
    for (const [id, r] of Object.entries(saved.ratings)) {
      if (validIds.has(id)) ratings[id] = r;
    }
    const xpAwardedIds = saved.xpAwardedIds.filter((id) => validIds.has(id));

    const hasPriorProgress =
      clampedIndex > 0 ||
      filteredSeen.length > 1 ||
      Object.keys(results).length > 0 ||
      Object.keys(ratings).length > 0 ||
      saved.mode === 'test';

    return {
      session: {
        ...saved,
        topicId,
        index: clampedIndex,
        seenIds: filteredSeen,
        results,
        ratings,
        xpAwardedIds,
      },
      restored: hasPriorProgress,
    };
  }

  const doneSet = new Set(completedWordIds);
  const firstUnlearned = words.findIndex((w) => !doneSet.has(w.id));
  const startIdx = firstUnlearned >= 0 ? firstUnlearned : 0;
  const startId = words[startIdx]?.id;

  return {
    session: {
      topicId,
      index: startIdx,
      mode: 'explore',
      testKind: 'meaning',
      seenIds: startId ? [startId] : [],
      results: {},
      ratings: {},
      xpAwardedIds: [],
      xpEarned: 0,
      updatedAt: Date.now(),
    },
    restored: false,
  };
}

/** Chuẩn hóa câu trả lời: bỏ khoảng trắng thừa, không phân biệt hoa/thường, coi gạch nối và khoảng trắng như nhau */
export function normalizeAnswer(s: string): string {
  return s.toLowerCase().replace(/[-\s]+/g, ' ').trim();
}

export interface DiffChar {
  char: string;
  kind: 'same' | 'missing' | 'extra';
}

/**
 * Đối chiếu ký tự giữa `input` và `expected` bằng LCS (Longest Common Subsequence).
 * - 'same': ký tự khớp
 * - 'missing': ký tự có trong đáp án nhưng người học gõ thiếu
 * - 'extra': ký tự người học gõ thừa/sai so với đáp án
 */
export function diffChars(input: string, expected: string): DiffChar[] {
  const a = normalizeAnswer(input);
  const b = normalizeAnswer(expected);
  const m = a.length;
  const n = b.length;

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) dp[i][j] = dp[i + 1][j + 1] + 1;
      else dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const out: DiffChar[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      out.push({ char: b[j], kind: 'same' });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      out.push({ char: a[i], kind: 'extra' });
      i++;
    } else {
      out.push({ char: b[j], kind: 'missing' });
      j++;
    }
  }
  while (i < m) {
    out.push({ char: a[i], kind: 'extra' });
    i++;
  }
  while (j < n) {
    out.push({ char: b[j], kind: 'missing' });
    j++;
  }
  return out;
}

export interface AnswerEvaluation {
  correct: boolean;
  normalizedInput: string;
  normalizedExpected: string;
  diff: DiffChar[];
}

export function evaluateAnswer(input: string, expected: string): AnswerEvaluation {
  const normalizedInput = normalizeAnswer(input);
  const normalizedExpected = normalizeAnswer(expected);
  const correct = normalizedInput.length > 0 && normalizedInput === normalizedExpected;
  return {
    correct,
    normalizedInput,
    normalizedExpected,
    diff: diffChars(input, expected),
  };
}

export interface SafeClozePart {
  type: 'text' | 'blank';
  value: string;
}

export interface SafeCloze {
  parts: SafeClozePart[];
  blankCount: number;
  maskedSentence: string;
}

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Xây dựng câu hỏi điền từ an toàn tuyệt đối (không lộ đáp án):
 * Tìm TẤT CẢ các lần xuất hiện của từ (hoặc gốc từ khi biến thể như recommended) và che toàn bộ.
 * Nếu không tìm thấy hoặc sau khi che vẫn còn chuỗi khớp từ gốc -> trả về null để fallback sang Nghĩa -> Từ.
 */
export function buildSafeCloze(word: string, sentence: string): SafeCloze | null {
  const cleanWord = word.trim();
  const cleanSentence = sentence.trim();
  if (!cleanWord || !cleanSentence) return null;

  const isSingleWord = !cleanWord.includes(' ') && !cleanWord.includes('-');
  const patterns: RegExp[] = isSingleWord
    ? [new RegExp(`(?<![A-Za-z])(${escapeRegex(cleanWord)}[A-Za-z]*)(?![A-Za-z])`, 'gi')]
    : [new RegExp(`(?<![A-Za-z])(${escapeRegex(cleanWord)})(?![A-Za-z])`, 'gi')];

  // Chỉ thử gốc từ với từ đơn để bắt biến thể đổi đuôi như apply -> applied / sustain -> sustainability
  if (isSingleWord) {
    for (let cut = 1; cut <= 3; cut++) {
      const stem = cleanWord.slice(0, cleanWord.length - cut);
      if (stem.length < 4) break;
      patterns.push(new RegExp(`(?<![A-Za-z])(${escapeRegex(stem)}[A-Za-z]*)(?![A-Za-z])`, 'gi'));
    }
  }

  let ranges: Array<{ start: number; end: number; value: string }> = [];
  for (const re of patterns) {
    const found: Array<{ start: number; end: number; value: string }> = [];
    for (const m of cleanSentence.matchAll(re)) {
      if (typeof m.index === 'number' && m[1]) {
        found.push({ start: m.index, end: m.index + m[1].length, value: m[1] });
      }
    }
    if (found.length > 0) {
      ranges = found;
      break;
    }
  }

  if (ranges.length === 0) return null;

  // Sắp xếp và gộp các khoảng chồng lấn (nếu có)
  ranges.sort((a, b) => a.start - b.start);
  const merged: Array<{ start: number; end: number; value: string }> = [];
  for (const r of ranges) {
    const prev = merged[merged.length - 1];
    if (prev && r.start < prev.end) {
      if (r.end > prev.end) {
        prev.end = r.end;
        prev.value = cleanSentence.slice(prev.start, prev.end);
      }
    } else {
      merged.push({ ...r });
    }
  }

  const parts: SafeClozePart[] = [];
  let cursor = 0;
  for (const r of merged) {
    if (r.start > cursor) {
      parts.push({ type: 'text', value: cleanSentence.slice(cursor, r.start) });
    }
    parts.push({ type: 'blank', value: r.value });
    cursor = r.end;
  }
  if (cursor < cleanSentence.length) {
    parts.push({ type: 'text', value: cleanSentence.slice(cursor) });
  }

  // Kiểm tra an toàn lần cuối: phần chữ còn lại không được chứa từ cần giấu
  const leakCheck = new RegExp(`(?<![A-Za-z])${escapeRegex(cleanWord)}(?![A-Za-z])`, 'i');
  for (const p of parts) {
    if (p.type === 'text' && leakCheck.test(p.value)) {
      return null;
    }
  }

  const maskedSentence = parts.map((p) => (p.type === 'blank' ? '[ ___ ]' : p.value)).join('');
  return {
    parts,
    blankCount: merged.length,
    maskedSentence,
  };
}

export type UsefulMnemonic = Exclude<Mnemonic, { kind: 'shape' }>;

export interface CollapsibleTips {
  collocation: string | null;
  mnemonic: UsefulMnemonic | null;
  related: { kind: 'root' | 'topic'; words: VocabWord[] };
  hasAny: boolean;
}

/**
 * Lọc nội dung phần mở rộng "Cách dùng & mẹo nhớ":
 * - Cụm từ thường gặp (collocation)
 * - Mẹo nhớ (chỉ compound / prefix / suffix; loại shape sang làm gợi ý chính tả trong Tự kiểm tra)
 * - Từ liên quan (wordFamily)
 */
export function getCollapsibleTips(
  word: VocabWord,
  familyPool: readonly VocabWord[],
  topicWords: readonly VocabWord[]
): CollapsibleTips {
  const collocation = word.collocation?.trim() || null;
  const mn = mnemonicFor(word.word);
  const mnemonic: UsefulMnemonic | null = mn.kind === 'shape' ? null : mn;
  const related = wordFamily(word, familyPool, topicWords, 4);
  const hasAny = Boolean(collocation || mnemonic || related.words.length > 0);
  return { collocation, mnemonic, related, hasAny };
}

/** Gợi ý chính tả theo yêu cầu trong Tự kiểm tra */
export function getSpellingHint(word: string, level: 1 | 2): string {
  const clean = word.trim();
  if (!clean) return '';
  if (level === 1) {
    const letters = clean.replace(/[^a-zA-Z]/g, '');
    const first = clean[0] ?? '';
    return `${first}… (${letters.length})`;
  }
  return spellHint(clean);
}

/** Tự chuyển dạng bài hợp lệ nếu câu không có Cloze an toàn hoặc lỗi phát âm */
export function resolveAvailableTestFormat(
  requested: TestFormat,
  word: VocabWord,
  audioFailed: boolean
): { format: TestFormat; fallbackReason?: 'no-cloze' | 'audio-error' } {
  if (requested === 'cloze' && !buildSafeCloze(word.word, word.example)) {
    return { format: 'meaning', fallbackReason: 'no-cloze' };
  }
  if (requested === 'listen' && audioFailed) {
    return { format: 'meaning', fallbackReason: 'audio-error' };
  }
  return { format: requested };
}

/** Chống cộng trùng XP cho cùng một từ trong cùng phiên */
export function canAwardWordXp(session: Pick<StudySessionState, 'xpAwardedIds'>, wordId: string): boolean {
  return !session.xpAwardedIds.includes(wordId);
}

export interface SessionSummaryData {
  totalWords: number;
  viewedCount: number;
  answeredCount: number;
  firstTryCount: number;
  withHintCount: number;
  revealedCount: number;
  wrongCount: number;
  xpEarned: number;
  reviewWords: VocabWord[];
  hasSelfTestActivity: boolean;
}

export function summarizeSession(
  words: readonly VocabWord[],
  session: StudySessionState
): SessionSummaryData {
  const seenSet = new Set(session.seenIds);
  let viewedCount = 0;
  let answeredCount = 0;
  let firstTryCount = 0;
  let withHintCount = 0;
  let revealedCount = 0;
  let wrongCount = 0;
  const reviewWords: VocabWord[] = [];

  for (const w of words) {
    if (seenSet.has(w.id)) viewedCount += 1;
    const res = session.results[w.id];
    const rat = session.ratings[w.id];
    if (res) {
      answeredCount += 1;
      if (res === 'first-try') firstTryCount += 1;
      else if (res === 'with-hint') withHintCount += 1;
      else if (res === 'revealed') revealedCount += 1;
      else if (res === 'wrong') wrongCount += 1;
    }
    if (res === 'wrong' || res === 'revealed' || rat === 'hard' || rat === 'review') {
      reviewWords.push(w);
    }
  }

  return {
    totalWords: words.length,
    viewedCount,
    answeredCount,
    firstTryCount,
    withHintCount,
    revealedCount,
    wrongCount,
    xpEarned: session.xpEarned,
    reviewWords,
    hasSelfTestActivity: answeredCount > 0 || Object.keys(session.ratings).length > 0,
  };
}
