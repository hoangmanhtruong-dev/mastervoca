'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { UserStats } from '@/types/vocab';
import { DAILY_BONUS_XP } from '@/services/storageService';
import { useLocale } from '@/i18n/LocaleProvider';
import { detectIslandEvents, type IslandEvent } from '@/lib/islandEvents';
import { Bar } from '@/components/widgets/primitives';
import { memorySnapshot } from '@/lib/memory';
import { todayLocal } from '@/lib/reportDate';
import { BookMarked, Brain, Flame, Sparkles, Trophy } from 'lucide-react';

interface DynamicIslandProps {
  stats: UserStats;
  /** Tăng mỗi khi dữ liệu được nạp lại (khởi động, khôi phục, đồng bộ): lúc đó không báo sự kiện */
  epoch: number;
  onContinue: () => void;
  /** Trang kết quả: hiện "+N XP" của ván vừa xong ở bên phải thay cho tiến độ mục tiêu ngày */
  xpGain?: number;
  /** Thông báo tuỳ chỉnh: mỗi lần `id` đổi, đảo nở ra hiện thông báo này 2-3 giây */
  notice?: { id: number; title: string; detail?: string } | null;
  /** Có hàm này thì đảo tự nở ra mỗi khi mở app nếu có từ sắp quên; bấm vào để ôn cứu */
  onRescue?: () => void;
}

const EVENT_MS = 2800;
const SIZE = {
  collapsed: { width: 236, height: 48, radius: 999 },
  panel: { width: 380, height: 176, radius: 34 },
  event: { width: 380, height: 96, radius: 34 },
};

/**
 * Viên thuốc đen dính giữa đỉnh trang: thu gọn hiện chuỗi ngày + tiến độ hôm nay, bấm để nở ra,
 * đồng thời là nơi báo sự kiện (hoàn thành mục tiêu, lên cấp, thêm từ vào Sổ tay) thay cho toast.
 * Luôn nằm trong khung cao 48px nên khi nở không đẩy bố cục.
 */
