import { DayHistory, Topic, UserStats, VocabWord } from '@/types/vocab';
import { addDays, dayNumber, isoWeekKey, localDateString } from '@/lib/core/dates';
import { applyBossSrsGrade, type BossRecallGrade, LAPSE_ELAPSED_DAYS, memorySnapshot, SRS_DAYS } from '@/lib/learning/memory';
import { sanitizeGoal, type LearningGoal } from '@/lib/learning/roadmap';
import { activeCustomKey, activeStatsKey } from '@/lib/core/profiles';
import { sanitizeReminder } from '@/lib/core/reminders';
import { FREE_MAX_SHIELDS, PRO_MAX_SHIELDS, PRO_MONTHLY_SHIELDS, SHIELD_COST_XP } from '@/config/pricing';
import { EntitlementService } from '@/services/entitlementService';
import { BOOST_HOUR_MS, BOOST_MAX_MS, isEquippable, isPermanent, priceOf, shopItem, type EquipCategory } from '@/config/shop';
import { emitAppNotice } from '@/lib/core/appEvents';

const notifyStorageError = () => {
  emitAppNotice({
    id: 'storage-error',
    kind: 'bad',
    sticky: true,
    message: 'Bộ nhớ trình duyệt gặp lỗi hoặc đã đầy — hãy sao lưu dữ liệu trong Cài đặt.',
  });
};

// Khoá lưu theo hồ sơ đang dùng (hồ sơ chính giữ khoá cũ): xem src/lib/profiles.ts

export const DAILY_GOAL = 20;
export const DAILY_BONUS_XP = 50;
const HISTORY_KEEP_DAYS = 90;
const WEEKS_KEEP = 8;

const emptyDay = (): DayHistory => ({ words: 0, keys: 0, correct: 0, xp: 0, ms: 0 });

const isStringArray = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((x) => typeof x === 'string');

const getDefaultStats = (): UserStats => ({
  xp: 0,
  streak: 1,
  lastActiveDate: typeof window !== 'undefined' ? localDateString() : '2026-01-01',
  completedWordIds: [],
  mistypedWordIds: [],
  highestCombo: 0,
  soundEnabled: true,
  transitionSpeed: 2,
  graphicsMode: '3d',
  srs: {},
  daily: { date: typeof window !== 'undefined' ? localDateString() : '2026-01-01', kills: 0, goal: DAILY_GOAL, claimed: false },
  history: {},
  bestEndless: 0,
  weeklyMisses: {},
  boss: {},
  adventure: {},
  kids: {},
});

// Bổ sung trường còn thiếu + xoay nhiệm vụ ngày + dọn lịch sử cũ
const normalize = (stats: UserStats, today: string): boolean => {
  let changed = false;
  if (!stats.srs) { stats.srs = {}; changed = true; }
  if (!stats.history) { stats.history = {}; changed = true; }
  if (typeof stats.bestEndless !== 'number') { stats.bestEndless = 0; changed = true; }
  if (!stats.weeklyMisses) { stats.weeklyMisses = {}; changed = true; }
  if (!stats.boss) { stats.boss = {}; changed = true; }
  if (!stats.adventure) { stats.adventure = {}; changed = true; }
  if (!stats.kids) { stats.kids = {}; changed = true; }
  for (const bucket of [stats.weeklyMisses, stats.boss] as Record<string, unknown>[]) {
    const keys = Object.keys(bucket).sort();
    for (const k of keys.slice(0, Math.max(0, keys.length - WEEKS_KEEP))) {
      delete bucket[k];
      changed = true;
    }
  }
  if (!stats.daily || stats.daily.date !== today) {
    stats.daily = { date: today, kills: 0, goal: stats.dailyGoal ?? DAILY_GOAL, claimed: false };
    changed = true;
  }
  const cutoff = dayNumber(today) - HISTORY_KEEP_DAYS;
  for (const day of Object.keys(stats.history)) {
    if (dayNumber(day) < cutoff) {
      delete stats.history[day];
      changed = true;
    }
  }
  return changed;
};

