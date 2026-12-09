// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import { DynamicIsland } from '@/components/island/DynamicIsland';
import { GameStatusIsland } from '@/components/island/GameStatusIsland';
import { DockNav } from '@/components/fx/DockNav';
import { islandReducer, resolveIslandMode, REST } from '@/components/island/islandMachine';
import { DWELL_MS, LEAVE_MS, NEAR_MS, zoneOf } from '@/components/island/useIslandGestures';
import { beatSpeech, beginSpeech, endSpeech, speechStore, SPEECH_WATCH_MS } from '@/lib/core/speechActivity';
import { formatClock, idlePomodoro, pausePomodoro, pomodoroStore, remainingMs, settlePomodoro, startPomodoro } from '@/lib/core/pomodoro';
import { islandPrefsStore, setIslandPrefs } from '@/lib/core/islandPrefs';
import { monthGrid, wordOfDay } from '@/lib/core/islandData';
import { emptyStats, makeWord } from './helpers';

const TODAY = '2026-03-10';
beforeEach(() => {
  localStorage.clear();
  pomodoroStore.reset();
  islandPrefsStore.reset();
  vi.useFakeTimers();
  vi.setSystemTime(new Date(`${TODAY}T09:05:00`));
});
afterEach(() => {
  cleanup();
  endSpeech();
  vi.useRealTimers();
});

const stats = emptyStats({
  streak: 4,
  soundEnabled: true,
  daily: { date: TODAY, kills: 17, goal: 20, claimed: false },
  history: { '2026-03-08': { words: 12, keys: 0, correct: 0, xp: 40, ms: 0 } },
});
const show = (props: Partial<React.ComponentProps<typeof DynamicIsland>> = {}) =>
  render(
    <LocaleProvider>
      <DynamicIsland stats={stats} epoch={0} onContinue={() => {}} {...props} />
    </LocaleProvider>
  );
const shell = () => screen.getByTestId('island');
const state = () => shell().getAttribute('data-state');
const advance = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const rest = () => screen.getByRole('button', { name: /Hôm nay: chuỗi/ });
/** jsdom không dựng bố cục: giả đảo nằm giữa đỉnh màn hình */
const fakeRect = () => {
  shell().getBoundingClientRect = () => ({ left: 400, right: 680, top: 0, bottom: 34, width: 280, height: 34, x: 400, y: 0, toJSON: () => ({}) }) as DOMRect;
};
const move = (x: number, y: number) =>
  act(() => {
    const e = new MouseEvent('pointermove', { clientX: x, clientY: y, bubbles: true });
    window.dispatchEvent(e);
  });

describe('máy trạng thái và hàm thuần', () => {
  it('rê chuột thì hé rồi mở; rời chuột chỉ thu khi chưa ghim', () => {
    const peek = islandReducer(REST, 'near');
    expect(peek).toEqual({ view: 'peek', pinned: false });
    expect(islandReducer(peek, 'dwell')).toEqual({ view: 'panel', pinned: false });
    expect(islandReducer(peek, 'leave')).toEqual(REST);
    const pinned = islandReducer(peek, 'click');
    expect(pinned).toEqual({ view: 'panel', pinned: true });
    expect(islandReducer(pinned, 'leave')).toBe(pinned);
    expect(islandReducer(pinned, 'double')).toEqual({ view: 'control', pinned: true });
    expect(islandReducer(pinned, 'close')).toEqual(REST);
  });

  it('thông báo không giật mất đảo đã ghim; đang đọc hoặc đếm giờ thì là Live Activity', () => {
    expect(resolveIslandMode(REST, true, true)).toBe('event');
    expect(resolveIslandMode({ view: 'panel', pinned: false }, true, false)).toBe('event');
    expect(resolveIslandMode({ view: 'panel', pinned: true }, true, false)).toBe('panel');
    expect(resolveIslandMode(REST, false, true)).toBe('live');
    expect(resolveIslandMode(REST, false, false)).toBe('collapsed');
  });

  it('vùng gần rộng hơn đảo 80px hai bên và 40px phía dưới', () => {
    const r = { left: 400, right: 680, top: 0, bottom: 34 };
    expect(zoneOf(r, 500, 10)).toBe('over');
    expect(zoneOf(r, 330, 10)).toBe('near');
    expect(zoneOf(r, 500, 70)).toBe('near');
    expect(zoneOf(r, 300, 10)).toBe('far');
    expect(zoneOf(r, 500, 90)).toBe('far');
  });

  it('Pomodoro tính theo mốc kết thúc, tạm dừng giữ thời gian còn lại, hết giờ thì sang pha nghỉ', () => {
    const run = startPomodoro(idlePomodoro(25, 5), 1000);
    expect(remainingMs(run, 1000 + 60_000)).toBe(24 * 60_000);
    const paused = pausePomodoro(run, 1000 + 60_000);
    expect(remainingMs(paused, 9_999_999)).toBe(24 * 60_000);
    expect(settlePomodoro(run, 2000).finished).toBeNull();
    const done = settlePomodoro(run, 1000 + 26 * 60_000);
    expect(done.finished).toBe('work');
    expect(done.state).toEqual(idlePomodoro(25, 5, 'break'));
    expect(formatClock(5 * 60_000)).toBe('05:00');
  });

  it('lịch bắt đầu từ thứ Hai; từ trong ngày ổn định theo ngày', () => {
    const grid = monthGrid(2026, 2); // 01/03/2026 là Chủ nhật
    expect(grid.slice(0, 7)).toEqual([null, null, null, null, null, null, '2026-03-01']);
    expect(grid.filter(Boolean)).toHaveLength(31);
    const words = [makeWord('a'), makeWord('b'), makeWord('c')];
    expect(wordOfDay(words, TODAY)).toBe(wordOfDay(words, TODAY));
    expect(wordOfDay([], TODAY)).toBeNull();
  });

  it('sóng âm: lượt đọc cũ không tắt lượt mới; bị cancel mà không có onend thì tự tắt', () => {
    const first = beginSpeech('one');
    const second = beginSpeech('two');
    endSpeech(first);
    expect(speechStore.get().speaking).toBe(true);
    beatSpeech(second);
    expect(speechStore.get().beat).toBe(1);
    advance(SPEECH_WATCH_MS * 2 + 10);
    expect(speechStore.get().speaking).toBe(false);
  });
});

