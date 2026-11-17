// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import { FlashcardScreen } from '@/components/FlashcardScreen';
import { soundService } from '@/services/soundService';
import { StorageService } from '@/services/storageService';
import { emptyStats, makeTopic, makeWord } from './helpers';
import type { UserStats, VocabWord } from '@/types/vocab';

vi.mock('@/services/soundService', () => ({ soundService: { setSoundEnabled: vi.fn(), speakWord: vi.fn(), playHitSound: vi.fn() } }));

const speak = soundService.speakWord as Mock;

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
});
afterEach(() => cleanup());

const words = [
  makeWord('1', 'airport', { vietnamese: 'sân bay hàng không', ipa: '/ˈeə.pɔːt/', collocation: 'international airport', hint: 'Nơi máy bay cất cánh', example: 'We arrived at the airport early.', exampleVi: 'Chúng tôi đến sân bay sớm.' }),
  makeWord('2', 'station', { vietnamese: 'nhà ga', example: 'The station is near.', exampleVi: 'Nhà ga ở gần.' }),
  makeWord('3', 'harbor', { vietnamese: 'bến cảng', example: 'Nothing matches here.', exampleVi: '' }),
];
const topic = { ...makeTopic('t', '0-3.0', words), title: 'Places & City Life' };

const mount = (over: { topic?: typeof topic; stats?: UserStats; locale?: 'en'; pool?: VocabWord[] } = {}) => {
  if (over.locale) localStorage.setItem('study_voca_locale', over.locale);
  const h = { onStartShooting: vi.fn(), onClose: vi.fn(), onStatsUpdate: vi.fn() };
  render(
    <LocaleProvider>
      <FlashcardScreen topic={over.topic ?? topic} stats={over.stats ?? emptyStats()} familyPool={over.pool} {...h} />
    </LocaleProvider>
  );
  return h;
};
const word = () => screen.getByTestId('fc-word').textContent;
const key = (k: string) => fireEvent.keyDown(window, { key: k });

describe('Học trước từ vựng: bố cục một màn hình (100vh, không cuộn)', () => {
  it('là một trang gói gọn trong 100vh từ 1024px; chừa chỗ trên đỉnh cho đảo động; không phải hộp thoại', () => {
    mount();
    expect(screen.queryByRole('dialog')).toBeNull();
    const main = screen.getByRole('main', { name: 'Học trước từ vựng' });
    expect(main.className).toContain('lg:h-screen');
    expect(main.className).toContain('lg:max-h-screen');
    expect(main.className).toContain('pt-16');
    expect(main.className).toContain('max-w-[1320px]');
    expect(main.parentElement!.className).toContain('lg:overflow-hidden');
    expect(screen.getByTestId('island')).toBeTruthy();
  });

  it('lưới 12 cột, 2 hàng đều: cột trái từ + nghĩa (5), cột phải ví dụ (7) rồi gõ thử / cụm từ (3 / 4); các ô là kính mờ', () => {
    mount();
    const grid = screen.getByTestId('fc-word-card').parentElement!;
    expect(grid.className).toContain('lg:grid-cols-12');
    expect(grid.className).toContain('lg:grid-rows-[1fr_1fr]');
    expect(grid.className).toContain('gap-3.5');
    const span = (id: string) => screen.getByTestId(id).className.match(/lg:col-span-(\d+)/)![1];
    expect([span('fc-word-card'), span('fc-meaning-card'), span('fc-example-card'), span('fc-spell-card'), span('fc-collocation-card')]).toEqual(['5', '5', '7', '3', '4']);
    expect(screen.getByTestId('fc-word-card').className).toContain('fc-hero');
    expect(screen.getByTestId('fc-word-card').className).toContain('rounded-[28px]');
    for (const id of ['fc-meaning-card', 'fc-spell-card', 'fc-example-card', 'fc-collocation-card']) {
      expect(screen.getByTestId(id).className).toContain('fc-glass');
      expect(screen.getByTestId(id).className).toContain('p-5');
    }
  });

  it('thanh đầu gọn: nhãn chủ đề + tiêu đề cùng hàng, dải từ trong chủ đề, nút Thoát (Esc); thanh đáy có phím tắt', () => {
    const h = mount();
    const header = screen.getByRole('banner');
    expect(header.className).toContain('lg:h-12');
    expect(within(header).getByText('Places & City Life')).toBeTruthy();
    expect(within(header).getByRole('heading', { level: 1, name: 'Học trước từ vựng' })).toBeTruthy();
    expect(screen.getAllByTestId('fc-chip').map((c) => c.textContent)).toEqual(['airport', 'station', 'harbor']);
    expect(within(header).getByRole('button', { name: 'Đóng' }).textContent).toContain('(Esc)');
    fireEvent.click(within(header).getByRole('button', { name: 'Đóng' }));
    expect(h.onClose).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('fc-bar').className).toContain('lg:h-16');
    expect(within(screen.getByTestId('fc-bar')).getByRole('radiogroup', { name: 'Tự đánh giá độ thuộc' })).toBeTruthy();
    expect(screen.getByText(/Space: Nghe • G: Gõ thử • B: Lưu sổ tay/)).toBeTruthy();
    // Chưa xem hết: "Từ sau" là nút chính (to, có Enter), nút chơi chỉ là lối thoát phụ
    expect(screen.getByTestId('fc-next').textContent).toContain('(Enter)');
    expect(screen.getByTestId('fc-next').className).toContain('h-12');
    expect(screen.getByTestId('fc-ready').getAttribute('data-ready')).toBe('false');
    expect(screen.getByTestId('fc-ready').textContent).toContain('Bỏ qua, chơi luôn');
  });
});

