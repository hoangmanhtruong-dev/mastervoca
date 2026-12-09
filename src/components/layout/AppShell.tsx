'use client';

import React, { useEffect } from 'react';
import type { UserStats, VocabWord } from '@/types/vocab';
import { soundService } from '@/services/soundService';
import { DockNav } from '@/components/fx/DockNav';
import type { AppView } from '@/components/layout/ViewTabs';
import { StorageService } from '@/services/storageService';
import { useLocale } from '@/i18n/LocaleProvider';
import { formatInt } from '@/lib/core/format';
import { DynamicIsland } from '@/components/island/DynamicIsland';
import { BrandMark } from '@/components/layout/BrandMark';
import { AvatarFrame } from '@/components/widgets/AvatarFrame';
import { useFocusMode } from '@/hooks/useFocusMode';
import { isAuthFeatureEnabled, isProFeatureEnabled } from '@/config/features';
import { Baby, Crown, Focus, PictureInPicture2, Search, Settings, ShoppingBag, UserRound } from 'lucide-react';

interface AppShellProps {
  view: AppView;
  onChangeView: (view: AppView) => void;
  stats: UserStats;
  isPro: boolean;
  signedIn: boolean;
  /** Số từ trong Sổ tay (một nguồn duy nhất, cũng là badge trên thanh dưới điện thoại) */
  hardCount: number;
  /** Không còn dùng trên thanh trên (Thống kê mở từ Tổng quan và phím 5); giữ để không vỡ chỗ gọi cũ */
  onOpenStats?: () => void;
  onOpenSettings: () => void;
  onOpenPaywall: () => void;
  onOpenAccount: () => void;
  /** Hồ sơ đang dùng và hộp đổi/thêm hồ sơ */
  profile?: { name: string; avatar: string } | null;
  onOpenProfiles?: () => void;
  /** Mở hộp tra từ nhanh (phím /) */
  onOpenDictionary?: () => void;
  /** Mở chế độ Bé học (3-6 tuổi) */
  onOpenKids?: () => void;
  /** Tăng mỗi khi dữ liệu được nạp lại: đảo không báo sự kiện cho thay đổi do nạp dữ liệu */
  islandEpoch?: number;
  /** Nút "Học nốt ngay" trong đảo */
  onContinueToday?: () => void;
  /** Mở trang Cửa hàng */
  onOpenShop?: () => void;
  /** Thu thành widget nổi ở góc màn hình (chỉ có trên app Windows) */
  onOpenMini?: () => void;
  /** Cứu từ sắp quên (đảo tự nở ra mời khi mở app) */
  onRescue?: () => void;
  /** Kho từ cho trang "Từ trong ngày" trên đảo */
  words?: VocabWord[];
  /** Lưu lựa chọn đổi từ trung tâm điều khiển của đảo */
  onStatsUpdate?: (stats: UserStats) => void;
  /** Trang tự quản việc cuộn bên trong (Học, Chơi, Sổ tay): khung cao đúng một màn hình */
  fill?: boolean;
  children: React.ReactNode;
}

