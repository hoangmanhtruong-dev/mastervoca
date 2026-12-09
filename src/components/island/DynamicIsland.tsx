'use client';

import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { UserStats, VocabWord } from '@/types/vocab';
import { DAILY_BONUS_XP } from '@/services/storageService';
import { soundService } from '@/services/soundService';
import { useLocale } from '@/i18n/LocaleProvider';
import { detectIslandEvents, type IslandEvent } from '@/lib/core/islandEvents';
import { memorySnapshot } from '@/lib/learning/memory';
import { todayLocal } from '@/lib/dashboard/reportDate';
import { formatClock, idlePomodoro, pomodoroStore, remainingMs, setPomodoro, settlePomodoro } from '@/lib/core/pomodoro';
import { IslandDock, IslandShell } from '@/components/island/IslandShell';
import { resolveIslandMode, type IslandMode } from '@/components/island/islandMachine';
import { useIslandGestures } from '@/components/island/useIslandGestures';
import { Waveform, useSpeechActivity } from '@/components/island/Waveform';
import { CalendarPanel, ControlCenter, PomodoroPanel, TodayPanel, WordPanel, formatDay, formatTime, useIslandPrefs, type IslandControls } from '@/components/island/panels';
import { BookMarked, BookOpen, Brain, CalendarDays, Coffee, Flame, Gauge, LayoutGrid, RotateCcw, SlidersHorizontal, Sparkles, Square, Timer, Trophy } from 'lucide-react';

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
  /** Kho từ cho trang "Từ trong ngày" (không truyền thì ẩn trang đó) */
  words?: VocabWord[];
  /** Lối tắt trong trung tâm điều khiển */
  controls?: IslandControls;
  /** Cho hiện chữ đang được đọc. Mặc định tắt: ở màn nghe, hiện chữ là lộ đáp án */
  revealSpeech?: boolean;
}

const EVENT_MS = 2800;
const SWIPE_PX = 50;
const SERVER_POMODORO = idlePomodoro();
const serverPomodoro = () => SERVER_POMODORO;
const SIZE: Record<IslandMode, { width: number; height: number; radius: number }> = {
  collapsed: { width: 280, height: 34, radius: 18 },
  live: { width: 340, height: 36, radius: 18 },
  peek: { width: 340, height: 60, radius: 24 },
  panel: { width: 500, height: 244, radius: 32 },
  control: { width: 500, height: 244, radius: 32 },
  event: { width: 400, height: 80, radius: 30 },
};
/** Chiều cao thêm cho dải nhỏ (thông báo khi đang ghim, hoặc giọng đọc) */
const STRIP_H = 44;

type PageId = 'today' | 'calendar' | 'pomodoro' | 'word';
type ViewEvent = IslandEvent | { kind: 'pomodoro'; finished: 'work' | 'break' };

