// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { emptyStats, makeTopic } from './helpers';
import {
  FEATURES,
  isAuthFeatureEnabled,
  isProFeatureEnabled,
  setFeatureOverridesForTest,
} from '@/config/features';

const supabaseMocks = vi.hoisted(() => ({
  getSupabase: vi.fn(),
  isBackendConfigured: true,
}));

vi.mock('@/lib/core/supabase', () => ({
  getSupabase: supabaseMocks.getSupabase,
  isBackendConfigured: supabaseMocks.isBackendConfigured,
}));

const { EntitlementService } = await import('@/services/entitlementService');
const { AuthService } = await import('@/services/authService');
const { useCloudSync } = await import('@/hooks/useCloudSync');
const { resolveBossExecutionMode, WeeklyBossService } = await import('@/services/weeklyBossService');
const { SettingsModal } = await import('@/components/modals/SettingsModal');
const { LocaleProvider } = await import('@/i18n/LocaleProvider');

beforeEach(() => {
  localStorage.clear();
  supabaseMocks.getSupabase.mockReset();
  setFeatureOverridesForTest(null);
});

afterEach(() => {
  cleanup();
  setFeatureOverridesForTest(null);
});

describe('Feature Flags (Pha 1)', () => {
  it('mặc định app thật tắt Pro & Auth, trong test mặc định tương thích bật', () => {
    expect(FEATURES.PRO_ENABLED).toBe(false);
    expect(FEATURES.AUTH_ENABLED).toBe(false);
    expect(isProFeatureEnabled()).toBe(true);
    expect(isAuthFeatureEnabled()).toBe(true);
  });

  it('khi PRO tắt: mở khóa 100% miễn phí và revalidate không thu hồi', async () => {
    setFeatureOverridesForTest({ proEnabled: false });

    const entitlement = EntitlementService.get();
    expect(entitlement).toEqual({
      plan: 'lifetime',
      source: 'license',
      licensee: 'MasterVoca Free Access',
    });
    expect(EntitlementService.isPro()).toBe(true);
    expect(EntitlementService.maxProfiles()).toBe(5);
    expect(EntitlementService.remainingToday(999, EntitlementService.isPro())).toBe(Infinity);

    const topics = [
      ...Array.from({ length: 6 }, (_, i) => makeTopic(`t0-${i}`, '0-3.0')),
      ...Array.from({ length: 6 }, (_, i) => makeTopic(`t35-${i}`, '3.5-5.0')),
    ];
    expect(EntitlementService.getLockedTopicIds(topics, EntitlementService.isPro()).size).toBe(0);

    await EntitlementService.revalidate();
    expect(EntitlementService.isPro()).toBe(true);
    expect(EntitlementService.get().licensee).toBe('MasterVoca Free Access');
  });

  it('khi AUTH tắt: AuthService không gọi Supabase và giữ trạng thái unconfigured', async () => {
    setFeatureOverridesForTest({ authEnabled: false });

    await AuthService.init();
    expect(AuthService.getSnapshot()).toEqual({ status: 'unconfigured' });
    expect(supabaseMocks.getSupabase).not.toHaveBeenCalled();

    const sendRes = await AuthService.sendCode('parent@example.com');
    expect(sendRes).toEqual({ ok: false, error: 'unconfigured' });
    expect(supabaseMocks.getSupabase).not.toHaveBeenCalled();
  });

  it('khi AUTH tắt: useCloudSync không đồng bộ và không gọi Supabase', async () => {
    setFeatureOverridesForTest({ authEnabled: false });
    const onChanged = vi.fn();
    let capturedSyncNow: (() => Promise<void>) | undefined;
    let capturedStatus = '';

    const Harness: React.FC = () => {
      const cloud = useCloudSync({ status: 'signedIn', userId: 'u-1' }, onChanged);
      capturedSyncNow = cloud.syncNow;
      capturedStatus = cloud.status;
      return null;
    };

    render(React.createElement(Harness));
    await capturedSyncNow?.();

    expect(capturedStatus).toBe('idle');
    expect(supabaseMocks.getSupabase).not.toHaveBeenCalled();
    expect(onChanged).not.toHaveBeenCalled();
  });

  it('khi AUTH tắt: WeeklyBoss chạy local_only (auth_disabled) và không gọi RPC', async () => {
    setFeatureOverridesForTest({ authEnabled: false });

    const mode = resolveBossExecutionMode({
      runType: 'rank',
      ageGroup: 2,
      authStatus: 'signedIn',
      isOnline: true,
      backendConfigured: true,
    });
    expect(mode).toEqual({ mode: 'local_only', reason: 'auth_disabled' });

    const rpc = vi.fn();
    const res = await WeeklyBossService.getState({
      client: {
        rpc,
        auth: { refreshSession: vi.fn() },
      },
    });
    expect(res.ok).toBe(false);
    expect(res.error).toBe('unconfigured');
    expect(rpc).not.toHaveBeenCalled();
    expect(supabaseMocks.getSupabase).not.toHaveBeenCalled();
  });

  it('khi PRO & AUTH tắt: SettingsModal ẩn tab Tài khoản & Gói Pro và fallback sang Học tập', () => {
    setFeatureOverridesForTest({ proEnabled: false, authEnabled: false });

    const renderSettings = (initialSection: 'account' | 'pro') =>
      render(
        React.createElement(
          LocaleProvider,
          null,
          React.createElement(SettingsModal, {
            stats: emptyStats(),
            onStatsUpdate: vi.fn(),
            onOpenBackup: vi.fn(),
            onOpenCustomVocab: vi.fn(),
            onClose: vi.fn(),
            initialSection,
            auth: { status: 'unconfigured' },
            syncStatus: 'idle',
            lastSyncedAt: null,
            onSyncNow: vi.fn(),
            entitlement: EntitlementService.get(),
            onOpenPaywall: vi.fn(),
          })
        )
      );

    renderSettings('account');
    expect(screen.queryByRole('button', { name: 'Tài khoản' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Gói Pro' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Học tập' }).getAttribute('aria-current')).toBe('page');
    expect(screen.queryByTestId('settings-plan')).toBeNull();

    cleanup();

    renderSettings('pro');
    expect(screen.queryByRole('button', { name: 'Tài khoản' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Gói Pro' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Học tập' }).getAttribute('aria-current')).toBe('page');
    expect(screen.queryByTestId('settings-plan')).toBeNull();
  });
});
