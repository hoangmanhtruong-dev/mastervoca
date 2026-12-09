// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import { EntitlementService } from '@/services/entitlementService';
import { StorageService } from '@/services/storageService';
import { soundService } from '@/services/soundService';
import { buildMiniQuestion, clipboardQuery } from '@/lib/learning/miniQuiz';
import { getLegalDoc } from '@/lib/core/legalContent';
import { getFocus, setFocus } from '@/lib/core/focusMode';
import { useFocusMode } from '@/hooks/useFocusMode';
import { useKeySound } from '@/hooks/useKeySound';
import { mulberry32 } from '@/lib/core/rng';
import { MiniWidget } from '@/components/layout/MiniWidget';
import { DynamicIsland } from '@/components/island/DynamicIsland';
import { ProfileModal } from '@/components/profile/ProfileModal';
import { PaywallModal } from '@/components/modals/PaywallModal';
import { todayLocal } from '@/lib/dashboard/reportDate';
import { emptyStats, makeWord } from './helpers';

vi.mock('@/services/soundService', () => ({ soundService: { setSoundEnabled: vi.fn(), speakWord: vi.fn(), playKeyClick: vi.fn() } }));
vi.mock('@/services/desktopService', async (orig) => ({
  ...(await orig<typeof import('@/services/desktopService')>()),
  enterMiniWindow: vi.fn(async () => {}),
  exitMiniWindow: vi.fn(async () => {}),
  resizeMiniWindow: vi.fn(async () => {}),
}));

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  document.documentElement.removeAttribute('data-focus');
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const wrap = (ui: React.ReactElement) => render(<LocaleProvider>{ui}</LocaleProvider>);

describe('E3 gói Gia đình', () => {
  it('giới hạn hồ sơ theo gói: Free 2, Pro 3, Gia đình 5', () => {
    expect(EntitlementService.maxProfiles({ plan: 'free' })).toBe(2);
    expect(EntitlementService.maxProfiles({ plan: 'yearly', expiresAt: '2999-01-01' })).toBe(3);
    expect(EntitlementService.maxProfiles({ plan: 'lifetime' })).toBe(3);
    expect(EntitlementService.maxProfiles({ plan: 'family', expiresAt: '2999-01-01' })).toBe(5);
    expect(EntitlementService.maxProfiles({ plan: 'family', expiresAt: '2000-01-01' })).toBe(2); // hết hạn
    expect(EntitlementService.isPro({ plan: 'family', expiresAt: '2999-01-01' })).toBe(true);
  });

  it('hộp hồ sơ: đủ hồ sơ của gói thì nút Thêm mời nâng cấp thay vì mở biểu mẫu', () => {
    const profiles = [
      { id: 'main', name: 'A', world: 'warrior' as const, avatar: '🦊', createdAt: '2026-01-01' },
      { id: 'p1', name: 'B', world: 'arena' as const, avatar: '🐯', createdAt: '2026-01-01' },
    ];
    const onUpgrade = vi.fn();
    wrap(<ProfileModal profiles={profiles} activeId="main" onSwitch={vi.fn()} onCreate={vi.fn()} onDelete={vi.fn()} onClose={vi.fn()} maxProfiles={2} onUpgrade={onUpgrade} />);
    fireEvent.click(screen.getByTestId('profile-add'));
    expect(onUpgrade).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('profile-create')).toBeNull();
  });
});

describe('E2 chế độ Focus', () => {
  const Probe = () => {
    const [on, toggle] = useFocusMode();
    return (
      <button data-testid="probe" onClick={toggle}>
        {on ? 'on' : 'off'}
      </button>
    );
  };

  it('bật/tắt bằng nút và Ctrl+Shift+F, ghi nhớ và gắn data-focus lên trang', () => {
    render(<Probe />);
    expect(screen.getByTestId('probe').textContent).toBe('off');
    fireEvent.click(screen.getByTestId('probe'));
    expect(screen.getByTestId('probe').textContent).toBe('on');
    expect(document.documentElement.dataset.focus).toBe('on');
    expect(getFocus()).toBe(true);
    fireEvent.keyDown(window, { key: 'F', ctrlKey: true, shiftKey: true });
    expect(screen.getByTestId('probe').textContent).toBe('off');
    expect(localStorage.getItem('mastervoca_focus')).toBeNull();
    act(() => setFocus(true));
    expect(screen.getByTestId('probe').textContent).toBe('on');
  });
});

