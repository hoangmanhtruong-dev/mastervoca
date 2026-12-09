'use client';

import React, { useMemo, useState } from 'react';
import { Heart, ShieldCheck, Star, X } from 'lucide-react';
import { useDialog } from '@/hooks/useDialog';
import { useLocale } from '@/i18n/LocaleProvider';
import {
  generateParentGateMath,
  markReviewCompleted,
  markReviewDismissed,
  type ParentGateMath,
} from '@/lib/core/reviewPrompt';

export const MS_STORE_WEB_REVIEW_URL =
  'https://apps.microsoft.com/detail/9NNJ9VXMGX2B?hl=vi-vn&gl=VN&cid=inapp_review';

export interface ParentReviewModalProps {
  /** Tên cột mốc để hiển thị thêm ngữ cảnh thân thiện cho phụ huynh (tuỳ chọn) */
  milestoneLabel?: string;
  onClose: () => void;
  /** Callback gọi khi phụ huynh vượt qua cổng toán học và mở trang đánh giá */
  onReviewTriggered?: () => void;
  /** Tiêm sẵn bài toán cổng phụ huynh (dùng trong test để kiểm chứng cố định) */
  mathProblem?: ParentGateMath;
  /** Hàm gọi lệnh Tauri (tuỳ chọn, mặc định dùng @tauri-apps/api/core khi chạy desktop) */
  invokeReview?: () => Promise<void>;
  /** Hàm mở link web (tuỳ chọn, mặc định dùng window.open) */
  openExternalUrl?: (url: string) => void;
}

function isTauriDesktop(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

async function defaultTriggerStoreReview(
  invokeReview?: () => Promise<void>,
  openExternalUrl?: (url: string) => void,
): Promise<void> {
  if (invokeReview) {
    await invokeReview();
    return;
  }
  if (isTauriDesktop()) {
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      await invoke('store_request_review');
      return;
    } catch {
      // Dự phòng mở trang Store trên trình duyệt nếu URI scheme gặp lỗi
    }
  }
  if (openExternalUrl) {
    openExternalUrl(MS_STORE_WEB_REVIEW_URL);
  } else if (typeof window !== 'undefined' && typeof window.open === 'function') {
    window.open(MS_STORE_WEB_REVIEW_URL, '_blank', 'noopener,noreferrer');
  }
}

/**
 * Hộp thoại Góc Phụ Huynh mời đánh giá Microsoft Store có Cổng Toán Học bảo vệ trẻ em.
 * Bước 1: Thẻ chúc mừng cột mốc nhẹ nhàng, không ép buộc.
 * Bước 2: Phép nhân xác nhận người lớn (a × b = ?) trước khi mở Microsoft Store.
 */
