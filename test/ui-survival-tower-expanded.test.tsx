// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import EndlessGame from '@/components/games/endless/EndlessGame';
import { saveArenaAgeGroup } from '@/lib/games/pixelArenaMeta';
import type { RoundResult, UserStats, VocabWord } from '@/types/vocab';
import { emptyStats, makeWord } from './helpers';

const mockSound = vi.hoisted(() => ({
  playBossCorrectSound: vi.fn(),
  playBossStreakFanfare: vi.fn(),
  playBossWrongSound: vi.fn(),
  speakWord: vi.fn(),
}));

vi.mock('@/services/soundService', () => ({
  soundService: mockSound,
}));

const EXPANDED_WORDS: VocabWord[] = [
  makeWord('w-apple', 'apple', { vietnamese: 'quả táo' }),
  makeWord('w-tiger', 'tiger', { vietnamese: 'con hổ' }),
  makeWord('w-river', 'river', { vietnamese: 'dòng sông' }),
  makeWord('w-cloud', 'cloud', { vietnamese: 'đám mây' }),
  makeWord('w-castle', 'castle', { vietnamese: 'lâu đài' }),
  makeWord('w-planet', 'planet', { vietnamese: 'hành tinh' }),
  makeWord('w-forest', 'forest', { vietnamese: 'khu rừng' }),
  makeWord('w-bridge', 'bridge', { vietnamese: 'cây cầu' }),
  makeWord('w-island', 'island', { vietnamese: 'hòn đảo' }),
  makeWord('w-dragon', 'dragon', { vietnamese: 'con rồng' }),
  makeWord('w-garden', 'garden', { vietnamese: 'khu vườn' }),
  makeWord('w-mirror', 'mirror', { vietnamese: 'tấm gương' }),
];

const wrap = (ui: React.ReactElement) => render(<LocaleProvider>{ui}</LocaleProvider>);
const advance = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

const makeHandlers = () => ({
  onStatsUpdate: vi.fn<(s: UserStats) => void>(),
  onFinishRound: vi.fn<(r: RoundResult) => void>(),
  onExit: vi.fn(),
});

function findWordByDisplayedVi(container: HTMLElement): VocabWord {
  const text = container.textContent ?? '';
  const match = EXPANDED_WORDS.find((w) => text.includes(w.vietnamese));
  if (!match) {
    throw new Error(`Could not match any word Vietnamese meaning in: ${text}`);
  }
  return match;
}

function solveCurrentNormalStage() {
  const stage = screen.getByTestId('endless-playing');

  if (screen.queryByTestId('endless-mode-age-2')) {
    const vi = screen.getByTestId('endless-prompt-vi').textContent!.trim();
    const target = EXPANDED_WORDS.find((w) => w.vietnamese === vi)!;
    const input = screen.getByTestId('endless-type-input');
    fireEvent.change(input, { target: { value: target.word } });
    fireEvent.submit(input.closest('form')!);
    return;
  }

  if (screen.queryByTestId('tower-stage-phonics-gap')) {
    const target = findWordByDisplayedVi(screen.getByTestId('tower-stage-phonics-gap'));
    const container = screen.getByTestId('tower-stage-phonics-gap');
    const letterBoxes = Array.from(container.querySelectorAll('div')).filter(
      (el) => el.children.length === 0 && /^[a-z?]$/i.test((el.textContent ?? '').trim())
    );
    const missingIdx = letterBoxes.findIndex((el) => (el.textContent ?? '').trim() === '?');
    const missingLetter = target.word[missingIdx].toLowerCase();
    const options = [0, 1, 2, 3]
      .map((i) => screen.queryByTestId(`phonics-option-${i}`))
      .filter((el): el is HTMLElement => el !== null);
    const correctBtn = options.find(
      (btn) => (btn.getAttribute('data-letter') ?? '').toLowerCase() === missingLetter
    )!;
    fireEvent.click(correctBtn);
    return;
  }

  if (screen.queryByTestId('tower-stage-letter-scramble')) {
    const target = findWordByDisplayedVi(screen.getByTestId('tower-stage-letter-scramble'));
    const usedIndices = new Set<number>();
    const tiles = Array.from({ length: target.word.length }, (_, i) =>
      screen.getByTestId(`scramble-tile-${i}`)
    );
    for (const ch of target.word.toLowerCase()) {
      const idx = tiles.findIndex(
        (btn, i) => !usedIndices.has(i) && (btn.getAttribute('data-char') ?? '').toLowerCase() === ch
      );
      usedIndices.add(idx);
      fireEvent.click(tiles[idx]);
    }
    return;
  }

  if (screen.queryByTestId('tower-stage-context-cloze')) {
    const container = screen.getByTestId('tower-stage-context-cloze');
    const text = container.textContent ?? '';
    const target =
      EXPANDED_WORDS.find((w) => text.includes(w.vietnamese)) ??
      EXPANDED_WORDS.find((w) => text.includes(`Đây là ${w.word}.`))!;
    const choices = [0, 1, 2, 3]
      .map((i) => screen.queryByTestId(`cloze-choice-${i}`))
      .filter((el): el is HTMLElement => el !== null);
    const correctBtn = choices.find((btn) => btn.getAttribute('data-word') === target.word)!;
    fireEvent.click(correctBtn);
    return;
  }

  if (screen.queryByTestId('tower-stage-speed-tf')) {
    const container = screen.getByTestId('tower-stage-speed-tf');
    const text = container.textContent ?? '';
    const wordObj = EXPANDED_WORDS.find((w) => text.includes(w.word))!;
    const isMatch = text.includes(wordObj.vietnamese);
    fireEvent.click(screen.getByTestId(isMatch ? 'speed-tf-true' : 'speed-tf-false'));
    return;
  }

  if (screen.queryByTestId('tower-stage-quick-pairs')) {
    const lefts = [0, 1, 2].map((i) => screen.getByTestId(`pairs-left-${i}`));
    const rights = [0, 1, 2].map((i) => screen.getByTestId(`pairs-right-${i}`));
    for (const leftBtn of lefts) {
      const id = leftBtn.getAttribute('data-pair-id');
      const rightBtn = rights.find((r) => r.getAttribute('data-pair-id') === id)!;
      fireEvent.click(leftBtn);
      fireEvent.click(rightBtn);
    }
    return;
  }

  throw new Error(`Unhandled question stage: ${stage.innerHTML.slice(0, 200)}`);
}