const iconBtn =
  'fx-icon flex h-11 w-11 items-center justify-center rounded-full bg-surface text-ink hover:bg-soft';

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
  onOpenSettings,
  onOpenPaywall,
  onOpenAccount,
  profile,
  onOpenProfiles,
  onOpenDictionary,
  onOpenKids,
  islandEpoch = 0,
  onContinueToday,
  onRescue,
  onOpenMini,
  onOpenShop,
  fill = false,
  words,
  onStatsUpdate,
  children,
}) => {
  const { t, locale } = useLocale();
  const proEnabled = isProFeatureEnabled();
  const authEnabled = isAuthFeatureEnabled();
  const level = StorageService.getLevelInfo(stats.xp);
  const [focus, toggleFocus] = useFocusMode();

  // Bộ hiệu ứng đầy đủ chỉ chạy ở lần mở đầu trong ngày; sau ~2.4s chuyển về bản rút gọn cho các lần đổi trang
  useEffect(() => {
    if (document.documentElement.dataset.motion !== 'full') return;
    const id = setTimeout(() => {
      document.documentElement.dataset.motion = 'short';
    }, 2400);
    return () => clearTimeout(id);
  }, []);

  const pill = (active: boolean) =>
    `relative flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-sm font-semibold 2xl:px-4 ${active ? 'bg-[var(--pill-on-bg)] text-[var(--pill-on-fg)]' : 'text-muted hover:text-ink'}`;

  const patchStats = onStatsUpdate
    ? (patch: Partial<UserStats>) => {
        const next = { ...stats, ...patch };
        if (patch.soundEnabled !== undefined) soundService.setSoundEnabled(patch.soundEnabled);
        StorageService.saveStats(next);
        onStatsUpdate(next);
      }
    : undefined;

  const views: { id: AppView; label: string }[] = [
    { id: 'dashboard', label: t('Home') },
    { id: 'learn', label: t('Học') },
    { id: 'games', label: t('Luyện tập') },
  ];

  return (
    <div className="min-h-screen bg-bg text-ink selection:bg-accent selection:text-white" style={{ backgroundImage: 'var(--scene-image, none)', backgroundAttachment: 'fixed' }}>
      {/* Khung cao cố định 48px cho đảo: khi nở không đẩy bố cục */}
      <div className="island-slot-wrap pointer-events-none sticky top-0 z-50 px-3 pt-3">
        <DynamicIsland
          stats={stats}
          epoch={islandEpoch}
          onContinue={onContinueToday ?? (() => onChangeView('learn'))}
          onRescue={onRescue}
          words={words}
          controls={{ onOpenDictionary, onOpenSettings, onOpenMini, onPatchStats: patchStats }}
        />
      </div>

      <header className="focus-dim mx-auto flex w-full max-w-[1360px] items-center justify-between gap-3 px-6 py-4">
        <button type="button" onClick={() => onChangeView('dashboard')} aria-label="MasterVoca" className="flex shrink-0 items-center gap-2.5 rounded-full">
          <BrandMark size={40} className="shrink-0" />
          <span className="hidden text-[17px] font-extrabold tracking-tight 2xl:inline">MasterVoca</span>
        </button>

        <DockNav aria-label={t('Điều hướng chính')} className="hidden items-center gap-1 rounded-full bg-surface p-1 md:flex">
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
          {onOpenKids && (
            <button type="button" onClick={onOpenKids} className={pill(false)}>
              <Baby aria-hidden className="h-4 w-4 text-[#FF9F0A]" />
              {t('Bé học')}
            </button>
          )}
        </DockNav>

        <div className="flex shrink-0 items-center gap-2">
          {onOpenDictionary && (
            <button type="button" data-testid="dict-open" onClick={onOpenDictionary} aria-label={t('Tra từ nhanh')} title={`${t('Tra từ nhanh')} (/)`} className={`${iconBtn} hidden sm:flex`}>
              <Search aria-hidden className="h-5 w-5" />
            </button>
          )}
          {onOpenMini && (
            <button type="button" data-testid="mini-open" onClick={onOpenMini} aria-label={t('Widget nổi')} title={t('Widget nổi')} className={`${iconBtn} hidden sm:flex`}>
              <PictureInPicture2 aria-hidden className="h-5 w-5" />
            </button>
          )}
          {onOpenShop && (
            <button type="button" data-testid="shop-nav" onClick={onOpenShop} aria-label={t('Cửa hàng')} title={t('Cửa hàng')} aria-current={view === 'shop' ? 'page' : undefined} className={`${iconBtn} hidden sm:flex ${view === 'shop' ? 'ring-2 ring-[var(--accent)]' : ''}`}>
              <ShoppingBag aria-hidden className="h-5 w-5" />
            </button>
          )}
          <button type="button" data-testid="focus-toggle" onClick={toggleFocus} aria-pressed={focus} aria-label={t('Chế độ Focus')} title={`${t('Chế độ Focus')} (Ctrl+Shift+F)`} className={`${iconBtn} hidden sm:flex ${focus ? 'ring-2 ring-[var(--accent)]' : ''}`}>
            <Focus aria-hidden className="h-5 w-5" />
          </button>
          <button type="button" onClick={onOpenSettings} aria-label={t('Cài đặt')} title={t('Cài đặt')} className={`${iconBtn} hidden sm:flex`}>
            <Settings aria-hidden className="h-5 w-5" />
          </button>
          {proEnabled && !isPro && (
            <button type="button" onClick={onOpenPaywall} aria-label={t('Mở khoá MasterVoca Pro')} title={t('Mở khoá MasterVoca Pro')} className="fx-lift fx-glow hidden h-11 items-center gap-1.5 rounded-full bg-[#2B5CFF] px-4 text-sm font-bold text-white transition hover:brightness-110 lg:flex">
              <Crown aria-hidden className="h-4 w-4" />
              {t('Nâng cấp')}
            </button>
          )}
          {onOpenProfiles ? (
            <>
              <button
                type="button"
                data-testid="profile-chip"
                onClick={onOpenProfiles}
                aria-label={`${profile?.name ?? t('Hồ sơ người học')} · Lv.${level.level} · ${formatInt(stats.xp, locale)} XP`}
                title={`${profile?.name ?? t('Hồ sơ người học')} · Lv.${level.level} · ${formatInt(stats.xp, locale)} XP`}
                className="fx-lift flex h-11 items-center gap-2 rounded-full bg-surface py-1 pl-1 pr-1 transition hover:bg-soft xl:pr-3.5"
              >
                <AvatarFrame frameId={stats.equipped?.frame} size={36}>
                  <span aria-hidden className="flex h-full w-full items-center justify-center rounded-full bg-soft text-[18px]">
                    {profile?.avatar ?? '👤'}
                  </span>
                </AvatarFrame>
                <span className="hidden text-left leading-tight xl:block">
                  <span className="block max-w-[7.5rem] truncate text-[13px] font-bold">{profile?.name ?? t('Hồ sơ')}</span>
                  <span className="block text-[11px] font-medium tabular-nums text-muted">
                    Lv.{level.level} · {formatInt(stats.xp, locale)} XP
                  </span>
                </span>
              </button>
              {authEnabled && (
                <button
                  type="button"
                  data-testid="account-btn"
                  onClick={onOpenAccount}
                  aria-label={signedIn ? t('Tài khoản (đã đăng nhập)') : t('Tài khoản')}
                  title={signedIn ? t('Tài khoản (đã đăng nhập)') : t('Tài khoản')}
                  className={`${iconBtn} relative`}
                >
                  <UserRound aria-hidden className="h-5 w-5" />
                  {signedIn && <span aria-hidden className="absolute bottom-1.5 right-1.5 h-2.5 w-2.5 rounded-full border-2 border-surface bg-[#30D158]" />}
                </button>
              )}
            </>
          ) : authEnabled ? (
            <button
              type="button"
              data-testid="account-btn"
              onClick={onOpenAccount}
              aria-label={signedIn ? t('Tài khoản (đã đăng nhập)') : t('Tài khoản')}
              title={signedIn ? t('Tài khoản (đã đăng nhập)') : t('Tài khoản')}
              className="fx-lift flex h-11 items-center gap-2 rounded-full bg-surface py-1 pl-1 pr-3.5 transition hover:bg-soft"
            >
              <span className="relative flex h-9 w-9 items-center justify-center rounded-full bg-soft text-ink">
                <UserRound aria-hidden className="h-5 w-5" />
                {signedIn && <span aria-hidden className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-surface bg-[#30D158]" />}
              </span>
              <span className="text-left leading-tight">
                <span className="block text-[13px] font-bold">Lv.{level.level}</span>
                <span className="block text-[11px] font-medium tabular-nums text-muted">{formatInt(stats.xp, locale)} XP</span>
              </span>
            </button>
          ) : (
            <div className="flex h-11 items-center gap-2 rounded-full bg-surface py-1 pl-3 pr-3.5">
              <span className="text-left leading-tight">
                <span className="block text-[13px] font-bold">Lv.{level.level}</span>
                <span className="block text-[11px] font-medium tabular-nums text-muted">{formatInt(stats.xp, locale)} XP</span>
              </span>
            </div>
          )}
        </div>
      </header>

      <main
        id="main"
        className={fill ? 'app-main-fill mx-auto flex h-[calc(100dvh-7.5rem)] min-h-[460px] w-full max-w-[1360px] flex-col overflow-hidden px-6 pb-4 max-md:h-[calc(100dvh-9.5rem)]' : 'mx-auto w-full max-w-[1360px] px-6 pb-28 md:pb-12'}
      >
        {children}
      </main>
    </div>
  );
};
