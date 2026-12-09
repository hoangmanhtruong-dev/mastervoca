// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import { Onboarding, type OnboardingResult } from '@/components/onboarding/Onboarding';
import {
  answer,
  buildGoal,
  canContinue,
  DRAFT_KEY,
  isQuizSkipped,
  KIDS_AVATARS,
  onboardingSteps,
  placementStop,
  sanitizeDraft,
  SKIP_ANSWERS,
} from '@/lib/learning/onboarding';
import { buildRoadmap, pathTopics, placementQuiz, type PlacementQuestion } from '@/lib/learning/roadmap';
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
const TOPICS: Topic[] = [bandTopic('a', '0-3.0'), bandTopic('b', '3.5-5.0')];

describe('logic onboarding Kids 0–10', () => {
  it('luôn cố định 5 bước cho mọi độ tuổi 0–10 và bỏ qua bài test cho bé 0–3 tuổi (toddler)', () => {
    const expected = ['profile', 'age', 'track', 'level', 'plan'];
    expect(onboardingSteps()).toEqual(expected);
    expect(onboardingSteps({ age: 'toddler' })).toEqual(expected);
    expect(onboardingSteps({ age: 'preschool' })).toEqual(expected);
    expect(onboardingSteps({ age: 'grade12' })).toEqual(expected);
    expect(onboardingSteps({ age: 'grade35' })).toEqual(expected);

    expect(isQuizSkipped('toddler')).toBe(true);
    expect(isQuizSkipped('preschool')).toBe(false);
    expect(isQuizSkipped('grade12')).toBe(false);
    expect(isQuizSkipped('grade35')).toBe(false);
    expect(isQuizSkipped(undefined)).toBe(false);
  });

  it('canContinue kiểm tra đủ điều kiện từng bước; answer tự gán cấp 0-3.0 khi chọn toddler', () => {
    expect(canContinue('profile', {})).toBe(true);
    expect(canContinue('age', {})).toBe(false);
    expect(canContinue('age', { age: 'grade35' })).toBe(true);
    expect(canContinue('track', {})).toBe(false);
    expect(canContinue('track', { track: 'cambridge' })).toBe(true);
    expect(canContinue('level', { age: 'grade35', minutes: 15 })).toBe(false);
    expect(canContinue('level', { age: 'grade35', level: '3.5-5.0', minutes: 15 })).toBe(true);
    expect(canContinue('level', { age: 'toddler', minutes: 10 })).toBe(true);
    expect(canContinue('plan', {})).toBe(true);

    const a = answer({ name: 'Bông' }, 'age', 'toddler');
    expect(a).toEqual({ name: 'Bông', age: 'toddler', level: '0-3.0' });
    expect(answer(a, 'age', 'toddler')).toBe(a);
  });

  it('buildGoal hỗ trợ 10|15|20 phút và tạo LearningGoal hợp lệ cho mọi độ tuổi & SKIP_ANSWERS', () => {
    expect(buildGoal({ age: 'toddler', track: 'talk', minutes: 10 }, TODAY)).toEqual({
      kind: 'basic',
      start: '0-3.0',
      target: '0-3.0',
      minutes: 10,
      setAt: TODAY,
    });
    expect(buildGoal({ age: 'grade35', track: 'cambridge', level: '3.5-5.0', minutes: 15 }, TODAY)).toEqual({
      kind: 'talk',
      start: '3.5-5.0',
      target: '3.5-5.0',
      minutes: 15,
      setAt: TODAY,
    });
    expect(buildGoal({ age: 'grade12', track: 'sgk', level: '0-3.0', minutes: 20 }, TODAY)).toEqual({
      kind: 'talk',
      start: '0-3.0',
      target: '3.5-5.0',
      minutes: 20,
      setAt: TODAY,
    });
    expect(buildGoal(SKIP_ANSWERS, TODAY)).toEqual({
      kind: 'basic',
      start: '0-3.0',
      target: '0-3.0',
      minutes: 10,
      setAt: TODAY,
    });

    const g = buildGoal({ age: 'grade35', track: 'cambridge', level: '0-3.0', minutes: 15 }, TODAY);
    expect(pathTopics(TOPICS, g).map((t) => t.id)).toEqual(['a', 'b']);
    const plan = buildRoadmap(TOPICS, g, [], TODAY, new Set());
    expect(plan.nextTopic?.id).toBe('a');
    expect(placementQuiz(TOPICS, (w) => w.vietnamese).length).toBeGreaterThan(0);
  });

  it('kiểm tra trình độ dừng ngay ở cấp đầu tiên chưa vững; "Không biết" tính là sai', () => {
    const qs = (['0-3.0', '0-3.0', '0-3.0', '0-3.0', '3.5-5.0', '3.5-5.0', '3.5-5.0', '3.5-5.0'] as const).map(
      (band, i) => ({ id: String(i), band, word: 'w', options: [], answer: 0 }) as PlacementQuestion
    );
    expect(placementStop(qs, [0, 0, 0])).toBeNull();
    expect(placementStop(qs, [0, 0, -1, -1])).toBe('0-3.0');
    expect(placementStop(qs, [0, 0, 0, 1])).toBeNull();
    expect(placementStop(qs, [0, 0, 0, 0, 0, 0, 0, 0])).toBe('3.5-5.0');
  });

  it('sanitizeDraft: bỏ giá trị lạ, tự gán 0-3.0 cho toddler, không cho nhảy qua bước chưa trả lời', () => {
    expect(
      sanitizeDraft({
        step: 'plan',
        answers: { name: 'Minh', avatar: '🐯', age: 'grade35', track: 'cambridge', level: 'bad', minutes: 15 },
      })
    ).toEqual({
      step: 'level',
      answers: { name: 'Minh', avatar: '🐯', age: 'grade35', track: 'cambridge', minutes: 15 },
    });
    expect(
      sanitizeDraft({
        step: 'level',
        answers: { age: 'toddler', track: 'talk', minutes: 10 },
      })
    ).toEqual({
      step: 'level',
      answers: { age: 'toddler', track: 'talk', level: '0-3.0', minutes: 10 },
    });
    expect(sanitizeDraft({ step: 'nope', answers: {} })).toBeNull();
    expect(sanitizeDraft(null)).toBeNull();
  });
});

