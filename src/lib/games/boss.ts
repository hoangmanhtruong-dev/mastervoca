import type { LevelBand, UserStats, VocabWord } from '@/types/vocab';
import { buildOptions } from '@/lib/learning/questions';
import { buildCloze } from '@/lib/games/cloze';
import { pickBossReadings, type BossReadingItem } from '@/data/bossReadings';
import type { Rng } from '@/lib/core/rng';
import { seededRng, shuffle } from '@/lib/core/rng';

/** Đánh trùm cuối tuần: câu hỏi lấy từ những từ bạn sai nhiều nhất trong tuần; mỗi câu đúng gây sát thương. */
export const BOSS_HP = 1000;
export const HEARTS = 3;
export const HEAL_ON_MISS = 40;
export const MIN_WORDS = 4;

/** Sát thương theo chuỗi đúng (combo đã tính câu hiện tại): 100, 120, ... tối đa 180 */
export const damageFor = (combo: number): number => 80 + 20 * Math.min(Math.max(combo, 1), 5);

/**
 * Chọn các từ "mồi" của trùm: ưu tiên từ sai nhiều trong tuần này, rồi tới từ sai nhiều nhất mọi thời gian,
 * rồi từ trong sổ tay từ khó. Mỗi từ chỉ xuất hiện một lần.
 */
export function pickBossWords(stats: UserStats, words: readonly VocabWord[], weekKey: string, limit = 10): VocabWord[] {
  const byId = new Map(words.map((w) => [w.id, w]));
  const picked: VocabWord[] = [];
  const seen = new Set<string>();
  const push = (id: string) => {
    const w = byId.get(id);
    if (w && !seen.has(id) && picked.length < limit) {
      seen.add(id);
      picked.push(w);
    }
  };
  const week = Object.entries(stats.weeklyMisses?.[weekKey] ?? {}).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  week.forEach(([id]) => push(id));
  const overall = Object.entries(stats.srs ?? {})
    .filter(([, e]) => e.wrong > 0)
    .sort((a, b) => b[1].wrong - a[1].wrong || (a[0] < b[0] ? -1 : 1));
  overall.forEach(([id]) => push(id));
  stats.mistypedWordIds.forEach(push);
  return picked;
}

export type BossQType = 'meaning' | 'word';
export interface BossQuestion {
  type: BossQType;
  word: VocabWord;
  options: VocabWord[];
}

/** Bộ câu hỏi: quay vòng các từ mồi (từ khó nhất trước) và xen kẽ hai kiểu câu hỏi, tối đa `count` câu */
export function buildBossDeck(candidates: readonly VocabWord[], pool: readonly VocabWord[], count = 24, rng: Rng = Math.random): BossQuestion[] {
  if (candidates.length === 0) return [];
  const deck: BossQuestion[] = [];
  const total = Math.min(count, Math.max(candidates.length, candidates.length * 3));
  for (let i = 0; i < total; i++) {
    const word = candidates[i % candidates.length];
    const type: BossQType = (Math.floor(i / candidates.length) + i) % 2 === 0 ? 'meaning' : 'word';
    deck.push({ type, word, options: buildOptions(word, pool.length >= 4 ? pool : [...pool, ...candidates], 4, rng) });
  }
  // giữ từ khó nhất ở đầu mỗi lượt quay vòng nhưng đảo các lựa chọn
  return deck.map((q) => ({ ...q, options: shuffle(q.options, rng) }));
}

export interface BattleState {
  hp: number;
  hearts: number;
  combo: number;
  maxCombo: number;
  /** Tổng sát thương đã gây ra */
  damage: number;
  index: number;
  status: 'fighting' | 'won' | 'lost' | 'escaped';
}

export const initBattle = (): BattleState => ({ hp: BOSS_HP, hearts: HEARTS, combo: 0, maxCombo: 0, damage: 0, index: 0, status: 'fighting' });

/**
 * Áp dụng một câu trả lời. Đúng: trừ máu trùm theo combo. Sai: mất 1 tim, trùm hồi một ít máu, combo về 0.
 * Hết câu hỏi mà trùm còn máu thì trùm "bỏ trốn" (không thắng, vẫn được tính sát thương).
 */
