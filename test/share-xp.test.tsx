// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import { ShareCardModal } from '@/components/modals/ShareCardModal';
import { XP_EVENT, XpFly } from '@/components/fx/XpFly';
import { buildShareData, CARD_H, CARD_W, drawShareCard, type ShareLabels } from '@/lib/dashboard/shareCard';
import { StorageService } from '@/services/storageService';
import { addDays } from '@/lib/core/dates';
import { emptyStats } from './helpers';

const TODAY = '2026-03-18';
const LABELS: ShareLabels = { streakUnit: 'ngày liên tiếp', remembered: 'từ đang thực sự nhớ', accuracy: 'độ chính xác 7 ngày', learned: 'từ đã học', level: 'Lv.', tagline: 'Học từ vựng cùng MasterVoca' };

/** Canvas giả ghi lại các lệnh vẽ (jsdom không có canvas thật) */
function fakeCtx() {
  const texts: string[] = [];
  const images: unknown[] = [];
  const grad = { addColorStop: vi.fn() };
  const ctx = new Proxy({} as Record<string, unknown>, {
    get(target, prop: string) {
      if (prop === 'fillText') return (t: string) => texts.push(t);
      if (prop === 'drawImage') return (img: unknown) => images.push(img);
      if (prop === 'createLinearGradient') return () => grad;
      if (prop in target) return target[prop];
      return () => undefined;
    },
    set(target, prop: string, value) {
      target[prop] = value;
      return true;
    },
  });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, texts, images };
}

describe('thẻ khoe thành tích (logic)', () => {
  it('lấy đúng số liệu: chuỗi ngày, độ chính xác 7 ngày, từ đang nhớ, từ đã học, cấp độ', () => {
    const s = emptyStats({
      streak: 12,
      xp: 1600,
      completedWordIds: ['b0-1', 'b0-2', 'ghost'],
      srs: { a: { box: 3, due: addDays(TODAY, 10), wrong: 0, seen: 2, last: TODAY } },
      history: { [TODAY]: { words: 5, keys: 20, correct: 15, xp: 50, ms: 0 } },
    });
    const d = buildShareData(s, { nickname: '  Minh   Anh  ', avatar: '🦊', today: TODAY });
    expect(d).toMatchObject({ nickname: 'Minh Anh', streak: 12, accuracy: 75, remembered: 1, learned: 2, level: 6, xp: 1600, mood: 'cheer', date: TODAY });
  });

  it('biệt danh rỗng thì dùng tên app; quá dài bị cắt 20 ký tự; chưa có dữ liệu thì độ chính xác null', () => {
    expect(buildShareData(emptyStats(), { nickname: '   ', avatar: '🐼', today: TODAY }).nickname).toBe('MasterVoca');
    expect(buildShareData(emptyStats(), { nickname: 'x'.repeat(50), avatar: '🐼', today: TODAY }).nickname).toHaveLength(20);
    expect(buildShareData(emptyStats(), { nickname: 'A', avatar: '🐼', today: TODAY }).accuracy).toBeNull();
  });

  it('tâm trạng Mo theo thành tích: chuỗi ≥ 7 mừng, hôm nay đã học thì vui, chưa học thì vẫy chào', () => {
    const base = { nickname: 'A', avatar: '🐼', today: TODAY };
    expect(buildShareData(emptyStats({ streak: 9 }), base).mood).toBe('cheer');
    expect(buildShareData(emptyStats({ streak: 2, history: { [TODAY]: { words: 3, keys: 0, correct: 0, xp: 0, ms: 0 } } }), base).mood).toBe('happy');
    expect(buildShareData(emptyStats({ streak: 2 }), base).mood).toBe('wave');
  });

  it('vẽ thẻ: có tên, số liệu, nhãn, khẩu hiệu và linh vật; không vẽ linh vật nếu chưa tải', () => {
    const d = buildShareData(emptyStats({ streak: 12, xp: 1600 }), { nickname: 'Bé Mai', avatar: '🦊', today: TODAY });
    const a = fakeCtx();
    const img = {} as CanvasImageSource;
    drawShareCard(a.ctx, d, LABELS, img);
    expect(a.texts).toEqual(expect.arrayContaining(['MasterVoca', 'Bé Mai', '12', 'ngày liên tiếp', 'từ đang thực sự nhớ', 'độ chính xác 7 ngày', 'từ đã học', 'Học từ vựng cùng MasterVoca', '—', '1,600 XP']));
    expect(a.texts.some((t) => t.includes('Lv. 6'))).toBe(true);
    expect(a.images).toEqual([img]);
    const b = fakeCtx();
    drawShareCard(b.ctx, d, LABELS, null);
    expect(b.images).toHaveLength(0);
    expect([CARD_W, CARD_H]).toEqual([1080, 1350]);
  });
});

