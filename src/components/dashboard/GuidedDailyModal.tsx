'use client';

import React from 'react';
import { useDialog } from '@/hooks/useDialog';
import { BookOpen, Brain, Check, Gamepad2, X } from 'lucide-react';

export interface GuidedDailyModalProps {
  /** Tên chủ đề học tiếp (nếu có) */
  topicName?: string;
  topicDone?: number;
  topicTotal?: number;
  /** Số từ sắp quên / từ khó cần ôn */
  dueCount: number;
  wordsToday: number;
  dailyGoal: number;
  /** Đã ôn SRS hôm nay */
  reviewedToday?: boolean;
  /** Đã chơi game hôm nay */
  playedToday?: boolean;
  onStudy: () => void;
  onReview: () => void;
  onPlay: () => void;
  onClose: () => void;
}

/** Lộ trình 10 phút: 3 bước tuần tự, mỗi bước 1 chạm */
export const GuidedDailyModal: React.FC<GuidedDailyModalProps> = ({
  topicName,
  topicDone = 0,
  topicTotal = 0,
  dueCount,
  wordsToday,
  dailyGoal,
  reviewedToday = false,
  playedToday = false,
  onStudy,
  onReview,
  onPlay,
  onClose,
}) => {
  const dialogRef = useDialog(onClose);
  const goal = Math.max(1, dailyGoal);
  const studyDone = wordsToday >= Math.min(5, goal);
  const reviewDone = reviewedToday || dueCount === 0;
  const steps = [
    {
      id: 'study',
      title: 'Bước 1 · Học 5 từ mới',
      sub: topicName ? `${topicName}${topicTotal > 0 ? ` · ${topicDone}/${topicTotal}` : ''}` : 'Chọn chủ đề phù hợp cho bạn',
      done: studyDone,
      Icon: BookOpen,
      onClick: onStudy,
    },
    {
      id: 'srs',
      title: 'Bước 2 · Ôn nhanh SRS',
      sub: dueCount > 0 ? `${dueCount} từ cần ôn` : 'Không có từ nào cần ôn',
      done: reviewDone,
      Icon: Brain,
      onClick: onReview,
    },
    {
      id: 'game',
      title: 'Bước 3 · Chơi 1 ván Game vui',
      sub: 'Vừa chơi vừa nhớ từ',
      done: playedToday,
      Icon: Gamepad2,
      onClick: onPlay,
    },
  ];
  const allDone = steps.every((s) => s.done);
  const pct = Math.min(100, Math.round((wordsToday / goal) * 100));

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label="Lộ trình 10 phút hôm nay"
      tabIndex={-1}
      data-testid="guided-daily-modal"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 outline-none backdrop-blur-sm sm:items-center sm:p-4"
    >
      <div className="flex max-h-[94dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[32px] bg-bg text-ink shadow-2xl sm:rounded-[32px]">
        <div className="flex items-start justify-between gap-3 px-6 pb-2 pt-6">
          <div className="min-w-0">
            <p className="widget-label">10 phút mỗi ngày</p>
            <h2 className="mt-1 text-[24px] font-extrabold leading-tight tracking-[-0.03em]">Lộ trình 10 phút hôm nay</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface transition hover:bg-soft active:scale-95">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-3 overflow-y-auto px-6 pb-6 pt-2">
          <div className="rounded-[22px] bg-surface p-4" data-testid="guided-progress">
            <div className="flex items-center justify-between text-[13px] font-bold">
              <span>Hôm nay</span>
              <span className="tabular-nums">{wordsToday}/{dailyGoal} từ</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-line/70" aria-hidden>
              <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: allDone ? 'var(--ok)' : 'var(--accent)' }} />
            </div>
          </div>

          {allDone && (
            <div data-testid="guided-sticker" className="flex items-center gap-3 rounded-[22px] bg-ok/15 p-4 text-ok">
              <span aria-hidden className="text-[32px]">🏅</span>
              <p className="text-[14px] font-extrabold">Hoàn thành lộ trình hôm nay! Giỏi quá!</p>
            </div>
          )}

          <ol className="space-y-2">
            {steps.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  data-testid={`guided-step-${s.id}`}
                  onClick={s.onClick}
                  className="flex w-full items-center gap-3 rounded-[22px] bg-surface p-4 text-left transition hover:bg-soft active:scale-[0.98]"
                >
                  <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${s.done ? 'bg-ok/15 text-ok' : 'bg-soft text-accent'}`}>
                    {s.done ? <Check aria-hidden className="h-5 w-5" /> : <s.Icon aria-hidden className="h-5 w-5" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] font-extrabold">{s.title}</span>
                    <span className="block truncate text-[12px] font-medium text-muted">{s.sub}</span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
};
