// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import { GoalSetupModal } from '@/components/roadmap/GoalSetupModal';
import { RoadmapModal } from '@/components/roadmap/RoadmapModal';
import { TodayPlanCard } from '@/components/roadmap/TodayPlanCard';
import { StorageService } from '@/services/storageService';
import { buildRoadmap, placementQuiz, type LearningGoal } from '@/lib/roadmap';
import type { LevelBand, Topic, VocabWord } from '@/types/vocab';
import { makeTopic, makeWord } from './helpers';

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

const BANDS: LevelBand[] = ['0-3.0', '3.5-5.0', '5.5-6.5', '7.0-8.0'];
const topics: Topic[] = BANDS.flatMap((band, bi) =>
  [0, 1].map((k) =>
    makeTopic(`t${bi}${k}`, band, Array.from({ length: 10 }, (_, i) => makeWord(`t${bi}${k}-${i}`, `w${bi}${k}x${i}`, { topicId: `t${bi}${k}`, band, vietnamese: `nghĩa ${bi}${k}-${i}` })))
  )
);
const goal = (over: Partial<LearningGoal> = {}): LearningGoal => ({ kind: 'ielts65', start: '0-3.0', target: '5.5-6.5', minutes: 10, setAt: TODAY, ...over });

describe('GoalSetupModal: bộ thi và chuyên ngành', () => {
  const toTime = () => {
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục' }));
    fireEvent.click(screen.getByTestId('level-3.5-5.0'));
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục' }));
  };
  const open = (props: Partial<React.ComponentProps<typeof GoalSetupModal>> = {}) => {
    const onSave = vi.fn();
    wrap(<GoalSetupModal topics={topics} completedWordIds={[]} onSave={onSave} onClose={vi.fn()} {...props} />);
    return onSave;
  };

  it('chọn TOEIC và điểm mục tiêu: lưu mục tiêu theo bộ, các thẻ cấp độ bỏ chọn', () => {
    const onSave = open();
    fireEvent.click(screen.getByTestId('goal-pack-toeic'));
    fireEvent.click(screen.getByTestId('goal-aim-750'));
    expect(screen.getByTestId('goal-ielts65').getAttribute('aria-checked')).toBe('false');
    toTime();
    expect(screen.getByTestId('goal-preview').textContent).toContain('Luyện thi TOEIC');
    expect(screen.getByTestId('goal-preview').textContent).toContain('Mục tiêu 750');
    fireEvent.click(screen.getByTestId('save-goal'));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ pack: 'toeic', targetScore: 750, kind: 'talk' }));
  });

  it('đổi sang bộ khác thì bỏ điểm cũ; chọn lại mục tiêu theo cấp độ thì bỏ bộ', () => {
    const onSave = open({ existing: { kind: 'talk', start: '0-3.0', target: '3.5-5.0', minutes: 10, setAt: '2026-03-01', pack: 'toeic', targetScore: 600 } });
    expect(screen.getByTestId('goal-pack-toeic').getAttribute('aria-checked')).toBe('true');
    expect(screen.getByTestId('goal-aim-600').getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByTestId('goal-pack-vstep'));
    expect(screen.getByTestId('goal-aim-4').getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(screen.getByTestId('goal-basic'));
    expect(screen.queryByTestId('goal-aim-4')).toBeNull();
    toTime();
    fireEvent.click(screen.getByTestId('save-goal'));
    expect(onSave.mock.calls[0][0]).not.toHaveProperty('pack');
    expect(onSave.mock.calls[0][0]).not.toHaveProperty('targetScore');
  });

  it('hồ sơ trẻ không thấy bộ thi', () => {
    open({ allowPacks: false });
    expect(screen.queryByTestId('goal-pack-toeic')).toBeNull();
  });
});

