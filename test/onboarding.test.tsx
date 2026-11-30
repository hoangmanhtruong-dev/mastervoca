// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import { Onboarding, type OnboardingResult } from '@/components/onboarding/Onboarding';
import { answer, buildGoal, canContinue, DRAFT_KEY, onboardingSteps, placementStop, sanitizeDraft, SKIP_ANSWERS } from '@/lib/onboarding';
import { buildRoadmap, pathTopics, placementQuiz, sanitizeGoal, type PlacementQuestion } from '@/lib/roadmap';
import { makeTopic, makeWord } from './helpers';
import type { Topic } from '@/types/vocab';

const TODAY = '2026-03-10';
beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(new Date(`${TODAY}T09:00:00`));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const bandTopic = (id: string, band: Topic['band']) =>
  makeTopic(id, band, Array.from({ length: 6 }, (_, i) => makeWord(`${id}-${i}`, `${id}w${i}`, { band, topicId: id, vietnamese: `nghĩa ${id} ${i}` })));
const examTopic = (id: string, exam: NonNullable<Topic['exam']>): Topic => ({ ...bandTopic(id, '3.5-5.0'), exam });
const TOPICS: Topic[] = [
  bandTopic('a', '0-3.0'),
  bandTopic('b', '3.5-5.0'),
  bandTopic('c', '5.5-6.5'),
  bandTopic('d', '7.0-8.0'),
  examTopic('toeic-1', 'toeic'),
  examTopic('toeic-2', 'toeic'),
  examTopic('toeic-3', 'toeic'),
];

describe('logic onboarding', () => {
  it('bé 2–6 bỏ qua mục tiêu, trình độ, thời gian; chọn thi thì thêm bước chi tiết', () => {
    expect(onboardingSteps({ age: 'kid' })).toEqual(['who', 'age', 'name', 'plan']);
    expect(onboardingSteps({ age: 'adult', goal: 'talk' })).toEqual(['who', 'age', 'goal', 'level', 'time', 'name', 'plan']);
    expect(onboardingSteps({ age: 'adult', goal: 'exam' })).toContain('detail');
  });

  it('trẻ 7–14 không chọn được luyện thi; đổi câu trước thì xoá câu phụ thuộc', () => {
    expect(canContinue('goal', { age: 'arena', goal: 'exam' })).toBe(false);
    const a = answer({ who: 'me', age: 'adult', goal: 'exam', pack: 'toeic', within: 3 }, 'age', 'arena');
    expect(a).toEqual({ who: 'me', age: 'arena' });
    expect(answer({ who: 'me', age: 'adult' }, 'who', 'child')).toEqual({ who: 'child' });
  });

  it('mục tiêu thi giữ bộ thi và ngày thi; kind vẫn hợp lệ với bản app cũ', () => {
    const g = buildGoal({ age: 'adult', goal: 'exam', pack: 'toeic', within: 3, level: '3.5-5.0', minutes: 20 }, TODAY)!;
    expect(g).toEqual({ kind: 'talk', start: '3.5-5.0', target: '3.5-5.0', minutes: 20, examDate: '2026-06-08', setAt: TODAY, pack: 'toeic' });
    expect(buildGoal({ age: 'adult', goal: 'exam', pack: 'ielts', level: '7.0-8.0', minutes: 10 }, TODAY)).toMatchObject({ kind: 'ielts8', pack: 'ielts' });
    expect(buildGoal({ age: 'kid' }, TODAY)).toBeNull();
    expect(buildGoal(SKIP_ANSWERS, TODAY)).toMatchObject({ kind: 'talk', start: '0-3.0', minutes: 10 });
    expect(buildGoal(SKIP_ANSWERS, TODAY)).not.toHaveProperty('pack');
    // đồng bộ: giữ bộ thi hợp lệ, bỏ giá trị lạ
    expect(sanitizeGoal(g)).toEqual(g);
    expect(sanitizeGoal({ ...g, pack: 'hack' })).not.toHaveProperty('pack');
  });

  it('lộ trình theo bộ thi chỉ gồm chủ đề của bộ đó; lộ trình theo cấp độ không lẫn bộ thi', () => {
    const g = buildGoal({ age: 'adult', goal: 'exam', pack: 'toeic', level: '0-3.0', minutes: 10 }, TODAY)!;
    expect(pathTopics(TOPICS, g).map((t) => t.id)).toEqual(['toeic-1', 'toeic-2', 'toeic-3']);
    const plan = buildRoadmap(TOPICS, g, [], TODAY, new Set(['toeic-3']));
    expect(plan.lockedTopics).toBe(1);
    expect(plan.nextTopic?.id).toBe('toeic-1');
    const band = buildGoal({ age: 'adult', goal: 'talk', level: '0-3.0', minutes: 10 }, TODAY)!;
    expect(pathTopics(TOPICS, band).map((t) => t.id)).toEqual(['a', 'b']);
    expect(placementQuiz(TOPICS, (w) => w.vietnamese).every((q) => !q.id.startsWith('toeic'))).toBe(true);
  });

  it('kiểm tra trình độ dừng ngay ở cấp đầu tiên chưa vững; "Không biết" tính là sai', () => {
    const qs = (['0-3.0', '0-3.0', '0-3.0', '0-3.0', '3.5-5.0', '3.5-5.0', '3.5-5.0', '3.5-5.0'] as const).map((band, i) => ({ id: String(i), band, word: 'w', options: [], answer: 0 }) as PlacementQuestion);
    expect(placementStop(qs, [0, 0, 0])).toBeNull();
    expect(placementStop(qs, [0, 0, -1, -1])).toBe('0-3.0');
    expect(placementStop(qs, [0, 0, 0, 1])).toBeNull();
    expect(placementStop(qs, [0, 0, 0, 0, 0, 0, 0, 0])).toBe('7.0-8.0');
  });

  it('bản nháp: bỏ giá trị lạ, không cho nhảy qua bước chưa trả lời', () => {
    expect(sanitizeDraft({ step: 'time', answers: { who: 'me', age: 'adult', goal: 'talk', level: 'bad' } })).toEqual({ step: 'level', answers: { who: 'me', age: 'adult', goal: 'talk' } });
    expect(sanitizeDraft({ step: 'nope', answers: {} })).toBeNull();
    expect(sanitizeDraft(null)).toBeNull();
  });
});

