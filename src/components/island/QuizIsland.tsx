'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useLocale } from '@/i18n/LocaleProvider';
import { IslandDock, IslandShell } from '@/components/island/IslandShell';
import { Waveform, useSpeechActivity } from '@/components/island/Waveform';
import { formatInt } from '@/lib/core/format';
import { CountUp } from '@/components/widgets/primitives';
import { streakLevel, WARN_SECONDS } from '@/lib/games/quiz';
import { Check, Clock, Flame, HelpCircle, Trophy, X, Zap } from 'lucide-react';

export type QuizNoticeKind = 'right' | 'wrong' | 'timeout' | 'streak' | 'fast' | 'lifeline' | 'finish';

export interface QuizNotice {
  id: number;
  kind: QuizNoticeKind;
  title: string;
  detail?: string;
  delta?: number;
}

export interface QuizIslandProps {
  timeLeft: number | null;
  limit: number;
  score: number;
  combo: number;
  index: number;
  total: number;
  notice: QuizNotice | null;
}

const SIZE = {
  collapsed: { width: 300, height: 48, radius: 999 },
  event: { width: 380, height: 72, radius: 34 },
};

const EVENT_MS: Record<QuizNoticeKind, number> = {
  right: 1300,
  wrong: 1300,
  lifeline: 1300,
  streak: 1800,
  fast: 1800,
  timeout: 1800,
  finish: 2400,
};

const VIEW: Record<
  QuizNoticeKind,
  { Icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>; tint: string }
> = {
  right: { Icon: Check, tint: '#30D158' },
  wrong: { Icon: X, tint: '#FF453A' },
  timeout: { Icon: Clock, tint: '#FF453A' },
  streak: { Icon: Flame, tint: '#FFD60A' },
  fast: { Icon: Zap, tint: '#30D158' },
  lifeline: { Icon: HelpCircle, tint: '#5AA2FF' },
  finish: { Icon: Trophy, tint: '#30D158' },
};