export class StorageService {
  public static getDefaultStats(): UserStats {
    return getDefaultStats();
  }

  // XP thưởng khi hoàn thành 1 từ - nguồn duy nhất cho cả UI lẫn lưu trữ
  public static getWordXp(combo: number): number {
    return 15 + Math.min(20, Math.max(0, combo) * 2);
  }

  public static getStats(): UserStats {
    if (typeof window === 'undefined') return getDefaultStats();

    try {
      const raw = localStorage.getItem(activeStatsKey());
      if (!raw) {
        const initial = getDefaultStats();
        this.saveStats(initial);
        return initial;
      }
      const parsed: UserStats = { ...getDefaultStats(), ...JSON.parse(raw) };
      // Kiểm tra streak theo ngày địa phương
      const today = localDateString();
      if (parsed.lastActiveDate !== today) {
        const diffDays = dayNumber(today) - dayNumber(parsed.lastActiveDate);

        if (diffDays === 1) {
          parsed.streak += 1;
        } else if (diffDays >= 2 && diffDays - 1 <= (parsed.shields ?? 0)) {
          // Lỡ ngày nào thì mỗi ngày dùng một khiên: chuỗi được giữ
          const used = diffDays - 1;
          parsed.shields = (parsed.shields ?? 0) - used;
          parsed.shieldUsed = { date: today, n: used };
          parsed.streak += 1;
        } else if (diffDays !== 0) {
          parsed.streak = 1; // reset nếu nghỉ quá 1 ngày (hoặc dữ liệu ngày không hợp lệ)
        }
        parsed.lastActiveDate = today;
        this.saveStats(parsed);
      }
      if (normalize(parsed, today)) this.saveStats(parsed);
      return parsed;
    } catch (e) {
      console.error('Failed to load user stats from LocalStorage', e);
      notifyStorageError();
      return getDefaultStats();
    }
  }

  /** `touch: false` khi lưu dữ liệu vừa kéo từ đám mây (giữ nguyên dấu thời gian) */
  public static saveStats(stats: UserStats, opts: { touch?: boolean } = {}): void {
    if (typeof window === 'undefined') return;
    if (opts.touch !== false) stats.updatedAt = Date.now();
    // Chụp số từ đang nhớ của hôm nay (chỉ khi hôm nay đã có hoạt động), để báo cáo tuần so sánh được
    const todayEntry = stats.history?.[localDateString()];
    if (todayEntry && stats.srs) todayEntry.remembered = memorySnapshot(stats.srs, localDateString()).remembered;
    try {
      localStorage.setItem(activeStatsKey(), JSON.stringify(stats));
    } catch (e) {
      console.error('Failed to save stats to LocalStorage', e);
      notifyStorageError();
    }
  }

  /** XP khả dụng để tiêu = tổng XP kiếm được trừ XP đã tiêu. Tổng XP (và cấp độ) không bao giờ giảm vì mua đồ */
  public static spendable(stats: UserStats): number {
    return Math.max(0, stats.xp - (stats.spent ?? 0));
  }

  /** Có đang trong thời gian x2 XP không */
  public static boostActive(stats: UserStats, now: number = Date.now()): boolean {
    return (stats.xpBoostUntil ?? 0) > now;
  }

