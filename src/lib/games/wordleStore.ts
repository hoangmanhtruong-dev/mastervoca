import { addDays } from '@/lib/core/dates';
import { emptyWordleStats, MAX_GUESSES, type WordleDay, type WordleStats } from '@/lib/games/wordle';

const KEY = 'study_voca_wordle_v1';
const KEEP_DAYS = 14;

interface Saved {
  /** khoá "YYYY-MM-DD|band" */
  days: Record<string, WordleDay>;
  stats: WordleStats;
}

const empty = (): Saved => ({ days: {}, stats: emptyWordleStats() });

const sanitizeDay = (d: unknown): WordleDay | null => {
  if (!d || typeof d !== 'object') return null;
  const { guesses, status } = d as WordleDay;
  if (!Array.isArray(guesses) || !guesses.every((g) => typeof g === 'string' && /^[a-z]+$/.test(g)) || guesses.length > MAX_GUESSES) return null;
  if (status !== 'playing' && status !== 'won' && status !== 'lost') return null;
  return { guesses, status };
};

/** Lưu cục bộ tiến trình Wordle (từng ngày + từng cấp độ) và thống kê chuỗi */
export const WordleStore = {
  dayKey: (date: string, band: string) => `${date}|${band}`,

  read(): Saved {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Saved> | null;
      if (!raw || typeof raw !== 'object') return empty();
      const days: Record<string, WordleDay> = {};
      for (const [k, v] of Object.entries(raw.days ?? {})) {
        const d = sanitizeDay(v);
        if (d) days[k] = d;
      }
      const base = emptyWordleStats();
      const st = { ...base, ...(raw.stats ?? {}) };
      if (!Array.isArray(st.distribution) || st.distribution.length !== MAX_GUESSES) st.distribution = base.distribution;
      return { days, stats: st };
    } catch {
      return empty();
    }
  },

  write(saved: Saved, today: string) {
    // dọn các ngày cũ
    const cutoff = addDays(today, -KEEP_DAYS);
    for (const k of Object.keys(saved.days)) if (k.split('|')[0] < cutoff) delete saved.days[k];
    try {
      localStorage.setItem(KEY, JSON.stringify(saved));
    } catch {
      // ignore
    }
  },

  getDay(date: string, band: string): WordleDay {
    return this.read().days[this.dayKey(date, band)] ?? { guesses: [], status: 'playing' };
  },

  saveDay(date: string, band: string, day: WordleDay) {
    const saved = this.read();
    saved.days[this.dayKey(date, band)] = day;
    this.write(saved, date);
  },

  getStats(): WordleStats {
    return this.read().stats;
  },

  saveStats(stats: WordleStats, today: string) {
    const saved = this.read();
    saved.stats = stats;
    this.write(saved, today);
  },
};