export function answerBattle(s: BattleState, correct: boolean, totalQuestions: number): BattleState {
  if (s.status !== 'fighting') return s;
  const index = s.index + 1;
  let next: BattleState;
  if (correct) {
    const combo = s.combo + 1;
    const dmg = damageFor(combo);
    const hp = Math.max(0, s.hp - dmg);
    next = { ...s, hp, combo, maxCombo: Math.max(s.maxCombo, combo), damage: s.damage + Math.min(dmg, s.hp), index };
  } else {
    next = { ...s, hp: Math.min(BOSS_HP, s.hp + HEAL_ON_MISS), hearts: s.hearts - 1, combo: 0, index };
  }
  if (next.hp <= 0) next.status = 'won';
  else if (next.hearts <= 0) next.status = 'lost';
  else if (index >= totalQuestions) next.status = 'escaped';
  return next;
}

/**
 * Điểm xếp hạng của một trận: sát thương đã gây ra; nếu hạ được trùm thì cộng thêm thưởng theo số tim còn lại
 * và số câu hỏi còn dư (hạ nhanh, ít sai thì điểm cao). Tối đa khoảng 2.100 nên không bị hoà hàng loạt ở mức 1.000 máu.
 */
export function bossScore(s: BattleState, totalQuestions: number): number {
  if (s.status !== 'won') return s.damage;
  return s.damage + 200 * s.hearts + 20 * Math.max(0, totalQuestions - s.index);
}

export interface BossLook {
  name: string;
  /** Màu chủ đạo (độ màu 0-359) */
  hue: number;
  eyes: 1 | 2 | 3;
  horns: boolean;
  teeth: boolean;
}

const FIRST = ['Gobble', 'Typo', 'Mumble', 'Grammar', 'Spell', 'Vocab', 'Blunder', 'Slip', 'Muddle', 'Jumble', 'Fumble', 'Scribble'];
const LAST = ['Troll', 'Gremlin', 'Beast', 'Ogre', 'Phantom', 'Goblin', 'Wyrm', 'Specter', 'Blob', 'Titan', 'Imp', 'Hydra'];

/** Trùm của tuần: cố định theo khoá tuần nên mọi người cùng tuần gặp cùng một trùm */
export function bossFor(weekKey: string): BossLook {
  const rng = seededRng(`boss:${weekKey}`);
  const pick = <T,>(a: readonly T[]) => a[Math.floor(rng() * a.length)];
  return {
    name: `${pick(FIRST)} ${pick(LAST)}`,
    hue: Math.floor(rng() * 360),
    eyes: pick([1, 2, 3] as const),
    horns: rng() < 0.6,
    teeth: rng() < 0.7,
  };
}

/** Phần trăm máu trùm còn lại (0..100) */
export function bossHpPct(hp: number, max = BOSS_HP): number {
  if (max <= 0) return 0;
  const clamped = Math.max(0, Math.min(max, hp));
  return Math.round((clamped / max) * 100);
}

/** Trùm còn dưới 25% máu và chưa bị hạ */
export function isBossLowHp(hp: number, max = BOSS_HP): boolean {
  return hp > 0 && hp <= max * 0.25;
}

/** Số từ mồi chưa được trả lời đúng trong trận này */
export function weakWordsRemaining(
  candidates: readonly VocabWord[],
  learnedIds: ReadonlySet<string> | readonly string[]
): number {
  const set = learnedIds instanceof Set ? learnedIds : new Set(learnedIds);
  return candidates.filter((w) => !set.has(w.id)).length;
}

/** Tỉ lệ chính xác % (0..100) */
export function accuracyPct(correct: number, total: number): number {
  if (total <= 0) return 100;
  return Math.round((Math.max(0, correct) / total) * 100);
}

/** Mức hiển thị chuỗi trên Dynamic Island */
export function streakLevelFor(combo: number): 'none' | 'warm' | 'hot' | 'blaze' {
  if (combo < 2) return 'none';
  if (combo < 3) return 'warm';
  if (combo < 5) return 'hot';
  return 'blaze';
}

