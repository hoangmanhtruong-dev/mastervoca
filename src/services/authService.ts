import type { Session } from '@supabase/supabase-js';
import { getSupabase, isBackendConfigured } from '@/lib/core/supabase';
import { isAuthFeatureEnabled } from '@/config/features';
import { isValidNameParts } from '@/lib/core/displayNames';
import { SyncService } from '@/services/syncService';
import type { SignupMeta } from '@/lib/core/ageGate';

export type AuthStatus = 'unconfigured' | 'loading' | 'guest' | 'signedIn';

export interface AuthState {
  status: AuthStatus;
  userId?: string;
  email?: string;
  displayName?: string;
}

export type AuthErrorCode =
  | 'unconfigured'
  | 'invalid_email'
  | 'invalid_code'
  | 'rate_limited'
  | 'network'
  | 'captcha'
  | 'no_account'
  | 'email_send'
  | 'unknown';

export interface AuthResult {
  ok: boolean;
  error?: AuthErrorCode;
  /** Thông báo gốc của máy chủ (để chẩn đoán) */
  detail?: string;
}

const UNCONFIGURED: AuthState = { status: 'unconfigured' };
const INITIAL: AuthState = { status: isAuthFeatureEnabled() && isBackendConfigured ? 'loading' : 'unconfigured' };
let state: AuthState = INITIAL;
const listeners = new Set<() => void>();
let started = false;

const emit = (next: AuthState) => {
  state = next;
  listeners.forEach((l) => l());
};

/** Chuyển lỗi của Supabase thành mã lỗi ổn định để giao diện dịch */
const mapError = (err: { message?: string; status?: number } | null | undefined): AuthErrorCode => {
  const msg = (err?.message ?? '').toLowerCase();
  if (err?.status === 429 || msg.includes('rate limit') || msg.includes('too many') || msg.includes('seconds')) return 'rate_limited';
  if (msg.includes('captcha')) return 'captcha';
  if (msg.includes('sending') || msg.includes('smtp') || msg.includes('send email')) return 'email_send';
  if (msg.includes('signups not allowed') || msg.includes('user not found')) return 'no_account';
  if (msg.includes('fetch') || msg.includes('network') || msg.includes('failed to')) return 'network';
  if (msg.includes('invalid') && msg.includes('email')) return 'invalid_email';
  if (msg.includes('token') || msg.includes('otp') || msg.includes('expired') || msg.includes('invalid')) return 'invalid_code';
  return 'unknown';
};

async function loadProfile(session: Session | null): Promise<AuthState> {
  if (!session) return { status: 'guest' };
  const base: AuthState = { status: 'signedIn', userId: session.user.id, email: session.user.email ?? undefined };
  const sb = getSupabase();
  if (!sb) return base;
  try {
    const { data } = await sb.rpc('get_my_profile');
    const row = Array.isArray(data) ? data[0] : data;
    return { ...base, displayName: row?.display_name };
  } catch {
    return base;
  }
}

