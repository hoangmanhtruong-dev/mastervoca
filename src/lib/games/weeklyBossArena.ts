import type { UserStats, VocabWord } from '@/types/vocab';
import { KIDS_TOPICS, type KidsWord } from '@/data/kidsData';
import { dayNumber, isoWeekKey, localDateString } from '@/lib/core/dates';
import { fadingWordIds, type BossRecallGrade } from '@/lib/learning/memory';
import { seededRng, shuffle } from '@/lib/core/rng';
import { readJson, writeJson } from '@/lib/core/store';

export type { BossRecallGrade };

export type BossAgeGroup = 0 | 1 | 2;
export type BossDisplayMode = 0 | 1 | 2; // 0: Khám phá, 1: Đấu trường, 2: Tối giản
export type BossRunType = 'solo' | 'rank' | 'sample';
export type BossDurationMinutes = 10 | 20 | 30;

export const DURATION_OPTIONS: readonly BossDurationMinutes[] = [10, 20, 30];
export const DURATION_LABELS: Record<BossDurationMinutes, string> = {
  10: 'Nhanh (~10p)',
  20: 'Chuẩn (~20p)',
  30: 'Thử thách (~30p)',
};

export type BossQuestionKind =
  | 'audio-image'     // Nghe phát âm + chọn hình (nhóm 0–3 tuổi, chặng 1 nhóm 4–6 tuổi)
  | 'reading-image'   // Câu thay thế khi lỗi âm thanh / bấm "Đổi sang đọc"
  | 'image-word'      // Nhìn hình + nghĩa -> chọn từ tiếng Anh (chặng 2 nhóm 4–6 tuổi)
  | 'meaning-choice'  // Nghĩa tiếng Việt -> chọn từ tiếng Anh (chặng 1 nhóm 7–10 tuổi)
  | 'listen-meaning'  // Nghe phát âm ẩn chữ Anh -> chọn nghĩa tiếng Việt (chặng 1 nâng cao 7–10 tuổi)
  | 'context-choice'  // Câu ngữ cảnh có ___ -> chọn từ (chặng 2 nhóm 7–10 tuổi)
  | 'sentence-chips'  // Ghép mảnh câu (Word Chips) theo nghĩa tiếng Việt (chặng 2 nâng cao 7–10 tuổi)
  | 'context-typing'  // Câu ngữ cảnh có ___ -> tự gõ từ (chặng 3 nhóm 7–10 tuổi, câu cuối legacy 4–6 tuổi)
  | 'mystery-box'     // 0–3t: mở hộp bóng mờ -> chạm đúng hình
  | 'feed-dragon'     // 0–3t: cho Rồng con ăn đúng hình
  | 'phonics-missing' // 4–6t: hiện hình + từ khuyết 1 chữ cái + 4 ô chữ cái chọn
  | 'pair-match'      // 4–6t: 3 cặp hình–chữ; 7–10t: 4 cặp từ–nghĩa
  | 'group-sort'      // 4–6t & 7–10t: phân loại 4 thẻ vào 2 rổ theo chủ đề/từ loại
  | 'odd-one-out'     // 4–6t & 7–10t: tìm 1 thẻ khác nhóm trong 4 thẻ
  | 'anagram';        // 4–6t & 7–10t: xếp các ô chữ cái bị xáo thành từ

export const AGE_LABELS: readonly string[] = ['0–3 tuổi', '4–6 tuổi', '7–10 tuổi'];
export const MODE_LABELS: readonly string[] = ['Khám phá', 'Đấu trường', 'Tối giản'];
export const DEFAULT_MODE_FOR_AGE: readonly BossDisplayMode[] = [0, 0, 1];

export const ARENA_PHASES = [
  { num: '01', name: 'Mở cổng', skill: 'Nhận diện' },
  { num: '02', name: 'Phá giáp', skill: 'Hiểu nghĩa' },
  { num: '03', name: 'Đòn quyết định', skill: 'Nhớ lại' },
] as const;

export const EXPLORE_PHASES = [
  { num: '01', name: 'Tìm dấu chân', skill: 'Nhận diện' },
  { num: '02', name: 'Mở đường', skill: 'Hiểu nghĩa' },
  { num: '03', name: 'Gặp linh thú', skill: 'Nhớ lại' },
] as const;

export interface BossImageOption {
  wordId: string;
  word: string;
  meaning: string;
  emoji: string;
  /** Đường dẫn ảnh sẵn có `/kids/<slug>.png`; UI tự fallback sang `emoji` khi onError */
  imageUrl?: string;
}

export interface BossMissingLetterData {
  maskedWord: string;
  missingChar: string;
  missingIndex: number;
  letterChoices: string[];
}

export interface BossPairMatchItem {
  id: string;
  leftLabel: string;
  leftEmoji?: string;
  leftImageUrl?: string;
  rightLabel: string;
}

export interface BossPairMatchData {
  pairs: BossPairMatchItem[];
}

export interface BossGroupSortBucket {
  id: string;
  label: string;
}

export interface BossGroupSortCard {
  id: string;
  label: string;
  emoji?: string;
  imageUrl?: string;
  bucketId: string;
}

export interface BossGroupSortData {
  buckets: [BossGroupSortBucket, BossGroupSortBucket];
  cards: BossGroupSortCard[];
}

export interface BossOddOneOutOption {
  id: string;
  label: string;
  emoji?: string;
  imageUrl?: string;
  isOdd: boolean;
}

export interface BossOddOneOutData {
  groupLabel: string;
  options: BossOddOneOutOption[];
}

export interface BossQuestionItem {
  wordId: string;
  word: string;
  meaning: string;
  ipa: string;
  /** Dạng câu mặc định của câu hỏi này theo nhóm tuổi & chặng */
  kind: BossQuestionKind;
  /** Câu ngữ cảnh có chỗ trống ___ cho Chặng 2 (Phá giáp) & Chặng 3 (Đòn quyết định) */
  sentence: string;
  /** Câu hoàn chỉnh để hiển thị khi phản hồi & ôn tập sau trận */
  fullSentence: string;
  /** Từ thực tế bị che trong câu ví dụ (vd: "conquered" khi word="conquer") */
  blankForm?: string;
  /** Danh sách đáp án chuẩn hóa được chấp nhận (gồm word, blankForm, biến thể UK/US) */
  acceptedAnswers: string[];
  /** 2–3 từ nhiễu cùng nhóm cho câu chọn đáp án (3 nhiễu = 4 phương án ở sự kiện 10–30p) */
  distractors: string[];
  /** Nghĩa tiếng Việt của các từ nhiễu (dùng cho dạng listen-meaning) */
  distractorMeanings?: string[];
  /** Mảnh câu chuẩn cho dạng sentence-chips (Chặng 2) */
  sentenceChunks?: string[];
  /** Bản dịch tiếng Việt của câu ví dụ cho dạng sentence-chips */
  sentenceVi?: string;
  /** Thứ tự phương án đã xáo sẵn (chống lặp vị trí đáp án đúng liên tiếp) */
  choiceOrder?: number[];
  /** Dành cho nhóm 0–5 & 6–7 tuổi (hình ảnh + âm thanh) */
  emoji?: string;
  imageUrl?: string;
  distractorEmoji?: string;
  distractorMeaning?: string;
  /** Danh sách đầy đủ phương án hình (2 phương án cho nhóm 0–3; 3 phương án cho nhóm 4–6) */
  imageOptions?: BossImageOption[];
  /** Payload cho dạng phonics-missing (4–6t) */
  missingLetterData?: BossMissingLetterData;
  /** Payload cho dạng pair-match (4–6t: 3 cặp; 7–10t: 4 cặp) */
  pairMatchData?: BossPairMatchData;
  /** Payload cho dạng group-sort (4 thẻ vào 2 rổ) */
  groupSortData?: BossGroupSortData;
  /** Payload cho dạng odd-one-out (4 thẻ: 3 cùng nhóm + 1 khác nhóm) */
  oddOneOutData?: BossOddOneOutData;
  /** Chữ cái của `word` đã xáo khác thứ tự gốc cho dạng anagram */
  anagramLetters?: string[];
  /** Nguồn từ theo công thức 4 vừa học · 3 ôn/hay sai · 1 ngữ cảnh mới · hoặc bộ làm quen */
  source: 'recent' | 'review' | 'context' | 'sample';
  /** Phân biệt từ thuộc kho Bé học (ghi về kidsLearn) hay VocabWord (ghi về SRS) */
  pool: 'vocab' | 'kids';
}

export interface BossAnswer {
  ok: boolean;
  /** 3 mức đánh giá trí nhớ; optional để tương thích ngược dữ liệu Đợt 1 */
  grade?: BossRecallGrade;
  usedHint: boolean;
  usedNearMiss?: boolean;
  usedAltReading: boolean;
  value: string;
  /** true nếu người học đã tự kiểm tra lại đúng ở màn Ôn từ sau trận */
  reviewPassed?: boolean;
  /** Cờ chống ghi trùng SRS khi tải lại hoặc xem lịch sử */
  srsSynced?: boolean;
}

export interface BossRun {
  id: number;
  weekKey: string;
  type: BossRunType;
  small: boolean;
  ageGroup: BossAgeGroup;
  /** Thời lượng mục tiêu của trận (10 / 20 / 30 phút) */
  durationMinutes?: BossDurationMinutes;
  deck: BossQuestionItem[];
  index: number;
  answers: BossAnswer[];
  hintOpen: boolean;
  altReading: boolean;
  nearMiss: boolean;
  done: boolean;
  claimed: boolean;
  expired: boolean;
  startedAt: number;
}

export interface BossArenaStore {
  age: BossAgeGroup;
  mode: BossDisplayMode;
  /** Thời lượng người dùng chọn ở màn Chuẩn bị (mặc định suy từ stats.goal.minutes) */
  durationMinutes?: BossDurationMinutes;
  activeRun: BossRun | null;
  history: BossRun[];
  readNotes: boolean;
  /** Điểm cao nhất từ Thử thách xếp hạng nhanh theo tuần ISO */
  rankedBestByWeek?: Record<string, number>;
}

const STORAGE_KEY = 'mv_weekly_boss_v4';

export const DEFAULT_ARENA_STORE: BossArenaStore = {
  age: 2,
  mode: 1,
  activeRun: null,
  history: [],
  readNotes: false,
};

/** Suy ra mức trí nhớ 3 cấp (tương thích ngược với BossAnswer Đợt 1 chưa có trường `grade`) */
export function resolveBossAnswerGrade(answer: BossAnswer): BossRecallGrade {
  if (answer.grade) return answer.grade;
  if (!answer.ok) return 'wrong';
  return answer.usedHint || answer.usedNearMiss ? 'assisted' : 'self';
}

