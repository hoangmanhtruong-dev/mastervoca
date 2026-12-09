// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import LaneRunnerGame from '@/components/games/lanerunner/LaneRunnerGame';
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

const TEN_PLUS_WORDS: VocabWord[] = [
  makeWord('w1', 'apple', { vietnamese: 'quả táo', example: 'I eat an apple every day.' }),
  makeWord('w2', 'banana', { vietnamese: 'quả chuối', example: 'A monkey eats a banana.' }),
  makeWord('w3', 'cat', { vietnamese: 'con mèo', example: 'The cat sleeps on the mat.' }),
  makeWord('w4', 'dog', { vietnamese: 'con chó', example: 'My dog runs very fast.' }),
  makeWord('w5', 'elephant', { vietnamese: 'con voi', example: 'An elephant has a long trunk.' }),
  makeWord('w6', 'flower', { vietnamese: 'bông hoa', example: 'This flower is yellow.' }),
  makeWord('w7', 'guitar', { vietnamese: 'đàn ghi-ta', example: 'She plays the guitar well.' }),
  makeWord('w8', 'house', { vietnamese: 'ngôi nhà', example: 'Our house has a garden.' }),
  makeWord('w9', 'island', { vietnamese: 'hòn đảo', example: 'We sailed to a small island.' }),
  makeWord('w10', 'jungle', { vietnamese: 'rừng rậm', example: 'Tigers live in the jungle.' }),
  makeWord('w11', 'kite', { vietnamese: 'con diều', example: 'The kite flies high in the sky.' }),
  makeWord('w12', 'lemon', { vietnamese: 'quả chanh', example: 'A lemon tastes very sour.' }),
];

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

const Harness: React.FC<{
  words?: VocabWord[];
  initialStats?: UserStats;
  onFinishRound?: (result: RoundResult) => void;
  onExit?: () => void;
}> = ({
  words = TEN_PLUS_WORDS,
  initialStats,
  onFinishRound = vi.fn(),
  onExit = vi.fn(),
}) => {
  const [stats, setStats] = useState<UserStats>(() => initialStats ?? emptyStats());
  return (
    <LaneRunnerGame
      words={words}
      stats={stats}
      paused={false}
      onStatsUpdate={setStats}
      onFinishRound={onFinishRound}
      onExit={onExit}
    />
  );
};

/** Tìm nút làn đúng cho cổng lane-choice (dựa vào nghĩa tiếng Việt trong prompt card). */
function findCorrectLaneButtonForMeaning(words: readonly VocabWord[]): HTMLElement | null {
  const promptText = screen.getByTestId('lane-prompt-card').textContent ?? '';
  const target = words.find((w) => promptText.includes(w.vietnamese));
  if (!target) return null;

  for (let i = 0; i < 3; i++) {
    const btn = screen.queryByTestId(`lane-opt-${i}`);
    if (btn && btn.textContent?.toLowerCase().includes(target.word.toLowerCase())) {
      return btn;
    }
  }
  return null;
}

/** Tìm nút làn sai cho cổng lane-choice. */
function findWrongLaneButtonForMeaning(words: readonly VocabWord[]): HTMLElement | null {
  const promptText = screen.getByTestId('lane-prompt-card').textContent ?? '';
  const target = words.find((w) => promptText.includes(w.vietnamese));
  if (!target) return null;

  for (let i = 0; i < 3; i++) {
    const btn = screen.queryByTestId(`lane-opt-${i}`);
    if (btn && !btn.textContent?.toLowerCase().includes(target.word.toLowerCase())) {
      return btn;
    }
  }
  return null;
}

