'use client';

import React, { useEffect, useState } from 'react';
import { useDialog } from '@/hooks/useDialog';
import { useLocale } from '@/i18n/LocaleProvider';
import { EntitlementService, Entitlement } from '@/services/entitlementService';
import { FAMILY_MAX_PROFILES, FREE_DAILY_WORDS, FREE_TOPICS_PER_BAND, PLAN_META, PRICES_VND, PaidPlan, RECOMMENDED_PLAN, formatVnd } from '@/config/pricing';
import { createPayosCheckout, isPayosConfigured, pollPayosLicense } from '@/services/payosService';
import { getActiveProfileId, getProfiles } from '@/lib/core/profiles';
import { Check, Crown, KeyRound, ShieldCheck, X } from 'lucide-react';

export type PaywallReason = 'manual' | 'topic' | 'daily' | 'endless' | 'game' | 'rescue' | 'report' | 'profiles';

interface PaywallModalProps {
  reason: PaywallReason;
  entitlement: Entitlement;
  isPro: boolean;
  onClose: () => void;
}

const PLANS: PaidPlan[] = ['monthly', 'yearly', 'lifetime', 'family'];

/** Cổng phụ huynh: phép nhân đơn giản để bé chưa tự mua được */
const newGate = () => ({ a: 6 + Math.floor(Math.random() * 4), b: 3 + Math.floor(Math.random() * 7) });

const activeProfileName = (): string => {
  try {
    return getProfiles().find((p) => p.id === getActiveProfileId())?.name ?? 'MasterVoca';
  } catch {
    return 'MasterVoca';
  }
};

