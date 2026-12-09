// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import { KidsMode } from '@/components/kids/KidsMode';
import { AppShell } from '@/components/layout/AppShell';
import { KIDS_TOPICS } from '@/data/kidsData';
import { buildMemoryDeck, findKidsTopic } from '@/lib/learning/kids';
import { mulberry32 } from '@/lib/core/rng';
import { soundService } from '@/services/soundService';
import { StorageService } from '@/services/storageService';
import { emptyStats } from './helpers';

vi.mock('@/services/soundService', () => ({
  soundService: { setSoundEnabled: vi.fn(), speakWord: vi.fn(), playHitSound: vi.fn(), playErrorSound: vi.fn(), playVictorySound: vi.fn() },
}));

const speak = soundService.speakWord as Mock;
const lastSpoken = () => speak.mock.calls.at(-1)![0] as string;

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const mount = (extra: Partial<React.ComponentProps<typeof KidsMode>> = {}) => {
  const onExit = vi.fn();
  const onStatsUpdate = vi.fn();
  render(
    <LocaleProvider>
      <KidsMode stats={emptyStats()} onStatsUpdate={onStatsUpdate} onExit={onExit} {...extra} />
    </LocaleProvider>
  );
  return { onExit, onStatsUpdate };
};

const openTopic = (title: string, activity: 'cards' | 'listen' | 'memory') => {
  fireEvent.click(screen.getByRole('button', { name: title }));
  fireEvent.click(screen.getByTestId(`kids-activity-${activity}`));
};

describe('Bé học: danh sách và điều hướng', () => {
  it('hiện mọi chủ đề, chỉ có nút chạm, không có ô nhập chữ', () => {
    mount();
    expect(screen.getAllByTestId('kids-topic')).toHaveLength(KIDS_TOPICS.length);
    expect(document.querySelectorAll('input, textarea').length).toBe(0);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Bé học');
  });

  it('vào chủ đề thấy 3 hoạt động; nút quay lại về danh sách', () => {
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'Thú cưng & Nông trại' }));
    expect(screen.getByTestId('kids-activity-cards')).toBeTruthy();
    expect(screen.getByTestId('kids-activity-listen')).toBeTruthy();
    expect(screen.getByTestId('kids-activity-memory')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Quay lại' }));
    expect(screen.getAllByTestId('kids-topic').length).toBe(KIDS_TOPICS.length);
  });

  it('giao diện tiếng Anh dùng tên chủ đề tiếng Anh và ẩn nghĩa tiếng Việt', () => {
    localStorage.setItem('study_voca_locale', 'en');
    mount();
    return screen.findByRole('button', { name: 'Pets & Farm' }).then((b) => {
      fireEvent.click(b);
      fireEvent.click(screen.getByTestId('kids-activity-cards'));
      expect(screen.queryByText('con chó')).toBeNull();
    });
  });

  it('tổng sao và sao từng chủ đề lấy từ dữ liệu đã lưu', () => {
    mount({ stats: emptyStats({ kids: { pets: { cards: 1, listen: 3 } } }) });
    expect(screen.getByTestId('kids-total-stars').textContent).toContain('4');
  });
});

describe('Bé học: Xem & nghe', () => {
  it('tự đọc từ đầu tiên chậm rãi, đi hết các từ rồi nhận 1 sao và lưu lại', () => {
    mount();
    openTopic('Thú cưng & Nông trại', 'cards');
    const pets = findKidsTopic('pets')!;
    expect(speak).toHaveBeenLastCalledWith(pets.words[0].word, 'en-US', 0.75);
    expect(screen.getByTestId('kids-word').textContent).toBe(pets.words[0].word);

    fireEvent.click(screen.getByRole('button', { name: 'Từ tiếp theo' }));
    expect(screen.getByTestId('kids-word').textContent).toBe(pets.words[1].word);
    expect(lastSpoken()).toBe(pets.words[1].word);
    fireEvent.click(screen.getByRole('button', { name: 'Từ trước' }));
    expect(screen.getByTestId('kids-word').textContent).toBe(pets.words[0].word);

    speak.mockClear();
    fireEvent.click(screen.getByTestId('kids-card'));
    expect(lastSpoken()).toBe(pets.words[0].word);

    for (let i = 0; i < pets.words.length - 1; i++) fireEvent.click(screen.getByRole('button', { name: 'Từ tiếp theo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Xong' }));
    expect(screen.getByTestId('kids-result')).toBeTruthy();
    expect(StorageService.getStats().kids!.pets.cards).toBe(1);
  });

  it('phím mũi tên chuyển từ', () => {
    mount();
    openTopic('Thú cưng & Nông trại', 'cards');
    const pets = findKidsTopic('pets')!;
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(screen.getByTestId('kids-word').textContent).toBe(pets.words[1].word);
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(screen.getByTestId('kids-word').textContent).toBe(pets.words[0].word);
  });
});