function hydrateRun(run: BossRun): BossRun {
  const answers = Array.isArray(run.answers)
    ? run.answers.map((a) => ({
        ...a,
        grade: resolveBossAnswerGrade(a),
      }))
    : [];
  const total = run.deck.length;
  const deck = run.deck.map((item, idx) => ({
    ...item,
    kind: item.kind ?? questionKindFor(run.ageGroup, idx, total, item.word),
    acceptedAnswers:
      Array.isArray(item.acceptedAnswers) && item.acceptedAnswers.length > 0
        ? item.acceptedAnswers
        : buildAcceptedAnswers(item.word, item.blankForm),
    pool: item.pool ?? (run.ageGroup < 2 ? 'kids' : 'vocab'),
  }));
  return { ...run, deck, answers };
}

export function loadArenaStore(): BossArenaStore {
  const raw = readJson(STORAGE_KEY) as Partial<BossArenaStore> | null;
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_ARENA_STORE };
  const age = (typeof raw.age === 'number' && raw.age >= 0 && raw.age <= 2 ? raw.age : 2) as BossAgeGroup;
  const mode = (typeof raw.mode === 'number' && raw.mode >= 0 && raw.mode <= 2 ? raw.mode : DEFAULT_MODE_FOR_AGE[age]) as BossDisplayMode;
  const durationMinutes =
    raw.durationMinutes === 10 || raw.durationMinutes === 20 || raw.durationMinutes === 30
      ? raw.durationMinutes
      : undefined;
  return {
    age,
    mode,
    durationMinutes,
    activeRun: raw.activeRun && Array.isArray(raw.activeRun.deck) ? hydrateRun(raw.activeRun) : null,
    history: Array.isArray(raw.history)
      ? raw.history.slice(0, 30).map((r) => (r && Array.isArray(r.deck) ? hydrateRun(r) : r))
      : [],
    readNotes: Boolean(raw.readNotes),
    rankedBestByWeek:
      raw.rankedBestByWeek && typeof raw.rankedBestByWeek === 'object' ? raw.rankedBestByWeek : {},
  };
}

export function saveArenaStore(store: BossArenaStore) {
  writeJson(STORAGE_KEY, {
    ...store,
    history: store.history.slice(0, 30),
  });
}

/** Số tuần ISO (1..53) để hiển thị "Sự kiện tuần 49" */
export function weekNumberOf(weekKey: string): number {
  const m = /-W(\d+)$/.exec(weekKey);
  return m ? Number(m[1]) : 1;
}

/** Khoảng ngày Thứ 2 – Chủ nhật của tuần hiện tại, dạng "07–13.12" */
export function weekDateRange(todayYmd = localDateString()): string {
  const d = new Date(`${todayYmd}T12:00:00`);
  const day = d.getDay() || 7; // 1=Mon..7=Sun
  const mon = new Date(d);
  mon.setDate(d.getDate() - (day - 1));
  const sun = new Date(mon);
  sun.setDate(mon.getDate() + 6);
  const pad = (n: number) => String(n).padStart(2, '0');
  const m1 = mon.getMonth() + 1;
  const m2 = sun.getMonth() + 1;
  if (m1 === m2) return `${pad(mon.getDate())}–${pad(sun.getDate())}.${pad(m2)}`;
  return `${pad(mon.getDate())}.${pad(m1)}–${pad(sun.getDate())}.${pad(m2)}`;
}

/** Tạo câu có chỗ trống ___ từ ví dụ thật của VocabWord, trả kèm `blankForm` nếu từ bị chia thì */
export function maskWordInSentence(
  word: string,
  example: string,
  meaning: string
): { sentence: string; fullSentence: string; blankForm?: string } {
  const cleanWord = word.trim();
  const escaped = cleanWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (example && example.trim().length > 0) {
    const re = new RegExp(`\\b${escaped}(?:s|es|ed|d|ing)?\\b`, 'i');
    const match = re.exec(example);
    if (match) {
      return {
        sentence: example.replace(re, '___'),
        fullSentence: example,
        blankForm: match[0],
      };
    }
  }
  const fallbackFull = `We use "${cleanWord}" to express "${meaning}".`;
  return {
    sentence: `Fill in the word that means "${meaning}": ___`,
    fullSentence: fallbackFull,
  };
}

/**
 * Chuẩn hóa đáp án tự gõ trên cả mobile và desktop:
 * NFKC -> đổi nháy cong/dấu gạch dài -> trim + thường hóa -> bỏ dấu câu 2 đầu -> gộp khoảng trắng.
 */
