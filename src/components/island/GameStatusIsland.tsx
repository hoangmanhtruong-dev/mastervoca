'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useLocale } from '@/i18n/LocaleProvider';
import { IslandDock, IslandShell } from '@/components/island/IslandShell';
import { Waveform, useSpeechActivity } from '@/components/island/Waveform';
import { formatInt } from '@/lib/core/format';
import { CountUp } from '@/components/widgets/primitives';
import { Check, Clock, Flame, Heart, Info, Sparkles, TriangleAlert, X } from 'lucide-react';

export type IslandNoticeKind =
  | 'good'
  | 'bad'
  | 'warn'
  | 'info'
  | 'streak'
  | 'life'
  | 'finish'
  | 'timeout';

export interface IslandNotice {
  id: number;
  kind: IslandNoticeKind;
  title: string;
  detail?: string;
  /** điểm cộng (dương) / trừ (âm) hiện thành chip */
  delta?: number;
}

export type IslandLevel = 'ok' | 'warn' | 'critical';

export interface GameStatusIslandProps {
  /** Tiền tố data-testid: 'tf' → `tf-island`, `tf-island-event`, `tf-score`, `tf-delta` */
  testIdPrefix: string;
  /** aria-label của vùng (đã dịch sẵn) */
  ariaLabel: string;
  /** Ô bên trái / giữa khi thu gọn (ReactNode tuỳ trò) */
  left?: React.ReactNode;
  center?: React.ReactNode;
  /** Ô tuỳ chỉnh bên phải khi thu gọn (thay cho điểm). Khi có right thì bỏ qua score */
  right?: React.ReactNode;
  /** Điểm hiện ở bên phải (CountUp + formatInt theo locale) */
  score: number;
  /** Mức khẩn cấp: 'warn' → viền đỏ nhịp thở (.island-warn) khi thu gọn; 'critical' → thêm nhịp phồng mỗi lần `tickKey` đổi */
  level?: IslandLevel;
  tickKey?: string | number;
  /** Thanh mảnh 3px ở đáy khi thu gọn, 0..100 (tuỳ chọn) và màu của nó */
  progress?: number;
  progressColor?: string;
  /** Sự kiện: mỗi lần `id` đổi, đảo nở ra báo; sự kiện mới thay thế sự kiện đang hiện (không xếp hàng) */
  notice: IslandNotice | null;
  /** Ghi đè thời gian hiện của từng loại sự kiện (ms) */
  eventMs?: Partial<Record<IslandNoticeKind, number>>;
}

const SIZE = {
  collapsed: { width: 300, height: 48, radius: 999 },
  event: { width: 380, height: 72, radius: 34 },
};

const DEFAULT_EVENT_MS: Record<IslandNoticeKind, number> = {
  good: 1300,
  bad: 1300,
  info: 1300,
  warn: 1800,
  life: 1800,
  streak: 1800,
  finish: 2600,
  timeout: 2600,
};

const NOTICE_VIEW: Record<
  IslandNoticeKind,
  { Icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>; tint: string }
> = {
  good: { Icon: Check, tint: '#30D158' },
  bad: { Icon: X, tint: '#FF453A' },
  warn: { Icon: TriangleAlert, tint: '#FF9F0A' },
  info: { Icon: Info, tint: '#5AA2FF' },
  streak: { Icon: Flame, tint: '#FFD60A' },
  life: { Icon: Heart, tint: '#FF453A' },
  finish: { Icon: Sparkles, tint: '#30D158' },
  timeout: { Icon: Clock, tint: '#FF453A' },
};

