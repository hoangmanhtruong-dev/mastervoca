// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import { getGraphicsProfile, resolveGraphicsTier } from '@/lib/core/graphicsQuality';
import {
  CartoonBackdrop,
  CountdownOverlay,
  GameLobby,
  PauseOverlay,
  ResultOverlay,
} from '@/components/gamekit';

vi.mock('@/services/soundService', () => ({
  soundService: {
    playCountdownTick: vi.fn(),
    playStarReveal: vi.fn(),
  },
}));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
});

const wrap = (ui: React.ReactNode) => render(<LocaleProvider>{ui}</LocaleProvider>);

describe('graphicsQuality', () => {
  it('tự động hạ xuống eco khi chạy pin hoặc bật giảm chuyển động', () => {
    expect(resolveGraphicsTier('auto', { onBattery: false })).toBe('medium');
    expect(resolveGraphicsTier('auto', { onBattery: true })).toBe('eco');
    expect(resolveGraphicsTier('high', { reduceMotion: true })).toBe('eco');
    expect(resolveGraphicsTier('high', { onBattery: true })).toBe('high');
    expect(resolveGraphicsTier('eco', { onBattery: false })).toBe('eco');
  });

  it('cấu hình eco tắt hạt, mây, bóng đổ và rung màn hình', () => {
    const eco = getGraphicsProfile('eco');
    expect(eco.particleScale).toBe(0);
    expect(eco.cloudCount).toBe(0);
    expect(eco.shadows).toBe(false);
    expect(eco.shake).toBe(false);
    expect(eco.dprCap).toBe(1);

    const high = getGraphicsProfile('high');
    expect(high.particleScale).toBe(1);
    expect(high.cloudCount).toBeGreaterThan(0);
    expect(high.shadows).toBe(true);
  });
});

describe('Game Kit UI components', () => {
  it('GameLobby hiển thị luật 3 dòng, chọn độ khó và gọi onStart / onExit', () => {
    const onStart = vi.fn();
    const onExit = vi.fn();
    const onDiff = vi.fn();
    wrap(
      <GameLobby
        title="Chữ rơi"
        icon={<span>☄️</span>}
        rules={['Luật 1', 'Luật 2', 'Luật 3']}
        difficulties={[
          { id: 'easy', label: 'Dễ' },
          { id: 'normal', label: 'Vừa' },
          { id: 'hard', label: 'Khó' },
        ]}
        difficulty="normal"
        onDifficultyChange={onDiff}
        bestScore={1250}
        onStart={onStart}
        onExit={onExit}
      />
    );

    expect(screen.getByText('Chữ rơi')).toBeTruthy();
    expect(screen.getByText('Luật 1')).toBeTruthy();
    expect(screen.getByText('Luật 3')).toBeTruthy();

    fireEvent.click(screen.getByTestId('gk-diff-hard'));
    expect(onDiff).toHaveBeenCalledWith('hard');

    fireEvent.click(screen.getByTestId('gk-start-btn'));
    expect(onStart).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByLabelText('Quay lại'));
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('CountdownOverlay đếm 3-2-1-GO rồi gọi onDone', () => {
    vi.useFakeTimers();
    const onDone = vi.fn();
    wrap(<CountdownOverlay onDone={onDone} fast />);

    expect(screen.getByTestId('gk-countdown').textContent).toBe('3');
    act(() => {
      vi.advanceTimersByTime(360);
    });
    expect(screen.getByTestId('gk-countdown').textContent).toBe('2');
    act(() => {
      vi.advanceTimersByTime(360);
    });
    expect(screen.getByTestId('gk-countdown').textContent).toBe('1');
    act(() => {
      vi.advanceTimersByTime(360);
    });
    expect(screen.getByTestId('gk-countdown').textContent).toBe('GO!');
    act(() => {
      vi.advanceTimersByTime(360);
    });
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('PauseOverlay gọi các nút Tiếp tục, Chơi lại, Âm thanh, Thoát', () => {
    const onResume = vi.fn();
    const onRestart = vi.fn();
    const onToggleSound = vi.fn();
    const onExit = vi.fn();
    wrap(
      <PauseOverlay
        soundOn
        onResume={onResume}
        onRestart={onRestart}
        onToggleSound={onToggleSound}
        onExit={onExit}
      />
    );

    fireEvent.click(screen.getByTestId('gk-resume-btn'));
    expect(onResume).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId('gk-restart-btn'));
    expect(onRestart).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByText('Âm thanh'));
    expect(onToggleSound).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByText('Thoát'));
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('ResultOverlay hiển thị sao, điểm, XP, từ sai và gọi Chơi lại / Game khác', () => {
    const onReplay = vi.fn();
    const onExit = vi.fn();
    wrap(
      <ResultOverlay
        score={450}
        xp={110}
        accuracy={92}
        stars={3}
        isNewBest
        missedWords={['bridge', 'window']}
        onReplay={onReplay}
        onExit={onExit}
      />
    );

    expect(screen.getByText('Kỷ lục mới!')).toBeTruthy();
    expect(screen.getByText('Tuyệt vời!')).toBeTruthy();
    expect(screen.getByText('bridge')).toBeTruthy();
    expect(screen.getByText('window')).toBeTruthy();

    fireEvent.click(screen.getByTestId('gk-replay-btn'));
    expect(onReplay).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId('gk-exit-btn'));
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('CartoonBackdrop ẩn mây ở chế độ eco', () => {
    const { container } = wrap(<CartoonBackdrop theme="sky-city" graphics={getGraphicsProfile('eco')} />);
    expect(container.querySelectorAll('.gk-cloud')).toHaveLength(0);
  });
});
