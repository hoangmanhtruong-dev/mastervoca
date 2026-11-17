// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import { Dashboard } from '@/components/Dashboard';
import { PracticeModal } from '@/components/PracticeModal';
import { GAMES } from '@/games/registry';
import { topicGameSupport } from '@/lib/gameSupport';
import { soundService } from '@/services/soundService';
import { StorageService } from '@/services/storageService';
import { emptyStats, makeTopic, makeWord } from './helpers';
import type { UserStats, Topic } from '@/types/vocab';

vi.mock('@/services/soundService', () => ({ soundService: { setSoundEnabled: vi.fn(), speakWord: vi.fn() } }));

const TODAY = '2026-03-10';
beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${TODAY}T12:00:00`));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
const wrap = (ui: React.ReactElement) => render(<LocaleProvider>{ui}</LocaleProvider>);

const NAMES = ['river', 'stone', 'cloud', 'bridge', 'garden', 'window'];
/** Chủ đề đầy đủ dữ liệu: đủ cụm từ, câu ví dụ chứa từ, từ chỉ gồm chữ cái */
const richTopic = (id = 'rich', band: Topic['band'] = '0-3.0') =>
  makeTopic(id, band, NAMES.map((w, i) => makeWord(`${id}-${i}`, w, { topicId: id, band, collocation: `big ${w}`, example: `I see the ${w} today.` })));
/** Chủ đề thiếu dữ liệu: không có cụm từ, câu ví dụ không chứa từ, từ có khoảng trắng */
const poorTopic = () =>
  makeTopic('poor', '0-3.0', ['ice cream', 'high school', 'well being', 'take off'].map((w, i) => makeWord(`poor-${i}`, w, { topicId: 'poor', example: 'Nothing here.' })));

describe('topicGameSupport: chủ đề khác nhau hỗ trợ trò khác nhau', () => {
  it('chủ đề đầy đủ dữ liệu chơi được mọi trò chọn theo chủ đề', () => {
    const t = richTopic();
    for (const g of GAMES.filter((x) => x.source === 'topic')) {
      expect(topicGameSupport(g.id, t.words).ok, g.id).toBe(true);
    }
  });

  it('chủ đề thiếu dữ liệu: không chơi được Điền chỗ trống, Xây cầu, Xếp chữ rơi, Nối chữ, nhưng vẫn chơi được trò chỉ cần từ', () => {
    const t = poorTopic();
    for (const id of ['cloze', 'bridge', 'letter-stack', 'word-grid'] as const) {
      const s = topicGameSupport(id, t.words);
      expect(s.ok, id).toBe(false);
      expect(s.have).toBe(0);
    }
    for (const id of ['quiz', 'flip-match', 'true-false', 'falling', 'slice'] as const) expect(topicGameSupport(id, t.words).ok, id).toBe(true);
  });

  it('báo đúng số lượng khả dụng và loại dữ liệu; chủ đề quá nhỏ thì cả trò chỉ cần từ cũng không chơi được', () => {
    const words = richTopic().words.slice(0, 5).map((w, i) => (i < 2 ? { ...w, collocation: undefined } : w));
    expect(topicGameSupport('bridge', words)).toMatchObject({ ok: false, kind: 'phrases', have: 3, need: 4, total: 5 });
    expect(topicGameSupport('whack', richTopic().words)).toMatchObject({ ok: true, need: 6 }); // đúng 6 từ
    expect(topicGameSupport('whack', richTopic().words.slice(0, 5)).ok).toBe(false);
    expect(topicGameSupport('quiz', richTopic().words.slice(0, 3)).ok).toBe(false);
    expect(topicGameSupport('balloon-rescue', richTopic().words.slice(0, 3)).ok).toBe(true);
  });
});

describe('Practice: danh sách trò của một chủ đề', () => {
  const open = (topic: Topic, isPro = true, preferred?: string) => {
    const onPlay = vi.fn();
    const onClose = vi.fn();
    wrap(<PracticeModal topic={topic} isPro={isPro} preferredGame={preferred as never} onPlay={onPlay} onClose={onClose} />);
    return { onPlay, onClose, dialog: screen.getByRole('dialog', { name: /Luyện tập/ }) };
  };

  it('liệt kê mọi trò theo chủ đề, bấm một trò gọi onPlay với đúng game', () => {
    const { onPlay, dialog } = open(richTopic());
    expect(within(dialog).getAllByRole('listitem')).toHaveLength(GAMES.filter((g) => g.source === 'topic').length);
    fireEvent.click(within(dialog).getByRole('button', { name: /^Kiểm tra/ }));
    expect(onPlay).toHaveBeenCalledTimes(1);
    expect(onPlay.mock.calls[0][0].id).toBe('quiz');
  });

  it('trò thiếu dữ liệu bị khoá kèm lý do cụ thể và không chọn được; trò chơi được đứng trước', () => {
    const { onPlay, dialog } = open(poorTopic());
    const bridge = within(dialog).getByRole('button', { name: /Xây cầu/ }) as HTMLButtonElement;
    expect(bridge.disabled).toBe(true);
    expect(bridge.textContent).toContain('Chủ đề này chưa đủ cụm từ đi kèm: có 0, cần 4.');
    fireEvent.click(bridge);
    expect(onPlay).not.toHaveBeenCalled();
    // Thứ tự: trò chơi được trước trò bị khoá
    const names = within(dialog).getAllByRole('button').filter((b) => b.textContent && !b.getAttribute('aria-label'));
    const firstDisabled = names.findIndex((b) => (b as HTMLButtonElement).disabled);
    const lastEnabled = names.map((b) => !(b as HTMLButtonElement).disabled).lastIndexOf(true);
    expect(firstDisabled).toBeGreaterThan(lastEnabled);
    expect(within(dialog).getByText(/Chủ đề này chơi được \d+\/\d+ trò/)).toBeTruthy();
  });

  it('chủ đề chỉ dùng được một phần dữ liệu thì hiện tỉ lệ; game đã chọn trước được đánh dấu và đứng đầu; Free thấy khoá Pro', () => {
    const t = richTopic();
    t.words[0] = { ...t.words[0], collocation: undefined };
    const { dialog } = open(t, false, 'flip-match');
    expect(within(dialog).getByText('Dùng được 5/6 cụm từ đi kèm')).toBeTruthy();
    const first = within(dialog).getAllByRole('listitem')[0];
    expect(first.textContent).toContain('Lật thẻ ghép cặp');
    expect(first.textContent).toContain('Đã chọn');
    expect(within(dialog).getByRole('button', { name: /Đập chuột/ }).textContent).toContain('PRO');
  });

  it('Esc và nút đóng gọi onClose', () => {
    const { onClose, dialog } = open(richTopic());
    fireEvent.click(within(dialog).getByRole('button', { name: 'Đóng' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

describe('Dashboard (lưới widget)', () => {
  const topics = [richTopic('a'), richTopic('b'), richTopic('c', '3.5-5.0')];
  const props = (stats: UserStats, over: Partial<React.ComponentProps<typeof Dashboard>> = {}): React.ComponentProps<typeof Dashboard> => ({
    stats,
    topics,
    isPro: false,
    remaining: 5,
    dueCount: 0,
    suggestion: null,
    onStatsUpdate: vi.fn(),
    onStudySuggestion: vi.fn(),
    onReview: vi.fn(),
    onPlayGameOfDay: vi.fn(),
    onOpenNotebook: vi.fn(),
    onOpenStats: vi.fn(),
    onOpenCustomVocab: vi.fn(),
    onOpenGame: vi.fn(),
    onOpenBand: vi.fn(),
    onBrowseLevels: vi.fn(),
    onOpenGames: vi.fn(),
    onUpgrade: vi.fn(),
    ...over,
  });
  const w = (id: string) => within(screen.getByTestId(id));
  const h = (words: number, keys = 0, correct = 0) => ({ words, keys, correct, xp: 0, ms: 0 });

  it('có đủ 13 widget theo bố cục: 1 chính, 4 chỉ số, 2 cỡ 2×1, nhiệm vụ, chơi nhanh, 4 cấp độ', () => {
    wrap(<Dashboard {...props(emptyStats())} />);
    for (const id of ['w-continue', 'w-streak', 'w-today', 'w-accuracy', 'w-learned', 'w-memory', 'w-hard', 'w-week', 'w-quests', 'w-quick']) expect(screen.getByTestId(id)).toBeTruthy();
    expect(screen.getAllByTestId('w-band')).toHaveLength(4);
    expect(screen.getByTestId('w-continue').className).toContain('c2');
    expect(screen.getByTestId('w-continue').className).toContain('r2');
    expect(screen.getByTestId('w-hard').className).toContain('c2');
    expect(screen.getByTestId('w-quick').className).toContain('c4');
  });

  it('tiêu đề lớn sinh từ dữ liệu: còn bao nhiêu từ, rồi đến từ đến hạn, rồi lời khen', () => {
    const daily = (kills: number, claimed: boolean) => ({ date: TODAY, kills, goal: 20, claimed });
    const { unmount } = wrap(<Dashboard {...props(emptyStats({ daily: daily(17, false) }))} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Còn 3 từ nữa là xong hôm nay.');
    unmount();
    const u2 = wrap(<Dashboard {...props(emptyStats({ daily: daily(20, true) }), { dueCount: 4 })} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('4 từ đến hạn ôn đang chờ bạn.');
    u2.unmount();
    wrap(<Dashboard {...props(emptyStats({ daily: daily(20, true) }))} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Mục tiêu hôm nay đã xong. Giỏi lắm!');
  });

  it('widget Trí nhớ: số từ đang thực sự nhớ, số từ sắp quên, nút Ôn 3 phút gọi đúng hành động', () => {
    const srs = {
      a: { box: 3, due: '2026-03-17', wrong: 0, seen: 3, last: TODAY }, // vừa ôn: nhớ
      b: { box: 1, due: '2026-03-08', wrong: 0, seen: 2, last: '2026-03-07' }, // t = 3 ngày: sắp quên
      c: { box: 1, due: '2026-01-02', wrong: 1, seen: 2, last: '2026-01-01' }, // đã quên
    };
    const onRescue = vi.fn();
    const a = props(emptyStats({ srs }), { onRescue });
    wrap(<Dashboard {...a} />);
    const mem = w('w-memory');
    expect(mem.getByText('Bạn đang thực sự nhớ')).toBeTruthy();
    expect(screen.getByTestId('memory-sub').textContent).toBe('Đã học 3 từ · 2 từ sắp quên');
    const btn = screen.getByTestId('rescue') as HTMLButtonElement;
    expect(btn.textContent).toContain('2 từ');
    fireEvent.click(btn);
    expect(onRescue).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('memory-forecast').textContent).toBe('Miễn phí: 1 lượt ôn mỗi ngày');
  });

  it('widget Trí nhớ: chưa học từ nào thì nút Ôn bị tắt; hết lượt miễn phí thì báo; Pro thấy dự báo nghỉ 7 ngày', () => {
    const r = wrap(<Dashboard {...props(emptyStats())} />);
    expect((screen.getByTestId('rescue') as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId('memory-sub').textContent).toBe('Học vài từ để bắt đầu theo dõi độ nhớ.');
    r.unmount();
    const srs = { b: { box: 1, due: '2026-03-08', wrong: 0, seen: 2, last: '2026-03-07' } };
    const used = wrap(<Dashboard {...props(emptyStats({ srs, rescue: { date: TODAY, n: 1 } }), { onRescue: vi.fn() })} />);
    expect(screen.getByTestId('memory-forecast').textContent).toBe('Hôm nay bạn đã dùng lượt ôn miễn phí');
    used.unmount();
    wrap(<Dashboard {...props(emptyStats({ srs, rescue: { date: TODAY, n: 1 } }), { onRescue: vi.fn(), isPro: true })} />);
    expect(screen.getByTestId('memory-forecast').textContent).toContain('Nếu nghỉ 7 ngày');
  });

  it('"Từ đã thuộc" tính từ một nguồn: chỉ từ của chủ đề hệ thống, bỏ qua chủ đề tự nạp', () => {
    const doneIds = [...topics[0].words.map((x) => x.id), 'b-0', 'b-1'];
    const custom = makeTopic('custom-1', '0-3.0', [makeWord('custom-1-0', 'zzz', { topicId: 'custom-1' })]);
    wrap(<Dashboard {...props(emptyStats({ completedWordIds: [...doneIds, 'custom-1-0'] }), { topics: [...topics, custom] })} />);
    expect(w('w-learned').getByText('8')).toBeTruthy();
    expect(w('w-learned').getByText('/18')).toBeTruthy(); // 18 từ hệ thống, từ tự nạp không tính
    const [b0, b1] = screen.getAllByTestId('w-band');
    expect(b0.textContent).toContain('8/12');
    expect(b0.textContent).toContain('2 chủ đề');
    expect(b0.textContent).toContain('67%');
    expect(b1.textContent).toContain('0/6');
    expect(b1.textContent).toContain('1 chủ đề');
  });

  it('widget chính theo gợi ý: ôn tập, tiếp tục (kèm vòng X/Y), bắt đầu, hết chủ đề; mỗi nút gọi đúng hành động', () => {
    const topic = topics[0];
    const flip = GAMES.find((g) => g.id === 'flip-match')!;
    const a = props(emptyStats(), { suggestion: { kind: 'review', count: 12 } });
    const r = wrap(<Dashboard {...a} />);
    expect(w('w-continue').getByText('12 từ đến hạn ôn hôm nay')).toBeTruthy();
    fireEvent.click(w('w-continue').getByRole('button', { name: /Ôn ngay/ }));
    expect(a.onReview).toHaveBeenCalled();
    expect(screen.getAllByRole('button', { name: /Ôn ngay/ })).toHaveLength(1);
    r.unmount();

    const b = props(emptyStats(), { suggestion: { kind: 'continue', topic, done: 1, total: 6 }, gameOfDay: flip });
    const r2 = wrap(<Dashboard {...b} />);
    expect(w('w-continue').getByRole('heading', { name: 'a' })).toBeTruthy(); // tên chủ đề cỡ lớn
    expect(w('w-continue').getByRole('img', { name: 'Đã thuộc 1/6 từ' })).toBeTruthy();
    fireEvent.click(w('w-continue').getByRole('button', { name: /Học tiếp/ }));
    expect(b.onStudySuggestion).toHaveBeenCalled();
    fireEvent.click(w('w-continue').getByRole('button', { name: /Game hôm nay: Lật thẻ ghép cặp/ }));
    expect(b.onPlayGameOfDay).toHaveBeenCalled();
    r2.unmount();

    const c = props(emptyStats(), { suggestion: { kind: 'start', topic, total: 6 } });
    const r3 = wrap(<Dashboard {...c} />);
    fireEvent.click(w('w-continue').getByRole('button', { name: /Bắt đầu học/ }));
    expect(c.onStudySuggestion).toHaveBeenCalled();
    r3.unmount();

    const d = props(emptyStats());
    wrap(<Dashboard {...d} />);
    expect(w('w-continue').getByText('Bạn đã học hết các chủ đề đang mở!')).toBeTruthy();
    fireEvent.click(w('w-continue').getByRole('button', { name: /Xem các cấp độ/ }));
    expect(d.onBrowseLevels).toHaveBeenCalled();
  });

  it('widget cấp độ, chơi nhanh, Sổ tay, nâng cấp, tất cả chế độ gọi đúng hành động', () => {
    const p = props(emptyStats({ mistypedWordIds: ['a-0', 'a-1', 'nope'] }));
    wrap(<Dashboard {...p} />);
    fireEvent.click(screen.getAllByTestId('w-band')[1]);
    expect(p.onOpenBand).toHaveBeenCalledWith('3.5-5.0');
    fireEvent.click(screen.getByRole('button', { name: /Bản đồ phiêu lưu/ }));
    expect((p.onOpenGame as ReturnType<typeof vi.fn>).mock.calls[0][0].id).toBe('adventure');
    // 'nope' không tồn tại trong dữ liệu nên không được đếm: số đếm khớp danh sách thật (2), không phải 3
    fireEvent.click(screen.getByRole('button', { name: /Mở Sổ tay \(2\)/ }));
    expect(p.onOpenNotebook).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Nâng cấp' }));
    expect(p.onUpgrade).toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('all-modes'));
    expect(p.onOpenGames).toHaveBeenCalled();
    expect(screen.getByTestId('all-modes').textContent).toContain(`Tất cả ${GAMES.length} chế độ`);
  });

  it('Pro không thấy lời mời nâng cấp; chưa có từ khó thì báo rõ', () => {
    wrap(<Dashboard {...props(emptyStats(), { isPro: true })} />);
    expect(screen.queryByRole('button', { name: 'Nâng cấp' })).toBeNull();
    expect(screen.getByText('Chưa có từ khó nào. Những từ bạn gõ sai sẽ xuất hiện ở đây.')).toBeTruthy();
  });

  it('chuỗi ngày: số ngày thật to và 7 chấm T2-CN đánh đúng các ngày đã học trong tuần', () => {
    // 2026-03-10 là thứ Ba: tuần bắt đầu 2026-03-09. Học thứ Hai (09) và thứ Ba (10); ngày 08 thuộc tuần trước
    wrap(<Dashboard {...props(emptyStats({ streak: 5, history: { '2026-03-09': h(3), '2026-03-10': h(1), '2026-03-08': h(5) } }))} />);
    expect(w('w-streak').getByText('5')).toBeTruthy();
    expect(screen.getAllByTestId('week-dot').map((d) => d.getAttribute('data-active'))).toEqual(['true', 'true', 'false', 'false', 'false', 'false', 'false']);
    expect(within(screen.getByLabelText('Các ngày đã học trong tuần')).getByText('CN')).toBeTruthy();
    expect(screen.getByTestId('w-streak').className).toContain('widget--yellow');
  });

  it('độ chính xác 7 ngày kèm số hôm nay; chưa có dữ liệu thì báo rõ', () => {
    const { unmount } = wrap(<Dashboard {...props(emptyStats())} />);
    expect(w('w-accuracy').getByText('—')).toBeTruthy();
    expect(w('w-accuracy').getByText('Chưa có dữ liệu')).toBeTruthy();
    unmount();
    wrap(<Dashboard {...props(emptyStats({ highestCombo: 22, history: { '2026-03-10': h(0, 40, 30), '2026-03-05': h(0, 10, 10), '2026-02-20': h(0, 100, 0) } }))} />);
    expect(w('w-accuracy').getByText('80%')).toBeTruthy(); // 40/50, ngày ngoài 7 ngày không tính
    expect(w('w-accuracy').getByText('7 ngày qua · hôm nay 75%')).toBeTruthy();
    expect(w('w-accuracy').getByText('7 ngày qua · hôm nay 75%').getAttribute('title')).toContain('Combo kỷ lục x22');
  });

  it('từ đã thuộc kèm số từ đang ôn (tách khỏi "đã hạ")', () => {
    const e = (box: number) => ({ box, due: '', wrong: 0, seen: 1 });
    wrap(<Dashboard {...props(emptyStats({ completedWordIds: ['a-0', 'a-1'], srs: { a: e(1), b: e(3), c: e(4), d: e(5), e: e(0) } }))} />);
    expect(w('w-learned').getByText('Đang ôn: 2 từ')).toBeTruthy();
    expect(w('w-today').getByText('từ đã hạ')).toBeTruthy();
  });

  it('hôm nay: vòng mục tiêu, số đã hạ và phần thưởng (chưa nhận, đã nhận, hoàn thành cả 3 nhiệm vụ)', () => {
    const daily = (claimed: boolean, kills = claimed ? 20 : 3) => ({ date: TODAY, kills, goal: 20, claimed });
    const r1 = wrap(<Dashboard {...props(emptyStats({ daily: daily(false) }), { dueCount: 2 })} />);
    expect(w('w-today').getByText('3')).toBeTruthy();
    expect(w('w-today').getByRole('img', { name: 'Mục tiêu hôm nay' })).toBeTruthy();
    expect(screen.getByTestId('reward').getAttribute('data-state')).toBe('pending');
    expect(screen.getByTestId('reward').textContent).toBe('+50 XP khi đủ 20 từ');
    r1.unmount();
    const r2 = wrap(<Dashboard {...props(emptyStats({ daily: daily(true) }), { dueCount: 2 })} />);
    expect(screen.getByTestId('reward').getAttribute('data-state')).toBe('claimed');
    expect(screen.getByTestId('reward').textContent).toBe('Đã nhận +50 XP');
    r2.unmount();
    wrap(<Dashboard {...props(emptyStats({ daily: daily(true), history: { '2026-03-10': h(20, 20, 20) } }))} />);
    expect(screen.getByTestId('reward').getAttribute('data-state')).toBe('all');
  });

  it('biểu đồ 7 ngày lấy đúng số từ theo ngày thật (dd), hôm nay là cột cuối, kèm đường mục tiêu', () => {
    const history = { '2026-03-10': h(8), '2026-03-08': h(4), '2026-02-01': h(99) };
    wrap(<Dashboard {...props(emptyStats({ daily: { date: TODAY, kills: 0, goal: 20, claimed: false }, history }))} />);
    const bars = screen.getAllByTestId('week-bar');
    expect(bars.map((b) => b.getAttribute('data-words'))).toEqual(['0', '0', '0', '0', '4', '0', '8']);
    expect(w('w-week').getByText('12')).toBeTruthy(); // 8 + 4, không tính ngày ngoài tuần
    expect(w('w-week').getByText('04')).toBeTruthy();
    expect(w('w-week').getByText('10')).toBeTruthy();
    expect(screen.getByTestId('goal-line').style.bottom).toBe(`${(20 / 20) * 100}%`); // mục tiêu 20 = cột cao nhất
    expect(w('w-week').getByText('Mục tiêu 20')).toBeTruthy();
  });

  it('đường mục tiêu ở đúng độ cao khi có ngày vượt mục tiêu', () => {
    wrap(<Dashboard {...props(emptyStats({ daily: { date: TODAY, kills: 0, goal: 20, claimed: false }, history: { '2026-03-10': h(40) } }))} />);
    expect(screen.getByTestId('goal-line').style.bottom).toBe('50%'); // 20/40
  });

  it('có 3 nhiệm vụ trong ngày với trạng thái đúng', () => {
    const history = { '2026-03-10': h(20, 20, 19) };
    wrap(<Dashboard {...props(emptyStats({ history, daily: { date: TODAY, kills: 20, goal: 20, claimed: false } }), { dueCount: 4 })} />);
    const quests = screen.getAllByTestId('quest');
    expect(quests.map((q) => q.getAttribute('data-done'))).toEqual(['true', 'false', 'true']); // hạ đủ từ, còn 4 từ đến hạn, chính xác 95%
    expect(quests[0].textContent).toContain('20/20');
    expect(quests[1].textContent).toContain('Còn 4 từ');
    expect(quests[2].textContent).toContain('95%');
  });

  it('từ khó là một thẻ: từ, IPA, loại từ, nghĩa, câu ví dụ, số lần sai; nghe, đánh dấu đã thuộc, từ tiếp theo', () => {
    const srs = { 'a-0': { box: 1, due: '', wrong: 5, seen: 6 }, 'a-1': { box: 1, due: '', wrong: 1, seen: 3 } };
    StorageService.saveStats(emptyStats({ mistypedWordIds: ['a-0', 'a-1'], srs }));
    const p = props(emptyStats({ mistypedWordIds: ['a-0', 'a-1'], srs }));
    wrap(<Dashboard {...p} />);
    const card = within(screen.getByTestId('hard-word'));
    expect(card.getByText('river')).toBeTruthy();
    expect(card.getByText('/river/')).toBeTruthy();
    expect(card.getByText('n.')).toBeTruthy();
    expect(card.getByText('nghĩa river')).toBeTruthy();
    expect(card.getByText('I see the river today.')).toBeTruthy();
    expect(card.getByText('Sai 5 lần')).toBeTruthy();
    expect(screen.getByTestId('severity').getAttribute('data-severity')).toBe('high');
    // chữ cắt bằng "..." có tooltip đầy đủ
    expect(card.getByText('river').getAttribute('title')).toBe('river');
    fireEvent.click(card.getByRole('button', { name: 'Nghe phát âm river' }));
    expect(soundService.speakWord).toHaveBeenCalledWith('river');
    // sang từ kế tiếp
    fireEvent.click(card.getByRole('button', { name: 'Từ tiếp theo' }));
    expect(within(screen.getByTestId('hard-word')).getByText('stone')).toBeTruthy();
    expect(screen.getByTestId('severity').getAttribute('data-severity')).toBe('mid');
    // đánh dấu đã thuộc: bỏ khỏi danh sách từ khó và cập nhật dữ liệu
    fireEvent.click(screen.getByRole('button', { name: 'Đánh dấu đã thuộc' }));
    expect(StorageService.getStats().mistypedWordIds).toEqual(['a-0']);
    expect((p.onStatsUpdate as ReturnType<typeof vi.fn>).mock.calls[0][0].mistypedWordIds).toEqual(['a-0']);
  });

  it('chỉ còn một từ khó thì nút Từ tiếp theo bị khoá; "Đánh dấu đã thuộc" là nút hành động, không phải nhãn trạng thái', () => {
    wrap(<Dashboard {...props(emptyStats({ mistypedWordIds: ['a-0'] }))} />);
    expect((screen.getByRole('button', { name: 'Từ tiếp theo' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole('button', { name: 'Đánh dấu đã thuộc' })).toBeTruthy();
    expect(screen.queryByText('✓ Đã thuộc')).toBeNull();
  });

  it('nút + ở widget từ khó mở hộp nạp từ riêng', () => {
    const p = props(emptyStats());
    wrap(<Dashboard {...p} />);
    fireEvent.click(screen.getByRole('button', { name: 'Thêm từ riêng' }));
    expect(p.onOpenCustomVocab).toHaveBeenCalled();
  });

  it('huy hiệu khoá Pro chỉ hiện cho người dùng Free; Pro không thấy badge PRO nào', () => {
    wrap(<Dashboard {...props(emptyStats(), { isPro: false })} />);
    const locked = screen.getAllByTestId('pro-badge');
    expect(locked.length).toBeGreaterThan(0);
    expect(locked.every((b) => b.getAttribute('data-locked') === 'true')).toBe(true);
    cleanup();
    wrap(<Dashboard {...props(emptyStats(), { isPro: true })} />);
    expect(screen.queryAllByTestId('pro-badge')).toHaveLength(0);
  });
});
