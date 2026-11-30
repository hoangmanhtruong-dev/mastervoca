// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import { SettingsModal } from '@/components/SettingsModal';
import { BottomNav } from '@/components/BottomNav';
import { AppShell } from '@/components/AppShell';
import { StorageService } from '@/services/storageService';
import { emptyStats } from './helpers';

vi.mock('@/services/soundService', () => ({ soundService: { setSoundEnabled: vi.fn() } }));

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  document.documentElement.classList.remove('dark');
});

const wrap = (ui: React.ReactElement) => render(<LocaleProvider>{ui}</LocaleProvider>);

describe('Cài đặt', () => {
  const open = (section: React.ComponentProps<typeof SettingsModal>['initialSection'] = 'appearance') => {
    const onStatsUpdate = vi.fn();
    const onOpenBackup = vi.fn();
    const onOpenCustomVocab = vi.fn();
    const onClose = vi.fn();
    wrap(
      <SettingsModal
        stats={emptyStats()}
        onStatsUpdate={onStatsUpdate}
        onOpenBackup={onOpenBackup}
        onOpenCustomVocab={onOpenCustomVocab}
        onClose={onClose}
        initialSection={section}
        auth={{ status: 'guest' }}
        syncStatus="idle"
        lastSyncedAt={null}
        onSyncNow={() => {}}
        entitlement={{ plan: 'free' }}
        onOpenPaywall={() => {}}
      />
    );
    return { onStatsUpdate, onOpenBackup, onOpenCustomVocab, onClose };
  };

  it('đổi giao diện sáng/tối: gắn lớp dark và nhớ lựa chọn', () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Tối' }));
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(localStorage.getItem('study_voca_theme')).toBe('dark');
    fireEvent.click(screen.getByRole('button', { name: 'Sáng' }));
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });

  it('tắt âm thanh được lưu vào tiến trình và không còn tuỳ chọn đồ hoạ Cổ điển 3D', () => {
    const { onStatsUpdate } = open('sound');
    fireEvent.click(screen.getByRole('button', { name: 'Tắt' }));
    expect(onStatsUpdate).toHaveBeenLastCalledWith(expect.objectContaining({ soundEnabled: false }));
    expect(StorageService.getStats().soundEnabled).toBe(false);
    expect(screen.queryByRole('button', { name: '2D Lite' })).toBeNull();
  });

  it('đổi ngôn ngữ sang English', () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'English' }));
    expect(screen.getByRole('dialog', { name: 'Settings' })).toBeTruthy();
  });

  it('nút Sao lưu / Nạp từ đóng cài đặt rồi mở đúng cửa sổ; Esc đóng', () => {
    const h = open('data');
    fireEvent.click(screen.getByText('Sao lưu / Khôi phục'));
    expect(h.onClose).toHaveBeenCalledTimes(1);
    expect(h.onOpenBackup).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByText('Nạp bộ từ mới'));
    expect(h.onOpenCustomVocab).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(h.onClose).toHaveBeenCalledTimes(3);
  });
});