export interface BossSummary {
  hp: number;
  hpPct: number;
  damage: number;
  accuracy: number;
  streak: number;
  weakRemaining: number;
}

/** Tóm tắt các thông số bento của trận đánh trùm */
export function summarizeBossBattle(
  battle: BattleState,
  candidates: readonly VocabWord[],
  learnedIds: ReadonlySet<string> | readonly string[],
  correctCount: number,
  totalAnswered: number
): BossSummary {
  return {
    hp: battle.hp,
    hpPct: bossHpPct(battle.hp),
    damage: battle.damage,
    accuracy: accuracyPct(correctCount, totalAnswered),
    streak: battle.combo,
    weakRemaining: weakWordsRemaining(candidates, learnedIds),
  };
}

/* ============================================================================
 * PRO WEEKLY BOSS ENGINE (3 Phases · 5 Vocab Formats + Mini-Reading · 3 Skills)
 * ============================================================================ */

export type BossDifficulty = 'normal' | 'hard' | 'nightmare';
export type BossPhase = 1 | 2 | 3;
export type BossSkillId = 'fifty' | 'double' | 'freeze';
export type ProBossQType = 'meaning' | 'word' | 'cloze' | 'listen' | 'typing' | 'reading';

export interface DifficultySpec {
  id: BossDifficulty;
  hp: number;
  shieldHp: number;
  hearts: number;
  enrageSeconds: number;
  xpMult: number;
  scoreMult: number;
}

export const BOSS_DIFFICULTIES: Record<BossDifficulty, DifficultySpec> = {
  normal: { id: 'normal', hp: 1000, shieldHp: 220, hearts: 4, enrageSeconds: 16, xpMult: 1, scoreMult: 1 },
  hard: { id: 'hard', hp: 1400, shieldHp: 300, hearts: 3, enrageSeconds: 12, xpMult: 1.5, scoreMult: 1.35 },
  nightmare: { id: 'nightmare', hp: 1800, shieldHp: 380, hearts: 2, enrageSeconds: 9, xpMult: 2, scoreMult: 1.75 },
};

export function bossPhaseFor(hp: number, maxHp: number): BossPhase {
  if (maxHp <= 0) return 1;
  const ratio = hp / maxHp;
  if (ratio <= 0.25) return 3;
  if (ratio <= 0.6) return 2;
  return 1;
}

export interface SmartBossPool {
  words: VocabWord[];
  counts: { wrong: number; review: number; challenge: number };
}

/**
 * Chọn bộ từ thông minh từ 3 nguồn (luôn đủ từ đánh ngay kể cả khi chưa sai từ nào):
 * - 40% từ hay sai (weeklyMisses -> srs.wrong -> mistypedWordIds)
 * - 35% từ đến hạn ôn / đã học (SRS due -> completedWordIds)
 * - 25% từ thử thách mới cùng cấp độ (hoặc toàn kho nếu thiếu)
 */
export function pickSmartBossWords(
  stats: UserStats,
  allWords: readonly VocabWord[],
  weekKey: string,
  band: LevelBand,
  limit = 14,
  rng: Rng = Math.random
): SmartBossPool {
  const byId = new Map(allWords.map((w) => [w.id, w]));
  const picked: VocabWord[] = [];
  const seen = new Set<string>();
  const counts = { wrong: 0, review: 0, challenge: 0 };

  const push = (w: VocabWord | undefined, bucket: keyof typeof counts, cap: number): boolean => {
    if (!w || seen.has(w.id) || picked.length >= limit || counts[bucket] >= cap) return false;
    seen.add(w.id);
    picked.push(w);
    counts[bucket]++;
    return true;
  };

  const wrongCap = Math.max(2, Math.round(limit * 0.4));
  const reviewCap = Math.max(2, Math.round(limit * 0.35));

  // 1. Từ hay sai (40%)
  const wrongCandidates = pickBossWords(stats, allWords, weekKey, limit);
  for (const w of wrongCandidates) push(w, 'wrong', wrongCap);

  // 2. Từ ôn tập / đã học (35%)
  const srsDue = Object.entries(stats.srs ?? {})
    .filter(([, e]) => e.box > 0)
    .sort((a, b) => (a[1].due < b[1].due ? -1 : 1))
    .map(([id]) => byId.get(id));
  for (const w of srsDue) push(w, 'review', reviewCap);
  for (const id of shuffle(stats.completedWordIds, rng)) push(byId.get(id), 'review', reviewCap);

  // 3. Từ thử thách mới cùng cấp độ (25% + bù đủ limit)
  const sameBand = shuffle(
    allWords.filter((w) => w.band === band && !seen.has(w.id)),
    rng
  );
  for (const w of sameBand) push(w, 'challenge', limit);

  // Bù thêm từ toàn kho nếu band hiện tại quá nhỏ
  if (picked.length < limit) {
    for (const w of shuffle(allWords, rng)) push(w, 'challenge', limit);
  }

  return { words: picked, counts };
}

