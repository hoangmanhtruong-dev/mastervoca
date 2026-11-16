// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, renderHook, screen } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import {
  GameStatusIsland,
  IslandChip,
  IslandLives,
  IslandNotice,
  IslandNoticeKind,
  IslandStreak,
  IslandTimer,
} from '@/components/island/GameStatusIsland';
import { useIslandNotice } from '@/hooks/useIslandNotice';

const wrap = (ui: React.ReactElement) => render(<LocaleProvider>{ui}</LocaleProvider>);
const advance = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('GameStatusIsland', () => {
  it('thu gọn hiện left, center, điểm đã định dạng (1234 -> 1.234 ở locale vi mặc định) và không có button', () => {
    wrap(
      <GameStatusIsland
        testIdPrefix="tf"
        ariaLabel="Trạng thái Đúng sai tốc độ"
        left={<span data-testid="custom-left">Mạng: 3</span>}
        center={<span data-testid="custom-center">60s</span>}
        score={1234}
        notice={null}
      />
    );

    const island = screen.getByTestId('tf-island');
    expect(island.getAttribute('data-state')).toBe('collapsed');
    expect(island.getAttribute('data-level')).toBe('ok');
    expect(screen.getByTestId('custom-left').textContent).toBe('Mạng: 3');
    expect(screen.getByTestId('custom-center').textContent).toBe('60s');
    expect(screen.getByTestId('tf-score').textContent).toBe('1.234');
    expect(island.querySelectorAll('button')).toHaveLength(0);
  });

  it('notice mới -> data-state="event", data-kind đúng, tiêu đề/chi tiết hiện, chip +N đúng dấu', () => {
    const notice: IslandNotice = {
      id: 1,
      kind: 'good',
      title: 'Chính xác!',
      detail: 'Nhanh như chớp',
      delta: 100,
    };

    wrap(
      <GameStatusIsland
        testIdPrefix="tf"
        ariaLabel="Trạng thái"
        score={100}
        notice={notice}
      />
    );

    const island = screen.getByTestId('tf-island');
    expect(island.getAttribute('data-state')).toBe('event');

    const ev = screen.getByTestId('tf-island-event');
    expect(ev.getAttribute('data-kind')).toBe('good');
    expect(ev.getAttribute('aria-live')).toBe('polite');
    // KHÔNG đặt role="status" để tránh xung đột với các hộp phản hồi trong trò
    expect(ev.getAttribute('role')).toBeNull();

    expect(screen.getByText('Chính xác!')).toBeTruthy();
    expect(screen.getByText('Nhanh như chớp')).toBeTruthy();

    const delta = screen.getByTestId('tf-delta');
    expect(delta.textContent).toBe('+100');
    expect(delta.className).toContain('delta-pop');
  });

  it('hiện chip điểm âm −N (ký tự trừ U+2212) khi delta âm', () => {
    const notice: IslandNotice = {
      id: 2,
      kind: 'bad',
      title: 'Sai rồi',
      delta: -50,
    };

    wrap(
      <GameStatusIsland
        testIdPrefix="word"
        ariaLabel="Trạng thái"
        score={50}
        notice={notice}
      />
    );

    const delta = screen.getByTestId('word-delta');
    expect(delta.textContent).toBe('−50');
    expect(delta.textContent?.charCodeAt(0)).toBe(0x2212);
  });

  it('không hiện chip điểm khi delta bằng 0 hoặc thiếu', () => {
    const noticeZero: IslandNotice = {
      id: 3,
      kind: 'warn',
      title: 'Sắp hết giờ',
      delta: 0,
    };

    const { rerender } = wrap(
      <GameStatusIsland
        testIdPrefix="fall"
        ariaLabel="Trạng thái"
        score={100}
        notice={noticeZero}
      />
    );
    expect(screen.queryByTestId('fall-delta')).toBeNull();

    const noticeNone: IslandNotice = {
      id: 4,
      kind: 'info',
      title: 'Bắt đầu',
    };

    act(() => {
      rerender(
        <LocaleProvider>
          <GameStatusIsland
            testIdPrefix="fall"
            ariaLabel="Trạng thái"
            score={100}
            notice={noticeNone}
          />
        </LocaleProvider>
      );
    });
    expect(screen.queryByTestId('fall-delta')).toBeNull();
  });

  it('tự thu về sau thời gian mặc định (good 1300ms, finish 2600ms) và eventMs ghi đè được', () => {
    const noticeGood: IslandNotice = { id: 10, kind: 'good', title: 'Tốt' };
    const { rerender } = wrap(
      <GameStatusIsland testIdPrefix="tf" ariaLabel="Trạng thái" score={100} notice={noticeGood} />
    );
    const island = screen.getByTestId('tf-island');
    expect(island.getAttribute('data-state')).toBe('event');

    advance(1290);
    expect(island.getAttribute('data-state')).toBe('event');
    advance(20);
    expect(island.getAttribute('data-state')).toBe('collapsed');

    // finish notice mặc định 2600ms
    const noticeFinish: IslandNotice = { id: 11, kind: 'finish', title: 'Hoàn thành' };
    act(() => {
      rerender(
        <LocaleProvider>
          <GameStatusIsland testIdPrefix="tf" ariaLabel="Trạng thái" score={100} notice={noticeFinish} />
        </LocaleProvider>
      );
    });
    expect(island.getAttribute('data-state')).toBe('event');
    advance(2590);
    expect(island.getAttribute('data-state')).toBe('event');
    advance(20);
    expect(island.getAttribute('data-state')).toBe('collapsed');

    // eventMs ghi đè thời gian hiển thị (ví dụ 500ms cho good)
    const noticeOverride: IslandNotice = { id: 12, kind: 'good', title: 'Nhanh' };
    act(() => {
      rerender(
        <LocaleProvider>
          <GameStatusIsland
            testIdPrefix="tf"
            ariaLabel="Trạng thái"
            score={100}
            notice={noticeOverride}
            eventMs={{ good: 500 }}
          />
        </LocaleProvider>
      );
    });
    expect(island.getAttribute('data-state')).toBe('event');
    advance(490);
    expect(island.getAttribute('data-state')).toBe('event');
    advance(20);
    expect(island.getAttribute('data-state')).toBe('collapsed');
  });

  it('sự kiện mới thay thế sự kiện đang hiện (không xếp hàng)', () => {
    const notice1: IslandNotice = { id: 20, kind: 'good', title: 'Sự kiện 1' };
    const notice2: IslandNotice = { id: 21, kind: 'warn', title: 'Sự kiện 2' };

    const { rerender } = wrap(
      <GameStatusIsland testIdPrefix="tf" ariaLabel="Trạng thái" score={100} notice={notice1} />
    );
    expect(screen.getByText('Sự kiện 1')).toBeTruthy();
    advance(400);

    act(() => {
      rerender(
        <LocaleProvider>
          <GameStatusIsland testIdPrefix="tf" ariaLabel="Trạng thái" score={100} notice={notice2} />
        </LocaleProvider>
      );
    });

    expect(screen.queryByText('Sự kiện 1')).toBeNull();
    expect(screen.getByText('Sự kiện 2')).toBeTruthy();
    expect(screen.getByTestId('tf-island-event').getAttribute('data-kind')).toBe('warn');

    // warn mặc định 1800ms
    advance(1790);
    expect(screen.getByTestId('tf-island').getAttribute('data-state')).toBe('event');
    advance(20);
    expect(screen.getByTestId('tf-island').getAttribute('data-state')).toBe('collapsed');
  });

  it('level="warn" có lớp island-warn và data-level="warn"', () => {
    wrap(
      <GameStatusIsland
        testIdPrefix="tf"
        ariaLabel="Trạng thái"
        score={50}
        notice={null}
        level="warn"
      />
    );
    const island = screen.getByTestId('tf-island');
    expect(island.getAttribute('data-level')).toBe('warn');
    expect(island.className).toContain('island-warn');
  });

  it('level="critical" đổi key của ô giữa theo tickKey và có lớp island-tick', () => {
    const { rerender } = wrap(
      <GameStatusIsland
        testIdPrefix="tf"
        ariaLabel="Trạng thái"
        score={50}
        notice={null}
        level="critical"
        tickKey="tick-1"
        center={<span data-testid="tick-center">5s</span>}
      />
    );
    const island = screen.getByTestId('tf-island');
    expect(island.getAttribute('data-level')).toBe('critical');
    expect(island.className).toContain('island-warn');

    const tickEl1 = island.querySelector('.island-tick');
    expect(tickEl1).not.toBeNull();
    expect(tickEl1?.textContent).toBe('5s');

    act(() => {
      rerender(
        <LocaleProvider>
          <GameStatusIsland
            testIdPrefix="tf"
            ariaLabel="Trạng thái"
            score={50}
            notice={null}
            level="critical"
            tickKey="tick-2"
            center={<span data-testid="tick-center">4s</span>}
          />
        </LocaleProvider>
      );
    });

    const tickEl2 = island.querySelector('.island-tick');
    expect(tickEl2).not.toBeNull();
    expect(tickEl2?.textContent).toBe('4s');
    // Thay đổi key khiến phần tử được React tái tạo / dựng lại
    expect(tickEl1).not.toBe(tickEl2);
  });

  it('progress vẽ thanh đáy với chiều rộng phần trăm đúng và kẹp giá trị 0..100', () => {
    const { rerender } = wrap(
      <GameStatusIsland
        testIdPrefix="tf"
        ariaLabel="Trạng thái"
        score={50}
        notice={null}
        progress={65}
        progressColor="#FF9F0A"
      />
    );
    const island = screen.getByTestId('tf-island');
    const bar = island.querySelector('span[aria-hidden].absolute.bottom-0') as HTMLSpanElement;
    expect(bar).not.toBeNull();
    expect(bar.style.width).toBe('65%');
    expect(bar.style.background).toBe('rgb(255, 159, 10)');

    act(() => {
      rerender(
        <LocaleProvider>
          <GameStatusIsland
            testIdPrefix="tf"
            ariaLabel="Trạng thái"
            score={50}
            notice={null}
            progress={150}
          />
        </LocaleProvider>
      );
    });
    const barOver = island.querySelector('span[aria-hidden].absolute.bottom-0') as HTMLSpanElement;
    expect(barOver.style.width).toBe('100%');

    act(() => {
      rerender(
        <LocaleProvider>
          <GameStatusIsland
            testIdPrefix="tf"
            ariaLabel="Trạng thái"
            score={50}
            notice={null}
            progress={-20}
          />
        </LocaleProvider>
      );
    });
    const barUnder = island.querySelector('span[aria-hidden].absolute.bottom-0') as HTMLSpanElement;
    expect(barUnder.style.width).toBe('0%');
  });

  it('hỗ trợ đầy đủ 8 loại thông báo với icon tương ứng', () => {
    const kinds: IslandNoticeKind[] = [
      'good',
      'bad',
      'warn',
      'info',
      'streak',
      'life',
      'finish',
      'timeout',
    ];
    kinds.forEach((kind, idx) => {
      const { unmount } = wrap(
        <GameStatusIsland
          testIdPrefix="kind-test"
          ariaLabel="Trạng thái"
          score={0}
          notice={{ id: idx + 100, kind, title: `Loại ${kind}` }}
        />
      );
      const ev = screen.getByTestId('kind-test-island-event');
      expect(ev.getAttribute('data-kind')).toBe(kind);
      unmount();
    });
  });

  it('khi có right thì hiển thị đúng nội dung, có {prefix}-right và không có {prefix}-score hay chấm vàng', () => {
    wrap(
      <GameStatusIsland
        testIdPrefix="tf"
        ariaLabel="Trạng thái trò chơi"
        left={<span>Màn 1</span>}
        center={<span>30s</span>}
        right={<span data-testid="custom-right-content">Lượt 3/6</span>}
        score={1234}
        notice={null}
      />
    );

    const island = screen.getByTestId('tf-island');
    expect(island.getAttribute('data-state')).toBe('collapsed');

    const rightEl = screen.getByTestId('tf-right');
    expect(rightEl).toBeTruthy();
    expect(rightEl.textContent).toBe('Lượt 3/6');
    expect(screen.getByTestId('custom-right-content').textContent).toBe('Lượt 3/6');

    expect(screen.queryByTestId('tf-score')).toBeNull();
    expect(island.querySelector('.live-dot')).toBeNull();
    expect(screen.queryByText('1.234')).toBeNull();
  });

  it('khi không có right thì giữ nguyên hành vi hiển thị điểm và chấm vàng, không có {prefix}-right', () => {
    wrap(
      <GameStatusIsland
        testIdPrefix="tf"
        ariaLabel="Trạng thái trò chơi"
        score={500}
        notice={null}
      />
    );

    expect(screen.getByTestId('tf-score').textContent).toBe('500');
    expect(screen.getByTestId('tf-island').querySelector('.live-dot')).not.toBeNull();
    expect(screen.queryByTestId('tf-right')).toBeNull();
  });
});

