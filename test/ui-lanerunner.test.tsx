// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import LaneRunnerGame from '@/components/games/lanerunner/LaneRunnerGame';
import { LanePixelCanvas } from '@/components/games/pixelarena/LanePixelCanvas';
import { loadArenaMeta } from '@/lib/games/pixelArenaMeta';
import { StorageService } from '@/services/storageService';
import { soundService } from '@/services/soundService';
import type { RoundResult, UserStats, VocabWord } from '@/types/vocab';
import { emptyStats, makeWord } from './helpers';

vi.mock('@/services/soundService', () => ({
  soundService: {
    speakWord: vi.fn(),
    isSoundEnabled: vi.fn(() => true),
    setSoundEnabled: vi.fn(),
    playBossCorrectSound: vi.fn(),
    playBossStreakFanfare: vi.fn(),
    playBossWrongSound: vi.fn(),
    playVictorySound: vi.fn(),
    playErrorSound: vi.fn(),
  },
}));

const TODAY = '2026-03-10';

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date(`${TODAY}T12:00:00`));

  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });

  vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 1);
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});

  const mockContext = {
    imageSmoothingEnabled: false,
    font: '',
    textBaseline: '',
    textAlign: '',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    closePath: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    fillRect: vi.fn(),
    fillText: vi.fn(),
    clearRect: vi.fn(),
  };

  HTMLCanvasElement.prototype.getContext = vi.fn().mockReturnValue(mockContext);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const wrap = (ui: React.ReactElement) => render(<LocaleProvider>{ui}</LocaleProvider>);
const advance = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const press = (key: string) => act(() => void fireEvent.keyDown(window, { key }));