function solveCurrentBossPrompt() {
  const bossStage = screen.getByTestId('tower-boss-stage');

  if (screen.queryByTestId('boss-choice-0')) {
    const target = findWordByDisplayedVi(bossStage);
    const choices = [0, 1, 2]
      .map((i) => screen.queryByTestId(`boss-choice-${i}`))
      .filter((el): el is HTMLElement => el !== null);
    const correctBtn = choices.find((btn) => btn.getAttribute('data-word') === target.word)!;
    fireEvent.click(correctBtn);
    return;
  }

  if (screen.queryByTestId('boss-tf-true')) {
    const text = bossStage.textContent ?? '';
    const wordObj = EXPANDED_WORDS.find((w) => text.includes(w.word))!;
    const isMatch = text.includes(wordObj.vietnamese);
    fireEvent.click(screen.getByTestId(isMatch ? 'boss-tf-true' : 'boss-tf-false'));
    return;
  }

  if (screen.queryByTestId('boss-letter-0')) {
    const target = findWordByDisplayedVi(bossStage);
    const letterBoxes = Array.from(bossStage.querySelectorAll('div')).filter(
      (el) => el.children.length === 0 && /^[a-z?]$/i.test((el.textContent ?? '').trim())
    );
    const missingIdx = letterBoxes.findIndex((el) => (el.textContent ?? '').trim() === '?');
    const missingLetter = target.word[missingIdx].toLowerCase();
    const options = [0, 1, 2, 3]
      .map((i) => screen.queryByTestId(`boss-letter-${i}`))
      .filter((el): el is HTMLElement => el !== null);
    const correctBtn = options.find(
      (btn) => (btn.getAttribute('data-letter') ?? '').toLowerCase() === missingLetter
    )!;
    fireEvent.click(correctBtn);
    return;
  }

  throw new Error('Unhandled boss prompt type');
}

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-04-10T10:00:00'));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('Tháp Sinh Tồn Pixel v2 — Expanded Mechanics, Skills, Boss & Relics', () => {
  it('hiển thị bộ chọn 3 chế độ ở Sảnh Đấu (endless, sprint-15, hard-words) và mặc định bật Đa dạng 8 dạng bài khi >= 8 từ', () => {
    const h = makeHandlers();
    const statsWithHard = {
      ...emptyStats(),
      mistypedWordIds: ['w-apple', 'w-tiger'],
    };
    wrap(<EndlessGame words={EXPANDED_WORDS} stats={statsWithHard} {...h} />);

    expect(screen.getByTestId('tower-mode-selector')).toBeTruthy();
    expect(screen.getByTestId('tower-mode-endless').getAttribute('data-selected')).toBe('true');
    expect(screen.getByTestId('tower-variety-toggle').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('tower-hard-words-count').textContent).toContain('2');

    // Chọn Sprint 15
    fireEvent.click(screen.getByTestId('tower-mode-sprint-15'));
    expect(screen.getByTestId('tower-mode-sprint-15').getAttribute('data-selected')).toBe('true');

    // Chọn Hard Words
    fireEvent.click(screen.getByTestId('tower-mode-hard-words'));
    expect(screen.getByTestId('tower-mode-hard-words').getAttribute('data-selected')).toBe('true');
  });

  it('hiển thị đúng Biome Đá Cổ ở Tầng 1 và cho phép tung kỹ năng Đóng Băng, Khiên Thành, Gợi ý 50/50', () => {
    saveArenaAgeGroup('endless', 2);
    const h = makeHandlers();
    wrap(<EndlessGame words={EXPANDED_WORDS} stats={emptyStats()} {...h} />);

    fireEvent.click(screen.getByTestId('endless-start-btn'));

    // Biome stone on Floor 1
    const playing = screen.getByTestId('endless-playing');
    expect(playing.getAttribute('data-biome')).toBe('stone');
    expect(screen.getByTestId('tower-biome-pill').textContent).toContain('Pháo Đài Đá Cổ');

    // Skill Bar ready (starting energy = 50)
    expect(screen.getByTestId('tower-skill-bar')).toBeTruthy();
    expect(screen.getByTestId('tower-energy-value').textContent).toBe('50/100');

    // 1. Cast Hint (costs 25 -> 25/100)
    fireEvent.click(screen.getByTestId('tower-skill-hint'));
    expect(screen.getByTestId('tower-energy-value').textContent).toBe('25/100');
    expect(screen.getByTestId('tower-skill-hint').getAttribute('data-ready')).toBe('false');

    // Answer Floor 1 & 2 to recharge energy (>= 50)
    solveCurrentNormalStage();
    advance(450);
    solveCurrentNormalStage();
    advance(450);

    // 2. Cast Freeze (costs 40) -> pauses countdown timer
    const freezeBtn = screen.getByTestId('tower-skill-freeze');
    expect(freezeBtn.getAttribute('data-ready')).toBe('true');
    fireEvent.click(freezeBtn);
    expect(screen.getByTestId('tower-skill-freeze').getAttribute('data-ready')).toBe('false');
    expect(screen.getByTestId('endless-playing').textContent).toContain('Đang Đóng Băng');

    // Advance 5.2s for freeze to wear off
    advance(5200);

    // Answer Floor 3 to recharge energy for Shield
    solveCurrentNormalStage();
    advance(450);

    // 3. Cast Shield (costs 50) -> shows tower-shield-indicator
    const shieldBtn = screen.getByTestId('tower-skill-shield');
    expect(shieldBtn.getAttribute('data-ready')).toBe('true');
    fireEvent.click(shieldBtn);
    expect(screen.getByTestId('tower-shield-indicator')).toBeTruthy();
  });

  it('vượt Tầng 1–4 gặp Mini-Boss Tầng 5 -> phá 3 khiên -> mở Cổ Vật -> chọn Cổ Vật cập nhật HUD và sang Biome Băng Giá Tầng 6', () => {
    saveArenaAgeGroup('endless', 2);
    const h = makeHandlers();
    wrap(<EndlessGame words={EXPANDED_WORDS} stats={emptyStats()} {...h} />);

    fireEvent.click(screen.getByTestId('endless-start-btn'));
    expect(screen.getByTestId('endless-playing').getAttribute('data-biome')).toBe('stone');

    // Clear Floors 1..4
    for (let floor = 1; floor <= 4; floor++) {
      expect(screen.getByTestId('endless-wave').textContent).toBe(`Tầng ${floor}`);
      solveCurrentNormalStage();
      advance(450);
    }

    // Floor 5: Mini-Boss with 3 shields
    expect(screen.getByTestId('endless-wave').textContent).toBe('Tầng 5');
    expect(screen.getByTestId('tower-boss-stage')).toBeTruthy();
    expect(screen.getByTestId('boss-shield-0').getAttribute('data-intact')).toBe('true');
    expect(screen.getByTestId('boss-shield-1').getAttribute('data-intact')).toBe('true');
    expect(screen.getByTestId('boss-shield-2').getAttribute('data-intact')).toBe('true');

    // Break all 3 Boss shields
    for (let strike = 0; strike < 3; strike++) {
      solveCurrentBossPrompt();
      advance(480);
    }

    // Relic Draft Modal opens!
    const relicModal = screen.getByTestId('tower-relic-modal');
    expect(relicModal).toBeTruthy();

    // Select the first drafted relic card
    const relicCard = relicModal.querySelector<HTMLButtonElement>('[data-testid^="tower-relic-card-"]')!;
    expect(relicCard).toBeTruthy();
    const selectedRelicId = relicCard.getAttribute('data-testid')!.replace('tower-relic-card-', '');
    fireEvent.click(relicCard);

    // Modal closes, HUD shows selected relic, Wave advances to Floor 6 (Frost Biome)
    expect(screen.queryByTestId('tower-relic-modal')).toBeNull();
    expect(screen.getByTestId('tower-hud-relics')).toBeTruthy();
    expect(screen.getByTestId(`tower-hud-relic-${selectedRelicId}`)).toBeTruthy();
    expect(screen.getByTestId('endless-wave').textContent).toBe('Tầng 6');
    expect(screen.getByTestId('endless-playing').getAttribute('data-biome')).toBe('frost');
  });
});
