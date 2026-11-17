// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import { ShopPage } from '@/components/shop/ShopPage';
import { StorageService } from '@/services/storageService';
import { EntitlementService } from '@/services/entitlementService';
import { EXAM_TOPICS } from '@/data/exam';
import { applyScene } from '@/lib/accent';
import type { UserStats } from '@/types/vocab';
import { emptyStats } from './helpers';

vi.mock('@/services/soundService', () => ({
  soundService: { setSoundEnabled: vi.fn(), speakWord: vi.fn(), startAmbient: vi.fn(), stopAmbient: vi.fn(), getAmbient: vi.fn() },
}));
vi.mock('canvas-confetti', () => ({ default: vi.fn() }));

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  applyScene(undefined);
});

const Harness: React.FC<{ initial: UserStats; onEquipAvatar?: (e: string) => void }> = ({ initial, onEquipAvatar = () => {} }) => {
  const [stats, setStats] = React.useState(initial);
  return (
    <LocaleProvider>
      <ShopPage stats={stats} avatar="🦊" profileName="Tester" isPro={false} onStatsUpdate={setStats} onEquipAvatar={onEquipAvatar} />
    </LocaleProvider>
  );
};

const mount = (over: Record<string, unknown> = {}, extra: { onEquipAvatar?: (e: string) => void } = {}) => {
  const stats = emptyStats({ xp: 1000, ...over });
  localStorage.setItem('study_voca_stats_v1', JSON.stringify(stats));
  return render(<Harness initial={stats} {...extra} />);
};
const tab = (id: string) => fireEvent.click(screen.getByTestId(`shop-tab-${id}`));

