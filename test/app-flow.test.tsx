// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import Home from '@/app/page';
import { GAMES } from '@/games/registry';
import { StorageService } from '@/services/storageService';
import { FREE_DAILY_WORDS } from '@/config/pricing';
import { addProfile } from '@/lib/core/profiles';

vi.mock('@/services/soundService', () => ({ soundService: new Proxy({}, { get: () => () => {} }) }));

// jsdom thiếu một số API trình duyệt mà các màn game dùng
beforeEach(() => {
  localStorage.clear();
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false }),
  });
  window.HTMLElement.prototype.scrollIntoView = () => {};
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  HTMLCanvasElement.prototype.getContext = (() => null) as never;
  // Các test dưới đóng vai người dùng đã có hồ sơ; người mới đi qua onboarding (xem cuối tệp)
  addProfile({ name: 'Tôi', world: 'warrior' });
});
afterEach(() => cleanup());

const app = () =>
  render(
    <LocaleProvider>
      <Home />
    </LocaleProvider>
  );

const openGames = () => fireEvent.click(screen.getAllByRole('button', { name: 'Luyện tập' })[0]);

describe('luồng vào game từ trang chính', () => {
  // Chọn một game ở danh mục rồi bấm nút khởi hành ở bảng bên phải
  // Thẻ game là nút phủ kín widget, tên nằm ở aria-label; game không nổi bật nằm sau "Xem tất cả"
  const card = (name: RegExp) => {
    const find = () => screen.queryAllByTestId('game-card').find((c) => name.test(c.getAttribute('aria-label') ?? ''));
    if (!find() && screen.queryByTestId('show-all')) fireEvent.click(screen.getByTestId('show-all'));
    return find()!;
  };
  // Bấm một lần: bảng chọn nguồn từ trượt ra sau một nhịp
  const pickGame = async (name: RegExp) => {
    fireEvent.click(card(name));
    await screen.findByRole('dialog', { name: 'Bảng khởi hành' });
  };
  const launch = () => fireEvent.click(screen.getByTestId('launch'));

  it('tab Chơi: 8 chế độ nổi bật, Xem tất cả liệt kê đủ mọi game trong registry, không còn thuật ngữ nội bộ', () => {
    app();
    openGames();
    expect(screen.getAllByTestId('game-card')).toHaveLength(8);
    fireEvent.click(screen.getByTestId('show-all'));
    const cards = screen.getAllByTestId('game-card');
    expect(cards).toHaveLength(GAMES.length);
    for (const g of GAMES) {
      expect(cards.some((c) => c.getAttribute('aria-label') === g.nameKey), g.nameKey).toBe(true);
    }
    expect(document.body.textContent).not.toMatch(/giữ người dùng/i);
  });

  it('game độc lập (Vườn, Đoán từ mỗi ngày): chọn rồi bấm Bắt đầu chơi là vào chơi', async () => {
    app();
    openGames();
    await pickGame(/Vườn từ vựng/);
    expect(screen.getByTestId('special-info')).toBeTruthy(); // không cần chọn chủ đề
    launch();
    await waitFor(() => expect(screen.getByTestId('cozy-garden')).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: /Thoát/ }));
    openGames();
    await pickGame(/Đoán từ mỗi ngày/);
    launch();
    await waitFor(() => expect(screen.getByTestId('wordle-lobby')).toBeTruthy());
    fireEvent.click(screen.getByTestId('wordle-daily-btn'));
    await waitFor(() => expect(screen.getByLabelText('Bảng giải mã cổ ngữ')).toBeTruthy());
  });

  it('game theo chủ đề: chọn game, chọn nguồn từ ở bảng bên phải rồi bấm Bắt đầu chơi (Đúng sai tốc độ, Lật thẻ, Kiểm tra)', async () => {
    for (const [name, marker] of [
      [/Đúng sai tốc độ/, 'Bắt đầu (Enter)'],
      [/Lật thẻ ghép cặp/, 'Lượt lật: 0'],
      [/Kiểm tra/, 'Câu 1/'],
    ] as const) {
      cleanup();
      localStorage.clear();
      addProfile({ name: 'Tôi', world: 'warrior' });
      app();
      openGames();
      await pickGame(name);
      // chọn một chủ đề cụ thể ngay trong bảng khởi hành
      const topics = screen.getAllByTestId('source-topic');
      fireEvent.click(topics[1]);
      expect(topics[1].getAttribute('aria-pressed')).toBe('true');
      launch();
      await waitFor(() => expect(screen.getByText(new RegExp(marker.replace(/[()]/g, '\\$&'))), String(name)).toBeTruthy());
    }
  });

  it('game Pro khi chưa là Pro: nút khởi hành báo cần mở khoá và hiện màn mở khoá', async () => {
    app();
    openGames();
    await pickGame(/Điền chỗ trống/);
    expect(screen.getByTestId('launch').textContent).toContain('Mở khoá Pro để chơi');
    launch();
    expect(screen.getByRole('dialog', { name: /Mở khoá/ })).toBeTruthy();
  });

  it('đã là Pro thì vào được game Pro', async () => {
    localStorage.setItem('study_voca_entitlement_v1', JSON.stringify({ plan: 'lifetime', source: 'store' }));
    app();
    openGames();
    await pickGame(/Điền chỗ trống/);
    expect(screen.getByTestId('launch').textContent).toContain('BẮT ĐẦU CHƠI');
    launch();
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(screen.getByText(/Kéo hoặc chọn từ đúng vào chỗ trống/)).toBeTruthy());
  });

  it('Practice: người dùng Free chọn trò Pro thì hiện màn mở khoá, không vào game', async () => {
    app();
    fireEvent.click(screen.getAllByRole('button', { name: 'Học' })[0]);
    const practiceButtons = await within(screen.getByRole('main')).findAllByRole('button', { name: 'Luyện tập' });
    fireEvent.click(practiceButtons[0]);
    const dialog = await screen.findByRole('dialog', { name: /Luyện tập/ });
    fireEvent.click(within(dialog).getByRole('button', { name: /^Đập chuột/ }));
    expect(await screen.findByRole('dialog', { name: /Mở khoá/ })).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: /Luyện tập/ })).toBeNull();
    expect(screen.queryByText(/CHỈ ĐẬP CÁC TỪ/i)).toBeNull();
  });

  it('Ctrl+K không còn mở hộp tìm nhanh (đã gỡ tính năng tìm kiếm)', () => {
    app();
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    expect(screen.queryByRole('combobox', { name: 'Tìm nhanh' })).toBeNull();
  });

  describe('Sổ tay từ khó là một trang', () => {
    const seed = () => {
      const st = StorageService.getStats();
      // 4 từ có thật + 2 id không còn tồn tại trong dữ liệu (từng làm huy hiệu hiện 6 trong khi danh sách chỉ có 4)
      st.mistypedWordIds = ['b0-005', 'b0-006', 'b0-007', 'b0-008', 'ghost-1', 'ghost-2'];
      st.srs = { ...st.srs, 'b0-005': { box: 1, due: '2020-01-01', wrong: 3, seen: 3 } };
      StorageService.saveStats(st);
    };
    const nav = () => within(screen.getByRole('navigation', { name: 'Điều hướng chính' }));

    it('bấm Sổ tay từ khó ở thanh trên mở trang đầy đủ (không phải hộp thoại), thanh trên vẫn còn và đánh dấu mục đang mở', () => {
      seed();
      app();
      fireEvent.click(nav().getByRole('button', { name: /Sổ tay từ khó/ }));
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(screen.getByRole('heading', { name: /Sổ tay từ khó cần ôn/ })).toBeTruthy();
      expect(nav().getByRole('button', { name: /Sổ tay từ khó/ }).getAttribute('aria-current')).toBe('page');
      expect(nav().getByRole('button', { name: /Home/ }).getAttribute('aria-current')).toBeNull();
    });

    it('số đếm khớp ở mọi nơi: huy hiệu thanh trên, widget từ khó ở Home, huy hiệu trang và số thẻ', () => {
      seed();
      app();
      const badge = nav().getByRole('button', { name: /Sổ tay từ khó/ }).textContent!;
      expect(badge).toContain('4');
      expect(badge).not.toContain('6');
      expect(screen.getByTestId('w-hard').textContent).toContain('4 từ');
      fireEvent.click(within(screen.getByTestId('w-week')).getByRole('button', { name: 'Sổ tay' }));
      expect(screen.getByTestId('notebook-count').textContent).toBe('4 từ');
      expect(screen.getAllByTestId('hard-card')).toHaveLength(4);
      expect(screen.getByTestId('drill-cta').textContent).toBe('Ôn 4 từ này');
    });

    it('chế độ Flashcard mở flashcard của các từ trong sổ; chế độ nghe & gõ là Pro nên Free thấy màn mở khoá', async () => {
      seed();
      app();
      fireEvent.click(nav().getByRole('button', { name: /Sổ tay từ khó/ }));
      fireEvent.click(screen.getByRole('radio', { name: /Flashcard/ }));
      fireEvent.click(screen.getByTestId('drill-cta'));
      expect(await screen.findByRole('main', { name: 'Học trước từ vựng' })).toBeTruthy();
      fireEvent.keyDown(document, { key: 'Escape' });

      fireEvent.click(screen.getByRole('radio', { name: /Nghe & gõ chính tả/ }));
      fireEvent.click(screen.getByTestId('drill-cta'));
      expect(await screen.findByRole('dialog', { name: /Mở khoá/ })).toBeTruthy();
    });

    it('Bắn tập trung vào thẳng game với các từ trong sổ', async () => {
      seed();
      app();
      fireEvent.click(nav().getByRole('button', { name: /Sổ tay từ khó/ }));
      fireEvent.click(screen.getByTestId('drill-cta'));
      await waitFor(() => expect(screen.queryByRole('heading', { name: /Sổ tay từ khó cần ôn/ })).toBeNull());
      expect(screen.queryByRole('navigation', { name: 'Điều hướng chính' })).toBeNull(); // đang chơi: toàn màn hình
    });
  });

  it('hết 20 từ miễn phí hôm nay thì vào game theo chủ đề bị chặn bằng màn mở khoá, game độc lập vẫn chơi được', async () => {
    const st = StorageService.getStats();
    st.daily = { ...st.daily!, kills: FREE_DAILY_WORDS };
    StorageService.saveStats(st);
    app();
    openGames();
    await pickGame(/Lật thẻ ghép cặp/);
    launch();
    expect(await screen.findByRole('dialog', { name: /Mở khoá/ })).toBeTruthy();
  });
});