export const DynamicIsland: React.FC<DynamicIslandProps> = ({ stats, epoch, onContinue, xpGain, notice, onRescue }) => {
  const { t } = useLocale();
  const [open, setOpen] = useState(false);
  const [event, setEvent] = useState<IslandEvent | null>(null);
  const queue = useRef<IslandEvent[]>([]);
  const busy = useRef(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const prevStats = useRef(stats);
  const prevEpoch = useRef(epoch);

  const later = useCallback((fn: () => void, ms: number) => {
    timers.current.push(setTimeout(fn, ms));
  }, []);

  // Hiện sự kiện kế tiếp trong hàng đợi (hàm tự gọi lại nên giữ trong ref)
  const showNextRef = useRef<() => void>(() => {});
  useEffect(() => {
    showNextRef.current = () => {
      const ev = queue.current.shift();
      if (!ev) {
        busy.current = false;
        setEvent(null);
        return;
      }
      busy.current = true;
      setEvent(ev);
      later(() => {
        setEvent(null);
        later(() => showNextRef.current(), 350);
      }, EVENT_MS);
    };
  }, [later]);

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach(clearTimeout);
  }, []);

  // Phát hiện sự kiện từ thay đổi của thống kê (không báo khi dữ liệu vừa được nạp lại)
  useEffect(() => {
    if (prevEpoch.current !== epoch) {
      prevEpoch.current = epoch;
      prevStats.current = stats;
      return;
    }
    const events = detectIslandEvents(prevStats.current, stats);
    prevStats.current = stats;
    if (events.length === 0) return;
    queue.current.push(...events);
    if (!busy.current) later(() => showNextRef.current(), 0);
  }, [stats, epoch, later]);

  // B6: mở app (dữ liệu vừa nạp xong) mà có từ sắp quên thì đảo tự nở ra báo, mỗi ngày tối đa một lần
  const alerted = useRef(false);
  useEffect(() => {
    if (!onRescue || epoch === 0 || alerted.current) return;
    alerted.current = true;
    const today = todayLocal();
    const key = 'mastervoca_fading_alert';
    try {
      if (sessionStorage.getItem(key) === today) return;
    } catch {
      // bỏ qua
    }
    const n = memorySnapshot(stats.srs, today).fading;
    if (n < 1) return;
    try {
      sessionStorage.setItem(key, today);
    } catch {
      // bỏ qua
    }
    queue.current.push({ kind: 'fading', n });
    if (!busy.current) later(() => showNextRef.current(), 600);
  }, [epoch, onRescue, stats.srs, later]);

  // Thông báo tuỳ chỉnh từ màn hình khác
  const lastNotice = useRef<number | null>(null);
  useEffect(() => {
    if (!notice || lastNotice.current === notice.id) return;
    lastNotice.current = notice.id;
    queue.current.push({ kind: 'custom', title: notice.title, detail: notice.detail });
    if (!busy.current) later(() => showNextRef.current(), 0);
  }, [notice, later]);

  useEffect(() => {
    if (!open && !event) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        queue.current = [];
        setEvent(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, event]);

  const kills = stats.daily?.kills ?? 0;
  const goal = stats.daily?.goal ?? 20;
  const left = Math.max(0, goal - kills);
  const claimed = !!stats.daily?.claimed;
  const mode: 'collapsed' | 'panel' | 'event' = event ? 'event' : open ? 'panel' : 'collapsed';
  const size = SIZE[mode];

  const eventView = (ev: IslandEvent) => {
    if (ev.kind === 'goal') return { Icon: Sparkles, tint: '#30D158', title: t('Hoàn thành mục tiêu hôm nay!'), detail: t('+{xp} XP thưởng', { xp: DAILY_BONUS_XP }) };
    if (ev.kind === 'custom') return { Icon: Sparkles, tint: '#30D158', title: ev.title, detail: ev.detail ?? '' };
    if (ev.kind === 'fading') return { Icon: Brain, tint: '#FF9F0A', title: t('{n} từ sắp quên', { n: ev.n }), detail: t('Bấm để ôn cứu 3 phút') };
    if (ev.kind === 'levelup') return { Icon: Trophy, tint: '#5AA2FF', title: t('Lên cấp {level}!', { level: ev.level }), detail: ev.title };
    return { Icon: BookMarked, tint: '#FF453A', title: ev.added === 1 ? t('Đã thêm 1 từ vào Sổ tay') : t('Đã thêm {n} từ vào Sổ tay', { n: ev.added }), detail: t('Ôn lại ở trang Sổ tay') };
  };

  return (
    <div role="region" aria-label={t('Tiến độ hôm nay')} className="pointer-events-none relative h-12 w-full">
      <div className="pointer-events-auto absolute left-1/2 top-0 -translate-x-1/2">
        <div data-testid="island" data-state={mode} className="island" style={{ width: size.width, height: size.height, borderRadius: size.radius, maxWidth: 'calc(100vw - 24px)' }}>
          {mode === 'collapsed' && (
            <button
              type="button"
              aria-expanded={false}
              aria-label={t('Hôm nay: chuỗi {streak} ngày, đã hạ {kills}/{goal} từ', { streak: stats.streak, kills, goal })}
              onClick={() => setOpen(true)}
              className="flex h-full w-full items-center justify-between px-5 text-[15px] font-bold tabular-nums"
            >
              <span className="flex items-center gap-1.5">
                <Flame aria-hidden className="flame h-[18px] w-[18px] fill-[#FF9F0A] text-[#FFD60A]" />
                {stats.streak}
              </span>
              <span className="flex items-center gap-2">
                <span aria-hidden className="live-dot h-2 w-2 rounded-full bg-[#30D158]" />
                {xpGain !== undefined ? `+${xpGain} XP` : `${kills}/${goal}`}
              </span>
            </button>
          )}

          {mode === 'panel' && (
            <div className="island-in flex h-full flex-col px-5 pb-4 pt-3">
              <button type="button" aria-expanded onClick={() => setOpen(false)} className="flex items-center justify-between text-[13px] font-semibold uppercase tracking-[0.1em] text-[#A1A1AA]">
                <span>{t('Hôm nay')}</span>
                <span className="flex items-center gap-1.5 normal-case tracking-normal text-white">
                  <Flame aria-hidden className="h-4 w-4 fill-[#FF9F0A] text-[#FFD60A]" />
                  {t('Chuỗi {n} ngày', { n: stats.streak })}
                </span>
              </button>
              <p className="mt-1 text-[22px] font-extrabold leading-tight tracking-tight">{left > 0 ? t('Còn {n} từ nữa', { n: left }) : t('Đã đủ mục tiêu hôm nay')}</p>
              <Bar pct={goal > 0 ? (kills / goal) * 100 : 0} color="#30D158" track="rgb(255 255 255 / 0.16)" className="mt-2" label={t('Mục tiêu hôm nay')} />
              <div className="mt-auto flex items-center justify-between gap-3">
                <span className="text-[13px] font-medium text-[#D4D4D8]">{claimed ? t('Đã nhận +{xp} XP', { xp: DAILY_BONUS_XP }) : t('+{xp} XP thưởng', { xp: DAILY_BONUS_XP })}</span>
                {left > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onContinue();
                    }}
                    className="h-9 rounded-full bg-white px-4 text-[13px] font-bold text-black transition active:scale-95"
                  >
                    {t('Học nốt ngay')}
                  </button>
                )}
              </div>
            </div>
          )}

          {mode === 'event' && event && (
            <div
              role={event.kind === 'fading' ? 'button' : 'status'}
              tabIndex={event.kind === 'fading' ? 0 : undefined}
              aria-live="polite"
              data-testid={event.kind === 'fading' ? 'island-fading' : undefined}
              onClick={event.kind === 'fading' ? () => { queue.current = []; setEvent(null); onRescue?.(); } : undefined}
              onKeyDown={event.kind === 'fading' ? (e) => { if (e.key === 'Enter' || e.key === ' ') { queue.current = []; setEvent(null); onRescue?.(); } } : undefined}
              className={`island-in flex h-full items-center gap-4 px-5 ${event.kind === 'fading' ? 'cursor-pointer' : ''}`}
            >
              {(() => {
                const v = eventView(event);
                return (
                  <>
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full" style={{ background: v.tint, color: '#000' }}>
                      <v.Icon aria-hidden className="h-6 w-6" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-[17px] font-extrabold leading-tight" title={v.title}>
                        {v.title}
                      </span>
                      <span className="block truncate text-[13px] font-medium text-[#A1A1AA]" title={v.detail}>
                        {v.detail}
                      </span>
                    </span>
                  </>
                );
              })()}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