/** Giờ hiện tại, cập nhật theo nhịp `ms` */
function useNow(ms: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

/**
 * Tai thỏ dính mép trên màn hình: lúc nghỉ hiện giờ, chuỗi ngày và tiến độ hôm nay. Rê chuột lại gần thì hé ra,
 * bấm một lần mở bảng nhiều trang, bấm hai lần mở trung tâm điều khiển. Đây cũng là nơi báo sự kiện thay cho toast.
 */
export const DynamicIsland: React.FC<DynamicIslandProps> = ({ stats, epoch, onContinue, xpGain, notice, onRescue, words, controls, revealSpeech = false }) => {
  const { t, locale } = useLocale();
  const shellRef = useRef<HTMLDivElement>(null);
  const prefs = useIslandPrefs();
  const { state, send, onClickCapture } = useIslandGestures(shellRef, prefs.hover);
  const [page, setPage] = useState<PageId>('today');
  const speech = useSpeechActivity();
  const [heard, setHeard] = useState('');
  if (speech.speaking && speech.text !== heard) setHeard(speech.text);
  const pomodoro = useSyncExternalStore(pomodoroStore.subscribe, pomodoroStore.get, serverPomodoro);
  const timing = pomodoro.status !== 'idle';
  const now = useNow(pomodoro.status === 'running' ? 500 : 5000);

  const [event, setEvent] = useState<ViewEvent | null>(null);
  const queue = useRef<ViewEvent[]>([]);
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

  // Pomodoro hết giờ (kể cả hết trong lúc đảo không có trên màn hình)
  useEffect(() => {
    const check = () => {
      const { state: next, finished } = settlePomodoro(pomodoroStore.get(), Date.now());
      if (!finished) return;
      setPomodoro(next);
      queue.current.push({ kind: 'pomodoro', finished });
      if (!busy.current) later(() => showNextRef.current(), 0);
    };
    check();
    const id = setInterval(check, 500);
    return () => clearInterval(id);
  }, [later]);

  const dismissEvents = useCallback(() => {
    queue.current = [];
    setEvent(null);
  }, []);

  const pages: { id: PageId; label: string; Icon: typeof Flame }[] = [
    { id: 'today', label: t('Hôm nay'), Icon: LayoutGrid },
    { id: 'calendar', label: t('Lịch'), Icon: CalendarDays },
    { id: 'pomodoro', label: 'Pomodoro', Icon: Timer },
    ...(words ? [{ id: 'word' as const, label: t('Từ trong ngày'), Icon: BookOpen }] : []),
  ];
  const pageIndex = Math.max(0, pages.findIndex((p) => p.id === page));
  const currentPage = pages[pageIndex];
  const turn = (step: number) => setPage(pages[(pageIndex + step + pages.length) % pages.length].id);
  const turnRef = useRef(turn);
  useEffect(() => {
    turnRef.current = turn;
  });

  const expanded = state.view !== 'rest';
  useEffect(() => {
    if (!expanded && !event) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        send('close');
        dismissEvents();
        return;
      }
      if (state.view !== 'panel' || !state.pinned || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
      // Chỉ lật trang khi focus nằm trong đảo (hoặc chưa ở đâu cả), để không cướp phím mũi tên của trang
      const el = document.activeElement;
      if (el && el !== document.body && !shellRef.current?.contains(el)) return;
      e.preventDefault();
      turnRef.current(e.key === 'ArrowRight' ? 1 : -1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [expanded, event, state.view, state.pinned, send, dismissEvents]);

  // Lăn ngang (hoặc Shift + lăn) và vuốt trên màn cảm ứng để đổi trang
  const wheelAt = useRef(0);
  const onWheel = (e: React.WheelEvent) => {
    const dx = e.shiftKey && e.deltaX === 0 ? e.deltaY : e.deltaX;
    if (state.view !== 'panel' || Math.abs(dx) < 20 || Date.now() - wheelAt.current < 400) return;
    wheelAt.current = Date.now();
    turn(dx > 0 ? 1 : -1);
  };
  const swipeFrom = useRef<number | null>(null);
  const onPointerUp = (e: React.PointerEvent) => {
    const from = swipeFrom.current;
    swipeFrom.current = null;
    if (from === null || state.view !== 'panel') return;
    const dx = e.clientX - from;
    if (Math.abs(dx) >= SWIPE_PX) turn(dx < 0 ? 1 : -1);
  };

  const kills = stats.daily?.kills ?? 0;
  const goal = stats.daily?.goal ?? 20;
  const date = new Date(now);
  const mode = resolveIslandMode(state, !!event, speech.speaking || timing);
  const open = mode === 'panel' || mode === 'control';
  const eventStrip = open && event ? event : null;
  const speechStrip = open && !eventStrip && (speech.speaking || (revealSpeech && heard !== ''));
  const size = SIZE[mode];
  const height = size.height + (eventStrip || speechStrip ? STRIP_H : 0);

  const eventView = (ev: ViewEvent) => {
    if (ev.kind === 'goal') return { Icon: Sparkles, tint: '#30D158', title: t('Hoàn thành mục tiêu hôm nay!'), detail: t('+{xp} XP thưởng', { xp: DAILY_BONUS_XP }) };
    if (ev.kind === 'custom') return { Icon: Sparkles, tint: '#30D158', title: ev.title, detail: ev.detail ?? '' };
    if (ev.kind === 'pomodoro')
      return ev.finished === 'work'
        ? { Icon: Coffee, tint: '#30D158', title: t('Hết phiên tập trung'), detail: t('Đến giờ nghỉ ngơi') }
        : { Icon: Timer, tint: '#FF9F0A', title: t('Hết giờ nghỉ'), detail: t('Sẵn sàng cho phiên tiếp theo') };
    if (ev.kind === 'fading') return { Icon: Brain, tint: '#FF9F0A', title: t('{n} từ sắp quên', { n: ev.n }), detail: t('Bấm để ôn cứu 3 phút') };
    if (ev.kind === 'levelup') return { Icon: Trophy, tint: '#5AA2FF', title: t('Lên cấp {level}!', { level: ev.level }), detail: ev.title };
    return { Icon: BookMarked, tint: '#FF453A', title: ev.added === 1 ? t('Đã thêm 1 từ vào Sổ tay') : t('Đã thêm {n} từ vào Sổ tay', { n: ev.added }), detail: t('Ôn lại ở trang Sổ tay') };
  };

  const rescueNow = () => {
    dismissEvents();
    send('close');
    onRescue?.();
  };

  /** Thẻ sự kiện: chiếm cả đảo, hoặc là dải nhỏ ở đáy khi đảo đang được ghim */
  const eventCard = (ev: ViewEvent, compact: boolean) => {
    const v = eventView(ev);
    const rescue = ev.kind === 'fading';
    return (
      <div
        role={rescue ? 'button' : 'status'}
        tabIndex={rescue ? 0 : undefined}
        aria-live="polite"
        data-testid={rescue ? 'island-fading' : undefined}
        onClick={rescue ? rescueNow : undefined}
        onKeyDown={rescue ? (e) => { if (e.key === 'Enter' || e.key === ' ') rescueNow(); } : undefined}
        className={`island-in flex items-center ${compact ? 'h-11 shrink-0 gap-2.5 border-t border-white/10 px-5' : 'h-full gap-4 px-5'} ${rescue ? 'cursor-pointer' : ''}`}
      >
        <span className={`flex shrink-0 items-center justify-center rounded-full ${compact ? 'h-7 w-7' : 'h-11 w-11'}`} style={{ background: v.tint, color: '#000' }}>
          <v.Icon aria-hidden className={compact ? 'h-4 w-4' : 'h-6 w-6'} />
        </span>
        <span className="min-w-0">
          <span className={`block truncate font-extrabold leading-tight ${compact ? 'text-[13px]' : 'text-[17px]'}`} title={v.title}>
            {v.title}
          </span>
          <span className={`block truncate font-medium text-[#A1A1AA] ${compact ? 'text-[11px] leading-tight' : 'text-[13px]'}`} title={v.detail}>
            {v.detail}
          </span>
        </span>
      </div>
    );
  };

  const pomodoroChip = (
    <span data-testid="island-pomodoro-chip" className="flex items-center gap-1.5 tabular-nums" style={{ color: pomodoro.phase === 'work' ? '#FF9F0A' : '#30D158' }}>
      <Timer aria-hidden className="h-4 w-4" />
      {formatClock(remainingMs(pomodoro, now))}
    </span>
  );
  // Khi vừa đọc vừa chạy Pomodoro, đồng hồ tách ra thành bong bóng phụ
  const aside = mode === 'live' && speech.speaking && timing ? pomodoroChip : undefined;
  const iconToggle = mode === 'control' ? t('Về bảng chính') : t('Trung tâm điều khiển');

  return (
    // Khung giữ chỗ cao 48px trong trang; đảo thật nằm ở mép trên màn hình nên nở ra không đẩy bố cục
    <div className="island-slot relative h-12 w-full">
      <IslandDock>
        <div role="region" aria-label={t('Tiến độ hôm nay')} className="flex h-12 w-full justify-center">
          <IslandShell
            ref={shellRef}
            className="pointer-events-auto"
            data-testid="island"
            data-state={mode}
            width={size.width}
            height={height}
            radius={size.radius}
            aside={aside}
            onClickCapture={onClickCapture}
            onClick={(e) => {
              // Bấm vào nền của đảo đang hé hoặc đang mở do rê chuột thì ghim lại
              if (!(e.target as Element).closest('button, [role="button"]')) send('click');
            }}
            onWheel={onWheel}
            onPointerDown={(e) => {
              swipeFrom.current = e.pointerType === 'touch' ? e.clientX : null;
            }}
            onPointerUp={onPointerUp}
          >
            {(mode === 'collapsed' || mode === 'live' || mode === 'peek') && (
              <button
                type="button"
                aria-expanded={false}
                aria-label={t('Hôm nay: chuỗi {streak} ngày, đã hạ {kills}/{goal} từ', { streak: stats.streak, kills, goal })}
                onClick={() => send('click')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && e.shiftKey) {
                    e.preventDefault();
                    send('double');
                  }
                }}
                className="flex h-full w-full flex-col text-[13px] font-bold tabular-nums"
              >
                <span className="grid h-[34px] w-full shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-2 px-4">
                  <span className="flex items-center justify-self-start">
                    {mode === 'live' && speech.speaking ? (
                      <Waveform beat={speech.beat} />
                    ) : mode === 'live' && timing ? (
                      pomodoroChip
                    ) : (
                      <span data-testid="island-time" className="whitespace-nowrap">{formatTime(date, locale, prefs.hour12)}</span>
                    )}
                  </span>
                  <span aria-hidden className="island-camera" />
                  <span className="flex items-center gap-2.5 justify-self-end">
                    <span className="flex items-center gap-1">
                      <Flame aria-hidden className="flame h-[15px] w-[15px] fill-[#FF9F0A] text-[#FFD60A]" />
                      {stats.streak}
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span aria-hidden className="live-dot h-1.5 w-1.5 rounded-full bg-[#30D158]" />
                      {xpGain !== undefined ? `+${xpGain} XP` : `${kills}/${goal}`}
                    </span>
                  </span>
                </span>
                {mode === 'peek' && (
                  <span className="island-in flex w-full items-center justify-between gap-3 px-4 text-[12px] font-semibold text-[#A1A1AA]">
                    <span className="truncate capitalize">{formatDay(date, locale)}</span>
                    {speech.speaking ? <Waveform beat={speech.beat} /> : timing ? pomodoroChip : null}
                  </span>
                )}
              </button>
            )}

            {open && (
              <div className="island-in flex h-full flex-col">
                <div className="flex shrink-0 items-center gap-2 px-5 pt-2">
                  <button
                    type="button"
                    aria-expanded
                    onClick={() => send('close')}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left text-[12px] font-semibold uppercase tracking-[0.08em] text-[#A1A1AA]"
                  >
                    <span className="truncate">{mode === 'control' ? t('Trung tâm điều khiển') : currentPage.label}</span>
                    <span className="flex items-center gap-1 whitespace-nowrap normal-case tracking-normal text-white">
                      <Flame aria-hidden className="h-4 w-4 fill-[#FF9F0A] text-[#FFD60A]" />
                      {t('Chuỗi {n} ngày', { n: stats.streak })}
                    </span>
                  </button>
                  {mode === 'panel' && (
                    <div role="tablist" aria-label={t('Các trang của đảo')} className="flex gap-1">
                      {pages.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          role="tab"
                          aria-selected={p.id === currentPage.id}
                          aria-label={p.label}
                          title={p.label}
                          onClick={() => {
                            setPage(p.id);
                            send('click');
                          }}
                          className="island-btn flex h-7 w-7 items-center justify-center rounded-full text-[#A1A1AA] aria-selected:bg-white/15 aria-selected:text-white"
                        >
                          <p.Icon aria-hidden className="h-4 w-4" />
                        </button>
                      ))}
                    </div>
                  )}
                  <button
                    type="button"
                    data-testid="island-control-toggle"
                    aria-label={iconToggle}
                    title={iconToggle}
                    onClick={() => {
                      if (mode === 'control') {
                        send('close');
                        send('click');
                      } else send('double');
                    }}
                    className="island-btn flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10"
                  >
                    {mode === 'control' ? <LayoutGrid aria-hidden className="h-4 w-4" /> : <SlidersHorizontal aria-hidden className="h-4 w-4" />}
                  </button>
                </div>

                {/* Bấm bất kỳ đâu trong nội dung của bảng mở do rê chuột thì ghim lại, để không tự thu giữa chừng */}
                {/* Ghim ở pha capture: nút bên trong muốn đóng đảo thì lệnh đóng chạy sau và thắng */}
                <div key={mode === 'control' ? 'control' : currentPage.id} onClickCapture={() => send('click')} className="island-in min-h-0 flex-1 px-5 pb-4 pt-2.5">
                  {mode === 'control' ? (
                    <ControlCenter stats={stats} controls={controls ?? {}} onDone={() => send('close')} />
                  ) : currentPage.id === 'calendar' ? (
                    <CalendarPanel stats={stats} now={date} />
                  ) : currentPage.id === 'pomodoro' ? (
                    <PomodoroPanel pomodoro={pomodoro} now={now} />
                  ) : currentPage.id === 'word' ? (
                    <WordPanel words={words ?? []} today={todayLocal()} />
                  ) : (
                    <TodayPanel
                      stats={stats}
                      today={todayLocal()}
                      onContinue={() => {
                        send('close');
                        onContinue();
                      }}
                      onRescue={
                        onRescue &&
                        (() => {
                          send('close');
                          onRescue();
                        })
                      }
                    />
                  )}
                </div>

                {eventStrip && eventCard(eventStrip, true)}
                {speechStrip && (
                  <div data-testid="island-now-playing" className="flex h-11 shrink-0 items-center gap-3 border-t border-white/10 px-5">
                    {speech.speaking && <Waveform beat={speech.beat} />}
                    <span className="min-w-0 flex-1 truncate text-[13px] font-bold">{revealSpeech ? heard : t('Đang đọc')}</span>
                    {revealSpeech && (
                      <>
                        <button type="button" aria-label={t('Nghe lại')} title={t('Nghe lại')} onClick={() => soundService.speakWord(heard)} className="island-btn flex h-7 w-7 items-center justify-center rounded-full bg-white/10">
                          <RotateCcw aria-hidden className="h-4 w-4" />
                        </button>
                        <button type="button" aria-label={t('Nghe chậm')} title={t('Nghe chậm')} onClick={() => soundService.speakWord(heard, undefined, 0.6)} className="island-btn flex h-7 w-7 items-center justify-center rounded-full bg-white/10">
                          <Gauge aria-hidden className="h-4 w-4" />
                        </button>
                      </>
                    )}
                    {speech.speaking && (
                      <button type="button" aria-label={t('Dừng đọc')} title={t('Dừng đọc')} onClick={() => soundService.stopSpeaking()} className="island-btn flex h-7 w-7 items-center justify-center rounded-full bg-white text-black">
                        <Square aria-hidden className="h-3 w-3 fill-current" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {mode === 'event' && event && eventCard(event, false)}
          </IslandShell>
        </div>
      </IslandDock>
    </div>
  );
};