export interface ProBossQuestion {
  id: string;
  type: ProBossQType;
  /** Có mặt với 5 dạng từ vựng; undefined với dạng reading */
  word?: VocabWord;
  /** 4 lựa chọn cho meaning / word / cloze / listen */
  options?: VocabWord[];
  /** Câu ví dụ đã che từ (chỉ cho cloze) */
  clozePrompt?: string;
  /** Đọc hiểu phá ấn (chỉ cho reading) */
  reading?: BossReadingItem;
  /** Đòn phá giáp / chí mạng (typing, cloze, reading) */
  breaksShield: boolean;
}

const normText = (s: string) => s.toLowerCase().replace(/[-\s]+/g, ' ').trim();
export const isBossTypingCorrect = (input: string, word: string): boolean => normText(input) === normText(word);

function safeBossCloze(w: VocabWord): string | null {
  const c = buildCloze(w.word, w.example);
  if (!c) return null;
  if (c.token.toLowerCase() !== w.word.toLowerCase()) return null;
  const rest = `${c.before} ${c.after}`.toLowerCase();
  if (rest.includes(w.word.toLowerCase())) return null;
  return `${c.before}_____${c.after}`;
}

/**
 * Xây dựng bộ câu hỏi Pro Boss đa dạng 5 dạng từ vựng + vòng Đọc hiểu Phá ấn (Band ≥ 3.5).
 */
export function buildProBossDeck(
  candidates: readonly VocabWord[],
  pool: readonly VocabWord[],
  opts: { band: LevelBand; weekKey: string; includeReading?: boolean; count?: number; rng?: Rng }
): ProBossQuestion[] {
  const { band, weekKey, includeReading = band !== '0-3.0', count = 28, rng = Math.random } = opts;
  if (candidates.length === 0) return [];
  const fullPool = pool.length >= 4 ? pool : [...pool, ...candidates];
  const readings = includeReading ? pickBossReadings(band, weekKey, 2) : [];

  // Nhịp điệu dạng câu hỏi: mở đầu nhanh (meaning/word/listen), xen kẽ cloze & typing chí mạng
  const pattern: Exclude<ProBossQType, 'reading'>[] = ['meaning', 'word', 'listen', 'cloze', 'typing', 'meaning', 'cloze', 'word', 'typing', 'listen'];
  const deck: ProBossQuestion[] = [];
  let readingIdx = 0;

  for (let i = 0; i < count; i++) {
    // Chèn vòng Đọc hiểu Phá ấn ở mốc câu #6 (vào Phase 2) và câu #14 (cận Phase 3)
    if (includeReading && readingIdx < readings.length && (i === 5 || i === 13)) {
      const r = readings[readingIdx++];
      deck.push({
        id: `reading-${r.id}-${i}`,
        type: 'reading',
        reading: r,
        breaksShield: true,
      });
      continue;
    }

    const word = candidates[i % candidates.length];
    let type = pattern[i % pattern.length];
    let clozePrompt: string | undefined;

    if (type === 'cloze') {
      const cp = safeBossCloze(word);
      if (cp) clozePrompt = cp;
      else type = i % 2 === 0 ? 'meaning' : 'word';
    }

    if (type === 'typing') {
      deck.push({
        id: `typing-${word.id}-${i}`,
        type: 'typing',
        word,
        breaksShield: true,
      });
    } else {
      const options = shuffle(buildOptions(word, fullPool, 4, rng), rng);
      deck.push({
        id: `${type}-${word.id}-${i}`,
        type,
        word,
        options,
        clozePrompt,
        breaksShield: type === 'cloze',
      });
    }
  }

  return deck;
}

