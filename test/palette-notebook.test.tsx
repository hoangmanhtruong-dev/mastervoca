// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import { NotebookWorkspace } from '@/components/notebook/NotebookWorkspace';
import { fold, searchCommands, searchWords, type PaletteCommand } from '@/lib/core/search';
import { DEFAULT_FILTER, filterHardWords, hardWordsOf, notebookSummary } from '@/lib/learning/notebook';
import { soundService } from '@/services/soundService';
import { StorageService } from '@/services/storageService';
import { emptyStats, makeWord } from './helpers';

vi.mock('@/services/soundService', () => ({ soundService: { setSoundEnabled: vi.fn(), speakWord: vi.fn() } }));
vi.mock('@/lib/core/supabase', () => ({ getSupabase: () => null, isBackendConfigured: false }));

beforeEach(() => localStorage.clear());
afterEach(() => cleanup());
const wrap = (ui: React.ReactElement) => render(<LocaleProvider>{ui}</LocaleProvider>);

const W = [
  makeWord('1', 'bicycle', { vietnamese: 'xe đạp', partOfSpeech: 'noun', band: '0-3.0', topicName: 'Giao thông' }),
  makeWord('2', 'subway', { vietnamese: 'tàu điện ngầm', partOfSpeech: 'noun', band: '0-3.0' }),
  makeWord('3', 'bicker', { vietnamese: 'cãi nhau', partOfSpeech: 'verb', band: '3.5-5.0' }),
  makeWord('4', 'ride', { vietnamese: 'đi xe', partOfSpeech: 'verb', band: '0-3.0' }),
  makeWord('5', 'fast', { vietnamese: 'nhanh', partOfSpeech: 'adjective', band: '3.5-5.0' }),
];

describe('search', () => {
  it('fold bỏ dấu tiếng Việt và chữ đ', () => {
    expect(fold('  Đường Trẻ Em ')).toBe('duong tre em');
  });

  it('searchWords: trùng hẳn > bắt đầu > chứa > nghĩa; từ ngắn hơn trước khi cùng điểm; không phân biệt dấu', () => {
    expect(searchWords(W, 'bicycle').map((w) => w.word)[0]).toBe('bicycle');
    expect(searchWords(W, 'bic').map((w) => w.word)).toEqual(['bicker', 'bicycle']); // cùng "bắt đầu", bicker ngắn hơn
    expect(searchWords(W, 'ide').map((w) => w.word)).toEqual(['ride']); // chứa trong từ
    expect(searchWords(W, 'xe dap').map((w) => w.word)).toEqual(['bicycle']); // nghĩa, không dấu
    expect(searchWords(W, 'x').map((w) => w.word)).toEqual([]); // 1 ký tự không tìm theo nghĩa
    expect(searchWords(W, '   ')).toEqual([]);
    expect(searchWords(W, 'b', 1)).toHaveLength(1); // giới hạn số kết quả
  });

  it('searchCommands: để trống trả về tất cả; ưu tiên nhãn bắt đầu bằng; khớp từ khoá phụ', () => {
    const cmds: PaletteCommand[] = [
      { id: 'a', label: 'Cài đặt', keywords: 'settings', run: vi.fn() },
      { id: 'b', label: 'Bảng xếp hạng', keywords: 'leaderboard', run: vi.fn() },
      { id: 'c', label: 'Mở cài đặt âm thanh', run: vi.fn() },
    ];
    expect(searchCommands(cmds, '')).toHaveLength(3);
    expect(searchCommands(cmds, 'cai dat').map((c) => c.id)).toEqual(['a', 'c']);
    expect(searchCommands(cmds, 'leader').map((c) => c.id)).toEqual(['b']);
    expect(searchCommands(cmds, 'zzz')).toEqual([]);
  });
});