export const GameStatusIsland: React.FC<GameStatusIslandProps> = ({
  testIdPrefix,
  ariaLabel,
  left,
  center,
  right,
  score,
  level = 'ok',
  tickKey,
  progress,
  progressColor,
  notice,
  eventMs,
}) => {
  const { locale } = useLocale();
  const speech = useSpeechActivity();
  const [event, setEvent] = useState<IslandNotice | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastId = useRef<number | null>(null);

  useEffect(() => {
    if (!notice || lastId.current === notice.id) return;
    lastId.current = notice.id;
    if (timer.current) clearTimeout(timer.current);
    setEvent(notice);
    const ms = eventMs?.[notice.kind] ?? DEFAULT_EVENT_MS[notice.kind];
    timer.current = setTimeout(() => {
      setEvent(null);
    }, ms);
  }, [notice, eventMs]);

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  const mode: 'collapsed' | 'event' = event ? 'event' : 'collapsed';
  const size = SIZE[mode];
  const ev = event ? NOTICE_VIEW[event.kind] : null;

  return (
    <div className="island-slot pointer-events-none relative h-12 w-[380px] max-w-[calc(100vw-24px)] select-none">
      <IslandDock>
        <div role="region" aria-label={ariaLabel} className="flex h-12 w-full select-none justify-center">
          <IslandShell
            data-testid={`${testIdPrefix}-island`}
            data-state={mode}
            data-level={level}
            className={level !== 'ok' && mode === 'collapsed' ? 'island-warn' : ''}
            width={size.width}
            height={size.height}
            radius={size.radius}
            aside={speech.speaking ? <Waveform beat={speech.beat} /> : undefined}
          >
          {mode === 'collapsed' && (
            <div className="flex h-full w-full items-center justify-between px-5 text-[14px] font-bold tabular-nums">
              <div className="flex items-center gap-2">{left}</div>
              <div className="flex items-center justify-center">
                {level === 'critical' ? (
                  <span key={tickKey} className="island-tick">
                    {center}
                  </span>
                ) : (
                  center
                )}
              </div>
              <div className="flex items-center justify-end gap-1.5">
                {right !== undefined ? (
                  <span data-testid={`${testIdPrefix}-right`}>{right}</span>
                ) : (
                  <>
                    <span aria-hidden className="live-dot h-2 w-2 rounded-full bg-[#FFD60A]" />
                    <span data-testid={`${testIdPrefix}-score`}>
                      <CountUp value={score} format={(n) => formatInt(n, locale)} />
                    </span>
                  </>
                )}
              </div>
              {progress !== undefined && (
                <span
                  aria-hidden
                  className="absolute bottom-0 left-0 h-[3px] rounded-full transition-[width] duration-300"
                  style={{
                    width: `${Math.max(0, Math.min(100, progress))}%`,
                    background: progressColor ?? '#5AA2FF',
                  }}
                />
              )}
            </div>
          )}

          {mode === 'event' && event && ev && (
            <div
              aria-live="polite"
              data-testid={`${testIdPrefix}-island-event`}
              data-kind={event.kind}
              className="island-in flex h-full items-center gap-4 px-5"
            >
              <span
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
                style={{ background: ev.tint, color: '#000000' }}
              >
                <ev.Icon aria-hidden className="h-6 w-6" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[17px] font-extrabold leading-tight" title={event.title}>
                  {event.title}
                </span>
                {event.detail && (
                  <span className="block truncate text-[13px] font-medium text-[#A1A1AA]" title={event.detail}>
                    {event.detail}
                  </span>
                )}
              </span>
              {event.delta !== undefined && event.delta !== 0 && (
                <span
                  data-testid={`${testIdPrefix}-delta`}
                  className="delta-pop shrink-0 rounded-full px-3 py-1 text-[17px] font-extrabold tabular-nums"
                  style={{
                    background:
                      event.delta > 0 ? 'rgb(48 209 88 / 0.2)' : 'rgb(255 69 58 / 0.2)',
                    color: event.delta > 0 ? '#30D158' : '#FF6A5F',
                  }}
                >
                  {event.delta > 0 ? '+' : '\u2212'}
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

/* ===== Các ô dựng sẵn (pre-built slots) ===== */

const TIMER_COLOR: Record<IslandLevel, string> = {
  ok: '#30D158',
  warn: '#FF9F0A',
  critical: '#FF453A',
};

export interface IslandTimerProps {
  seconds: number;
  limit?: number;
  level?: IslandLevel;
  label?: string;
}

export const IslandTimer: React.FC<IslandTimerProps> = ({
  seconds,
  limit,
  level = 'ok',
  label,
}) => {
  const color = TIMER_COLOR[level];
  const ringRadius = 7;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const timePct = limit && limit > 0 ? Math.max(0, Math.min(1, seconds / limit)) : 1;

  return (
    <span
      data-testid="island-timer"
      aria-label={label}
      className="flex items-center gap-1.5 tabular-nums text-[14px] font-extrabold"
      style={{ color }}
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 18 18"
        className="-rotate-90 shrink-0"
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
          stroke={color}
          strokeWidth="2.2"
          strokeDasharray={ringCircumference}
          strokeDashoffset={ringCircumference * (1 - timePct)}
          strokeLinecap="round"
        />
      </svg>
      <span>{seconds}s</span>
    </span>
  );
};

export interface IslandLivesProps {
  lives: number;
  max: number;
}

export const IslandLives: React.FC<IslandLivesProps> = ({ lives, max }) => {
  const clampedLives = Math.max(0, Math.min(max, lives));
  return (
    <div
      data-testid="island-lives"
      aria-label={`${lives}/${max}`}
      className="flex items-center gap-1"
    >
      {Array.from({ length: max }, (_, i) => {
        const alive = i < clampedLives;
        const isLastAlive = alive && clampedLives === 1;
        return (
          <Heart
            key={i}
            aria-hidden
            data-alive={alive ? 'true' : 'false'}
            className={`h-3.5 w-3.5 shrink-0 ${isLastAlive ? 'animate-pulse' : ''}`}
            style={{
              color: alive ? '#FB7185' : 'rgba(255, 255, 255, 0.3)',
              fill: alive ? '#FB7185' : 'transparent',
            }}
          />
        );
      })}
    </div>
  );
};

export interface IslandStreakProps {
  combo: number;
  level?: 'none' | 'warm' | 'hot' | 'blaze';
}

const STREAK_CONFIG: Record<'none' | 'warm' | 'hot' | 'blaze', { color: string; glow: string }> = {
  none: { color: '#FF9F0A', glow: 'none' },
  warm: { color: '#FF9F0A', glow: 'drop-shadow(0 0 4px rgba(255, 159, 10, 0.5))' },
  hot: { color: '#FF6A00', glow: 'drop-shadow(0 0 7px rgba(255, 106, 0, 0.75))' },
  blaze: { color: '#FFD60A', glow: 'drop-shadow(0 0 10px rgba(255, 214, 10, 0.9))' },
};

export const IslandStreak: React.FC<IslandStreakProps> = ({ combo, level }) => {
  if (combo < 2) return null;
  const lvl = level ?? (combo >= 8 ? 'blaze' : combo >= 5 ? 'hot' : 'warm');
  const conf = STREAK_CONFIG[lvl] ?? STREAK_CONFIG.warm;

  return (
    <span
      data-testid="island-streak"
      className="flex items-center gap-1 text-[13px] font-extrabold tabular-nums"
      style={{ color: conf.color }}
    >
      <Flame
        aria-hidden
        className="h-4 w-4 shrink-0"
        style={{ color: conf.color, filter: conf.glow }}
      />
      <span>×{combo}</span>
    </span>
  );
};

export interface IslandChipProps {
  icon?: React.ReactNode;
  children: React.ReactNode;
  tint?: string;
  className?: string;
}

export const IslandChip: React.FC<IslandChipProps> = ({
  icon,
  children,
  tint,
  className = '',
}) => {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[13px] font-bold ${className}`}
      style={tint ? { color: tint } : undefined}
    >
      {icon}
      <span>{children}</span>
    </span>
  );
};
