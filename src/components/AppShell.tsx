'use client';

import React, { useEffect } from 'react';
import type { UserStats } from '@/types/vocab';
import type { AppView } from '@/components/ViewTabs';
import { StorageService } from '@/services/storageService';
import { useLocale } from '@/i18n/LocaleProvider';
import { formatInt } from '@/lib/format';
import { DynamicIsland } from '@/components/island/DynamicIsland';
import { Baby, Crosshair, Crown, Settings, UserRound } from 'lucide-react';

interface AppShellProps {
  view: AppView;
  onChangeView: (view: AppView) => void;
  stats: UserStats;
  isPro: boolean;
  signedIn: boolean;
  /** Số từ trong Sổ tay (một nguồn duy nhất, cũng là badge trên thanh dưới điện thoại) */
  hardCount: number;
  onOpenStats: () => void;
  onOpenSettings: () => void;
  onOpenPaywall: () => void;
  onOpenAccount: () => void;
  /** Mở chế độ Bé học (3-6 tuổi) */
  onOpenKids?: () => void;
  /** Tăng mỗi khi dữ liệu được nạp lại: đảo không báo sự kiện cho thay đổi do nạp dữ liệu */
  islandEpoch?: number;
  /** Nút "Học nốt ngay" trong đảo */
  onContinueToday?: () => void;
  /** Trang tự quản việc cuộn bên trong (Học, Chơi, Sổ tay): khung cao đúng một màn hình */
  fill?: boolean;
  children: React.ReactNode;
}

const iconBtn =
  'flex h-11 w-11 items-center justify-center rounded-full bg-surface text-ink transition hover:bg-soft active:scale-95';

/**
 * Khung ứng dụng: đảo động dính ở đỉnh, thanh trên (logo, điều hướng dạng pill gồm cả Bé học, cài đặt, hồ sơ) và vùng nội dung tối đa 1360px.
 * Điện thoại (dưới 768px) dùng thanh dưới (BottomNav) thay cho pill.
 */
export const AppShell: React.FC<AppShellProps> = ({
  view,
  onChangeView,
  stats,
  isPro,
  signedIn,
  hardCount,
  onOpenStats,
  onOpenSettings,
  onOpenPaywall,
  onOpenAccount,
  onOpenKids,
  islandEpoch = 0,
  onContinueToday,
  fill = false,
  children,
}) => {
  const { t, locale } = useLocale();
  const level = StorageService.getLevelInfo(stats.xp);

  // Bộ hiệu ứng đầy đủ chỉ chạy ở lần mở đầu trong ngày; sau ~2.4s chuyển về bản rút gọn cho các lần đổi trang
  useEffect(() => {
    if (document.documentElement.dataset.motion !== 'full') return;
    const id = setTimeout(() => {
      document.documentElement.dataset.motion = 'short';
    }, 2400);
    return () => clearTimeout(id);
  }, []);

  const pill = (active: boolean) =>
    `relative flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-sm font-semibold transition-colors xl:px-4 ${active ? 'bg-[var(--pill-on-bg)] text-[var(--pill-on-fg)]' : 'text-muted hover:text-ink'}`;

  const views: { id: AppView; label: string }[] = [
    { id: 'dashboard', label: t('Tổng quan') },
    { id: 'learn', label: t('Học') },
    { id: 'games', label: t('Chơi') },
  ];

  return (
    <div className="min-h-screen bg-bg text-ink selection:bg-accent selection:text-white">
      {/* Khung cao cố định 48px cho đảo: khi nở không đẩy bố cục */}
      <div className="pointer-events-none sticky top-0 z-50 px-3 pt-3">
        <DynamicIsland stats={stats} epoch={islandEpoch} onContinue={onContinueToday ?? (() => onChangeView('learn'))} />
      </div>

      <header className="mx-auto flex w-full max-w-[1360px] items-center justify-between gap-3 px-6 py-4">
        <button type="button" onClick={() => onChangeView('dashboard')} aria-label="MasterVoca" className="flex shrink-0 items-center gap-2.5 rounded-full">
          <span className="flex h-10 w-10 items-center justify-center rounded-[14px] bg-[#2B5CFF] text-white">
            <Crosshair aria-hidden className="h-5 w-5" />
          </span>
          <span className="hidden text-[17px] font-extrabold tracking-tight lg:inline">MasterVoca</span>
        </button>

        <nav aria-label={t('Điều hướng chính')} className="hidden items-center gap-1 rounded-full bg-surface p-1 md:flex">
          {views.map((v) => (
            <button key={v.id} type="button" onClick={() => onChangeView(v.id)} aria-current={view === v.id ? 'page' : undefined} className={pill(view === v.id)}>
              {v.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => onChangeView('notebook')}
            aria-current={view === 'notebook' ? 'page' : undefined}
            aria-label={hardCount > 0 ? `${t('Sổ tay từ khó')} (${hardCount})` : t('Sổ tay từ khó')}
            className={pill(view === 'notebook')}
          >
            {t('Sổ tay')}
            {hardCount > 0 && (
              <span aria-hidden className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#FF453A] px-1.5 text-[11px] font-bold text-white">
                {hardCount}
              </span>
            )}
          </button>
          <button type="button" onClick={onOpenStats} className={pill(false)}>
            {t('Thống kê')}
          </button>
          {onOpenKids && (
            <button type="button" onClick={onOpenKids} className={pill(false)}>
              <Baby aria-hidden className="h-4 w-4 text-[#FF9F0A]" />
              {t('Bé học')}
            </button>
          )}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <button type="button" onClick={onOpenSettings} aria-label={t('Cài đặt')} title={t('Cài đặt')} className={`${iconBtn} hidden sm:flex`}>
            <Settings aria-hidden className="h-5 w-5" />
          </button>
          {!isPro && (
            <button type="button" onClick={onOpenPaywall} aria-label={t('Mở khoá MasterVoca Pro')} className="hidden h-11 items-center gap-1.5 rounded-full bg-[#2B5CFF] px-4 text-sm font-bold text-white transition hover:brightness-110 active:scale-95 lg:flex">
              <Crown aria-hidden className="h-4 w-4" />
              {t('Nâng cấp')}
            </button>
          )}
          <button type="button" onClick={onOpenAccount} aria-label={signedIn ? t('Tài khoản (đã đăng nhập)') : t('Tài khoản')} className="flex h-11 items-center gap-2 rounded-full bg-surface py-1 pl-1 pr-3.5 transition hover:bg-soft active:scale-95">
            <span className="relative flex h-9 w-9 items-center justify-center rounded-full bg-soft text-ink">
              <UserRound aria-hidden className="h-5 w-5" />
              {signedIn && <span aria-hidden className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-surface bg-[#30D158]" />}
            </span>
            <span className="text-left leading-tight">
              <span className="block text-[13px] font-bold">Lv.{level.level}</span>
              <span className="block text-[11px] font-medium tabular-nums text-muted">{formatInt(stats.xp, locale)} XP</span>
            </span>
          </button>
        </div>
      </header>

      <main
        id="main"
        className={fill ? 'mx-auto flex h-[calc(100dvh-7.5rem)] min-h-[460px] w-full max-w-[1360px] flex-col overflow-hidden px-6 pb-4 max-md:h-[calc(100dvh-9.5rem)]' : 'mx-auto w-full max-w-[1360px] px-6 pb-28 md:pb-12'}
      >
        {children}
      </main>
    </div>
  );
};
