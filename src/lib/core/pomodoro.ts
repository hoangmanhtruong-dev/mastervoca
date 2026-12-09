/** Đồng hồ Pomodoro: tính theo mốc kết thúc (endAt) nên không lệch khi cửa sổ chạy nền hoặc đổi màn hình */
import { createStore, readJson, writeJson } from '@/lib/core/store';

export type PomodoroPhase = 'work' | 'break';
export type PomodoroStatus = 'idle' | 'running' | 'paused';

export interface PomodoroState {
  phase: PomodoroPhase;
  status: PomodoroStatus;
  /** Mốc kết thúc (epoch ms), chỉ có nghĩa khi đang chạy */
  endAt: number;
  /** Thời gian còn lại khi tạm dừng hoặc chưa chạy */
  leftMs: number;
  workMin: number;
  breakMin: number;
}

export const POMODORO_KEY = 'mastervoca_pomodoro';
export const POMODORO_PRESETS = [
  { work: 15, rest: 3 },
  { work: 25, rest: 5 },
  { work: 50, rest: 10 },
] as const;

export function idlePomodoro(workMin = 25, breakMin = 5, phase: PomodoroPhase = 'work'): PomodoroState {
  return { phase, status: 'idle', endAt: 0, leftMs: (phase === 'work' ? workMin : breakMin) * 60_000, workMin, breakMin };
}

export function remainingMs(s: PomodoroState, now: number): number {
  return s.status === 'running' ? Math.max(0, s.endAt - now) : s.leftMs;
}

export function startPomodoro(s: PomodoroState, now: number): PomodoroState {
  return s.status === 'running' ? s : { ...s, status: 'running', endAt: now + s.leftMs };
}

export function pausePomodoro(s: PomodoroState, now: number): PomodoroState {
  return s.status === 'running' ? { ...s, status: 'paused', leftMs: remainingMs(s, now) } : s;
}

/** Hết giờ thì chuyển sang pha kế tiếp và chờ người dùng bấm chạy; `finished` là pha vừa xong */
export function settlePomodoro(s: PomodoroState, now: number): { state: PomodoroState; finished: PomodoroPhase | null } {
  if (s.status !== 'running' || now < s.endAt) return { state: s, finished: null };
  return { state: idlePomodoro(s.workMin, s.breakMin, s.phase === 'work' ? 'break' : 'work'), finished: s.phase };
}

export function formatClock(ms: number): string {
  const total = Math.ceil(ms / 1000);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

function load(): PomodoroState {
  const v = readJson(POMODORO_KEY) as Partial<PomodoroState> | null;
  const num = (x: unknown) => typeof x === 'number' && Number.isFinite(x) && x >= 0;
  if (v && (v.phase === 'work' || v.phase === 'break') && (v.status === 'idle' || v.status === 'running' || v.status === 'paused') && num(v.endAt) && num(v.leftMs) && num(v.workMin) && num(v.breakMin)) {
    return v as PomodoroState;
  }
  return idlePomodoro();
}

export const pomodoroStore = createStore<PomodoroState>(load);

export function setPomodoro(next: PomodoroState): void {
  writeJson(POMODORO_KEY, next);
  pomodoroStore.set(next);
}
