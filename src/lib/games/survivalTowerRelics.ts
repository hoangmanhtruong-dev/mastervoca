export type TowerRelicId =
  | 'hourglass'
  | 'crystal-heart'
  | 'aegis-regen'
  | 'combo-flame'
  | 'thunder-cell'
  | 'score-crown'
  | 'scholar-lens'
  | 'lucky-clover';

export type TowerRelicRarity = 'common' | 'rare' | 'epic';

export interface TowerRelicDef {
  id: TowerRelicId;
  name: string;
  icon: string;
  rarity: TowerRelicRarity;
  shortDesc: string;
  desc: string;
}

export const TOWER_RELICS: readonly TowerRelicDef[] = [
  {
    id: 'hourglass',
    name: 'Đồng Hồ Cát Cổ',
    icon: '⏳',
    rarity: 'common',
    shortDesc: '+20% thời gian mỗi tầng',
    desc: 'Làm chậm tốc độ rơi thiên thạch, tăng thêm 20% thời gian suy nghĩ cho mọi tầng.',
  },
  {
    id: 'crystal-heart',
    name: 'Trái Tim Pha Lê',
    icon: '💖',
    rarity: 'rare',
    shortDesc: '+1 Tim tối đa & hồi 1 Tim',
    desc: 'Mở rộng giới hạn sinh lực thêm 1 Tim và hồi ngay 1 Tim khi thu thập.',
  },
  {
    id: 'aegis-regen',
    name: 'Khiên Tái Tạo',
    icon: '🛡️',
    rarity: 'epic',
    shortDesc: 'Tự tạo Khiên mỗi 5 tầng',
    desc: 'Mỗi khi vượt qua 5 tầng, tháp canh tự kích hoạt 1 lớp Khiên Aegis miễn phí.',
  },
  {
    id: 'combo-flame',
    name: 'Ngọn Lửa Combo',
    icon: '🔥',
    rarity: 'rare',
    shortDesc: 'Mốc nhân điểm sớm (x2 tại 2, x3 tại 4)',
    desc: 'Giảm mốc chuỗi Combo cần thiết để đạt x2 điểm (2 câu) và x3 điểm (4 câu).',
  },
  {
    id: 'thunder-cell',
    name: 'Pin Sấm Sét',
    icon: '⚡',
    rarity: 'common',
    shortDesc: '+50% nạp Năng lượng kỹ năng',
    desc: 'Mỗi câu trả lời đúng sạc thêm 50% Năng lượng để tung kỹ năng chủ động nhanh hơn.',
  },
  {
    id: 'score-crown',
    name: 'Vương Miện Điểm Số',
    icon: '👑',
    rarity: 'rare',
    shortDesc: '+35% tổng điểm mỗi câu đúng',
    desc: 'Tăng 35% điểm thưởng cơ bản và điểm tốc độ trong suốt lượt leo tháp.',
  },
  {
    id: 'scholar-lens',
    name: 'Kính Học Giả',
    icon: '🔍',
    rarity: 'common',
    shortDesc: 'Miễn phí 1 Gợi ý mỗi tầng',
    desc: 'Cho phép dùng kỹ năng Soi Gợi Ý miễn phí 1 lần ở mỗi tầng mà không tốn Năng lượng.',
  },
  {
    id: 'lucky-clover',
    name: 'Cỏ Bốn Lá May Mắn',
    icon: '🍀',
    rarity: 'epic',
    shortDesc: '25% cơ hội né mất Tim khi sai',
    desc: 'Mỗi khi trả lời sai hoặc hết giờ, có 25% cơ hội lá bùa tự động đỡ đòn thay cho Tim.',
  },
] as const;

export const TOWER_RELIC_BY_ID: Record<TowerRelicId, TowerRelicDef> = Object.fromEntries(
  TOWER_RELICS.map((r) => [r.id, r])
) as Record<TowerRelicId, TowerRelicDef>;

export interface TowerRelicModifiers {
  durationMult: number;
  bonusMaxHearts: number;
  autoShieldEveryFloors: number;
  comboTier2At: number;
  comboTier3At: number;
  energyGainMult: number;
  scoreMult: number;
  freeHintPerFloor: boolean;
  dodgeChance: number;
}