describe('notebook: lọc và sắp xếp', () => {
  const srs = (wrong: number, due: string) => ({ box: 1, due, wrong, seen: 5 });
  const stats = emptyStats({
    mistypedWordIds: ['1', '2', '3', '4'], // thứ tự thêm: 1 cũ nhất, 4 mới nhất
    srs: { '1': srs(2, '2026-03-20'), '2': srs(9, '2026-03-12'), '3': srs(4, '2026-03-30'), '4': srs(4, '2026-03-11') },
  });

  it('hay sai nhất; mới thêm; sắp quên (đến hạn sớm nhất)', () => {
    const ids = (f: Partial<typeof DEFAULT_FILTER>) => filterHardWords(W, stats, { ...DEFAULT_FILTER, ...f }).map((w) => w.id);
    expect(ids({ sort: 'wrong' })).toEqual(['2', '4', '3', '1']); // 9, rồi 4 (mới hơn trước), 4, 2
    expect(ids({ sort: 'new' })).toEqual(['4', '3', '2', '1']);
    expect(ids({ sort: 'forget' })).toEqual(['4', '2', '1', '3']);
  });

  it('chỉ lấy từ có trong sổ; lọc theo cấp và loại từ; kết hợp được', () => {
    const f = (x: Partial<typeof DEFAULT_FILTER>) => filterHardWords(W, stats, { ...DEFAULT_FILTER, ...x }).map((w) => w.id).sort();
    expect(f({})).toEqual(['1', '2', '3', '4']); // từ 5 không nằm trong sổ
    expect(f({ band: '0-3.0' })).toEqual(['1', '2', '4']);
    expect(f({ pos: 'verb' })).toEqual(['3', '4']);
    expect(f({ band: '0-3.0', pos: 'verb' })).toEqual(['4']);
    expect(f({ band: '3.5-5.0' }).length).toBeGreaterThanOrEqual(0);
  });
});

describe('Sổ tay: số đếm và tóm tắt', () => {
  it('hardWordsOf chỉ tính các từ còn tồn tại trong dữ liệu: id của chủ đề đã xoá không làm lệch số đếm', () => {
    const stats = emptyStats({ mistypedWordIds: ['1', '2', 'ghost-1', 'ghost-2', 'ghost-3'] });
    expect(stats.mistypedWordIds.length).toBe(5); // con số cũ đã gây lệch (huy hiệu hiện 5, danh sách chỉ có 2)
    expect(hardWordsOf(W, stats).map((w) => w.id).sort()).toEqual(['1', '2']);
  });

  it('notebookSummary: sai nhiều lần từ 3 lần; mới thêm gần đây trong 7 ngày', () => {
    const now = new Date('2026-03-10T12:00:00').getTime();
    const day = 86400000;
    const e = (wrong: number, u?: number) => ({ box: 1, due: '', wrong, seen: 1, u });
    const stats = emptyStats({ srs: { '1': e(5, now - 1 * day), '2': e(1, now - 3 * day), '3': e(3, now - 30 * day), '4': e(2, now - 8 * day) } });
    expect(notebookSummary(W.slice(0, 4), stats, now)).toEqual({ total: 4, repeated: 2, recent: 2 });
    expect(notebookSummary([], stats, now)).toEqual({ total: 0, repeated: 0, recent: 0 });
  });
});

