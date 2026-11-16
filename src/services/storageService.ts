import { DayHistory, Topic, UserStats, VocabWord } from '@/types/vocab';
import { addDays, dayNumber, isoWeekKey, localDateString } from '@/lib/dates';

const STORAGE_KEY = 'study_voca_stats_v1';
const CUSTOM_TOPICS_KEY = 'study_voca_custom_topics_v1';

// Khoảng cách ôn tập (ngày) theo hộp Leitner 1..5
const SRS_DAYS = [1, 3, 7, 14, 30];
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
      const raw = localStorage.getItem(STORAGE_KEY);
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
      return getDefaultStats();
    }
  }

  /** `touch: false` khi lưu dữ liệu vừa kéo từ đám mây (giữ nguyên dấu thời gian) */
  public static saveStats(stats: UserStats, opts: { touch?: boolean } = {}): void {
    if (typeof window === 'undefined') return;
    if (opts.touch !== false) stats.updatedAt = Date.now();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
    } catch (e) {
      console.error('Failed to save stats to LocalStorage', e);
    }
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

    // Ôn tập ngắt quãng: chỉ lên hộp khi từ mới học hoặc đã đến hạn
    const srs = stats.srs!;
    const entry = srs[wordId] ?? { box: 0, due: today, wrong: 0, seen: 0 };
    if (entry.box === 0 || entry.due <= today) {
      entry.box = Math.min(5, entry.box + 1);
      entry.due = addDays(today, SRS_DAYS[entry.box - 1]);
    }
    entry.seen += 1;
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
      const raw = localStorage.getItem(CUSTOM_TOPICS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      console.warn('Failed to load custom topics', e);
      return [];
    }
  }

  public static saveCustomTopics(topics: Topic[]): void {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(CUSTOM_TOPICS_KEY, JSON.stringify(topics));
    } catch (e) {
      console.warn('Failed to save custom topics', e);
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
