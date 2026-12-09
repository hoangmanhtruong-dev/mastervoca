// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import { ProfileModal } from '@/components/profile/ProfileModal';
import { StorageService } from '@/services/storageService';
import {
  AGE_GROUPS,
  MAX_PROFILES,
  OWNER_ID,
  addProfile,
  getActiveProfileId,
  getProfiles,
  isOwnerActive,
  removeProfile,
  sanitizeProfiles,
  setActiveProfile,
  statsKeyFor,
  worldDefaults,
} from '@/lib/core/profiles';

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe('hồ sơ người học (lib)', () => {
  it('chưa có hồ sơ: hồ sơ hiện hành là hồ sơ chính và dùng khoá dữ liệu cũ (người dùng cũ không mất tiến độ)', () => {
    localStorage.setItem('study_voca_stats_v1', JSON.stringify({ xp: 123, streak: 1, lastActiveDate: '2026-01-01', completedWordIds: ['b0-1'], mistypedWordIds: [], highestCombo: 0, soundEnabled: true }));
    expect(getProfiles()).toEqual([]);
    expect(getActiveProfileId()).toBe(OWNER_ID);
    expect(isOwnerActive()).toBe(true);
    expect(StorageService.getStats().xp).toBe(123);
    // tạo hồ sơ đầu tiên: vẫn là hồ sơ chính, vẫn thấy dữ liệu cũ
    const p = addProfile({ name: 'Bố', world: 'warrior' })!;
    expect(p.id).toBe(OWNER_ID);
    expect(StorageService.getStats().xp).toBe(123);
  });

  it('hồ sơ thêm có khoá riêng; đổi hồ sơ thì tiến độ tách biệt', () => {
    addProfile({ name: 'Bố', world: 'warrior' });
    StorageService.recordWordSuccess('b0-1', 0);
    const kid = addProfile({ name: 'Bé An', world: 'kid' })!;
    expect(kid.id).not.toBe(OWNER_ID);
    expect(statsKeyFor(kid.id)).toBe(`study_voca_stats_v1__${kid.id}`);
    expect(setActiveProfile(kid.id)).toBe(true);
    expect(isOwnerActive()).toBe(false);
    expect(StorageService.getStats().completedWordIds).toEqual([]); // sạch
    StorageService.recordWordSuccess('b0-2', 0);
    setActiveProfile(OWNER_ID);
    expect(StorageService.getStats().completedWordIds).toEqual(['b0-1']);
    setActiveProfile(kid.id);
    expect(StorageService.getStats().completedWordIds).toEqual(['b0-2']);
  });

  it('chủ đề tự nạp cũng tách theo hồ sơ', () => {
    addProfile({ name: 'Bố', world: 'warrior' });
    const kid = addProfile({ name: 'An', world: 'arena' })!;
    const topic = { id: 'custom-1', band: '0-3.0' as const, title: 'T', titleVi: 'T', description: '', icon: 'Layers', words: [] };
    StorageService.saveCustomTopics([topic]);
    setActiveProfile(kid.id);
    expect(StorageService.getCustomTopics()).toEqual([]);
  });

  it('giới hạn số hồ sơ, tên rỗng bị từ chối, tên dài bị cắt', () => {
    expect(addProfile({ name: '   ', world: 'kid' })).toBeNull();
    for (let i = 0; i < MAX_PROFILES; i++) expect(addProfile({ name: `P${i}`, world: 'arena' })).toBeTruthy();
    expect(addProfile({ name: 'Thừa', world: 'arena' })).toBeNull();
    expect(new Set(getProfiles().map((p) => p.id)).size).toBe(MAX_PROFILES);
    cleanup();
    localStorage.clear();
    expect(addProfile({ name: 'x'.repeat(60), world: 'kid' })!.name).toHaveLength(20);
  });

  it('xoá hồ sơ: xoá cả dữ liệu, không xoá được hồ sơ chính, đang dùng thì quay về hồ sơ chính', () => {
    addProfile({ name: 'Bố', world: 'warrior' });
    const kid = addProfile({ name: 'An', world: 'kid' })!;
    setActiveProfile(kid.id);
    StorageService.recordWordSuccess('b0-1', 0);
    expect(localStorage.getItem(statsKeyFor(kid.id))).toBeTruthy();
    expect(removeProfile(OWNER_ID)).toBe(false);
    expect(removeProfile(kid.id)).toBe(true);
    expect(localStorage.getItem(statsKeyFor(kid.id))).toBeNull();
    expect(getActiveProfileId()).toBe(OWNER_ID);
    expect(getProfiles()).toHaveLength(1);
  });

  it('làm sạch dữ liệu hồ sơ bị sửa tay', () => {
    const bad = [
      { id: 'main', name: 'A', world: 'warrior', avatar: '🦊', createdAt: '2026-01-01' },
      { id: 'main', name: 'Trùng', world: 'kid' },
      { id: '../x', name: 'Xấu', world: 'kid' },
      { id: 'p1', name: '', world: 'kid' },
      { id: 'p2', name: 'Sai thế giới', world: 'hacker' },
      { id: 'p3', name: 'Đúng', world: 'arena' },
      null,
    ];
    expect(sanitizeProfiles(bad).map((p) => p.id)).toEqual(['main', 'p3']);
    expect(sanitizeProfiles('lỗi')).toEqual([]);
  });

  it('nhóm tuổi → thế giới; mặc định theo thế giới', () => {
    expect(AGE_GROUPS.map((g) => [g.label, g.world])).toEqual([['2–6', 'kid'], ['7–14', 'arena'], ['15–17', 'warrior'], ['18+', 'warrior']]);
    expect(worldDefaults('kid').startInKids).toBe(true);
    expect(worldDefaults('arena')).toMatchObject({ goalKind: 'talk', minutes: 10, startInKids: false });
    expect(worldDefaults('warrior')).toMatchObject({ goalKind: 'ielts65', minutes: 20 });
  });
});

