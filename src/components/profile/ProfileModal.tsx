'use client';

import React, { useState } from 'react';
import { useDialog } from '@/hooks/useDialog';
import { useLocale } from '@/i18n/LocaleProvider';
import { AGE_GROUPS, MAX_NAME, MAX_PROFILES, OWNER_ID, type AgeGroup, type Profile, type World } from '@/lib/core/profiles';
import { isAuthFeatureEnabled, isProFeatureEnabled } from '@/config/features';
import { Mascot } from '@/components/widgets/Mascot';
import { AlertCircle, Check, Plus, Trash2, X } from 'lucide-react';

interface ProfileModalProps {
  profiles: Profile[];
  activeId: string;
  /** Lần đầu mở app (chưa có hồ sơ nào): chỉ hiện biểu mẫu tạo hồ sơ chính */
  welcome?: boolean;
  onSwitch: (id: string) => void;
  onCreate: (input: { name: string; world: World }) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
  /** Số hồ sơ tối đa theo gói hiện tại (mặc định: trần cứng) */
  maxProfiles?: number;
  /** Khi đã đủ hồ sơ của gói: mở bảng nâng cấp */
  onUpgrade?: () => void;
}

const WORLD_TEXT: Record<World, { title: string; desc: string }> = {
  kid: { title: 'Bé học', desc: 'Chạm vào hình để nghe và học từ, không cần gõ phím' },
  arena: { title: 'Đấu trường', desc: 'Trò chơi, nhiệm vụ mỗi ngày và thử thách' },
  warrior: { title: 'Chiến binh', desc: 'Lộ trình theo mục tiêu, luyện thi, độ nhớ' },
};