export function computeRelicModifiers(ownedIds: readonly TowerRelicId[]): TowerRelicModifiers {
  const owned = new Set<TowerRelicId>(ownedIds);
  return {
    durationMult: owned.has('hourglass') ? 1.2 : 1,
    bonusMaxHearts: owned.has('crystal-heart') ? 1 : 0,
    autoShieldEveryFloors: owned.has('aegis-regen') ? 5 : 0,
    comboTier2At: owned.has('combo-flame') ? 2 : 3,
    comboTier3At: owned.has('combo-flame') ? 4 : 6,
    energyGainMult: owned.has('thunder-cell') ? 1.5 : 1,
    scoreMult: owned.has('score-crown') ? 1.35 : 1,
    freeHintPerFloor: owned.has('scholar-lens'),
    dodgeChance: owned.has('lucky-clover') ? 0.25 : 0,
  };
}

export function draftRelics(
  ownedIds: readonly TowerRelicId[],
  count = 3,
  rng: () => number = Math.random
): TowerRelicDef[] {
  const safeCount = Math.max(0, Math.floor(count));
  if (safeCount === 0) return [];

  const owned = new Set<TowerRelicId>(ownedIds);
  const available = TOWER_RELICS.filter((r) => !owned.has(r.id));
  if (available.length <= safeCount) {
    // Still shuffle for variety when caller expects randomized order
    const copy = [...available];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  const pool = [...available];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, safeCount);
}

export type TowerSkillId = 'freeze' | 'shield' | 'lightning' | 'hint';

export interface TowerSkillDef {
  id: TowerSkillId;
  name: string;
  icon: string;
  cost: number;
  hotkey: string;
  shortDesc: string;
  desc: string;
}

export const TOWER_SKILLS: readonly TowerSkillDef[] = [
  {
    id: 'freeze',
    name: 'Đóng Băng',
    icon: '❄️',
    cost: 40,
    hotkey: '1',
    shortDesc: 'Dừng đồng hồ 6 giây',
    desc: 'Đóng băng thiên thạch đang rơi và tạm dừng bộ đếm thời gian trong 6 giây.',
  },
  {
    id: 'shield',
    name: 'Khiên Aegis',
    icon: '🛡️',
    cost: 50,
    hotkey: '2',
    shortDesc: 'Chặn 1 lần mất Tim',
    desc: 'Dựng vòm khiên năng lượng quanh tháp để đỡ hoàn toàn 1 lần trả lời sai hoặc hết giờ.',
  },
  {
    id: 'lightning',
    name: 'Sét Phá Tầng',
    icon: '⚡',
    cost: 75,
    hotkey: '3',
    shortDesc: 'Phá ngay 1 câu / 1 khiên Boss',
    desc: 'Triệu hồi tia sét xuyên tháp, giải ngay câu hỏi hiện tại hoặc đập vỡ 1 lớp khiên Boss.',
  },
  {
    id: 'hint',
    name: 'Soi Gợi Ý',
    icon: '💡',
    cost: 25,
    hotkey: '4',
    shortDesc: 'Hé lộ gợi ý / loại đáp án sai',
    desc: 'Hé lộ chữ cái đầu hoặc loại bỏ 1 phương án nhiễu cho câu hỏi hiện tại.',
  },
] as const;

export const TOWER_SKILL_BY_ID: Record<TowerSkillId, TowerSkillDef> = Object.fromEntries(
  TOWER_SKILLS.map((s) => [s.id, s])
) as Record<TowerSkillId, TowerSkillDef>;

export interface SkillCastContext {
  freezeActive?: boolean;
  shieldActive?: boolean;
  hintUsed?: boolean;
  freeHintAvailable?: boolean;
  isBossFloor?: boolean;
  locked?: boolean;
}

export function getEffectiveSkillCost(skillId: TowerSkillId, ctx: SkillCastContext = {}): number {
  if (skillId === 'hint' && ctx.freeHintAvailable) return 0;
  return TOWER_SKILL_BY_ID[skillId].cost;
}

export function canCastSkill(
  skillId: TowerSkillId,
  energy: number,
  ctx: SkillCastContext = {}
): boolean {
  if (ctx.locked) return false;
  if (skillId === 'freeze' && ctx.freezeActive) return false;
  if (skillId === 'shield' && ctx.shieldActive) return false;
  if (skillId === 'hint' && ctx.hintUsed) return false;

  const cost = getEffectiveSkillCost(skillId, ctx);
  return Number.isFinite(energy) && energy >= cost;
}