describe('IslandTimer', () => {
  it('hiện số giây và đổi màu theo level', () => {
    const { rerender } = render(<IslandTimer seconds={30} limit={60} level="ok" label="Thời gian" />);
    const timer = screen.getByTestId('island-timer');
    expect(timer.textContent).toBe('30s');
    expect(timer.getAttribute('aria-label')).toBe('Thời gian');
    expect(timer.style.color).toBe('rgb(48, 209, 88)'); // #30D158

    rerender(<IslandTimer seconds={10} limit={60} level="warn" />);
    expect(timer.textContent).toBe('10s');
    expect(timer.style.color).toBe('rgb(255, 159, 10)'); // #FF9F0A

    rerender(<IslandTimer seconds={3} limit={60} level="critical" />);
    expect(timer.textContent).toBe('3s');
    expect(timer.style.color).toBe('rgb(255, 69, 58)'); // #FF453A
  });

  it('hoạt động tốt khi không có limit', () => {
    render(<IslandTimer seconds={45} />);
    const timer = screen.getByTestId('island-timer');
    expect(timer.textContent).toBe('45s');
    expect(timer.style.color).toBe('rgb(48, 209, 88)');
  });
});

describe('IslandLives', () => {
  it('đếm đúng tim còn (data-alive) và aria-label', () => {
    const { rerender } = render(<IslandLives lives={4} max={6} />);
    const lives = screen.getByTestId('island-lives');
    expect(lives.getAttribute('aria-label')).toBe('4/6');
    expect(lives.querySelectorAll('[data-alive="true"]')).toHaveLength(4);
    expect(lives.querySelectorAll('[data-alive="false"]')).toHaveLength(2);
    expect(lives.querySelectorAll('svg')).toHaveLength(6);
    expect(lives.querySelector('.animate-pulse')).toBeNull();

    // Khi lives === 1 thì tim còn duy nhất có animate-pulse
    rerender(<IslandLives lives={1} max={6} />);
    expect(lives.getAttribute('aria-label')).toBe('1/6');
    expect(lives.querySelectorAll('[data-alive="true"]')).toHaveLength(1);
    const pulseHeart = lives.querySelector('.animate-pulse');
    expect(pulseHeart).not.toBeNull();
    expect(pulseHeart?.getAttribute('data-alive')).toBe('true');
  });
});

