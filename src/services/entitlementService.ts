import { Topic } from '@/types/vocab';
import { LICENSE_PUBLIC_JWK } from '@/config/licensePublicKey';
import { isProFeatureEnabled } from '@/config/features';
import { FAMILY_MAX_PROFILES, FREE_DAILY_WORDS, FREE_EXAM_TOPICS_PER_EXAM, FREE_MAX_PROFILES, FREE_OPEN_BANDS, FREE_TOPICS_PER_BAND, PRO_MAX_PROFILES, PaidPlan } from '@/config/pricing';

export type Plan = 'free' | PaidPlan | 'school';

export interface Entitlement {
  plan: Plan;
  /** YYYY-MM-DD, chỉ có với monthly / yearly / school có hạn */
  expiresAt?: string;
  licensee?: string;
  seats?: number;
  /** Nguồn mở khoá: khoá kích hoạt hay mua qua Store */
  source?: 'license' | 'store';
  /** Khoá kích hoạt gốc (để kiểm tra lại chữ ký khi khởi động) */
  key?: string;
}

interface LicensePayload {
  v: number;
  t: 'monthly' | 'yearly' | 'lifetime' | 'school' | 'family';
  e?: string;
  n?: string;
  s?: number;
  i: string;
}

export type ActivationResult =
  | { ok: true; entitlement: Entitlement }
  | { ok: false; reason: 'format' | 'signature' | 'expired' | 'unsupported' };

/** Nhà cung cấp mua hàng (ví dụ Microsoft Store qua cầu nối Tauri/Rust) */
export interface PurchaseProvider {
  purchase(plan: PaidPlan): Promise<{ ok: boolean; expiresAt?: string; error?: string }>;
  restore(): Promise<{ ok: boolean; plan?: PaidPlan; expiresAt?: string; error?: string }>;
}

const STORAGE_KEY = 'study_voca_entitlement_v1';
const EVENT = 'study-voca-entitlement';

const FREE: Entitlement = { plan: 'free' };
const FREE_ACCESS_ENTITLEMENT: Entitlement = { plan: 'lifetime', source: 'license', licensee: 'MasterVoca Free Access' };
/** Mô hình Freemium cho phụ huynh (0–10 tuổi); chỉ mở khoá sẵn khi truyền NEXT_PUBLIC_UNLOCK_ALL=1 */
const UNLOCK_ALL = process.env.NEXT_PUBLIC_UNLOCK_ALL === '1' && process.env.NODE_ENV !== 'test';
const getDefaultEntitlement = (): Entitlement => {
  if (!isProFeatureEnabled()) return FREE_ACCESS_ENTITLEMENT;
  return UNLOCK_ALL ? { plan: 'lifetime', source: 'license', licensee: 'MasterVoca Pro' } : FREE;
};

const todayLocal = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const b64uToBytes = (s: string): Uint8Array<ArrayBuffer> => {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};

let provider: PurchaseProvider | null = null;

export class EntitlementService {
  /** Gắn nhà cung cấp mua hàng (Store). Chưa gắn thì purchase() trả về 'unavailable'. */
  public static registerPurchaseProvider(p: PurchaseProvider | null) {
    provider = p;
  }

  public static hasPurchaseProvider(): boolean {
    return provider !== null;
  }

  /** Chuỗi JSON thô trong localStorage - dùng làm snapshot cho useSyncExternalStore */
  public static getRaw(): string {
    if (typeof window === 'undefined') return '';
    try {
      return localStorage.getItem(STORAGE_KEY) ?? '';
    } catch {
      return '';
    }
  }

  public static parse(raw: string): Entitlement {
    if (!isProFeatureEnabled()) return FREE_ACCESS_ENTITLEMENT;
    if (!raw) return getDefaultEntitlement();
    try {
      const e = JSON.parse(raw) as Entitlement;
      return e && typeof e.plan === 'string' ? e : getDefaultEntitlement();
    } catch {
      return getDefaultEntitlement();
    }
  }

  public static get(): Entitlement {
    return this.parse(this.getRaw());
  }

  public static isPro(e: Entitlement = this.get()): boolean {
    if (!isProFeatureEnabled()) return true;
    if (e.plan === 'free') return false;
    if (e.plan === 'lifetime') return true;
    if (e.expiresAt) return e.expiresAt >= todayLocal();
    return e.plan === 'school'; // school không có hạn (hiếm) vẫn hợp lệ
  }

  /** Số hồ sơ tối đa trên máy theo gói: Free 2, Pro 3, Gia đình 5 */
  public static maxProfiles(e: Entitlement = this.get()): number {
    if (!isProFeatureEnabled()) return FAMILY_MAX_PROFILES;
    if (!this.isPro(e)) return FREE_MAX_PROFILES;
    return e.plan === 'family' ? FAMILY_MAX_PROFILES : PRO_MAX_PROFILES;
  }

  private static save(e: Entitlement) {
    try {
      if (e.plan === 'free') localStorage.removeItem(STORAGE_KEY);
      else localStorage.setItem(STORAGE_KEY, JSON.stringify(e));
    } catch {
      // ignore
    }
    window.dispatchEvent(new Event(EVENT));
  }

