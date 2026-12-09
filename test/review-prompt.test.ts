// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import {
  generateParentGateMath,
  getReviewPromptState,
  markReviewCompleted,
  markReviewDismissed,
  markReviewPromptShown,
  MAX_REVIEW_PROMPTS,
  REVIEW_COOLDOWN_MS,
  shouldShowReviewPrompt,
} from '@/lib/core/reviewPrompt';
import {
  MS_STORE_WEB_REVIEW_URL,
  ParentReviewModal,
} from '@/components/modals/ParentReviewModal';

const DAY_MS = 24 * 60 * 60 * 1000;
const BASE_TIME = new Date('2026-12-01T10:00:00Z').getTime();

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('reviewPrompt eligibility & persistence', () => {
  it('does not trigger before 1st Boss victory or 5-day streak', () => {
    expect(shouldShowReviewPrompt({ bossVictories: 0, streakDays: 0 }, BASE_TIME)).toBe(false);
    expect(shouldShowReviewPrompt({ bossVictories: 0, streakDays: 4 }, BASE_TIME)).toBe(false);
    expect(shouldShowReviewPrompt({ hasBossVictory: false, streakDays: 3 }, BASE_TIME)).toBe(false);
  });

  it('triggers on 1st Boss victory or 5-day streak', () => {
    expect(shouldShowReviewPrompt({ bossVictories: 1, streakDays: 0 }, BASE_TIME)).toBe(true);
    expect(shouldShowReviewPrompt({ hasBossVictory: true, streakDays: 1 }, BASE_TIME)).toBe(true);
    expect(shouldShowReviewPrompt({ bossVictories: 0, streakDays: 5 }, BASE_TIME)).toBe(true);
  });

  it('enforces 30-day cooldown after shown or dismissed', () => {
    markReviewPromptShown(BASE_TIME);
    expect(shouldShowReviewPrompt({ bossVictories: 1 }, BASE_TIME + 10 * DAY_MS)).toBe(false);
    expect(shouldShowReviewPrompt({ bossVictories: 1 }, BASE_TIME + REVIEW_COOLDOWN_MS - 1)).toBe(false);
    expect(shouldShowReviewPrompt({ bossVictories: 1 }, BASE_TIME + REVIEW_COOLDOWN_MS)).toBe(true);

    const dismissTime = BASE_TIME + REVIEW_COOLDOWN_MS + DAY_MS;
    markReviewDismissed(dismissTime);
    expect(shouldShowReviewPrompt({ streakDays: 10 }, dismissTime + 29 * DAY_MS)).toBe(false);
    expect(shouldShowReviewPrompt({ streakDays: 10 }, dismissTime + REVIEW_COOLDOWN_MS)).toBe(true);
  });

  it('stops permanently after 3 lifetime prompts', () => {
    let t = BASE_TIME;
    for (let i = 0; i < MAX_REVIEW_PROMPTS; i++) {
      expect(shouldShowReviewPrompt({ bossVictories: 1 }, t)).toBe(true);
      markReviewPromptShown(t);
      t += REVIEW_COOLDOWN_MS + DAY_MS;
    }
    expect(getReviewPromptState().shownCount).toBe(MAX_REVIEW_PROMPTS);
    expect(shouldShowReviewPrompt({ bossVictories: 5, streakDays: 30 }, t + 365 * DAY_MS)).toBe(false);
  });

  it('stops permanently after review is completed', () => {
    markReviewCompleted(BASE_TIME);
    expect(shouldShowReviewPrompt({ bossVictories: 3, streakDays: 20 }, BASE_TIME + 365 * DAY_MS)).toBe(false);
  });

  it('generates valid parent gate multiplication problems', () => {
    const low = generateParentGateMath(() => 0);
    expect(low.a).toBe(6);
    expect(low.b).toBe(6);
    expect(low.question).toBe('6 × 6 = ?');
    expect(low.answer).toBe(36);

    const high = generateParentGateMath(() => 0.999);
    expect(high.a).toBe(12);
    expect(high.b).toBe(12);
    expect(high.question).toBe('12 × 12 = ?');
    expect(high.answer).toBe(144);
  });
});

describe('ParentReviewModal', () => {
  const fixedMath = { a: 7, b: 8, question: '7 × 8 = ?', answer: 56 };

  const renderModal = (props: Partial<React.ComponentProps<typeof ParentReviewModal>> = {}) => {
    const onClose = props.onClose ?? vi.fn();
    const onReviewTriggered = props.onReviewTriggered ?? vi.fn();
    const openExternalUrl = props.openExternalUrl ?? vi.fn();
    render(
      React.createElement(
        LocaleProvider,
        null,
        React.createElement(ParentReviewModal, {
          onClose,
          onReviewTriggered,
          openExternalUrl,
          mathProblem: fixedMath,
          milestoneLabel: 'Bé vừa đánh bại Trùm Cuối Tuần đầu tiên!',
          ...props,
        }),
      ),
    );
    return { onClose, onReviewTriggered, openExternalUrl };
  };

  it('blocks wrong math answer and does not trigger review callback', () => {
    const { onClose, onReviewTriggered, openExternalUrl } = renderModal();

    expect(screen.getByText('Góc Phụ Huynh — Bé vừa đạt cột mốc mới!')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Đánh giá trên Microsoft Store/i }));

    expect(screen.getByTestId('parent-gate-question').textContent).toBe('7 × 8 = ?');
    fireEvent.change(screen.getByLabelText('Nhập kết quả'), { target: { value: '54' } });
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận & Mở Store/i }));

    expect(screen.getByRole('alert').textContent).toContain('Kết quả chưa đúng');
    expect(onReviewTriggered).not.toHaveBeenCalled();
    expect(openExternalUrl).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(getReviewPromptState().completedAt).toBeNull();
  });

  it('triggers store review callback and marks completed on correct parent math answer', async () => {
    const { onClose, onReviewTriggered, openExternalUrl } = renderModal();

    fireEvent.click(screen.getByRole('button', { name: /Đánh giá trên Microsoft Store/i }));
    fireEvent.change(screen.getByLabelText('Nhập kết quả'), { target: { value: '56' } });
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận & Mở Store/i }));

    await waitFor(() => {
      expect(openExternalUrl).toHaveBeenCalledWith(MS_STORE_WEB_REVIEW_URL);
      expect(onReviewTriggered).toHaveBeenCalledTimes(1);
      expect(onClose).toHaveBeenCalledTimes(1);
    });
    expect(getReviewPromptState().completedAt).not.toBeNull();
  });

  it('invokes custom Tauri review handler when provided', async () => {
    const invokeReview = vi.fn().mockResolvedValue(undefined);
    const { onReviewTriggered, openExternalUrl } = renderModal({ invokeReview });

    fireEvent.click(screen.getByRole('button', { name: /Đánh giá trên Microsoft Store/i }));
    fireEvent.change(screen.getByLabelText('Nhập kết quả'), { target: { value: '56' } });
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận & Mở Store/i }));

    await waitFor(() => {
      expect(invokeReview).toHaveBeenCalledTimes(1);
      expect(onReviewTriggered).toHaveBeenCalledTimes(1);
    });
    expect(openExternalUrl).not.toHaveBeenCalled();
  });

  it('records dismissal and closes when clicking Maybe later', () => {
    const { onClose, onReviewTriggered } = renderModal();

    fireEvent.click(screen.getByRole('button', { name: 'Để sau' }));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onReviewTriggered).not.toHaveBeenCalled();
    expect(getReviewPromptState().lastDismissedAt).not.toBeNull();
  });
});
