'use client';

import React, { useState } from 'react';
import { useLocale } from '@/i18n/LocaleProvider';
import { AuthService, type AuthErrorCode, type AuthState } from '@/services/authService';
import { NAME_ADJECTIVES, NAME_ANIMALS, parseName } from '@/lib/core/displayNames';
import type { SyncStatus } from '@/services/syncService';
import {
  accountEligibility,
  ageFromBirthYear,
  birthYearOptions,
  buildSignupMeta,
  isEmail,
  MIN_ACCOUNT_AGE,
  PARENT_CONSENT_UNDER,
} from '@/lib/core/ageGate';
import { TURNSTILE_SITE_KEY, TurnstileWidget } from '@/components/settings/TurnstileWidget';
import { Check, Cloud, CloudOff, Dices, Loader2, LogOut, Mail, RefreshCw, Trash2 } from 'lucide-react';

interface AccountPanelProps {
  auth: AuthState;
  syncStatus: SyncStatus;
  lastSyncedAt: number | null;
  onSyncNow: () => void;
  onOpenLegal: () => void;
}

type Mode = 'signin' | 'signup';
type Step = 'form' | 'code';

const card = 'rounded-[26px] bg-soft p-5';
const inputCls = 'h-11 w-full rounded-2xl border border-line bg-surface px-3.5 text-sm text-ink outline-none transition focus:border-[#2B5CFF]';
const primaryBtn =
  'flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#2B5CFF] px-5 text-sm font-bold text-white transition hover:brightness-110 active:scale-95 disabled:opacity-40';
const labelCls = 'text-xs font-bold uppercase tracking-wider text-muted';