export const PaywallModal: React.FC<PaywallModalProps> = ({ reason, entitlement, isPro, onClose }) => {
  const { t } = useLocale();
  const dialogRef = useDialog(onClose);
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'error' | 'info'; text: string } | null>(null);

  const [pending, setPending] = useState<{ plan: PaidPlan; a: number; b: number } | null>(null);
  const [gateInput, setGateInput] = useState('');
  const [gateError, setGateError] = useState(false);
  const [passed, setPassed] = useState(false);
  const [tab, setTab] = useState<'qr' | 'store'>('qr');
  const [order, setOrder] = useState<{ code: number; qrCode?: string; checkoutUrl?: string } | null>(null);
  const payosOn = isPayosConfigured();
  const money = formatVnd;

  // Tự động hỏi PayOS mỗi 5 giây cho đến khi nhận được khoá WS1.*
  useEffect(() => {
    if (!order) return;
    let stop = false;
    const id = setInterval(async () => {
      const r = await pollPayosLicense(order.code);
      if (stop || !r.paid || !r.licenseKey) return;
      stop = true;
      clearInterval(id);
      const act = await EntitlementService.activateKey(r.licenseKey);
      setOrder(null);
      setMsg(act.ok ? { type: 'ok', text: t('Cảm ơn bạn! Gói Pro đã được kích hoạt.') } : { type: 'error', text: t('Khoá không hợp lệ.') });
    }, 5000);
    return () => {
      stop = true;
      clearInterval(id);
    };
  }, [order, t]);

  const headline =
    reason === 'topic'
      ? t('Chủ đề này thuộc gói Pro')
      : reason === 'daily'
      ? t('Bạn đã dùng hết {n} từ miễn phí hôm nay', { n: FREE_DAILY_WORDS })
      : reason === 'endless'
      ? t('Sinh tồn vô tận dành cho gói Pro')
      : reason === 'game'
      ? t('Trò chơi này dành cho gói Pro')
      : reason === 'rescue'
      ? t('Ôn từ sắp quên không giới hạn dành cho gói Pro')
      : reason === 'report'
      ? t('Báo cáo trí nhớ tuần dành cho gói Pro')
      : reason === 'profiles'
      ? t('Thêm hồ sơ cần gói Pro hoặc Gia đình')
      : t('Mở khoá MasterVoca Pro');

  const planInfo: Record<PaidPlan, { name: string; period: string; note?: string }> = {
    lifetime: { name: t('Trọn đời'), period: t('mua 1 lần'), note: PLAN_META.lifetime.note },
    family: { name: t('Gia đình'), period: t('/ năm'), note: t('Tối đa {n} hồ sơ bé', { n: FAMILY_MAX_PROFILES }) },
    yearly: { name: 'Pro Năm', period: t('/ năm'), note: 'Tiết kiệm 41% · ~29.000đ/tháng' },
    monthly: { name: 'Pro Tháng', period: t('/ tháng') },
  };

  const features = [
    'Mở toàn bộ chủ đề Mẫu giáo & Tiểu học Lớp 1–5 (Band 0–4.5)',
    'Mở toàn bộ trò chơi, Trùm cuối tuần và Bản đồ phiêu lưu',
    'Không giới hạn số từ học & ôn tập mỗi ngày cho bé',
    'Không quảng cáo, dữ liệu học lưu ngay trên máy của bé',
  ];

  const startBuy = (plan: PaidPlan) => {
    setMsg(null);
    setGateInput('');
    setGateError(false);
    setPassed(false);
    setOrder(null);
    setPending({ plan, ...newGate() });
  };

  const verifyGate = () => {
    if (!pending) return;
    if (Number(gateInput.trim()) === pending.a * pending.b) {
      setGateError(false);
      setPassed(true);
    } else {
      setGateError(true);
      setGateInput('');
      setPending({ ...pending, ...newGate() });
    }
  };

  const payQr = async () => {
    if (!pending) return;
    setBusy(true);
    setMsg(null);
    const r = await createPayosCheckout(pending.plan, activeProfileName());
    setBusy(false);
    if (r.error || !r.orderCode) {
      setMsg({
        type: r.error === 'not-configured' ? 'info' : 'error',
        text:
          r.error === 'not-configured'
            ? 'Thanh toán VietQR tự động chưa được bật. Bạn có thể mua qua Microsoft Store hoặc nhập mã kích hoạt WS1.* bên dưới.'
            : 'Không tạo được mã VietQR. Vui lòng thử lại sau.',
      });
      return;
    }
    setOrder({ code: r.orderCode, qrCode: r.qrCode, checkoutUrl: r.checkoutUrl });
    setMsg({ type: 'info', text: 'Đang chờ thanh toán… ứng dụng tự kích hoạt trong khoảng 5 giây sau khi bạn chuyển khoản.' });
  };
  const buy = async (plan: PaidPlan) => {
    setBusy(true);
    setMsg(null);
    const r = await EntitlementService.purchase(plan);
    setBusy(false);
    if (r.ok) setMsg({ type: 'ok', text: t('Cảm ơn bạn! Gói Pro đã được kích hoạt.') });
    else if (r.reason === 'unavailable')
      setMsg({
        type: 'info',
        text: t('Thanh toán qua Microsoft Store sẽ khả dụng khi ứng dụng được phát hành trên Store. Nếu bạn đã có khoá kích hoạt, hãy nhập bên dưới.'),
      });
    else setMsg({ type: 'error', text: t('Giao dịch không thành công. Vui lòng thử lại.') });
  };

  const restore = async () => {
    setBusy(true);
    const r = await EntitlementService.restorePurchases();
    setBusy(false);
    if (r.ok) setMsg({ type: 'ok', text: t('Đã khôi phục giao dịch của bạn.') });
    else if (r.reason === 'unavailable') setMsg({ type: 'info', text: t('Khôi phục giao dịch chỉ khả dụng khi cài từ Microsoft Store.') });
    else setMsg({ type: 'error', text: t('Không tìm thấy giao dịch nào để khôi phục.') });
  };

  const activate = async () => {
    if (!key.trim()) return;
    setBusy(true);
    const r = await EntitlementService.activateKey(key);
    setBusy(false);
    if (r.ok) {
      setKey('');
      setMsg({ type: 'ok', text: t('Kích hoạt thành công! Cảm ơn bạn đã ủng hộ.') });
    } else {
      const map = {
        format: t('Khoá không đúng định dạng.'),
        signature: t('Khoá không hợp lệ.'),
        expired: t('Khoá này đã hết hạn.'),
        unsupported: t('Khoá này không được hỗ trợ.'),
      } as const;
      setMsg({ type: 'error', text: map[r.reason] });
    }
  };

  const planLabel = (p: Entitlement['plan']) =>
    p === 'monthly' ? t('Hàng tháng') : p === 'yearly' ? t('Hàng năm') : p === 'lifetime' ? t('Trọn đời') : p === 'family' ? t('Gia đình') : p === 'school' ? t('Giấy phép trường / trung tâm') : t('Miễn phí');

  const planGrid = (list: PaidPlan[]) => (
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        {list.map((p) => {
          const best = p === RECOMMENDED_PLAN;
          return (
            <div
              key={p}
              className={`relative flex flex-col rounded-2xl border-2 p-4 text-center ${best ? 'border-accent bg-soft' : 'border-line bg-surface'}`}
            >
              {planInfo[p].note && (
                <span className={`absolute -top-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10px] font-bold ${best ? 'bg-brand text-white' : 'bg-line text-muted'}`}>
                  {planInfo[p].note}
                </span>
              )}
              <div className="text-sm font-bold text-ink">{planInfo[p].name}{best ? ' ⭐' : ''}</div>
              <div className="mt-2 text-2xl font-extrabold tabular-nums text-brand">{money(PRICES_VND[p])}</div>
              <div className="text-xs text-muted">{planInfo[p].period}</div>
              <button
                disabled={busy}
                onClick={() => startBuy(p)}
                className={`mt-4 h-10 rounded-xl text-sm font-bold transition active:scale-[0.98] disabled:opacity-50 ${best ? 'bg-brand text-white hover:brightness-110' : 'border border-line bg-surface text-ink hover:bg-soft'}`}
              >
                {t('Chọn gói này')}
              </button>
            </div>
          );
        })}
      </div>
  );

  // Người đang dùng Pro vẫn thấy các gói nâng cấp (ví dụ trọn đời -> Gia đình để dùng cho nhiều hồ sơ)
  const upgradePlans: PaidPlan[] = !isPro || entitlement.plan === 'family' || entitlement.plan === 'school' ? [] : entitlement.plan === 'lifetime' ? ['family'] : entitlement.plan === 'yearly' ? ['lifetime', 'family'] : ['yearly', 'lifetime', 'family'];

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={t('Mở khoá MasterVoca Pro')}
      tabIndex={-1}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 outline-none backdrop-blur-sm"
    >
      <div className="relative max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-line bg-surface p-6 shadow-card sm:p-8">
        <button onClick={onClose} aria-label={t('Đóng')} className="absolute right-4 top-4 rounded-lg p-2 text-muted hover:bg-soft hover:text-ink">
          <X className="h-5 w-5" />
        </button>

        <div className="text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-sun text-[#262c57]">
            <Crown className="h-7 w-7" />
          </span>
          <h2 className="mt-4 text-2xl font-extrabold tracking-tight text-brand sm:text-3xl">{isPro ? t('Bạn đang dùng Pro') : headline}</h2>
          {!isPro && (
            <p className="mx-auto mt-2 max-w-md text-sm text-muted">
              {`Gói miễn phí: toàn bộ mục Bé học Mẫu giáo, ${FREE_TOPICS_PER_BAND} chủ đề đầu tiên của mỗi cấp và ${FREE_DAILY_WORDS} từ mỗi ngày.`}
            </p>
          )}
        </div>

        {isPro ? (
          <>
          <div className="mt-6 rounded-2xl border border-line bg-soft p-5 text-sm">
            <p className="font-bold text-ink">{planLabel(entitlement.plan)}</p>
            {entitlement.licensee && <p className="mt-1 text-muted">{entitlement.licensee}</p>}
            {entitlement.seats ? <p className="mt-1 text-muted">{t('Số chỗ: {n}', { n: entitlement.seats })}</p> : null}
            {entitlement.expiresAt ? (
              <p className="mt-1 text-muted">{t('Hết hạn: {date}', { date: entitlement.expiresAt })}</p>
            ) : (
              <p className="mt-1 text-muted">{t('Không giới hạn thời gian')}</p>
            )}
            {entitlement.source === 'license' && (
              <button
                onClick={() => EntitlementService.deactivate()}
                className="mt-4 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-bad hover:bg-bad/10"
              >
                {t('Gỡ khoá kích hoạt trên máy này')}
              </button>
            )}
          </div>
          {upgradePlans.length > 0 && (
            <section aria-label={t('Nâng cấp gói')} data-testid="paywall-upgrades" className="mt-6">
              <h3 className="mb-3 text-center text-sm font-bold text-ink">{t('Nâng cấp gói')}</h3>
              {planGrid(upgradePlans)}
            </section>
          )}
          </>
        ) : (
          <>
            <ul className="mx-auto mt-6 grid max-w-xl gap-2 text-sm text-ink sm:grid-cols-2">
              {features.map((f) => (
                <li key={f} className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-ok" />
                  <span>{f}</span>
                </li>
              ))}
            </ul>

            {planGrid(PLANS)}

            <div className="mt-2 text-center">
              <button onClick={restore} disabled={busy} className="text-xs font-semibold text-accent hover:underline">
                {t('Khôi phục giao dịch đã mua')}
              </button>
            </div>

            <details className="mt-6 border-t border-line pt-5">
              <summary className="flex cursor-pointer items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted">
                <KeyRound className="h-4 w-4 text-accent" />
                Nhập mã kích hoạt WS1.*
              </summary>
              <label htmlFor="license-key" className="mt-3 block text-xs text-muted">
                {t('Có khoá kích hoạt?')}
              </label>
              <div className="mt-2 flex gap-2">
                <input
                  id="license-key"
                  value={key}
                  onChange={(e) => setKey(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && activate()}
                  placeholder="WS1.xxxxxxxx.xxxxxxxx"
                  autoComplete="off"
                  spellCheck={false}
                  className="h-11 min-w-0 flex-1 rounded-xl border border-line bg-bg px-3 font-mono text-xs text-ink outline-none focus:border-accent"
                />
                <button
                  onClick={activate}
                  disabled={busy || !key.trim()}
                  className="h-11 rounded-xl bg-brand px-5 text-sm font-bold text-white disabled:opacity-40"
                >
                  {t('Kích hoạt')}
                </button>
              </div>
            </details>
          </>
        )}

        {pending && (
          <section aria-label="Thanh toán" data-testid="paywall-checkout" className="mt-6 rounded-2xl border border-line bg-soft p-4">
            <p className="text-center text-sm font-bold text-ink">
              {PLAN_META[pending.plan].name} · {money(PRICES_VND[pending.plan])} {PLAN_META[pending.plan].period}
            </p>
            {!passed ? (
              <div className="mt-3">
                <label htmlFor="parent-gate" className="flex items-center justify-center gap-2 text-sm font-semibold text-ink">
                  <ShieldCheck className="h-4 w-4 text-accent" />
                  Dành cho phụ huynh: {pending.a} × {pending.b} = ?
                </label>
                <div className="mt-2 flex justify-center gap-2">
                  <input
                    id="parent-gate"
                    inputMode="numeric"
                    autoComplete="off"
                    value={gateInput}
                    onChange={(e) => setGateInput(e.target.value.replace(/\D/g, '').slice(0, 3))}
                    onKeyDown={(e) => e.key === 'Enter' && verifyGate()}
                    aria-invalid={gateError}
                    aria-describedby={gateError ? 'parent-gate-error' : undefined}
                    className="h-11 w-24 rounded-xl border border-line bg-bg px-3 text-center text-ink outline-none focus:border-accent"
                  />
                  <button onClick={verifyGate} disabled={!gateInput.trim()} className="h-11 rounded-xl bg-brand px-5 text-sm font-bold text-white disabled:opacity-40">
                    Xác nhận
                  </button>
                </div>
                {gateError && (
                  <p id="parent-gate-error" role="alert" className="mt-2 text-center text-xs font-semibold text-bad">
                    Chưa đúng, thử phép tính mới nhé.
                  </p>
                )}
              </div>
            ) : (
              <div className="mt-3">
                <div role="tablist" className="mx-auto flex max-w-sm rounded-xl border border-line bg-surface p-1 text-xs font-bold">
                  <button role="tab" aria-selected={tab === 'qr'} onClick={() => setTab('qr')} className={`flex-1 rounded-lg px-2 py-2 ${tab === 'qr' ? 'bg-brand text-white' : 'text-muted'}`}>
                    VietQR (PayOS — tự động 5s)
                  </button>
                  <button role="tab" aria-selected={tab === 'store'} onClick={() => setTab('store')} className={`flex-1 rounded-lg px-2 py-2 ${tab === 'store' ? 'bg-brand text-white' : 'text-muted'}`}>
                    Microsoft Store
                  </button>
                </div>
                <div className="mt-3 text-center text-sm text-ink">
                  {tab === 'qr' ? (
                    order ? (
                      <div className="flex flex-col items-center gap-2">
                        {order.qrCode && /^(data:|https?:)/.test(order.qrCode) && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={order.qrCode} alt="Mã VietQR thanh toán" className="h-48 w-48 rounded-xl bg-white p-2" />
                        )}
                        {order.checkoutUrl && (
                          <a href={order.checkoutUrl} target="_blank" rel="noreferrer" className="text-xs font-semibold text-accent hover:underline">
                            Mở trang thanh toán VietQR
                          </a>
                        )}
                      </div>
                    ) : (
                      <button onClick={payQr} disabled={busy} className="h-11 rounded-xl bg-brand px-6 text-sm font-bold text-white disabled:opacity-50">
                        {payosOn ? 'Tạo mã VietQR' : 'Thanh toán VietQR'}
                      </button>
                    )
                  ) : (
                    <button onClick={() => buy(pending.plan)} disabled={busy} className="h-11 rounded-xl bg-brand px-6 text-sm font-bold text-white disabled:opacity-50">
                      Thanh toán qua Microsoft Store
                    </button>
                  )}
                </div>
              </div>
            )}
          </section>
        )}

        {msg && (
          <div
            role="status"
            className={`mt-4 rounded-xl p-3 text-sm ${msg.type === 'ok' ? 'bg-ok/10 text-ok' : msg.type === 'error' ? 'bg-bad/10 text-bad' : 'bg-soft text-ink'}`}
          >
            {msg.text}
          </div>
        )}
      </div>
    </div>
  );
};
