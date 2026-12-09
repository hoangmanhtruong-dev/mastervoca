'use client';

import React, { useState, useSyncExternalStore } from 'react';
import type { UserStats, VocabWord } from '@/types/vocab';
import { DAILY_BONUS_XP } from '@/services/storageService';
import { soundService } from '@/services/soundService';
import { useLocale } from '@/i18n/LocaleProvider';
import { Bar } from '@/components/widgets/primitives';
import { memorySnapshot } from '@/lib/learning/memory';
import { localDateString } from '@/lib/core/dates';
import { DEFAULT_SPEECH_RATE, SPEECH_RATE_OPTIONS } from '@/lib/core/prefs';
import { applyThemePref } from '@/lib/core/theme';
import { islandPrefsStore, DEFAULT_ISLAND_PREFS, setIslandPrefs, type IslandPrefs } from '@/lib/core/islandPrefs';
import { formatClock, idlePomodoro, pausePomodoro, POMODORO_PRESETS, remainingMs, setPomodoro, startPomodoro, type PomodoroState } from '@/lib/core/pomodoro';
import { monthGrid, wordOfDay } from '@/lib/core/islandData';
import { AudioLines, Brain, ChevronLeft, ChevronRight, Clock, Gauge, MousePointer2, Moon, Pause, PictureInPicture2, Play, RotateCcw, Search, Settings, Sun, Volume2, VolumeX } from 'lucide-react';

export const useIslandPrefs = (): IslandPrefs => useSyncExternalStore(islandPrefsStore.subscribe, islandPrefsStore.get, () => DEFAULT_ISLAND_PREFS);

const localeTag = (locale: string) => (locale === 'en' ? 'en-US' : 'vi-VN');

export const formatTime = (now: Date, locale: string, hour12: boolean): string =>
  now.toLocaleTimeString(localeTag(locale), { hour: hour12 ? 'numeric' : '2-digit', minute: '2-digit', hour12 });

export const formatDay = (now: Date, locale: string): string => now.toLocaleDateString(localeTag(locale), { weekday: 'long', day: 'numeric', month: 'long' });

const pillBtn = 'island-btn flex h-9 items-center gap-1.5 rounded-full bg-white/12 px-3.5 text-[13px] font-bold text-white';
const whiteBtn = 'island-btn flex h-9 items-center gap-1.5 rounded-full bg-white px-4 text-[13px] font-bold text-black';

/* ===== Hôm nay ===== */

export const TodayPanel: React.FC<{ stats: UserStats; today: string; onContinue: () => void; onRescue?: () => void }> = ({ stats, today, onContinue, onRescue }) => {
  const { t } = useLocale();
  const kills = stats.daily?.kills ?? 0;
  const goal = stats.daily?.goal ?? 20;
  const left = Math.max(0, goal - kills);
  const fading = onRescue ? memorySnapshot(stats.srs, today).fading : 0;
  return (
    <div className="flex h-full flex-col">
      <p className="text-[22px] font-extrabold leading-tight tracking-tight">{left > 0 ? t('Còn {n} từ nữa', { n: left }) : t('Đã đủ mục tiêu hôm nay')}</p>
      <Bar pct={goal > 0 ? (kills / goal) * 100 : 0} color="#30D158" track="rgb(255 255 255 / 0.16)" className="mt-2" label={t('Mục tiêu hôm nay')} />
      {fading > 0 && (
        <button type="button" data-testid="island-rescue" onClick={onRescue} className="island-btn mt-3 flex items-center gap-2 self-start rounded-full bg-[#FF9F0A]/20 px-3 py-1.5 text-[13px] font-bold text-[#FFB340]">
          <Brain aria-hidden className="h-4 w-4" />
          {t('{n} từ sắp quên', { n: fading })}
        </button>
      )}
      <div className="mt-auto flex items-center justify-between gap-3">
        <span className="text-[13px] font-medium text-[#D4D4D8]">{stats.daily?.claimed ? t('Đã nhận +{xp} XP', { xp: DAILY_BONUS_XP }) : t('+{xp} XP thưởng', { xp: DAILY_BONUS_XP })}</span>
        {left > 0 && (
          <button type="button" onClick={onContinue} className={whiteBtn}>
            {t('Học nốt ngay')}
          </button>
        )}
      </div>
    </div>
  );
};

/* ===== Đồng hồ và lịch ===== */