describe('Bé học: Nghe & chọn', () => {
  const pickByName = (name: string) => screen.getAllByTestId('kids-choice').find((b) => b.getAttribute('aria-label') === name)!;
  const pickWrong = (target: string) => screen.getAllByTestId('kids-choice').find((b) => b.getAttribute('aria-label') !== target)!;

  it('chọn đúng cả 6 vòng ngay lần đầu được 3 sao', () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockImplementation(mulberry32(11));
    mount();
    openTopic('Thú cưng & Nông trại', 'listen');
    for (let round = 0; round < 6; round++) {
      expect(screen.getAllByTestId('kids-choice')).toHaveLength(3);
      fireEvent.click(pickByName(lastSpoken()));
      act(() => {
        vi.advanceTimersByTime(1000);
      });
    }
    expect(screen.getByTestId('kids-result')).toBeTruthy();
    expect(within(screen.getByTestId('kids-result')).getByRole('img', { name: '3 sao' })).toBeTruthy();
    expect(StorageService.getStats().kids!.pets.listen).toBe(3);
    expect((soundService.playErrorSound as Mock).mock.calls.length).toBe(0);
  });

  it('chọn sai chỉ rung và đọc lại, không qua vòng; làm sai 3 vòng thì còn 2 sao', () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockImplementation(mulberry32(5));
    mount();
    openTopic('Thú cưng & Nông trại', 'listen');
    for (let round = 0; round < 6; round++) {
      const target = lastSpoken();
      if (round < 3) {
        speak.mockClear();
        fireEvent.click(pickWrong(target));
        expect(lastSpoken()).toBe(target); // đọc lại đúng từ
        expect(screen.queryByTestId('kids-result')).toBeNull();
        // bấm lại lựa chọn sai đó không làm gì thêm
        expect(pickWrong(target)).toBeTruthy();
      }
      fireEvent.click(pickByName(target));
      act(() => {
        vi.advanceTimersByTime(1000);
      });
    }
    expect((soundService.playErrorSound as Mock).mock.calls.length).toBe(3);
    expect(within(screen.getByTestId('kids-result')).getByRole('img', { name: '2 sao' })).toBeTruthy();
    expect(StorageService.getStats().kids!.pets.listen).toBe(2);
  });
});