export const ParentReviewModal: React.FC<ParentReviewModalProps> = ({
  milestoneLabel,
  onClose,
  onReviewTriggered,
  mathProblem,
  invokeReview,
  openExternalUrl,
}) => {
  const { locale } = useLocale();
  const isEn = locale === 'en';
  const [step, setStep] = useState<'invite' | 'gate'>('invite');
  const [answerInput, setAnswerInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const problem = useMemo<ParentGateMath>(
    () => mathProblem ?? generateParentGateMath(),
    [mathProblem],
  );

  const handleDismiss = () => {
    markReviewDismissed();
    onClose();
  };

  const dialogRef = useDialog(handleDismiss);

  const handleSubmitGate = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number.parseInt(answerInput.trim(), 10);
    if (!Number.isFinite(parsed) || parsed !== problem.answer) {
      setErrorMsg(
        isEn
          ? 'Incorrect answer. Please try again (parents only).'
          : 'Kết quả chưa đúng. Vui lòng thử lại (chỉ dành cho phụ huynh).',
      );
      return;
    }

    setErrorMsg(null);
    setSubmitting(true);
    try {
      markReviewCompleted();
      await defaultTriggerStoreReview(invokeReview, openExternalUrl);
      onReviewTriggered?.();
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'Parents Corner — Rate MasterVoca' : 'Góc Phụ Huynh — Đánh giá MasterVoca'}
      tabIndex={-1}
      className="fixed inset-0 z-[65] flex items-center justify-center bg-black/60 p-4 outline-none backdrop-blur-sm"
    >
      <div className="relative w-full max-w-md rounded-3xl border border-line bg-surface p-6 shadow-card">
        <button
          type="button"
          onClick={handleDismiss}
          aria-label={isEn ? 'Close' : 'Đóng'}
          className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:bg-soft hover:text-ink"
        >
          <X className="h-5 w-5" />
        </button>

        {step === 'invite' ? (
          <div className="space-y-4">
            <div className="flex items-center gap-3 pr-8">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-500">
                <Star className="h-6 w-6 fill-current" />
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-brand">
                  {isEn ? 'Parents Corner' : 'Góc Phụ Huynh'}
                </p>
                <h2 className="text-lg font-extrabold text-ink">
                  {isEn
                    ? 'Parents Corner — New Milestone Unlocked!'
                    : 'Góc Phụ Huynh — Bé vừa đạt cột mốc mới!'}
                </h2>
              </div>
            </div>

            {milestoneLabel && (
              <div className="rounded-2xl border border-line bg-soft px-4 py-2.5 text-sm font-semibold text-ink">
                {milestoneLabel}
              </div>
            )}

            <p className="text-sm leading-relaxed text-muted">
              {isEn
                ? 'MasterVoca is 100% free with zero ads and works completely offline. If your child enjoys learning with us, a quick rating on Microsoft Store helps other families discover the app.'
                : 'MasterVoca hoàn toàn miễn phí, không quảng cáo và hoạt động offline an toàn cho bé. Nếu ứng dụng hữu ích cho gia đình, một đánh giá ngắn trên Microsoft Store sẽ giúp nhiều phụ huynh khác tìm thấy MasterVoca.'}
            </p>

            <div className="flex flex-col gap-2 pt-2 sm:flex-row">
              <button
                type="button"
                onClick={() => setStep('gate')}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-white transition hover:opacity-95"
              >
                <Heart className="h-4 w-4" />
                {isEn ? 'Rate on Microsoft Store' : 'Đánh giá trên Microsoft Store'}
              </button>
              <button
                type="button"
                onClick={handleDismiss}
                className="rounded-xl border border-line bg-soft px-4 py-2.5 text-sm font-semibold text-muted transition hover:text-ink"
              >
                {isEn ? 'Maybe later' : 'Để sau'}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmitGate} className="space-y-4">
            <div className="flex items-center gap-3 pr-8">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand/15 text-brand">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-brand">
                  {isEn ? 'Parent Verification' : 'Xác nhận Phụ Huynh'}
                </p>
                <h2 className="text-base font-extrabold text-ink">
                  {isEn
                    ? 'Solve this quick math problem to continue'
                    : 'Giải phép tính nhỏ để mở Microsoft Store'}
                </h2>
              </div>
            </div>

            <div className="rounded-2xl border border-line bg-soft p-4 text-center">
              <div
                data-testid="parent-gate-question"
                className="text-2xl font-black tracking-wide text-ink"
              >
                {problem.question}
              </div>
            </div>

            <div>
              <label
                htmlFor="parent-gate-answer"
                className="mb-1.5 block text-xs font-semibold text-muted"
              >
                {isEn ? 'Your answer' : 'Nhập kết quả'}
              </label>
              <input
                id="parent-gate-answer"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={answerInput}
                onChange={(e) => {
                  setAnswerInput(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder={isEn ? 'Enter number...' : 'Nhập số...'}
                className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-base font-bold text-ink outline-none focus:border-brand"
              />
              {errorMsg && (
                <p role="alert" className="mt-2 text-xs font-semibold text-rose-500">
                  {errorMsg}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setStep('invite');
                  setErrorMsg(null);
                }}
                className="rounded-xl border border-line bg-soft px-4 py-2.5 text-sm font-semibold text-muted transition hover:text-ink"
              >
                {isEn ? 'Back' : 'Quay lại'}
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-white transition hover:opacity-95 disabled:opacity-60"
              >
                {isEn ? 'Confirm & Open Store' : 'Xác nhận & Mở Store'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
