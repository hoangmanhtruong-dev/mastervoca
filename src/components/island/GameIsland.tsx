'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useLocale } from '@/i18n/LocaleProvider';
import { IslandDock, IslandShell } from '@/components/island/IslandShell';
import { Waveform, useSpeechActivity } from '@/components/island/Waveform';
import { formatInt } from '@/lib/core/format';
import { CountUp } from '@/components/widgets/primitives';
import { CRITICAL_AT, WARN_AT } from '@/lib/games/flipMatch';
import { Check, Clock, Sparkles, Timer, TriangleAlert, X } from 'lucide-react';

export type GameNoticeKind = 'match' | 'miss' | 'warn' | 'timeout' | 'clear';

/** Một sự kiện của ván chơi: mỗi lần `id` đổi, đảo nở ra báo sự kiện rồi thu về */
export interface GameNotice {
  id: number;
  kind: GameNoticeKind;
  title: string;
  detail?: string;
  /** Điểm cộng (dương) hoặc trừ (âm) kèm theo, hiện ở bên phải */
  delta?: number;
}

interface GameIslandProps {
  /** Giây còn lại */
  timeLeft: number;
  /** Tổng thời gian của ván (giây), để vẽ thanh thời gian */
  limit: number;
  score: number;
  notice: GameNotice | null;
}

const SIZE = {
  collapsed: { width: 268, height: 48, radius: 999 },
  event: { width: 380, height: 72, radius: 34 },
};

const EVENT_MS: Record<GameNoticeKind, number> = { match: 1300, miss: 1200, warn: 1900, timeout: 2600, clear: 2600 };

const VIEW: Record<GameNoticeKind, { Icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>; tint: string }> = {
  match: { Icon: Check, tint: '#30D158' },
  miss: { Icon: X, tint: '#FF453A' },
  warn: { Icon: TriangleAlert, tint: '#FF9F0A' },
  timeout: { Icon: Clock, tint: '#FF453A' },
  clear: { Icon: Sparkles, tint: '#30D158' },
};

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/**
 * Dynamic Island của trò chơi: viên thuốc đen giữa đỉnh màn hình, thu gọn hiện đồng hồ đếm ngược + điểm,
 * nở ra báo từng sự kiện (ghép đúng, ghép nhầm, sắp hết giờ, hết giờ, hoàn thành). Không có nút nào bên trong.
 */
export const GameIsland: React.FC<GameIslandProps> = ({ timeLeft, limit, score, notice }) => {
  const { t, locale } = useLocale();
  const speech = useSpeechActivity();
  const [event, setEvent] = useState<GameNotice | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastId = useRef<number | null>(null);

  // Sự kiện mới thay thế sự kiện đang hiện (ván chơi nhanh: không xếp hàng)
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

  const level: 'ok' | 'warn' | 'critical' = timeLeft <= CRITICAL_AT ? 'critical' : timeLeft <= WARN_AT ? 'warn' : 'ok';
  const mode: 'collapsed' | 'event' = event ? 'event' : 'collapsed';
  const size = SIZE[mode];
  const pct = limit > 0 ? Math.max(0, Math.min(100, (timeLeft / limit) * 100)) : 0;
  const barColor = level === 'ok' ? '#30D158' : level === 'warn' ? '#FF9F0A' : '#FF453A';
  const ev = event ? VIEW[event.kind] : null;

  return (
    <div className="island-slot pointer-events-none relative h-12 w-[380px] max-w-[calc(100vw-24px)] select-none">
      <IslandDock>
        <div role="region" aria-label={t('Thời gian và điểm')} className="flex h-12 w-full select-none justify-center">
          <IslandShell
            data-testid="game-island"
            data-state={mode}
            data-level={level}
            className={level !== 'ok' && mode === 'collapsed' ? 'island-warn' : ''}
            width={size.width}
            height={size.height}
            radius={size.radius}
            aside={speech.speaking ? <Waveform beat={speech.beat} /> : undefined}
          >
          {mode === 'collapsed' && (
            <div className="flex h-full w-full items-center justify-between px-5 text-[15px] font-bold tabular-nums" aria-label={t('Còn {n} giây, {s} điểm', { n: timeLeft, s: score })}>
              <span key={level === 'critical' ? timeLeft : 'steady'} data-testid="game-time" className={`flex items-center gap-1.5 ${level === 'critical' ? 'island-tick' : ''}`} style={{ color: level === 'ok' ? '#fff' : level === 'warn' ? '#FFB340' : '#FF6A5F' }}>
                <Timer aria-hidden className="h-[18px] w-[18px]" />
                {mmss(timeLeft)}
              </span>
              <span className="flex items-center gap-2">
                <span aria-hidden className="live-dot h-2 w-2 rounded-full bg-[#FFD60A]" />
                <span data-testid="game-score">
                  <CountUp value={score} format={(n) => formatInt(n, locale)} />
                </span>
              </span>
              <span aria-hidden className="absolute bottom-0 left-0 h-[3px] rounded-full transition-[width] duration-1000 ease-linear" style={{ width: `${pct}%`, background: barColor }} />
            </div>
          )}

          {mode === 'event' && event && ev && (
            <div role="status" aria-live="polite" data-testid="game-island-event" data-kind={event.kind} className="island-in flex h-full items-center gap-4 px-5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full" style={{ background: ev.tint, color: '#000' }}>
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
                <span data-testid="game-delta" className="delta-pop shrink-0 rounded-full px-3 py-1 text-[17px] font-extrabold tabular-nums" style={{ background: event.delta > 0 ? 'rgb(48 209 88 / 0.2)' : 'rgb(255 69 58 / 0.2)', color: event.delta > 0 ? '#30D158' : '#FF6A5F' }}>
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