describe('ShareCardModal', () => {
  beforeEach(() => {
    HTMLCanvasElement.prototype.getContext = vi.fn(() => fakeCtx().ctx) as never;
    HTMLCanvasElement.prototype.toBlob = vi.fn((cb: BlobCallback) => cb(new Blob(['png'], { type: 'image/png' }))) as never;
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
  });
  afterEach(cleanup);

  const mount = (world: 'warrior' | 'arena' = 'warrior', name = 'Bố Nam') =>
    render(
      <LocaleProvider>
        <ShareCardModal stats={emptyStats({ streak: 3 })} profile={{ name, avatar: '🦊', world }} onClose={vi.fn()} />
      </LocaleProvider>
    );

  it('người lớn: biệt danh mặc định là tên hồ sơ; đổi được; có khung xem trước kích thước chuẩn', () => {
    mount('warrior');
    expect((screen.getByTestId('share-nickname') as HTMLInputElement).value).toBe('Bố Nam');
    fireEvent.change(screen.getByTestId('share-nickname'), { target: { value: 'Nam' } });
    expect((screen.getByTestId('share-nickname') as HTMLInputElement).value).toBe('Nam');
    const c = screen.getByTestId('share-canvas') as HTMLCanvasElement;
    expect([c.width, c.height]).toEqual([CARD_W, CARD_H]);
  });

  it('trẻ 7–14 tuổi: không dùng tên hồ sơ (có thể là tên thật), mặc định là biệt danh chung và có lời nhắc', () => {
    mount('arena', 'Nguyễn Văn An');
    expect((screen.getByTestId('share-nickname') as HTMLInputElement).value).toBe('Bạn nhỏ MasterVoca');
    expect(screen.getByText(/không ghi tên thật/)).toBeTruthy();
  });

  it('tải ảnh PNG: tạo liên kết tải xuống tên có ngày và báo đã lưu', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    mount();
    await act(async () => {
      fireEvent.click(screen.getByTestId('share-download'));
    });
    expect(click).toHaveBeenCalledTimes(1);
    expect(URL.createObjectURL).toHaveBeenCalled();
    expect(screen.getByTestId('share-notice').textContent).toContain('Đã lưu ảnh');
    click.mockRestore();
  });

  it('sao chép ảnh vào clipboard; không hỗ trợ thì báo dùng Tải ảnh', async () => {
    const write = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { write }, configurable: true });
    (globalThis as unknown as { ClipboardItem: unknown }).ClipboardItem = class {
      constructor(public items: unknown) {}
    };
    mount();
    await act(async () => {
      fireEvent.click(screen.getByTestId('share-copy'));
    });
    expect(write).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('share-notice').textContent).toContain('Đã sao chép ảnh');
    write.mockRejectedValueOnce(new Error('no'));
    await act(async () => {
      fireEvent.click(screen.getByTestId('share-copy'));
    });
    expect(screen.getByTestId('share-notice').textContent).toContain('Không sao chép được');
  });
});

/** jsdom không hỗ trợ CSS animation nên React nghe tên sự kiện có tiền tố: phát cả hai tên */
const endAnim = (el: Element) => {
  fireEvent(el, new Event('animationend', { bubbles: true }));
  fireEvent(el, new Event('webkitAnimationEnd', { bubbles: true }));
};

