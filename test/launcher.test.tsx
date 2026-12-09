// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import { GameLauncher } from '@/components/games/GameLauncher';
import { GAMES } from '@/games/registry';
import { EN } from '@/i18n/en';
import { FEATURED, GAME_COLOR } from '@/config/gameColors';
import { filterCatalog, gameGroup, groupCounts, GROUP_ORDER, GROUP_TAB_KEY, GROUP_TAG_KEY, RULE_PILLS } from '@/lib/games/gameCatalog';
import { emptyStats, makeTopic, makeWord } from './helpers';
import type { LevelBand, Topic } from '@/types/vocab';

beforeEach(() => localStorage.clear());
afterEach(() => cleanup());

const identity = (k: string) => k;

describe('gameCatalog', () => {
  it('chế độ không gắn chủ đề là Đặc biệt; còn lại theo kỹ năng; không còn nhóm retention', () => {
    expect(gameGroup(GAMES.find((g) => g.id === 'endless')!)).toBe('special');
    expect(gameGroup(GAMES.find((g) => g.id === 'wordle')!)).toBe('special');
    expect(gameGroup(GAMES.find((g) => g.id === 'garden')!)).toBe('special');
    expect(gameGroup(GAMES.find((g) => g.id === 'weekly-boss')!)).toBe('special');
    expect(gameGroup(GAMES.find((g) => g.id === 'adventure')!)).toBe('special');
    expect(gameGroup(GAMES.find((g) => g.id === 'quiz')!)).toBe('meaning');
    expect(gameGroup(GAMES.find((g) => g.id === 'cloze')!)).toBe('context');
    expect(gameGroup(GAMES.find((g) => g.id === 'listen-shoot')!)).toBe('listening');
    for (const g of GAMES) expect(GROUP_ORDER).toContain(gameGroup(g));
  });

  it('số đếm theo nhóm cộng lại đúng tổng', () => {
    const c = groupCounts(GAMES);
    expect(c.all).toBe(GAMES.length);
    expect(GROUP_ORDER.reduce((n, g) => n + c[g], 0)).toBe(GAMES.length);
    expect(c.special).toBe(5);
  });

  it('filterCatalog: theo nhóm, Pro, yêu thích, ô tìm (không dấu); kết hợp được', () => {
    const f = (x: Partial<Parameters<typeof filterCatalog>[1]>) => filterCatalog(GAMES, { group: 'all', query: '', proOnly: false, favOnly: false, favs: [], ...x }, identity).map((g) => g.id);
    expect(f({})).toHaveLength(GAMES.length);
    expect(f({ group: 'special' }).sort()).toEqual(['adventure', 'endless', 'garden', 'weekly-boss', 'wordle']);
    expect(f({ proOnly: true }).every((id) => GAMES.find((g) => g.id === id)!.access === 'pro')).toBe(true);
    expect(f({ favOnly: true, favs: ['quiz', 'slice'] }).sort()).toEqual(['quiz', 'slice']);
    expect(f({ query: 'xay cau' })).toEqual(['bridge']);
    expect(f({ query: 'zzzz' })).toEqual([]);
    expect(f({ group: 'meaning', proOnly: true }).every((id) => ['whack', 'lane-runner', 'slice'].includes(id))).toBe(true);
  });

  it('mọi game có ít nhất một ý luật chơi, và mọi chuỗi hiển thị đều có bản dịch tiếng Anh', () => {
    for (const g of GAMES) expect(RULE_PILLS[g.id].length, g.id).toBeGreaterThan(0);
    const keys = [...Object.values(GROUP_TAG_KEY), ...Object.values(GROUP_TAB_KEY), ...GAMES.flatMap((g) => RULE_PILLS[g.id])];
    for (const k of keys) expect(EN[k], k).toBeTruthy();
  });
});

