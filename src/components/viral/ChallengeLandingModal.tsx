'use client';

import React, { useState } from 'react';
import { Compass, Sparkles, Swords, X } from 'lucide-react';
import { useDialog } from '@/hooks/useDialog';
import {
  CHALLENGE_GAME_META,
  sanitizeChallengerName,
  type ChallengePayloadV1,
} from '@/lib/viral/challengeLink';

export interface ChallengeLandingModalProps {
  challenge: ChallengePayloadV1;
  /** Biệt danh gợi ý ban đầu cho người nhận thách đấu */
  defaultNickname?: string;
  /** Gọi khi người dùng bấm "⚔️ Bấm thách đấu ngay!" */
  onAccept: (nickname: string, challenge: ChallengePayloadV1) => void;
  /** Gọi khi người dùng bấm "Khám phá MasterVoca" */
  onExplore: () => void;
  /** Gọi khi nhấn đóng hoặc phím Esc (mặc định rơi về `onExplore`) */
  onClose?: () => void;
}

const AGE_GROUP_LABELS: Record<0 | 1 | 2, string> = {
  0: 'Bé 0–6 tuổi',
  1: 'Lớp 1–2',
  2: 'Lớp 3–5',
};

/**
 * Màn hình nhận lời thách đấu không cần đăng nhập, thân thiện cho trẻ em & phụ huynh.
 */
export const ChallengeLandingModal: React.FC<ChallengeLandingModalProps> = ({
  challenge,
  defaultNickname = 'Bé của bạn',
  onAccept,
  onExplore,
  onClose,
}) => {
  const handleDismiss = onClose ?? onExplore;
  const dialogRef = useDialog(handleDismiss);
  const [nickname, setNickname] = useState<string>(() => defaultNickname);

  const gameMeta = CHALLENGE_GAME_META[challenge.g];
  const scoreFormatted = challenge.s.toLocaleString('en-US');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const safeName = sanitizeChallengerName(nickname || 'Bé của bạn');
    onAccept(safeName, challenge);
  };

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={`Lời thách đấu từ ${challenge.n}`}
      tabIndex={-1}
      data-testid="challenge-landing-modal"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm outline-none sm:items-center sm:p-4"
    >
      <div className="relative flex max-h-[94vh] w-full max-w-md flex-col overflow-hidden rounded-t-[36px] bg-bg text-ink shadow-2xl sm:rounded-[36px]">
        {/* Thanh tiêu đề nhỏ + nút đóng */}
        <div className="flex items-center justify-between gap-2 px-6 pt-6">
          <span
            data-testid="challenge-game-badge"
            className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-extrabold text-white shadow-sm"
            style={{ backgroundColor: gameMeta.accent }}
          >
            <span aria-hidden>{gameMeta.emoji}</span>
            <span>{gameMeta.name}</span>
          </span>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Đóng"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface transition hover:bg-soft active:scale-95"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 overflow-y-auto px-6 pb-7 pt-4">
          {/* Thẻ thông tin người thách đấu */}
          <div className="rounded-[28px] bg-surface p-5 text-center shadow-inner">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-[24px] bg-bg text-[48px] shadow-md">
              <span data-testid="challenger-avatar" role="img" aria-label="Avatar người thách đấu">
                {challenge.a}
              </span>
            </div>

            <p className="mt-3 text-[13px] font-bold uppercase tracking-wider text-muted">
              Lời thách đấu từ bạn
            </p>
            <h2
              data-testid="challenger-name"
              className="mt-0.5 text-[24px] font-extrabold leading-tight tracking-[-0.02em]"
            >
              {challenge.n}
            </h2>

            <div className="mt-3 inline-flex items-baseline gap-2 rounded-2xl bg-bg px-5 py-2.5 shadow-sm">
              <span
                data-testid="challenger-score"
                className="text-[36px] font-black leading-none tracking-[-0.03em]"
                style={{ color: gameMeta.accent }}
              >
                {scoreFormatted}
              </span>
              <span data-testid="challenger-metric" className="text-[15px] font-bold text-muted">
                {challenge.m}
              </span>
            </div>

            <div className="mt-2.5 flex items-center justify-center gap-2 text-[12px] font-semibold text-muted">
              <Sparkles aria-hidden className="h-3.5 w-3.5 text-amber-500" />
              <span>{AGE_GROUP_LABELS[challenge.ag]}</span>
              <span>•</span>
              <span>Miễn phí 100%, không cần đăng nhập</span>
            </div>

            {challenge.eg && (
              <pre
                data-testid="challenger-wordle-grid"
                aria-label="Lưới kết quả Wordle"
                className="mx-auto mt-4 inline-block rounded-2xl bg-bg px-4 py-2.5 font-mono text-[18px] leading-snug tracking-widest shadow-sm"
              >
                {challenge.eg}
              </pre>
            )}
          </div>

          {/* Ô nhập biệt danh tuỳ chọn */}
          <label className="block">
            <span className="text-[13px] font-bold text-muted">Biệt danh của bé (tuỳ chọn)</span>
            <input
              type="text"
              data-testid="challenge-nickname-input"
              value={nickname}
              maxLength={16}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="Bé của bạn"
              className="mt-1.5 h-12 w-full rounded-[16px] bg-surface px-4 text-[16px] font-bold outline-none focus:ring-2 focus:ring-[#2B5CFF]"
            />
          </label>

          {/* CTA chính to rõ + nút khám phá */}
          <div className="space-y-2.5">
            <button
              type="submit"
              data-testid="challenge-accept-btn"
              className="flex h-14 w-full items-center justify-center gap-2 rounded-full bg-[#2B5CFF] px-6 text-[17px] font-extrabold text-white shadow-[0_12px_28px_-8px_rgba(43,92,255,0.75)] transition hover:brightness-110 active:scale-[0.98]"
            >
              <Swords aria-hidden className="h-5 w-5" />
              <span>⚔️ Bấm thách đấu ngay!</span>
            </button>

            <button
              type="button"
              data-testid="challenge-explore-btn"
              onClick={onExplore}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-surface px-5 text-[14px] font-bold text-muted transition hover:bg-soft hover:text-ink active:scale-[0.98]"
            >
              <Compass aria-hidden className="h-4 w-4" />
              <span>Khám phá MasterVoca</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
