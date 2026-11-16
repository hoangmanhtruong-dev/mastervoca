import type { SupabaseClient } from '@supabase/supabase-js';
import type { HistoryRow, StatsRow, SyncTransport, TopicRow, WordRow } from '@/services/syncService';

const PAGE = 1000;
const CHUNK = 500;

const WORD_COLS = 'word_id,box,due,wrong,seen,completed,mistyped,updated_at,synced_at';
const STATS_COLS = 'xp,streak,last_active,highest_combo,best_endless,settings,updated_at,synced_at';
const HISTORY_COLS = 'day,words,keys,correct,xp,ms,synced_at';
const TOPIC_COLS = 'topic_id,data,deleted,updated_at,synced_at';

const fail = (what: string, err: { message: string } | null) => {
  if (err) throw new Error(`${what}: ${err.message}`);
};

/** Triển khai SyncTransport bằng Supabase (RLS giới hạn mọi truy vấn trong dữ liệu của chính người dùng) */
export function createSupabaseTransport(sb: SupabaseClient, userId: string): SyncTransport {
  async function pullAll<T>(table: string, cols: string, since: string | null): Promise<T[]> {
    const out: T[] = [];
    for (let from = 0; ; from += PAGE) {
      let q = sb.from(table).select(cols).eq('user_id', userId);
      if (since) q = q.gt('synced_at', since);
      const { data, error } = await q.order('synced_at', { ascending: true }).range(from, from + PAGE - 1);
      fail(`pull ${table}`, error);
      const rows = (data ?? []) as unknown as T[];
      out.push(...rows);
      if (rows.length < PAGE) return out;
    }
  }

  async function pushAll(table: string, rows: object[], onConflict: string) {
    for (let i = 0; i < rows.length; i += CHUNK) {
      const chunk = rows.slice(i, i + CHUNK).map((r) => ({ ...r, user_id: userId }));
      const { error } = await sb.from(table).upsert(chunk, { onConflict });
      fail(`push ${table}`, error);
    }
  }

  return {
    pullWords: (since) => pullAll<WordRow>('word_progress', WORD_COLS, since),
    pullHistory: (since) => pullAll<HistoryRow>('daily_history', HISTORY_COLS, since),
    pullTopics: (since) => pullAll<TopicRow>('custom_topics', TOPIC_COLS, since),
    async pullStats() {
      const { data, error } = await sb.from('user_stats').select(STATS_COLS).eq('user_id', userId).maybeSingle();
      fail('pull user_stats', error);
      return (data as unknown as StatsRow | null) ?? null;
    },
    pushWords: (rows) => pushAll('word_progress', rows, 'user_id,word_id'),
    pushHistory: (rows) => pushAll('daily_history', rows, 'user_id,day'),
    pushTopics: (rows) => pushAll('custom_topics', rows, 'user_id,topic_id'),
    pushStats: (row) => pushAll('user_stats', [row], 'user_id'),
    async submitScore(game, score) {
      const { error } = await sb.rpc('submit_score', { p_game: game, p_score: score });
      // Gửi quá nhanh: bỏ qua (điểm thấp hơn kỷ lục cũ cũng không ghi đè); lỗi khác ném ra để xếp hàng gửi lại
      if (error && !error.message.includes('rate_limited')) throw new Error(error.message);
    },
  };
}