describe('giao diện onboarding', () => {
  const show = (props: Partial<React.ComponentProps<typeof Onboarding>> = {}) => {
    const onFinish = vi.fn<(r: OnboardingResult) => void>();
    const onSkip = vi.fn();
    render(
      <LocaleProvider>
        <Onboarding topics={TOPICS} lockedTopicIds={new Set(['toeic-3'])} onFinish={onFinish} onSkip={onSkip} {...props} />
      </LocaleProvider>
    );
    return { onFinish, onSkip };
  };
  const step = () => screen.getByTestId('onboarding').dataset.step;
  const next = () => fireEvent.click(screen.getByTestId('onb-next'));

  it('người lớn ôn TOEIC: đi hết các bước, thấy phần cần Pro, kết thúc với mục tiêu theo bộ TOEIC', () => {
    const { onFinish } = show();
    expect((screen.getByTestId('onb-next') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByTestId('onb-who-me'));
    next();
    fireEvent.click(screen.getByTestId('onb-age-adult'));
    next();
    fireEvent.click(screen.getByTestId('onb-goal-exam'));
    next();
    expect(step()).toBe('detail');
    fireEvent.click(screen.getByTestId('onb-detail-toeic'));
    fireEvent.click(screen.getByRole('radio', { name: '2–3 tháng' }));
    next();
    fireEvent.click(screen.getByTestId('onb-level-3.5-5.0'));
    next();
    fireEvent.click(screen.getByTestId('onb-time-20'));
    next();
    fireEvent.change(screen.getByTestId('onb-name'), { target: { value: 'Lan' } });
    next();
    expect(step()).toBe('plan');
    expect(screen.getByTestId('onb-plan').textContent).toContain('Luyện thi TOEIC');
    expect(screen.getByTestId('onb-plan-pro').textContent).toContain('1 chủ đề còn lại thuộc gói Pro');
    expect(screen.getByTestId('onb-progress').textContent).toContain('8/8');
    next();
    expect(onFinish).toHaveBeenCalledWith({ name: 'Lan', world: 'warrior', goal: expect.objectContaining({ pack: 'toeic', minutes: 20, examDate: '2026-06-08' }), kidsLimit: 0 });
    expect(localStorage.getItem(DRAFT_KEY)).toBe('null');
  });

  it('phụ huynh cho bé 2–6: chỉ 4 bước, đặt giới hạn phút, vào Bé học', () => {
    const { onFinish } = show();
    fireEvent.click(screen.getByTestId('onb-who-child'));
    next();
    expect(screen.queryByTestId('onb-age-adult')).toBeNull();
    fireEvent.click(screen.getByTestId('onb-age-kid'));
    next();
    fireEvent.click(screen.getByRole('radio', { name: '20 phút' }));
    next();
    expect(screen.getByTestId('onb-progress').textContent).toContain('4/4');
    next();
    expect(onFinish).toHaveBeenCalledWith({ name: 'Bé', world: 'kid', goal: null, kidsLimit: 20 });
  });

  it('phím số để chọn, Enter để tiếp, Backspace để quay lại; kiểm tra nhanh đặt trình độ', () => {
    show();
    fireEvent.keyDown(window, { key: '1' });
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(step()).toBe('age');
    fireEvent.keyDown(window, { key: 'Backspace' });
    expect(step()).toBe('who');
    fireEvent.keyDown(window, { key: 'Enter' });
    fireEvent.keyDown(window, { key: '3' });
    fireEvent.keyDown(window, { key: 'Enter' });
    fireEvent.keyDown(window, { key: '2' });
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(step()).toBe('level');
    fireEvent.click(screen.getByTestId('onb-quiz-start'));
    expect(screen.queryByTestId('onb-next')).toBeNull();
    for (let i = 0; i < 4; i++) fireEvent.click(screen.getByTestId('onb-quiz-unknown'));
    expect(screen.getByText('Trình độ ước lượng: A1–A2')).toBeTruthy();
    expect((screen.getByTestId('onb-next') as HTMLButtonElement).disabled).toBe(false);
  });

  it('đóng giữa chừng thì lần sau mở tiếp đúng bước; bỏ qua gọi onSkip', () => {
    show();
    fireEvent.click(screen.getByTestId('onb-who-me'));
    next();
    fireEvent.click(screen.getByTestId('onb-age-teen'));
    next();
    cleanup();
    const { onSkip } = show();
    expect(step()).toBe('goal');
    expect(screen.getByTestId('onb-progress').textContent).toContain('3/');
    fireEvent.click(screen.getByTestId('onb-back'));
    fireEvent.click(screen.getByTestId('onb-back'));
    fireEvent.click(screen.getByTestId('onb-skip'));
    expect(onSkip).toHaveBeenCalled();
  });
});