describe('Ô 1: từ chính và điều khiển âm thanh', () => {
  it('từ cỡ lớn, IPA, loại từ, cấp độ, số thứ tự, thanh tiến độ; tự đọc từ đầu tiên', () => {
    mount();
    const c = within(screen.getByTestId('fc-word-card'));
    expect(word()).toBe('airport');
    expect(c.getByText('/ˈeə.pɔːt/')).toBeTruthy();
    expect(c.getByText('noun')).toBeTruthy();
    expect(c.getByText('0-3.0')).toBeTruthy();
    expect(c.getByText('Từ 1 trên 3')).toBeTruthy();
    expect(c.getByRole('progressbar', { name: 'Tiến độ học' }).getAttribute('aria-valuenow')).toBe('33');
    expect(speak).toHaveBeenLastCalledWith('airport', 'en-US', 1);
  });

  it('nghe chuẩn 1.0x và nghe chậm 0.75x; loa lớn nghe chuẩn', () => {
    mount();
    speak.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Nghe chậm 0.75x' }));
    expect(speak).toHaveBeenLastCalledWith('airport', 'en-US', 0.75);
    fireEvent.click(screen.getByRole('button', { name: '1.0x' }));
    expect(speak).toHaveBeenLastCalledWith('airport', 'en-US', 1);
    fireEvent.click(screen.getByRole('button', { name: /Nghe phát âm chuẩn/ }));
    expect(speak).toHaveBeenLastCalledWith('airport', 'en-US', 1);
  });

  it('đổi giọng US / UK: đọc ngay bằng giọng mới và mọi lần nghe sau (kể cả ví dụ) dùng giọng đó', () => {
    mount();
    expect(screen.getByRole('button', { name: 'US' }).getAttribute('aria-pressed')).toBe('true');
    speak.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'UK' }));
    expect(speak).toHaveBeenLastCalledWith('airport', 'en-GB', 1);
    expect(screen.getByRole('button', { name: 'UK' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Nghe chậm 0.75x' }));
    expect(speak).toHaveBeenLastCalledWith('airport', 'en-GB', 0.75);
    fireEvent.click(screen.getByRole('button', { name: 'Nghe cả câu ví dụ' }));
    expect(speak).toHaveBeenLastCalledWith('We arrived at the airport early.', 'en-GB', 1);
  });

  it('đổi từ thì tự đọc từ mới', () => {
    mount();
    fireEvent.click(screen.getAllByTestId('fc-chip')[1]);
    expect(speak).toHaveBeenLastCalledWith('station', 'en-US', 1);
  });

  it('nút lưu vào Sổ tay từ khó: lưu vào dữ liệu, gọi onStatsUpdate; đã lưu thì bấm lần nữa sẽ bỏ khỏi sổ', () => {
    const h = mount();
    const btn = screen.getByTestId('fc-save');
    expect(btn.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(btn);
    expect(StorageService.getStats().mistypedWordIds).toContain('1');
    expect(h.onStatsUpdate).toHaveBeenCalledTimes(1);
    expect(h.onStatsUpdate.mock.calls[0][0].mistypedWordIds).toContain('1');
    cleanup();
    const h2 = mount({ stats: emptyStats({ mistypedWordIds: ['1'] }) });
    expect(screen.getByTestId('fc-save').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Bỏ khỏi Sổ tay từ khó' })).toBeTruthy();
    fireEvent.click(screen.getByTestId('fc-save'));
    expect(h2.onStatsUpdate.mock.calls[0][0].mistypedWordIds).not.toContain('1');
  });
});

describe('Ô 2: nghĩa, chế độ che nghĩa, gợi ý và từ gia đình', () => {
  it('nghĩa tiếng Việt màu vàng quy định và gợi ý phản xạ trong hộp lồng', () => {
    mount();
    expect(screen.getByTestId('fc-meaning').textContent).toBe('sân bay hàng không');
    expect(screen.getByTestId('fc-meaning').className).toContain('--meaning');
    expect(within(screen.getByTestId('fc-hint')).getByText('Nơi máy bay cất cánh')).toBeTruthy();
    expect(screen.getByTestId('fc-hint').className).toContain('rounded-[18px]');
  });

  it('chế độ che nghĩa: bật thì làm mờ và nhớ lựa chọn; phím H hiện nghĩa; đổi từ thì che lại', () => {
    mount();
    const m = () => screen.getByTestId('fc-meaning');
    expect(m().getAttribute('data-hidden')).toBe('false');
    fireEvent.click(screen.getByTestId('fc-recall'));
    expect(m().getAttribute('data-hidden')).toBe('true');
    expect(m().className).toContain('blur-md');
    expect(m().className).toContain('group-hover:blur-none'); // rê chuột cũng hiện
    expect(localStorage.getItem('study_voca_recall_mode')).toBe('1');
    key('h');
    expect(m().getAttribute('data-hidden')).toBe('false');
    key('ArrowRight');
    key('h');
    key('ArrowRight');
    expect(m().getAttribute('data-hidden')).toBe('true'); // từ mới: che lại
    fireEvent.click(screen.getByTestId('fc-recall'));
    expect(m().getAttribute('data-hidden')).toBe('false');
    expect(localStorage.getItem('study_voca_recall_mode')).toBe('0');
  });

  it('chế độ che nghĩa được nhớ cho lần mở sau', () => {
    localStorage.setItem('study_voca_recall_mode', '1');
    mount();
    expect(screen.getByTestId('fc-recall').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('fc-meaning').getAttribute('data-hidden')).toBe('true');
  });

  it('từ gia đình: không có từ cùng gốc thì hiện các từ cùng chủ đề (kèm loại từ); bấm pill để nghe từ đó', () => {
    mount();
    const fam = within(screen.getByTestId('fc-family'));
    expect(fam.getByText('Từ liên quan (cùng chủ đề)')).toBeTruthy();
    const pills = fam.getAllByTestId('fc-family-pill');
    expect(pills.map((p) => p.textContent)).toEqual(['station (n)', 'harbor (n)']);
    fireEvent.click(pills[0]);
    expect(speak).toHaveBeenLastCalledWith('station', 'en-US', 1);
  });

  it('từ gia đình: có từ cùng gốc trong toàn bộ dữ liệu thì ưu tiên hiện chúng', () => {
    const nut = makeWord('9', 'nutrition', { vietnamese: 'dinh dưỡng', example: 'Good nutrition matters.' });
    const t = { ...makeTopic('x', '0-3.0', [nut]), title: 'Food' };
    mount({ topic: t, pool: [nut, makeWord('10', 'nutritionist'), makeWord('11', 'nutritious')] });
    const fam = within(screen.getByTestId('fc-family'));
    expect(fam.getByText('Từ cùng gốc')).toBeTruthy();
    expect(fam.getAllByTestId('fc-family-pill').map((p) => p.textContent)).toEqual(['nutritionist (n)', 'nutritious (n)']);
  });

  it('từ không có gợi ý thì không hiện hộp gợi ý; giao diện tiếng Anh ẩn gợi ý tiếng Việt và dùng định nghĩa tiếng Anh', async () => {
    mount();
    fireEvent.click(screen.getAllByTestId('fc-chip')[1]);
    expect(screen.queryByTestId('fc-hint')).toBeNull();
    cleanup();
    const t = { ...topic, words: [{ ...words[0], meanings: { vi: 'sân bay', en: 'a place where planes land' } }, ...words.slice(1)] };
    mount({ topic: t, locale: 'en' });
    expect(await screen.findByRole('main', { name: 'Pre-study vocabulary' })).toBeTruthy();
    expect(screen.getByTestId('fc-meaning').textContent).toBe('a place where planes land');
    expect(screen.queryByTestId('fc-hint')).toBeNull();
  });
});

describe('Ô 3: gõ thử và mẹo nhớ', () => {
  const input = () => screen.getByTestId('fc-spell') as HTMLInputElement;

  it('gợi ý chữ cái mờ a _ _ p o r t và mẹo air + port', () => {
    mount();
    expect(screen.getByTestId('fc-spell-hint').textContent).toBe('a _ _ p o r t');
    expect(screen.getByTestId('fc-mnemonic').textContent).toContain('air (không khí) + port (cảng) = sân bay hàng không');
  });

  it('mẹo nhớ ở giao diện tiếng Anh không chen chữ Việt; từ không có quy tắc thì mô tả hình dạng chữ', async () => {
    mount({ locale: 'en' });
    await screen.findByRole('main', { name: 'Pre-study vocabulary' });
    expect(screen.getByTestId('fc-mnemonic').textContent).toContain('air + port = ');
    expect(screen.getByTestId('fc-mnemonic').textContent).not.toContain('không khí');
    cleanup();
    localStorage.clear();
    mount();
    fireEvent.click(screen.getAllByTestId('fc-chip')[1]); // station
    expect(screen.getByTestId('fc-mnemonic').textContent).toContain('7 chữ cái · bắt đầu bằng "s"');
  });

  it('gõ sai không báo đúng; gõ đúng: chữ xanh, tiếng ting, +5 XP lưu vào dữ liệu, đảo động báo +5 XP', async () => {
    const h = mount();
    const before = StorageService.getStats().xp;
    fireEvent.change(input(), { target: { value: 'airpor' } });
    expect(screen.queryByText('Chính xác!')).toBeNull();
    expect(soundService.playHitSound).not.toHaveBeenCalled();
    fireEvent.change(input(), { target: { value: 'Airport' } });
    expect(screen.getByText('Chính xác!')).toBeTruthy();
    expect(input().className).toContain('#30D158'); // chữ và viền chuyển xanh
    expect(soundService.playHitSound).toHaveBeenCalledTimes(1);
    expect(StorageService.getStats().xp).toBe(before + 5);
    expect(h.onStatsUpdate).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('+5 XP')).toBeTruthy();
    expect(screen.getByText('Gõ đúng "airport"')).toBeTruthy();
  });

  it('mỗi từ chỉ nhận XP một lần trong ngày: mở lại và gõ đúng lần nữa không cộng thêm', () => {
    mount();
    fireEvent.change(input(), { target: { value: 'airport' } });
    const xp = StorageService.getStats().xp;
    cleanup();
    const h = mount();
    fireEvent.change(input(), { target: { value: 'airport' } });
    expect(screen.getByText('Chính xác!')).toBeTruthy(); // vẫn báo đúng
    expect(StorageService.getStats().xp).toBe(xp);
    expect(h.onStatsUpdate).not.toHaveBeenCalled();
  });

  it('phím G đưa con trỏ vào ô gõ; khi đang gõ các phím tắt (b, ←, →) không kích hoạt; Esc chỉ rời ô gõ', () => {
    const h = mount();
    key('g');
    expect(document.activeElement).toBe(input());
    fireEvent.keyDown(input(), { key: 'b' });
    fireEvent.keyDown(input(), { key: 'ArrowRight' });
    expect(word()).toBe('airport');
    expect(h.onStatsUpdate).not.toHaveBeenCalled();
    fireEvent.keyDown(input(), { key: 'Escape' });
    expect(h.onClose).not.toHaveBeenCalled();
  });

  it('đổi từ thì xoá ô gõ và gợi ý chữ cái đổi theo từ mới', () => {
    mount();
    fireEvent.change(input(), { target: { value: 'air' } });
    key('ArrowRight');
    expect(input().value).toBe('');
    expect(screen.getByTestId('fc-spell-hint').textContent).toBe('s _ _ t i o n');
  });
});

describe('Ô 4 và 5: ví dụ, cụm từ, tự đánh giá', () => {
  it('ví dụ có từ khoá tô pill vàng, bản dịch tiếng Việt, nghe cả câu', () => {
    mount();
    const ex = screen.getByTestId('fc-example');
    expect(ex.querySelector('mark')!.textContent).toBe('airport');
    expect(ex.querySelector('mark')!.className).toContain('--meaning');
    expect(within(screen.getByTestId('fc-example-card')).getByText('Chúng tôi đến sân bay sớm.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Nghe cả câu ví dụ' }));
    expect(speak).toHaveBeenLastCalledWith('We arrived at the airport early.', 'en-US', 1);
  });

  it('chế độ điền từ vào câu: từ khoá thành [ ___ ], bấm lại thì hiện; đổi từ thì tắt; câu không chứa từ thì khoá nút', () => {
    mount();
    const btn = screen.getByTestId('fc-cloze');
    fireEvent.click(btn);
    expect(screen.getByTestId('fc-example').textContent).toContain('[ ___ ]');
    expect(screen.getByTestId('fc-example').textContent).not.toContain('airport');
    expect(btn.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(btn);
    expect(screen.getByTestId('fc-example').textContent).toContain('airport');
    fireEvent.click(btn);
    key('ArrowRight');
    expect(screen.getByTestId('fc-cloze').getAttribute('aria-pressed')).toBe('false');
    key('ArrowRight'); // harbor: ví dụ không chứa từ
    expect((screen.getByTestId('fc-cloze') as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId('fc-example').textContent).toContain('Nothing matches here.');
  });

  it('cụm từ ghi điểm kèm nút nghe; từ không có cụm từ thì báo rõ', () => {
    mount();
    expect(screen.getByTestId('fc-collocation').textContent).toBe('international airport');
    fireEvent.click(screen.getByRole('button', { name: 'Nghe cụm từ' }));
    expect(speak).toHaveBeenLastCalledWith('international airport', 'en-US', 1);
    key('ArrowRight');
    expect(screen.getByTestId('fc-collocation').textContent).toBe('Chưa có cụm từ cho từ này');
    expect(screen.queryByRole('button', { name: 'Nghe cụm từ' })).toBeNull();
  });

  it('Quên / Khó: tự thêm vào Sổ tay từ khó và chấm đỏ trên dải từ', () => {
    const h = mount();
    fireEvent.click(screen.getByTestId('fc-rate-hard'));
    expect(StorageService.getStats().mistypedWordIds).toContain('1');
    expect(h.onStatsUpdate).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('fc-rate-hard').getAttribute('aria-checked')).toBe('true');
    expect(word()).toBe('airport'); // ở lại từ này
    expect(within(screen.getAllByTestId('fc-chip')[0]).getByTestId('fc-dot').getAttribute('style')).toContain('rgb(255, 69, 58)');
  });

  it('Hơi nhớ: chỉ ghi nhận mức, không thêm vào Sổ tay, không chuyển từ', () => {
    const h = mount();
    fireEvent.click(screen.getByTestId('fc-rate-meh'));
    expect(screen.getByTestId('fc-rate-meh').getAttribute('aria-checked')).toBe('true');
    expect(h.onStatsUpdate).not.toHaveBeenCalled();
    expect(word()).toBe('airport');
  });

  it('Đã thuộc lòng: chuyển luôn sang từ tiếp theo; ở từ cuối thì ở lại', () => {
    mount();
    fireEvent.click(screen.getByTestId('fc-rate-sure'));
    expect(word()).toBe('station');
    fireEvent.click(screen.getByTestId('fc-rate-sure'));
    expect(word()).toBe('harbor');
    fireEvent.click(screen.getByTestId('fc-rate-sure'));
    expect(word()).toBe('harbor');
    expect(within(screen.getAllByTestId('fc-chip')[0]).getByTestId('fc-dot').getAttribute('style')).toContain('rgb(48, 209, 88)');
  });

  it('mỗi từ có mức tự đánh giá riêng', () => {
    mount();
    fireEvent.click(screen.getByTestId('fc-rate-meh'));
    key('ArrowRight');
    expect(screen.getByTestId('fc-rate-meh').getAttribute('aria-checked')).toBe('false');
    key('ArrowLeft');
    expect(screen.getByTestId('fc-rate-meh').getAttribute('aria-checked')).toBe('true');
  });
});

describe('Điều hướng và phím tắt', () => {
  it('Từ trước / Từ sau, dải từ có chấm xanh cho từ đã xem, bấm chip nhảy tới từ bất kỳ', () => {
    mount();
    const chips = () => screen.getAllByTestId('fc-chip');
    expect(chips().map((c) => c.getAttribute('data-seen'))).toEqual(['true', 'false', 'false']);
    const prev = screen.getByRole('button', { name: /Từ trước/ }) as HTMLButtonElement;
    const next = screen.getByRole('button', { name: /Từ sau/ }) as HTMLButtonElement;
    expect(prev.disabled).toBe(true);
    fireEvent.click(chips()[2]);
    expect(word()).toBe('harbor');
    expect(chips().map((c) => c.getAttribute('data-seen'))).toEqual(['true', 'false', 'true']);
    expect(chips()[2].getAttribute('aria-current')).toBe('true');
    expect(next.disabled).toBe(true);
    fireEvent.click(prev);
    expect(word()).toBe('station');
    expect(within(chips()[1]).getByTestId('fc-dot').getAttribute('style')).toContain('rgb(48, 209, 88)');
  });

  it('← → đổi từ (không vượt hai đầu), Space nghe, B lưu Sổ tay', () => {
    const h = mount();
    key('ArrowLeft');
    expect(word()).toBe('airport');
    key('ArrowRight');
    key('ArrowRight');
    key('ArrowRight');
    expect(word()).toBe('harbor');
    speak.mockClear();
    key(' ');
    expect(speak).toHaveBeenCalledWith('harbor', 'en-US', 1);
    key('b');
    expect(h.onStatsUpdate).toHaveBeenCalledTimes(1);
    expect(StorageService.getStats().mistypedWordIds).toContain('3');
  });

  it('Enter sang từ kế tiếp; chỉ khi đã xem hết mới bắt đầu chơi; Esc thoát; Enter/Space trên nút khác không kích hoạt thao tác thêm', () => {
    const h = mount();
    for (let i = 0; i < words.length - 1; i++) {
      key('Enter');
      expect(h.onStartShooting).not.toHaveBeenCalled();
    }
    expect(screen.getByTestId('fc-ready').getAttribute('data-ready')).toBe('true');
    expect(screen.getByTestId('fc-ready').textContent).toContain('(Enter)');
    key('Enter');
    expect(h.onStartShooting).toHaveBeenCalledWith(words);
    fireEvent.keyDown(screen.getByTestId('fc-rate-meh'), { key: 'Enter' });
    expect(h.onStartShooting).toHaveBeenCalledTimes(1);
    speak.mockClear();
    fireEvent.keyDown(screen.getByTestId('fc-rate-meh'), { key: ' ' });
    expect(speak).not.toHaveBeenCalled();
    key('Escape');
    expect(h.onClose).toHaveBeenCalledTimes(1);
  });

  it('nút Đã nhớ, sẵn sàng chơi! gọi onStartShooting', () => {
    const h = mount();
    fireEvent.click(screen.getByTestId('fc-ready'));
    expect(h.onStartShooting).toHaveBeenCalledWith(words);
  });

  it('chủ đề rỗng thì báo rõ và vẫn thoát được', () => {
    const h = mount({ topic: { ...topic, words: [] } });
    expect(screen.getByText('Chủ đề này chưa có từ nào.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Thoát' }));
    expect(h.onClose).toHaveBeenCalledTimes(1);
  });

  it('thông báo trên đảo hiện rồi tự co sau vài giây', () => {
    vi.useFakeTimers();
    try {
      mount();
      fireEvent.change(screen.getByTestId('fc-spell'), { target: { value: 'airport' } });
      act(() => void vi.advanceTimersByTime(20));
      expect(screen.getByTestId('island').getAttribute('data-state')).toBe('event');
      act(() => void vi.advanceTimersByTime(3300));
      expect(screen.getByTestId('island').getAttribute('data-state')).toBe('collapsed');
    } finally {
      vi.useRealTimers();
    }
  });
});
