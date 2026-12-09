// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import { DEFAULT_LEARN_STATE, LearnWorkspace, type LearnViewState } from '@/components/learn/LearnWorkspace';
import { GAMES } from '@/games/registry';
import {
  defaultTopic,
  filterTopics,
  groupTopicsByChapter,
  pickFeaturedTopic,
  searchTopicLibrary,
  statusCounts,
  topicProgress,
} from '@/lib/learning/learn';
import { soundService } from '@/services/soundService';
import { makeTopic, makeWord } from './helpers';
import type { LevelBand, Topic } from '@/types/vocab';

vi.mock('@/services/soundService', () => ({
  soundService: { setSoundEnabled: vi.fn(), speakWord: vi.fn() },
}));

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
});
afterEach(() => cleanup());

const NAMES = ['river', 'stone', 'cloud', 'bridge', 'garden', 'window'];
const topic = (id: string, band: LevelBand, title: string, extra: Partial<Topic> = {}): Topic => ({
  ...makeTopic(
    id,
    band,
    NAMES.map((w, i) =>
      makeWord(`${id}-${i}`, w, { topicId: id, band, collocation: `big ${w}`, example: `I see the ${w}.` })
    )
  ),
  title,
  titleVi: `VI ${title}`,
  description: `Mô tả ${title}`,
  ...extra,
});

// Dùng ID thật thuộc các chương khác nhau của band 0-3.0 để kiểm tra Accordion nhiều chương
const A = topic('band-0-greetings', '0-3.0', 'Greetings & Introductions', { titleVi: 'Chào hỏi & Làm quen' });
const B = topic('band-0-family-basic', '0-3.0', 'Family Members', {
  titleVi: 'Các thành viên trong gia đình',
  words: [
    makeWord('b-0', 'mother', { topicId: 'band-0-family-basic', vietnamese: 'mẹ', collocation: 'kind mother', example: 'My mother is kind.' }),
    makeWord('b-1', 'father', { topicId: 'band-0-family-basic', vietnamese: 'bố', collocation: 'tall father', example: 'My father is tall.' }),
    makeWord('b-2', 'sister', { topicId: 'band-0-family-basic', vietnamese: 'chị em gái', collocation: 'older sister', example: 'My sister is nice.' }),
    makeWord('b-3', 'brother', { topicId: 'band-0-family-basic', vietnamese: 'anh em trai', collocation: 'younger brother', example: 'My brother plays.' }),
    makeWord('b-4', 'uncle', { topicId: 'band-0-family-basic', vietnamese: 'chú bác', collocation: 'kind uncle', example: 'My uncle visits.' }),
    makeWord('b-5', 'aunt', { topicId: 'band-0-family-basic', vietnamese: 'cô dì', collocation: 'sweet aunt', example: 'My aunt cooks.' }),
  ],
});
const C = topic('band-0-fruits', '0-3.0', 'Fruits', {
  titleVi: 'Trái cây',
  words: [
    makeWord('c-0', 'apple', { topicId: 'band-0-fruits', vietnamese: 'quả táo' }),
    makeWord('c-1', 'banana', { topicId: 'band-0-fruits', vietnamese: 'quả chuối' }),
    makeWord('c-2', 'orange', { topicId: 'band-0-fruits', vietnamese: 'quả cam' }),
    makeWord('c-3', 'mango', { topicId: 'band-0-fruits', vietnamese: 'quả xoài' }),
    makeWord('c-4', 'grape', { topicId: 'band-0-fruits', vietnamese: 'quả nho' }),
    makeWord('c-5', 'apple pie', { topicId: 'band-0-fruits', vietnamese: 'bánh táo' }),
  ],
});
const D = topic('band-35-business', '3.5-5.0', 'Business & Commerce', { titleVi: 'Kinh doanh & Khởi nghiệp' });
const ALL = [A, B, C, D];
const ids = (t: Topic, n = 6) => t.words.slice(0, n).map((w) => w.id);

