// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import { ExamWorkspace } from '@/components/ExamWorkspace';
import { EXAM_TOPICS, examTopicsOf } from '@/data/exam';
import { VOCABULARY_TOPICS } from '@/data/vocabData';
import { EntitlementService } from '@/services/entitlementService';
import { FREE_EXAM_TOPICS_PER_EXAM } from '@/config/pricing';
import { learnedCount } from '@/lib/learned';

vi.mock('@/services/soundService', () => ({ soundService: { setSoundEnabled: vi.fn(), speakWord: vi.fn() } }));

beforeEach(() => localStorage.clear());
afterEach(cleanup);

const mount = (over: Partial<React.ComponentProps<typeof ExamWorkspace>> = {}, pro = false) => {
  const props = {
    topics: EXAM_TOPICS,
    completedWordIds: [] as string[],
    lockedTopicIds: EntitlementService.getLockedTopicIds([...VOCABULARY_TOPICS, ...EXAM_TOPICS], pro),
    isPro: pro,
    onStartStudy: vi.fn(),
    onPractice: vi.fn(),
    onLockedClick: vi.fn(),
    onUpgrade: vi.fn(),
    onStatsUpdate: vi.fn(),
    ...over,
  };
  render(
    <LocaleProvider>
      <ExamWorkspace {...props} />
    </LocaleProvider>
  );
  return props;
};

describe('khoá Pro của bộ luyện thi', () => {
  it('Free: chỉ vài chủ đề đầu mỗi kỳ thi mở, đếm riêng từng kỳ thi và không ảnh hưởng chủ đề theo cấp độ', () => {
    const base = EntitlementService.getLockedTopicIds(VOCABULARY_TOPICS, false);
    const all = EntitlementService.getLockedTopicIds([...VOCABULARY_TOPICS, ...EXAM_TOPICS], false);
    for (const exam of ['toeic', 'ielts', 'vstep'] as const) {
      const list = examTopicsOf(exam);
      expect(list.filter((t) => !all.has(t.id))).toHaveLength(FREE_EXAM_TOPICS_PER_EXAM);
      expect(list.slice(0, FREE_EXAM_TOPICS_PER_EXAM).every((t) => !all.has(t.id))).toBe(true);
    }
    // Các chủ đề theo cấp độ khoá y như trước khi có bộ luyện thi
    for (const t of VOCABULARY_TOPICS) expect(all.has(t.id)).toBe(base.has(t.id));
  });

  it('Pro: không khoá chủ đề nào', () => {
    expect(EntitlementService.getLockedTopicIds([...VOCABULARY_TOPICS, ...EXAM_TOPICS], true).size).toBe(0);
  });

  it('từ luyện thi không tính vào "Từ đã thuộc" theo cấp độ', () => {
    expect(learnedCount(EXAM_TOPICS.flatMap((t) => t.words.map((w) => w.id)))).toBe(0);
  });
});

describe('Trang Luyện thi', () => {
  it('ba thẻ TOEIC, IELTS, VSTEP với số từ và số chủ đề đúng; mặc định chọn TOEIC', () => {
    mount();
    for (const exam of ['toeic', 'ielts', 'vstep'] as const) {
      const card = screen.getByTestId(`exam-card-${exam}`);
      const list = examTopicsOf(exam);
      const words = list.reduce((n, t) => n + t.words.length, 0);
      expect(card.textContent).toContain(`0/${words} từ • ${list.length} chủ đề`);
    }
    expect(screen.getByTestId('exam-card-toeic').getAttribute('aria-selected')).toBe('true');
    expect(screen.getAllByTestId('exam-topic-card')).toHaveLength(examTopicsOf('toeic').length);
  });

  it('đổi kỳ thi thì danh sách chủ đề đổi theo; chỉ hiện chủ đề của kỳ thi đó', () => {
    mount();
    fireEvent.click(screen.getByTestId('exam-card-ielts'));
    const cards = screen.getAllByTestId('exam-topic-card');
    expect(cards).toHaveLength(examTopicsOf('ielts').length);
    expect(cards[0].textContent).toContain(examTopicsOf('ielts')[0].title);
  });

  it('Free: chủ đề bị khoá có nhãn PRO, bấm Học nhanh / Luyện tập mở hộp nâng cấp; chủ đề mở gọi đúng hành động', () => {
    const p = mount();
    const cards = screen.getAllByTestId('exam-topic-card');
    expect(within(cards[0]).queryByTestId('exam-pro-badge')).toBeNull();
    fireEvent.click(within(cards[0]).getByRole('button', { name: 'Học nhanh' }));
    expect(p.onStartStudy).toHaveBeenCalledWith(examTopicsOf('toeic')[0]);
    fireEvent.click(within(cards[1]).getByRole('button', { name: 'Luyện tập' }));
    expect(p.onPractice).toHaveBeenCalledWith(examTopicsOf('toeic')[1]);

    const locked = cards[FREE_EXAM_TOPICS_PER_EXAM];
    expect(within(locked).getByTestId('exam-pro-badge')).toBeTruthy();
    fireEvent.click(within(locked).getByRole('button', { name: 'Học nhanh' }));
    fireEvent.click(within(locked).getByRole('button', { name: 'Luyện tập' }));
    expect(p.onLockedClick).toHaveBeenCalledTimes(2);
    expect(p.onStartStudy).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('exam-free-note').textContent).toContain(`${examTopicsOf('toeic').length - FREE_EXAM_TOPICS_PER_EXAM} chủ đề`);
    fireEvent.click(within(screen.getByTestId('exam-free-note')).getByRole('button', { name: 'Nâng cấp' }));
    expect(p.onUpgrade).toHaveBeenCalledTimes(1);
  });

  it('Pro: không có nhãn PRO, không có dòng nhắc gói miễn phí', () => {
    mount({}, true);
    expect(screen.queryAllByTestId('exam-pro-badge')).toHaveLength(0);
    expect(screen.queryByTestId('exam-free-note')).toBeNull();
  });

  it('tiến độ lấy từ các từ đã thuộc của bộ; lọc theo trạng thái và tìm theo từ', () => {
    const first = examTopicsOf('toeic')[0];
    mount({ completedWordIds: first.words.slice(0, 3).map((w) => w.id) });
    expect(screen.getByTestId('exam-card-toeic').textContent).toContain('3/');
    fireEvent.click(screen.getByRole('button', { name: /Đang học \(1\)/ }));
    expect(screen.getAllByTestId('exam-topic-card')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: /^Tất cả/ }));
    fireEvent.change(screen.getByPlaceholderText('Lọc chủ đề hoặc từ vựng...'), { target: { value: first.words[0].word } });
    expect(screen.getAllByTestId('exam-topic-card').length).toBeGreaterThanOrEqual(1);
    fireEvent.change(screen.getByPlaceholderText('Lọc chủ đề hoặc từ vựng...'), { target: { value: 'zzzzqqq' } });
    expect(screen.getByRole('status').textContent).toBe('Không có chủ đề nào khớp.');
  });
});