describe('ShopPage (trang Cửa hàng)', () => {
  it('là trang đầy đủ với tiêu đề, ví XP (số dư khả dụng) và 5 danh mục', () => {
    mount({ spent: 100 });
    expect(screen.getByRole('heading', { level: 1, name: 'Cửa hàng Voca' })).toBeTruthy();
    expect(screen.getByTestId('shop-balance-value').textContent).toBe('900');
    for (const id of ['featured', 'cosmetics', 'spaces', 'power', 'packs']) expect(screen.getByTestId(`shop-tab-${id}`)).toBeTruthy();
  });

  it('Đặc sắc hiện món giảm giá với giá và nhãn -%, mỗi thẻ có nhãn độ hiếm', () => {
    mount();
    expect(screen.getByTestId('shop-frame-ember').textContent).toContain('400'); // 500 giảm 20%
    expect(screen.getByTestId('shop-panel-featured').textContent).toContain('-20%');
    expect(screen.getByTestId('rarity-frame-ember').textContent).toBe('Sử thi');
    tab('cosmetics');
    expect(screen.getByTestId('rarity-frame-gold').textContent).toBe('Huyền thoại');
    expect(screen.getByTestId('rarity-accent-mint').textContent).toBe('Hiếm');
    expect(screen.getByTestId('rarity-avatar-lion').textContent).toBe('Phổ thông');
  });

  it('chưa đủ XP: nút bị tắt và có gợi ý "Bạn cần cày thêm XP"', () => {
    mount({ xp: 100 });
    tab('cosmetics');
    expect((screen.getByTestId('shop-frame-gold') as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getAllByRole('tooltip').some((n) => n.textContent?.includes('Bạn cần cày thêm XP'))).toBe(true);
  });

  it('mua: hộp xác nhận, huỷ thì không trừ XP, xác nhận thì trừ XP, rồi Trang bị / Đang dùng / Gỡ', () => {
    mount({ xp: 1000 });
    tab('cosmetics');
    fireEvent.click(screen.getByTestId('shop-frame-ember'));
    expect(screen.getByRole('dialog', { name: 'Xác nhận mua' }).textContent).toContain('Bạn có chắc muốn dùng 400 XP mua Khung Lửa?');
    expect(screen.getByTestId('purchase-after').textContent).toContain('600');
    fireEvent.click(screen.getByTestId('purchase-cancel'));
    expect(screen.queryByRole('dialog', { name: 'Xác nhận mua' })).toBeNull();
    expect(StorageService.getStats().spent ?? 0).toBe(0);

    fireEvent.click(screen.getByTestId('shop-frame-ember'));
    fireEvent.click(screen.getByTestId('purchase-confirm'));
    expect(StorageService.getStats()).toMatchObject({ xp: 1000, spent: 400, owned: ['frame-ember'] });
    expect(screen.getByTestId('shop-frame-ember').textContent).toContain('Trang bị');
    expect(screen.getByTestId('shop-panel-cosmetics').querySelector('[data-flash="true"]')).toBeTruthy();
    fireEvent.click(screen.getByTestId('shop-frame-ember'));
    expect(StorageService.getStats().equipped?.frame).toBe('frame-ember');
    expect(screen.getByTestId('shop-frame-ember').textContent).toContain('Đang dùng');
    fireEvent.click(screen.getByTestId('shop-unequip-frame-ember'));
    expect(StorageService.getStats().equipped?.frame).toBeUndefined();
  });

  it('bấm vào thẻ hiện khu xem trước đúng vật phẩm', () => {
    mount();
    tab('cosmetics');
    expect(screen.getByTestId('shop-preview').textContent).toContain('Bấm vào một vật phẩm');
    fireEvent.click(screen.getByTestId('shop-select-accent-violet'));
    expect(screen.getByTestId('preview-name').textContent).toBe('Tím oải hương');
    tab('spaces');
    fireEvent.click(screen.getByTestId('shop-select-music-lofi'));
    expect(screen.getByTestId('preview-sample')).toBeTruthy();
  });

  it('ảnh đại diện: đã mua thì Trang bị gọi onEquipAvatar', () => {
    const onEquipAvatar = vi.fn();
    mount({ owned: ['avatar-lion'] }, { onEquipAvatar });
    tab('cosmetics');
    fireEvent.click(screen.getByTestId('shop-avatar-lion'));
    expect(onEquipAvatar).toHaveBeenCalledWith('🦁');
  });

  it('bổ trợ: vé đóng băng tăng khiên; x2 XP cộng 1 giờ (tối đa 3 giờ), nhân đôi XP và không tính vào giải đấu', () => {
    mount({ xp: 3000 });
    tab('power');
    fireEvent.click(screen.getByTestId('shop-power-freeze'));
    fireEvent.click(screen.getByTestId('purchase-confirm'));
    expect(StorageService.getStats().shields).toBe(1);
    expect((screen.getByTestId('shop-power-freeze') as HTMLButtonElement).disabled).toBe(true); // Free tối đa 1

    for (let i = 0; i < 3; i++) {
      fireEvent.click(screen.getByTestId('shop-power-boost'));
      fireEvent.click(screen.getByTestId('purchase-confirm'));
    }
    expect(StorageService.getStats().xpBoostUntil! - Date.now()).toBeGreaterThan(2.9 * 3_600_000);
    expect((screen.getByTestId('shop-power-boost') as HTMLButtonElement).disabled).toBe(true);

    const before = StorageService.getStats().xp;
    const after = StorageService.recordWordSuccess('w1', 0);
    const base = StorageService.getWordXp(0);
    expect(after.xp - before).toBe(base * 2);
    expect(after.boostXp).toBe(base);
  });

  it('kho nội dung: mua bộ từ chuyên ngành bằng XP thì mở khoá toàn bộ chủ đề của bộ đó', () => {
    mount({ xp: 1000 });
    tab('packs');
    expect(screen.getByTestId('shop-pack-it').textContent).toContain('800');
    fireEvent.click(screen.getByTestId('shop-pack-it'));
    fireEvent.click(screen.getByTestId('purchase-confirm'));
    expect(StorageService.getStats()).toMatchObject({ spent: 800, owned: ['pack-it'] });
    expect(screen.getByTestId('shop-pack-it').textContent).toContain('Mở bộ từ');
    expect(screen.getByTestId('shop-pack-finance').textContent).toContain('800'); // chỉ 200 XP còn lại: chưa đủ tiền

    const topics = EXAM_TOPICS;
    const locked = EntitlementService.getLockedTopicIds(topics, false);
    const unlocked = EntitlementService.getLockedTopicIds(topics, false, new Set(['it']));
    expect(topics.filter((t) => t.exam === 'it').some((t) => locked.has(t.id))).toBe(true); // Free: chỉ 2 chủ đề đầu
    expect(topics.filter((t) => t.exam === 'it').some((t) => unlocked.has(t.id))).toBe(false);
    expect(topics.filter((t) => t.exam === 'finance').some((t) => unlocked.has(t.id))).toBe(true); // bộ khác vẫn khoá
  });

  it('kho nội dung: người dùng Pro thấy bộ từ đã mở sẵn', () => {
    const stats = emptyStats({ xp: 0 });
    localStorage.setItem('study_voca_stats_v1', JSON.stringify(stats));
    render(
      <LocaleProvider>
        <ShopPage stats={stats} avatar="🦊" profileName="T" isPro onStatsUpdate={() => {}} onEquipAvatar={() => {}} />
      </LocaleProvider>
    );
    tab('packs');
    expect(screen.getByTestId('shop-pack-email').textContent).toContain('Mở bộ từ');
  });
});

describe('Hình nền và sao lưu', () => {
  it('applyScene gắn/gỡ biến nền; khôi phục dữ liệu giữ đồ hợp lệ của mọi loại', () => {
    applyScene('scene-night');
    expect(document.getElementById('mv-scene')?.textContent).toContain('--scene-image');
    applyScene(undefined);
    expect(document.getElementById('mv-scene')).toBeNull();
    const json = JSON.stringify({
      ...emptyStats({ xp: 100 }),
      owned: ['scene-forest', 'power-boost', 'pack-it'],
      equipped: { scene: 'scene-forest', title: 'title-sage', music: 'music-rain', frame: 'frame-gold' },
      xpBoostUntil: Date.now() + 99 * 3_600_000,
    });
    expect(StorageService.importJSON(json)).toBe(true);
    const s = StorageService.getStats();
    expect(s.owned).toEqual(['scene-forest', 'pack-it']); // bổ trợ dùng một lần không phải đồ sở hữu; bộ từ thì có
    expect(s.equipped).toEqual({ scene: 'scene-forest' }); // món chưa sở hữu bị bỏ
    expect(s.xpBoostUntil! - Date.now()).toBeLessThanOrEqual(3 * 3_600_000 + 1000);
  });
});