describe('E4 âm gõ phím', () => {
  const Probe = ({ kind }: { kind?: 'off' | 'soft' | 'clicky' }) => {
    useKeySound(kind);
    return null;
  };
  it('phát tiếng cho phím chữ, bỏ qua phím lặp, tổ hợp Ctrl và khi tắt', () => {
    const { rerender } = render(<Probe kind="clicky" />);
    fireEvent.keyDown(window, { key: 'a' });
    expect(soundService.playKeyClick).toHaveBeenCalledWith('clicky');
    fireEvent.keyDown(window, { key: 'b', repeat: true });
    fireEvent.keyDown(window, { key: 'c', ctrlKey: true });
    fireEvent.keyDown(window, { key: 'Shift' });
    expect(soundService.playKeyClick).toHaveBeenCalledTimes(1);
    rerender(<Probe kind="off" />);
    fireEvent.keyDown(window, { key: 'd' });
    expect(soundService.playKeyClick).toHaveBeenCalledTimes(1);
  });
  it('khôi phục sao lưu bỏ giá trị lạ của keySound', () => {
    expect(StorageService.importJSON(JSON.stringify({ ...emptyStats({ xp: 10 }), keySound: 'loud' }))).toBe(true);
    expect(StorageService.getStats().keySound).toBeUndefined();
    expect(StorageService.importJSON(JSON.stringify({ ...emptyStats({ xp: 10 }), keySound: 'soft' }))).toBe(true);
    expect(StorageService.getStats().keySound).toBe('soft');
  });
});

describe('A5 nguồn dữ liệu và giấy phép', () => {
  it('có đủ Việt/Anh, ghi công NGSL/TSL/NAWL, CEFR-J, ECDICT và không nhận là đề thật', () => {
    for (const loc of ['vi', 'en'] as const) {
      const text = JSON.stringify(getLegalDoc('credits', loc));
      for (const key of ['NGSL', 'TSL', 'NAWL', 'CEFR-J', 'ECDICT', 'CC BY-SA 4.0', 'MIT']) expect(text).toContain(key);
    }
  });
});