describe('lib/learn', () => {
  const done = new Set([...ids(A), ...ids(B, 2)]);

  it('topicProgress: trạng thái mới / đang học / hoàn thành và phần trăm', () => {
    expect(topicProgress(A, done)).toEqual({ done: 6, total: 6, pct: 100, status: 'done' });
    expect(topicProgress(B, done)).toEqual({ done: 2, total: 6, pct: 33, status: 'learning' });
    expect(topicProgress(C, done)).toEqual({ done: 0, total: 6, pct: 0, status: 'new' });
    expect(topicProgress({ ...C, words: [] }, done).status).toBe('new');
  });

  it('statusCounts, filterTopics và defaultTopic hoạt động ổn định', () => {
    expect(statusCounts([A, B, C], done)).toEqual({ all: 3, done: 1, learning: 1, new: 1 });
    expect(filterTopics([A, B, C], done, 'learning', '').map((t) => t.id)).toEqual([B.id]);
    expect(filterTopics([A, B, C], done, 'all', 'gia dinh').map((t) => t.id)).toEqual([B.id]);
    expect(defaultTopic([A, B, C], done)?.id).toBe(B.id);
    expect(defaultTopic([A, B, C], new Set())?.id).toBe(A.id);
    expect(defaultTopic([], done)).toBeUndefined();
  });

  it('groupTopicsByChapter: gom theo chương, tính tiến độ và đánh dấu chương chứa bài đang học là hiện tại', () => {
    const groups = groupTopicsByChapter(ALL, '0-3.0', done);
    expect(groups).toHaveLength(3);
    expect(groups[0].title).toBe('Chào hỏi & Giao tiếp cơ bản');
    expect(groups[0].doneTopics).toBe(1);
    expect(groups[1].title).toBe('Gia đình & Con người');
    expect(groups[1].isCurrent).toBe(true); // B đang học 2/6
    expect(groups[0].isCurrent).toBe(false);
  });

  it('searchTopicLibrary: tìm không phân biệt dấu, ưu tiên EN -> VI -> từ trong bài kèm matchReason, không trùng chủ đề', () => {
    const tWord = topic('x-word', '0-3.0', 'Kitchen', {
      titleVi: 'Nhà bếp',
      words: [
        makeWord('kw-1', 'family dinner', { vietnamese: 'bữa tối gia đình' }),
        makeWord('kw-2', 'family meal', { vietnamese: 'bữa cơm gia đình' }),
      ],
    });
    const tVi = topic('x-vi', '0-3.0', 'Relatives', { titleVi: 'Gia đình lớn' });
    const tEn = topic('x-en', '0-3.0', 'Family Life', { titleVi: 'Đời sống nhà cửa' });

    const resEn = searchTopicLibrary([tWord, tVi, tEn], {
      band: '0-3.0',
      status: 'all',
      query: 'family',
      done: new Set(),
    });
    expect(resEn.map((r) => r.topic.id)).toEqual(['x-en', 'x-word']);
    expect(resEn[0].matchKind).toBe('en-title');
    expect(resEn[1].matchKind).toBe('word');
    expect(resEn[1].matchReason?.word).toBe('family dinner');

    const resVi = searchTopicLibrary([tWord, tVi, tEn], {
      band: '0-3.0',
      status: 'all',
      query: 'gia dinh',
      done: new Set(),
    });
    expect(resVi.map((r) => r.topic.id)).toEqual(['x-vi', 'x-word']);
    expect(resVi[0].matchKind).toBe('vi-title');
    expect(resVi[1].matchKind).toBe('word');

    // Khớp 2 từ trong cùng bài Fruits ("apple" và "apple pie") -> chỉ trả về 1 kết quả
    const resFruit = searchTopicLibrary([A, B, C], {
      band: '0-3.0',
      status: 'all',
      query: 'apple',
      done: new Set(),
    });
    expect(resFruit).toHaveLength(1);
    expect(resFruit[0].topic.id).toBe(C.id);
    expect(resFruit[0].matchReason).toEqual({ word: 'apple', meaning: 'quả táo' });
  });

  it('pickFeaturedTopic: ưu tiên bài đang học dở, rồi bài mới đầu tiên, rồi trạng thái hoàn thành cấp độ', () => {
    const f1 = pickFeaturedTopic(ALL, '0-3.0', done);
    expect(f1?.kind).toBe('continue');
    if (f1?.kind === 'continue') {
      expect(f1.topic.id).toBe(B.id);
      expect(f1.done).toBe(2);
    }

    const f2 = pickFeaturedTopic(ALL, '0-3.0', new Set());
    expect(f2?.kind).toBe('start');
    if (f2?.kind === 'start') expect(f2.topic.id).toBe(A.id);

    const allDone0 = new Set([...ids(A), ...ids(B), ...ids(C)]);
    const f3 = pickFeaturedTopic(ALL, '0-3.0', allDone0);
    expect(f3?.kind).toBe('completed-band');
    if (f3?.kind === 'completed-band') expect(f3.nextBand).toBe('3.5-5.0');
  });
});