  public static subscribe(cb: () => void): () => void {
    const onStorage = (ev: StorageEvent) => {
      if (ev.key === STORAGE_KEY || ev.key === null) cb();
    };
    window.addEventListener(EVENT, cb);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(EVENT, cb);
      window.removeEventListener('storage', onStorage);
    };
  }

  /** Kiểm tra chữ ký ECDSA P-256 của khoá kích hoạt, trả về payload nếu hợp lệ */
  private static async verifyKey(key: string): Promise<LicensePayload | 'format' | 'signature'> {
    const parts = key.trim().split('.');
    if (parts.length !== 3 || parts[0] !== 'WS1') return 'format';
    try {
      const payload = JSON.parse(new TextDecoder().decode(b64uToBytes(parts[1]))) as LicensePayload;
      if (payload.v !== 1 || !['monthly', 'yearly', 'lifetime', 'school', 'family'].includes(payload.t)) return 'format';
      const pub = await crypto.subtle.importKey('jwk', LICENSE_PUBLIC_JWK, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
      const ok = await crypto.subtle.verify(
        { name: 'ECDSA', hash: 'SHA-256' },
        pub,
        b64uToBytes(parts[2]),
        new TextEncoder().encode(parts[1])
      );
      return ok ? payload : 'signature';
    } catch {
      return 'format';
    }
  }

  public static async activateKey(rawKey: string): Promise<ActivationResult> {
    const key = rawKey.replace(/\s+/g, '');
    const res = await this.verifyKey(key);
    if (typeof res === 'string') return { ok: false, reason: res };
    if (res.t !== 'lifetime' && res.e && res.e < todayLocal()) return { ok: false, reason: 'expired' };
    const entitlement: Entitlement = {
      plan: res.t,
      expiresAt: res.e,
      licensee: res.n,
      seats: res.s,
      source: 'license',
      key,
    };
    this.save(entitlement);
    return { ok: true, entitlement };
  }

  /** Khởi động: kiểm tra lại chữ ký của khoá đã lưu, thu hồi nếu bị sửa tay trong localStorage */
  public static async revalidate(): Promise<void> {
    if (!isProFeatureEnabled()) return;
    const e = this.get();
    if (e.plan === 'free' || e.source !== 'license') return;
    if (!e.key) return this.save(FREE);
    const res = await this.verifyKey(e.key);
    if (typeof res === 'string' || res.t !== e.plan || res.e !== e.expiresAt) this.save(FREE);
  }

  public static async purchase(plan: PaidPlan): Promise<{ ok: boolean; reason?: 'unavailable' | 'failed'; error?: string }> {
    if (!provider) return { ok: false, reason: 'unavailable' };
    try {
      const r = await provider.purchase(plan);
      if (!r.ok) return { ok: false, reason: 'failed', error: r.error };
      this.save({ plan, expiresAt: r.expiresAt, source: 'store' });
      return { ok: true };
    } catch (err) {
      return { ok: false, reason: 'failed', error: String(err) };
    }
  }

  public static async restorePurchases(): Promise<{ ok: boolean; reason?: 'unavailable' | 'none' }> {
    if (!provider) return { ok: false, reason: 'unavailable' };
    const r = await provider.restore();
    if (!r.ok || !r.plan) return { ok: false, reason: 'none' };
    this.save({ plan: r.plan, expiresAt: r.expiresAt, source: 'store' });
    return { ok: true };
  }

  public static deactivate() {
    this.save(FREE);
  }

  // ---------- Giới hạn gói Free ----------

  /** Chủ đề bị khoá: ở cấp không thuộc FREE_OPEN_BANDS, chủ đề hệ thống vượt quá FREE_TOPICS_PER_BAND. Chủ đề tự nạp luôn miễn phí. */
  public static getLockedTopicIds(topics: Topic[], pro: boolean, unlockedExams: ReadonlySet<string> = new Set()): Set<string> {
    const locked = new Set<string>();
    if (pro) return locked;
    const perBand = new Map<string, number>();
    const perExam = new Map<string, number>();
    for (const t of topics) {
      // Bộ luyện thi: chỉ vài chủ đề đầu của mỗi kỳ thi miễn phí, đếm riêng với các cấp độ
      if (t.exam) {
        if (unlockedExams.has(t.exam)) continue; // bộ từ chuyên ngành đã mua bằng XP
        const k = perExam.get(t.exam) ?? 0;
        if (k >= FREE_EXAM_TOPICS_PER_EXAM) locked.add(t.id);
        perExam.set(t.exam, k + 1);
        continue;
      }
      if (t.id.startsWith('custom-') || FREE_OPEN_BANDS.includes(t.band)) continue;
      const n = perBand.get(t.band) ?? 0;
      if (n >= FREE_TOPICS_PER_BAND) locked.add(t.id);
      perBand.set(t.band, n + 1);
    }
    return locked;
  }

  /** Số từ còn được hạ hôm nay (Infinity với Pro) */
  public static remainingToday(killsToday: number, pro: boolean): number {
    return pro ? Infinity : Math.max(0, FREE_DAILY_WORDS - killsToday);
  }
}
