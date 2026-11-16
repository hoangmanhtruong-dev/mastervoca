// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import { LearnWorkspace } from '@/components/LearnWorkspace';
import { GAMES } from '@/games/registry';
import { defaultTopic, filterTopics, statusCounts, topicProgress } from '@/lib/learn';
import { soundService } from '@/services/soundService';
import { makeTopic, makeWord } from './helpers';
import type { LevelBand, Topic } from '@/types/vocab';

vi.mock('@/services/soundService', () => ({ soundService: { setSoundEnabled: vi.fn(), speakWord: vi.fn() } }));

beforeEach(() => localStorage.clear());
afterEach(() => cleanup());

const NAMES = ['river', 'stone', 'cloud', 'bridge', 'garden', 'window'];
const topic = (id: string, band: LevelBand, title: string, extra: Partial<Topic> = {}): Topic => ({
  ...makeTopic(id, band, NAMES.map((w, i) => makeWord(`${id}-${i}`, w, { topicId: id, band, collocation: `big ${w}`, example: `I see the ${w}.` }))),
  title,
  titleVi: `VI ${title}`,
  description: `Mô tả ${title}`,
  ...extra,
});
const A = topic('a', '0-3.0', 'Family');
const B = topic('b', '0-3.0', 'Food');
const C = topic('c', '0-3.0', 'Travel');
const D = topic('d', '3.5-5.0', 'Business');
const ALL = [A, B, C, D];
const ids = (t: Topic, n = 6) => t.words.slice(0, n).map((w) => w.id);

describe('lib/learn', () => {
  const done = new Set([...ids(A), ...ids(B, 2)]);

  it('topicProgress: trạng thái mới / đang học / hoàn thành và phần trăm', () => {
    expect(topicProgress(A, done)).toEqual({ done: 6, total: 6, pct: 100, status: 'done' });
    expect(topicProgress(B, done)).toEqual({ done: 2, total: 6, pct: 33, status: 'learning' });
    expect(topicProgress(C, done)).toEqual({ done: 0, total: 6, pct: 0, status: 'new' });
    expect(topicProgress({ ...C, words: [] }, done).status).toBe('new'); // chủ đề rỗng không bao giờ là hoàn thành
  });

  it('statusCounts và filterTopics theo trạng thái', () => {
    expect(statusCounts([A, B, C], done)).toEqual({ all: 3, done: 1, learning: 1, new: 1 });
    expect(filterTopics([A, B, C], done, 'learning', '').map((t) => t.id)).toEqual(['b']);
    expect(filterTopics([A, B, C], done, 'new', '').map((t) => t.id)).toEqual(['c']);
    expect(filterTopics([A, B, C], done, 'all', '')).toHaveLength(3);
  });

  it('lọc theo ô tìm: tên Anh/Việt của chủ đề hoặc bất kỳ từ nào, không phân biệt dấu', () => {
    const t1 = topic('x', '0-3.0', 'Weather', { titleVi: 'Thời tiết' });
    const t2 = { ...topic('y', '0-3.0', 'Home'), words: [makeWord('y-0', 'balcony', { vietnamese: 'ban công' })] };
    expect(filterTopics([t1, t2], new Set(), 'all', 'thoi tiet').map((t) => t.id)).toEqual(['x']);
    expect(filterTopics([t1, t2], new Set(), 'all', 'ban cong').map((t) => t.id)).toEqual(['y']);
    expect(filterTopics([t1, t2], new Set(), 'all', 'BALCON').map((t) => t.id)).toEqual(['y']);
    expect(filterTopics([t1, t2], new Set(), 'all', 'zzz')).toEqual([]);
    expect(filterTopics([t1, t2], new Set(), 'new', 'weather').map((t) => t.id)).toEqual(['x']); // kết hợp với trạng thái
  });

  it('defaultTopic: chủ đề đang học nhiều nhất, không thì chủ đề đầu tiên', () => {
    expect(defaultTopic([A, B, C], done)?.id).toBe('b'); // A đã xong, B đang học
    expect(defaultTopic([A, B, C], new Set())?.id).toBe('a');
    expect(defaultTopic([], done)).toBeUndefined();
    const more = new Set([...ids(B, 2), ...ids(C, 5)]);
    expect(defaultTopic([A, B, C], more)?.id).toBe('c'); // 5/6 hơn 2/6
  });
});