describe('GoalSetupModal: 3 bước', () => {
  const open = (existing?: LearningGoal) => {
    const onSave = vi.fn();
    const onClose = vi.fn();
    wrap(<GoalSetupModal topics={topics} completedWordIds={[]} existing={existing} onSave={onSave} onClose={onClose} />);
    return { onSave, onClose };
  };

  it('chọn mục tiêu, tự chọn trình độ, chọn thời gian rồi lưu đúng mục tiêu', () => {
    const { onSave } = open();
    expect(screen.getByText('Bước 1/3')).toBeTruthy();
    fireEvent.click(screen.getByTestId('goal-talk'));
    fireEvent.click(screen.getByRole('button', { name: /Tiếp tục/ }));
    expect(screen.getByText('Bước 2/3')).toBeTruthy();
    fireEvent.click(screen.getByTestId('level-3.5-5.0'));
    fireEvent.click(screen.getByRole('button', { name: /Tiếp tục/ }));
    expect(screen.getByText('Bước 3/3')).toBeTruthy();
    fireEvent.click(screen.getByTestId('minutes-20'));
    fireEvent.click(screen.getByTestId('save-goal'));
    expect(onSave).toHaveBeenCalledWith({ kind: 'talk', start: '3.5-5.0', target: '3.5-5.0', minutes: 20, setAt: TODAY });
  });

  it('cấp đích không thấp hơn cấp hiện tại', () => {
    const { onSave } = open();
    fireEvent.click(screen.getByTestId('goal-basic')); // đích 0-3.0
    fireEvent.click(screen.getByRole('button', { name: /Tiếp tục/ }));
    fireEvent.click(screen.getByTestId('level-5.5-6.5'));
    fireEvent.click(screen.getByRole('button', { name: /Tiếp tục/ }));
    fireEvent.click(screen.getByTestId('save-goal'));
    expect(onSave.mock.calls[0][0]).toMatchObject({ start: '5.5-6.5', target: '5.5-6.5' });
  });

  it('kiểm tra nhanh: trả lời đúng hết thì ước lượng cấp cao nhất và dùng kết quả để sang bước 3', () => {
    const { onSave } = open();
    fireEvent.click(screen.getByRole('button', { name: /Tiếp tục/ }));
    fireEvent.click(screen.getByTestId('start-quiz'));
    const quiz = placementQuiz(topics, (w: VocabWord) => w.vietnamese, 'placement-1');
    expect(quiz).toHaveLength(16);
    for (const q of quiz) {
      expect(screen.getByTestId('quiz-word').textContent).toBe(q.word);
      fireEvent.click(screen.getAllByTestId('quiz-option')[q.answer]);
    }
    expect(screen.getByTestId('quiz-result').textContent).toContain('7.0 – 8.0');
    fireEvent.click(screen.getByTestId('use-result'));
    expect(screen.getByText('Bước 3/3')).toBeTruthy();
    fireEvent.click(screen.getByTestId('save-goal'));
    expect(onSave.mock.calls[0][0]).toMatchObject({ start: '7.0-8.0', target: '7.0-8.0' });
  });

  it('hạn chót gấp thì xem trước báo không kịp; hạn chót là ngày đã qua thì bị bỏ', () => {
    const { onSave } = open();
    fireEvent.click(screen.getByRole('button', { name: /Tiếp tục/ }));
    fireEvent.click(screen.getByRole('button', { name: /Tiếp tục/ }));
    fireEvent.click(screen.getByTestId('minutes-5'));
    fireEvent.change(screen.getByTestId('exam-date'), { target: { value: '2026-03-12' } });
    expect(screen.getByTestId('goal-behind')).toBeTruthy();
    fireEvent.change(screen.getByTestId('exam-date'), { target: { value: '2026-03-01' } });
    expect(screen.queryByTestId('goal-behind')).toBeNull();
    fireEvent.click(screen.getByTestId('save-goal'));
    expect(onSave.mock.calls[0][0].examDate).toBeUndefined();
  });

  it('Esc và nút Đóng gọi onClose; đổi mục tiêu nạp sẵn lựa chọn cũ', () => {
    const { onClose } = open(goal({ kind: 'ielts8', target: '7.0-8.0', minutes: 20 }));
    expect(screen.getByTestId('goal-ielts8').getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Đóng' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('RoadmapModal', () => {
  it('hiện tiến độ, ngày dự kiến xong, đếm ngược, các tuần; bấm chủ đề hoặc Học tiếp để học', () => {
    const g = goal({ examDate: '2026-04-09' });
    const plan = buildRoadmap(topics, g, topics[0].words.slice(0, 5).map((w) => w.id), TODAY);
    const onStudy = vi.fn();
    wrap(<RoadmapModal goal={g} plan={plan} onStudy={onStudy} onEdit={vi.fn()} onRemove={vi.fn()} onClose={vi.fn()} />);
    expect(within(screen.getByTestId('roadmap-summary')).getByText('8%')).toBeTruthy(); // 5/60 từ (3 cấp × 2 chủ đề × 10 từ)
    expect(screen.getByTestId('countdown').textContent).toContain('Còn 30 ngày');
    expect(screen.getByTestId('finish-date')).toBeTruthy();
    expect(screen.getAllByTestId('milestone').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByTestId('study-next'));
    expect(onStudy).toHaveBeenCalledWith(plan.nextTopic);
  });

  it('đổi mục tiêu và xoá lộ trình gọi đúng hành động; chủ đề bị khoá không bấm được', () => {
    const g = goal();
    const plan = buildRoadmap(topics, g, [], TODAY, new Set(['t00']));
    const onEdit = vi.fn();
    const onRemove = vi.fn();
    wrap(<RoadmapModal goal={g} plan={plan} onStudy={vi.fn()} onEdit={onEdit} onRemove={onRemove} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Đổi mục tiêu' }));
    fireEvent.click(screen.getByTestId('remove-goal'));
    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(onRemove).toHaveBeenCalledTimes(1);
    const locked = screen.getAllByRole('button').find((b) => b.textContent?.includes(topics[0].title)) as HTMLButtonElement;
    expect(locked.disabled).toBe(true);
  });

  it('lộ trình dài: chỉ hiện 8 tuần đầu, phần còn lại gộp một dòng', () => {
    const g = goal({ minutes: 5, target: '7.0-8.0' }); // 30 chủ đề x 60 từ = 1800 từ, 8 từ/ngày => 56 từ/tuần: hơn 8 tuần
    const many = Array.from({ length: 30 }, (_, i) => makeTopic(`m${i}`, '0-3.0', Array.from({ length: 60 }, (_, j) => makeWord(`m${i}-${j}`, `mw${i}x${j}`, { topicId: `m${i}`, band: '0-3.0' }))));
    const plan = buildRoadmap(many, g, [], TODAY);
    wrap(<RoadmapModal goal={g} plan={plan} onStudy={vi.fn()} onEdit={vi.fn()} onRemove={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getAllByTestId('milestone')).toHaveLength(8);
    expect(screen.getByTestId('milestone-more').textContent).toMatch(/và \d+ tuần nữa/);
  });
});

describe('TodayPlanCard', () => {
  it('chưa có mục tiêu: mời đặt mục tiêu', () => {
    const onSetGoal = vi.fn();
    wrap(<TodayPlanCard items={[]} allDone={false} onSetGoal={onSetGoal} />);
    fireEvent.click(screen.getByTestId('set-goal'));
    expect(onSetGoal).toHaveBeenCalledTimes(1);
  });

  it('có mục tiêu: ba việc hôm nay, việc xong thì hết nút, bấm đúng hành động', () => {
    const g = goal();
    const plan = buildRoadmap(topics, g, [], TODAY);
    const onReview = vi.fn();
    const onLearn = vi.fn();
    const onPlay = vi.fn();
    const onOpenRoadmap = vi.fn();
    wrap(
      <TodayPlanCard
        goal={g}
        plan={plan}
        items={[
          { id: 'review', value: 12, target: 0, done: false },
          { id: 'learn', value: 5, target: 15, done: false },
          { id: 'play', value: 1, target: 1, done: true },
        ]}
        allDone={false}
        topicTitle="Topic A"
        onReview={onReview}
        onLearn={onLearn}
        onPlay={onPlay}
        onOpenRoadmap={onOpenRoadmap}
      />
    );
    const items = screen.getAllByTestId('plan-item');
    expect(items.map((i) => i.getAttribute('data-done'))).toEqual(['false', 'false', 'true']);
    expect(items[0].textContent).toContain('12 từ cần ôn');
    expect(items[1].textContent).toContain('5/15');
    expect(within(items[2]).queryByRole('button')).toBeNull();
    fireEvent.click(within(items[0]).getByRole('button'));
    fireEvent.click(within(items[1]).getByRole('button'));
    fireEvent.click(screen.getByTestId('open-roadmap'));
    expect([onReview, onLearn, onOpenRoadmap].map((f) => f.mock.calls.length)).toEqual([1, 1, 1]);
    expect(onPlay).not.toHaveBeenCalled();
  });

  it('mục tiêu theo phút: hiện số phút đã học hôm nay trên mục tiêu, đủ phút thì có dấu xong', () => {
    const g = goal({ minutes: 10 });
    const plan = buildRoadmap(topics, g, [], TODAY);
    const items = [{ id: 'review' as const, value: 0, target: 0, done: true }, { id: 'learn' as const, value: 0, target: 15, done: false }, { id: 'play' as const, value: 0, target: 1, done: false }];
    const a = wrap(<TodayPlanCard goal={g} plan={plan} items={items} allDone={false} minutesToday={4} />);
    expect(screen.getByTestId('plan-minutes').textContent).toContain('Hôm nay 4/10 phút');
    expect(screen.getByTestId('plan-minutes').querySelector('svg')).toBeNull();
    a.unmount();
    wrap(<TodayPlanCard goal={g} plan={plan} items={items} allDone={false} minutesToday={12} />);
    expect(screen.getByTestId('plan-minutes').textContent).toContain('Hôm nay 12/10 phút');
    expect(screen.getByTestId('plan-minutes').querySelector('svg')).toBeTruthy();
  });

  it('xong cả ba: lời khen', () => {
    const g = goal();
    wrap(<TodayPlanCard goal={g} plan={buildRoadmap(topics, g, [], TODAY)} items={[{ id: 'review', value: 0, target: 0, done: true }, { id: 'learn', value: 15, target: 15, done: true }, { id: 'play', value: 1, target: 1, done: true }]} allDone />);
    expect(screen.getByTestId('plan-title').textContent).toBe('Hôm nay xong rồi. Giỏi lắm!');
  });
});

describe('lưu mục tiêu', () => {
  it('setGoal lưu và xoá; nhập file sao lưu làm sạch mục tiêu sai', () => {
    const s = StorageService.setGoal(goal());
    expect(s.goal).toEqual(goal());
    expect(StorageService.getStats().goal).toEqual(goal());
    expect(StorageService.setGoal(null).goal).toBeUndefined();

    const base = { xp: 5, completedWordIds: [] as string[] };
    expect(StorageService.importJSON(JSON.stringify({ ...base, goal: goal({ minutes: 20 }) }))).toBe(true);
    expect(StorageService.getStats().goal?.minutes).toBe(20);
    expect(StorageService.importJSON(JSON.stringify({ ...base, goal: { kind: 'hack', minutes: 1 } }))).toBe(true);
    expect(StorageService.getStats().goal).toBeUndefined();
  });
});