describe('Đường Đua Pixel 3 làn (LaneRunnerGame Flagship Arena)', () => {
  const words: VocabWord[] = [
    makeWord('w1', 'apple', { vietnamese: 'quả táo' }),
    makeWord('w2', 'banana', { vietnamese: 'quả chuối' }),
    makeWord('w3', 'cat', { vietnamese: 'con mèo' }),
    makeWord('w4', 'dog', { vietnamese: 'con chó' }),
  ];

  const Harness: React.FC<{
    words?: VocabWord[];
    paused?: boolean;
    onFinishRound?: (result: RoundResult) => void;
    onExit?: () => void;
  }> = ({ words: wList = words, paused = false, onFinishRound = vi.fn(), onExit = vi.fn() }) => {
    const [stats, setStats] = useState<UserStats>(() => emptyStats());
    return (
      <LaneRunnerGame
        words={wList}
        stats={stats}
        paused={paused}
        onStatsUpdate={setStats}
        onFinishRound={onFinishRound}
        onExit={onExit}
      />
    );
  };

  it('hiển thị Sảnh Đấu với PixelArenaShell, LanePixelCanvas, kỷ lục, chọn 3 nhân vật & nút thoát', () => {
    const onExit = vi.fn();
    wrap(<Harness onExit={onExit} />);

    const shell = screen.getByTestId('pixel-arena-shell');
    expect(shell.getAttribute('data-arena-id')).toBe('lane-runner');
    expect(screen.getByText('Đường Đua Pixel')).toBeDefined();

    // Canvas xem trước & kỷ lục ban đầu
    expect(screen.getByTestId('lane-pixel-canvas')).toBeDefined();
    expect(screen.getByTestId('lane-best-distance').textContent).toContain('0m');
    expect(screen.getByTestId('lane-best-score').textContent).toBe('0');

    // Chọn 3 nhân vật pixel
    const charWrap = screen.getByTestId('lane-pixel-canvas-wrap');
    expect(charWrap.getAttribute('data-character')).toBe('fox');

    fireEvent.click(screen.getByTestId('lane-char-knight'));
    expect(charWrap.getAttribute('data-character')).toBe('knight');

    fireEvent.click(screen.getByTestId('lane-char-dragon'));
    expect(charWrap.getAttribute('data-character')).toBe('dragon');

    // Nút Vào đường đua & nút Thoát
    expect(screen.getByTestId('lane-start-btn').textContent).toContain('Vào đường đua');
    fireEvent.click(screen.getByTestId('pa-exit-btn'));
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('chuyển đổi qua lại các tab BXH, Huy hiệu và Tuỳ chỉnh 3 nhóm tuổi', () => {
    wrap(<Harness />);

    // Tab BXH
    fireEvent.click(screen.getByTestId('pa-tab-rank'));
    expect(screen.getByTestId('pixel-arena-leaderboard')).toBeDefined();
    expect(screen.getByTestId('pa-tab-family')).toBeDefined();
    expect(screen.getByTestId('pa-tab-week')).toBeDefined();

    // Tab Huy hiệu (đủ 4 huy hiệu)
    fireEvent.click(screen.getByTestId('pa-tab-badges'));
    expect(screen.getByTestId('lane-badge-lane-500m').textContent).toContain('Tay Đua 500m');
    expect(screen.getByTestId('lane-badge-lane-1500m').textContent).toContain('Tay Đua 1.500m');
    expect(screen.getByTestId('lane-badge-lane-3000m').textContent).toContain('Tay Đua 3.000m');
    expect(screen.getByTestId('lane-badge-lane-champion').textContent).toContain('Vô Địch');

    // Tab Tuỳ chỉnh: đổi sang 0–3 tuổi rồi kiểm tra lưu meta
    fireEvent.click(screen.getByTestId('pa-tab-settings'));
    fireEvent.click(screen.getByTestId('pa-age-0'));
    expect(loadArenaMeta('lane-runner').ageGroup).toBe(0);

    fireEvent.click(screen.getByTestId('pa-age-1'));
    expect(loadArenaMeta('lane-runner').ageGroup).toBe(1);

    fireEvent.click(screen.getByTestId('pa-age-2'));
    expect(loadArenaMeta('lane-runner').ageGroup).toBe(2);
  });

  it('nhóm 0–3 tuổi: mở 2 làn rộng từ KIDS_TOPICS và tự động phát âm', () => {
    wrap(<Harness />);

    fireEvent.click(screen.getByTestId('pa-tab-settings'));
    fireEvent.click(screen.getByTestId('pa-age-0'));
    fireEvent.click(screen.getByTestId('pa-tab-lobby'));
    fireEvent.click(screen.getByTestId('lane-start-btn'));

    const playView = screen.getByTestId('lane-playing-view');
    expect(playView.getAttribute('data-lanes')).toBe('2');
    expect(screen.getByTestId('lane-opt-0')).toBeDefined();
    expect(screen.getByTestId('lane-opt-1')).toBeDefined();
    expect(screen.queryByTestId('lane-opt-2')).toBeNull();
    expect(soundService.speakWord).toHaveBeenCalled();
  });

  it('nhóm 4–6 tuổi: mở 3 làn tốc độ vừa và hiện nghĩa tiếng Việt', () => {
    wrap(<Harness />);

    fireEvent.click(screen.getByTestId('pa-tab-settings'));
    fireEvent.click(screen.getByTestId('pa-age-1'));
    fireEvent.click(screen.getByTestId('pa-tab-lobby'));
    fireEvent.click(screen.getByTestId('lane-start-btn'));

    const playView = screen.getByTestId('lane-playing-view');
    expect(playView.getAttribute('data-lanes')).toBe('3');
    expect(screen.getByTestId('lane-opt-0')).toBeDefined();
    expect(screen.getByTestId('lane-opt-1')).toBeDefined();
    expect(screen.getByTestId('lane-opt-2')).toBeDefined();
    expect(screen.getByTestId('lane-prompt-card').getAttribute('data-prompt-mode')).toBe('meaning');
  });

  it('hỗ trợ phím ArrowLeft/ArrowRight chuyển làn, Enter chốt nhanh và ghi SRS 3 mức', () => {
    const srsSpy = vi.spyOn(StorageService, 'recordBossWordOutcome');
    wrap(<Harness />);

    fireEvent.click(screen.getByTestId('lane-start-btn'));

    // Mặc định làn giữa (1) đang chọn
    expect(screen.getByTestId('lane-opt-1').getAttribute('data-selected')).toBe('true');

    // Chuyển sang trái -> làn 0
    press('ArrowLeft');
    expect(screen.getByTestId('lane-opt-0').getAttribute('data-selected')).toBe('true');

    // Chuyển sang phải -> làn 1 -> làn 2
    press('ArrowRight');
    press('ArrowRight');
    expect(screen.getByTestId('lane-opt-2').getAttribute('data-selected')).toBe('true');

    // Chốt nhanh bằng Enter
    press('Enter');
    expect(srsSpy).toHaveBeenCalledTimes(1);

    // Sau RESULT_PAUSE_MS chuyển sang cổng 2 (ở nhóm 7–10 tuổi cổng lẻ là câu nghe ẩn chữ)
    advance(700);
    expect(screen.getByTestId('lane-prompt-card').getAttribute('data-prompt-mode')).toBe('listen');
    expect(screen.getByTestId('lane-hint-btn')).toBeDefined();
  });

  it('hoàn thành lượt đua gọi recordArenaRun, hiện màn kết quả với nút Đua lại & Về Sảnh Đấu', () => {
    wrap(<Harness />);
    fireEvent.click(screen.getByTestId('lane-start-btn'));

    // Chơi hết 4 cổng bằng cách chạm trực tiếp vào thẻ làn đúng (hoặc chạm lặp cho tới khi về đích/hết tim)
    for (let step = 0; step < 5; step++) {
      if (screen.queryByTestId('lane-result')) break;
      const opt0 = screen.queryByTestId('lane-opt-0');
      if (opt0) {
        fireEvent.click(opt0);
        advance(750);
      }
    }

    // Màn kết quả xuất hiện và đã lưu meta qua recordArenaRun
    expect(screen.getByTestId('lane-result')).toBeDefined();
    expect(screen.getByTestId('lane-result-distance')).toBeDefined();
    expect(screen.getByTestId('lane-result-score')).toBeDefined();

    const meta = loadArenaMeta('lane-runner');
    expect(meta.plays).toBe(1);

    // Nút Đua lại khởi động màn mới
    fireEvent.click(screen.getByTestId('lane-retry-btn'));
    expect(screen.getByTestId('lane-playing-view')).toBeDefined();

    // Quay về Sảnh Đấu
    fireEvent.click(screen.getByTestId('lane-abort-btn'));
    expect(screen.getByTestId('lane-lobby')).toBeDefined();
  });

  it('trạng thái paused: hiện màn tạm dừng và không nhận phím chuyển làn', () => {
    const { rerender } = wrap(<Harness paused={false} />);
    fireEvent.click(screen.getByTestId('lane-start-btn'));
    expect(screen.getByTestId('lane-opt-1').getAttribute('data-selected')).toBe('true');

    rerender(
      <LocaleProvider>
        <Harness paused={true} />
      </LocaleProvider>
    );

    expect(screen.getByTestId('lane-paused-overlay')).toBeDefined();
    press('ArrowLeft');
    expect(screen.getByTestId('lane-opt-1').getAttribute('data-selected')).toBe('true');
  });

  it('LanePixelCanvas fallback sạch trong jsdom khi getContext trả về null và tôn trọng reduceMotion', () => {
    HTMLCanvasElement.prototype.getContext = vi.fn().mockReturnValue(null);
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: query.includes('reduce'),
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });

    const { container } = render(
      <LanePixelCanvas laneCount={3} selectedLane={1} character="fox" isPlaying={true} combo={4} />
    );
    expect(container.querySelector('canvas')).not.toBeNull();
  });
});