/** Tài khoản trong Cài đặt: đăng nhập / tạo tài khoản bằng email + mã OTP, cổng tuổi 10+, captcha, tên hiển thị, đồng bộ */
export const AccountPanel: React.FC<AccountPanelProps> = ({ auth, syncStatus, lastSyncedAt, onSyncNow, onOpenLegal }) => {
  const { t, locale } = useLocale();
  const [mode, setMode] = useState<Mode>('signin');
  const [step, setStep] = useState<Step>('form');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [birthYear, setBirthYear] = useState<number | ''>('');
  const [parentEmail, setParentEmail] = useState('');
  const [parentOk, setParentOk] = useState(false);
  const [termsOk, setTermsOk] = useState(false);
  const [captcha, setCaptcha] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);
  const initial = parseName(auth.displayName);
  const [adjective, setAdjective] = useState<string>(initial?.[0] ?? '');
  const [animal, setAnimal] = useState<string>(initial?.[1] ?? '');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'error'; text: string; detail?: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const age = birthYear === '' ? null : ageFromBirthYear(birthYear);
  const eligibility = age === null ? null : accountEligibility(age);
  const needsCaptcha = TURNSTILE_SITE_KEY !== '';
  const captchaReady = !needsCaptcha || captcha !== null;

  const errorText = (e: AuthErrorCode | undefined): string => {
    switch (e) {
      case 'unconfigured':
        return t('Tính năng tài khoản chưa được cấu hình.');
      case 'invalid_email':
        return t('Email không hợp lệ.');
      case 'invalid_code':
        return t('Mã không đúng hoặc đã hết hạn.');
      case 'rate_limited':
        return t('Bạn thao tác quá nhanh. Vui lòng đợi một lúc rồi thử lại.');
      case 'network':
        return t('Không có kết nối mạng. Vui lòng thử lại.');
      case 'captcha':
        return t('Xác minh chống robot chưa đạt. Vui lòng thử lại.');
      case 'email_send':
        return t('Máy chủ không gửi được email. Kiểm tra cấu hình SMTP trong Supabase.');
      case 'no_account':
        return t('Email này chưa có tài khoản. Chọn "Tạo tài khoản".');
      default:
        return t('Có lỗi xảy ra. Vui lòng thử lại.');
    }
  };

  const run = async (fn: () => Promise<{ ok: boolean; error?: AuthErrorCode; detail?: string }>, onOk: () => void) => {
    setBusy(true);
    setMsg(null);
    const r = await fn();
    setBusy(false);
    if (r.ok) onOk();
    else setMsg({ type: 'error', text: errorText(r.error), detail: r.detail });
  };

  const switchMode = (m: Mode) => {
    setMode(m);
    setStep('form');
    setMsg(null);
  };

  const canSubmitSignup =
    isEmail(email) &&
    termsOk &&
    eligibility !== null &&
    eligibility !== 'too_young' &&
    (eligibility !== 'needs_parent' || (isEmail(parentEmail) && parentOk && parentEmail.trim().toLowerCase() !== email.trim().toLowerCase()));

  const sendCode = () =>
    run(
      () =>
        AuthService.sendCode(
          email,
          mode === 'signup'
            ? {
                create: true,
                captchaToken: captcha ?? undefined,
                meta: buildSignupMeta(birthYear as number, eligibility === 'needs_parent' ? parentEmail : null),
              }
            : { captchaToken: captcha ?? undefined }
        ),
      () => {
        setStep('code');
        setMsg({ type: 'ok', text: t('Đã gửi mã 6 số tới email của bạn.') });
      }
    ).finally(() => setCaptchaReset((n) => n + 1));

  const verify = () =>
    run(
      () => AuthService.verifyCode(email, code),
      () => {
        setCode('');
        setMsg({ type: 'ok', text: t('Đăng nhập thành công!') });
      }
    );

  const saveName = (random: boolean) =>
    run(
      () => AuthService.setDisplayName(random ? null : adjective, random ? null : animal),
      () => setMsg({ type: 'ok', text: t('Đã lưu tên hiển thị.') })
    );

  const remove = () =>
    run(
      () => AuthService.deleteAccount(),
      () => {
        setConfirmDelete(false);
        setMsg({ type: 'ok', text: t('Đã xoá tài khoản và dữ liệu trên máy chủ.') });
      }
    );

  const syncLabel: Record<SyncStatus, string> = {
    idle: t('Chưa đồng bộ'),
    syncing: t('Đang đồng bộ…'),
    ok: lastSyncedAt ? t('Đã đồng bộ lúc {time}', { time: new Date(lastSyncedAt).toLocaleTimeString() }) : t('Đã đồng bộ'),
    error: t('Đồng bộ lỗi, sẽ thử lại'),
    offline: t('Đang offline, sẽ đồng bộ khi có mạng'),
  };

  const status = msg && (
    <div role="status" className={`rounded-2xl p-3 text-sm ${msg.type === 'ok' ? 'bg-ok/10 text-ok' : 'bg-bad/10 text-bad'}`}>
      {msg.text}
      {msg.detail && <span className="mt-1 block break-words font-mono text-[11px] opacity-75">{msg.detail}</span>}
    </div>
  );

  if (auth.status === 'unconfigured') return <p className={`${card} text-sm text-muted`}>{t('Tính năng tài khoản chưa được cấu hình.')}</p>;

  if (auth.status === 'loading')
    return (
      <p className={`${card} flex items-center gap-2 text-sm text-muted`}>
        <Loader2 className="h-4 w-4 animate-spin" /> {t('Đang tải…')}
      </p>
    );

  if (auth.status === 'signedIn')
    return (
      <div className="space-y-3">
        <div className={card}>
          <p className={labelCls}>{t('Đã đăng nhập:')}</p>
          <p className="mt-1 truncate text-base font-bold text-ink">{auth.email}</p>
          <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-surface px-3.5 py-2.5 text-sm">
            <span className="flex min-w-0 items-center gap-2 text-ink">
              {syncStatus === 'offline' || syncStatus === 'error' ? (
                <CloudOff className="h-4 w-4 shrink-0 text-bad" />
              ) : syncStatus === 'syncing' ? (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-accent" />
              ) : syncStatus === 'ok' ? (
                <Check className="h-4 w-4 shrink-0 text-ok" />
              ) : (
                <Cloud className="h-4 w-4 shrink-0 text-muted" />
              )}
              <span className="truncate">{syncLabel[syncStatus]}</span>
            </span>
            <button type="button" onClick={onSyncNow} disabled={syncStatus === 'syncing'} className="flex shrink-0 items-center gap-1 font-semibold text-accent hover:underline disabled:opacity-40">
              <RefreshCw className="h-3.5 w-3.5" />
              {t('Đồng bộ ngay')}
            </button>
          </div>
        </div>

        <div className={card}>
          <p className={labelCls}>{t('Tên hiển thị (công khai trên bảng xếp hạng)')}</p>
          <p className="mt-1 text-lg font-extrabold text-[#2B5CFF]">{auth.displayName ?? '—'}</p>
          <div className="mt-3 flex gap-2">
            <select aria-label={t('Tính từ')} value={adjective} onChange={(e) => setAdjective(e.target.value)} className={inputCls}>
              <option value="">{t('Tính từ')}</option>
              {NAME_ADJECTIVES.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
            <select aria-label={t('Con vật')} value={animal} onChange={(e) => setAnimal(e.target.value)} className={inputCls}>
              <option value="">{t('Con vật')}</option>
              {NAME_ANIMALS.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>
          <div className="mt-2 flex gap-2">
            <button type="button" onClick={() => void saveName(false)} disabled={busy || !adjective || !animal} className={primaryBtn}>
              {t('Lưu')}
            </button>
            <button
              type="button"
              onClick={() => void saveName(true)}
              disabled={busy}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-surface text-sm font-semibold text-ink transition hover:brightness-105 active:scale-95 disabled:opacity-40"
            >
              <Dices className="h-4 w-4" />
              {t('Đổi ngẫu nhiên')}
            </button>
          </div>
          <p className="mt-2 text-xs text-muted">{t('Tên được tạo từ danh sách có sẵn để bảo vệ quyền riêng tư; không thể nhập tên tự do.')}</p>
        </div>

        {status}

        <div className={`${card} flex flex-col gap-2`}>
          <button type="button" onClick={() => void AuthService.signOut()} className="flex h-11 items-center justify-center gap-2 rounded-full bg-surface text-sm font-semibold text-ink transition hover:brightness-105 active:scale-95">
            <LogOut className="h-4 w-4" />
            {t('Đăng xuất')}
          </button>
          {!confirmDelete ? (
            <button type="button" onClick={() => setConfirmDelete(true)} className="flex h-11 items-center justify-center gap-2 rounded-full text-sm font-semibold text-bad transition hover:bg-bad/10">
              <Trash2 className="h-4 w-4" />
              {t('Xoá tài khoản')}
            </button>
          ) : (
            <div className="rounded-2xl border border-bad/40 bg-bad/10 p-3 text-sm">
              <p className="text-ink">{t('Xoá vĩnh viễn tài khoản và dữ liệu trên máy chủ (tiến độ, bảng xếp hạng). Dữ liệu trên máy này được giữ lại. Không thể hoàn tác.')}</p>
              <div className="mt-3 flex gap-2">
                <button type="button" onClick={() => void remove()} disabled={busy} className="h-10 flex-1 rounded-full bg-bad text-sm font-bold text-white disabled:opacity-50">
                  {t('Xoá vĩnh viễn')}
                </button>
                <button type="button" onClick={() => setConfirmDelete(false)} className="h-10 flex-1 rounded-full bg-surface text-sm font-semibold text-ink">
                  {t('Huỷ')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );

  // Khách: đăng nhập hoặc tạo tài khoản
  return (
    <div className="space-y-3">
      <p className="px-1 text-sm leading-relaxed text-muted">
        {t('Đăng nhập để đồng bộ tiến độ giữa các máy và lên bảng xếp hạng. Không bắt buộc: bạn vẫn dùng đầy đủ app khi không đăng nhập.')}
      </p>

      <div role="tablist" aria-label={t('Tài khoản')} className="flex rounded-full bg-soft p-1">
        {(['signin', 'signup'] as Mode[]).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => switchMode(m)}
            className={`h-10 flex-1 rounded-full text-sm font-bold transition ${mode === m ? 'bg-[#2B5CFF] text-white shadow-sm' : 'text-muted hover:text-ink'}`}
          >
            {m === 'signin' ? t('Đăng nhập') : t('Tạo tài khoản')}
          </button>
        ))}
      </div>

      {step === 'form' ? (
        <form
          className={`${card} space-y-3`}
          onSubmit={(e) => {
            e.preventDefault();
            void sendCode();
          }}
        >
          <div className="space-y-1.5">
            <label htmlFor="acc-email" className={labelCls}>
              Email
            </label>
            <input id="acc-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="ban@example.com" className={inputCls} />
          </div>

          {mode === 'signup' && (
            <>
              <div className="space-y-1.5">
                <label htmlFor="acc-birth" className={labelCls}>
                  {t('Năm sinh')}
                </label>
                <select
                  id="acc-birth"
                  value={birthYear}
                  onChange={(e) => setBirthYear(e.target.value ? Number(e.target.value) : '')}
                  className={inputCls}
                >
                  <option value="">{t('Chọn năm sinh')}</option>
                  {birthYearOptions().map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>

              {eligibility === 'too_young' && (
                <p data-testid="age-too-young" className="rounded-2xl bg-[#FF9F0A]/12 p-3 text-xs leading-relaxed text-ink">
                  {t('Tài khoản dành cho người từ {age} tuổi. Bé vẫn dùng đầy đủ app và chế độ Bé học mà không cần tài khoản.', { age: MIN_ACCOUNT_AGE })}
                </p>
              )}

              {eligibility === 'needs_parent' && (
                <div data-testid="parent-consent" className="space-y-2 rounded-2xl bg-surface p-3">
                  <p className="text-xs leading-relaxed text-muted">
                    {t('Bạn dưới {age} tuổi: cần cha mẹ hoặc người giám hộ đồng ý trước khi tạo tài khoản.', { age: PARENT_CONSENT_UNDER })}
                  </p>
                  <label htmlFor="acc-parent" className={labelCls}>
                    {t('Email phụ huynh')}
                  </label>
                  <input id="acc-parent" type="email" value={parentEmail} onChange={(e) => setParentEmail(e.target.value)} placeholder="phuhuynh@example.com" className={inputCls} />
                  <label className="flex cursor-pointer items-start gap-2 text-xs leading-relaxed text-ink">
                    <input type="checkbox" checked={parentOk} onChange={(e) => setParentOk(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-[#2B5CFF]" />
                    <span>{t('Tôi là cha mẹ/người giám hộ và đồng ý cho con tạo tài khoản theo Chính sách quyền riêng tư.')}</span>
                  </label>
                </div>
              )}

              <label className="flex cursor-pointer items-start gap-2 text-xs leading-relaxed text-muted">
                <input type="checkbox" checked={termsOk} onChange={(e) => setTermsOk(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-[#2B5CFF]" />
                <span>
                  {t('Tôi đồng ý với')}{' '}
                  <button type="button" onClick={onOpenLegal} className="font-semibold text-accent hover:underline">
                    {t('Quyền riêng tư & Điều khoản')}
                  </button>
                  .
                </span>
              </label>
            </>
          )}

          <TurnstileWidget onToken={setCaptcha} resetKey={captchaReset} language={locale} />

          <button
            type="submit"
            disabled={busy || !captchaReady || (mode === 'signin' ? !isEmail(email) : !canSubmitSignup)}
            className={primaryBtn}
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}
            {mode === 'signin' ? t('Gửi mã đăng nhập') : t('Gửi mã xác nhận email')}
          </button>
        </form>
      ) : (
        <form
          className={`${card} space-y-3`}
          onSubmit={(e) => {
            e.preventDefault();
            void verify();
          }}
        >
          <label htmlFor="acc-code" className={labelCls}>
            {t('Mã xác nhận')} ({email})
          </label>
          <input
            id="acc-code"
            inputMode="numeric"
            autoComplete="one-time-code"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/[^0-9]/g, '').slice(0, 10))}
            placeholder="123456"
            className={`${inputCls} text-center font-mono text-lg tracking-[0.4em]`}
          />
          <button type="submit" disabled={busy || code.length < 6} className={primaryBtn}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {t('Xác nhận')}
          </button>
          <button
            type="button"
            onClick={() => {
              setStep('form');
              setCode('');
              setMsg(null);
            }}
            className="w-full text-xs font-semibold text-accent hover:underline"
          >
            {t('Dùng email khác / gửi lại mã')}
          </button>
        </form>
      )}

      {status}
    </div>
  );
};
