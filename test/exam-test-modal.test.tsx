// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import { ExamTestModal } from '@/components/ExamTestModal';
import { ExamWorkspace } from '@/components/ExamWorkspace';
import { EXAM_TOPICS, examTopicsOf } from '@/data/exam';
import { VOCABULARY_TOPICS } from '@/data/vocabData';
import { EntitlementService } from '@/services/entitlementService';
import { StorageService } from '@/services/storageService';
import { buildExamTest, SECONDS_PER_QUESTION, type ExamResult } from '@/lib/examTest';

vi.mock('@/services/soundService', () => ({ soundService: { setSoundEnabled: vi.fn(), speakWord: vi.fn() } }));

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const toeic = examTopicsOf('toeic');
const open = (size = 5) => {
  const onFinish = vi.fn();
  const onClose = vi.fn();
  render(
    <LocaleProvider>
      <ExamTestModal title="TOEIC" topics={toeic} size={size} onFinish={onFinish} onClose={onClose} />
    </LocaleProvider>
  );
  return { onFinish, onClose };
};
/** Đề đang hiển thị: dựng lại bằng cùng seed như component (attempt 0) */
const questions = (size = 5) => buildExamTest(toeic, `test-0-${toeic.length}`, size);

describe('ExamTestModal', () => {
  it('hiện đồng hồ theo số câu, câu đầu tiên, 4 đáp án; chọn đáp án thì chấm xanh câu đó', () => {
    open(5);
    expect(screen.getByTestId('timer').textContent).toBe(`${String(Math.floor((5 * SECONDS_PER_QUESTION) / 60)).padStart(2, '0')}:${String((5 * SECONDS_PER_QUESTION) % 60).padStart(2, '0')}`);
    expect(screen.getByText('Câu 1/5')).toBeTruthy();
    expect(screen.getByTestId('prompt').textContent).toBe(questions()[0].prompt);
    expect(screen.getAllByTestId('option')).toHaveLength(4);
    fireEvent.click(screen.getAllByTestId('option')[1]);
    expect(screen.getAllByTestId('option')[1].getAttribute('aria-checked')).toBe('true');
    expect(screen.getAllByTestId('q-dot')[0].getAttribute('data-answered')).toBe('true');
  });

  it('đồng hồ đếm ngược mỗi giây', () => {
    open(5);
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByTestId('timer').textContent).toBe('02:55');
  });

  it('đổi câu bằng Câu sau / Câu trước / chấm số; đánh dấu câu; giữ đáp án đã chọn', () => {
    open(5);
    fireEvent.click(screen.getAllByTestId('option')[2]);
    fireEvent.click(screen.getByTestId('next'));
    expect(screen.getByText('Câu 2/5')).toBeTruthy();
    expect(screen.getAllByTestId('option').every((o) => o.getAttribute('aria-checked') === 'false')).toBe(true);
    fireEvent.click(screen.getByTestId('flag'));
    expect(screen.getAllByTestId('q-dot')[1].getAttribute('data-flagged')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: /Câu trước/ }));
    expect(screen.getAllByTestId('option')[2].getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getAllByTestId('q-dot')[4]);
    expect(screen.getByText('Câu 5/5')).toBeTruthy();
    expect(screen.getByTestId('submit')).toBeTruthy();
  });

  it('nộp bài: hỏi xác nhận, chấm điểm, báo cáo theo chủ đề và xem lại; gọi onFinish một lần', () => {
    const { onFinish } = open(5);
    const qs = questions();
    // câu 1-3 đúng, câu 4 sai, câu 5 bỏ trống
    for (let i = 0; i < 4; i++) {
      fireEvent.click(screen.getAllByTestId('q-dot')[i]);
      fireEvent.click(screen.getAllByTestId('option')[i < 3 ? qs[i].answer : (qs[i].answer + 1) % 4]);
    }
    fireEvent.click(screen.getAllByTestId('q-dot')[4]);
    fireEvent.click(screen.getByTestId('submit'));
    expect(screen.getByTestId('confirm').textContent).toContain('Bạn đã trả lời 4/5 câu.');
    fireEvent.click(screen.getByTestId('confirm-submit'));
    expect(onFinish).toHaveBeenCalledTimes(1);
    const r: ExamResult = onFinish.mock.calls[0][0];
    expect(r).toMatchObject({ correct: 3, total: 5, pct: 60, answered: 4 });
    expect(screen.getByTestId('test-score').textContent).toContain('3/5 câu đúng');
    expect(screen.getByTestId('test-score').textContent).toContain('Bỏ trống 1 câu');
    expect(within(screen.getByTestId('test-review')).getAllByRole('listitem')).toHaveLength(5);
    expect(screen.getByTestId('test-review').querySelectorAll('[data-correct="true"]')).toHaveLength(3);
    expect(screen.getByText('Bạn bỏ trống câu này.')).toBeTruthy();
  });

  it('hết giờ thì tự nộp bài (câu chưa làm tính là sai)', () => {
    const { onFinish } = open(5);
    act(() => {
      vi.advanceTimersByTime(5 * SECONDS_PER_QUESTION * 1000 + 1500);
    });
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish.mock.calls[0][0]).toMatchObject({ correct: 0, total: 5, answered: 0 });
    expect(screen.getByTestId('test-score')).toBeTruthy();
  });

  it('Làm đề khác: ra đề mới, đồng hồ và đáp án đặt lại', () => {
    open(5);
    act(() => {
      vi.advanceTimersByTime(5 * SECONDS_PER_QUESTION * 1000 + 1500);
    });
    fireEvent.click(screen.getByTestId('retake'));
    expect(screen.getByText('Câu 1/5')).toBeTruthy();
    expect(screen.getByTestId('timer').textContent).toBe('03:00');
    expect(screen.getAllByTestId('q-dot').every((d) => d.getAttribute('data-answered') === 'false')).toBe(true);
  });

  it('Esc và nút đóng gọi onClose; không đủ từ thì báo', () => {
    const { onClose } = open(5);
    fireEvent.click(screen.getByRole('button', { name: 'Đóng' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    cleanup();
    render(
      <LocaleProvider>
        <ExamTestModal title="X" topics={[]} size={5} onFinish={vi.fn()} onClose={vi.fn()} />
      </LocaleProvider>
    );
    expect(screen.getByText('Chưa đủ từ để tạo đề. Hãy mở thêm chủ đề.')).toBeTruthy();
  });
});

describe('Làm đề thử trong trang Luyện thi', () => {
  const mount = (pro: boolean) => {
    const onStatsUpdate = vi.fn();
    render(
      <LocaleProvider>
        <ExamWorkspace
          topics={EXAM_TOPICS}
          completedWordIds={[]}
          lockedTopicIds={EntitlementService.getLockedTopicIds([...VOCABULARY_TOPICS, ...EXAM_TOPICS], pro)}
          isPro={pro}
          onStartStudy={vi.fn()}
          onPractice={vi.fn()}
          onLockedClick={vi.fn()}
          onUpgrade={vi.fn()}
          onStatsUpdate={onStatsUpdate}
        />
      </LocaleProvider>
    );
    return { onStatsUpdate };
  };

  it('Free: đề chỉ lấy từ các chủ đề đang mở (2 chủ đề đầu); nộp bài ghi từ sai vào Sổ tay, từ đúng lên hộp ôn tập', () => {
    const { onStatsUpdate } = mount(false);
    const open2 = new Set(toeic.slice(0, 2).flatMap((t) => t.words.map((w) => w.id)));
    fireEvent.click(screen.getByTestId('start-test'));
    const total = Math.min(20, open2.size);
    expect(screen.getByText(`Câu 1/${total}`)).toBeTruthy();
    // trả lời sai câu đầu, đúng phần còn lại rồi nộp
    const qs = buildExamTest(toeic.slice(0, 2), `test-0-2`, 20);
    expect(qs.every((q) => open2.has(q.id))).toBe(true);
    for (let i = 0; i < qs.length; i++) {
      fireEvent.click(screen.getAllByTestId('q-dot')[i]);
      fireEvent.click(screen.getAllByTestId('option')[i === 0 ? (qs[i].answer + 1) % 4 : qs[i].answer]);
    }
    fireEvent.click(screen.getAllByTestId('q-dot')[qs.length - 1]);
    fireEvent.click(screen.getByTestId('submit'));
    fireEvent.click(screen.getByTestId('confirm-submit'));
    expect(onStatsUpdate).toHaveBeenCalledTimes(1);
    const stats = StorageService.getStats();
    expect(stats.mistypedWordIds).toEqual([qs[0].id]);
    expect(stats.completedWordIds).toHaveLength(qs.length - 1);
    expect(stats.srs?.[qs[1].id]?.box).toBe(1);
    expect(stats.daily?.kills ?? 0).toBe(0); // không tính vào mục tiêu ngày
  });

  it('Pro: đề dài hơn (30 câu) và lấy từ cả bộ', () => {
    mount(true);
    fireEvent.click(screen.getByTestId('start-test'));
    expect(screen.getByText('Câu 1/30')).toBeTruthy();
  });
});
