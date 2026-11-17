import type { SupabaseClient } from '@supabase/supabase-js';

/** Giải đấu tuần: gọi RPC của Supabase (xem supabase/migrations/20261117000000_leagues.sql). Mọi tính toán hạng nằm ở máy chủ */

export const TIER_COUNT = 4;
export const TIER_NAMES = ['Đồng', 'Bạc', 'Vàng', 'Kim cương'] as const;
export const TIER_COLORS = ['#C77D3A', '#A8B0BC', '#F5B301', '#5AC8FA'] as const;
/** Mỗi lần gửi tối đa 500 XP (khớp giới hạn của máy chủ) */
export const MAX_XP_PER_CALL = 500;

export interface LeagueRow {
  rank: number;
  displayName: string;
  xp: number;
  isMe: boolean;
}

export interface LeagueResult {
  week: string;
  tierBefore: number;
  tierAfter: number;
  rank: number;
  size: number;
}

export interface LeagueData {
  /** Thứ Hai đầu tuần (YYYY-MM-DD) */
  week: string;
  /** Thời điểm tuần kết thúc (ISO) */
  endsAt: string;
  tier: number;
  /** Đã kiếm XP và vào nhóm trong tuần này chưa */
  joined: boolean;
  size: number;
  promote: number;
  demote: number;
  me: LeagueRow | null;
  standings: LeagueRow[];
  lastResult: LeagueResult | null;
}

const int = (v: unknown, min: number, max: number): number | null => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.floor(v))) : null);

function parseRow(v: unknown): LeagueRow | null {
  const r = v as { rank?: unknown; display_name?: unknown; xp?: unknown; is_me?: unknown } | null;
  const rank = int(r?.rank, 1, 1000);
  const xp = int(r?.xp, 0, 1_000_000);
  if (!r || rank === null || xp === null || typeof r.display_name !== 'string') return null;
  return { rank, displayName: r.display_name.slice(0, 20), xp, isMe: r.is_me === true };
}

/** Làm sạch phản hồi của máy chủ (không tin hoàn toàn vào dữ liệu nhận về) */
export function parseLeague(raw: unknown): LeagueData | null {
  const r = raw as Record<string, unknown> | null;
  if (!r || typeof r !== 'object' || typeof r.week !== 'string' || typeof r.ends_at !== 'string') return null;
  const tier = int(r.tier, 0, TIER_COUNT - 1);
  if (tier === null) return null;
  const standings = (Array.isArray(r.standings) ? r.standings : []).map(parseRow).filter((x): x is LeagueRow => x !== null).slice(0, 30);
  let lastResult: LeagueResult | null = null;
  const l = r.last_result as Record<string, unknown> | null;
  if (l && typeof l.week === 'string') {
    const tb = int(l.tier_before, 0, TIER_COUNT - 1);
    const ta = int(l.tier_after, 0, TIER_COUNT - 1);
    const rank = int(l.rank, 1, 1000);
    const size = int(l.size, 1, 1000);
    if (tb !== null && ta !== null && rank !== null && size !== null) lastResult = { week: l.week, tierBefore: tb, tierAfter: ta, rank, size };
  }
  return {
    week: r.week,
    endsAt: r.ends_at,
    tier,
    joined: r.joined === true,
    size: int(r.size, 0, 1000) ?? 0,
    promote: int(r.promote, 0, 30) ?? 0,
    demote: int(r.demote, 0, 30) ?? 0,
    me: parseRow(r.me),
    standings,
    lastResult,
  };
}

/** Vùng của một hạng trong bảng: lên hạng / xuống hạng / an toàn */
export function zoneOf(rank: number, d: Pick<LeagueData, 'size' | 'promote' | 'demote' | 'tier'>): 'promote' | 'demote' | 'safe' {
  if (d.tier < TIER_COUNT - 1 && rank <= d.promote) return 'promote';
  if (d.tier > 0 && d.demote > 0 && rank > d.size - d.demote) return 'demote';
  return 'safe';
}

/** Số phút / giờ / ngày còn lại tới hết tuần */
export function timeLeft(endsAt: string, now: number): { days: number; hours: number; minutes: number } {
  const ms = Math.max(0, Date.parse(endsAt) - now);
  const total = Math.floor(ms / 60000);
  return { days: Math.floor(total / 1440), hours: Math.floor((total % 1440) / 60), minutes: total % 60 };
}

export async function fetchMyLeague(sb: SupabaseClient): Promise<LeagueData | null> {
  const { data, error } = await sb.rpc('get_my_league');
  if (error) throw new Error(`get_my_league: ${error.message}`);
  return parseLeague(data);
}

/** Cộng một khoản XP (đã chia lô ≤ 500). Trả về số XP máy chủ thực sự cộng */
export async function addLeagueXp(sb: SupabaseClient, xp: number): Promise<number> {
  const amount = Math.min(MAX_XP_PER_CALL, Math.max(1, Math.floor(xp)));
  const { data, error } = await sb.rpc('add_league_xp', { p_xp: amount });
  if (error) throw new Error(`add_league_xp: ${error.message}`);
  const added = (data as { added?: unknown } | null)?.added;
  return typeof added === 'number' ? added : 0;
}

/** Chia số XP chờ gửi thành các lô ≤ 500 */
export function splitXp(total: number): number[] {
  const out: number[] = [];
  let left = Math.floor(total);
  while (left > 0) {
    const n = Math.min(MAX_XP_PER_CALL, left);
    out.push(n);
    left -= n;
  }
  return out;
}