describe('Thanh điều hướng dưới (điện thoại)', () => {
  it('đánh dấu tab hiện tại, chuyển tab, mở sổ tay/cài đặt, hiện số từ khó', () => {
    const onChangeView = vi.fn();
    const onOpenSettings = vi.fn();
    wrap(<BottomNav view="games" onChangeView={onChangeView} onOpenSettings={onOpenSettings} hardWordCount={7} />);
    expect(screen.getByRole('button', { name: 'Chơi' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('button', { name: 'Học' }).getAttribute('aria-current')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Học' }));
    expect(onChangeView).toHaveBeenLastCalledWith('learn');
    fireEvent.click(screen.getByRole('button', { name: 'Tổng quan' }));
    expect(onChangeView).toHaveBeenLastCalledWith('dashboard');
    fireEvent.click(screen.getByRole('button', { name: /Sổ tay/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Cài đặt' }));
    expect(onChangeView).toHaveBeenLastCalledWith('notebook');
    expect(onOpenSettings).toHaveBeenCalled();
    expect(screen.getByText('7')).toBeTruthy();
  });
});

describe('Khung ứng dụng (thanh trên + đảo)', () => {
  const shell = (over: Partial<React.ComponentProps<typeof AppShell>> = {}) => {
    const h = { onChangeView: vi.fn(), onOpenStats: vi.fn(), onOpenSettings: vi.fn(), onOpenPaywall: vi.fn(), onOpenAccount: vi.fn(), onOpenKids: vi.fn() };
    wrap(
      <AppShell view="dashboard" stats={emptyStats({ xp: 1569, mistypedWordIds: ['a', 'b', 'c'] })} isPro={false} signedIn={false} hardCount={3} {...h} {...over}>
        <p>NỘI DUNG CHÍNH</p>
      </AppShell>
    );
    return h;
  };
  const nav = () => within(screen.getByRole('navigation', { name: 'Điều hướng chính' }));

  it('điều hướng dạng pill: mục hiện tại được đánh dấu; bấm mục gọi onChangeView', () => {
    const h = shell({ view: 'learn' });
    expect(nav().getByRole('button', { name: 'Học' }).getAttribute('aria-current')).toBe('page');
    expect(nav().getByRole('button', { name: 'Tổng quan' }).getAttribute('aria-current')).toBeNull();
    fireEvent.click(nav().getByRole('button', { name: 'Chơi' }));
    expect(h.onChangeView).toHaveBeenCalledWith('games');
    fireEvent.click(nav().getByRole('button', { name: 'Tổng quan' }));
    expect(h.onChangeView).toHaveBeenLastCalledWith('dashboard');
  });

  it('Sổ tay kèm số từ khó (một nguồn hardCount); có Phòng thi và Kỹ năng, Thống kê không còn trên thanh trên; mục Sổ tay sáng khi đang ở trang đó', () => {
    const h = shell({ view: 'notebook', hardCount: 18 });
    const note = nav().getByRole('button', { name: 'Sổ tay từ khó (18)' });
    expect(note.getAttribute('aria-current')).toBe('page');
    expect(note.textContent).toContain('18');
    expect(nav().queryByRole('button', { name: 'Thống kê' })).toBeNull();
    fireEvent.click(nav().getByRole('button', { name: 'Phòng thi' }));
    expect(h.onChangeView).toHaveBeenLastCalledWith('exam');
    fireEvent.click(nav().getByRole('button', { name: 'Kỹ năng' }));
    expect(h.onChangeView).toHaveBeenLastCalledWith('skills');
    fireEvent.click(note);
    expect(h.onChangeView).toHaveBeenLastCalledWith('notebook');
  });

  it('không còn ô Tìm nhanh; Bé học nằm trong thanh điều hướng chính; bên phải: Cài đặt, nâng cấp Pro và hồ sơ cấp độ', () => {
    const h = shell();
    expect(screen.queryByRole('button', { name: 'Tìm nhanh' })).toBeNull();
    fireEvent.click(nav().getByRole('button', { name: 'Bé học' }));
    expect(h.onOpenKids).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Cài đặt' }));
    expect(h.onOpenSettings).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /Mở khoá MasterVoca Pro/ }));
    expect(h.onOpenPaywall).toHaveBeenCalled();
    const profile = screen.getByRole('button', { name: 'Tài khoản' });
    expect(profile.textContent).toContain('Lv.6'); // 1569 XP là cấp 6
    expect(profile.textContent).toMatch(/1[.,]?569 XP/);
    fireEvent.click(profile);
    expect(h.onOpenAccount).toHaveBeenCalled();
  });

  it('người dùng Pro không thấy lời mời nâng cấp; đã đăng nhập thì hồ sơ báo rõ', () => {
    shell({ isPro: true, signedIn: true });
    expect(screen.queryByRole('button', { name: /Mở khoá MasterVoca Pro/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Tài khoản (đã đăng nhập)' })).toBeTruthy();
  });

  it('không còn thanh trái hay bảng phải: chỉ có thanh trên, đảo động, vùng nội dung và không có chân trang', () => {
    shell();
    expect(screen.queryByRole('complementary')).toBeNull();
    expect(screen.getByRole('main').textContent).toBe('NỘI DUNG CHÍNH');
    expect(screen.getByRole('region', { name: 'Tiến độ hôm nay' })).toBeTruthy();
    expect(screen.getByTestId('island').getAttribute('data-state')).toBe('collapsed');
    expect(document.querySelector('footer')).toBeNull();
  });
});
