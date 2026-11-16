import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { EntitlementService, Entitlement } from '@/services/entitlementService';

/** Trạng thái Free/Pro phản ứng theo localStorage (kể cả khi kích hoạt từ nơi khác) */
export function useEntitlement(): { entitlement: Entitlement; isPro: boolean } {
  const raw = useSyncExternalStore(
    (cb) => EntitlementService.subscribe(cb),
    () => EntitlementService.getRaw(),
    () => ''
  );
  const entitlement = useMemo(() => EntitlementService.parse(raw), [raw]);
  const isPro = useMemo(() => EntitlementService.isPro(entitlement), [entitlement]);

  useEffect(() => {
    void EntitlementService.revalidate();
  }, []);

  return { entitlement, isPro };
}