describe('E1 widget nổi', () => {
  const words = ['apple', 'banana', 'cherry', 'dog', 'eagle', 'fish'].map((w, i) => makeWord(`w${i}`, w));

  it('clipboardQuery chỉ lấy tối đa 3 từ, bỏ dấu ở hai đầu và xuống dòng', () => {
    expect(clipboardQuery('  "Hello"  ')).toBe('Hello');
    expect(clipboardQuery('one two three four five')).toBe('one two three');
    expect(clipboardQuery('line1\nline2')).toBe('line1 line2');
    expect(clipboardQuery('...')).toBe('');
    expect(clipboardQuery('x'.repeat(100))).toHaveLength(40);
  });

  it('buildMiniQuestion: ưu tiên từ sắp quên, 4 đáp án khác nhau, có đúng một đáp án đúng', () => {
    const q = buildMiniQuestion(words, ['w3'], ['w0', 'w1'], mulberry32(7))!;
    expect(q.word.id).toBe('w3');
    expect(new Set(q.options).size).toBe(4);
    expect(q.options[q.correctIndex]).toBe('dog');
    expect(buildMiniQuestion(words, [], [], mulberry32(1))).toBeNull(); // chưa học từ nào
    expect(buildMiniQuestion(words.slice(0, 3), ['w0'], [], mulberry32(1))).toBeNull(); // kho quá nhỏ
  });

  it('hỏi một câu: trả lời đúng ghi nhận XP và thu về thanh; sai thì vào Sổ tay', () => {
    const stats = emptyStats({ completedWordIds: ['w0', 'w1', 'w2'] });
    localStorage.setItem('study_voca_stats_v1', JSON.stringify(stats));
    vi.spyOn(Math, 'random').mockReturnValue(0.1);
    const onStatsUpdate = vi.fn();
    wrap(<MiniWidget words={words} stats={stats} isPro onStatsUpdate={onStatsUpdate} onExit={vi.fn()} />);
    expect(screen.getByTestId('mini-widget').dataset.mode).toBe('bar');
    fireEvent.click(screen.getByTestId('mini-ask'));
    expect(screen.getByTestId('mini-widget').dataset.mode).toBe('quiz');
    const prompt = screen.getByTestId('mini-prompt').textContent ?? '';
    const target = words.find((w) => prompt.includes(w.word))!;
    const idx = [0, 1, 2, 3].find((i) => screen.getByTestId(`mini-opt-${i}`).textContent?.includes(target.word))!;
    fireEvent.keyDown(window, { key: String(idx + 1) });
    expect(onStatsUpdate).toHaveBeenCalledTimes(1);
    expect(onStatsUpdate.mock.calls[0][0].xp).toBeGreaterThan(0);
    vi.restoreAllMocks();
  });

  it('nút Phóng to gọi onExit và nút tra từ mở hộp tra', () => {
    const onExit = vi.fn();
    const stats = emptyStats();
    wrap(<MiniWidget words={words} stats={stats} isPro={false} onStatsUpdate={vi.fn()} onExit={onExit} />);
    fireEvent.click(screen.getByTestId('mini-search'));
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.keyDown(document.activeElement ?? window, { key: 'Escape' });
    cleanup();
    wrap(<MiniWidget words={words} stats={stats} isPro={false} onStatsUpdate={vi.fn()} onExit={onExit} />);
    fireEvent.click(screen.getByTestId('mini-exit'));
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('phím tắt toàn cục: mở thẳng tra từ với chữ điền sẵn', () => {
    wrap(<MiniWidget words={words} stats={emptyStats()} isPro onStatsUpdate={vi.fn()} onExit={vi.fn()} initialQuery="appl" />);
    expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe('appl');
  });
});

describe('B6 đảo tự nở khi có từ sắp quên', () => {
  const fadingStats = () => {
    const today = todayLocal();
    // Hộp 2 đã ôn từ 12 ngày trước (R khoảng 0,69): R thấp, sắp quên hoặc đã quên
    const srs: Record<string, { box: number; due: string; wrong: number; seen: number; last: string }> = {};
    for (let i = 0; i < 3; i++) srs[`w${i}`] = { box: 2, due: today, wrong: 0, seen: 2, last: new Date(Date.now() - 12 * 86400000).toISOString().slice(0, 10) };
    return emptyStats({ srs });
  };

  it('nở ra báo số từ sắp quên khi dữ liệu nạp xong, bấm vào thì mở ôn cứu, chỉ một lần mỗi ngày', async () => {
    vi.useFakeTimers();
    const onRescue = vi.fn();
    const stats = fadingStats();
    const { rerender } = wrap(<DynamicIsland stats={stats} epoch={0} onContinue={vi.fn()} onRescue={onRescue} />);
    rerender(
      <LocaleProvider>
        <DynamicIsland stats={stats} epoch={1} onContinue={vi.fn()} onRescue={onRescue} />
      </LocaleProvider>
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    const alert = screen.getByTestId('island-fading');
    expect(alert.textContent).toMatch(/sắp quên/);
    fireEvent.click(alert);
    expect(onRescue).toHaveBeenCalledTimes(1);
    cleanup();
    // Lần mở thứ hai trong cùng ngày: không báo nữa
    const again = wrap(<DynamicIsland stats={stats} epoch={0} onContinue={vi.fn()} onRescue={onRescue} />);
    again.rerender(
      <LocaleProvider>
        <DynamicIsland stats={stats} epoch={1} onContinue={vi.fn()} onRescue={onRescue} />
      </LocaleProvider>
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(screen.queryByTestId('island-fading')).toBeNull();
    vi.useRealTimers();
  });
});

describe('Gói Pro: gói nâng cấp', () => {
  const open = (plan: 'monthly' | 'yearly' | 'lifetime' | 'family' | 'free', isPro = true) =>
    wrap(<PaywallModal reason="manual" entitlement={{ plan, ...(plan === 'monthly' || plan === 'yearly' || plan === 'family' ? { expiresAt: '2999-01-01' } : {}) }} isPro={isPro} onClose={() => {}} />);

  it('Free thấy đủ 4 gói gồm Gia đình; Pro tháng thấy năm, trọn đời, Gia đình; trọn đời chỉ thấy Gia đình; Gia đình không thấy gói nào', () => {
    open('free', false);
    expect(screen.getAllByRole('button', { name: 'Chọn gói này' })).toHaveLength(4);
    cleanup();
    open('monthly');
    expect(screen.getByTestId('paywall-upgrades').querySelectorAll('button')).toHaveLength(3);
    cleanup();
    open('lifetime');
    const up = screen.getByTestId('paywall-upgrades');
    expect(up.textContent).toContain('Gia đình');
    expect(up.querySelectorAll('button')).toHaveLength(1);
    cleanup();
    open('family');
    expect(screen.queryByTestId('paywall-upgrades')).toBeNull();
  });
});