export interface ProBattleState {
  difficulty: BossDifficulty;
  maxHp: number;
  hp: number;
  maxShieldHp: number;
  shieldHp: number;
  shieldTriggered: boolean;
  phase: BossPhase;
  hearts: number;
  maxHearts: number;
  combo: number;
  maxCombo: number;
  damage: number;
  index: number;
  skills: Record<BossSkillId, boolean>;
  doubleActive: boolean;
  freezeActive: boolean;
  critsLanded: number;
  readingSolved: number;
  shieldBrokenCount: number;
  status: 'fighting' | 'won' | 'lost' | 'escaped';
}

export function initProBattle(difficulty: BossDifficulty = 'normal'): ProBattleState {
  const spec = BOSS_DIFFICULTIES[difficulty];
  return {
    difficulty,
    maxHp: spec.hp,
    hp: spec.hp,
    maxShieldHp: spec.shieldHp,
    shieldHp: 0,
    shieldTriggered: false,
    phase: 1,
    hearts: spec.hearts,
    maxHearts: spec.hearts,
    combo: 0,
    maxCombo: 0,
    damage: 0,
    index: 0,
    skills: { fifty: true, double: true, freeze: true },
    doubleActive: false,
    freezeActive: false,
    critsLanded: 0,
    readingSolved: 0,
    shieldBrokenCount: 0,
    status: 'fighting',
  };
}

export interface ProAnswerOutcome {
  state: ProBattleState;
  dealtHp: number;
  dealtShield: number;
  isCrit: boolean;
  shieldJustActivated: boolean;
  shieldJustBroken: boolean;
  phaseChanged: boolean;
}

/** Kích hoạt 1 trong 3 kỹ năng chiến thuật (mỗi trận dùng 1 lần) */
export function activateBossSkill(s: ProBattleState, skill: BossSkillId): ProBattleState {
  if (s.status !== 'fighting' || !s.skills[skill]) return s;
  return {
    ...s,
    skills: { ...s.skills, [skill]: false },
    doubleActive: skill === 'double' ? true : s.doubleActive,
    freezeActive: skill === 'freeze' ? true : s.freezeActive,
  };
}