export const AuthService = {
  subscribe(cb: () => void) {
    listeners.add(cb);
    return () => {
      listeners.delete(cb);
    };
  },

  getSnapshot: (): AuthState => (isAuthFeatureEnabled() ? state : UNCONFIGURED),
  getServerSnapshot: (): AuthState => (isAuthFeatureEnabled() ? INITIAL : UNCONFIGURED),

  /** Gọi một lần khi app khởi động */
  async init() {
    if (!isAuthFeatureEnabled()) {
      emit(UNCONFIGURED);
      return;
    }
    if (started) return;
    started = true;
    const sb = getSupabase();
    if (!sb) return;
    const { data } = await sb.auth.getSession();
    emit(await loadProfile(data.session));
    sb.auth.onAuthStateChange((event, session) => {
      // Tránh gọi API Supabase ngay trong callback (nguy cơ deadlock): hoãn sang tick sau
      setTimeout(async () => emit(await loadProfile(session)), 0);
      if (event === 'SIGNED_OUT') SyncService.resetMeta();
    });
  },

  /** Bước 1: gửi mã 6 số tới email (create = tạo tài khoản mới, kèm năm sinh/xác nhận phụ huynh) */
  async sendCode(email: string, opts: { create?: boolean; captchaToken?: string; meta?: SignupMeta } = {}): Promise<AuthResult> {
    if (!isAuthFeatureEnabled()) return { ok: false, error: 'unconfigured' };
    const sb = getSupabase();
    if (!sb) return { ok: false, error: 'unconfigured' };
    const clean = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) return { ok: false, error: 'invalid_email' };
    try {
      const { error } = await sb.auth.signInWithOtp({
        email: clean,
        options: {
          // Đăng nhập không tự tạo tài khoản; chỉ luồng "Tạo tài khoản" (đã qua cổng tuổi) mới tạo
          shouldCreateUser: opts.create === true,
          ...(opts.captchaToken ? { captchaToken: opts.captchaToken } : {}),
          // Chỉ có tác dụng khi tạo tài khoản mới: lưu năm sinh và xác nhận của phụ huynh
          ...(opts.meta ? { data: { ...opts.meta } } : {}),
        },
      });
      if (error) console.warn('[auth] sendCode:', error.status, error.message);
      return error ? { ok: false, error: mapError(error), detail: error.message } : { ok: true };
    } catch {
      return { ok: false, error: 'network' };
    }
  },

  /** Bước 2: xác minh mã */
  async verifyCode(email: string, code: string): Promise<AuthResult> {
    if (!isAuthFeatureEnabled()) return { ok: false, error: 'unconfigured' };
    const sb = getSupabase();
    if (!sb) return { ok: false, error: 'unconfigured' };
    try {
      const { error } = await sb.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.replace(/\s+/g, ''), type: 'email' });
      return error ? { ok: false, error: mapError(error) } : { ok: true };
    } catch {
      return { ok: false, error: 'network' };
    }
  },

  async signOut() {
    if (!isAuthFeatureEnabled()) return;
    const sb = getSupabase();
    if (!sb) return;
    await sb.auth.signOut();
    emit({ status: 'guest' });
  },

  /**
   * Đổi tên hiển thị: chọn (tính từ, con vật) từ danh sách, hoặc truyền null cho cả hai để đổi ngẫu nhiên.
   * Máy chủ tự thêm 4 chữ số để không trùng.
   */
  async setDisplayName(adjective: string | null, animal: string | null): Promise<AuthResult> {
    if (!isAuthFeatureEnabled()) return { ok: false, error: 'unconfigured' };
    const sb = getSupabase();
    if (!sb) return { ok: false, error: 'unconfigured' };
    if ((adjective === null) !== (animal === null) || (adjective !== null && animal !== null && !isValidNameParts(adjective, animal))) {
      return { ok: false, error: 'unknown' };
    }
    try {
      const { data, error } = await sb.rpc('set_display_name', { p_adjective: adjective, p_animal: animal });
      if (error) return { ok: false, error: mapError(error) };
      emit({ ...state, displayName: typeof data === 'string' ? data : state.displayName });
      return { ok: true };
    } catch {
      return { ok: false, error: 'network' };
    }
  },

  /** Xoá tài khoản và toàn bộ dữ liệu trên máy chủ (dữ liệu trên máy này được giữ lại) */
  async deleteAccount(): Promise<AuthResult> {
    if (!isAuthFeatureEnabled()) return { ok: false, error: 'unconfigured' };
    const sb = getSupabase();
    if (!sb) return { ok: false, error: 'unconfigured' };
    try {
      const { error } = await sb.rpc('delete_my_account');
      if (error) return { ok: false, error: mapError(error) };
      await sb.auth.signOut();
      SyncService.resetMeta();
      emit({ status: 'guest' });
      return { ok: true };
    } catch {
      return { ok: false, error: 'network' };
    }
  },
};