describe('thao tác trên tai thỏ', () => {
  it('đảo nằm trong khung dính mép trên, ra ngoài cây giao diện của trang', () => {
    const { container } = show();
    expect(container.contains(shell())).toBe(false);
    expect(shell().closest('.island-dock')?.parentElement).toBe(document.body);
    expect(shell().style.borderRadius).toBe('0px 0px 18px 18px');
    expect(screen.getByTestId('island-time').textContent).toBe('09:05');
  });

  it('chuột lại gần: hé, nằm trên đảo: mở, rời đi: tự thu', () => {
    show();
    fakeRect();
    move(350, 20);
    advance(NEAR_MS - 20);
    expect(state()).toBe('collapsed');
    advance(30);
    expect(state()).toBe('peek');
    move(500, 15);
    advance(DWELL_MS + 10);
    expect(state()).toBe('panel');
    move(100, 500);
    advance(LEAVE_MS + 10);
    expect(state()).toBe('collapsed');
  });

  it('tắt tự mở hoặc đang có hộp thoại thì rê chuột không làm gì', () => {
    act(() => setIslandPrefs({ hover: false }));
    show();
    fakeRect();
    move(500, 15);
    advance(2000);
    expect(state()).toBe('collapsed');
    act(() => setIslandPrefs({ hover: true }));
    const dialog = document.body.appendChild(document.createElement('div'));
    dialog.setAttribute('aria-modal', 'true');
    move(500, 15);
    advance(2000);
    expect(state()).toBe('collapsed');
    dialog.remove();
  });

  it('đã bấm thì ghim: rời chuột không thu, bấm ra ngoài mới đóng', () => {
    show();
    fakeRect();
    fireEvent.click(rest());
    move(100, 500);
    advance(LEAVE_MS * 3);
    expect(state()).toBe('panel');
    fireEvent.pointerDown(document.body);
    expect(state()).toBe('collapsed');
  });

  it('bấm 1 lần mở bảng ngay, bấm 2 lần ra trung tâm điều khiển; bấm chậm thì không', () => {
    show();
    fireEvent.click(rest(), { detail: 1 });
    expect(state()).toBe('panel');
    advance(120);
    fireEvent.click(screen.getByRole('button', { expanded: true }), { detail: 2 });
    expect(state()).toBe('control');
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.click(rest(), { detail: 1 });
    advance(500);
    fireEvent.click(screen.getByRole('tab', { name: 'Lịch' }), { detail: 1 });
    expect(state()).toBe('panel');
  });

  it('Shift+Enter mở trung tâm điều khiển; phím mũi tên lật trang', () => {
    show();
    fireEvent.keyDown(rest(), { key: 'Enter', shiftKey: true });
    expect(state()).toBe('control');
    fireEvent.click(screen.getByRole('button', { name: 'Về bảng chính' }));
    expect(state()).toBe('panel');
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: 'Lịch' }).getAttribute('aria-selected')).toBe('true');
  });

  it('trang Lịch: có đồng hồ, chấm ngày đã học, bấm ngày xem số liệu', () => {
    show();
    fireEvent.click(rest());
    fireEvent.click(screen.getByRole('tab', { name: 'Lịch' }));
    expect(screen.getByTestId('island-clock').textContent).toBe('09:05');
    const day = document.querySelector('[data-date="2026-03-08"]') as HTMLElement;
    expect(day.dataset.studied).toBe('true');
    fireEvent.click(day);
    expect(screen.getByTestId('island-day').textContent).toContain('12 từ · 40 XP');
  });

  it('Pomodoro chạy tiếp sau khi thu đảo và báo khi hết giờ', () => {
    show();
    fireEvent.click(rest());
    fireEvent.click(screen.getByRole('tab', { name: 'Pomodoro' }));
    fireEvent.click(screen.getByRole('button', { name: 'Bắt đầu' }));
    fireEvent.keyDown(window, { key: 'Escape' });
    advance(60_000);
    expect(state()).toBe('live');
    expect(screen.getByTestId('island-pomodoro-chip').textContent).toBe('24:00');
    advance(24 * 60_000 + 600);
    expect(state()).toBe('event');
    expect(screen.getByText('Hết phiên tập trung')).toBeTruthy();
  });

  it('thông báo đến khi đảo đang ghim chỉ hiện thành dải nhỏ', () => {
    const view = show();
    fireEvent.click(rest());
    view.rerender(
      <LocaleProvider>
        <DynamicIsland stats={{ ...stats, mistypedWordIds: ['x'] }} epoch={0} onContinue={() => {}} />
      </LocaleProvider>
    );
    advance(10);
    expect(state()).toBe('panel');
    expect(screen.getByText('Đã thêm 1 từ vào Sổ tay')).toBeTruthy();
  });

  it('trung tâm điều khiển lưu âm thanh và gọi tra từ', () => {
    const onPatchStats = vi.fn();
    const onOpenDictionary = vi.fn();
    show({ controls: { onPatchStats, onOpenDictionary } });
    fireEvent.keyDown(rest(), { key: 'Enter', shiftKey: true });
    const panel = within(screen.getByTestId('island-control'));
    fireEvent.click(panel.getByRole('button', { name: /Âm thanh/ }));
    expect(onPatchStats).toHaveBeenCalledWith({ soundEnabled: false });
    fireEvent.click(panel.getByRole('button', { name: /Tra từ nhanh/ }));
    expect(onOpenDictionary).toHaveBeenCalled();
    expect(state()).toBe('collapsed');
  });

  it('đang đọc: hiện sóng nhưng KHÔNG hiện chữ (tránh lộ đáp án màn nghe), trừ khi được phép', () => {
    const view = show();
    act(() => void beginSpeech('secretword'));
    expect(state()).toBe('live');
    expect(screen.getByTestId('island-wave')).toBeTruthy();
    fireEvent.click(rest());
    expect(screen.getByTestId('island-now-playing').textContent).toContain('Đang đọc');
    expect(document.body.textContent).not.toContain('secretword');
    view.unmount();
    show({ revealSpeech: true });
    fireEvent.click(rest());
    expect(screen.getByTestId('island-now-playing').textContent).toContain('secretword');
  });

  it('đảo trong game cũng chỉ hiện sóng, không hiện chữ', () => {
    render(
      <LocaleProvider>
        <GameStatusIsland testIdPrefix="tf" ariaLabel="game" score={1} notice={null} />
      </LocaleProvider>
    );
    expect(screen.queryByTestId('island-wave')).toBeNull();
    act(() => void beginSpeech('secretword'));
    expect(screen.getByTestId('island-wave')).toBeTruthy();
    expect(document.body.textContent).not.toContain('secretword');
  });
});

describe('thanh điều hướng kiểu Dock', () => {
  it('mục dưới chuột được phóng, hai mục kề phóng nhẹ, rời thanh thì trở lại', () => {
    render(
      <DockNav aria-label="nav">
        <button type="button">a</button>
        <button type="button">b</button>
        <button type="button">c</button>
        <button type="button">d</button>
      </DockNav>
    );
    const docks = () => ['a', 'b', 'c', 'd'].map((n) => screen.getByRole('button', { name: n }).dataset.dock ?? '');
    fireEvent.pointerOver(screen.getByRole('button', { name: 'b' }));
    expect(docks()).toEqual(['near', 'self', 'near', '']);
    fireEvent.pointerLeave(screen.getByRole('navigation'));
    expect(docks()).toEqual(['', '', '', '']);
  });
});