describe('Trang Học (LearnWorkspace)', () => {
  const setup = (over: Partial<React.ComponentProps<typeof LearnWorkspace>> = {}) => {
    const h = { onSelectBand: vi.fn(), onStartStudy: vi.fn(), onPractice: vi.fn(), onLockedClick: vi.fn(), onClearPreferred: vi.fn() };
    const props: React.ComponentProps<typeof LearnWorkspace> = {
      band: '0-3.0',
      topics: ALL,
      completedWordIds: [...ids(A), ...ids(B, 2)],
      lockedTopicIds: new Set(),
      ...h,
      ...over,
    };
    render(
      <LocaleProvider>
        <LearnWorkspace {...props} />
      </LocaleProvider>
    );
    return h;
  };
  const cards = () => screen.getAllByTestId('topic-card');
  const cardOf = (title: string) => cards().find((c) => c.textContent!.includes(title))!;
  const drawer = () => within(screen.getByRole('dialog', { name: 'Chi tiết chủ đề' }));
  const openTopic = (title: string) => {
    fireEvent.click(within(cardOf(title)).getByRole('button', { name: new RegExp(title) }));
    return drawer();
  };

  it('4 widget cấp độ chọn được; đang chọn thì tô màu cấp độ và có aria-selected; bấm đổi cấp độ', () => {
    const h = setup();
    const tabs = screen.getAllByRole('tab', { name: /Band/ });
    expect(tabs).toHaveLength(4);
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');
    expect(tabs[0].getAttribute('style')).toContain('--band-1'); // nền màu cấp độ
    expect(tabs[1].getAttribute('style')).not.toContain('--band-2'); // chưa chọn thì không tô
    expect(tabs[0].textContent).toContain('8/18 từ'); // 6 + 2 trên tổng 18 từ của cấp 0-3.0 (3 chủ đề x 6)
    expect(tabs[0].textContent).toContain('3 chủ đề');
    expect(tabs[0].textContent).toContain('44%');
    fireEvent.click(tabs[1]);
    expect(h.onSelectBand).toHaveBeenCalledWith('3.5-5.0');
  });

  it('lưới chủ đề: chủ đề đang học dở lên đầu và to hơn (2×1); mỗi thẻ có vòng X/Y và trạng thái đúng', () => {
    setup();
    expect(cards()).toHaveLength(3);
    expect(cards().map((c) => c.getAttribute('data-status'))).toEqual(['learning', 'done', 'new']);
    expect(cards()[0].textContent).toContain('Food');
    expect(cards()[0].closest('li')!.className).toContain('c2');
    expect(cards()[1].closest('li')!.className).not.toContain('c2');
    const ring = (i: number) => within(cards()[i]).getByRole('img', { name: /Đã thuộc/ });
    expect(ring(0).getAttribute('aria-label')).toBe('Đã thuộc 2/6 từ');
    expect(within(cards()[0]).getByTestId('status-badge').textContent).toBe('2/6');
    expect(within(cards()[1]).getByTestId('status-badge').textContent).toBe('6/6');
    expect(within(cards()[2]).getByTestId('status-badge').textContent).toBe('0/6');
    expect(cards()[0].textContent).toContain('Còn 4 từ để thuộc hết chủ đề');
  });

  it('lọc theo trạng thái có số đếm; ô tìm lọc chủ đề; không khớp thì báo rõ', () => {
    setup();
    expect(screen.getByRole('button', { name: 'Tất cả (3)' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Đang học (1)' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Hoàn thành (1)' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Chưa học (1)' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Chưa học (1)' }));
    expect(cards()).toHaveLength(1);
    expect(cards()[0].textContent).toContain('Travel');
    fireEvent.click(screen.getByRole('button', { name: 'Tất cả (3)' }));
    fireEvent.change(screen.getByPlaceholderText('Lọc chủ đề hoặc từ vựng...'), { target: { value: 'food' } });
    expect(cards()).toHaveLength(1);
    fireEvent.change(screen.getByPlaceholderText('Lọc chủ đề hoặc từ vựng...'), { target: { value: 'zzzz' } });
    expect(screen.getByRole('status').textContent).toBe('Không có chủ đề nào khớp.');
  });

  it('bấm thẻ chủ đề mở bảng chi tiết trượt từ phải (không chiếm cột cố định), chưa mở flashcard', () => {
    const h = setup();
    expect(screen.queryByRole('dialog')).toBeNull();
    const d = openTopic('Travel');
    expect(d.getByRole('heading', { name: 'Travel' })).toBeTruthy();
    expect(d.getByText('Mô tả Travel')).toBeTruthy();
    expect(d.getByTestId('inspector-progress').textContent).toBe('Đã thuộc 0/6 từ');
    const total = GAMES.filter((g) => g.source === 'topic').length;
    expect(d.getByTestId('playable-badge').textContent).toBe(`${total} chế độ luyện tập khả dụng`);
    expect(document.querySelector('.drawer-panel')).toBeTruthy();
    expect(h.onStartStudy).not.toHaveBeenCalled();
  });

  it('Esc, nút Đóng và nền mờ đều đóng bảng chi tiết', () => {
    setup();
    openTopic('Food');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    openTopic('Food');
    fireEvent.click(screen.getByRole('button', { name: 'Đóng' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    openTopic('Food');
    fireEvent.click(document.querySelector('.drawer-scrim')!);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('trong bảng: một nút chính Học Flashcard và nút phụ Luyện tập, gọi đúng chủ đề rồi đóng bảng', () => {
    const h = setup();
    let d = openTopic('Food');
    fireEvent.click(d.getByRole('button', { name: 'Học Flashcard' }));
    expect(h.onStartStudy).toHaveBeenLastCalledWith(B);
    expect(screen.queryByRole('dialog')).toBeNull();
    d = openTopic('Food');
    fireEvent.click(d.getByRole('button', { name: 'Luyện tập (Game)' }));
    expect(h.onPractice).toHaveBeenLastCalledWith(B);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('button', { name: /Practice/ })).toBeNull(); // không còn nhãn tiếng Anh lẫn lộn
  });

  it('nút Học nhanh / Luyện tập trên thẻ luôn hiện (mờ), rõ lên khi rê chuột; không bao giờ ẩn hẳn', () => {
    const h = setup();
    const row = within(cards()[2]).getByRole('button', { name: 'Học nhanh' }).parentElement!;
    expect(row.className).toContain('opacity-60');
    expect(row.className).toContain('group-hover:opacity-100');
    expect(row.className).toContain('focus-within:opacity-100');
    expect(row.className).not.toMatch(/(^|\s)(opacity-0|hidden|invisible)(\s|$)/);
    fireEvent.click(within(cards()[2]).getByRole('button', { name: 'Học nhanh' }));
    expect(h.onStartStudy).toHaveBeenLastCalledWith(C);
    fireEvent.click(within(cards()[1]).getByRole('button', { name: 'Luyện tập' }));
    expect(h.onPractice).toHaveBeenLastCalledWith(A);
  });

  it('danh sách từ trong bảng: nhãn trạng thái Đã thuộc / Chưa học (không phải nút), nghĩa tiếng Việt, nút loa phát âm', () => {
    setup();
    const d = openTopic('Food');
    const rows = d.getAllByTestId('word-row');
    expect(rows).toHaveLength(6);
    expect(rows.filter((r) => r.getAttribute('data-known') === 'true')).toHaveLength(2);
    expect(rows[0].textContent).toContain('Đã thuộc');
    expect(rows[5].textContent).toContain('Chưa học');
    // "Đã thuộc" ở đây là nhãn, không phải nút hành động; nút hành động ở nơi khác ghi "Đánh dấu đã thuộc"
    expect(d.queryByRole('button', { name: /Đã thuộc|Đánh dấu đã thuộc/ })).toBeNull();
    expect(within(rows[0]).getByText('nghĩa river').className).toContain('--meaning'); // nghĩa tiếng Việt dùng màu vàng quy định
    fireEvent.click(within(rows[0]).getByRole('button', { name: 'Nghe phát âm river' }));
    expect(soundService.speakWord).toHaveBeenCalledWith('river');
  });

  it('chủ đề bị khoá: thẻ có PRO, không có vòng tiến độ; bảng chỉ có nút Mở khoá Pro và đóng lại khi bấm', () => {
    const h = setup({ lockedTopicIds: new Set(['b']) });
    expect(within(cardOf('Food')).getByText('PRO')).toBeTruthy();
    expect(within(cardOf('Food')).queryByTestId('status-badge')).toBeNull();
    const d = openTopic('Food');
    expect(d.queryByRole('button', { name: 'Học Flashcard' })).toBeNull();
    fireEvent.click(d.getByRole('button', { name: 'Mở khoá Pro' }));
    expect(h.onLockedClick).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull(); // đóng bảng để màn mở khoá hiện lên trên
    fireEvent.click(within(cardOf('Food')).getByRole('button', { name: 'Học nhanh' }));
    expect(h.onLockedClick).toHaveBeenCalledTimes(2);
    expect(h.onStartStudy).not.toHaveBeenCalled();
  });

  it('nút Học tiếp ở đầu trang: tên chủ đề đang học dở kèm tiến độ; bấm sẽ chọn cấp đó và mở flashcard', () => {
    const h = setup({ band: '3.5-5.0' });
    fireEvent.click(screen.getByRole('button', { name: /Học tiếp: Food \(2\/6\)/ }));
    expect(h.onSelectBand).toHaveBeenCalledWith('0-3.0');
    expect(h.onStartStudy).toHaveBeenCalledWith(B);
  });

  it('chưa học gì thì nút gợi ý là Bắt đầu chủ đề đầu tiên; học xong hết thì không có nút', () => {
    setup({ completedWordIds: [] });
    expect(screen.getByRole('button', { name: /Bắt đầu: Family/ })).toBeTruthy();
    cleanup();
    setup({ completedWordIds: ALL.flatMap((t) => ids(t)) });
    expect(screen.queryByRole('button', { name: /Học tiếp|Bắt đầu:/ })).toBeNull();
  });

  it('banner game đã chọn trước có nút bỏ chọn', () => {
    const h = setup({ preferredGameName: 'Xây cầu' });
    expect(screen.getByText('Bạn đã chọn game Xây cầu. Bấm Luyện tập ở một chủ đề để chơi.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Bỏ chọn' }));
    expect(h.onClearPreferred).toHaveBeenCalled();
  });

  it('cấp độ không có chủ đề thì báo rõ, không lỗi', () => {
    setup({ band: '7.0-8.0' });
    expect(screen.getByText('Chưa có chủ đề nào trong cấp độ này.')).toBeTruthy();
  });
});
