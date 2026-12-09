// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import { PaywallModal } from '@/components/modals/PaywallModal';
import { PLAN_META, PRICES_VND, formatVnd } from '@/config/pricing';
import { STORE_ADDONS } from '@/config/store';
import { createPayosCheckout, isPayosConfigured, pollPayosLicense } from '@/services/payosService';

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

const open = () => render(<LocaleProvider><PaywallModal reason="manual" entitlement={{ plan: 'free' }} isPro={false} onClose={() => {}} /></LocaleProvider>);

describe('pricing config', () => {
  it('49.000đ / 349.000đ / 699.000đ', () => {
    expect(PRICES_VND.monthly).toBe(49000);
    expect(PRICES_VND.yearly).toBe(349000);
    expect(PRICES_VND.lifetime).toBe(699000);
    expect(PLAN_META.yearly.recommended).toBe(true);
    expect(PLAN_META.yearly.profiles).toBe(3);
    expect(PLAN_META.lifetime.profiles).toBe(5);
    expect(formatVnd(349000)).toBe('349.000đ');
    expect(Object.keys(STORE_ADDONS).sort()).toEqual(['family', 'lifetime', 'monthly', 'yearly']);
  });
});

describe('PaywallModal', () => {
  it('hiển thị giá mới, nổi bật Pro Năm và chỉ một vùng thông báo', () => {
    open();
    expect(screen.getByText('349.000đ')).toBeTruthy();
    expect(screen.getByText('49.000đ')).toBeTruthy();
    expect(screen.getByText('699.000đ')).toBeTruthy();
    expect(screen.getByText(/Pro Năm ⭐/)).toBeTruthy();
    expect(screen.queryByText(/Vườn từ vựng/)).toBeNull();
  });

  it('cổng phụ huynh: sai thì báo lỗi, đúng thì hiện tab thanh toán', () => {
    open();
    fireEvent.click(screen.getAllByRole('button', { name: 'Chọn gói này' })[1]);
    const label = screen.getByText(/Dành cho phụ huynh/).textContent ?? '';
    const m = /(\d+) × (\d+)/.exec(label)!;
    const answer = Number(m[1]) * Number(m[2]);
    fireEvent.change(screen.getByLabelText(/Dành cho phụ huynh/), { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận' }));
    expect(screen.getByRole('alert')).toBeTruthy();
    const label2 = screen.getByText(/Dành cho phụ huynh/).textContent ?? '';
    const m2 = /(\d+) × (\d+)/.exec(label2)!;
    fireEvent.change(screen.getByLabelText(/Dành cho phụ huynh/), { target: { value: String(Number(m2[1]) * Number(m2[2])) } });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận' }));
    expect(screen.getByRole('tab', { name: /VietQR/ })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Microsoft Store/ })).toBeTruthy();
    expect(answer).toBeGreaterThan(0);
  });

  it('chưa cấu hình PayOS thì báo trung thực, không crash', async () => {
    vi.stubEnv('NEXT_PUBLIC_PAYOS_API_BASE', '');
    open();
    fireEvent.click(screen.getAllByRole('button', { name: 'Chọn gói này' })[1]);
    const m = /(\d+) × (\d+)/.exec(screen.getByText(/Dành cho phụ huynh/).textContent ?? '')!;
    fireEvent.change(screen.getByLabelText(/Dành cho phụ huynh/), { target: { value: String(Number(m[1]) * Number(m[2])) } });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận' }));
    fireEvent.click(screen.getByRole('button', { name: 'Thanh toán VietQR' }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('chưa được bật'));
  });
});

describe('payosService', () => {
  it('fallback khi chưa cấu hình', async () => {
    vi.stubEnv('NEXT_PUBLIC_PAYOS_API_BASE', '');
    expect(isPayosConfigured()).toBe(false);
    expect((await createPayosCheckout('yearly', 'Bé')).error).toBe('not-configured');
    expect(await pollPayosLicense(1)).toEqual({ paid: false, error: 'not-configured' });
  });

  it('gọi endpoint khi đã cấu hình', async () => {
    vi.stubEnv('NEXT_PUBLIC_PAYOS_API_BASE', 'https://x.test/');
    const f = vi.fn().mockResolvedValueOnce({ ok: true, json: async () => ({ orderCode: 7, qrCode: 'q' }) }).mockResolvedValueOnce({ ok: true, json: async () => ({ paid: true, licenseKey: 'WS1.a.b' }) });
    vi.stubGlobal('fetch', f);
    expect((await createPayosCheckout('yearly', 'Bé')).orderCode).toBe(7);
    expect(await pollPayosLicense(7)).toEqual({ paid: true, licenseKey: 'WS1.a.b' });
    expect(f.mock.calls[0][0]).toBe('https://x.test/create-payment');
    vi.unstubAllGlobals();
  });
});