describe('Trang Sổ tay (NotebookWorkspace)', () => {
  const stats = emptyStats({
    mistypedWordIds: ['1', '2', '3', '4', 'ghost'],
    srs: {
      '1': { box: 1, due: '', wrong: 2, seen: 1, u: Date.now() },
      '2': { box: 2, due: '2026-03-20', wrong: 9, seen: 12, u: Date.now() - 40 * 86400000 },
      '3': { box: 1, due: '', wrong: 4, seen: 1, u: Date.now() },
    },
    weeklyMisses: { '2026-W09': { '2': 2 }, '2026-W10': { '2': 5, '1': 1 }, '2026-W11': { '1': 3 } },
  });
  const open = (over: Partial<React.ComponentProps<typeof NotebookWorkspace>> = {}) => {
    const h = { onStatsUpdate: vi.fn(), onStartDrill: vi.fn() };
    wrap(<NotebookWorkspace words={W} stats={stats} isPro {...h} {...over} />);
    return h;
  };
  const cards = () => screen.getAllByTestId('hard-card');
  const names = () => cards().map((c) => (c.querySelector('h2') ?? c.querySelector('.text-\\[24px\\]'))!.textContent);
  const pick = (i: number) => fireEvent.click(within(cards()[i]).getAllByRole('button').find((b) => b.hasAttribute('aria-pressed'))!);

  it('huy hiệu đếm đúng số từ hiển thị (4, bỏ id không còn tồn tại) và khớp với danh sách thẻ và nút ôn', () => {
    open();
    expect(screen.getByTestId('notebook-count').textContent).toBe('4 từ');
    expect(cards()).toHaveLength(4);
    expect(screen.getByRole('button', { name: 'Ôn 4 từ này' })).toBeTruthy(); // cùng một con số ở mọi nơi
  });

  it('hai thẻ tóm tắt: sai nhiều lần và mới thêm gần đây', () => {
    open();
    expect(screen.getByTestId('repeated-pill').textContent).toContain('Sai nhiều lần: 2 từ'); // từ 2 (9 lần) và 3 (4 lần)
    expect(screen.getByTestId('recent-pill').textContent).toContain('Mới thêm gần đây: 2 từ'); // từ 1 và 3
  });

  it('thẻ từ hiển thị từ, IPA, loại từ, cấp độ, số lần sai, nghĩa; mặc định sắp hay sai nhất', () => {
    open();
    expect(names()[0]).toBe('subway'); // sai 9 lần
    const c = cards()[0];
    expect(c.textContent).toContain('/subway/');
    expect(c.textContent).toContain('n.');
    expect(c.textContent).toContain('0-3.0');
    expect(within(c).getByTestId('wrong-badge').textContent).toBe('Sai 9 lần');
    expect(c.textContent).toContain('tàu điện ngầm');
    expect(within(cards()[3]).getByTestId('wrong-badge').textContent).toBe('Mới thêm'); // từ chưa có lần sai nào ghi nhận
  });

  it('thẻ đang chọn nở thành 2×2 ngay trong lưới; không còn bảng chi tiết lặp lại bên cạnh', () => {
    open();
    expect(screen.queryByRole('complementary')).toBeNull();
    // mặc định thẻ đầu được chọn và nở ra
    expect(cards()[0].closest('li')!.className).toContain('c2 r2');
    expect(cards()[0].getAttribute('data-selected')).toBe('true');
    expect(within(cards()[0]).getByRole('heading', { name: 'subway' })).toBeTruthy();
    expect(cards().filter((c) => c.closest('li')!.className.includes('c2'))).toHaveLength(1); // chỉ một thẻ nở
    pick(2);
    expect(cards()[2].closest('li')!.className).toContain('c2 r2');
    expect(cards()[0].closest('li')!.className).not.toContain('c2');
    // câu ví dụ có tô sáng từ cần học, chỉ ở thẻ đang chọn
    const second = names()[2]!;
    const mark = screen.getByTestId('inspector-example').querySelector('mark')!;
    expect(mark.textContent!.toLowerCase()).toBe(second.toLowerCase());
    expect(screen.getAllByTestId('inspector-example')).toHaveLength(1);
  });

  it('thẻ nở hiện thêm lịch sử sai: số lần sai/lượt, lần sai gần nhất, hộp ôn tập, ngày ôn lại và cột theo tuần', () => {
    open();
    const h = within(screen.getByTestId('wrong-history'));
    expect(h.getByText(/Sai 9\/12 lượt/)).toBeTruthy();
    expect(h.getByText(/Lần sai gần nhất: \d{2}\/\d{2}/)).toBeTruthy();
    expect(h.getByText(/Hộp ôn tập 2\/5/)).toBeTruthy();
    expect(h.getByText(/Ôn lại vào 20\/03/)).toBeTruthy();
    const bars = h.getAllByTestId('history-bar');
    expect(bars.map((b) => b.getAttribute('data-count'))).toEqual(['2', '5', '0']); // từ "subway" (id 2) qua 3 tuần có dữ liệu
    expect(h.getByText('09')).toBeTruthy(); // nhãn tuần
  });

  it('thẻ nở hiện thêm từ cùng chủ đề (bấm để nghe), từ đang trong sổ có chấm đỏ', () => {
    open();
    const fam = within(screen.getByTestId('family'));
    expect(fam.getByText('Từ cùng chủ đề')).toBeTruthy();
    // 4 từ còn lại cùng chủ đề (bicycle, bicker, ride, fast); fast không nằm trong sổ
    const chips = fam.getAllByRole('button');
    expect(chips.map((c) => c.textContent).sort()).toEqual(['bicker', 'bicycle', 'fast', 'ride']);
    expect(chips.find((c) => c.textContent === 'fast')!.querySelector('span')).toBeNull();
    expect(chips.find((c) => c.textContent === 'bicycle')!.querySelector('span')).not.toBeNull();
    fireEvent.click(chips.find((c) => c.textContent === 'ride')!);
    expect(soundService.speakWord).toHaveBeenCalledWith('ride');
  });

  it('chỉ các từ cùng chủ đề mới là "cùng họ": từ khác chủ đề không xuất hiện', () => {
    const other = [...W.slice(0, 4), makeWord('9', 'alien', { topicId: 'x', band: '0-3.0' })];
    open({ words: other });
    const fam = within(screen.getByTestId('family'));
    expect(fam.queryByText('alien')).toBeNull();
  });

  it('mỗi thẻ có nút "Đánh dấu đã thuộc" (nút hành động) và xoá từ khỏi sổ', () => {
    const h = open();
    expect(screen.getAllByRole('button', { name: 'Đánh dấu đã thuộc' })).toHaveLength(4);
    fireEvent.click(within(cards()[0]).getByRole('button', { name: 'Đánh dấu đã thuộc' }));
    expect(StorageService.getStats().mistypedWordIds).not.toContain('2');
    expect(h.onStatsUpdate).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('✓ Đã thuộc')).toBeNull(); // không dùng chung chữ với nhãn trạng thái
  });

  it('ô tìm lọc theo từ hoặc nghĩa (không dấu); nút ôn cập nhật số từ; xoá bộ lọc khôi phục', () => {
    open();
    fireEvent.change(screen.getByPlaceholderText('Tìm từ hoặc nghĩa trong sổ tay...'), { target: { value: 'xe dap' } });
    expect(names()).toEqual(['bicycle']);
    expect(screen.getByTestId('drill-cta').textContent).toBe('Ôn 1 từ này');
    fireEvent.click(screen.getByRole('button', { name: 'Xoá bộ lọc' }));
    expect(cards()).toHaveLength(4);
    fireEvent.change(screen.getByPlaceholderText('Tìm từ hoặc nghĩa trong sổ tay...'), { target: { value: 'zzzz' } });
    expect(screen.getByText('Không có từ nào khớp bộ lọc.')).toBeTruthy();
  });

  it('3 bộ lọc: sắp xếp, cấp độ, loại từ; nút ôn đếm đúng theo danh sách đang lọc', () => {
    open();
    fireEvent.change(screen.getByLabelText('Loại từ'), { target: { value: 'verb' } });
    expect(names().sort()).toEqual(['bicker', 'ride']);
    expect(screen.getByTestId('drill-cta').textContent).toBe('Ôn 2 từ này');
    fireEvent.change(screen.getByLabelText('Loại từ'), { target: { value: 'all' } });
    fireEvent.change(screen.getByLabelText('Cấp độ'), { target: { value: '3.5-5.0' } });
    expect(names()).toEqual(['bicker']);
    fireEvent.change(screen.getByLabelText('Cấp độ'), { target: { value: 'all' } });
    fireEvent.change(screen.getByLabelText('Sắp xếp'), { target: { value: 'new' } });
    expect(names()[0]).toBe('ride'); // thêm vào sổ gần nhất (id 4)
  });

  it('widget hành động duy nhất dính ở đáy: có chế độ và nút Ôn N từ này; chọn chế độ rồi bấm gọi onStartDrill đúng chế độ và danh sách', () => {
    const h = open();
    const bar = screen.getByTestId('drill-bar');
    expect(bar.className).toContain('sticky');
    expect(bar.className).toContain('bottom-');
    expect(screen.getAllByTestId('drill-cta')).toHaveLength(1); // chỉ một nút hành động chính trên trang
    expect(screen.getByRole('radio', { name: /Bắn tập trung/ }).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByTestId('drill-cta'));
    expect(h.onStartDrill).toHaveBeenLastCalledWith('shoot', expect.any(Array));
    expect(h.onStartDrill.mock.calls[0][1]).toHaveLength(4);

    fireEvent.click(screen.getByRole('radio', { name: /Flashcard/ }));
    expect(screen.getByRole('radio', { name: /Flashcard/ }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByTestId('drill-cta').textContent).toBe('Ôn 4 từ này');
    fireEvent.click(screen.getByTestId('drill-cta'));
    expect(h.onStartDrill).toHaveBeenLastCalledWith('flashcard', expect.any(Array));

    fireEvent.click(screen.getByRole('radio', { name: /Nghe & gõ chính tả/ }));
    fireEvent.click(screen.getByTestId('drill-cta'));
    expect(h.onStartDrill).toHaveBeenLastCalledWith('spell', expect.any(Array));
  });

  it('chữ nút viết kiểu câu thường, không viết hoa toàn bộ', () => {
    open();
    const label = screen.getByTestId('drill-cta').textContent!;
    expect(label).not.toBe(label.toUpperCase());
    for (const r of screen.getAllByRole('radio')) expect(r.textContent).not.toBe(r.textContent!.toUpperCase());
  });

  it('chế độ nghe & gõ là Pro: người dùng Free thấy ổ khoá và nút Mở khoá (vẫn gọi onStartDrill để trang chính hiện màn mở khoá)', () => {
    const h = open({ isPro: false });
    expect(screen.getByRole('radio', { name: /Nghe & gõ chính tả/ }).querySelector('svg')).not.toBeNull(); // ổ khoá
    fireEvent.click(screen.getByRole('radio', { name: /Nghe & gõ chính tả/ }));
    expect(screen.getByTestId('drill-cta').textContent).toBe('Mở khoá Pro để luyện nghe & gõ');
    fireEvent.click(screen.getByTestId('drill-cta'));
    expect(h.onStartDrill).toHaveBeenCalledWith('spell', expect.any(Array));
  });

  it('tài khoản Pro không thấy ổ khoá hay chữ PRO ở chế độ nghe & gõ', () => {
    open({ isPro: true });
    const r = screen.getByRole('radio', { name: /Nghe & gõ chính tả/ });
    expect(r.querySelector('svg')).toBeNull();
    expect(r.textContent).not.toMatch(/PRO/);
  });

  it('quá ít từ cho chế độ chơi thì khoá nút kèm lý do; flashcard thì vẫn được', () => {
    const few = emptyStats({ mistypedWordIds: ['1', '2'], srs: {} });
    open({ stats: few });
    expect((screen.getByTestId('drill-cta') as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole('status').textContent).toBe('Cần ít nhất 4 từ để chơi chế độ này, bộ lọc hiện có 2.');
    fireEvent.click(screen.getByRole('radio', { name: /Flashcard/ }));
    expect((screen.getByTestId('drill-cta') as HTMLButtonElement).disabled).toBe(false);
  });

  it('sổ trống thì hiện lời chúc và không có nút luyện', () => {
    open({ stats: emptyStats() });
    expect(screen.getByText('Chưa có từ khó nào!')).toBeTruthy();
    expect(screen.queryByTestId('drill-cta')).toBeNull();
    expect(screen.getByTestId('notebook-count').textContent).toBe('0 từ');
  });
});
