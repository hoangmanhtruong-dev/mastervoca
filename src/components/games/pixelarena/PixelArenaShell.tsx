'use client';

import React from 'react';
import '../weeklyboss/weeklyboss.css';
import { TavernBoard } from '../weeklyboss/TavernFrame';
import { useLocale } from '@/i18n/LocaleProvider';
import { AGE_GROUP_LABELS, type PixelArenaAgeGroup, type PixelArenaId } from '@/lib/games/pixelArenaMeta';
import { ArrowLeft, Award, Flame, Settings2, Trophy } from 'lucide-react';

export type PixelArenaTab = 'lobby' | 'rank' | 'badges' | 'settings';

export interface PixelArenaShellProps {
  arenaId: PixelArenaId;
  title: string;
  subtitle?: string;
  badgeLetter: string;
  accentColor?: string;
  activeTab: PixelArenaTab;
  onTabChange: (tab: PixelArenaTab) => void;
  ageGroup: PixelArenaAgeGroup;
  onAgeChange: (age: PixelArenaAgeGroup) => void;
  onExit: () => void;
  /** Nội dung tùy chỉnh thêm trong tab Tuỳ chỉnh (nếu có) */
  settingsExtra?: React.ReactNode;
  /** Phần phụ bên phải thanh header (vd: bật/tắt âm thanh) */
  headerExtra?: React.ReactNode;
  children?: React.ReactNode;
}

const AGE_DESCRIPTIONS: Record<PixelArenaAgeGroup, string> = {
  0: 'Tốc độ êm, ưu tiên hình ảnh to & nghe phát âm chạm trực tiếp.',
  1: 'Nhịp vừa phải, kết hợp hình ảnh, nghe và chọn từ / điền chữ.',
  2: 'Tốc độ thử thách chuẩn Tiểu học, gõ từ & phản xạ nhanh.',
};

const AGE_GROUPS: readonly PixelArenaAgeGroup[] = [0, 1, 2];

export const PixelArenaShell: React.FC<PixelArenaShellProps> = ({
  arenaId,
  title,
  subtitle,
  badgeLetter,
  accentColor = '#f59e0b',
  activeTab,
  onTabChange,
  ageGroup,
  onAgeChange,
  onExit,
  settingsExtra,
  headerExtra,
  children,
}) => {
  const { t } = useLocale();

  const tabs: { id: PixelArenaTab; label: string; icon: React.ReactNode }[] = [
    { id: 'lobby', label: t('Sảnh Đấu'), icon: <Flame aria-hidden className="h-3.5 w-3.5" /> },
    { id: 'rank', label: t('BXH'), icon: <Trophy aria-hidden className="h-3.5 w-3.5" /> },
    { id: 'badges', label: t('Huy hiệu'), icon: <Award aria-hidden className="h-3.5 w-3.5" /> },
    { id: 'settings', label: t('Tuỳ chỉnh'), icon: <Settings2 aria-hidden className="h-3.5 w-3.5" /> },
  ];

  return (
    <div
      data-testid="pixel-arena-shell"
      data-arena-id={arenaId}
      className="wb-root min-h-[calc(100vh-4rem)] rounded-[24px] px-3 py-4 sm:px-6 sm:py-6"
    >
      {/* Carved Wooden Plank Header */}
      <header className="wb-wood-header mx-auto mb-5 flex max-w-[920px] flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            data-testid="pa-exit-btn"
            onClick={onExit}
            className="wb-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs sm:text-sm"
          >
            <ArrowLeft aria-hidden className="h-4 w-4" />
            <span>MasterVoca</span>
          </button>

          <div className="flex min-w-0 items-center gap-2.5">
            <span
              aria-hidden
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border-2 border-[#1c1008] font-mono text-base font-black text-[#1c1008] shadow-[inset_0_2px_0_rgba(255,255,255,0.45)]"
              style={{ backgroundColor: accentColor }}
            >
              {badgeLetter.slice(0, 2)}
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-black tracking-tight text-[#fff3de] sm:text-base">
                {title}
              </h1>
              {subtitle && (
                <p className="truncate text-[11px] font-semibold text-[#d6bfa3]">{subtitle}</p>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <nav
            role="tablist"
            aria-label={t('Điều hướng Đấu trường Pixel')}
            className="flex flex-wrap items-center gap-1.5"
          >
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={`pa-tab-${tab.id}`}
                  onClick={() => onTabChange(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs sm:text-[13px] ${
                    active ? 'wb-btn wb-btn-cta' : 'wb-btn'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>
          {headerExtra}
        </div>
      </header>

      {/* Main Wooden Tavern Board */}
      <TavernBoard wrapperClassName="max-w-[920px]">
        {activeTab === 'settings' ? (
          <div data-testid="pa-settings-panel" className="space-y-5">
            <div>
              <p className="font-mono text-xs font-extrabold uppercase tracking-[0.14em] text-[#ffd46b]">
                {t('Nhóm tuổi thích ứng')}
              </p>
              <h2 className="mt-1 text-xl font-black text-[#fff3de] sm:text-2xl">
                {t('Chọn độ tuổi để điều chỉnh nhịp đấu')}
              </h2>
              <p className="mt-1 text-xs font-semibold text-[#d6bfa3] sm:text-sm">
                {t('Đấu trường tự động điều chỉnh tốc độ, gợi ý hình ảnh và kiểu tương tác theo nhóm tuổi.')}
              </p>
            </div>

            <div
              role="radiogroup"
              aria-label={t('Chọn nhóm tuổi')}
              className="grid gap-3 sm:grid-cols-3"
            >
              {AGE_GROUPS.map((age) => {
                const selected = ageGroup === age;
                return (
                  <button
                    key={age}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    data-testid={`pa-age-${age}`}
                    onClick={() => onAgeChange(age)}
                    className={`flex flex-col items-start rounded-xl border-2 p-4 text-left transition ${
                      selected
                        ? 'wb-row-highlight ring-2 ring-[#ffd46b]'
                        : 'wb-row-box hover:brightness-110'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 text-base font-black text-[#fff3de]">
                      <span>{age === 0 ? '🐣' : age === 1 ? '🦊' : '⚔️'}</span>
                      <span>{t(AGE_GROUP_LABELS[age])}</span>
                    </span>
                    <span className="mt-1.5 text-xs font-medium leading-relaxed text-[#d6bfa3]">
                      {t(AGE_DESCRIPTIONS[age])}
                    </span>
                    <span
                      className={`mt-3 inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                        selected
                          ? 'bg-[#ffd46b] text-[#1c1008]'
                          : 'bg-[#2a180d] text-[#d6bfa3]'
                      }`}
                    >
                      {selected ? t('Đang chọn') : t('Chọn nhóm này')}
                    </span>
                  </button>
                );
              })}
            </div>

            {settingsExtra}
            {children}
          </div>
        ) : (
          children
        )}
      </TavernBoard>
    </div>
  );
};
