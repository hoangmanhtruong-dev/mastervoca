'use client';

import React from 'react';
import { useLocale } from '@/i18n/LocaleProvider';
import type { AppView } from '@/components/ViewTabs';
import { AudioLines, Baby, BookMarked, BookOpen, Gamepad2, GraduationCap, LayoutDashboard, Settings } from 'lucide-react';

interface BottomNavProps {
  view: AppView;
  onChangeView: (view: AppView) => void;
  onOpenSettings: () => void;
  /** Mở chế độ Bé học */
  onOpenKids?: () => void;
  hardWordCount: number;
}

/** Thanh điều hướng dưới cùng trên điện thoại (ẩn từ màn hình md trở lên) */
export const BottomNav: React.FC<BottomNavProps> = ({ view, onChangeView, onOpenSettings, onOpenKids, hardWordCount }) => {
  const { t } = useLocale();
  const item = 'relative flex min-w-0 flex-1 flex-col items-center gap-0.5 whitespace-nowrap py-2 text-[10px] font-semibold transition active:scale-95';
  const tab = (active: boolean) => `${item} ${active ? 'text-accent' : 'text-muted hover:text-ink'}`;
  return (
    <nav aria-label={t('Điều hướng trên điện thoại')} className="focus-dim fixed inset-x-0 bottom-0 z-40 flex border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden">
      <button onClick={() => onChangeView('dashboard')} aria-current={view === 'dashboard' ? 'page' : undefined} className={tab(view === 'dashboard')}>
        <LayoutDashboard className="h-5 w-5" />
        {t('Tổng quan')}
      </button>
      <button onClick={() => onChangeView('learn')} aria-current={view === 'learn' ? 'page' : undefined} className={tab(view === 'learn')}>
        <BookOpen className="h-5 w-5" />
        {t('Học')}
      </button>
      <button onClick={() => onChangeView('exam')} aria-current={view === 'exam' ? 'page' : undefined} className={tab(view === 'exam')}>
        <GraduationCap className="h-5 w-5" />
        {t('Phòng thi')}
      </button>
      <button onClick={() => onChangeView('skills')} aria-current={view === 'skills' ? 'page' : undefined} className={tab(view === 'skills')}>
        <AudioLines className="h-5 w-5" />
        {t('Kỹ năng')}
      </button>
      <button onClick={() => onChangeView('games')} aria-current={view === 'games' ? 'page' : undefined} className={tab(view === 'games')}>
        <Gamepad2 className="h-5 w-5" />
        {t('Chơi')}
      </button>
      <button onClick={() => onChangeView('notebook')} aria-current={view === 'notebook' ? 'page' : undefined} className={tab(view === 'notebook')}>
        <span className="relative">
          <BookMarked className="h-5 w-5" />
          {hardWordCount > 0 && (
            <span className="absolute -right-2 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-bad px-1 text-[10px] font-bold text-white">{hardWordCount}</span>
          )}
        </span>
        {t('Sổ tay')}
      </button>
      {onOpenKids && (
        <button onClick={onOpenKids} className={tab(false)}>
          <Baby className="h-5 w-5" />
          {t('Bé học')}
        </button>
      )}
      <button onClick={onOpenSettings} className={tab(false)}>
        <Settings className="h-5 w-5" />
        {t('Cài đặt')}
      </button>
    </nav>
  );
};
