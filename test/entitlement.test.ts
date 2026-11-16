import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeTopic } from './helpers';
import { FREE_DAILY_WORDS, FREE_OPEN_BANDS, FREE_TOPICS_PER_BAND } from '@/config/pricing';

// Khoá ký giả lập cho test (không dùng khoá thật của sản phẩm)
const keys = await vi.hoisted(async () => {
  const c = await import('node:crypto');
  const { publicKey, privateKey } = c.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  return { c, privateKey, publicJwk: publicKey.export({ format: 'jwk' }) as JsonWebKey };
});

vi.mock('@/config/licensePublicKey', () => ({ LICENSE_PUBLIC_JWK: keys.publicJwk }));

const { EntitlementService } = await import('@/services/entitlementService');

const sign = (payload: Record<string, unknown>, tamper?: (p: Record<string, unknown>) => Record<string, unknown>) => {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = keys.c.sign('sha256', Buffer.from(body), { key: keys.privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  const outBody = tamper ? Buffer.from(JSON.stringify(tamper(payload))).toString('base64url') : body;
  return `WS1.${outBody}.${sig}`;
};

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-03-10T12:00:00'));
});

describe('khoá kích hoạt', () => {
  it('khoá trọn đời hợp lệ mở Pro', async () => {
    const r = await EntitlementService.activateKey(sign({ v: 1, t: 'lifetime', n: 'Test', i: 'a1' }));
    expect(r.ok).toBe(true);
    expect(EntitlementService.isPro()).toBe(true);
    expect(EntitlementService.get()).toMatchObject({ plan: 'lifetime', licensee: 'Test', source: 'license' });
  });

  it('cho phép khoá có xuống dòng / khoảng trắng khi dán', async () => {
    const key = sign({ v: 1, t: 'lifetime', i: 'a2' });
    const r = await EntitlementService.activateKey(`  ${key.slice(0, 30)}\n${key.slice(30)}  `);
    expect(r.ok).toBe(true);
  });

  it('từ chối khoá bị sửa nội dung (đổi yearly sang lifetime)', async () => {
    const forged = sign({ v: 1, t: 'yearly', e: '2027-01-01', i: 'a3' }, (p) => ({ ...p, t: 'lifetime' }));
    expect(await EntitlementService.activateKey(forged)).toEqual({ ok: false, reason: 'signature' });
    expect(EntitlementService.isPro()).toBe(false);
  });

  it('từ chối khoá ký bởi khoá khác', async () => {
    const other = keys.c.generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const body = Buffer.from(JSON.stringify({ v: 1, t: 'lifetime', i: 'x' })).toString('base64url');
    const sig = keys.c.sign('sha256', Buffer.from(body), { key: other.privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url');
    expect(await EntitlementService.activateKey(`WS1.${body}.${sig}`)).toEqual({ ok: false, reason: 'signature' });
  });

  it('từ chối sai định dạng', async () => {
    for (const bad of ['', 'abc', 'WS2.a.b', 'WS1.a', 'WS1.!!!.???']) {
      expect(await EntitlementService.activateKey(bad)).toEqual({ ok: false, reason: 'format' });
    }
  });

  it('từ chối khoá đã hết hạn nhưng nhận khoá còn hạn', async () => {
    expect(await EntitlementService.activateKey(sign({ v: 1, t: 'monthly', e: '2026-03-09', i: 'b1' }))).toEqual({ ok: false, reason: 'expired' });
    const ok = await EntitlementService.activateKey(sign({ v: 1, t: 'monthly', e: '2026-03-10', i: 'b2' }));
    expect(ok.ok).toBe(true);
  });
});

describe('hiệu lực Pro', () => {
  it('thuê bao hết hạn thì mất Pro, trọn đời thì không bao giờ hết', async () => {
    await EntitlementService.activateKey(sign({ v: 1, t: 'yearly', e: '2026-03-12', i: 'c1' }));
    expect(EntitlementService.isPro()).toBe(true);
    vi.setSystemTime(new Date('2026-03-13T00:30:00'));
    expect(EntitlementService.isPro()).toBe(false);

    await EntitlementService.activateKey(sign({ v: 1, t: 'lifetime', i: 'c2' }));
    vi.setSystemTime(new Date('2040-01-01T00:00:00'));
    expect(EntitlementService.isPro()).toBe(true);
  });

  it('mặc định là Free; dữ liệu hỏng cũng là Free', () => {
    expect(EntitlementService.isPro()).toBe(false);
    localStorage.setItem('study_voca_entitlement_v1', '{hỏng');
    expect(EntitlementService.isPro()).toBe(false);
  });

  it('revalidate thu hồi Pro khi localStorage bị sửa tay', async () => {
    localStorage.setItem('study_voca_entitlement_v1', JSON.stringify({ plan: 'lifetime', source: 'license', key: 'WS1.eyJ2IjoxfQ.AAAA' }));
    expect(EntitlementService.isPro()).toBe(true); // trước khi kiểm tra lại
    await EntitlementService.revalidate();
    expect(EntitlementService.isPro()).toBe(false);
  });

  it('revalidate giữ nguyên khoá hợp lệ', async () => {
    await EntitlementService.activateKey(sign({ v: 1, t: 'lifetime', i: 'd1' }));
    await EntitlementService.revalidate();
    expect(EntitlementService.isPro()).toBe(true);
  });

  it('gỡ khoá đưa về Free', async () => {
    await EntitlementService.activateKey(sign({ v: 1, t: 'lifetime', i: 'e1' }));
    EntitlementService.deactivate();
    expect(EntitlementService.isPro()).toBe(false);
  });

  it('mua hàng báo unavailable khi chưa gắn nhà cung cấp, và dùng provider khi có', async () => {
    EntitlementService.registerPurchaseProvider(null);
    expect(await EntitlementService.purchase('monthly')).toEqual({ ok: false, reason: 'unavailable' });
    EntitlementService.registerPurchaseProvider({
      purchase: async () => ({ ok: true, expiresAt: '2026-04-10' }),
      restore: async () => ({ ok: false }),
    });
    expect((await EntitlementService.purchase('monthly')).ok).toBe(true);
    expect(EntitlementService.get()).toMatchObject({ plan: 'monthly', source: 'store' });
    EntitlementService.registerPurchaseProvider(null);
  });
});

describe('giới hạn gói Free', () => {
  const topics = [
    ...Array.from({ length: 12 }, (_, i) => makeTopic(`a${i}`, '0-3.0')), // cấp nhập môn: mở hết
    ...Array.from({ length: 10 }, (_, i) => makeTopic(`b${i}`, '3.5-5.0')),
    ...Array.from({ length: 9 }, (_, i) => makeTopic(`c${i}`, '5.5-6.5')),
    makeTopic('custom-1', '3.5-5.0'),
  ];

  it('cấp nhập môn (0-3.0) miễn phí toàn bộ; các cấp còn lại khoá từ chủ đề thứ 9 trở đi; chủ đề tự nạp luôn mở', () => {
    expect(FREE_OPEN_BANDS).toEqual(['0-3.0']);
    expect(FREE_TOPICS_PER_BAND).toBe(8);
    const locked = EntitlementService.getLockedTopicIds(topics, false);
    expect([...locked].sort()).toEqual(['b8', 'b9', 'c8']);
    expect([...locked].some((id) => id.startsWith('a'))).toBe(false);
    expect(locked.has('custom-1')).toBe(false);
  });

  it('Pro không bị khoá gì', () => {
    expect(EntitlementService.getLockedTopicIds(topics, true).size).toBe(0);
  });

  it('số từ còn lại hôm nay', () => {
    expect(FREE_DAILY_WORDS).toBeGreaterThanOrEqual(40); // đủ rộng để vượt mục tiêu ngày (20)
    expect(EntitlementService.remainingToday(0, false)).toBe(FREE_DAILY_WORDS);
    expect(EntitlementService.remainingToday(7, false)).toBe(FREE_DAILY_WORDS - 7);
    expect(EntitlementService.remainingToday(999, false)).toBe(0);
    expect(EntitlementService.remainingToday(99, true)).toBe(Infinity);
  });
});