describe('Trang Học (LearnWorkspace)', () => {
  const setup = (over: Partial<React.ComponentProps<typeof LearnWorkspace>> = {}) => {
    const h = {
      onSelectBand: vi.fn(),
      onStartStudy: vi.fn(),
      onPractice: vi.fn(),
      onLockedClick: vi.fn(),
      onClearPreferred: vi.fn(),
      onStateChange: vi.fn(),
    };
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

  const drawer = () => within(screen.getByRole('dialog', { name: 'Chi tiết chủ đề' }));

  it('hiển thị tiêu đề Lộ trình từ vựng, bộ chuyển Lộ trình | Thư viện chủ đề và bộ chọn 4 cấp độ gọn', () => {
    const h = setup();
    expect(screen.getByRole('heading', { name: 'Lộ trình từ vựng' })).toBeTruthy();
    expect(screen.getByTestId('mode-roadmap').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('mode-library').getAttribute('aria-pressed')).toBe('false');

    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(2);
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');
    expect(tabs[0].textContent).toContain('Mẫu giáo & Lớp 1–2');
    fireEvent.click(tabs[1]);
    expect(h.onSelectBand).toHaveBeenCalledWith('3.5-5.0');
  });

  it('Lộ trình: Thẻ Bài học nổi bật + Accordion mở sẵn chương hiện tại, lối tắt Tiếp tục chỉ có ở hàng đang học', () => {
    const h = setup();
    const featured = screen.getByTestId('featured-lesson');
    expect(featured.textContent).toContain('Family Members');
    expect(featured.textContent).toContain('Đã thuộc 2/6 từ trong bài');

    // Chương hiện tại (Gia đình & Con người) mở sẵn, các chương khác thu gọn
    const accordions = screen.getAllByTestId('chapter-accordion');
    expect(accordions).toHaveLength(3);
    expect(within(accordions[1]).getByRole('button', { expanded: true })).toBeTruthy();
    expect(within(accordions[0]).getByRole('button', { expanded: false })).toBeTruthy();

    // Hàng đang học có nút Tiếp tục
    const rows = screen.getAllByTestId('topic-row');
    expect(rows).toHaveLength(1);
    const continueBtn = within(rows[0]).getByRole('button', { name: 'Tiếp tục' });
    fireEvent.click(continueBtn);
    expect(h.onStartStudy).toHaveBeenLastCalledWith(B);

    // Mở chương 3 (Fruits - chưa học) -> không có nút Tiếp tục
    fireEvent.click(within(accordions[2]).getByRole('button', { expanded: false }));
    const fruitRows = within(accordions[2]).getAllByTestId('topic-row');
    expect(within(fruitRows[0]).queryByRole('button', { name: 'Tiếp tục' })).toBeNull();
  });

  it('Panel Chi tiết chủ đề: mở từ hàng bài, có danh sách từ + phát âm + 2 chế độ rõ tên, Esc đóng', () => {
    const h = setup();
    const rowBtn = within(screen.getAllByTestId('topic-row')[0]).getByRole('button', { name: /Family Members/ });
    fireEvent.click(rowBtn);

    const d = drawer();
    expect(d.getByRole('heading', { name: 'Family Members' })).toBeTruthy();
    expect(d.getByTestId('inspector-progress').textContent).toBe('Đã thuộc 2/6 từ');
    const totalGames = GAMES.filter((g) => g.source === 'topic').length;
    expect(d.getByTestId('playable-badge').textContent).toBe(`${totalGames} chế độ luyện tập khả dụng`);

    const wordRows = d.getAllByTestId('word-row');
    expect(wordRows).toHaveLength(6);
    fireEvent.click(within(wordRows[0]).getByRole('button', { name: 'Nghe phát âm mother' }));
    expect(soundService.speakWord).toHaveBeenCalledWith('mother');

    // Hai chế độ học rõ ràng trong footer
    fireEvent.click(d.getByRole('button', { name: /Học & Tự kiểm tra/ }));
    expect(h.onStartStudy).toHaveBeenLastCalledWith(B);
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(rowBtn);
    fireEvent.click(drawer().getByRole('button', { name: /Luyện phản xạ \(Trò chơi\)/ }));
    expect(h.onPractice).toHaveBeenLastCalledWith(B);
    expect(screen.queryByRole('dialog')).toBeNull();

    // Esc đóng và trả focus
    fireEvent.click(rowBtn);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('Panel Chi tiết chủ đề: xử lý lỗi phát âm tại chỗ và xử lý chủ đề PRO bị khóa', () => {
    vi.mocked(soundService.speakWord).mockImplementationOnce(() => {
      throw new Error('speech fail');
    });
    const h = setup({ lockedTopicIds: new Set([C.id]) });

    // Test lỗi phát âm trên bài mở
    fireEvent.click(within(screen.getAllByTestId('topic-row')[0]).getByRole('button', { name: /Family Members/ }));
    fireEvent.click(drawer().getByRole('button', { name: 'Nghe phát âm mother' }));
    expect(drawer().getByRole('alert').textContent).toContain('Chưa phát được âm thanh');
    fireEvent.click(drawer().getByRole('button', { name: 'Đóng' }));

    // Mở chương Fruits (chủ đề bị khóa PRO)
    const accordions = screen.getAllByTestId('chapter-accordion');
    fireEvent.click(within(accordions[2]).getByRole('button', { expanded: false }));
    const lockedRow = within(accordions[2]).getAllByTestId('topic-row')[0];
    expect(lockedRow.textContent).toContain('PRO');
    fireEvent.click(within(lockedRow).getByRole('button', { name: /Fruits/ }));
    expect(drawer().queryByRole('button', { name: /Học & Tự kiểm tra/ })).toBeNull();
    fireEvent.click(drawer().getByRole('button', { name: 'Mở khoá Pro' }));
    expect(h.onLockedClick).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('Thư viện chủ đề: tìm "gia dinh", "family", từ bên trong bài (matchReason), lọc và 2 trạng thái rỗng riêng biệt', () => {
    setup({ completedWordIds: [] });
    fireEvent.click(screen.getByTestId('mode-library'));

    // Lọc Đang học khi chưa học bài nào -> trạng thái rỗng riêng biệt
    fireEvent.click(screen.getByRole('button', { name: 'Đang học' }));
    expect(screen.getByTestId('library-empty').textContent).toContain('Bạn chưa bắt đầu chủ đề nào ở cấp này');
    fireEvent.click(screen.getByRole('button', { name: 'Xem các chủ đề' }));
    expect(screen.getAllByTestId('library-row')).toHaveLength(3);

    // Tìm "gia dinh" (không dấu)
    const search = screen.getByTestId('library-search');
    fireEvent.change(search, { target: { value: 'gia dinh' } });
    expect(screen.getAllByTestId('library-row')).toHaveLength(1);
    expect(screen.getAllByTestId('library-row')[0].textContent).toContain('Family Members');

    // Tìm "family"
    fireEvent.change(search, { target: { value: 'family' } });
    expect(screen.getAllByTestId('library-row')[0].textContent).toContain('Family Members');

    // Tìm từ bên trong bài ("apple") -> hiện matchReason
    fireEvent.change(search, { target: { value: 'apple' } });
    expect(screen.getAllByTestId('library-row')).toHaveLength(1);
    expect(screen.getByTestId('match-reason').textContent).toContain("Có từ 'apple' trong bài");

    // Tìm không có kết quả -> trạng thái rỗng tìm kiếm + nút Tìm ở mọi cấp độ
    fireEvent.change(search, { target: { value: 'business' } });
    expect(screen.getByTestId('library-empty').textContent).toContain("Chưa tìm thấy chủ đề khớp với 'business'");
    fireEvent.click(screen.getByRole('button', { name: 'Tìm ở mọi cấp độ' }));
    expect(screen.getAllByTestId('library-row')).toHaveLength(1);
    expect(screen.getAllByTestId('library-row')[0].textContent).toContain('Business & Commerce');
  });

  it('Thư viện chủ đề: phân trang Xem thêm mỗi đợt 20 bài và khôi phục trạng thái qua savedState', () => {
    const many: Topic[] = Array.from({ length: 25 }, (_, i) =>
      topic(`custom-t-${i}`, '0-3.0', `Topic ${i + 1}`, { titleVi: `Chủ đề ${i + 1}` })
    );
    const saved: LearnViewState = {
      ...DEFAULT_LEARN_STATE,
      mode: 'library',
      query: 'Topic',
      page: 1,
    };
    const h = setup({ topics: many, completedWordIds: [], savedState: saved });
    expect(screen.getAllByTestId('library-row')).toHaveLength(20);
    expect(screen.getByTestId('library-load-more').textContent).toContain('Xem thêm (5)');

    fireEvent.click(screen.getByTestId('library-load-more'));
    expect(screen.getAllByTestId('library-row')).toHaveLength(25);
    expect(h.onStateChange).toHaveBeenLastCalledWith(expect.objectContaining({ mode: 'library', page: 2, query: 'Topic' }));
  });

  it('banner game đã chọn trước có nút bỏ chọn và cấp độ trống báo rõ không lỗi', () => {
    const h = setup({ band: '3.5-5.0', topics: [A, B, C], preferredGameName: 'Xây cầu' });
    expect(screen.getByText('Bạn đã chọn game Xây cầu. Bấm Luyện tập ở một chủ đề để chơi.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Bỏ chọn' }));
    expect(h.onClearPreferred).toHaveBeenCalled();
    expect(screen.getByText('Chưa có chủ đề nào trong cấp độ này.')).toBeTruthy();
  });
});