export const CalendarPanel: React.FC<{ stats: UserStats; now: Date }> = ({ stats, now }) => {
  const { t, locale } = useLocale();
  const { hour12 } = useIslandPrefs();
  const today = localDateString(now);
  const [offset, setOffset] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const shown = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const selected = picked ?? today;
  const day = stats.history?.[selected];
  const weekdays = locale === 'en' ? ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'] : ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
  const navBtn = 'island-btn flex h-6 w-6 items-center justify-center rounded-full bg-white/12';
  return (
    <div className="flex h-full gap-4">
      <div className="flex w-[180px] shrink-0 flex-col">
        <p data-testid="island-clock" className="text-[32px] font-extrabold leading-none tabular-nums">{formatTime(now, locale, hour12)}</p>
        <p className="mt-1 text-[12px] font-semibold capitalize text-[#A1A1AA]">{formatDay(now, locale)}</p>
        <div data-testid="island-day" className="mt-auto rounded-2xl bg-white/10 px-3 py-2 text-[12px] font-semibold">
          <p className="tabular-nums text-[#A1A1AA]">{selected.split('-').reverse().join('/')}</p>
          {day ? <p>{t('{words} từ · {xp} XP', { words: day.words, xp: day.xp })}</p> : <p>{t('Chưa học ngày này')}</p>}
        </div>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between">
          <button type="button" aria-label={t('Tháng trước')} onClick={() => setOffset((n) => n - 1)} className={navBtn}>
            <ChevronLeft aria-hidden className="h-4 w-4" />
          </button>
          <span data-testid="island-month" className="text-[13px] font-bold capitalize">{shown.toLocaleDateString(localeTag(locale), { month: 'long', year: 'numeric' })}</span>
          <button type="button" aria-label={t('Tháng sau')} onClick={() => setOffset((n) => n + 1)} className={navBtn}>
            <ChevronRight aria-hidden className="h-4 w-4" />
          </button>
        </div>
        <div className="mt-1 grid grid-cols-7 text-center text-[10px] font-bold text-[#71717A]">
          {weekdays.map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>
        <div className="grid grid-cols-7 justify-items-center text-[11px] font-semibold tabular-nums">
          {monthGrid(shown.getFullYear(), shown.getMonth()).map((date, i) =>
            date ? (
              <button
                key={date}
                type="button"
                data-date={date}
                data-studied={(stats.history?.[date]?.words ?? 0) > 0 ? 'true' : undefined}
                aria-pressed={selected === date}
                onClick={() => setPicked(date)}
                className={`island-btn relative flex h-[19px] w-7 items-center justify-center rounded-full ${date === today ? 'bg-[#FF453A] text-white' : selected === date ? 'bg-white/20' : ''}`}
              >
                {Number(date.slice(8))}
                {(stats.history?.[date]?.words ?? 0) > 0 && <i aria-hidden className="absolute bottom-0 h-1 w-1 rounded-full bg-[#30D158]" />}
              </button>
            ) : (
              <span key={`blank-${i}`} />
            )
          )}
        </div>
      </div>
    </div>
  );
};

/* ===== Pomodoro ===== */

export const PomodoroPanel: React.FC<{ pomodoro: PomodoroState; now: number }> = ({ pomodoro, now }) => {
  const { t } = useLocale();
  const running = pomodoro.status === 'running';
  return (
    <div className="flex h-full flex-col items-center">
      <p className="text-[12px] font-bold uppercase tracking-[0.1em]" style={{ color: pomodoro.phase === 'work' ? '#FF9F0A' : '#30D158' }}>
        {pomodoro.phase === 'work' ? t('Tập trung') : t('Nghỉ ngơi')}
      </p>
      <p data-testid="island-pomodoro-time" className="text-[44px] font-extrabold leading-tight tabular-nums">{formatClock(remainingMs(pomodoro, now))}</p>
      <div className="flex gap-2">
        <button type="button" onClick={() => setPomodoro(running ? pausePomodoro(pomodoro, Date.now()) : startPomodoro(pomodoro, Date.now()))} className={whiteBtn}>
          {running ? <Pause aria-hidden className="h-4 w-4" /> : <Play aria-hidden className="h-4 w-4" />}
          {running ? t('Tạm dừng') : t('Bắt đầu')}
        </button>
        <button type="button" onClick={() => setPomodoro(idlePomodoro(pomodoro.workMin, pomodoro.breakMin))} className={pillBtn}>
          <RotateCcw aria-hidden className="h-4 w-4" />
          {t('Đặt lại')}
        </button>
      </div>
      <div role="group" aria-label={t('Thời lượng')} className="mt-auto flex gap-1.5">
        {POMODORO_PRESETS.map((p) => (
          <button
            key={p.work}
            type="button"
            aria-pressed={pomodoro.workMin === p.work && pomodoro.breakMin === p.rest}
            onClick={() => setPomodoro(idlePomodoro(p.work, p.rest))}
            className="island-btn rounded-full px-3 py-1 text-[12px] font-bold tabular-nums text-[#A1A1AA] aria-pressed:bg-white/15 aria-pressed:text-white"
          >
            {p.work}/{p.rest}
          </button>
        ))}
      </div>
    </div>
  );
};

/* ===== Từ trong ngày ===== */

export const WordPanel: React.FC<{ words: VocabWord[]; today: string }> = ({ words, today }) => {
  const { t, meaning } = useLocale();
  const word = wordOfDay(words, today);
  if (!word) return <p className="text-[13px] font-medium text-[#A1A1AA]">{t('Chưa có từ nào để gợi ý.')}</p>;
  return (
    <div data-testid="island-word" className="flex h-full flex-col">
      <div className="flex items-center gap-3">
        <p className="min-w-0 truncate text-[26px] font-extrabold leading-tight">{word.word}</p>
        <button type="button" aria-label={t('Nghe phát âm')} onClick={() => soundService.speakWord(word.word)} className="island-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-black">
          <Volume2 aria-hidden className="h-4 w-4" />
        </button>
      </div>
      <p className="text-[13px] font-medium text-[#A1A1AA]">{word.ipa}</p>
      <p className="mt-1 text-[16px] font-bold text-[#FFD60A]">{meaning(word)}</p>
      <p className="mt-auto line-clamp-2 text-[13px] font-medium text-[#D4D4D8]">{word.example}</p>
    </div>
  );
};

/* ===== Trung tâm điều khiển ===== */

export interface IslandControls {
  onOpenDictionary?: () => void;
  onOpenSettings?: () => void;
  onOpenMini?: () => void;
  /** Lưu lựa chọn âm thanh và giọng đọc vào hồ sơ */
  onPatchStats?: (patch: Partial<UserStats>) => void;
}

const Tile: React.FC<{ icon: React.ReactNode; label: string; value?: string; on?: boolean; onClick: () => void }> = ({ icon, label, value, on, onClick }) => (
  <button type="button" onClick={onClick} aria-pressed={on} className={`island-btn flex min-w-0 flex-col items-start justify-between gap-1 rounded-2xl px-3 py-2 text-left ${on ? 'bg-[#0A84FF]' : 'bg-white/10'}`}>
    {icon}
    <span className="w-full truncate text-[12px] font-bold leading-tight">{label}</span>
    <span className="w-full truncate text-[11px] font-medium leading-tight text-white/60">{value ?? ' '}</span>
  </button>
);

export const ControlCenter: React.FC<{ stats: UserStats; controls: IslandControls; onDone: () => void }> = ({ stats, controls, onDone }) => {
  const { t } = useLocale();
  const prefs = useIslandPrefs();
  const [dark, setDark] = useState(() => typeof document !== 'undefined' && document.documentElement.classList.contains('dark'));
  const rate = stats.speechRate ?? DEFAULT_SPEECH_RATE;
  const accent = stats.voiceAccent ?? 'en-US';
  const nextRate = SPEECH_RATE_OPTIONS[(SPEECH_RATE_OPTIONS.indexOf(rate as (typeof SPEECH_RATE_OPTIONS)[number]) + 1) % SPEECH_RATE_OPTIONS.length];
  const icon = 'h-5 w-5';
  const open = (fn: () => void) => () => {
    onDone();
    fn();
  };
  const patch = controls.onPatchStats;
  return (
    <div data-testid="island-control" className="grid h-full auto-rows-fr grid-cols-4 gap-2">
      {controls.onOpenDictionary && <Tile icon={<Search aria-hidden className={icon} />} label={t('Tra từ nhanh')} onClick={open(controls.onOpenDictionary)} />}
      {controls.onOpenMini && <Tile icon={<PictureInPicture2 aria-hidden className={icon} />} label={t('Widget nổi')} onClick={open(controls.onOpenMini)} />}
      {controls.onOpenSettings && <Tile icon={<Settings aria-hidden className={icon} />} label={t('Cài đặt')} onClick={open(controls.onOpenSettings)} />}
      {patch && (
        <>
          <Tile icon={stats.soundEnabled ? <Volume2 aria-hidden className={icon} /> : <VolumeX aria-hidden className={icon} />} label={t('Âm thanh')} value={stats.soundEnabled ? t('Bật') : t('Tắt')} on={stats.soundEnabled} onClick={() => patch({ soundEnabled: !stats.soundEnabled })} />
          <Tile icon={<AudioLines aria-hidden className={icon} />} label={t('Giọng đọc')} value={accent === 'en-GB' ? 'Anh-Anh (UK)' : 'Anh-Mỹ (US)'} onClick={() => patch({ voiceAccent: accent === 'en-US' ? 'en-GB' : 'en-US' })} />
          <Tile icon={<Gauge aria-hidden className={icon} />} label={t('Tốc độ đọc')} value={`${rate}×`} onClick={() => patch({ speechRate: nextRate })} />
        </>
      )}
      <Tile
        icon={dark ? <Moon aria-hidden className={icon} /> : <Sun aria-hidden className={icon} />}
        label={t('Giao diện')}
        value={dark ? t('Tối') : t('Sáng')}
        onClick={() => {
          applyThemePref(dark ? 'light' : 'dark');
          setDark(!dark);
        }}
      />
      <Tile icon={<MousePointer2 aria-hidden className={icon} />} label={t('Tự mở khi rê')} value={prefs.hover ? t('Bật') : t('Tắt')} on={prefs.hover} onClick={() => setIslandPrefs({ hover: !prefs.hover })} />
      <Tile icon={<Clock aria-hidden className={icon} />} label={t('Đồng hồ')} value={prefs.hour12 ? '12h' : '24h'} onClick={() => setIslandPrefs({ hour12: !prefs.hour12 })} />
    </div>
  );
};