/** Giải quyết 1 câu bất kỳ trong Checkpoint Sprint (lane-choice, tf-split, phonics-gate). */
function answerCheckpointStepCorrectly(words: readonly VocabWord[]) {
  const promptText = screen.getByTestId('lane-prompt-card').textContent ?? '';

  // 1) tf-split: có ký tự ↔ giữa từ và nghĩa
  if (promptText.includes('↔')) {
    const matchedWord = words.find((w) =>
      new RegExp(`\\b${w.word}\\b`, 'i').test(promptText)
    );
    const isMatch = Boolean(matchedWord && promptText.includes(matchedWord.vietnamese));
    fireEvent.click(screen.getByTestId(isMatch ? 'lane-opt-0' : 'lane-opt-1'));
    return;
  }

  // 2) lane-choice: khớp chính xác từ trong options
  const exactBtn = findCorrectLaneButtonForMeaning(words);
  if (exactBtn) {
    fireEvent.click(exactBtn);
    return;
  }

  // 3) phonics-gate: mỗi option là 1 chữ cái đơn, tìm chữ có trong từ mục tiêu
  const target = words.find((w) => promptText.includes(w.vietnamese));
  if (target) {
    for (let i = 0; i < 3; i++) {
      const btn = screen.queryByTestId(`lane-opt-${i}`);
      if (!btn) continue;
      // Lấy chữ cái đáp án (bỏ nhãn "Làn X" và "Đang chọn")
      const cleaned = (btn.textContent ?? '')
        .replace(/Làn\s*\d+/gi, '')
        .replace(/Đang chọn/gi, '')
        .trim()
        .toLowerCase();
      if (cleaned.length === 1 && target.word.toLowerCase().includes(cleaned)) {
        fireEvent.click(btn);
        return;
      }
    }
  }

  // Fallback an toàn
  fireEvent.click(screen.getByTestId('lane-opt-0'));
}