/** Quản lý hồ sơ trên một máy: đổi, thêm, xoá; cũng là màn chào mừng lần đầu (chọn tên và nhóm tuổi) */
export const ProfileModal: React.FC<ProfileModalProps> = ({ profiles, activeId, welcome = false, onSwitch, onCreate, onDelete, onClose, maxProfiles = MAX_PROFILES, onUpgrade }) => {
  const { t, locale } = useLocale();
  const dialogRef = useDialog(onClose);
  const [adding, setAdding] = useState(welcome || profiles.length === 0);
  const [name, setName] = useState('');
  const [touched, setTouched] = useState(false);
  const [age, setAge] = useState<AgeGroup['id']>('teen');
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const proEnabled = isProFeatureEnabled();
  const authEnabled = isAuthFeatureEnabled();
  const world = AGE_GROUPS.find((g) => g.id === age)!.world;
  const canAdd = profiles.length < MAX_PROFILES;
  // Đã đủ hồ sơ của gói nhưng chưa chạm trần cứng: mời nâng cấp
  const needUpgrade = proEnabled && canAdd && profiles.length >= maxProfiles && !!onUpgrade;
  const btn = 'inline-flex h-11 items-center justify-center gap-2 rounded-full px-5 text-[14px] font-semibold transition active:scale-95 disabled:opacity-40';

  const trimmed = name.trim();
  const isDuplicate = trimmed.length > 0 && profiles.some((p) => p.name.trim().toLowerCase() === trimmed.toLowerCase());
  const nameError = isDuplicate
    ? locale === 'en'
      ? 'This profile name already exists. Please choose another name.'
      : 'Tên hồ sơ này đã tồn tại. Vui lòng chọn tên khác.'
    : (touched || name.length > 0) && !trimmed
      ? locale === 'en'
        ? 'Please enter a profile name (cannot be empty or spaces only).'
        : 'Vui lòng nhập tên hồ sơ (không để trống hoặc chỉ gồm khoảng trắng).'
      : null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!trimmed || isDuplicate) return;
    onCreate({ name: trimmed, world });
    setName('');
    setTouched(false);
    setAdding(false);
  };

  return (
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={welcome ? t('Chào mừng đến MasterVoca') : t('Hồ sơ người học')} tabIndex={-1} className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm outline-none sm:items-center sm:p-4">
      <div className="flex max-h-[94vh] w-full max-w-lg flex-col overflow-hidden rounded-t-[36px] bg-bg text-ink shadow-2xl sm:rounded-[36px]">
        <div className="flex items-start justify-between gap-3 px-6 pb-3 pt-6 sm:px-8 sm:pt-8">
          {welcome && <Mascot mood="wave" size={72} className="shrink-0" />}
          <div className="min-w-0 flex-1">
            <p className="widget-label">{welcome ? t('Bắt đầu') : t('Hồ sơ')}</p>
            <h2 className="mt-1 text-[28px] font-extrabold leading-tight tracking-[-0.03em]">{welcome ? t('Chào mừng đến MasterVoca') : t('Ai đang học?')}</h2>
            {welcome && <p className="mt-1 text-[14px] font-medium text-muted">{t('Cho mình biết tên và độ tuổi để chọn đúng cách học.')}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label={t('Đóng')} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface transition hover:bg-soft active:scale-95">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-3 overflow-y-auto px-6 pb-6 pt-2 sm:px-8 sm:pb-8">
          {profiles.length > 0 && (
            <ul className="space-y-2" aria-label={t('Danh sách hồ sơ')}>
              {profiles.map((p) => {
                const active = p.id === activeId;
                return (
                  <li key={p.id} data-testid="profile-row" data-active={active} className={`flex items-center gap-3 rounded-[22px] p-3 ${active ? 'bg-[var(--pill-on-bg)] text-[var(--pill-on-fg)]' : 'bg-surface'}`}>
                    <button type="button" onClick={() => onSwitch(p.id)} aria-current={active ? 'true' : undefined} className="flex min-w-0 flex-1 items-center gap-3 rounded-[16px] text-left">
                      <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/80 text-[22px]">
                        {p.avatar}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-[16px] font-bold">{p.name}</span>
                        <span className={`block truncate text-[12px] font-medium ${active ? 'opacity-80' : 'text-muted'}`}>{t(WORLD_TEXT[p.world].title)}</span>
                      </span>
                      {active && <Check aria-hidden className="ml-auto h-5 w-5 shrink-0" />}
                    </button>
                    {p.id !== OWNER_ID &&
                      (confirmId === p.id ? (
                        <button type="button" data-testid="confirm-delete" onClick={() => { onDelete(p.id); setConfirmId(null); }} className="h-9 shrink-0 rounded-full bg-[#FF453A] px-3 text-[12px] font-bold text-white">
                          {t('Xoá hẳn?')}
                        </button>
                      ) : (
                        <button type="button" onClick={() => setConfirmId(p.id)} aria-label={t('Xoá hồ sơ {name}', { name: p.name })} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted transition hover:bg-soft hover:text-ink">
                          <Trash2 aria-hidden className="h-4 w-4" />
                        </button>
                      ))}
                  </li>
                );
              })}
            </ul>
          )}

          {adding ? (
            <form onSubmit={submit} className="space-y-4 rounded-[26px] bg-surface p-5" data-testid="profile-form">
              <label className="block">
                <span className="flex items-center justify-between text-[13px] font-semibold text-muted">
                  <span>{t('Tên hiển thị')}</span>
                  <span className="tabular-nums text-[11px]">{trimmed.length}/{MAX_NAME}</span>
                </span>
                <input
                  data-testid="profile-name"
                  value={name}
                  maxLength={MAX_NAME}
                  aria-invalid={nameError ? 'true' : undefined}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (!touched) setTouched(true);
                  }}
                  onBlur={() => setTouched(true)}
                  autoFocus
                  placeholder={t('Ví dụ: Minh')}
                  className={`mt-1.5 h-12 w-full rounded-[16px] bg-soft px-4 text-[16px] font-semibold outline-none placeholder:font-medium placeholder:text-muted focus:ring-2 ${nameError ? 'ring-2 ring-bad focus:ring-bad' : 'focus:ring-[var(--accent)]'}`}
                />
                {nameError && (
                  <p data-testid="profile-name-error" role="alert" className="mt-1.5 flex items-center gap-1.5 text-[12px] font-semibold text-bad">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden />
                    <span>{nameError}</span>
                  </p>
                )}
              </label>
              <fieldset>
                <legend className="text-[13px] font-semibold text-muted">{t('Độ tuổi')}</legend>
                <div role="radiogroup" aria-label={t('Độ tuổi')} className="mt-1.5 grid grid-cols-4 gap-2">
                  {AGE_GROUPS.map((g) => (
                    <button key={g.id} type="button" role="radio" aria-checked={age === g.id} data-testid={`age-${g.id}`} onClick={() => setAge(g.id)} className={`h-11 rounded-full text-[14px] font-bold tabular-nums transition active:scale-95 ${age === g.id ? 'bg-[var(--pill-on-bg)] text-[var(--pill-on-fg)]' : 'bg-soft text-muted hover:text-ink'}`}>
                      {g.label}
                    </button>
                  ))}
                </div>
              </fieldset>
              <div data-testid="world-note" className="rounded-[18px] bg-soft px-4 py-3">
                <p className="text-[14px] font-bold">{t(WORLD_TEXT[world].title)}</p>
                <p className="mt-0.5 text-[12px] font-medium text-muted">{t(WORLD_TEXT[world].desc)}</p>
                {world !== 'warrior' && authEnabled && <p className="mt-1.5 text-[12px] font-medium text-muted">{t('Hồ sơ của trẻ chỉ lưu trên máy này, không đăng nhập, không bảng xếp hạng công khai.')}</p>}
              </div>
              <div className="flex gap-2">
                {!welcome && profiles.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setAdding(false);
                      setName('');
                      setTouched(false);
                    }}
                    className={`${btn} bg-soft`}
                  >
                    {t('Huỷ')}
                  </button>
                )}
                <button type="submit" data-testid="profile-create" disabled={!trimmed || isDuplicate} className={`${btn} flex-1 bg-[#2B5CFF] text-white shadow-[0_8px_22px_-8px_rgba(43,92,255,0.8)] hover:brightness-110`}>
                  {welcome ? t('Bắt đầu học') : t('Tạo hồ sơ')}
                </button>
              </div>
            </form>
          ) : canAdd ? (
            <button
              type="button"
              data-testid="profile-add"
              onClick={() => {
                if (needUpgrade) {
                  onUpgrade?.();
                } else {
                  setTouched(false);
                  setAdding(true);
                }
              }}
              className={`${btn} w-full bg-surface`}
            >
              <Plus aria-hidden className="h-4 w-4" />
              {needUpgrade ? t('Thêm hồ sơ (cần Pro hoặc Gia đình)') : t('Thêm hồ sơ')}
            </button>
          ) : (
            <div
              data-testid="profile-limit-alert"
              role="status"
              className="flex items-start gap-2.5 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-[13px] font-semibold text-amber-800 dark:text-amber-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <span>
                {locale === 'en'
                  ? `You have reached the maximum of ${MAX_PROFILES} profiles on this device. Delete an existing profile to add a new one.`
                  : `Đã đạt giới hạn tối đa ${MAX_PROFILES} hồ sơ trên thiết bị này. Hãy xoá bớt một hồ sơ nếu muốn thêm mới.`}
              </span>
            </div>
          )}

          {welcome && (
            <button type="button" data-testid="profile-skip" onClick={() => onCreate({ name: t('Tôi'), world: 'warrior' })} className="block w-full rounded-full py-2 text-center text-[13px] font-semibold text-muted hover:text-ink">
              {t('Bỏ qua, dùng hồ sơ mặc định')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
