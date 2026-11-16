import type { UserStats, VocabWord } from '@/types/vocab';
import { buildOptions } from '@/lib/questions';
import type { Rng } from '@/lib/rng';
import { seededRng, shuffle } from '@/lib/rng';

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