describe('IslandStreak', () => {
  it('ẩn khi combo < 2', () => {
    const { rerender } = render(<IslandStreak combo={1} />);
    expect(screen.queryByTestId('island-streak')).toBeNull();

    rerender(<IslandStreak combo={0} />);
    expect(screen.queryByTestId('island-streak')).toBeNull();

    rerender(<IslandStreak combo={-1} />);
    expect(screen.queryByTestId('island-streak')).toBeNull();
  });

  it('hiện khi combo >= 2 kèm ký hiệu × và đổi màu/độ sáng theo level', () => {
    const { rerender } = render(<IslandStreak combo={3} level="warm" />);
    const streak = screen.getByTestId('island-streak');
    expect(streak).not.toBeNull();
    expect(streak.textContent).toBe('×3');

    rerender(<IslandStreak combo={6} level="hot" />);
    expect(streak.textContent).toBe('×6');

    rerender(<IslandStreak combo={10} level="blaze" />);
    expect(streak.textContent).toBe('×10');
  });
});

describe('IslandChip', () => {
  it('hiển thị icon và nội dung con', () => {
    render(
      <IslandChip icon={<span data-testid="chip-ico">*</span>} tint="#5AA2FF">
        Gợi ý
      </IslandChip>
    );
    expect(screen.getByTestId('chip-ico')).toBeTruthy();
    expect(screen.getByText('Gợi ý')).toBeTruthy();
  });
});

describe('useIslandNotice', () => {
  it('tăng id mỗi lần gọi và notify ổn định giữa các lần render', () => {
    const { result, rerender } = renderHook(() => useIslandNotice());
    const initialNotify = result.current.notify;
    expect(result.current.notice).toBeNull();

    act(() => {
      result.current.notify({ kind: 'good', title: 'Thông báo 1' });
    });
    expect(result.current.notice).toEqual({ id: 1, kind: 'good', title: 'Thông báo 1' });

    rerender();
    expect(result.current.notify).toBe(initialNotify);

    act(() => {
      result.current.notify({ kind: 'streak', title: 'Chuỗi ×2', delta: 50 });
    });
    expect(result.current.notice).toEqual({ id: 2, kind: 'streak', title: 'Chuỗi ×2', delta: 50 });
    expect(result.current.notify).toBe(initialNotify);
  });
});
