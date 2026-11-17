import { describe, expect, it, vi } from 'vitest';
import { createStoreProvider, isStoreConfigured } from '@/services/storeService';

const IDS = { monthly: '9AAAAAAAAAAA', yearly: '9BBBBBBBBBBB', lifetime: '9CCCCCCCCCCC', family: '9DDDDDDDDDDD' };
const NOW = () => new Date(2026, 10, 17);
const secs = (y: number, m: number, d: number) => Math.floor(new Date(y, m - 1, d, 12).getTime() / 1000);

describe('cầu nối Microsoft Store', () => {
  it('chưa điền Store ID thì không bật mua hàng thật', () => {
    expect(isStoreConfigured({ monthly: '', yearly: '', lifetime: '', family: '' })).toBe(false);
    expect(isStoreConfigured(IDS)).toBe(true);
  });

  it('mua: gọi đúng Store ID, đọc hạn thuê bao từ giấy phép', async () => {
    const invoke = vi.fn(async (cmd: string) => (cmd === 'store_purchase' ? { ok: true, status: 'succeeded' } : [{ sku: '9BBBBBBBBBBB/0010', active: true, expires: secs(2027, 11, 17) }]));
    const p = createStoreProvider(invoke as never, IDS, NOW);
    expect(await p.purchase('yearly')).toEqual({ ok: true, expiresAt: '2027-11-17' });
    expect(invoke).toHaveBeenCalledWith('store_purchase', { storeId: '9BBBBBBBBBBB' });
  });

  it('mua một lần (trọn đời) không có hạn; không đọc được giấy phép thì dùng hạn tạm tính', async () => {
    const ok = vi.fn(async (cmd: string) => (cmd === 'store_purchase' ? { ok: true, status: 'succeeded' } : [{ sku: '9CCCCCCCCCCC/0010', active: true, expires: null }]));
    expect(await createStoreProvider(ok as never, IDS, NOW).purchase('lifetime')).toEqual({ ok: true, expiresAt: undefined });
    const broken = vi.fn(async (cmd: string) => {
      if (cmd === 'store_purchase') return { ok: true, status: 'succeeded' };
      throw new Error('boom');
    });
    expect(await createStoreProvider(broken as never, IDS, NOW).purchase('monthly')).toEqual({ ok: true, expiresAt: '2026-12-18' });
  });

  it('mua thất bại hoặc chưa cấu hình thì trả lỗi', async () => {
    const no = vi.fn(async () => ({ ok: false, status: 'not_purchased' }));
    expect(await createStoreProvider(no as never, IDS, NOW).purchase('family')).toEqual({ ok: false, error: 'not_purchased' });
    expect(await createStoreProvider(no as never, { ...IDS, family: '' }, NOW).purchase('family')).toEqual({ ok: false, error: 'not-configured' });
  });

  it('khôi phục: chọn gói mạnh nhất đang hiệu lực, bỏ giấy phép hết hiệu lực', async () => {
    const invoke = vi.fn(async () => [
      { sku: '9AAAAAAAAAAA/0010', active: true, expires: secs(2026, 12, 1) },
      { sku: '9DDDDDDDDDDD/0010', active: true, expires: secs(2027, 5, 5) },
      { sku: '9CCCCCCCCCCC/0010', active: false, expires: null },
    ]);
    expect(await createStoreProvider(invoke as never, IDS, NOW).restore()).toEqual({ ok: true, plan: 'family', expiresAt: '2027-05-05' });
    const none = vi.fn(async () => [{ sku: '9CCCCCCCCCCC/0010', active: false, expires: null }]);
    expect((await createStoreProvider(none as never, IDS, NOW).restore()).ok).toBe(false);
    const fail = vi.fn(async () => {
      throw new Error('not packaged');
    });
    expect((await createStoreProvider(fail as never, IDS, NOW).restore()).ok).toBe(false);
  });
});
