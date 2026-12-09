import { useCallback, useEffect, useRef, useState } from 'react';
import { getSupabase } from '@/lib/core/supabase';
import { isAuthFeatureEnabled } from '@/config/features';
import type { AuthState } from '@/services/authService';
import { SyncService, type SyncStatus } from '@/services/syncService';
import { createSupabaseTransport } from '@/services/supabaseTransport';

const PERIODIC_MS = 5 * 60 * 1000;

/**
 * Đồng bộ nền khi đã đăng nhập: lúc đăng nhập, khi có mạng trở lại, mỗi 5 phút, và theo yêu cầu (`syncNow`).
 * `onChanged` được gọi khi dữ liệu cục bộ bị thay đổi bởi bản kéo về (để nạp lại giao diện).
 */
export function useCloudSync(auth: AuthState, onChanged: () => void) {
  const [status, setStatus] = useState<SyncStatus>('idle');
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const onChangedRef = useRef(onChanged);

  useEffect(() => {
    onChangedRef.current = onChanged;
  });

  const authEnabled = isAuthFeatureEnabled();
  const userId = authEnabled && auth.status === 'signedIn' ? auth.userId : undefined;

  const syncNow = useCallback(async () => {
    if (!isAuthFeatureEnabled()) return;
    const sb = getSupabase();
    if (!sb || !userId) return;
    setStatus('syncing');
    try {
      const r = await SyncService.run(createSupabaseTransport(sb, userId), userId);
      if (r.changedLocal) onChangedRef.current();
      setStatus('ok');
      setLastSyncedAt(Date.now());
    } catch {
      setStatus(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error');
    }
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    const first = setTimeout(() => void syncNow(), 0);
    const timer = setInterval(() => {
      if (!document.hidden) void syncNow();
    }, PERIODIC_MS);
    const onOnline = () => void syncNow();
    window.addEventListener('online', onOnline);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      window.removeEventListener('online', onOnline);
    };
  }, [userId, syncNow]);

  return { status: userId ? status : ('idle' as SyncStatus), lastSyncedAt, syncNow };
}