export const QuizIsland: React.FC<QuizIslandProps> = ({
  timeLeft,
  limit,
  score,
  combo,
  index,
  total,
  notice,
}) => {
  const { t, locale } = useLocale();
  const speech = useSpeechActivity();
  const [event, setEvent] = useState<QuizNotice | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastId = useRef<number | null>(null);

  // Sự kiện mới thay thế sự kiện đang hiện
  useEffect(() => {
    if (!notice || lastId.current === notice.id) return;
    lastId.current = notice.id;
    if (timer.current) clearTimeout(timer.current);
    setEvent(notice);
    timer.current = setTimeout(() => setEvent(null), EVENT_MS[notice.kind]);
  }, [notice]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    []
  );

  const level: 'ok' | 'warn' | 'critical' =
    timeLeft === null
      ? 'ok'
      : timeLeft <= WARN_SECONDS
      ? 'critical'
      : timeLeft <= 10
      ? 'warn'
      : 'ok';

  const mode: 'collapsed' | 'event' = event ? 'event' : 'collapsed';
  const size = SIZE[mode];
  const ev = event ? VIEW[event.kind] : null;

  const streak = streakLevel(combo);
  const flameColor =
    streak === 'blaze' ? '#FF453A' : streak === 'hot' ? '#FF9F0A' : '#FFD60A';
  const flameGlow =
    streak === 'blaze'
      ? 'drop-shadow(0 0 8px rgba(255,69,58,0.8))'
      : streak === 'hot'
      ? 'drop-shadow(0 0 6px rgba(255,159,10,0.7))'
      : 'none';

  // Tiến độ câu hỏi đáy đảo (index / total)
  const progressPct = total > 0 ? Math.max(0, Math.min(100, (index / total) * 100)) : 0;

  // Vòng tròn thời gian nhỏ
  const timePct =
    timeLeft !== null && limit > 0 ? Math.max(0, Math.min(1, timeLeft / limit)) : 0;
  const ringRadius = 7;
  const ringCircumference = 2 * Math.PI * ringRadius;

  return (
    <div className="island-slot pointer-events-none relative h-12 w-[380px] max-w-[calc(100vw-24px)] select-none">
      <IslandDock>
        <div role="region" aria-label={t('Thời gian và điểm')} className="flex h-12 w-full select-none justify-center">
          <IslandShell
            data-testid="quiz-island"
            data-state={mode}
            data-level={level}
            className={level === 'critical' && mode === 'collapsed' ? 'island-warn' : ''}
            width={size.width}
            height={size.height}
            radius={size.radius}
            aside={speech.speaking ? <Waveform beat={speech.beat} /> : undefined}
          >
          {mode === 'collapsed' && (
            <div className="flex h-full w-full items-center justify-between px-4 text-[14px] font-bold tabular-nums">
              {/* Trái: Combo & ngọn lửa (chỉ khi combo >= 2) */}
              <div className="flex min-w-[56px] items-center gap-1">
                {combo >= 2 && (
                  <span
                    data-testid="quiz-combo"
                    className="flex items-center gap-1 text-[13px] font-extrabold"
                    style={{ color: flameColor }}
                  >
                    <Flame
                      aria-hidden
                      className="h-4 w-4"
                      style={{ color: flameColor, filter: flameGlow }}
                    />
                    <span>×{combo}</span>
                  </span>
                )}
              </div>

              {/* Giữa: Đồng hồ đếm ngược của câu hiện tại (ẩn khi timeLeft === null) */}
              <div className="flex items-center justify-center">
                {timeLeft !== null && (
                  <span
                    key={level === 'critical' ? timeLeft : 'steady'}
                    data-testid="quiz-time"
                    className={`flex items-center gap-1.5 ${level === 'critical' ? 'island-tick' : ''}`}
                    style={{
                      color: level === 'ok' ? '#FFFFFF' : level === 'warn' ? '#FFB340' : '#FF6A5F',
                    }}
                  >
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 18 18"
                      className="-rotate-90"
                      aria-hidden
                    >
                      <circle
                        cx="9"
                        cy="9"
                        r={ringRadius}
                        fill="none"
                        stroke="rgba(255,255,255,0.2)"
                        strokeWidth="2.2"
                      />
                      <circle
                        cx="9"
                        cy="9"
                        r={ringRadius}
                        fill="none"
                        stroke={level === 'ok' ? '#30D158' : level === 'warn' ? '#FFB340' : '#FF453A'}
                        strokeWidth="2.2"
                        strokeDasharray={ringCircumference}
                        strokeDashoffset={ringCircumference * (1 - timePct)}
                        strokeLinecap="round"
                      />
                    </svg>
                    <span className="text-[14px] font-extrabold">{timeLeft}s</span>
                  </span>
                )}
              </div>

              {/* Phải: Điểm */}
              <div className="flex min-w-[56px] items-center justify-end gap-1.5">
                <span aria-hidden className="live-dot h-2 w-2 rounded-full bg-[#FFD60A]" />
                <span data-testid="quiz-score" className="text-[14px] font-extrabold text-white">
                  <CountUp value={score} format={(n) => formatInt(n, locale)} />
                </span>
              </div>

              {/* Thanh mảnh ở đáy đảo thể hiện tiến độ câu hỏi */}
              <span
                aria-hidden
                className="absolute bottom-0 left-0 h-[2.5px] rounded-full bg-[#5AA2FF] transition-[width] duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          )}

          {mode === 'event' && event && ev && (
            <div
              aria-live="polite"
              data-testid="quiz-island-event"
              data-kind={event.kind}
              className="island-in flex h-full items-center gap-3.5 px-4"
            >
              <span
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
                style={{ background: ev.tint, color: '#000000' }}
              >
                <ev.Icon aria-hidden className="h-6 w-6" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[16px] font-extrabold leading-tight" title={event.title}>
                  {event.title}
                </span>
                {event.detail && (
                  <span className="block truncate text-[12px] font-medium text-[#A1A1AA]" title={event.detail}>
                    {event.detail}
                  </span>
                )}
              </span>
              {event.delta !== undefined && event.delta !== 0 && (
                <span
                  data-testid="quiz-delta"
                  className="delta-pop shrink-0 rounded-full px-2.5 py-0.5 text-[15px] font-extrabold tabular-nums"
                  style={{
                    background:
                      event.delta > 0 ? 'rgb(48 209 88 / 0.2)' : 'rgb(255 69 58 / 0.2)',
                    color: event.delta > 0 ? '#30D158' : '#FF6A5F',
                  }}
                >
                  {event.delta > 0 ? '+' : '−'}
                  {formatInt(Math.abs(event.delta), locale)}
                </span>
              )}
            </div>
          )}
          </IslandShell>
        </div>
      </IslandDock>
    </div>
  );
};