describe('ProfileModal', () => {
  const mount = (over: Partial<React.ComponentProps<typeof ProfileModal>> = {}) => {
    const props = { profiles: [], activeId: OWNER_ID, onSwitch: vi.fn(), onCreate: vi.fn(), onDelete: vi.fn(), onClose: vi.fn(), ...over };
    render(
      <LocaleProvider>
        <ProfileModal {...props} />
      </LocaleProvider>
    );
    return props;
  };
  const profs = [
    { id: 'main', name: 'Bố', world: 'warrior' as const, avatar: '🦊', createdAt: '2026-01-01' },
    { id: 'p1', name: 'An', world: 'kid' as const, avatar: '🐼', createdAt: '2026-01-02' },
  ];

  it('chào mừng: chỉ có biểu mẫu; nút tạo bị tắt khi tên rỗng; chọn nhóm tuổi đổi mô tả thế giới; tạo gọi onCreate', () => {
    const p = mount({ welcome: true });
    expect(screen.getByRole('dialog', { name: 'Chào mừng đến MasterVoca' })).toBeTruthy();
    expect(screen.queryAllByTestId('profile-row')).toHaveLength(0);
    expect((screen.getByTestId('profile-create') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByTestId('profile-name'), { target: { value: 'Minh' } });
    fireEvent.click(screen.getByTestId('age-toddler'));
    expect(screen.getByTestId('world-note').textContent).toContain('Bé học');
    expect(screen.getByTestId('world-note').textContent).toContain('không đăng nhập');
    fireEvent.click(screen.getByTestId('age-adult'));
    expect(screen.getByTestId('world-note').textContent).toContain('Chiến binh');
    fireEvent.click(screen.getByTestId('age-child'));
    fireEvent.click(screen.getByTestId('profile-create'));
    expect(p.onCreate).toHaveBeenCalledWith({ name: 'Minh', world: 'arena' });
  });

  it('bỏ qua: tạo hồ sơ mặc định', () => {
    const p = mount({ welcome: true });
    fireEvent.click(screen.getByTestId('profile-skip'));
    expect(p.onCreate).toHaveBeenCalledWith({ name: 'Tôi', world: 'warrior' });
  });

  it('liệt kê hồ sơ, đánh dấu đang dùng, bấm để đổi; chỉ hồ sơ thêm mới xoá được và phải xác nhận', () => {
    const p = mount({ profiles: profs, activeId: 'main' });
    const rows = screen.getAllByTestId('profile-row');
    expect(rows.map((r) => r.getAttribute('data-active'))).toEqual(['true', 'false']);
    expect(within(rows[0]).queryByRole('button', { name: /Xoá hồ sơ/ })).toBeNull(); // hồ sơ chính
    fireEvent.click(within(rows[1]).getAllByRole('button')[0]);
    expect(p.onSwitch).toHaveBeenCalledWith('p1');
    fireEvent.click(within(rows[1]).getByRole('button', { name: 'Xoá hồ sơ An' }));
    expect(p.onDelete).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('confirm-delete'));
    expect(p.onDelete).toHaveBeenCalledWith('p1');
  });

  it('thêm hồ sơ từ danh sách; đủ số lượng thì ẩn nút thêm', () => {
    const p = mount({ profiles: profs, activeId: 'main' });
    fireEvent.click(screen.getByTestId('profile-add'));
    fireEvent.change(screen.getByTestId('profile-name'), { target: { value: 'Mai' } });
    fireEvent.click(screen.getByTestId('profile-create'));
    expect(p.onCreate).toHaveBeenCalledWith({ name: 'Mai', world: 'warrior' });
    cleanup();
    const many = Array.from({ length: MAX_PROFILES }, (_, i) => ({ id: i === 0 ? 'main' : `p${i}`, name: `P${i}`, world: 'arena' as const, avatar: '🐯', createdAt: '2026-01-01' }));
    mount({ profiles: many, activeId: 'main' });
    expect(screen.queryByTestId('profile-add')).toBeNull();
  });
});