  /**
   * Mua một vật phẩm bằng XP khả dụng (giá sau giảm). Đồ trang trí mua một lần; vé đóng băng chuỗi tăng số khiên
   * (theo giới hạn của gói); x2 XP cộng thêm 1 giờ (tối đa 3 giờ). Null nếu không mua được.
   */
  public static buyItem(id: string, pro: boolean = EntitlementService.isPro(), now: number = Date.now()): UserStats | null {
    const item = shopItem(id);
    if (!item || item.soon || item.price <= 0) return null;
    if (item.power === 'freeze') return this.buyShield(pro);
    const stats = this.getStats();
    const price = priceOf(item);
    if (this.spendable(stats) < price) return null;
    if (item.power === 'boost') {
      const left = Math.max(0, (stats.xpBoostUntil ?? 0) - now);
      if (left + BOOST_HOUR_MS > BOOST_MAX_MS) return null;
      stats.xpBoostUntil = now + left + BOOST_HOUR_MS;
    } else if (isPermanent(item)) {
      if ((stats.owned ?? []).includes(id)) return null;
      stats.owned = [...(stats.owned ?? []), id];
    } else {
      return null;
    }
    stats.spent = (stats.spent ?? 0) + price;
    this.saveStats(stats);
    return stats;
  }

  /** Dùng một vật phẩm trang trí đã sở hữu hoặc có sẵn (màu nhấn, khung, danh hiệu, nền thẻ, hình nền, nhạc). Ảnh đại diện nằm trong hồ sơ nên xử lý riêng */
  public static equipItem(id: string): UserStats | null {
    const item = shopItem(id);
    const stats = this.getStats();
    if (!item || !isEquippable(item.category)) return null;
    if (item.price > 0 && !(stats.owned ?? []).includes(id)) return null;
    stats.equipped = { ...(stats.equipped ?? {}), [item.category]: id };
    this.saveStats(stats);
    return stats;
  }

  /** Gỡ vật phẩm đang dùng của một loại (khung, danh hiệu, hình nền, nhạc về mặc định) */
  public static unequipCategory(category: EquipCategory): UserStats {
    const stats = this.getStats();
    const eq = { ...(stats.equipped ?? {}) };
    delete eq[category];
    stats.equipped = eq;
    this.saveStats(stats);
    return stats;
  }

  /** Ghi nhận một lượt chơi (để trò hay chơi lên ô lớn) */
  public static recordGamePlay(gameId: string): UserStats {
    const stats = this.getStats();
    const plays = { ...(stats.gamePlays ?? {}) };
    plays[gameId] = Math.min(100000, (plays[gameId] ?? 0) + 1);
    stats.gamePlays = plays;
    this.saveStats(stats);
    return stats;
  }

  /** Số khiên tối đa được giữ theo gói */
  public static maxShields(pro: boolean): number {
    return pro ? PRO_MAX_SHIELDS : FREE_MAX_SHIELDS;
  }

  /** Mua một khiên giữ chuỗi bằng XP. Trả về null nếu không đủ XP hoặc đã đạt số khiên tối đa */
  public static buyShield(pro: boolean = EntitlementService.isPro()): UserStats | null {
    const stats = this.getStats();
    if ((stats.shields ?? 0) >= this.maxShields(pro) || this.spendable(stats) < SHIELD_COST_XP) return null;
    stats.spent = (stats.spent ?? 0) + SHIELD_COST_XP;
    stats.shields = (stats.shields ?? 0) + 1;
    this.saveStats(stats);
    return stats;
  }

  /** Gói Pro: mỗi tháng tặng 2 khiên (không vượt số tối đa). Gọi khi mở app */
  public static grantMonthlyShields(pro: boolean = EntitlementService.isPro()): UserStats {
    const stats = this.getStats();
    const month = localDateString().slice(0, 7);
    if (!pro || stats.shieldMonth === month) return stats;
    stats.shieldMonth = month;
    stats.shields = Math.min(PRO_MAX_SHIELDS, (stats.shields ?? 0) + PRO_MONTHLY_SHIELDS);
    this.saveStats(stats);
    return stats;
  }

  public static addXP(amount: number): UserStats {
    const stats = this.getStats();
    stats.xp += amount;
    this.saveStats(stats);
    return stats;
  }

