'use client';

import React, { useState } from 'react';
import { useDialog } from '@/hooks/useDialog';
import { useLocale } from '@/i18n/LocaleProvider';
import { EntitlementService, Entitlement } from '@/services/entitlementService';
import { FAMILY_MAX_PROFILES, FREE_DAILY_WORDS, FREE_TOPICS_PER_BAND, PRICES_VND, PaidPlan } from '@/config/pricing';
import { Check, Crown, KeyRound, X } from 'lucide-react';

export type PaywallReason = 'manual' | 'topic' | 'daily' | 'endless' | 'game' | 'rescue' | 'report' | 'profiles';

interface PaywallModalProps {
  reason: PaywallReason;
  entitlement: Entitlement;
  isPro: boolean;
  onClose: () => void;
}

const PLANS: PaidPlan[] = ['lifetime', 'family', 'yearly', 'monthly'];

export const PaywallModal: React.FC<PaywallModalProps> = ({ reason, entitlement, isPro, onClose }) => {
  const { t, locale } = useLocale();
  const dialogRef = useDialog(onClose);
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'error' | 'info'; text: string } | null>(null);

  const money = (n: number) => new Intl.NumberFormat(locale === 'vi' ? 'vi-VN' : 'en-US', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(n);
  const yearlySaving = Math.round((1 - PRICES_VND.yearly / (PRICES_VND.monthly * 12)) * 100);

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
    lifetime: { name: t('Trọn đời'), period: t('mua 1 lần'), note: t('Khuyên dùng · Không thuê bao') },
    family: { name: t('Gia đình'), period: t('/ năm'), note: t('Tối đa {n} hồ sơ bé', { n: FAMILY_MAX_PROFILES }) },
    yearly: { name: t('Hàng năm'), period: t('/ năm'), note: t('Tiết kiệm {n}%', { n: yearlySaving }) },
    monthly: { name: t('Hàng tháng'), period: t('/ tháng') },
  };

  const features = [
    t('Mở toàn bộ từ vựng Mẫu giáo & Tiểu học Lớp 1–5 (Band 0–4.5)'),
    t('Mở toàn bộ trò chơi: Trùm cuối tuần, Bản đồ phiêu lưu, Vườn từ vựng, Sinh tồn'),
    t('Không giới hạn số từ học & ôn tập mỗi ngày cho bé'),
    t('Mua đứt 1 lần trên Microsoft Store, dùng lâu dài cho bé 0–10 tuổi'),
  ];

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
          const best = p === 'lifetime';
          return (
            <div
              key={p}
              className={`relative flex flex-col rounded-2xl border-2 p-4 text-center ${best ? 'border-accent bg-soft' : 'border-line bg-surface'}`}
            >
              {planInfo[p].note && (
                <span className={`absolute -top-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10px] font-bold ${best ? 'bg-sun text-[#262c57]' : 'bg-line text-muted'}`}>
                  {planInfo[p].note}
                </span>
              )}
              <div className="text-sm font-bold text-ink">{planInfo[p].name}</div>
              <div className="mt-2 text-2xl font-extrabold tabular-nums text-brand">{money(PRICES_VND[p])}</div>
              <div className="text-xs text-muted">{planInfo[p].period}</div>
              <button
                disabled={busy}
                onClick={() => buy(p)}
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
              {t('Gói miễn phí: toàn bộ cấp Khởi đầu, {topics} chủ đề đầu tiên của mỗi cấp còn lại và {words} từ mỗi ngày.', { topics: FREE_TOPICS_PER_BAND, words: FREE_DAILY_WORDS })}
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
              {msg && (
                <p role="status" className="mt-3 text-center text-xs font-semibold text-muted">
                  {msg.text}
                </p>
              )}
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

            <div className="mt-6 border-t border-line pt-5">
              <label htmlFor="license-key" className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted">
                <KeyRound className="h-4 w-4 text-accent" />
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
            </div>
          </>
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
