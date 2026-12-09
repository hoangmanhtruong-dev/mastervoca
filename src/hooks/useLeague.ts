import { useCallback, useEffect, useRef, useState } from 'react';
import { getSupabase } from '@/lib/core/supabase';
import { isAuthFeatureEnabled } from '@/config/features';
import { activeStatsKey } from '@/lib/core/profiles';
import { addLeagueXp, fetchMyLeague, splitXp, type LeagueData } from '@/services/leagueService';

const PERIODIC_MS = 5 * 60 * 1000;
const sentKey = () => `${activeStatsKey()}__league_sent`;

const readSent = (): number | null => {
  try {
    const raw = localStorage.getItem(sentKey());
    const n = raw === null ? NaN : Number(raw);
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
};
const writeSent = (n: number) => {
  try {
    localStorage.setItem(sentKey(), String(n));
  } catch {
    // bỏ qua
  }
};

/**
 * Giải đấu tuần cho tài khoản đang đăng nhập (chỉ hồ sơ chính). Gửi XP kiếm thêm theo lô (mỗi 60 giây và mỗi 5 phút),
 * không gửi XP cũ trước lúc bật. Hạng và bảng xếp hạng do máy chủ tính; `refresh` lấy bản mới nhất.
 */
export function useLeague(userId: string | undefined, xp: number) {
  const effectiveUserId = isAuthFeatureEnabled() ? userId : undefined;
  const [league, setLeague] = useState<LeagueData | null>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'ok' | 'error'>('idle');
  const xpRef = useRef(xp);
  useEffect(() => {
    xpRef.current = xp;
  });
  const busy = useRef(false);

  const flush = useCallback(async () => {
    if (!isAuthFeatureEnabled()) return;
    const sb = getSupabase();
    if (!sb || !effectiveUserId || busy.current) return;
    busy.current = true;
    try {
      const current = xpRef.current;
      const sent = readSent();
      if (sent === null) {
        writeSent(current); // lần đầu: chỉ tính XP từ bây giờ
      } else if (current > sent) {
        let done = sent;
        for (const part of splitXp(current - sent)) {
          await addLeagueXp(sb, part);
          done += part;
          writeSent(done);
          await new Promise((r) => setTimeout(r, 2100)); // máy chủ giới hạn tần suất 2 giây/lần
        }
      } else if (current < sent) {
        writeSent(current); // XP bị đặt lại (khôi phục sao lưu): bắt đầu đếm lại từ mức mới
      }
    } catch {
      // lần sau thử lại (writeSent chỉ ghi phần đã gửi thành công)
    } finally {
      busy.current = false;
    }
  }, [effectiveUserId]);

  const refresh = useCallback(async () => {
    if (!isAuthFeatureEnabled()) return;
    const sb = getSupabase();
    if (!sb || !effectiveUserId) return;
    setStatus('loading');
    try {
      await flush();
      setLeague(await fetchMyLeague(sb));
      setStatus('ok');
    } catch {
      setStatus('error');
    }
  }, [effectiveUserId, flush]);

  useEffect(() => {
    if (!effectiveUserId) return;
    const first = setTimeout(() => void refresh(), 0);
    const id = setInterval(() => void refresh(), PERIODIC_MS);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [effectiveUserId, refresh]);

  // Có XP mới: gửi sau một nhịp ngắn để gộp lô
  useEffect(() => {
    if (!effectiveUserId) return;
    const id = setTimeout(() => void flush(), 60_000);
    return () => clearTimeout(id);
  }, [effectiveUserId, xp, flush]);

  return { league: effectiveUserId ? league : null, status: effectiveUserId ? status : 'idle', refresh };
}