describe('giao diện onboarding Kids 0–10', () => {
  const show = (props: Partial<React.ComponentProps<typeof Onboarding>> = {}) => {
    const onFinish = vi.fn<(r: OnboardingResult) => void>();
    const onSkip = vi.fn();
    render(
      <LocaleProvider>
        <Onboarding topics={TOPICS} lockedTopicIds={new Set()} onFinish={onFinish} onSkip={onSkip} {...props} />
      </LocaleProvider>
    );
    return { onFinish, onSkip };
  };
  const step = () => screen.getByTestId('onboarding').dataset.step;
  const next = () => fireEvent.click(screen.getByTestId('onb-next'));

  it('luồng đầy đủ 5 bước (grade35 + cambridge + 15 phút): gọi onFinish với đủ dữ liệu và không có lựa chọn người lớn/đi làm', () => {
    const { onFinish } = show();
    expect(step()).toBe('profile');
    fireEvent.change(screen.getByTestId('onb-name'), { target: { value: 'Minh' } });
    fireEvent.click(screen.getByTestId('onb-avatar-2'));
    next();

    expect(step()).toBe('age');
    expect(screen.queryByTestId('onb-age-adult')).toBeNull();
    expect((screen.getByTestId('onb-next') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByTestId('onb-age-grade35'));
    next();

    expect(step()).toBe('track');
    expect(screen.queryByTestId('onb-goal-work')).toBeNull();
    expect(screen.queryByTestId('onb-goal-exam')).toBeNull();
    fireEvent.click(screen.getByTestId('onb-track-cambridge'));
    next();

    expect(step()).toBe('level');
    expect(screen.getByTestId('onb-quiz-start')).toBeTruthy();
    fireEvent.click(screen.getByTestId('onb-level-3.5-5.0'));
    fireEvent.click(screen.getByTestId('onb-time-15'));
    next();

    expect(step()).toBe('plan');
    expect(screen.getByTestId('onb-progress').textContent).toContain('5/5');
    expect(screen.getByTestId('onb-plan').textContent).toContain('Cambridge');
    const finishBtn = screen.getByTestId('onb-finish');
    expect(finishBtn.textContent).toContain('Vào Trang Chủ ngay!');
    fireEvent.click(finishBtn);

    expect(onFinish).toHaveBeenCalledWith({
      name: 'Minh',
      avatar: KIDS_AVATARS[2],
      world: 'arena',
      band: '3.5-5.0',
      goal: expect.objectContaining({ kind: 'talk', start: '3.5-5.0', minutes: 15 }),
      kidsLimit: 0,
    });
    expect(localStorage.getItem(DRAFT_KEY)).toBe('null');
  });

  it('bé 0–3 tuổi (toddler): bước 4 bỏ qua bài test mini và chỉ hiện chọn 10/15/20 phút', () => {
    const { onFinish } = show();
    next();
    fireEvent.click(screen.getByTestId('onb-age-toddler'));
    next();
    fireEvent.click(screen.getByTestId('onb-track-talk'));
    next();

    expect(step()).toBe('level');
    expect(screen.queryByTestId('onb-quiz-start')).toBeNull();
    expect(screen.getByTestId('onb-time-10')).toBeTruthy();
    expect(screen.getByTestId('onb-time-15')).toBeTruthy();
    expect(screen.getByTestId('onb-time-20')).toBeTruthy();
    fireEvent.click(screen.getByTestId('onb-time-10'));
    next();

    expect(step()).toBe('plan');
    fireEvent.click(screen.getByTestId('onb-finish'));
    expect(onFinish).toHaveBeenCalledWith({
      name: 'Bé',
      avatar: KIDS_AVATARS[0],
      world: 'kid',
      band: '0-3.0',
      goal: expect.objectContaining({ kind: 'basic', start: '0-3.0', minutes: 10 }),
      kidsLimit: 0,
    });
  });

  it('Enter để tiếp, Backspace để quay lại; kiểm tra mini 4 câu đặt trình độ', () => {
    show();
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(step()).toBe('age');
    fireEvent.keyDown(window, { key: 'Backspace' });
    expect(step()).toBe('profile');
    next();
    fireEvent.click(screen.getByTestId('onb-age-grade12'));
    next();
    fireEvent.click(screen.getByTestId('onb-track-sgk'));
    next();
    expect(step()).toBe('level');

    fireEvent.click(screen.getByTestId('onb-quiz-start'));
    expect(screen.queryByTestId('onb-next')).toBeNull();
    for (let i = 0; i < 4; i++) fireEvent.click(screen.getByTestId('onb-quiz-unknown'));
    expect(screen.getByText(/Gợi ý sau bài test mini/)).toBeTruthy();
    fireEvent.click(screen.getByTestId('onb-time-20'));
    expect((screen.getByTestId('onb-next') as HTMLButtonElement).disabled).toBe(false);
  });

  it('đóng giữa chừng thì lần sau mở tiếp đúng bước; bỏ qua gọi onSkip', () => {
    show();
    fireEvent.change(screen.getByTestId('onb-name'), { target: { value: 'Ken' } });
    next();
    fireEvent.click(screen.getByTestId('onb-age-preschool'));
    next();
    expect(step()).toBe('track');
    cleanup();

    const { onSkip } = show();
    expect(step()).toBe('track');
    expect(screen.getByTestId('onb-progress').textContent).toContain('3/5');
    fireEvent.click(screen.getByTestId('onb-back'));
    fireEvent.click(screen.getByTestId('onb-back'));
    fireEvent.click(screen.getByTestId('onb-skip'));
    expect(onSkip).toHaveBeenCalledTimes(1);
  });
});