  /**
   * Ghi nhận một từ làm đúng. `countDaily: false` cho các hoạt động không tính vào trần/nhiệm vụ ngày của gói Free
   * (Wordle theo ngày, tưới cây ở Vườn từ vựng): vẫn cộng XP và cập nhật hộp ôn tập.
   */
  public static recordWordSuccess(wordId: string, combo: number, opts: { countDaily?: boolean } = {}): UserStats {
    const stats = this.getStats();
    const today = localDateString();
    if (!stats.completedWordIds.includes(wordId)) {
      stats.completedWordIds.push(wordId);
    }
    if (combo > stats.highestCombo) {
      stats.highestCombo = combo;
    }
    let gained = this.getWordXp(combo);
    // Bổ trợ x2 XP: nhân đôi XP của từ; phần thưởng thêm được ghi riêng để không tính vào giải đấu
    if (this.boostActive(stats)) {
      stats.boostXp = (stats.boostXp ?? 0) + gained;
      gained *= 2;
    }

    // Ôn tập ngắt quãng: chỉ lên hộp khi từ mới học hoặc đã đến hạn
    const srs = stats.srs!;
    const entry = srs[wordId] ?? { box: 0, due: today, wrong: 0, seen: 0 };
    if (entry.box === 0 || entry.due <= today) {
      entry.box = Math.min(5, entry.box + 1);
      entry.due = addDays(today, SRS_DAYS[entry.box - 1]);
    }
    entry.seen += 1;
    entry.last = today;
    entry.u = Date.now();
    srs[wordId] = entry;

    // Nhiệm vụ ngày
    const daily = stats.daily!;
    if (opts.countDaily !== false) {
      daily.kills += 1;
      if (daily.kills >= daily.goal && !daily.claimed) {
        daily.claimed = true;
        gained += DAILY_BONUS_XP;
      }
    }
    stats.xp += gained;
    // Báo cho giao diện biết để chạy hiệu ứng "+N XP" bay lên (không ảnh hưởng dữ liệu)
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('mastervoca:xp', { detail: { amount: gained, combo } }));

