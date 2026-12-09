'use client';

import React, { useEffect, useState } from 'react';
import { REMINDER_TIMES, reminderPrefs } from '@/lib/core/reminders';
import { notifyPermission, requestNotifyPermission, type NotifyPermission } from '@/services/notifyService';
import { useIslandPrefs } from '@/components/island/panels';
import { setIslandPrefs } from '@/lib/core/islandPrefs';
import { useDialog } from '@/hooks/useDialog';
import type { UserStats } from '@/types/vocab';
import { StorageService } from '@/services/storageService';
import { soundService } from '@/services/soundService';
import { useLocale } from '@/i18n/LocaleProvider';
import { LegalModal } from '@/components/modals/LegalModal';
import { AccountPanel } from '@/components/settings/AccountPanel';
import type { AuthState } from '@/services/authService';
import type { SyncStatus } from '@/services/syncService';
import type { Entitlement } from '@/services/entitlementService';
import { applyThemePref, getThemePref, type ThemePref } from '@/lib/core/theme';
import { DAILY_GOAL_OPTIONS, DEFAULT_SPEECH_RATE, SPEECH_RATE_OPTIONS, withDailyGoal } from '@/lib/core/prefs';
import { LEGAL } from '@/config/legal';
import { isAuthFeatureEnabled, isProFeatureEnabled } from '@/config/features';
import pkg from '../../../package.json';
import {
  Crown,
  Database,
  GraduationCap,
  Info,
  Mail,
  Monitor,
  Moon,
  Palette,
  PlusCircle,
  RotateCcw,
  ShieldCheck,
  Sun,
  UserRound,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';

export type SettingsSection = 'account' | 'learning' | 'sound' | 'appearance' | 'data' | 'pro' | 'about';

interface SettingsModalProps {
  stats: UserStats;
  onStatsUpdate: (stats: UserStats) => void;
  onOpenBackup: () => void;
  onOpenCustomVocab: () => void;
  onClose: () => void;
  /** Mục mở sẵn (ví dụ bấm hồ sơ thì mở Tài khoản) */
  initialSection?: SettingsSection;
  auth: AuthState;
  /** Hồ sơ của trẻ: không đăng nhập, không đồng bộ */
  accountLocked?: boolean;
  syncStatus: SyncStatus;
  lastSyncedAt: number | null;
  onSyncNow: () => void;
  entitlement: Entitlement;
  onOpenPaywall: () => void;
}

const Row: React.FC<{ label: string; hint?: string; children: React.ReactNode }> = ({ label, hint, children }) => (
  <div className="flex flex-col justify-between gap-3 rounded-[26px] bg-soft p-5 sm:flex-row sm:items-center">
    <div className="min-w-0">
      <p className="text-sm font-bold text-ink">{label}</p>
      {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
    </div>
    <div className="shrink-0">{children}</div>
  </div>
);

/** Nhóm nút chọn một trong nhiều giá trị */
function Segmented<T extends string | number>({ value, options, onChange, label }: { value: T; options: { id: T; label: React.ReactNode }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap rounded-full bg-surface p-1">
      {options.map((o) => (
        <button
          key={String(o.id)}
          type="button"
          onClick={() => onChange(o.id)}
          aria-pressed={value === o.id}
          className={`flex h-10 min-h-[40px] items-center justify-center gap-1.5 rounded-full px-3.5 text-xs font-bold transition active:scale-95 ${
            value === o.id ? 'bg-[#2B5CFF] text-white shadow-sm' : 'text-muted hover:text-ink'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Công tắc bật/tắt kiểu macOS */
const Toggle: React.FC<{ checked: boolean; onChange: (v: boolean) => void; label: string }> = ({ checked, onChange, label }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onClick={() => onChange(!checked)}
    className={`relative h-8 w-[52px] shrink-0 rounded-full transition-colors ${checked ? 'bg-[#30D158]' : 'bg-line'}`}
  >
    <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-[24px]' : 'translate-x-1'}`} />
  </button>
);

const actionBtn =
  'flex h-12 min-h-[44px] items-center justify-center gap-2 rounded-full bg-surface px-5 text-sm font-bold text-ink shadow-sm transition hover:brightness-105 active:scale-95';

/** Cài đặt kiểu macOS: cột mục bên trái, nội dung bên phải. Gồm Tài khoản, Học tập, Âm thanh, Giao diện, Dữ liệu, Gói Pro, Giới thiệu. */
export const SettingsModal: React.FC<SettingsModalProps> = ({
  stats,
  onStatsUpdate,
  onOpenBackup,
  onOpenCustomVocab,
  onClose,
  initialSection = 'account',
  auth,
  accountLocked = false,
  syncStatus,
  lastSyncedAt,
  onSyncNow,
  entitlement,
  onOpenPaywall,
}) => {
  const dialogRef = useDialog(onClose);
  const { t, locale, setLocale } = useLocale();
  const authEnabled = isAuthFeatureEnabled();
  const proEnabled = isProFeatureEnabled();
  const resolveSection = (requested: SettingsSection): SettingsSection => {
    if (requested === 'account' && !authEnabled) return 'learning';
    if (requested === 'pro' && !proEnabled) return 'learning';
    return requested;
  };
  const [section, setSection] = useState<SettingsSection>(() => resolveSection(initialSection));
  const islandPrefs = useIslandPrefs();
  const [theme, setThemeState] = useState<ThemePref>(() => getThemePref());
  const [showLegal, setShowLegal] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const reminder = reminderPrefs(stats);
  const [notifyPerm, setNotifyPerm] = useState<NotifyPermission>('default');
  useEffect(() => {
    let alive = true;
    void notifyPermission().then((p) => {
      if (alive) setNotifyPerm(p);
    });
    return () => {
      alive = false;
    };
  }, []);
  const reminderHint =
    notifyPerm === 'denied'
      ? t('Thông báo đang bị chặn. Hãy cho phép thông báo của MasterVoca trong cài đặt Windows hoặc trình duyệt.')
      : notifyPerm === 'unsupported'
      ? t('Thiết bị này chưa hỗ trợ thông báo.')
      : t('Thông báo từ sắp quên khi app đang mở hoặc thu nhỏ. Hồ sơ của trẻ không nhận thông báo.');

  const save = (patch: Partial<UserStats>) => {
    const updated = { ...stats, ...patch };
    StorageService.saveStats(updated);
    onStatsUpdate(updated);
  };

  const setTheme = (pref: ThemePref) => {
    applyThemePref(pref);
    setThemeState(pref);
  };

  const setSound = (on: boolean) => {
    soundService.setSoundEnabled(on);
    save({ soundEnabled: on });
  };

  const resetProgress = () => {
    const fresh = StorageService.getDefaultStats();
    // Giữ lại các lựa chọn cài đặt, chỉ xoá tiến độ học
    const kept: UserStats = {
      ...fresh,
      soundEnabled: stats.soundEnabled,
      keySound: stats.keySound,
      dailyGoal: stats.dailyGoal,
      voiceAccent: stats.voiceAccent,
      speechRate: stats.speechRate,
      autoSpeak: stats.autoSpeak,
      reduceMotion: stats.reduceMotion,
    };
    if (kept.daily && stats.dailyGoal) kept.daily = { ...kept.daily, goal: stats.dailyGoal };
    StorageService.saveStats(kept);
    onStatsUpdate(kept);
    setConfirmReset(false);
  };

  const sections: { id: SettingsSection; label: string; icon: React.ReactNode }[] = [
    ...(authEnabled ? [{ id: 'account' as const, label: t('Tài khoản'), icon: <UserRound className="h-4 w-4" /> }] : []),
    { id: 'learning', label: t('Học tập'), icon: <GraduationCap className="h-4 w-4" /> },
    { id: 'sound', label: t('Âm thanh & giọng đọc'), icon: <Volume2 className="h-4 w-4" /> },
    { id: 'appearance', label: t('Giao diện'), icon: <Palette className="h-4 w-4" /> },
    { id: 'data', label: t('Dữ liệu'), icon: <Database className="h-4 w-4" /> },
    ...(proEnabled ? [{ id: 'pro' as const, label: t('Gói Pro'), icon: <Crown className="h-4 w-4" /> }] : []),
    { id: 'about', label: t('Giới thiệu'), icon: <Info className="h-4 w-4" /> },
  ];
  const current = sections.find((s) => s.id === section) ?? sections[0];
  const isPro = entitlement.plan !== 'free';
  const planName: Record<string, string> = {
    free: t('Miễn phí'),
    monthly: t('Pro theo tháng'),
    yearly: t('Pro theo năm'),
    lifetime: t('Pro trọn đời'),
    school: t('Gói trường học'),
  };

  return (
    <>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={t('Cài đặt')} tabIndex={-1} className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 outline-none backdrop-blur-sm sm:p-6">
        <div className="relative flex h-[min(720px,94vh)] w-full max-w-4xl flex-col overflow-hidden rounded-[32px] border border-white/15 bg-surface/95 text-ink shadow-2xl backdrop-blur-xl sm:flex-row">
          {/* Cột mục bên trái (điện thoại: dải chip cuộn ngang) */}
          <nav aria-label={t('Mục cài đặt')} className="shrink-0 border-line/60 bg-soft/70 sm:w-60 sm:border-r">
            <div className="flex items-center justify-between px-5 pb-2 pt-5 sm:px-6 sm:pt-6">
              <h2 className="text-2xl font-extrabold tracking-[-0.03em]">{t('Cài đặt')}</h2>
              <button type="button" onClick={onClose} aria-label={t('Đóng')} className="flex h-10 w-10 items-center justify-center rounded-full bg-surface transition hover:brightness-105 active:scale-95 sm:hidden">
                <X aria-hidden className="h-5 w-5" />
              </button>
            </div>
            <ul className="flex gap-1.5 overflow-x-auto px-4 pb-3 sm:flex-col sm:gap-0.5 sm:overflow-visible sm:px-3 sm:pb-6">
              {sections.map((s) => (
                <li key={s.id} className="shrink-0">
                  <button
                    type="button"
                    onClick={() => setSection(s.id)}
                    aria-current={section === s.id ? 'page' : undefined}
                    className={`flex w-full items-center gap-2.5 whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-semibold transition sm:rounded-xl ${
                      section === s.id ? 'bg-[#2B5CFF] text-white shadow-sm' : 'text-ink hover:bg-surface'
                    }`}
                  >
                    {s.icon}
                    {s.label}
                  </button>
                </li>
              ))}
            </ul>
          </nav>

          {/* Nội dung mục đang chọn */}
          <section aria-label={current.label} className="flex min-h-0 flex-1 flex-col">
            <div className="flex items-center justify-between px-6 pb-2 pt-6 max-sm:hidden">
              <h3 className="text-xl font-extrabold tracking-tight">{current.label}</h3>
              <button type="button" onClick={onClose} aria-label={t('Đóng')} className="flex h-10 w-10 items-center justify-center rounded-full bg-soft transition hover:brightness-110 active:scale-95">
                <X aria-hidden className="h-5 w-5" />
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 pb-6 pt-2 sm:px-6">
              {authEnabled && section === 'account' && accountLocked && (
                <p role="status" className="rounded-[22px] bg-surface p-5 text-[14px] font-medium text-muted">
                  {t('Hồ sơ này chỉ lưu trên máy, không đăng nhập và không đồng bộ. Hãy chuyển sang hồ sơ của bố mẹ để quản lý tài khoản.')}
                </p>
              )}
              {authEnabled && section === 'account' && !accountLocked && (
                <AccountPanel auth={auth} syncStatus={syncStatus} lastSyncedAt={lastSyncedAt} onSyncNow={onSyncNow} onOpenLegal={() => setShowLegal(true)} />
              )}

              {section === 'learning' && (
                <>
                  <Row label={t('Mục tiêu mỗi ngày')} hint={t('Số từ cần học hoặc ôn mỗi ngày để giữ chuỗi.')}>
                    <Segmented
                      label={t('Mục tiêu mỗi ngày')}
                      value={stats.dailyGoal ?? stats.daily?.goal ?? 20}
                      onChange={(g) => {
                        const updated = withDailyGoal(stats, g);
                        StorageService.saveStats(updated);
                        onStatsUpdate(updated);
                      }}
                      options={DAILY_GOAL_OPTIONS.map((g) => ({ id: g as number, label: t('{n} từ', { n: g }) }))}
                    />
                  </Row>
                  <Row label={t('Nhắc ôn mỗi ngày')} hint={reminderHint}>
                    <Toggle
                      label={t('Nhắc ôn mỗi ngày')}
                      checked={reminder.enabled}
                      onChange={async (v) => {
                        save({ reminder: { ...reminder, enabled: v } });
                        if (v) setNotifyPerm(await requestNotifyPermission());
                      }}
                    />
                  </Row>
                  {reminder.enabled && (
                    <>
                      <Row label={t('Giờ nhắc')}>
                        <Segmented label={t('Giờ nhắc')} value={reminder.time} onChange={(v) => save({ reminder: { ...reminder, time: v } })} options={REMINDER_TIMES.map((h) => ({ id: h as string, label: h }))} />
                      </Row>
                      <Row label={t('Nhắc xem báo cáo tuần (Chủ nhật)')} hint={proEnabled ? t('Dành cho gói Pro.') : t('Tóm tắt tiến độ ghi nhớ mỗi cuối tuần.')}>
                        <Toggle label={t('Nhắc xem báo cáo tuần (Chủ nhật)')} checked={reminder.weekly} onChange={(v) => save({ reminder: { ...reminder, weekly: v } })} />
                      </Row>
                    </>
                  )}
                  <Row label={t('Tự phát âm khi xem thẻ')} hint={t('Đọc to từ mới mỗi khi chuyển thẻ flashcard.')}>
                    <Toggle label={t('Tự phát âm khi xem thẻ')} checked={stats.autoSpeak !== false} onChange={(v) => save({ autoSpeak: v })} />
                  </Row>
                </>
              )}

              {section === 'sound' && (
                <>
                  <Row label={t('Âm thanh')}>
                    <Segmented
                      label={t('Âm thanh')}
                      value={stats.soundEnabled ? 'on' : 'off'}
                      onChange={(v) => setSound(v === 'on')}
                      options={[
                        { id: 'on', label: <><Volume2 className="h-4 w-4" />{t('Bật')}</> },
                        { id: 'off', label: <><VolumeX className="h-4 w-4" />{t('Tắt')}</> },
                      ]}
                    />
                  </Row>
                  <Row label={t('Âm gõ phím')} hint={t('Tiếng tách khi gõ trong các trò chơi, như bàn phím cơ.')}>
                    <Segmented
                      label={t('Âm gõ phím')}
                      value={stats.keySound ?? 'off'}
                      onChange={(v) => {
                        save({ keySound: v });
                        if (v !== 'off') soundService.playKeyClick(v);
                      }}
                      options={[
                        { id: 'off', label: t('Không') },
                        { id: 'soft', label: t('Êm') },
                        { id: 'clicky', label: t('Bàn phím cơ') },
                      ]}
                    />
                  </Row>
                  <Row label={t('Giọng đọc')}>
                    <Segmented
                      label={t('Giọng đọc')}
                      value={stats.voiceAccent ?? 'en-US'}
                      onChange={(v) => save({ voiceAccent: v })}
                      options={[
                        { id: 'en-US', label: t('Anh - Mỹ') },
                        { id: 'en-GB', label: t('Anh - Anh') },
                      ]}
                    />
                  </Row>
                  <Row label={t('Tốc độ đọc')}>
                    <Segmented
                      label={t('Tốc độ đọc')}
                      value={stats.speechRate ?? DEFAULT_SPEECH_RATE}
                      onChange={(v) => save({ speechRate: v })}
                      options={SPEECH_RATE_OPTIONS.map((r) => ({ id: r as number, label: r === 0.75 ? t('Chậm') : r === 0.9 ? t('Vừa') : t('Nhanh') }))}
                    />
                  </Row>
                  <button
                    type="button"
                    onClick={() => soundService.speakWord('Hello, nice to meet you', stats.voiceAccent ?? 'en-US', stats.speechRate ?? DEFAULT_SPEECH_RATE)}
                    className={`${actionBtn} w-full bg-soft`}
                  >
                    <Volume2 className="h-4 w-4 text-[var(--accent)]" />
                    {t('Nghe thử')}
                  </button>
                </>
              )}

              {section === 'appearance' && (
                <>
                  <Row label={t('Chế độ màu')}>
                    <Segmented
                      label={t('Giao diện')}
                      value={theme}
                      onChange={setTheme}
                      options={[
                        { id: 'light', label: <><Sun className="h-4 w-4" />{t('Sáng')}</> },
                        { id: 'dark', label: <><Moon className="h-4 w-4" />{t('Tối')}</> },
                        { id: 'system', label: <><Monitor className="h-4 w-4" />{t('Hệ thống')}</> },
                      ]}
                    />
                  </Row>
                  <Row label={t('Ngôn ngữ giao diện')} hint={t('Sẽ hỗ trợ thêm ngôn ngữ ở các phiên bản sau.')}>
                    <Segmented label={t('Ngôn ngữ giao diện')} value={locale} onChange={setLocale} options={[{ id: 'vi', label: 'Tiếng Việt' }, { id: 'en', label: 'English' }]} />
                  </Row>
                  <Row label={t('Giảm chuyển động')} hint={t('Tắt bớt hiệu ứng động nếu thấy rối mắt hoặc máy chậm.')}>
                    <Toggle label={t('Giảm chuyển động')} checked={stats.reduceMotion === true} onChange={(v) => save({ reduceMotion: v })} />
                  </Row>
                  <Row label={t('Chất lượng đồ hoạ')} hint={t('Tự động sẽ hạ hiệu ứng khi máy chạy pin để mát và mượt hơn.')}>
                    <Segmented
                      label={t('Chất lượng đồ hoạ')}
                      value={stats.graphicsQuality ?? 'auto'}
                      onChange={(v) => save({ graphicsQuality: v as 'auto' | 'high' | 'eco' })}
                      options={[
                        { id: 'auto', label: t('Tự động') },
                        { id: 'high', label: t('Cao') },
                        { id: 'eco', label: t('Tiết kiệm pin') },
                      ]}
                    />
                  </Row>
                  <Row label={t('Tai thỏ tự mở khi rê chuột')} hint={t('Tắt thì chỉ mở khi bấm.')}>
                    <Toggle label={t('Tai thỏ tự mở khi rê chuột')} checked={islandPrefs.hover} onChange={(v) => setIslandPrefs({ hover: v })} />
                  </Row>
                  <Row label={t('Đồng hồ 12 giờ')}>
                    <Toggle label={t('Đồng hồ 12 giờ')} checked={islandPrefs.hour12} onChange={(v) => setIslandPrefs({ hour12: v })} />
                  </Row>
                </>
              )}

              {section === 'data' && (
                <>
                  <div className="grid gap-2.5 rounded-[26px] bg-soft p-5 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenBackup();
                      }}
                      className={actionBtn}
                    >
                      <Database className="h-4 w-4 text-[var(--accent)]" />
                      {t('Sao lưu / Khôi phục')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenCustomVocab();
                      }}
                      className={actionBtn}
                    >
                      <PlusCircle className="h-4 w-4 text-[var(--accent)]" />
                      {t('Nạp bộ từ mới')}
                    </button>
                  </div>
                  <div className="rounded-[26px] bg-soft p-5">
                    <p className="text-sm font-bold text-ink">{t('Đặt lại tiến độ')}</p>
                    <p className="mt-0.5 text-xs text-muted">{t('Xoá XP, chuỗi ngày, từ đã thuộc và lịch sử trên máy này. Cài đặt được giữ lại. Nên sao lưu trước.')}</p>
                    {!confirmReset ? (
                      <button type="button" onClick={() => setConfirmReset(true)} className="mt-3 flex h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold text-bad transition hover:bg-bad/10">
                        <RotateCcw className="h-4 w-4" />
                        {t('Đặt lại tiến độ')}
                      </button>
                    ) : (
                      <div className="mt-3 flex gap-2">
                        <button type="button" onClick={resetProgress} className="h-10 flex-1 rounded-full bg-bad text-sm font-bold text-white">
                          {t('Xoá tiến độ')}
                        </button>
                        <button type="button" onClick={() => setConfirmReset(false)} className="h-10 flex-1 rounded-full bg-surface text-sm font-semibold text-ink">
                          {t('Huỷ')}
                        </button>
                      </div>
                    )}
                  </div>
                </>
              )}

              {proEnabled && section === 'pro' && (
                <div className="rounded-[26px] bg-soft p-5">
                  <p className="widget-label">{t('Gói hiện tại')}</p>
                  <p data-testid="settings-plan" className={`mt-1 text-2xl font-extrabold ${isPro ? 'text-[#2B5CFF]' : 'text-ink'}`}>
                    {planName[entitlement.plan] ?? entitlement.plan}
                  </p>
                  {entitlement.expiresAt && <p className="mt-1 text-xs text-muted">{t('Hết hạn: {date}', { date: entitlement.expiresAt })}</p>}
                  {entitlement.licensee && <p className="mt-1 text-xs text-muted">{entitlement.licensee}</p>}
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenPaywall();
                    }}
                    className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#2B5CFF] text-sm font-bold text-white transition hover:brightness-110 active:scale-95"
                  >
                    <Crown className="h-4 w-4" />
                    {isPro ? t('Quản lý gói / nhập khoá') : t('Nâng cấp hoặc nhập khoá kích hoạt')}
                  </button>
                </div>
              )}

              {section === 'about' && (
                <>
                  <div className="rounded-[26px] bg-soft p-5">
                    <p className="text-lg font-extrabold">MasterVoca</p>
                    <p className="mt-0.5 text-xs text-muted">
                      {t('Phiên bản {v}', { v: pkg.version })} · {LEGAL.publisher}
                    </p>
                    <p className="mt-3 text-xs leading-relaxed text-muted">
                      {t('Học từ vựng phản xạ cho người học tiếng Anh từ Band 0 đến 8.0 · Dữ liệu lưu ngay trên máy của bạn')}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-muted">
                      {t('Các cấp độ Band là quy ước tham khảo, không liên kết với hay được chứng nhận bởi bất kỳ kỳ thi nào.')}
                    </p>
                  </div>
                  <div className="grid gap-2.5 rounded-[26px] bg-soft p-5 sm:grid-cols-2">
                    <button type="button" onClick={() => setShowLegal(true)} className={actionBtn}>
                      <ShieldCheck className="h-4 w-4 text-[var(--accent)]" />
                      {t('Quyền riêng tư & Điều khoản')}
                    </button>
                    <a href={`mailto:${LEGAL.supportEmail}`} className={actionBtn}>
                      <Mail className="h-4 w-4 text-[var(--accent)]" />
                      {t('Liên hệ hỗ trợ')}
                    </a>
                  </div>
                </>
              )}
            </div>
          </section>
        </div>
      </div>
      {showLegal && <LegalModal onClose={() => setShowLegal(false)} />}
    </>
  );
};