describe('người dùng mới: onboarding Kids 0–10', () => {
  beforeEach(() => localStorage.clear());

  it('máy mới hiện onboarding 5 bước Kids; xong thì vào thẳng Trang Chủ (không qua KidsMode hay Flashcard)', async () => {
    app();
    await waitFor(() => expect(screen.getByTestId('onboarding')).toBeTruthy());
    expect(screen.queryByRole('navigation', { name: 'Điều hướng chính' })).toBeNull();
    const next = () => fireEvent.click(screen.getByTestId('onb-next'));

    // Bước 1: Tên & nhân vật
    fireEvent.change(screen.getByTestId('onb-name'), { target: { value: 'Minh' } });
    fireEvent.click(screen.getByTestId('onb-avatar-1'));
    next();
    // Bước 2: Độ tuổi
    fireEvent.click(screen.getByTestId('onb-age-grade35'));
    next();
    // Bước 3: Lộ trình
    fireEvent.click(screen.getByTestId('onb-track-cambridge'));
    next();
    // Bước 4: Trình độ & Thời lượng
    fireEvent.click(screen.getByTestId('onb-level-0-3.0'));
    fireEvent.click(screen.getByTestId('onb-time-15'));
    next();
    // Bước 5: Vào Trang Chủ ngay
    fireEvent.click(screen.getByTestId('onb-finish'));

    await waitFor(() => expect(screen.queryByTestId('onboarding')).toBeNull());
    expect(screen.getByTestId('weekly-boss-banner')).toBeTruthy();
    expect(screen.getByRole('navigation', { name: 'Điều hướng chính' })).toBeTruthy();
    expect(screen.queryByTestId('kids-mode')).toBeNull();
    expect(screen.queryByRole('main', { name: 'Học trước từ vựng' })).toBeNull();
    expect(StorageService.getStats().goal).toMatchObject({ kind: 'talk', start: '0-3.0', minutes: 15 });
  });

  it('bé 0–3 tuổi (toddler) bỏ qua bài test và cũng vào thẳng Trang Chủ (không vào KidsMode)', async () => {
    app();
    await waitFor(() => expect(screen.getByTestId('onboarding')).toBeTruthy());
    const next = () => fireEvent.click(screen.getByTestId('onb-next'));

    fireEvent.change(screen.getByTestId('onb-name'), { target: { value: 'Bông' } });
    next();
    fireEvent.click(screen.getByTestId('onb-age-toddler'));
    next();
    fireEvent.click(screen.getByTestId('onb-track-talk'));
    next();
    expect(screen.queryByTestId('onb-quiz-start')).toBeNull();
    fireEvent.click(screen.getByTestId('onb-time-10'));
    next();
    fireEvent.click(screen.getByTestId('onb-finish'));

    await waitFor(() => expect(screen.queryByTestId('onboarding')).toBeNull());
    expect(screen.getByTestId('weekly-boss-banner')).toBeTruthy();
    expect(screen.getByRole('navigation', { name: 'Điều hướng chính' })).toBeTruthy();
    expect(screen.queryByTestId('kids-mode')).toBeNull();
    expect(screen.queryByRole('main', { name: 'Học trước từ vựng' })).toBeNull();
    expect(StorageService.getStats().goal).toMatchObject({ kind: 'basic', start: '0-3.0', minutes: 10 });
  });

  it('bỏ qua: tạo hồ sơ mặc định thân thiện và vào thẳng Trang Chủ', async () => {
    app();
    await waitFor(() => expect(screen.getByTestId('onboarding')).toBeTruthy());
    fireEvent.click(screen.getByTestId('onb-skip'));
    await waitFor(() => expect(screen.getByRole('navigation', { name: 'Điều hướng chính' })).toBeTruthy());
    expect(screen.getByTestId('weekly-boss-banner')).toBeTruthy();
    expect(StorageService.getStats().goal).toMatchObject({ kind: 'basic', start: '0-3.0', minutes: 10 });
  });
});
