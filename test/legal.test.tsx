// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import { AccountPanel } from '@/components/settings/AccountPanel';
import { SettingsModal } from '@/components/modals/SettingsModal';
import { LegalPage } from '@/components/modals/LegalPage';
import { getLegalDoc } from '@/lib/core/legalContent';
import { LEGAL } from '@/config/legal';
import { AuthService } from '@/services/authService';
import { emptyStats } from './helpers';

vi.mock('@/services/soundService', () => ({ soundService: { setSoundEnabled: vi.fn() } }));

const wrap = (ui: React.ReactElement) => render(<LocaleProvider>{ui}</LocaleProvider>);

beforeEach(() => {
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('Nội dung pháp lý', () => {
  it('có đủ Việt/Anh, và nói rõ cách xoá dữ liệu + độ tuổi', () => {
    for (const id of ['privacy', 'terms'] as const) {
      for (const loc of ['vi', 'en'] as const) {
        const d = getLegalDoc(id, loc);
        expect(d.title.length).toBeGreaterThan(3);
        expect(d.sections.length).toBeGreaterThanOrEqual(4);
      }
    }
    const text = (loc: 'vi' | 'en') => JSON.stringify(getLegalDoc('privacy', loc));
    expect(text('vi')).toContain('Xoá tài khoản');
    expect(text('en')).toContain('Delete account');
    expect(text('vi')).toContain(String(LEGAL.minAge));
    expect(text('en')).toContain(LEGAL.supportEmail);
  });

  it('trang /privacy hiển thị chính sách và đổi được ngôn ngữ', () => {
    wrap(<LegalPage id="privacy" />);
    expect(screen.getByRole('heading', { name: 'Chính sách quyền riêng tư' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'English' }));
    expect(screen.getByRole('heading', { name: 'Privacy Policy' })).toBeTruthy();
  });
});

describe('Cài đặt mở Quyền riêng tư & Điều khoản', () => {
  it('mở hộp thoại và chuyển sang Điều khoản', () => {
    wrap(
      <SettingsModal
        stats={emptyStats()}
        onStatsUpdate={() => {}}
        onOpenBackup={() => {}}
        onOpenCustomVocab={() => {}}
        onClose={() => {}}
        initialSection="about"
        auth={{ status: 'guest' }}
        syncStatus="idle"
        lastSyncedAt={null}
        onSyncNow={() => {}}
        entitlement={{ plan: 'free' }}
        onOpenPaywall={() => {}}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /Quyền riêng tư & Điều khoản/ }));
    const legal = screen.getByRole('dialog', { name: 'Quyền riêng tư & Điều khoản' });
    expect(within(legal).getByRole('heading', { name: 'Chính sách quyền riêng tư' })).toBeTruthy();
    fireEvent.click(within(legal).getByRole('button', { name: 'Điều khoản' }));
    expect(within(legal).getByRole('heading', { name: 'Điều khoản sử dụng' })).toBeTruthy();
  });
});

describe('Tài khoản: đăng nhập, tạo tài khoản và cổng tuổi 10+', () => {
  const guest = { status: 'guest' as const };
  const onOpenLegal = vi.fn();
  const mount = () => wrap(<AccountPanel auth={guest} syncStatus="idle" lastSyncedAt={null} onSyncNow={() => {}} onOpenLegal={onOpenLegal} />);
  const year = new Date().getFullYear();
  const signup = () => fireEvent.click(screen.getByRole('tab', { name: 'Tạo tài khoản' }));
  const sendBtn = () => screen.getByRole('button', { name: /Gửi mã xác nhận email/ }) as HTMLButtonElement;

  it('đăng nhập chỉ cần email hợp lệ, không tự tạo tài khoản', () => {
    const send = vi.spyOn(AuthService, 'sendCode').mockResolvedValue({ ok: true });
    mount();
    const btn = screen.getByRole('button', { name: /Gửi mã đăng nhập/ }) as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.co' } });
    expect(btn.disabled).toBe(false);
    fireEvent.click(btn);
    expect(send).toHaveBeenCalledWith('a@b.co', { captchaToken: undefined });
  });

  it('tạo tài khoản: dưới 10 tuổi bị chặn và được hướng dẫn dùng không cần tài khoản', () => {
    mount();
    signup();
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'kid@b.co' } });
    fireEvent.change(screen.getByLabelText('Năm sinh'), { target: { value: String(year - 8) } });
    expect(screen.getByTestId('age-too-young')).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox'));
    expect(sendBtn().disabled).toBe(true);
  });

  it('tạo tài khoản 10-15 tuổi: cần email phụ huynh khác email con và xác nhận; gửi kèm năm sinh và đồng ý', () => {
    const send = vi.spyOn(AuthService, 'sendCode').mockResolvedValue({ ok: true });
    mount();
    signup();
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'teen@b.co' } });
    fireEvent.change(screen.getByLabelText('Năm sinh'), { target: { value: String(year - 13) } });
    const consent = screen.getByTestId('parent-consent');
    const [parentBox, termsBox] = screen.getAllByRole('checkbox');
    fireEvent.click(termsBox);
    expect(sendBtn().disabled).toBe(true);
    fireEvent.change(within(consent).getByLabelText('Email phụ huynh'), { target: { value: 'teen@b.co' } });
    fireEvent.click(parentBox);
    expect(sendBtn().disabled).toBe(true); // trùng email con
    fireEvent.change(within(consent).getByLabelText('Email phụ huynh'), { target: { value: 'Me@Parent.vn' } });
    expect(sendBtn().disabled).toBe(false);
    fireEvent.click(sendBtn());
    const [, opts] = send.mock.calls[0];
    expect(opts).toMatchObject({ create: true, meta: { birth_year: year - 13, parent_email: 'me@parent.vn', parent_consent: true } });
  });

  it('tạo tài khoản từ 16 tuổi: không cần phụ huynh, chỉ cần đồng ý điều khoản; có liên kết mở điều khoản', () => {
    const send = vi.spyOn(AuthService, 'sendCode').mockResolvedValue({ ok: true });
    mount();
    signup();
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'adult@b.co' } });
    fireEvent.change(screen.getByLabelText('Năm sinh'), { target: { value: String(year - 30) } });
    expect(screen.queryByTestId('parent-consent')).toBeNull();
    expect(sendBtn().disabled).toBe(true);
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(sendBtn());
    expect(send.mock.calls[0][1]).toMatchObject({ create: true, meta: { birth_year: year - 30 } });
    fireEvent.click(screen.getByRole('button', { name: 'Quyền riêng tư & Điều khoản' }));
    expect(onOpenLegal).toHaveBeenCalled();
  });
});