/** Áp dụng kết quả 1 câu hỏi trong trận Pro Boss (hỗ trợ Khiên Phase 2, Chí mạng, Đọc hiểu Phá ấn, Kỹ năng) */
export function answerProBattle(
  s: ProBattleState,
  correct: boolean,
  qType: ProBossQType,
  totalQuestions: number
): ProAnswerOutcome {
  if (s.status !== 'fighting') {
    return { state: s, dealtHp: 0, dealtShield: 0, isCrit: false, shieldJustActivated: false, shieldJustBroken: false, phaseChanged: false };
  }

  const index = s.index + 1;
  let hp = s.hp;
  let shieldHp = s.shieldHp;
  let shieldTriggered = s.shieldTriggered;
  let hearts = s.hearts;
  let combo = s.combo;
  let maxCombo = s.maxCombo;
  let damage = s.damage;
  let critsLanded = s.critsLanded;
  let readingSolved = s.readingSolved;
  let shieldBrokenCount = s.shieldBrokenCount;

  let dealtHp = 0;
  let dealtShield = 0;
  let isCrit = false;
  let shieldJustActivated = false;
  let shieldJustBroken = false;

  if (correct) {
    combo += 1;
    maxCombo = Math.max(maxCombo, combo);
    let raw = qType === 'reading' ? 280 : damageFor(combo);
    if (qType === 'typing') {
      raw = Math.round(raw * 1.6);
      isCrit = true;
    } else if (qType === 'cloze') {
      raw = Math.round(raw * 1.25);
    } else if (qType === 'reading') {
      isCrit = true;
      readingSolved += 1;
    }
    if (s.doubleActive) {
      raw = Math.round(raw * 2);
      isCrit = true;
    }
    if (isCrit) critsLanded += 1;

    // Xử lý Khiên Phase 2: câu phá giáp (typing / cloze / reading) hoặc đang Đóng băng xuyên/phá giáp mạnh!
    if (shieldHp > 0 && !s.freezeActive) {
      const shieldMult = qType === 'reading' ? 2.5 : qType === 'typing' ? 2.0 : qType === 'cloze' ? 1.5 : 0.7;
      const effectiveShieldHit = Math.round(raw * shieldMult);
      if (effectiveShieldHit >= shieldHp) {
        dealtShield = shieldHp;
        shieldHp = 0;
        shieldJustBroken = true;
        shieldBrokenCount += 1;
        // Sát thương dư tràn thẳng vào HP trùm
        const overflow = Math.max(40, Math.round((effectiveShieldHit - dealtShield) / shieldMult));
        dealtHp = Math.min(hp, overflow);
        hp = Math.max(0, hp - dealtHp);
      } else {
        dealtShield = effectiveShieldHit;
        shieldHp -= effectiveShieldHit;
        dealtHp = Math.min(hp, Math.round(raw * 0.25));
        hp = Math.max(0, hp - dealtHp);
      }
    } else {
      dealtHp = Math.min(hp, raw);
      hp = Math.max(0, hp - dealtHp);
    }
    damage += dealtHp + dealtShield;
  } else {
    hearts -= 1;
    combo = 0;
    hp = Math.min(s.maxHp, hp + HEAL_ON_MISS);
  }

  const nextPhase = bossPhaseFor(hp, s.maxHp);
  const phaseChanged = nextPhase !== s.phase;
  // Khi lần đầu bước vào Phase 2 (HP ≤ 60% và > 0), Trùm kích hoạt Khiên cổ ngữ!
  if (!shieldTriggered && hp > 0 && nextPhase >= 2) {
    shieldTriggered = true;
    shieldHp = s.maxShieldHp;
    shieldJustActivated = true;
  }

  let status: ProBattleState['status'] = 'fighting';
  if (hp <= 0) status = 'won';
  else if (hearts <= 0) status = 'lost';
  else if (index >= totalQuestions) status = 'escaped';

  const state: ProBattleState = {
    ...s,
    hp,
    shieldHp,
    shieldTriggered,
    phase: nextPhase,
    hearts,
    combo,
    maxCombo,
    damage,
    index,
    doubleActive: false,
    freezeActive: false,
    critsLanded,
    readingSolved,
    shieldBrokenCount,
    status,
  };

  return { state, dealtHp, dealtShield, isCrit, shieldJustActivated, shieldJustBroken, phaseChanged };
}

/** Hết giờ ở Phase 3 Nộ khí: Trùm phản đòn mất 1 tim, hồi máu, reset combo */
export function applyBossEnrageTimeout(s: ProBattleState, totalQuestions: number): ProBattleState {
  if (s.status !== 'fighting') return s;
  const hearts = s.hearts - 1;
  const hp = Math.min(s.maxHp, s.hp + HEAL_ON_MISS);
  const index = s.index + 1;
  const status: ProBattleState['status'] = hearts <= 0 ? 'lost' : index >= totalQuestions ? 'escaped' : 'fighting';
  return {
    ...s,
    hp,
    hearts,
    combo: 0,
    index,
    doubleActive: false,
    freezeActive: false,
    status,
  };
}

export function proBossScore(s: ProBattleState, totalQuestions: number): number {
  const mult = BOSS_DIFFICULTIES[s.difficulty].scoreMult;
  const base =
    s.status === 'won'
      ? s.damage + 200 * s.hearts + 20 * Math.max(0, totalQuestions - s.index) + s.readingSolved * 120
      : s.damage;
  return Math.round(base * mult);
}