describe('Đường Đua Grand Prix Pixel v2 (LaneRunnerGame v2 UI)', () => {
  it('hiển thị bộ chọn 3 chế độ (Grand Prix 1.500m mặc định, Endless, Hard Words) và cho phép chuyển đổi', () => {
    const statsWithHard = emptyStats();
    statsWithHard.mistypedWordIds = ['w1', 'w2', 'w3'];
    wrap(<Harness initialStats={statsWithHard} />);

    expect(screen.getByTestId('lane-mode-selector')).toBeDefined();
    expect(screen.getByTestId('lane-mode-grand-prix-1500').getAttribute('data-selected')).toBe('true');
    expect(screen.getByTestId('lane-hard-words-count').textContent).toContain('3 từ');

    // Chuyển sang Đua Vô Tận (endless)
    fireEvent.click(screen.getByTestId('lane-mode-endless'));
    expect(screen.getByTestId('lane-mode-endless').getAttribute('data-selected')).toBe('true');
    expect(screen.getByTestId('lane-mode-grand-prix-1500').getAttribute('data-selected')).toBe('false');

    fireEvent.click(screen.getByTestId('lane-start-btn'));
    expect(screen.getByTestId('lane-playing-view').getAttribute('data-race-mode')).toBe('endless');

    // Về sảnh và chọn Ôn Từ Khó (hard-words)
    fireEvent.click(screen.getByTestId('lane-abort-btn'));
    fireEvent.click(screen.getByTestId('lane-mode-hard-words'));
    expect(screen.getByTestId('lane-mode-hard-words').getAttribute('data-selected')).toBe('true');

    fireEvent.click(screen.getByTestId('lane-start-btn'));
    expect(screen.getByTestId('lane-playing-view').getAttribute('data-race-mode')).toBe('hard-words');
  });

  it('hiển thị đúng Biome ban đầu (data-lane-biome="neon"), LaneTopHud và LanePowerupBar', () => {
    wrap(<Harness />);
    fireEvent.click(screen.getByTestId('lane-start-btn'));

    const playView = screen.getByTestId('lane-playing-view');
    expect(playView.getAttribute('data-lane-biome')).toBe('neon');
    expect(screen.getByTestId('lane-biome-pill').textContent).toContain('Phố Đêm Neon');
    expect(screen.getByTestId('lane-checkpoint-indicator').textContent).toContain('500m');
    expect(screen.getByTestId('lane-powerup-bar')).toBeDefined();
    expect(screen.getByTestId('lane-energy-value').textContent).toBe('50/100');
  });

  it('kích hoạt Power-up Khiên (shield) chặn 1 lần chọn sai không mất tim', () => {
    wrap(<Harness />);
    fireEvent.click(screen.getByTestId('lane-start-btn'));

    const shieldBtn = screen.getByTestId('lane-powerup-shield');
    fireEvent.click(shieldBtn);

    expect(shieldBtn.getAttribute('data-active')).toBe('true');
    expect(screen.getByTestId('lane-shield-indicator')).toBeDefined();
    expect(screen.getByTestId('lane-energy-value').textContent).toBe('10/100');

    // Chọn làn sai -> Khiên hấp thụ va chạm, vẫn giữ nguyên 3/3 tim
    const wrongBtn = findWrongLaneButtonForMeaning(TEN_PLUS_WORDS);
    expect(wrongBtn).not.toBeNull();
    fireEvent.click(wrongBtn!);

    expect(screen.getByTestId('lane-lives').getAttribute('aria-label')).toContain('Còn 3 trên 3 tim');
    expect(screen.queryByTestId('lane-shield-indicator')).toBeNull();
  });

  it('kích hoạt Power-up Nam Châm (magnet) loại 1 làn sai và Phanh Chậm (brake) làm chậm cổng', () => {
    wrap(<Harness />);
    fireEvent.click(screen.getByTestId('lane-start-btn'));

    // Kích hoạt Nam Châm (cost 35, từ 50 -> 15)
    const magnetBtn = screen.getByTestId('lane-powerup-magnet');
    fireEvent.click(magnetBtn);
    expect(magnetBtn.getAttribute('data-active')).toBe('true');
    expect(screen.getByTestId('lane-energy-value').textContent).toBe('15/100');

    // Đúng 1 làn bị loại (data-magnet-eliminated="true") trên cổng 3 làn
    const eliminatedButtons = [0, 1, 2]
      .map((i) => screen.getByTestId(`lane-opt-${i}`))
      .filter((btn) => btn.getAttribute('data-magnet-eliminated') === 'true');
    expect(eliminatedButtons).toHaveLength(1);
    expect((eliminatedButtons[0] as HTMLButtonElement).disabled).toBe(true);

    // Trả lời đúng cổng 0 để nạp lại năng lượng (+25 -> 40)
    const rightBtn = findCorrectLaneButtonForMeaning(TEN_PLUS_WORDS);
    expect(rightBtn).not.toBeNull();
    fireEvent.click(rightBtn!);
    advance(700);

    // Kích hoạt Phanh Thời Gian (cost 30, từ 40 -> 10)
    const brakeBtn = screen.getByTestId('lane-powerup-brake');
    fireEvent.click(brakeBtn);
    expect(brakeBtn.getAttribute('data-active')).toBe('true');
    expect(screen.getByTestId('lane-energy-value').textContent).toBe('10/100');
  });

  it('vượt mốc 500m kích hoạt Checkpoint Sprint 3 câu rồi mở Trạm Pit-Stop và gắn chip nâng cấp lên HUD', () => {
    wrap(<Harness />);
    fireEvent.click(screen.getByTestId('lane-start-btn'));

    // Bật Nitro x2 (cost 50) ở Cổng 0 rồi chọn làn đúng -> 1 cổng vượt ngay mốc 500m!
    fireEvent.click(screen.getByTestId('lane-powerup-nitro'));
    expect(screen.getByTestId('lane-powerup-nitro').getAttribute('data-active')).toBe('true');

    const rightGate0 = findCorrectLaneButtonForMeaning(TEN_PLUS_WORDS);
    expect(rightGate0).not.toBeNull();
    fireEvent.click(rightGate0!);
    advance(700);

    // Đã sang Biome Sa Mạc Cát Vàng (>= 500m) và vào Checkpoint Sprint 3 câu
    expect(screen.getByTestId('lane-playing-view').getAttribute('data-lane-biome')).toBe('canyon');
    expect(screen.getByTestId('lane-prompt-card').getAttribute('data-gate-type')).toBe('checkpoint-sprint');

    // Trả lời hết 3 câu của Checkpoint Sprint
    for (let step = 0; step < 3; step++) {
      answerCheckpointStepCorrectly(TEN_PLUS_WORDS);
      advance(700);
    }

    // Trạm Pit-Stop Modal mở ra với 3 thẻ nâng cấp xe
    const pitStopModal = screen.getByTestId('lane-pitstop-modal');
    expect(pitStopModal).toBeDefined();

    const upgradeButtons = Array.from(
      pitStopModal.querySelectorAll<HTMLButtonElement>('[data-testid^="lane-upgrade-card-"]')
    );
    expect(upgradeButtons).toHaveLength(3);

    // Chọn nâng cấp đầu tiên
    const firstTestId = upgradeButtons[0].getAttribute('data-testid')!;
    const chosenUpgradeId = firstTestId.replace('lane-upgrade-card-', '');
    fireEvent.click(upgradeButtons[0]);

    // Pit-Stop đóng lại và chip nâng cấp hiện trên LaneTopHud
    expect(screen.queryByTestId('lane-pitstop-modal')).toBeNull();
    expect(screen.getByTestId(`lane-hud-upgrade-${chosenUpgradeId}`)).toBeDefined();
  });
});