    const day = (stats.history![today] ??= emptyDay());
    day.words += 1;
    day.xp += gained;
    this.saveStats(stats);
    return stats;
  }

  public static recordWordError(wordId: string): UserStats {
    const stats = this.getStats();
    if (!stats.mistypedWordIds.includes(wordId)) {
      stats.mistypedWordIds.push(wordId);
    }
    const entry = stats.srs![wordId] ?? { box: 0, due: localDateString(), wrong: 0, seen: 0 };
    entry.box = 1;
    entry.due = localDateString(); // sai => ôn lại ngay hôm nay
    entry.wrong += 1;
    entry.last = addDays(localDateString(), -LAPSE_ELAPSED_DAYS); // sai: độ nhớ rơi vào vùng sắp quên
    entry.u = Date.now();
    stats.srs![wordId] = entry;
    // Thống kê từ sai theo tuần: nguồn câu hỏi của Trùm cuối tuần
    const wk = isoWeekKey(localDateString());
    const bucket = (stats.weeklyMisses![wk] ??= {});
    bucket[wordId] = (bucket[wordId] ?? 0) + 1;
    this.saveStats(stats);
    return stats;
  }

  /** Ghi nhận phiên chơi để thống kê độ chính xác / tốc độ gõ */
  public static recordSession(session: { keys: number; correct: number; ms: number }): UserStats {
    const stats = this.getStats();
    const day = (stats.history![localDateString()] ??= emptyDay());
    day.keys += session.keys;
    day.correct += session.correct;
    day.ms += session.ms;
    this.saveStats(stats);
    return stats;
  }

  /** Cập nhật kỷ lục Sinh tồn vô tận; trả về true nếu phá kỷ lục */
  public static submitEndlessScore(score: number): boolean {
    const stats = this.getStats();
    if (score > (stats.bestEndless ?? 0)) {
      stats.bestEndless = score;
      this.saveStats(stats);
      return true;
    }
    return false;
  }

  /** Đặt (hoặc xoá bằng null) mục tiêu học */
  public static setGoal(goal: LearningGoal | null): UserStats {
    const stats = this.getStats();
    if (goal) stats.goal = goal;
    else delete stats.goal;
    this.saveStats(stats);
    return stats;
  }

  /** Số phiên "Ôn 3 phút" đã làm hôm nay */
  public static getRescueToday(stats: UserStats): number {
    return stats.rescue && stats.rescue.date === localDateString() ? stats.rescue.n : 0;
  }

  /** Ghi nhận bắt đầu một phiên "Ôn 3 phút" (để giới hạn gói Free) */
  public static recordRescueStart(): UserStats {
    const stats = this.getStats();
    const today = localDateString();
    stats.rescue = { date: today, n: (stats.rescue?.date === today ? stats.rescue.n : 0) + 1 };
    this.saveStats(stats);
    return stats;
  }

  /** ID các từ đã đến hạn ôn tập hôm nay */
  public static getDueWordIds(stats: UserStats): string[] {
    const today = localDateString();
    return Object.entries(stats.srs ?? {})
      .filter(([, e]) => e.box > 0 && e.due <= today)
      .map(([id]) => id);
  }

  public static getDueWords(stats: UserStats, topics: Topic[]): VocabWord[] {
    const due = new Set(this.getDueWordIds(stats));
    return topics.flatMap((t) => t.words).filter((w) => due.has(w.id));
  }

  /** Ghi kết quả trận trùm của tuần: giữ điểm cao nhất, và nhớ đã hạ gục trùm */
  public static recordBossResult(weekKey: string, score: number, defeated: boolean): UserStats {
    const stats = this.getStats();
    const cur = stats.boss![weekKey] ?? { best: 0, defeated: false };
    stats.boss![weekKey] = { best: Math.max(cur.best, Math.max(0, Math.round(score))), defeated: cur.defeated || defeated };
    this.saveStats(stats);
    return stats;
  }

  /**
   * Ghi ngược kết quả một câu Trùm cuối tuần vào SRS theo 3 mức:
   * - 'self': Tự nhớ đúng -> tăng hộp Leitner (chống farm cùng ngày), cộng XP đầy đủ, tính nhiệm vụ ngày
   * - 'assisted': Đúng sau gợi ý / gần đúng -> giữ hộp & kéo lịch ôn sớm, cộng 50% XP cơ bản, KHÔNG vào Sổ tay từ khó
   * - 'wrong': Sai -> về hộp 1, rớt vùng sắp quên, thêm vào Sổ tay từ khó & weeklyMisses, 0 XP
   */
  public static recordBossWordOutcome(
    wordId: string,
    grade: BossRecallGrade,
    opts: { weekKey?: string; today?: string; countDaily?: boolean } = {}
  ): UserStats {
    const stats = this.getStats();
    const today = opts.today ?? localDateString();
    const wk = opts.weekKey ?? isoWeekKey(today);

    stats.srs![wordId] = applyBossSrsGrade(stats.srs?.[wordId], grade, today);

    if (grade === 'self') {
      if (!stats.completedWordIds.includes(wordId)) {
        stats.completedWordIds.push(wordId);
      }
      let gained = this.getWordXp(1);
      if (this.boostActive(stats)) {
        stats.boostXp = (stats.boostXp ?? 0) + gained;
        gained *= 2;
      }
      if (opts.countDaily !== false) {
        const daily = stats.daily!;
        daily.kills += 1;
        if (daily.kills >= daily.goal && !daily.claimed) {
          daily.claimed = true;
          gained += DAILY_BONUS_XP;
        }
      }
      stats.xp += gained;
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('mastervoca:xp', { detail: { amount: gained, combo: 1 } }));
      }
      const day = (stats.history![today] ??= emptyDay());
      day.words += 1;
      day.xp += gained;
    } else if (grade === 'assisted') {
      if (!stats.completedWordIds.includes(wordId)) {
        stats.completedWordIds.push(wordId);
      }
      let gained = Math.round(this.getWordXp(0) / 2);
      if (this.boostActive(stats)) {
        stats.boostXp = (stats.boostXp ?? 0) + gained;
        gained *= 2;
      }
      stats.xp += gained;
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('mastervoca:xp', { detail: { amount: gained, combo: 0 } }));
      }
      const day = (stats.history![today] ??= emptyDay());
      day.words += 1;
      day.xp += gained;
    } else {
      if (!stats.mistypedWordIds.includes(wordId)) {
        stats.mistypedWordIds.push(wordId);
      }
      const bucket = (stats.weeklyMisses![wk] ??= {});
      bucket[wordId] = (bucket[wordId] ?? 0) + 1;
    }

    this.saveStats(stats);
    return stats;
  }

  /** Ghi số sao của một chặng trên bản đồ phiêu lưu: chỉ giữ số sao cao nhất */
  public static recordAdventureStage(topicId: string, stageIndex: number, stars: number): UserStats {
    const stats = this.getStats();
    const entry = (stats.adventure![topicId] ??= { stars: [] });
    const clamped = Math.max(0, Math.min(3, Math.round(stars)));
    while (entry.stars.length <= stageIndex) entry.stars.push(0);
    entry.stars[stageIndex] = Math.max(entry.stars[stageIndex], clamped);
    this.saveStats(stats);
    return stats;
  }

  /** Ghi sao của một hoạt động Bé học: chỉ giữ số sao cao nhất (1-3) */
  public static recordKidsStars(topicId: string, activity: 'cards' | 'listen' | 'memory' | 'balloons', stars: number): UserStats {
    const stats = this.getStats();
    const entry = (stats.kids![topicId] ??= {});
    entry[activity] = Math.max(entry[activity] ?? 0, Math.max(0, Math.min(3, Math.round(stars))));
    this.saveStats(stats);
    return stats;
  }

  /** Bé học: ghi một lần trả lời (đúng ngay / sai) cho một từ */
  public static recordKidsAnswer(wordId: string, correct: boolean): UserStats {
    const stats = this.getStats();
    const learn = (stats.kidsLearn ??= {});
    const words = (learn.words ??= {});
    const e = (words[wordId] ??= { r: 0, w: 0 });
    if (correct) e.r += 1;
    else e.w += 1;
    this.saveStats(stats);
    return stats;
  }

  /** Bé học: cộng phút chơi cho hôm nay */
  public static addKidsMinutes(minutes: number): UserStats {
    const stats = this.getStats();
    const learn = (stats.kidsLearn ??= {});
    const today = localDateString();
    const m = (learn.minutes ??= {});
    m[today] = (m[today] ?? 0) + minutes;
    // chỉ giữ 30 ngày gần nhất
    const cutoff = dayNumber(today) - 30;
    for (const d of Object.keys(m)) if (dayNumber(d) < cutoff) delete m[d];
    this.saveStats(stats);
    return stats;
  }

  /** Bé học: phụ huynh đặt giới hạn phút mỗi ngày (null = không giới hạn) */
  public static setKidsDailyLimit(limit: number | null): UserStats {
    const stats = this.getStats();
    const learn = (stats.kidsLearn ??= {});
    if (limit) learn.dailyLimit = limit;
    else delete learn.dailyLimit;
    this.saveStats(stats);
    return stats;
  }

  /** Bé học: phụ huynh cho chơi thêm vài phút trong hôm nay */
  public static addKidsBonusMinutes(minutes: number): UserStats {
    const stats = this.getStats();
    const learn = (stats.kidsLearn ??= {});
    const today = localDateString();
    const b = (learn.bonus = Object.fromEntries(Object.entries(learn.bonus ?? {}).filter(([d]) => d === today)));
    b[today] = (b[today] ?? 0) + minutes;
    this.saveStats(stats);
    return stats;
  }

  public static getToday(): string {
    return localDateString();
  }

  /** Lưu thủ công một từ vào Sổ tay từ khó (không tăng số lần sai; đánh dấu thời điểm thêm để đồng bộ) */
  public static addMistypedWord(wordId: string): UserStats {
    const stats = this.getStats();
    if (!stats.mistypedWordIds.includes(wordId)) stats.mistypedWordIds.push(wordId);
    const entry = stats.srs![wordId] ?? { box: 0, due: localDateString(), wrong: 0, seen: 0 };
    entry.u = Date.now();
    stats.srs![wordId] = entry;
    this.saveStats(stats);
    return stats;
  }

  /** Thưởng XP gõ thử đúng ở màn học trước: mỗi từ một lần mỗi ngày. Trả về số XP đã cộng (0 nếu hôm nay đã nhận). */
  public static awardSpellXp(wordId: string, amount: number): { stats: UserStats; awarded: number } {
    const today = localDateString();
    const stats = this.getStats();
    const rec = stats.spellXp && stats.spellXp.date === today ? stats.spellXp : { date: today, ids: [] as string[] };
    if (rec.ids.includes(wordId)) return { stats, awarded: 0 };
    rec.ids.push(wordId);
    stats.spellXp = rec;
    stats.xp += amount;
    this.saveStats(stats);
    return { stats, awarded: amount };
  }

  public static removeMistypedWord(wordId: string): UserStats {
    const stats = this.getStats();
    stats.mistypedWordIds = stats.mistypedWordIds.filter((id) => id !== wordId);
    // Ghi dấu thời gian để thay đổi này được đồng bộ (từ có thể chưa có mục srs)
    const entry = stats.srs![wordId] ?? { box: 0, due: localDateString(), wrong: 0, seen: 0 };
    entry.u = Date.now();
    stats.srs![wordId] = entry;
    this.saveStats(stats);
    return stats;
  }

  public static getLevelInfo(xp: number): { level: number; title: string; currentLevelXp: number; nextLevelXp: number; progress: number } {
    const levelThresholds = [
      { level: 1, title: 'Tân binh Từ vựng', xp: 0 },
      { level: 2, title: 'Tập sự Khởi động', xp: 100 },
      { level: 3, title: 'Chiến binh Bắn chữ', xp: 250 },
      { level: 4, title: 'Xạ thủ Từ vựng', xp: 500 },
      { level: 5, title: 'Chuyên gia Phản xạ', xp: 900 },
      { level: 6, title: 'Học giả Band 6.5', xp: 1500 },
      { level: 7, title: 'Cao thủ Band 7.5', xp: 2400 },
      { level: 8, title: 'Bậc thầy Lexical 8.0+', xp: 3600 },
      { level: 9, title: 'Đại kiện tướng Anh ngữ', xp: 5200 },
      { level: 10, title: 'Huyền thoại MasterVoca', xp: 7500 },
    ];

    let current = levelThresholds[0];
    let next = levelThresholds[1];

    for (let i = 0; i < levelThresholds.length; i++) {
      if (xp >= levelThresholds[i].xp) {
        current = levelThresholds[i];
        next = levelThresholds[i + 1] || { level: current.level + 1, title: 'Bất khả chiến bại', xp: current.xp * 1.5 };
      }
    }

    const currentLevelXp = xp - current.xp;
    const requiredXp = next.xp - current.xp;
    const progress = Math.min(100, Math.floor((currentLevelXp / requiredXp) * 100));

    return {
      level: current.level,
      title: current.title,
      currentLevelXp,
      nextLevelXp: requiredXp,
      progress,
    };
  }

  public static getCustomTopics(): Topic[] {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem(activeCustomKey());
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      console.warn('Failed to load custom topics', e);
      notifyStorageError();
      return [];
    }
  }

  public static saveCustomTopics(topics: Topic[]): void {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(activeCustomKey(), JSON.stringify(topics));
    } catch (e) {
      console.warn('Failed to save custom topics', e);
      notifyStorageError();
    }
  }

  public static exportJSON(): string {
    return JSON.stringify({ ...this.getStats(), customTopics: this.getCustomTopics() }, null, 2);
  }

  public static importJSON(jsonStr: string): boolean {
    try {
      const parsed = JSON.parse(jsonStr);
      if (
        !parsed ||
        typeof parsed.xp !== 'number' ||
        !isStringArray(parsed.completedWordIds) ||
        (parsed.mistypedWordIds !== undefined && !isStringArray(parsed.mistypedWordIds))
      ) {
        return false;
      }
      const { customTopics, ...rest } = parsed;
      // Chặn số liệu vô lý trong file sao lưu bị sửa tay
      const num = (v: unknown, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.floor(v))) : 0);
      rest.xp = num(rest.xp, 100_000_000);
      rest.streak = num(rest.streak, 100_000) || 1;
      rest.highestCombo = num(rest.highestCombo, 1_000_000);
      rest.bestEndless = num(rest.bestEndless, 10_000_000);
      rest.shields = num(rest.shields, PRO_MAX_SHIELDS);
      if (!['off', 'soft', 'clicky'].includes(rest.keySound)) delete rest.keySound;
      rest.spent = Math.min(num(rest.spent, 100_000_000), rest.xp);
      // Chỉ nhận vật phẩm có thật trong cửa hàng; đang dùng thì phải đã sở hữu (hoặc có sẵn)
      const ownedList = (Array.isArray(rest.owned) ? rest.owned : []).filter((x: unknown): x is string => typeof x === 'string' && !!shopItem(x) && (shopItem(x)?.price ?? 0) > 0 && isPermanent(shopItem(x)!));
      rest.owned = [...new Set<string>(ownedList)];
      const eq = (rest.equipped ?? {}) as Record<string, unknown>;
      const okEq = (v: unknown, cat: string) => (typeof v === 'string' && shopItem(v)?.category === cat && ((shopItem(v)?.price ?? 0) === 0 || rest.owned.includes(v)) ? v : undefined);
      rest.equipped = { accent: okEq(eq.accent, 'accent'), card: okEq(eq.card, 'card'), frame: okEq(eq.frame, 'frame'), title: okEq(eq.title, 'title'), scene: okEq(eq.scene, 'scene'), music: okEq(eq.music, 'music') };
      rest.boostXp = num(rest.boostXp, 100_000_000);
      rest.xpBoostUntil = typeof rest.xpBoostUntil === 'number' && Number.isFinite(rest.xpBoostUntil) ? Math.min(Math.max(0, rest.xpBoostUntil), Date.now() + BOOST_MAX_MS) : 0;
      const plays: Record<string, number> = {};
      for (const [k, v] of Object.entries((rest.gamePlays ?? {}) as Record<string, unknown>)) if (/^[a-z0-9-]{1,30}$/.test(k) && typeof v === 'number') plays[k] = num(v, 100000);
      rest.gamePlays = plays;
      const goal = sanitizeGoal(rest.goal);
      if (goal) rest.goal = goal;
      else delete rest.goal;
      const reminder = sanitizeReminder(rest.reminder);
      if (reminder) rest.reminder = reminder;
      else delete rest.reminder;
      this.saveStats({ ...getDefaultStats(), ...rest, lastActiveDate: localDateString() });
      if (Array.isArray(customTopics)) {
        // Chỉ nhận bộ từ có cấu trúc đúng, tối đa 50 bộ
        const valid = customTopics
          .filter((tp: unknown): tp is Topic => {
            const o = tp as Partial<Topic> | null;
            return !!o && typeof o.id === 'string' && typeof o.title === 'string' && Array.isArray(o.words);
          })
          .slice(0, 50);
        this.saveCustomTopics(valid);
      }
      return true;
    } catch {
      return false;
    }
  }
}
