import type { UserStats } from '@/types/vocab';
import { DAILY_BONUS_XP, StorageService } from '@/services/storageService';

/** Sự kiện đảo thông báo (thay cho toast) */
export type IslandEvent =
  | { kind: 'goal'; xp: number }
  | { kind: 'levelup'; level: number; title: string }
  | { kind: 'notebook'; added: number }
  /** Có từ sắp quên: đảo tự nở ra mời cứu */
  | { kind: 'fading'; n: number }
  /** Thông báo tuỳ chỉnh do màn hình khác đẩy lên đảo (ví dụ +5 XP khi gõ đúng) */
  | { kind: 'custom'; title: string; detail?: string };

/**
 * So sánh hai trạng thái thống kê và trả về các sự kiện đáng báo:
 * hoàn thành mục tiêu ngày (cờ nhận thưởng chuyển false -> true), lên cấp, thêm từ vào Sổ tay.
 */
export function detectIslandEvents(prev: UserStats, next: UserStats): IslandEvent[] {
  const out: IslandEvent[] = [];
  if (!prev.daily?.claimed && next.daily?.claimed && prev.daily?.date === next.daily?.date) {
    out.push({ kind: 'goal', xp: DAILY_BONUS_XP });
  }
  const before = StorageService.getLevelInfo(prev.xp);
  const after = StorageService.getLevelInfo(next.xp);
  if (after.level > before.level) out.push({ kind: 'levelup', level: after.level, title: after.title });
  const known = new Set(prev.mistypedWordIds);
  const added = next.mistypedWordIds.filter((id) => !known.has(id)).length;
  if (added > 0) out.push({ kind: 'notebook', added });
  return out;
}