describe('Bé học: Lật hình', () => {
  const setup = () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockImplementation(mulberry32(7));
    const topic = findKidsTopic('fruits')!;
    const deck = buildMemoryDeck(topic, mulberry32(7)); // cùng seed => cùng bộ bài với component
    mount();
    openTopic('Trái cây', 'memory');
    return { deck, cards: screen.getAllByTestId('kids-memory-card') };
  };
  const flipTwo = (cards: HTMLElement[], i: number, j: number) => {
    fireEvent.click(cards[i]);
    fireEvent.click(cards[j]);
  };

  it('lật hai thẻ khác nhau thì úp lại sau một lúc', () => {
    const { deck, cards } = setup();
    const j = deck.findIndex((c, n) => n > 0 && c.word.id !== deck[0].word.id);
    flipTwo(cards, 0, j);
    expect(cards[0].getAttribute('data-up')).toBe('true');
    expect(cards[j].getAttribute('data-up')).toBe('true');
    act(() => {
      vi.advanceTimersByTime(950);
    });
    expect(cards[0].getAttribute('data-up')).toBe('false');
    expect(cards[j].getAttribute('data-up')).toBe('false');
  });

  it('lật thẻ nào cũng đọc to từ đó', () => {
    const { deck, cards } = setup();
    fireEvent.click(cards[2]);
    expect(speak).toHaveBeenLastCalledWith(deck[2].word.word, 'en-US', 0.75);
  });

  it('tìm đủ 4 cặp thì thắng với 3 sao khi không lật nhầm', () => {
    const { deck, cards } = setup();
    for (const wordId of [...new Set(deck.map((c) => c.word.id))]) {
      const idx = deck.map((c, n) => (c.word.id === wordId ? n : -1)).filter((n) => n >= 0);
      flipTwo(cards, idx[0], idx[1]);
      act(() => {
        vi.advanceTimersByTime(600);
      });
      expect(cards[idx[0]].getAttribute('data-up')).toBe('true');
    }
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(within(screen.getByTestId('kids-result')).getByRole('img', { name: '3 sao' })).toBeTruthy();
    expect(StorageService.getStats().kids!.fruits.memory).toBe(3);
  });

  it('không lật được thẻ thứ ba khi hai thẻ đang mở', () => {
    const { deck, cards } = setup();
    const j = deck.findIndex((c, n) => n > 0 && c.word.id !== deck[0].word.id);
    const k = deck.findIndex((_, n) => n !== 0 && n !== j);
    flipTwo(cards, 0, j);
    fireEvent.click(cards[k]);
    expect(cards[k].getAttribute('data-up')).toBe('false');
  });
});

describe('Bé học: cổng phụ huynh', () => {
  const sum = () => {
    const [a, b] = screen.getByTestId('parent-question').textContent!.replace(' = ?', '').split(' + ').map(Number);
    return a + b;
  };

  it('giải đúng phép cộng mở Góc phụ huynh (trả lời sai thì đổi câu và ở lại); thoát Bé học từ Góc phụ huynh', () => {
    const { onExit } = mount();
    fireEvent.click(screen.getByRole('button', { name: 'Dành cho phụ huynh' }));
    const gate = screen.getByRole('dialog', { name: 'Dành cho phụ huynh' });
    const wrong = within(gate).getAllByRole('button').find((b) => /^\d+$/.test(b.textContent ?? '') && Number(b.textContent) !== sum())!;
    fireEvent.click(wrong);
    expect(onExit).not.toHaveBeenCalled();
    expect(within(gate).getByRole('status').textContent).toContain('Chưa đúng');
    const right = within(gate).getAllByRole('button').find((b) => /^\d+$/.test(b.textContent ?? '') && Number(b.textContent) === sum())!;
    fireEvent.click(right);
    expect(onExit).not.toHaveBeenCalled();
    const panel = screen.getByRole('dialog', { name: 'Góc phụ huynh' });
    fireEvent.click(within(panel).getByRole('button', { name: /Thoát chế độ Bé học/ }));
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('đóng cổng bằng nút Đóng thì vẫn ở chế độ Bé học', () => {
    const { onExit } = mount();
    fireEvent.click(screen.getByRole('button', { name: 'Dành cho phụ huynh' }));
    fireEvent.click(screen.getByRole('button', { name: 'Đóng' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onExit).not.toHaveBeenCalled();
  });
});

describe('lối vào Bé học', () => {
  it('thanh điều hướng chính có mục Bé học gọi onOpenKids', () => {
    const onOpenKids = vi.fn();
    render(
      <LocaleProvider>
        <AppShell
          view="dashboard"
          onChangeView={() => {}}
          stats={emptyStats()}
          isPro={false}
          signedIn={false}
          hardCount={0}
          onOpenStats={() => {}}
          onOpenSettings={() => {}}
          onOpenPaywall={() => {}}
          onOpenAccount={() => {}}
          onOpenKids={onOpenKids}
        >
          <div />
        </AppShell>
      </LocaleProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: /Bé học/ }));
    expect(onOpenKids).toHaveBeenCalledTimes(1);
  });
});