describe('GameLauncher (widget nổi bật + bảng chọn nguồn từ)', () => {
  const NAMES = ['river', 'stone', 'cloud', 'bridge', 'garden', 'window'];
  const topic = (id: string, band: LevelBand, title: string, words = NAMES): Topic => ({
    ...makeTopic(id, band, words.map((w, i) => makeWord(`${id}-${i}`, w, { topicId: id, band, collocation: `big ${w}`, example: `I see the ${w}.` }))),
    title,
  });
  const A = topic('a', '0-3.0', 'Family');
  const B = topic('b', '0-3.0', 'Food');
  const SMALL = topic('s', '0-3.0', 'Tiny', ['aa', 'bb']); // quá ít từ cho mọi trò
  const D = topic('d', '3.5-5.0', 'Business');

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const setup = (over: Partial<React.ComponentProps<typeof GameLauncher>> = {}) => {
    const h = { onSelectBand: vi.fn(), onLaunch: vi.fn(), onLaunchSpecial: vi.fn(), onLockedClick: vi.fn(), onOpenLeaderboard: vi.fn() };
    const props: React.ComponentProps<typeof GameLauncher> = {
      selected: 'falling',
      isPro: true,
      topics: [A, B, SMALL, D],
      stats: emptyStats(),
      band: '0-3.0',
      lockedTopicIds: new Set(),
      ...h,
      ...over,
    };
    render(
      <LocaleProvider>
        <GameLauncher {...props} />
      </LocaleProvider>
    );
    return h;
  };
  const cards = () => screen.getAllByTestId('game-card');
  const card = (name: string) => cards().find((c) => c.getAttribute('aria-label') === name)!;
  const tileOf = (name: string) => card(name).closest('li')!;
  const wait = (ms = 300) => act(() => void vi.advanceTimersByTime(ms));
  const drawer = () => within(screen.getByRole('dialog', { name: 'Bảng khởi hành' }));
  const open = (name: string) => {
    fireEvent.click(card(name));
    wait();
    return drawer();
  };
  const showAll = () => fireEvent.click(screen.getByTestId('show-all'));

  it('tiêu đề đếm số chế độ; hàng nổi bật có 8 widget lớn nhỏ xen kẽ, mỗi chế độ một màu, kèm ô Xem tất cả', () => {
    setup();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(`Đấu trường Từ vựng (${GAMES.length} chế độ)`);
    expect(cards()).toHaveLength(8);
    const sizes = cards().map((c) => c.closest('li')!.className);
    expect(sizes[0]).toContain('c2 r2'); // 2×2
    expect(sizes[1]).not.toContain('c2'); // 1×1
    expect(sizes[3]).toContain('c2'); // 2×1
    expect(new Set(FEATURED.map((f) => GAME_COLOR[f.id].bg)).size).toBe(8); // mỗi chế độ nổi bật một màu
    expect(screen.getByTestId('show-all').textContent).toContain(`Xem tất cả ${GAMES.length} chế độ`);
    expect(screen.queryByRole('dialog')).toBeNull(); // bảng nguồn từ chưa mở
  });

  it('mọi thẻ có một kiểu chân thẻ duy nhất; thẻ đang chọn ghi Đang chọn ✓; có nhãn kỹ năng', () => {
    setup();
    expect(card('Chữ rơi').getAttribute('data-selected')).toBe('true');
    expect(tileOf('Chữ rơi').textContent).toContain('Đang chọn ✓');
    expect(tileOf('Chữ rơi').textContent).toContain('Chính tả');
    for (const c of cards()) {
      const li = c.closest('li')!;
      expect(/Đang chọn ✓|Chọn →|Chơi ngay ▶/.test(li.textContent!), li.textContent!).toBe(true);
    }
    expect(tileOf('Sinh tồn vô tận').textContent).toContain('Chơi ngay ▶'); // vào thẳng
    expect(tileOf('Bản đồ phiêu lưu').textContent).toContain('Chơi ngay ▶');
    expect(tileOf('Nghe rồi bắn').textContent).toContain('Chọn →'); // cần chọn chủ đề
    expect(tileOf('Chữ rơi').textContent).toContain('Phản xạ gõ phím'); // ô lớn 2×2 hiện thêm các ý luật chơi
    expect(tileOf('Bản đồ phiêu lưu').textContent).not.toContain('5 chặng mỗi đảo'); // ô nhỏ thì không
  });

  it('bấm một lần: chọn game rồi mở bảng nguồn từ sau một nhịp, không mở ngay', () => {
    setup();
    fireEvent.click(card('Nghe rồi bắn'));
    expect(card('Nghe rồi bắn').getAttribute('data-selected')).toBe('true');
    expect(screen.queryByRole('dialog')).toBeNull();
    wait();
    const d = drawer();
    expect(d.getByRole('heading', { name: 'Nghe rồi bắn' })).toBeTruthy();
    expect(d.getAllByTestId('source-topic').length).toBeGreaterThan(0);
    expect(within(screen.getByRole('dialog', { name: 'Bảng khởi hành' })).getByLabelText('Luật chơi nhanh')).toBeTruthy();
  });

  it('game đặc biệt: bảng hiện thông tin đấu trường với kỷ lục cá nhân, không có danh sách nguồn từ', () => {
    setup({ stats: emptyStats({ bestEndless: 4321 }) });
    const d = open('Sinh tồn vô tận');
    expect(within(screen.getByTestId('special-info')).getByText('4321')).toBeTruthy();
    expect(d.queryAllByTestId('source-topic')).toHaveLength(0);
    expect(screen.getByTestId('launch').textContent).toContain('BẮT ĐẦU CHƠI: Sinh tồn vô tận');
  });

  it('bấm đúp: chơi ngay game đặc biệt, không mở bảng', () => {
    const h = setup();
    fireEvent.click(card('Trùm cuối tuần'));
    fireEvent.doubleClick(card('Trùm cuối tuần'));
    wait();
    expect(h.onLaunchSpecial).toHaveBeenCalledTimes(1);
    expect(h.onLaunchSpecial.mock.calls[0][0].id).toBe('weekly-boss');
    expect(screen.queryByRole('dialog')).toBeNull(); // nhịp chờ bảng đã bị huỷ
  });

  it('bấm đúp game chọn chủ đề: chơi ngay với nguồn từ mặc định; nguồn đã chọn lần trước được nhớ cho lần sau', () => {
    const h = setup();
    fireEvent.doubleClick(card('Chữ rơi'));
    expect(h.onLaunch).toHaveBeenCalledTimes(1);
    expect(h.onLaunch.mock.calls[0][2]).toBe(A); // chủ đề dùng được đầu tiên của cấp
    // chọn Food trong bảng rồi chơi => lần bấm đúp kế tiếp (kể cả sau khi mở lại trang) dùng Food
    const d = open('Chữ rơi');
    fireEvent.click(d.getAllByTestId('source-topic').find((r) => r.textContent!.includes('Food'))!);
    expect(JSON.parse(JSON.stringify(localStorage.getItem('study_voca_last_source')))).toBe('topic:b');
    cleanup();
    const h2 = setup();
    fireEvent.doubleClick(card('Chữ rơi'));
    expect(h2.onLaunch.mock.calls[0][2]).toBe(B);
  });

  it('khởi hành từ bảng: gọi onLaunch với chủ đề đã chọn và đóng bảng; game đặc biệt gọi onLaunchSpecial', () => {
    const h = setup();
    open('Chữ rơi');
    fireEvent.click(screen.getByTestId('launch'));
    expect(h.onLaunch).toHaveBeenCalledTimes(1);
    const [game, words, tp] = h.onLaunch.mock.calls[0];
    expect(game.id).toBe('falling');
    expect(tp).toBe(A);
    expect(words).toEqual(A.words);
    expect(screen.queryByRole('dialog')).toBeNull();

    const d = open('Chữ rơi');
    fireEvent.click(d.getAllByTestId('source-topic').find((r) => r.textContent!.includes('Food'))!);
    fireEvent.click(screen.getByTestId('launch'));
    expect(h.onLaunch.mock.calls[1][2]).toBe(B);

    open('Trùm cuối tuần');
    fireEvent.click(screen.getByTestId('launch'));
    expect(h.onLaunchSpecial.mock.calls[0][0].id).toBe('weekly-boss');
  });

  it('chủ đề không đủ dữ liệu cho trò thì bị khoá kèm lý do cụ thể, đổi trò vẫn kiểm tra lại theo trò mới', () => {
    setup({ selected: 'cloze' });
    showAll();
    open('Điền chỗ trống');
    const tiny = screen.getAllByTestId('source-topic').find((r) => r.textContent!.includes('Tiny')) as HTMLButtonElement;
    expect(tiny.disabled).toBe(true);
    expect(tiny.textContent).toContain('Chưa đủ câu ví dụ dùng được: có 2, cần 4.');
    fireEvent.keyDown(document, { key: 'Escape' });
    open('Chữ rơi');
    const tiny2 = screen.getAllByTestId('source-topic').find((r) => r.textContent!.includes('Tiny')) as HTMLButtonElement;
    expect(tiny2.disabled).toBe(true);
    expect(tiny2.textContent).toContain('Chưa đủ từ: có 2, cần 4.'); // lý do đổi theo trò
  });

  it('nguồn Từ khó trong Sổ tay: hiện số từ, chọn được khi đủ từ và chơi đúng danh sách đó (topic = null)', () => {
    const stats = emptyStats({ mistypedWordIds: ['a-0', 'a-1', 'b-2', 'b-3', 'b-4'] });
    const h = setup({ stats });
    const d = open('Chữ rơi');
    const hard = d.getByTestId('source-hard');
    expect(hard.textContent).toContain('Từ khó trong Sổ tay (5 từ)');
    fireEvent.click(hard);
    fireEvent.click(screen.getByTestId('launch'));
    const [, words, tp] = h.onLaunch.mock.calls[0];
    expect(tp).toBeNull();
    expect(words.map((w: { id: string }) => w.id).sort()).toEqual(['a-0', 'a-1', 'b-2', 'b-3', 'b-4']);
  });

  it('Sổ tay trống hoặc quá ít từ thì nguồn từ khó bị khoá', () => {
    setup();
    open('Chữ rơi');
    expect((screen.getByTestId('source-hard') as HTMLButtonElement).disabled).toBe(true);
    cleanup();
    setup({ stats: emptyStats({ mistypedWordIds: ['a-0', 'a-1'] }) });
    open('Chữ rơi');
    expect((screen.getByTestId('source-hard') as HTMLButtonElement).disabled).toBe(true);
  });

  it('nguồn Từ đang học dở: chỉ xuất hiện khi có chủ đề dở dang, được chọn sẵn và chơi đúng chủ đề đó', () => {
    setup();
    open('Chữ rơi');
    expect(screen.queryByTestId('source-resume')).toBeNull();
    cleanup();
    const h = setup({ stats: emptyStats({ completedWordIds: ['b-0', 'b-1', 'b-2'] }) }); // Food 3/6
    open('Chữ rơi');
    const row = screen.getByTestId('source-resume');
    expect(row.textContent).toContain('Từ đang học dở (Food • 3/6)');
    expect(row.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByTestId('launch'));
    expect(h.onLaunch.mock.calls[0][2]).toBe(B);
  });

  it('đổi cấp độ trong bảng gọi onSelectBand; chủ đề bị khoá (Free) gọi màn mở khoá chứ không được chọn', () => {
    const h = setup({ lockedTopicIds: new Set(['b']) });
    const d = open('Chữ rơi');
    fireEvent.click(within(d.getByRole('tablist', { name: 'Cấp độ' })).getAllByRole('tab')[1]);
    expect(h.onSelectBand).toHaveBeenCalledWith('3.5-5.0');
    fireEvent.click(d.getAllByTestId('source-topic').find((r) => r.textContent!.includes('Food'))!);
    expect(h.onLockedClick).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId('launch'));
    expect(h.onLaunch.mock.calls[0][2]).toBe(A); // vẫn chơi chủ đề dùng được
  });

  it('huy hiệu PRO chỉ hiện (dạng khoá) cho người dùng Free; tài khoản Pro không thấy badge PRO nào', () => {
    setup({ isPro: false });
    showAll();
    expect(within(tileOf('Chém chữ')).getByTestId('pro-badge').getAttribute('data-locked')).toBe('true');
    open('Chém chữ');
    expect(screen.getByTestId('launch').textContent).toContain('Mở khoá Pro để chơi Chém chữ');
    cleanup();
    setup({ isPro: true });
    showAll();
    expect(screen.queryAllByTestId('pro-badge')).toHaveLength(0);
  });

  it('Xem tất cả mở rộng thành mọi chế độ, Thu gọn trở lại 8 chế độ nổi bật', () => {
    setup();
    expect(cards()).toHaveLength(8);
    showAll();
    expect(cards()).toHaveLength(GAMES.length);
    expect(screen.getByTestId('show-all').textContent).toContain('Thu gọn');
    showAll();
    expect(cards()).toHaveLength(8);
  });

  it('lọc theo nhóm kèm số đếm, Pro, yêu thích và ô tìm; khi đang lọc hiện mọi kết quả khớp; không khớp thì báo rõ', () => {
    setup();
    const total = GAMES.length;
    expect(screen.getByRole('button', { name: `Tất cả (${total})` })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Chế độ Đặc biệt \(5\)/ }));
    expect(cards()).toHaveLength(5);
    expect(screen.queryByTestId('show-all')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: `Tất cả (${total})` }));
    fireEvent.click(screen.getByRole('button', { name: 'Pro' }));
    expect(cards().length).toBeGreaterThan(0);
    expect(cards().every((c) => GAMES.find((g) => g.nameKey === c.getAttribute('aria-label'))!.access === 'pro')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Pro' }));
    fireEvent.change(screen.getByPlaceholderText('Tìm trò chơi'), { target: { value: 'xay cau' } });
    expect(cards()).toHaveLength(1);
    fireEvent.change(screen.getByPlaceholderText('Tìm trò chơi'), { target: { value: 'zzzz' } });
    expect(screen.getByRole('status').textContent).toBe('Không tìm thấy trò chơi phù hợp.');
  });

  it('yêu thích: bấm tim lưu lại, bộ lọc Yêu thích chỉ hiện game đó, tim không đổi game đang chọn và không mở bảng', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Yêu thích Chữ rơi' }));
    wait();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(card('Chữ rơi').getAttribute('data-selected')).toBe('true');
    expect(JSON.parse(localStorage.getItem('study_voca_fav_games_v1')!)).toEqual(['falling']);
    fireEvent.click(screen.getByRole('button', { name: 'Yêu thích' }));
    expect(cards()).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Yêu thích' }));
    fireEvent.click(screen.getByRole('button', { name: 'Bỏ yêu thích Chữ rơi' }));
    expect(JSON.parse(localStorage.getItem('study_voca_fav_games_v1')!)).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Yêu thích' }));
    expect(screen.getByRole('status').textContent).toContain('Chưa có game yêu thích');
  });

  it('game yêu thích được ghim lên đầu hàng nổi bật (ô lớn nhất)', () => {
    localStorage.setItem('study_voca_fav_games_v1', JSON.stringify(['quiz']));
    setup();
    expect(cards()[0].getAttribute('aria-label')).toBe('Kiểm tra');
    expect(cards()[0].closest('li')!.className).toContain('c2 r2');
    expect(cards()).toHaveLength(8);
  });

  it('Esc và nền mờ đóng bảng nguồn từ', () => {
    setup();
    open('Chữ rơi');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    open('Chữ rơi');
    fireEvent.click(document.querySelector('.drawer-scrim')!);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('nút bảng xếp hạng chỉ có khi backend bật', () => {
    const h = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Bảng xếp hạng' }));
    expect(h.onOpenLeaderboard).toHaveBeenCalled();
    cleanup();
    setup({ onOpenLeaderboard: undefined });
    expect(screen.queryByRole('button', { name: 'Bảng xếp hạng' })).toBeNull();
  });
});

describe('màu và bố cục chế độ nổi bật', () => {
  it('mọi game có màu riêng; chữ trên nền đủ tương phản (≥ 4.5:1)', () => {
    const lum = (hex: string) => {
      const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    };
    for (const g of GAMES) {
      const c = GAME_COLOR[g.id];
      expect(c, g.id).toBeDefined();
      const [a, b] = [lum(c.bg), lum(c.ink)].sort((x, y) => y - x);
      expect((a + 0.05) / (b + 0.05), `${g.id} ${c.bg}/${c.ink}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('hàng nổi bật gồm 8 game có thật, không trùng, bố cục 2×2 + 1×1 + 1×1 + 2×1 + 2×1 + 1×1 + 1×1 + 2×1', () => {
    expect(FEATURED).toHaveLength(8);
    expect(new Set(FEATURED.map((f) => f.id)).size).toBe(8);
    for (const f of FEATURED) expect(GAMES.some((g) => g.id === f.id)).toBe(true);
    expect(FEATURED.map((f) => f.size)).toEqual(['big', 'small', 'small', 'wide', 'wide', 'small', 'small', 'wide']);
  });
});