export function normalizeBossInput(raw: string): string {
  return String(raw)
    .normalize('NFKC')
    .replace(/[’`]/g, "'")
    .replace(/[–—]/g, '-')
    .trim()
    .toLowerCase()
    .replace(/^[.,!?;:"'()]+|[.,!?;:"'()]+$/g, '')
    .replace(/\s+/g, ' ');
}

/** Bảng biến thể chính tả Anh–Mỹ / Anh–Anh 2 chiều phổ biến */
export const UK_US_VARIANT_PAIRS: readonly (readonly [string, string])[] = [
  ['color', 'colour'],
  ['colors', 'colours'],
  ['favorite', 'favourite'],
  ['favorites', 'favourites'],
  ['center', 'centre'],
  ['centers', 'centres'],
  ['theater', 'theatre'],
  ['theaters', 'theatres'],
  ['traveling', 'travelling'],
  ['traveled', 'travelled'],
  ['traveler', 'traveller'],
  ['canceled', 'cancelled'],
  ['canceling', 'cancelling'],
  ['organize', 'organise'],
  ['organized', 'organised'],
  ['organizing', 'organising'],
  ['realize', 'realise'],
  ['realized', 'realised'],
  ['recognize', 'recognise'],
  ['recognized', 'recognised'],
  ['memorize', 'memorise'],
  ['apologize', 'apologise'],
  ['analyze', 'analyse'],
  ['defense', 'defence'],
  ['offense', 'offence'],
  ['license', 'licence'],
  ['practice', 'practise'],
  ['program', 'programme'],
  ['gray', 'grey'],
  ['honor', 'honour'],
  ['humor', 'humour'],
  ['labor', 'labour'],
  ['neighbor', 'neighbour'],
  ['neighbors', 'neighbours'],
  ['behavior', 'behaviour'],
  ['flavor', 'flavour'],
  ['meter', 'metre'],
  ['liter', 'litre'],
  ['dialog', 'dialogue'],
  ['catalog', 'catalogue'],
  ['jewelry', 'jewellery'],
  ['skillful', 'skilful'],
  ['fulfill', 'fulfil'],
  ['mom', 'mum'],
  ['tire', 'tyre'],
  ['airplane', 'aeroplane'],
  ['pajamas', 'pyjamas'],
  ['check', 'cheque'],
];

const UK_US_VARIANT_MAP: Map<string, string[]> = (() => {
  const map = new Map<string, string[]>();
  const link = (a: string, b: string) => {
    const list = map.get(a) ?? [];
    if (!list.includes(b)) list.push(b);
    map.set(a, list);
  };
  for (const [us, uk] of UK_US_VARIANT_PAIRS) {
    link(us, uk);
    link(uk, us);
  }
  return map;
})();

/** Sinh danh sách đáp án chuẩn hóa được chấp nhận (gồm từ gốc, blankForm, biến thể UK/US, gạch ngang/dấu cách) */
export function buildAcceptedAnswers(word: string, blankForm?: string): string[] {
  const set = new Set<string>();
  const addWithVariants = (raw: string | undefined) => {
    if (!raw) return;
    const norm = normalizeBossInput(raw);
    if (!norm) return;
    set.add(norm);
    const alts = UK_US_VARIANT_MAP.get(norm);
    if (alts) {
      for (const alt of alts) set.add(alt);
    }
    if (norm.includes('-')) {
      set.add(norm.replace(/-/g, ' ').replace(/\s+/g, ' ').trim());
    }
  };

  addWithVariants(word);
  addWithVariants(blankForm);
  return [...set];
}

/** Kiểm tra lỗi "Gần đúng" (thiếu đúng 1 chữ cái) theo đặc tả PDF trang 3 & 19 */
export function isSingleCharMissing(input: string, target: string): boolean {
  const a = normalizeBossInput(input);
  const key = normalizeBossInput(target);
  if (!a || a === key || a.length + 1 !== key.length) return false;
  for (let i = 0; i < key.length; i++) {
    if (key.slice(0, i) + key.slice(i + 1) === a) return true;
  }
  return false;
}

export function deckLengthForAge(age: BossAgeGroup): number {
  return age === 0 ? 3 : age === 1 ? 5 : 8;
}

/** Suy ra thời lượng mặc định (10 / 20 / 30 phút) từ thời gian học hằng ngày trong Onboarding */
export function resolveDefaultDuration(stats?: Pick<UserStats, 'goal'>): BossDurationMinutes {
  const mins = stats?.goal?.minutes;
  if (typeof mins !== 'number' || !Number.isFinite(mins)) return 10;
  if (mins >= 25) return 30;
  if (mins >= 15) return 20;
  return 10;
}

/** Số câu chuẩn theo (Nhóm tuổi × Thời lượng 10p / 20p / 30p) */
export function deckLengthForAgeAndDuration(
  age: BossAgeGroup,
  duration?: BossDurationMinutes
): number {
  if (!duration) return deckLengthForAge(age);
  if (age === 0) return duration === 10 ? 8 : duration === 20 ? 12 : 15;
  if (age === 1) return duration === 10 ? 15 : duration === 20 ? 21 : 27;
  return duration === 10 ? 18 : duration === 20 ? 30 : 42;
}

export interface BossHpState {
  maxHp: number;
  hp: number;
  hpPercent: number;
  lastHitDamage: number;
  lastHitCrit: boolean;
  bossHealed: boolean;
}

/** Tính thanh HP Hắc Long theo lịch sử trả lời: chuỗi đúng gây Crit (+25%/+50%), sai >= 2 câu liên tiếp Boss hồi giáp +35 */
export function computeBossHpState(run: Pick<BossRun, 'deck' | 'answers'>): BossHpState {
  const maxHp = Math.max(100, run.deck.length * 100);
  let hp = maxHp;
  let streak = 0;
  let wrongStreak = 0;
  let lastHitDamage = 0;
  let lastHitCrit = false;
  let bossHealed = false;

  for (const ans of run.answers) {
    lastHitDamage = 0;
    lastHitCrit = false;
    bossHealed = false;
    if (ans.ok) {
      streak += 1;
      wrongStreak = 0;
      const base = ans.usedHint || ans.grade === 'assisted' ? 60 : 100;
      const mult = streak >= 4 ? 1.5 : streak >= 2 ? 1.25 : 1;
      const dmg = Math.round(base * mult);
      hp = Math.max(0, hp - dmg);
      lastHitDamage = dmg;
      lastHitCrit = mult > 1;
    } else {
      streak = 0;
      wrongStreak += 1;
      if (wrongStreak >= 2 && hp > 0 && hp < maxHp) {
        hp = Math.min(maxHp, hp + 35);
        bossHealed = true;
      }
    }
  }

  return {
    maxHp,
    hp,
    hpPercent: Math.round((hp / maxHp) * 100),
    lastHitDamage,
    lastHitCrit,
    bossHealed,
  };
}

function tokenizeSentenceChips(sentence: string): string[] {
  const cleaned = sentence.trim().replace(/[.!?]+$/, '');
  const tokens = cleaned.split(/\s+/).filter(Boolean);
  if (tokens.length <= 7) return tokens;
  // Gộp các từ ngắn thành 6–7 mảnh tự nhiên cho câu dài
  const chunks: string[] = [];
  let i = 0;
  while (i < tokens.length) {
    if (chunks.length < 6 && i + 1 < tokens.length && tokens.length - i > 6 - chunks.length) {
      chunks.push(`${tokens[i]} ${tokens[i + 1]}`);
      i += 2;
    } else {
      chunks.push(tokens[i]);
      i += 1;
    }
  }
  return chunks;
}

export function phaseOfIndex(index: number, total: number): 0 | 1 | 2 {
  if (total <= 0) return 0;
  return Math.min(2, Math.floor((index * 3) / total)) as 0 | 1 | 2;
}

/** Xác định dạng câu hỏi mặc định theo nhóm tuổi (0–5 / 6–7 / 8–10 tuổi) và chỉ số câu */
export function questionKindFor(
  ageGroup: BossAgeGroup,
  index: number,
  total: number,
  word?: string,
  hasSentenceChips?: boolean
): BossQuestionKind {
  if (ageGroup === 0) return 'audio-image';
  if (ageGroup === 1) {
    const phase = phaseOfIndex(index, total);
    if (total <= 5) {
      if (index < 2) return 'audio-image';
      if (index < 4) return 'image-word';
    } else {
      if (phase === 0) return 'audio-image';
      if (phase === 1) return 'image-word';
    }
    const norm = word ? normalizeBossInput(word) : '';
    if (norm && norm.length <= 6 && !norm.includes(' ')) return 'context-typing';
    return 'image-word';
  }
  const phase = phaseOfIndex(index, total);
  if (phase === 0) {
    if (total >= 12 && index % 3 === 2) return 'listen-meaning';
    return 'meaning-choice';
  }
  if (phase === 1) {
    if (total >= 12 && hasSentenceChips && index % 3 === 2) return 'sentence-chips';
    return 'context-choice';
  }
  return 'context-typing';
}

export interface BossGradeInput {
  item: BossQuestionItem;
  rawInput: string;
  usedHint: boolean;
  alreadyNearMiss: boolean;
  isTyping: boolean;
  isImageChoice: boolean;
}

export interface BossGradeResult {
  /** 'near-miss' nghĩa là chưa chốt câu, cho thử lại 1 lần và mở gợi ý */
  status: 'correct' | 'near-miss' | 'wrong';
  /** Chỉ có khi status !== 'near-miss' */
  grade?: BossRecallGrade;
  /** Điểm cộng cho câu này: self = 100, assisted = 50, wrong = 0 */
  points: number;
  /** Mã phản hồi ngắn gọn (dùng cả chữ và màu cho tiếp cận) */
  feedbackCode: 'exact' | 'variant' | 'assisted' | 'near-miss' | 'wrong';
}

/** Chấm đáp án chuẩn hóa cho toàn bộ dạng câu hỏi Trùm cuối tuần (chọn hình, chọn chữ, tự gõ, mini-game đặc biệt) */
export function gradeBossAnswer(input: BossGradeInput): BossGradeResult {
  const { item, rawInput, usedHint, alreadyNearMiss, isTyping, isImageChoice } = input;

  if (isImageChoice || item.kind === 'mystery-box' || item.kind === 'feed-dragon') {
    const trimmed = String(rawInput).trim();
    const matched = trimmed === item.wordId || (Boolean(item.emoji) && trimmed === item.emoji);
    if (!matched) {
      return { status: 'wrong', grade: 'wrong', points: 0, feedbackCode: 'wrong' };
    }
    const grade: BossRecallGrade = usedHint ? 'assisted' : 'self';
    return {
      status: 'correct',
      grade,
      points: grade === 'self' ? 100 : 50,
      feedbackCode: grade === 'assisted' ? 'assisted' : 'exact',
    };
  }

  if (item.kind === 'phonics-missing') {
    const cleanedChar = normalizeBossInput(rawInput);
    const targetChar = normalizeBossInput(item.missingLetterData?.missingChar ?? '');
    if (!cleanedChar || !targetChar || cleanedChar !== targetChar) {
      return { status: 'wrong', grade: 'wrong', points: 0, feedbackCode: 'wrong' };
    }
    const grade: BossRecallGrade = usedHint ? 'assisted' : 'self';
    return {
      status: 'correct',
      grade,
      points: grade === 'self' ? 100 : 50,
      feedbackCode: grade === 'assisted' ? 'assisted' : 'exact',
    };
  }

  if (item.kind === 'odd-one-out') {
    const trimmed = String(rawInput).trim();
    const oddOption = item.oddOneOutData?.options.find((o) => o.isOdd);
    if (!oddOption || trimmed !== oddOption.id) {
      return { status: 'wrong', grade: 'wrong', points: 0, feedbackCode: 'wrong' };
    }
    const grade: BossRecallGrade = usedHint ? 'assisted' : 'self';
    return {
      status: 'correct',
      grade,
      points: grade === 'self' ? 100 : 50,
      feedbackCode: grade === 'assisted' ? 'assisted' : 'exact',
    };
  }

  if (item.kind === 'pair-match' || item.kind === 'group-sort') {
    const match = /^mistakes:(\d+)$/i.exec(String(rawInput).trim());
    if (!match) {
      return { status: 'wrong', grade: 'wrong', points: 0, feedbackCode: 'wrong' };
    }
    const mistakes = Number(match[1]);
    if (mistakes === 0 && !usedHint) {
      return { status: 'correct', grade: 'self', points: 100, feedbackCode: 'exact' };
    }
    if (mistakes === 1 || (mistakes === 0 && usedHint)) {
      return { status: 'correct', grade: 'assisted', points: 50, feedbackCode: 'assisted' };
    }
    return { status: 'wrong', grade: 'wrong', points: 0, feedbackCode: 'wrong' };
  }

  if (item.kind === 'listen-meaning') {
    const cleanedMeaning = normalizeBossInput(rawInput);
    const targetMeaning = normalizeBossInput(item.meaning);
    if (!cleanedMeaning || cleanedMeaning !== targetMeaning) {
      return { status: 'wrong', grade: 'wrong', points: 0, feedbackCode: 'wrong' };
    }
    const grade: BossRecallGrade = usedHint ? 'assisted' : 'self';
    return {
      status: 'correct',
      grade,
      points: grade === 'self' ? 100 : 50,
      feedbackCode: grade === 'assisted' ? 'assisted' : 'exact',
    };
  }

  if (item.kind === 'sentence-chips' && item.sentenceChunks && item.sentenceChunks.length > 0) {
    const cleanedSentence = normalizeBossInput(rawInput);
    const targetSentence = normalizeBossInput(item.sentenceChunks.join(' '));
    if (!cleanedSentence || cleanedSentence !== targetSentence) {
      return { status: 'wrong', grade: 'wrong', points: 0, feedbackCode: 'wrong' };
    }
    const grade: BossRecallGrade = usedHint ? 'assisted' : 'self';
    return {
      status: 'correct',
      grade,
      points: grade === 'self' ? 100 : 50,
      feedbackCode: grade === 'assisted' ? 'assisted' : 'exact',
    };
  }

  const cleaned = normalizeBossInput(rawInput);
  const accepted =
    item.acceptedAnswers && item.acceptedAnswers.length > 0
      ? item.acceptedAnswers
      : buildAcceptedAnswers(item.word, item.blankForm);
  const baseWord = normalizeBossInput(item.word);

  if (item.kind === 'anagram') {
    if (cleaned && accepted.includes(cleaned)) {
      const grade: BossRecallGrade = usedHint ? 'assisted' : 'self';
      const feedbackCode =
        grade === 'assisted' ? 'assisted' : cleaned !== baseWord ? 'variant' : 'exact';
      return {
        status: 'correct',
        grade,
        points: grade === 'self' ? 100 : 50,
        feedbackCode,
      };
    }
    return { status: 'wrong', grade: 'wrong', points: 0, feedbackCode: 'wrong' };
  }

  if (!isTyping) {
    if (cleaned && accepted.includes(cleaned)) {
      const grade: BossRecallGrade = usedHint ? 'assisted' : 'self';
      const feedbackCode =
        grade === 'assisted' ? 'assisted' : cleaned !== baseWord ? 'variant' : 'exact';
      return {
        status: 'correct',
        grade,
        points: grade === 'self' ? 100 : 50,
        feedbackCode,
      };
    }
    return { status: 'wrong', grade: 'wrong', points: 0, feedbackCode: 'wrong' };
  }

  // Câu tự gõ
  if (cleaned && accepted.includes(cleaned)) {
    const grade: BossRecallGrade = usedHint || alreadyNearMiss ? 'assisted' : 'self';
    const feedbackCode =
      grade === 'assisted' ? 'assisted' : cleaned !== baseWord ? 'variant' : 'exact';
    return {
      status: 'correct',
      grade,
      points: grade === 'self' ? 100 : 50,
      feedbackCode,
    };
  }

  if (
    cleaned &&
    !alreadyNearMiss &&
    accepted.some((target) => target.length >= 3 && isSingleCharMissing(cleaned, target))
  ) {
    return { status: 'near-miss', points: 0, feedbackCode: 'near-miss' };
  }

  return { status: 'wrong', grade: 'wrong', points: 0, feedbackCode: 'wrong' };
}

export function calcRunPoints(run: Pick<BossRun, 'answers'>): number {
  return run.answers.reduce((sum, a) => {
    const g = resolveBossAnswerGrade(a);
    return sum + (g === 'self' ? 100 : g === 'assisted' ? 50 : 0);
  }, 0);
}

export function isRunWon(run: Pick<BossRun, 'answers' | 'deck'>): boolean {
  const okCount = run.answers.filter((a) => a.ok).length;
  return okCount >= Math.ceil(run.deck.length / 2);
}

export function crystalReward(run: Pick<BossRun, 'answers' | 'deck'>): number {
  return isRunWon(run) ? 80 : 20;
}

/**
 * Xây dựng hàng đợi ôn tập sau trận:
 * - Câu 'wrong' trước, tiếp theo là câu 'assisted'
 * - Nếu 0 từ vấp (cả trận đều 'self'), trả về toàn bộ chỉ số 0..deck.length - 1
 */
export function buildReviewQueue(run: Pick<BossRun, 'deck' | 'answers'>): number[] {
  const wrongIdx: number[] = [];
  const assistedIdx: number[] = [];
  for (let i = 0; i < run.deck.length; i++) {
    const ans = run.answers[i];
    if (!ans) continue;
    const g = resolveBossAnswerGrade(ans);
    if (g === 'wrong') wrongIdx.push(i);
    else if (g === 'assisted') assistedIdx.push(i);
  }
  if (wrongIdx.length > 0 || assistedIdx.length > 0) {
    return [...wrongIdx, ...assistedIdx];
  }
  return run.deck.map((_, i) => i);
}

interface KidsEntry {
  kw: KidsWord;
  topicId: string;
  topicTitleVi: string;
}

function allKidsEntries(): KidsEntry[] {
  return KIDS_TOPICS.flatMap((tp) =>
    tp.words.map((kw) => ({ kw, topicId: tp.id, topicTitleVi: tp.titleVi }))
  );
}

const VOWELS = ['a', 'e', 'i', 'o', 'u'] as const;
const ALPHABET = 'abcdefghijklmnopqrstuvwxyz'.split('');
const POS_LABELS_VI: Record<VocabWord['partOfSpeech'], string> = {
  noun: 'Danh từ',
  verb: 'Động từ',
  adjective: 'Tính từ',
  adverb: 'Trạng từ',
  phrase: 'Cụm từ',
};

function isSimpleAlphaWord(word: string, minLen: number, maxLen: number): boolean {
  const clean = normalizeBossInput(word);
  return clean.length >= minLen && clean.length <= maxLen && /^[a-z]+$/.test(clean);
}

function buildMissingLetterData(word: string, rng: () => number): BossMissingLetterData | undefined {
  const clean = normalizeBossInput(word);
  if (!/^[a-z]{2,}$/.test(clean)) return undefined;
  const missingIndex = Math.floor(rng() * clean.length);
  const missingChar = clean[missingIndex];
  const maskedWord = `${clean.slice(0, missingIndex)}_${clean.slice(missingIndex + 1)}`;

  const isVowel = (VOWELS as readonly string[]).includes(missingChar);
  const primaryPool = isVowel
    ? (VOWELS as readonly string[]).filter((c) => c !== missingChar)
    : ALPHABET.filter((c) => c !== missingChar && !(VOWELS as readonly string[]).includes(c));
  const fallbackPool = ALPHABET.filter((c) => c !== missingChar);

  const distractors: string[] = [];
  for (const ch of [...shuffle([...primaryPool], rng), ...shuffle([...fallbackPool], rng)]) {
    if (distractors.length >= 3) break;
    if (!distractors.includes(ch)) distractors.push(ch);
  }
  const letterChoices = shuffle([missingChar, ...distractors], rng);
  return { maskedWord, missingChar, missingIndex, letterChoices };
}

function buildAnagramLetters(word: string, rng: () => number): string[] | undefined {
  const clean = normalizeBossInput(word);
  if (!/^[a-z]{2,}$/.test(clean)) return undefined;
  const orig = clean.split('');
  if (new Set(orig).size < 2) return undefined;

  for (let attempt = 0; attempt < 8; attempt += 1) {
    const candidate = shuffle(orig, rng);
    if (candidate.join('') !== clean) return candidate;
  }
  const rotated = [...orig.slice(1), orig[0]];
  if (rotated.join('') !== clean) return rotated;
  const swapIdx = orig.findIndex((c) => c !== orig[0]);
  if (swapIdx > 0) {
    const copy = [...orig];
    const tmp = copy[0];
    copy[0] = copy[swapIdx];
    copy[swapIdx] = tmp;
    return copy;
  }
  return undefined;
}

function buildKidsPairMatchData(
  target: KidsWord,
  d1: KidsWord,
  d2: KidsWord
): BossPairMatchData {
  const items = [target, d1, d2];
  return {
    pairs: items.map((k) => ({
      id: k.id,
      leftLabel: k.vi,
      leftEmoji: k.emoji,
      leftImageUrl: `/kids/${k.slug}.png`,
      rightLabel: k.word,
    })),
  };
}

function buildVocabPairMatchData(
  target: VocabWord,
  canonicalWords: readonly VocabWord[],
  meaningOf: (w: VocabWord) => string,
  rng: () => number
): BossPairMatchData {
  const targetNorm = normalizeBossInput(target.word);
  const targetMeaning = meaningOf(target);
  const targetMeaningNorm = normalizeBossInput(targetMeaning);

  const pairs: BossPairMatchItem[] = [
    { id: target.id, leftLabel: target.word, rightLabel: targetMeaning },
  ];
  const seenWords = new Set<string>([targetNorm]);
  const seenMeanings = new Set<string>([targetMeaningNorm]);

  const candidates = shuffle(
    canonicalWords.filter((w) => w.id !== target.id),
    rng
  );
  for (const cand of candidates) {
    if (pairs.length >= 4) break;
    const wn = normalizeBossInput(cand.word);
    const cm = meaningOf(cand);
    const mn = normalizeBossInput(cm);
    if (!wn || !mn || seenWords.has(wn) || seenMeanings.has(mn)) continue;
    seenWords.add(wn);
    seenMeanings.add(mn);
    pairs.push({ id: cand.id, leftLabel: cand.word, rightLabel: cm });
  }

  const fallbacks: [string, string, string][] = [
    ['fallback:shelter', 'shelter', 'nơi trú ẩn'],
    ['fallback:lantern', 'lantern', 'đèn lồng'],
    ['fallback:compass', 'compass', 'la bàn'],
  ];
  for (const [id, word, meaning] of fallbacks) {
    if (pairs.length >= 4) break;
    if (seenWords.has(word) || seenMeanings.has(normalizeBossInput(meaning))) continue;
    seenWords.add(word);
    seenMeanings.add(normalizeBossInput(meaning));
    pairs.push({ id, leftLabel: word, rightLabel: meaning });
  }
  return { pairs };
}

function buildKidsGroupSortData(
  entry: KidsEntry,
  entries: readonly KidsEntry[],
  rng: () => number
): BossGroupSortData | undefined {
  const sameTopic = shuffle(
    entries.filter((e) => e.topicId === entry.topicId && e.kw.id !== entry.kw.id),
    rng
  );
  if (sameTopic.length < 1) return undefined;

  const otherTopics = shuffle(
    KIDS_TOPICS.filter((tp) => tp.id !== entry.topicId && tp.words.length >= 2),
    rng
  );
  const otherTopic = otherTopics[0];
  if (!otherTopic) return undefined;

  const otherWords = shuffle(otherTopic.words, rng).slice(0, 2);
  const bucketA: BossGroupSortBucket = { id: entry.topicId, label: entry.topicTitleVi };
  const bucketB: BossGroupSortBucket = { id: otherTopic.id, label: otherTopic.titleVi };
  const cards: BossGroupSortCard[] = shuffle(
    [
      {
        id: entry.kw.id,
        label: entry.kw.word,
        emoji: entry.kw.emoji,
        imageUrl: `/kids/${entry.kw.slug}.png`,
        bucketId: bucketA.id,
      },
      {
        id: sameTopic[0].kw.id,
        label: sameTopic[0].kw.word,
        emoji: sameTopic[0].kw.emoji,
        imageUrl: `/kids/${sameTopic[0].kw.slug}.png`,
        bucketId: bucketA.id,
      },
      ...otherWords.map((k) => ({
        id: k.id,
        label: k.word,
        emoji: k.emoji,
        imageUrl: `/kids/${k.slug}.png`,
        bucketId: bucketB.id,
      })),
    ],
    rng
  );
  return { buckets: [bucketA, bucketB], cards };
}

function buildKidsOddOneOutData(
  entry: KidsEntry,
  entries: readonly KidsEntry[],
  rng: () => number
): BossOddOneOutData | undefined {
  const sameTopic = shuffle(
    entries.filter((e) => e.topicId === entry.topicId && e.kw.id !== entry.kw.id),
    rng
  );
  const otherTopic = shuffle(
    entries.filter((e) => e.topicId !== entry.topicId && e.kw.emoji !== entry.kw.emoji),
    rng
  );
  if (sameTopic.length < 2 || otherTopic.length < 1) return undefined;

  const groupItems = [entry.kw, sameTopic[0].kw, sameTopic[1].kw];
  const oddItem = otherTopic[0].kw;
  const options: BossOddOneOutOption[] = shuffle(
    [
      ...groupItems.map((k) => ({
        id: k.id,
        label: k.word,
        emoji: k.emoji,
        imageUrl: `/kids/${k.slug}.png`,
        isOdd: false,
      })),
      {
        id: oddItem.id,
        label: oddItem.word,
        emoji: oddItem.emoji,
        imageUrl: `/kids/${oddItem.slug}.png`,
        isOdd: true,
      },
    ],
    rng
  );
  return { groupLabel: entry.topicTitleVi, options };
}

function buildVocabGroupSortData(
  target: VocabWord,
  canonicalWords: readonly VocabWord[],
  rng: () => number
): BossGroupSortData | undefined {
  // Ưu tiên phân loại theo topicName nếu có ít nhất 2 chủ đề có >= 2 từ
  const byTopic = new Map<string, { label: string; words: VocabWord[] }>();
  for (const w of canonicalWords) {
    if (!w.topicId) continue;
    const label = w.topicName?.trim() || w.topicId;
    const list = byTopic.get(w.topicId) ?? { label, words: [] };
    list.words.push(w);
    byTopic.set(w.topicId, list);
  }

  const targetTopicGroup = byTopic.get(target.topicId);
  if (targetTopicGroup && targetTopicGroup.words.length >= 2) {
    const otherTopics = shuffle(
      [...byTopic.entries()].filter(
        ([id, g]) => id !== target.topicId && g.label !== targetTopicGroup.label && g.words.length >= 2
      ),
      rng
    );
    if (otherTopics.length > 0) {
      const [otherTopicId, otherGroup] = otherTopics[0];
      const peer = shuffle(
        targetTopicGroup.words.filter((w) => w.id !== target.id),
        rng
      )[0];
      const otherPeers = shuffle(otherGroup.words, rng).slice(0, 2);
      if (peer && otherPeers.length === 2) {
        const bucketA: BossGroupSortBucket = { id: target.topicId, label: targetTopicGroup.label };
        const bucketB: BossGroupSortBucket = { id: otherTopicId, label: otherGroup.label };
        const cards: BossGroupSortCard[] = shuffle(
          [
            { id: target.id, label: target.word, bucketId: bucketA.id },
            { id: peer.id, label: peer.word, bucketId: bucketA.id },
            { id: otherPeers[0].id, label: otherPeers[0].word, bucketId: bucketB.id },
            { id: otherPeers[1].id, label: otherPeers[1].word, bucketId: bucketB.id },
          ],
          rng
        );
        return { buckets: [bucketA, bucketB], cards };
      }
    }
  }

  // Fallback: phân loại theo partOfSpeech
  const byPos = new Map<VocabWord['partOfSpeech'], VocabWord[]>();
  for (const w of canonicalWords) {
    const list = byPos.get(w.partOfSpeech) ?? [];
    list.push(w);
    byPos.set(w.partOfSpeech, list);
  }
  const targetPosWords = byPos.get(target.partOfSpeech) ?? [];
  const otherPosEntries = shuffle(
    [...byPos.entries()].filter(([pos, list]) => pos !== target.partOfSpeech && list.length >= 2),
    rng
  );
  if (targetPosWords.length >= 2 && otherPosEntries.length > 0) {
    const [otherPos, otherList] = otherPosEntries[0];
    const peer = shuffle(
      targetPosWords.filter((w) => w.id !== target.id),
      rng
    )[0];
    const otherPeers = shuffle(otherList, rng).slice(0, 2);
    if (peer && otherPeers.length === 2) {
      const bucketA: BossGroupSortBucket = {
        id: target.partOfSpeech,
        label: POS_LABELS_VI[target.partOfSpeech],
      };
      const bucketB: BossGroupSortBucket = { id: otherPos, label: POS_LABELS_VI[otherPos] };
      const cards: BossGroupSortCard[] = shuffle(
        [
          { id: target.id, label: target.word, bucketId: bucketA.id },
          { id: peer.id, label: peer.word, bucketId: bucketA.id },
          { id: otherPeers[0].id, label: otherPeers[0].word, bucketId: bucketB.id },
          { id: otherPeers[1].id, label: otherPeers[1].word, bucketId: bucketB.id },
        ],
        rng
      );
      return { buckets: [bucketA, bucketB], cards };
    }
  }

  return undefined;
}

function buildVocabOddOneOutData(
  target: VocabWord,
  canonicalWords: readonly VocabWord[],
  rng: () => number
): BossOddOneOutData | undefined {
  // Ưu tiên 3 từ cùng topic + 1 từ khác topic
  const byTopic = new Map<string, { label: string; words: VocabWord[] }>();
  for (const w of canonicalWords) {
    if (!w.topicId) continue;
    const label = w.topicName?.trim() || w.topicId;
    const list = byTopic.get(w.topicId) ?? { label, words: [] };
    list.words.push(w);
    byTopic.set(w.topicId, list);
  }

  const targetTopicGroup = byTopic.get(target.topicId);
  const candidateTopic =
    targetTopicGroup && targetTopicGroup.words.length >= 3
      ? ([target.topicId, targetTopicGroup] as const)
      : shuffle(
          [...byTopic.entries()].filter(([, g]) => g.words.length >= 3),
          rng
        )[0];

  if (candidateTopic) {
    const [groupTopicId, groupInfo] = candidateTopic;
    const oddPool = shuffle(
      canonicalWords.filter((w) => w.topicId !== groupTopicId),
      rng
    );
    if (oddPool.length > 0) {
      const members =
        groupTopicId === target.topicId
          ? [
              target,
              ...shuffle(
                groupInfo.words.filter((w) => w.id !== target.id),
                rng
              ).slice(0, 2),
            ]
          : shuffle(groupInfo.words, rng).slice(0, 3);
      const oddWord = oddPool[0];
      if (members.length === 3) {
        const options: BossOddOneOutOption[] = shuffle(
          [
            ...members.map((w) => ({ id: w.id, label: w.word, isOdd: false })),
            { id: oddWord.id, label: oddWord.word, isOdd: true },
          ],
          rng
        );
        return { groupLabel: groupInfo.label, options };
      }
    }
  }

  // Fallback: 3 từ cùng partOfSpeech + 1 từ khác partOfSpeech
  const byPos = new Map<VocabWord['partOfSpeech'], VocabWord[]>();
  for (const w of canonicalWords) {
    const list = byPos.get(w.partOfSpeech) ?? [];
    list.push(w);
    byPos.set(w.partOfSpeech, list);
  }
  const targetPosList = byPos.get(target.partOfSpeech);
  const candidatePos =
    targetPosList && targetPosList.length >= 3
      ? ([target.partOfSpeech, targetPosList] as const)
      : shuffle(
          [...byPos.entries()].filter(([, list]) => list.length >= 3),
          rng
        )[0];

  if (candidatePos) {
    const [pos, list] = candidatePos;
    const oddPool = shuffle(
      canonicalWords.filter((w) => w.partOfSpeech !== pos),
      rng
    );
    if (oddPool.length > 0) {
      const members =
        pos === target.partOfSpeech
          ? [
              target,
              ...shuffle(
                list.filter((w) => w.id !== target.id),
                rng
              ).slice(0, 2),
            ]
          : shuffle(list, rng).slice(0, 3);
      const oddWord = oddPool[0];
      if (members.length === 3) {
        const options: BossOddOneOutOption[] = shuffle(
          [
            ...members.map((w) => ({ id: w.id, label: w.word, isOdd: false })),
            { id: oddWord.id, label: oddWord.word, isOdd: true },
          ],
          rng
        );
        return { groupLabel: POS_LABELS_VI[pos], options };
      }
    }
  }

  return undefined;
}

function generateChoiceOrder(optionCount: number, prevCorrectSlot: number, rng: () => number): number[] {
  const base = Array.from({ length: optionCount }, (_, i) => i);
  if (optionCount <= 1) return base;
  const order = shuffle(base, rng);
  if (order.indexOf(0) === prevCorrectSlot) {
    // Đổi chỗ phần tử 0 (đáp án đúng) sang một vị trí khác prevCorrectSlot
    const otherSlots = base.filter((slot) => slot !== prevCorrectSlot);
    const targetSlot = otherSlots[Math.floor(rng() * otherSlots.length)] ?? (prevCorrectSlot + 1) % optionCount;
    const curSlot = order.indexOf(0);
    const tmp = order[targetSlot];
    order[targetSlot] = order[curSlot];
    order[curSlot] = tmp;
  }
  return order;
}

function hasRealWordExample(w: VocabWord): boolean {
  if (!w.example || !w.example.trim()) return false;
  const escaped = w.word.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`\\b${escaped}(?:s|es|ed|d|ing)?\\b`, 'i').test(w.example);
}

function hasRealCollocation(w: VocabWord): boolean {
  if (!w.collocation || !w.collocation.trim()) return false;
  const escaped = w.word.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`\\b${escaped}(?:s|es|ed|d|ing)?\\b`, 'i').test(w.collocation);
}

function shuffleTies<T>(items: T[], keyOf: (item: T) => number | string, rng: () => number): T[] {
  const out: T[] = [];
  let i = 0;
  while (i < items.length) {
    const k = keyOf(items[i]);
    let j = i + 1;
    while (j < items.length && keyOf(items[j]) === k) j++;
    const slice = items.slice(i, j);
    out.push(...(slice.length > 1 ? shuffle(slice, rng) : slice));
    i = j;
  }
  return out;
}

interface PickedVocab {
  word: VocabWord;
  source: BossQuestionItem['source'];
}

function arrangeBossDeck(
  picked: PickedVocab[],
  rng: () => number,
  phase3Slots?: number
): PickedVocab[] {
  if (picked.length <= 2) return shuffle(picked, rng);

  const typingSlots = phase3Slots ?? (picked.length >= 6 ? 2 : 1);
  const isIdealTyping = (p: PickedVocab) => {
    const norm = normalizeBossInput(p.word.word);
    return !norm.includes(' ') && norm.length >= 3 && norm.length <= 12;
  };
  const isIdealAnagram = (p: PickedVocab) => isSimpleAlphaWord(p.word.word, 4, 9);

  // Chọn từ phù hợp nhất cho Chặng 3 (tự gõ / anagram): ưu tiên từ đơn 3..12 ký tự (và 4..9 chữ cho chế độ duration)
  const indexed = shuffle(picked, rng);
  const typingCandidates = [...indexed].sort((a, b) => {
    const aIdeal = isIdealTyping(a) ? 0 : 1;
    const bIdeal = isIdealTyping(b) ? 0 : 1;
    if (aIdeal !== bIdeal) return aIdeal - bIdeal;
    if (phase3Slots) {
      const aAna = isIdealAnagram(a) ? 0 : 1;
      const bAna = isIdealAnagram(b) ? 0 : 1;
      if (aAna !== bAna) return aAna - bAna;
    }
    const aSpace = a.word.word.includes(' ') ? 1 : 0;
    const bSpace = b.word.word.includes(' ') ? 1 : 0;
    if (aSpace !== bSpace) return aSpace - bSpace;
    const aEx = hasRealWordExample(a.word) ? 0 : 1;
    const bEx = hasRealWordExample(b.word) ? 0 : 1;
    return aEx - bEx;
  });

  const phase3: PickedVocab[] = [];
  const reviewOrCtx = typingCandidates.find(
    (p) => isIdealTyping(p) && (p.source === 'review' || p.source === 'context')
  );
  if (reviewOrCtx) phase3.push(reviewOrCtx);
  for (const cand of typingCandidates) {
    if (phase3.length >= typingSlots) break;
    if (!phase3.includes(cand)) phase3.push(cand);
  }

  const remaining = indexed.filter((p) => !phase3.includes(p));
  const head: PickedVocab[] = [];
  const pool = [...remaining];

  // Xen kẽ có kiểm soát cho 6 câu đầu: tránh cùng topicId và cùng chữ cái đầu liên tiếp
  while (pool.length > 0) {
    const prev = head[head.length - 1];
    let bestIdx = 0;
    let bestPenalty = Infinity;
    for (let i = 0; i < pool.length; i++) {
      const cand = pool[i];
      let penalty = 0;
      if (prev) {
        if (cand.word.topicId && cand.word.topicId === prev.word.topicId) penalty += 4;
        if (cand.word.word[0]?.toLowerCase() === prev.word.word[0]?.toLowerCase()) penalty += 2;
      }
      // Nếu là vị trí cuối của head, cũng kiểm tra với phần tử đầu của phase3
      if (pool.length === 1 && phase3[0]) {
        if (cand.word.topicId && cand.word.topicId === phase3[0].word.topicId) penalty += 2;
        if (cand.word.word[0]?.toLowerCase() === phase3[0].word.word[0]?.toLowerCase()) penalty += 1;
      }
      if (penalty < bestPenalty) {
        bestPenalty = penalty;
        bestIdx = i;
        if (penalty === 0) break;
      }
    }
    head.push(pool.splice(bestIdx, 1)[0]);
  }

  return [...head, ...phase3];
}

export interface BuildBossDeckOptions {
  weekKey?: string;
  seed?: number;
  today?: string;
  meaningOf?: (w: VocabWord) => string;
  /** Các wordId đã xuất hiện ở trận hoàn thành gần nhất để giảm lặp tức thì khi kho đủ dư */
  recentRunWordIds?: readonly string[];
  /** Thời lượng mục tiêu (10 / 20 / 30 phút); bỏ trống giữ nguyên kích thước legacy 3/5/8 câu */
  durationMinutes?: BossDurationMinutes;
}

export interface DeckBuildResult {
  deck: BossQuestionItem[];
  counts: { recent: number; review: number; context: number; sample: number };
  /** true khi người học chưa có đủ từ trong tuần/đã học (dùng để gợi ý trận làm quen) */
  insufficientPersonalWords: boolean;
}

/**
 * Xây dựng bộ đề Trùm cuối tuần có cá nhân hóa thật (Đợt 2):
 * - Nhóm 0 (0–5 tuổi, 3 câu) & nhóm 1 (6–7 tuổi, 5 câu): kho Bé học (`KIDS_TOPICS`) cá nhân hóa theo `stats.kidsLearn?.words`.
 * - Nhóm 2 (8–10 tuổi, 8 câu): xếp tầng ưu tiên `4 recent · 3 review · 1 context`, khử trùng mặt chữ,
 *   giảm lặp trận kề (`recentRunWordIds`), chống lặp vị trí đáp án & tránh immediate priming.
 */
export function buildBossDeckWithOptions(
  words: readonly VocabWord[],
  stats: UserStats,
  ageGroup: BossAgeGroup,
  options: BuildBossDeckOptions = {}
): DeckBuildResult {
  const today = options.today ?? localDateString();
  const weekKey = options.weekKey ?? isoWeekKey(today);
  const seed = options.seed ?? Date.now();
  const meaningOf = options.meaningOf ?? ((w: VocabWord) => w.vietnamese);
  const recentRunSet = new Set<string>(options.recentRunWordIds ?? []);

  const rng = seededRng(`${weekKey}:${ageGroup}:${options.durationMinutes ?? 'legacy'}:${seed}`);
  const hasDuration = Boolean(options.durationMinutes);
  const count = deckLengthForAgeAndDuration(ageGroup, options.durationMinutes);

  // =========================================================================
  // Nhóm nhỏ tuổi: 0 (0–3 tuổi) & 1 (4–6 tuổi) — dùng kho Bé học
  // =========================================================================
  if (ageGroup < 2) {
    const entries = allKidsEntries();
    const kidsWords = stats.kidsLearn?.words ?? {};

    const wrongTier: { entry: KidsEntry; ratio: number; w: number }[] = [];
    const familiarTier: KidsEntry[] = [];
    const exploreTier: KidsEntry[] = [];

    for (const entry of entries) {
      const rec = kidsWords[entry.kw.id];
      if (rec && rec.w > 0) {
        const ratio = rec.w / Math.max(1, rec.r + rec.w);
        wrongTier.push({ entry, ratio, w: rec.w });
      } else if (rec && rec.r > 0) {
        familiarTier.push(entry);
      } else {
        exploreTier.push(entry);
      }
    }

    wrongTier.sort((a, b) => b.ratio - a.ratio || b.w - a.w);
    const orderedWrong = shuffleTies(wrongTier, (x) => `${x.ratio.toFixed(4)}:${x.w}`, rng).map((x) => x.entry);
    const orderedFamiliar = shuffle(familiarTier, rng);
    const orderedExplore = shuffle(exploreTier, rng);

    const chosen: { entry: KidsEntry; source: BossQuestionItem['source'] }[] = [];
    const usedIds = new Set<string>();
    const usedNorms = new Set<string>();

    const pickKidsFrom = (list: KidsEntry[], maxTake: number, source: BossQuestionItem['source']) => {
      const fresh = list.filter((e) => !recentRunSet.has(e.kw.id));
      const repeated = list.filter((e) => recentRunSet.has(e.kw.id));
      let taken = 0;
      for (const e of [...fresh, ...repeated]) {
        if (taken >= maxTake || chosen.length >= count) break;
        const norm = normalizeBossInput(e.kw.word);
        if (usedIds.has(e.kw.id) || usedNorms.has(norm)) continue;
        usedIds.add(e.kw.id);
        usedNorms.add(norm);
        chosen.push({ entry: e, source });
        taken++;
      }
    };

    // Tầng 1: từ bé hay chọn nhầm -> Tầng 2: 1–2 từ bé đã quen -> Tầng 3: khám phá mới
    pickKidsFrom(orderedWrong, count, 'review');
    pickKidsFrom(orderedFamiliar, ageGroup === 0 ? 1 : 2, 'recent');
    pickKidsFrom(orderedExplore, count - chosen.length, 'sample');
    if (chosen.length < count) {
      pickKidsFrom(orderedFamiliar, count - chosen.length, 'recent');
    }

    // Nhóm 1 (4–6 tuổi): legacy 5 câu -> câu cuối ưu tiên từ đơn <= 6 ký tự cho context-typing ngắn
    if (ageGroup === 1 && !hasDuration && chosen.length === 5) {
      const lastNorm = normalizeBossInput(chosen[4].entry.kw.word);
      if (lastNorm.length > 6 || lastNorm.includes(' ')) {
        const shortIdx = chosen.findIndex((c) => {
          const n = normalizeBossInput(c.entry.kw.word);
          return n.length <= 6 && !n.includes(' ');
        });
        if (shortIdx >= 0 && shortIdx < 4) {
          const tmp = chosen[4];
          chosen[4] = chosen[shortIdx];
          chosen[shortIdx] = tmp;
        }
      }
    }

    // Nhóm 1 (4–6 tuổi) chế độ sự kiện 10/20/30p: ưu tiên từ đơn 2..6 chữ cái cho các slot anagram ở Chặng 3
    if (ageGroup === 1 && hasDuration) {
      let p2Counter = 0;
      for (let i = 0; i < chosen.length; i += 1) {
        if (phaseOfIndex(i, chosen.length) !== 2) continue;
        const isAnagramSlot = p2Counter % 2 === 0;
        p2Counter += 1;
        if (!isAnagramSlot) continue;
        if (isSimpleAlphaWord(chosen[i].entry.kw.word, 2, 6)) continue;
        const swapIdx = chosen.findIndex(
          (c, j) => phaseOfIndex(j, chosen.length) < 2 && isSimpleAlphaWord(c.entry.kw.word, 2, 6)
        );
        if (swapIdx >= 0) {
          const tmp = chosen[i];
          chosen[i] = chosen[swapIdx];
          chosen[swapIdx] = tmp;
        }
      }
    }

    const counts = { recent: 0, review: 0, context: 0, sample: 0 };
    const phaseCounters: [number, number, number] = [0, 0, 0];
    let prevCorrectSlot = -1;

    const deck: BossQuestionItem[] = chosen.map(({ entry, source }, idx) => {
      counts[source] += 1;
      const { kw, topicId } = entry;
      const nextWordNorm = idx + 1 < chosen.length ? normalizeBossInput(chosen[idx + 1].entry.kw.word) : '';
      const selfNorm = normalizeBossInput(kw.word);

      const baseOthers = entries.filter(
        (o) =>
          o.kw.id !== kw.id &&
          o.kw.emoji !== kw.emoji &&
          normalizeBossInput(o.kw.word) !== selfNorm
      );
      const nonPrimed = baseOthers.filter((o) => normalizeBossInput(o.kw.word) !== nextWordNorm);
      const pool = nonPrimed.length >= 2 ? nonPrimed : baseOthers;

      // Nhóm 0–3 ưu tiên khác chủ đề để bé dễ phân biệt; nhóm 4–6 cho phép cùng chủ đề để tăng nhẹ thử thách
      const primaryPool =
        ageGroup === 0
          ? pool.filter((o) => o.topicId !== topicId)
          : pool.filter((o) => o.topicId === topicId);
      const secondaryPool =
        ageGroup === 0
          ? pool.filter((o) => o.topicId === topicId)
          : pool.filter((o) => o.topicId !== topicId);

      const candidates = [...shuffle(primaryPool, rng), ...shuffle(secondaryPool, rng)];
      const pickedDistractors: KidsWord[] = [];
      const seenEmojis = new Set<string>([kw.emoji]);
      const seenWords = new Set<string>([selfNorm]);

      for (const c of candidates) {
        if (pickedDistractors.length >= 2) break;
        const n = normalizeBossInput(c.kw.word);
        if (seenEmojis.has(c.kw.emoji) || seenWords.has(n)) continue;
        seenEmojis.add(c.kw.emoji);
        seenWords.add(n);
        pickedDistractors.push(c.kw);
      }

      const d1 = pickedDistractors[0] ?? { id: 'fallback:sun', word: 'sun', vi: 'mặt trời', emoji: '☀️', slug: 'sun' };
      const d2 = pickedDistractors[1] ?? { id: 'fallback:tree', word: 'tree', vi: 'cây', emoji: '🌳', slug: 'tree' };

      const toImageOption = (k: KidsWord): BossImageOption => ({
        wordId: k.id,
        word: k.word,
        meaning: k.vi,
        emoji: k.emoji,
        imageUrl: `/kids/${k.slug}.png`,
      });

      const imageOptions: BossImageOption[] =
        ageGroup === 0
          ? [toImageOption(kw), toImageOption(d1)]
          : [toImageOption(kw), toImageOption(d1), toImageOption(d2)];

      let kind: BossQuestionKind;
      let missingLetterData: BossMissingLetterData | undefined;
      let pairMatchData: BossPairMatchData | undefined;
      let groupSortData: BossGroupSortData | undefined;
      let oddOneOutData: BossOddOneOutData | undefined;
      let anagramLetters: string[] | undefined;

      if (!hasDuration) {
        kind = questionKindFor(ageGroup, idx, chosen.length, kw.word);
      } else if (ageGroup === 0) {
        const mod = idx % 3;
        kind = mod === 0 ? 'audio-image' : mod === 1 ? 'mystery-box' : 'feed-dragon';
      } else {
        const phase = phaseOfIndex(idx, chosen.length);
        const phaseIdx = phaseCounters[phase];
        phaseCounters[phase] += 1;

        if (phase === 0) {
          if (phaseIdx % 2 === 1) {
            missingLetterData = buildMissingLetterData(kw.word, rng);
            kind = missingLetterData ? 'phonics-missing' : 'audio-image';
          } else {
            kind = 'audio-image';
          }
        } else if (phase === 1) {
          const mod = phaseIdx % 3;
          if (mod === 1) {
            pairMatchData = buildKidsPairMatchData(kw, d1, d2);
            kind = 'pair-match';
          } else if (mod === 2) {
            oddOneOutData = buildKidsOddOneOutData(entry, entries, rng);
            kind = oddOneOutData ? 'odd-one-out' : 'image-word';
          } else {
            kind = 'image-word';
          }
        } else {
          if (phaseIdx % 2 === 0) {
            anagramLetters = isSimpleAlphaWord(kw.word, 2, 6)
              ? buildAnagramLetters(kw.word, rng)
              : undefined;
            kind = anagramLetters ? 'anagram' : 'image-word';
          } else {
            groupSortData = buildKidsGroupSortData(entry, entries, rng);
            kind = groupSortData ? 'group-sort' : 'image-word';
          }
        }
      }

      const optionCount = ageGroup === 0 ? 2 : 3;
      const choiceOrder = generateChoiceOrder(optionCount, prevCorrectSlot, rng);
      prevCorrectSlot = choiceOrder.indexOf(0);

      return {
        wordId: kw.id,
        word: kw.word,
        meaning: kw.vi,
        ipa: '',
        kind,
        sentence: `Chạm vào hình ${kw.vi}`,
        fullSentence: `${kw.word} — ${kw.vi}`,
        acceptedAnswers: buildAcceptedAnswers(kw.word),
        distractors: [d1.word, d2.word],
        choiceOrder,
        emoji: kw.emoji,
        imageUrl: `/kids/${kw.slug}.png`,
        distractorEmoji: d1.emoji,
        distractorMeaning: d1.vi,
        imageOptions,
        missingLetterData,
        pairMatchData,
        groupSortData,
        oddOneOutData,
        anagramLetters,
        source,
        pool: 'kids',
      };
    });

    return {
      deck,
      counts,
      insufficientPersonalWords: false,
    };
  }

  // =========================================================================
  // Nhóm đọc thạo: 2 (8–10 tuổi, 8 câu) — 4 vừa học · 3 ôn/hay sai · 1 ngữ cảnh mới
  // =========================================================================
  const srs = stats.srs ?? {};
  const weekMissMap = stats.weeklyMisses?.[weekKey] ?? {};
  const completedSet = new Set(stats.completedWordIds ?? []);
  const mistypedSet = new Set(stats.mistypedWordIds ?? []);

  // Bước 1: Lọc VocabWord hợp lệ & khử trùng theo cả wordId lẫn normalizeBossInput(word)
  const wordScore = (w: VocabWord): number => {
    let score = 0;
    if (srs[w.id]) score += 100 + Math.min(50, srs[w.id].seen);
    if (weekMissMap[w.id]) score += 80;
    if (mistypedSet.has(w.id)) score += 60;
    if (completedSet.has(w.id)) score += 40;
    if (hasRealWordExample(w)) score += 10;
    if (hasRealCollocation(w)) score += 5;
    return score;
  };

  const bestByNorm = new Map<string, VocabWord>();
  const seenIds = new Set<string>();
  for (const w of words) {
    if (!w.word || w.word.trim().length < 2) continue;
    if (seenIds.has(w.id)) continue;
    const m = meaningOf(w);
    if (!m || !m.trim()) continue;
    seenIds.add(w.id);

    const norm = normalizeBossInput(w.word);
    if (!norm) continue;
    const existing = bestByNorm.get(norm);
    if (!existing || wordScore(w) > wordScore(existing)) {
      bestByNorm.set(norm, w);
    }
  }

  const byId = new Map<string, VocabWord>();
  const canonicalWords: VocabWord[] = [];
  for (const w of bestByNorm.values()) {
    byId.set(w.id, w);
    canonicalWords.push(w);
  }

  // Bước 2: Xây dựng các tầng ưu tiên cho 3 nguồn: review (3), recent (4), context (1)
  // 2.1) Nguồn review
  const reviewTier1Raw = Object.entries(weekMissMap)
    .filter(([id, n]) => n > 0 && byId.has(id))
    .sort((a, b) => b[1] - a[1]);
  const reviewTier1 = shuffleTies(reviewTier1Raw, (x) => x[1], rng).map(([id]) => id);

  const reviewTier2 = fadingWordIds(srs, today, 30).filter((id) => byId.has(id));

  const reviewTier3Raw = (stats.mistypedWordIds ?? [])
    .filter((id) => byId.has(id))
    .map((id) => ({ id, wrong: srs[id]?.wrong ?? 0 }))
    .sort((a, b) => b.wrong - a.wrong);
  const reviewTier3 = shuffleTies(reviewTier3Raw, (x) => x.wrong, rng).map((x) => x.id);

  const reviewTier4 = shuffle(
    Object.entries(srs)
      .filter(([id, e]) => byId.has(id) && ((e.box > 0 && e.due <= today) || e.wrong > 0))
      .map(([id]) => id),
    rng
  );

  // 2.2) Nguồn recent
  const todayNum = dayNumber(today);
  const recentTier1Raw = Object.entries(srs)
    .filter(([id, e]) => byId.has(id) && Boolean(e.last) && todayNum - dayNumber(e.last!) <= 7)
    .sort((a, b) => (b[1].last ?? '').localeCompare(a[1].last ?? ''));
  const recentTier1 = shuffleTies(recentTier1Raw, (x) => x[1].last ?? '', rng).map(([id]) => id);

  const recentTier2 = [...(stats.completedWordIds ?? [])].reverse().filter((id) => byId.has(id));

  const recentTier3Raw = Object.entries(srs)
    .filter(([id, e]) => byId.has(id) && e.seen > 0)
    .sort((a, b) => (b[1].last ?? '').localeCompare(a[1].last ?? ''));
  const recentTier3 = shuffleTies(recentTier3Raw, (x) => x[1].last ?? '', rng).map(([id]) => id);

  // 2.3) Nguồn context
  const familiarIds = new Set<string>([
    ...Object.entries(srs)
      .filter(([id, e]) => byId.has(id) && e.box >= 2)
      .map(([id]) => id),
    ...(stats.completedWordIds ?? []).filter((id) => byId.has(id)),
  ]);
  const contextTier1 = shuffle(
    [...familiarIds].filter((id) => {
      const w = byId.get(id)!;
      return hasRealCollocation(w) || hasRealWordExample(w);
    }),
    rng
  );
  const contextTier2 = shuffle([...familiarIds], rng);

  // Kiểm tra đủ từ cá nhân (MIN_PERSONAL_WORDS = 4)
  const personalIds = new Set<string>([
    ...reviewTier1,
    ...reviewTier2,
    ...reviewTier3,
    ...reviewTier4,
    ...recentTier1,
    ...recentTier2,
    ...recentTier3,
    ...contextTier1,
    ...contextTier2,
  ]);
  const insufficientPersonalWords = personalIds.size < 4;

  // Chọn theo từng tầng, ưu tiên từ chưa xuất hiện ở recentRunWordIds trong cùng tầng
  const usedIds = new Set<string>();
  const usedNorms = new Set<string>();
  const picked: PickedVocab[] = [];

  const takeFromTiers = (
    tiers: readonly (readonly string[])[],
    limit: number,
    source: BossQuestionItem['source']
  ) => {
    let taken = 0;
    for (const tier of tiers) {
      if (taken >= limit) break;
      const fresh: VocabWord[] = [];
      const repeated: VocabWord[] = [];
      for (const id of tier) {
        if (usedIds.has(id)) continue;
        const w = byId.get(id);
        if (!w) continue;
        const norm = normalizeBossInput(w.word);
        if (usedNorms.has(norm)) continue;
        if (recentRunSet.has(id)) repeated.push(w);
        else fresh.push(w);
      }
      for (const w of [...fresh, ...repeated]) {
        if (taken >= limit) break;
        const norm = normalizeBossInput(w.word);
        if (usedIds.has(w.id) || usedNorms.has(norm)) continue;
        usedIds.add(w.id);
        usedNorms.add(norm);
        picked.push({ word: w, source });
        taken++;
      }
    }
  };

  // Chọn đúng tỷ lệ theo quy mô trận: ~37.5% review · ~50% recent · ~12.5% context
  const reviewTarget = count === 8 ? 3 : Math.max(3, Math.round(count * 0.375));
  const recentTarget = count === 8 ? 4 : Math.max(4, Math.round(count * 0.5));
  const contextTarget = Math.max(1, count - reviewTarget - recentTarget);
  takeFromTiers([reviewTier1, reviewTier2, reviewTier3, reviewTier4], reviewTarget, 'review');
  takeFromTiers([recentTier1, recentTier2, recentTier3], recentTarget, 'recent');
  takeFromTiers([contextTier1, contextTier2], contextTarget, 'context');

  // Bước 3: Bù từ khi chưa đủ 8 câu
  if (picked.length < count) {
    // (1) Mượn thêm từ recent nếu còn dư
    takeFromTiers([recentTier1, recentTier2, recentTier3], count - picked.length, 'recent');
  }
  if (picked.length < count) {
    // (2) Bù từ kho chuẩn (ưu tiên từ đơn band '0-3.0' có example thật)
    const remainingWords = canonicalWords.filter(
      (w) => !usedIds.has(w.id) && !usedNorms.has(normalizeBossInput(w.word))
    );
    const isSingle = (w: VocabWord) => /^[a-zA-Z-]+$/.test(w.word.trim());
    const sampleTierA = shuffle(
      remainingWords.filter((w) => isSingle(w) && w.band === '0-3.0' && hasRealWordExample(w)),
      rng
    ).map((w) => w.id);
    const sampleTierB = shuffle(
      remainingWords.filter((w) => isSingle(w) && w.band === '0-3.0'),
      rng
    ).map((w) => w.id);
    const sampleTierC = shuffle(
      remainingWords.filter((w) => isSingle(w)),
      rng
    ).map((w) => w.id);
    const sampleTierD = shuffle(remainingWords, rng).map((w) => w.id);
    takeFromTiers([sampleTierA, sampleTierB, sampleTierC, sampleTierD], count - picked.length, 'sample');
  }

  // Bước 4: Sắp xếp chặng & xen kẽ không lặp đáp án tức thì
  const phase3Slots = hasDuration ? Math.max(2, count - Math.ceil((count * 2) / 3)) : undefined;
  const ordered = arrangeBossDeck(picked.slice(0, count), rng, phase3Slots);

  const distractorCount = count >= 12 ? 3 : 2;
  const optionCount = distractorCount + 1;

  const pickDistractors = (
    target: VocabWord,
    nextWordNorm: string
  ): { words: string[]; meanings: string[] } => {
    const targetNorm = normalizeBossInput(target.word);
    const targetMeaningNorm = normalizeBossInput(meaningOf(target));
    const basePool = canonicalWords.filter(
      (w) =>
        w.id !== target.id &&
        normalizeBossInput(w.word) !== targetNorm &&
        normalizeBossInput(meaningOf(w)) !== targetMeaningNorm
    );
    const nonPrimed = basePool.filter((w) => normalizeBossInput(w.word) !== nextWordNorm);
    const usable = nonPrimed.length >= distractorCount ? nonPrimed : basePool;

    // Ưu tiên nhiễu cùng loại từ + cùng chủ đề để tăng độ thử thách thật
    const samePosAndTopic = usable.filter(
      (w) => w.partOfSpeech === target.partOfSpeech && w.topicId === target.topicId
    );
    const samePos = usable.filter(
      (w) => w.partOfSpeech === target.partOfSpeech && w.topicId !== target.topicId
    );
    const sameTopic = usable.filter(
      (w) => w.partOfSpeech !== target.partOfSpeech && w.topicId === target.topicId
    );
    const rest = usable.filter(
      (w) => w.partOfSpeech !== target.partOfSpeech && w.topicId !== target.topicId
    );

    const orderedCandidates = [
      ...shuffle(samePosAndTopic, rng),
      ...shuffle(samePos, rng),
      ...shuffle(sameTopic, rng),
      ...shuffle(rest, rng),
    ];

    const pickedWords: string[] = [];
    const pickedMeanings: string[] = [];
    const seenM = new Set<string>([targetMeaningNorm]);
    for (const c of orderedCandidates) {
      if (pickedWords.length >= distractorCount) break;
      const cm = meaningOf(c);
      const cmNorm = normalizeBossInput(cm);
      if (seenM.has(cmNorm)) continue;
      seenM.add(cmNorm);
      pickedWords.push(c.word);
      pickedMeanings.push(cm);
    }

    const fallbacks: [string, string][] = [
      ['shelter', 'nơi trú ẩn'],
      ['lantern', 'đèn lồng'],
      ['compass', 'la bàn'],
    ];
    for (let i = 0; pickedWords.length < distractorCount && i < fallbacks.length; i += 1) {
      pickedWords.push(fallbacks[i][0]);
      pickedMeanings.push(fallbacks[i][1]);
    }
    return { words: pickedWords, meanings: pickedMeanings };
  };

  const counts = { recent: 0, review: 0, context: 0, sample: 0 };
  const phaseCounters: [number, number, number] = [0, 0, 0];
  const phase0Len = Math.ceil(ordered.length / 3);
  let prevCorrectSlot = -1;

  const deck: BossQuestionItem[] = ordered.map(({ word, source }, idx) => {
    counts[source] += 1;
    const m = meaningOf(word);
    const nextWordNorm = idx + 1 < ordered.length ? normalizeBossInput(ordered[idx + 1].word.word) : '';

    // Tạo ngữ cảnh: với từ nguồn 'context', ưu tiên tạo chỗ trống từ collocation để gặp từ quen ở cấu trúc mới
    let sentence: string;
    let fullSentence: string;
    let blankForm: string | undefined;

    if (source === 'context' && hasRealCollocation(word)) {
      const escaped = word.word.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`\\b${escaped}(?:s|es|ed|d|ing)?\\b`, 'i');
      const match = re.exec(word.collocation!);
      const masked = word.collocation!.replace(re, '___');
      sentence = `Complete the phrase: "${masked}" (${m})`;
      fullSentence = word.collocation!;
      blankForm = match?.[0];
    } else {
      const masked = maskWordInSentence(word.word, word.example, m);
      sentence = masked.sentence;
      fullSentence = masked.fullSentence;
      blankForm = masked.blankForm;
    }

    const rawChunks =
      word.example && word.example.trim().split(/\s+/).length >= 3
        ? tokenizeSentenceChips(word.example)
        : undefined;
    const hasSentenceChips = Boolean(rawChunks && rawChunks.length >= 3);

    let kind: BossQuestionKind;
    let pairMatchData: BossPairMatchData | undefined;
    let groupSortData: BossGroupSortData | undefined;
    let oddOneOutData: BossOddOneOutData | undefined;
    let anagramLetters: string[] | undefined;

    if (!hasDuration) {
      kind = questionKindFor(ageGroup, idx, ordered.length, word.word, hasSentenceChips);
    } else {
      const phase = phaseOfIndex(idx, ordered.length);
      const phaseIdx = phaseCounters[phase];
      phaseCounters[phase] += 1;

      if (phase === 0) {
        if (phaseIdx === 2 || (phase0Len >= 10 && phaseIdx === 7)) {
          pairMatchData = buildVocabPairMatchData(word, canonicalWords, meaningOf, rng);
          kind = 'pair-match';
        } else if (phaseIdx % 3 === 1) {
          kind = 'listen-meaning';
        } else {
          kind = 'meaning-choice';
        }
      } else if (phase === 1) {
        const mod = phaseIdx % 4;
        if (mod === 1) {
          kind = hasSentenceChips ? 'sentence-chips' : 'context-choice';
        } else if (mod === 2) {
          groupSortData = buildVocabGroupSortData(word, canonicalWords, rng);
          kind = groupSortData ? 'group-sort' : 'context-choice';
        } else if (mod === 3) {
          oddOneOutData = buildVocabOddOneOutData(word, canonicalWords, rng);
          kind = oddOneOutData ? 'odd-one-out' : 'context-choice';
        } else {
          kind = 'context-choice';
        }
      } else {
        if (phaseIdx % 2 === 1 && isSimpleAlphaWord(word.word, 4, 9)) {
          anagramLetters = buildAnagramLetters(word.word, rng);
          kind = anagramLetters ? 'anagram' : 'context-typing';
        } else {
          kind = 'context-typing';
        }
      }
    }

    const choiceOrder = generateChoiceOrder(optionCount, prevCorrectSlot, rng);
    prevCorrectSlot = choiceOrder.indexOf(0);
    const dist = pickDistractors(word, nextWordNorm);

    return {
      wordId: word.id,
      word: word.word,
      meaning: m,
      ipa: word.ipa ?? '',
      kind,
      sentence,
      fullSentence,
      blankForm,
      acceptedAnswers: buildAcceptedAnswers(word.word, blankForm),
      distractors: dist.words,
      distractorMeanings: dist.meanings,
      sentenceChunks: kind === 'sentence-chips' ? rawChunks : undefined,
      sentenceVi: kind === 'sentence-chips' ? word.exampleVi || m : undefined,
      pairMatchData,
      groupSortData,
      oddOneOutData,
      anagramLetters,
      choiceOrder,
      source,
      pool: 'vocab',
    };
  });

  return { deck, counts, insufficientPersonalWords };
}

/**
 * Wrapper tương thích ngược 100% cho `buildBossDeck`:
 * - Hỗ trợ chữ ký cũ: `buildBossDeck(words, stats, ageGroup, weekKey, seed, meaningOf)`
 * - Hoặc truyền object `BuildBossDeckOptions` ở tham số thứ 4.
 */
export function buildBossDeck(
  words: readonly VocabWord[],
  stats: UserStats,
  ageGroup: BossAgeGroup,
  weekKeyOrOptions?: string | BuildBossDeckOptions,
  seed?: number,
  meaningOf?: (w: VocabWord) => string
): DeckBuildResult {
  if (weekKeyOrOptions && typeof weekKeyOrOptions === 'object') {
    return buildBossDeckWithOptions(words, stats, ageGroup, weekKeyOrOptions);
  }
  return buildBossDeckWithOptions(words, stats, ageGroup, {
    weekKey: weekKeyOrOptions,
    seed,
    meaningOf,
  });
}

export interface LeaderboardEntry {
  rank: number;
  name: string;
  score: number;
  isUser: boolean;
}

/** Bảng xếp hạng tuần (dữ liệu mẫu ổn định theo tuần + điểm xếp hạng thật của người chơi, đồng hạng khi bằng điểm) */
export function buildWeeklyLeaderboard(
  weekKey: string,
  tab: 'current' | 'previous',
  userBestRanked: number,
  userName = 'Bạn'
): LeaderboardEntry[] {
  const raw =
    tab === 'previous'
      ? [
          { name: 'An', score: 700, isUser: false },
          { name: 'Kai', score: 650, isUser: false },
          { name: 'Mây', score: 600, isUser: false },
        ]
      : [
          { name: 'Mây', score: 700, isUser: false },
          { name: 'Linh Chi', score: 650, isUser: false },
          { name: 'Kai', score: 600, isUser: false },
          { name: userName, score: userBestRanked, isUser: true },
        ];

  const sorted = [...raw].sort((a, b) => b.score - a.score || (a.isUser ? -1 : 1));
  return sorted.map((row) => ({
    ...row,
    rank: sorted.findIndex((z) => z.score === row.score) + 1,
  }));
}

export const COMMUNITY_TARGET = 1000;
export const COMMUNITY_BASE = 680;

export function getCommunityEnergy(history: readonly BossRun[], weekKey: string): {
  total: number;
  target: number;
  userContribution: number;
  pct: number;
} {
  const userContribution = history.filter((h) => h.done && h.weekKey === weekKey).length;
  const total = Math.min(COMMUNITY_TARGET, COMMUNITY_BASE + userContribution);
  return {
    total,
    target: COMMUNITY_TARGET,
    userContribution,
    pct: Math.min(100, Math.round((total / COMMUNITY_TARGET) * 100)),
  };
}
