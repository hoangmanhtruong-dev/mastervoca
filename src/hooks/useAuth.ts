import { useEffect, useSyncExternalStore } from 'react';
import { AuthService, AuthState } from '@/services/authService';

export function useAuth(): AuthState {
  const state = useSyncExternalStore(AuthService.subscribe, AuthService.getSnapshot, AuthService.getServerSnapshot);
  useEffect(() => {
    void AuthService.init();
  }, []);
  return state;
}