describe('XpFly: +N XP bay lên và combo rung', () => {
  beforeEach(() => {
    document.documentElement.dataset.reduceMotion = 'false';
  });
  afterEach(cleanup);

  const fire = (detail: object) => act(() => void window.dispatchEvent(new CustomEvent(XP_EVENT, { detail })));
  const mount = () => render(<XpFly />);

  it('mỗi lần kiếm XP hiện một nhãn "+N XP"; kết thúc hoạt ảnh thì nhãn biến mất', () => {
    mount();
    fire({ amount: 15 });
    const chip = screen.getByTestId('xpfly-chip');
    expect(chip.textContent).toBe('+15 XP');
    act(() => {
      endAnim(chip.parentElement!);
    });
    expect(screen.queryByTestId('xpfly-chip')).toBeNull();
  });

  it('bay từ vị trí cho trước tới đảo động (đích đo từ phần tử đảo)', () => {
    const island = document.createElement('div');
    island.setAttribute('data-testid', 'island');
    island.getBoundingClientRect = () => ({ left: 400, top: 10, width: 200, height: 40, right: 600, bottom: 50, x: 400, y: 10, toJSON: () => ({}) });
    document.body.appendChild(island);
    mount();
    fire({ amount: 20, x: 100, y: 500 });
    const outer = screen.getByTestId('xpfly-chip').parentElement!;
    expect(outer.style.left).toBe('100px');
    expect(outer.style.top).toBe('500px');
    expect(outer.style.getPropertyValue('--dx')).toBe('400px'); // 500 - 100
    expect(screen.getByTestId('xpfly-chip').style.getPropertyValue('--dy')).toBe('-470px'); // 30 - 500
    island.remove();
  });

  it('tối đa 6 nhãn cùng lúc', () => {
    mount();
    for (let i = 1; i <= 9; i++) fire({ amount: i });
    expect(screen.getAllByTestId('xpfly-chip')).toHaveLength(6);
  });

  it('combo: chỉ hiện ở mốc 10, 20, 30...; tự tắt khi hoạt ảnh kết thúc', () => {
    mount();
    fire({ amount: 5, combo: 9 });
    expect(screen.queryByTestId('combo-badge')).toBeNull();
    fire({ amount: 5, combo: 10 });
    expect(screen.getByTestId('combo-badge').textContent).toBe('COMBO x10!');
    act(() => {
      endAnim(screen.getByTestId('combo-badge'));
    });
    expect(screen.queryByTestId('combo-badge')).toBeNull();
    fire({ amount: 5, combo: 20 });
    expect(screen.getByTestId('combo-badge').textContent).toBe('COMBO x20!');
  });

  it('bỏ qua sự kiện không hợp lệ; tắt hiệu ứng khi bật "Giảm chuyển động"', () => {
    mount();
    fire({ amount: 0 });
    fire({});
    expect(screen.queryByTestId('xpfly-chip')).toBeNull();
    document.documentElement.dataset.reduceMotion = 'true';
    fire({ amount: 15, combo: 10 });
    expect(screen.queryByTestId('xpfly-chip')).toBeNull();
    expect(screen.queryByTestId('combo-badge')).toBeNull();
  });

  it('StorageService phát sự kiện XP kèm combo mỗi lần trả lời đúng', () => {
    localStorage.clear();
    const seen: { amount: number; combo: number }[] = [];
    const h = (e: Event) => seen.push((e as CustomEvent).detail);
    window.addEventListener(XP_EVENT, h);
    StorageService.recordWordSuccess('w1', 10);
    StorageService.recordWordSuccess('w2', 0);
    window.removeEventListener(XP_EVENT, h);
    expect(seen).toHaveLength(2);
    expect(seen[0]).toMatchObject({ combo: 10, amount: StorageService.getWordXp(10) });
    expect(seen[1].amount).toBe(StorageService.getWordXp(0));
  });
});
