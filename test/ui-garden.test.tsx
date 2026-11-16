// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import GardenGame from '@/components/GardenGame';
import { AUTO_ADVANCE_MS } from '@/lib/autoAdvance';
import type { UserStats, VocabWord } from '@/types/vocab';
import { StorageService } from '@/services/storageService';
import { addDays } from '@/lib/dates';
import { soundService } from '@/services/soundService';
import { emptyStats, makeWord } from './helpers';

vi.mock('@/services/soundService', () => ({
  soundService: {
    speakWord: vi.fn(),
    playVictorySound: vi.fn(),
    playErrorSound: vi.fn(),
  },
}));

const TODAY = '2026-03-10';

const defaultWords: VocabWord[] = [
  makeWord('g0', 'plant0', { vietnamese: 'nghĩa plant0' }),
  makeWord('g1', 'plant1', { vietnamese: 'nghĩa plant1' }),
  makeWord('g2', 'plant2', { vietnamese: 'nghĩa plant2' }),
  makeWord('g3', 'plant3', { vietnamese: 'nghĩa plant3' }),
];

const defaultStats = (): UserStats =>
  emptyStats({
    srs: {
      g0: { box: 3, due: addDays(TODAY, -5), wrong: 0, seen: 3 }, // héo, trễ 5 ngày
      g1: { box: 2, due: TODAY, wrong: 0, seen: 2 }, // khát, trễ 0 ngày
      g2: { box: 4, due: addDays(TODAY, 6), wrong: 0, seen: 4 }, // khoẻ, box 4
      g3: { box: 1, due: addDays(TODAY, 2), wrong: 0, seen: 1 }, // khoẻ, box 1
    },
  });

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(new Date(`${TODAY}T12:00:00`));
  StorageService.saveStats(defaultStats());
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const wrap = (ui: React.ReactElement) => render(<LocaleProvider>{ui}</LocaleProvider>);
const advance = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const press = (key: string) => act(() => void fireEvent.keyDown(window, { key }));

describe('Giao diện Vườn từ vựng (GardenGame)', () => {

  /** Harness có useState<UserStats> thật */
  const Harness: React.FC<{
    words?: VocabWord[];
    initialStats?: UserStats;
    onExit?: () => void;
  }> = ({ words = defaultWords, initialStats = defaultStats(), onExit = vi.fn() }) => {
    const [stats, setStats] = useState<UserStats>(() => {
      StorageService.saveStats(initialStats);
      return initialStats;
    });
    return (
      <GardenGame
        words={words}
        stats={stats}
        onStatsUpdate={(s) => setStats(s)}
        onFinishRound={vi.fn()}
        onExit={onExit}
      />
    );
  };

  /** Harness mô phỏng trang cha đổi callback định danh sau mỗi render */
  const FlappingHarness: React.FC<{
    words?: VocabWord[];
    initialStats?: UserStats;
  }> = ({ words = defaultWords, initialStats = defaultStats() }) => {
    const [stats, setStats] = useState<UserStats>(() => {
      StorageService.saveStats(initialStats);
      return initialStats;
    });
    return (
      <GardenGame
        words={words}
        stats={stats}
        onStatsUpdate={(s) => setStats(s)}
        onFinishRound={() => {}}
        onExit={() => {}}
      />
    );
  };

  it('mở trang có cây héo: đảo báo warn một lần; khi thu về hiện Cần chăm, Vườn %, Đã tưới 0, không có button trong đảo', () => {
    wrap(<Harness />);

    // Đảo báo cảnh báo khi mở trang có cây héo
    const ev = screen.getByTestId('gd-island-event');
    expect(ev.getAttribute('data-kind')).toBe('warn');
    expect(ev.textContent).toContain('Có 1 cây sắp héo');

    // Chờ đảo thu về trạng thái collapsed
    advance(2000);

    const island = screen.getByTestId('gd-island');
    expect(island.getAttribute('data-state')).toBe('collapsed');
    expect(island.getAttribute('data-level')).toBe('warn');
    expect(island.querySelectorAll('button')).toHaveLength(0);
    expect(island.textContent).toContain('Cần chăm 2');
    expect(island.textContent).toContain('Vườn 50%');
    expect(island.textContent).toContain('Đã tưới 0');
  });

  it('đúng 6 widget thông số (gd-stat-*) hiển thị chính xác các số liệu', () => {
    wrap(<Harness />);

    // 1. Cây khoẻ
    expect(screen.getByTestId('gd-stat-healthy').textContent).toContain('2');
    expect(screen.getByTestId('gd-stat-healthy').textContent).toContain('50%');
    // 2. Cây héo
    expect(screen.getByTestId('gd-stat-wilted').textContent).toContain('1');
    expect(screen.getByTestId('gd-stat-thirsty').textContent).toContain('1');
    // 3. Tổng số cây
    expect(screen.getByTestId('gd-stat-total').textContent).toContain('4');
    // 4. Độ phủ xanh %
    expect(screen.getByTestId('gd-stat-coverage').textContent).toContain('50%');
    // 5. Chuỗi tưới
    expect(screen.getByTestId('gd-stat-streak').textContent).toContain('0');
    // 6. Kinh nghiệm XP
    expect(screen.getByTestId('gd-stat-xp').textContent).toContain('0');
    // Chỉ số độ lớn trung bình và phiên này
    expect(screen.getByTestId('gd-stat-avgbox').textContent).toContain('2.5');
    expect(screen.getByTestId('gd-stat-session').textContent).toContain('0 / 0');
  });

  it('nút "Tưới nhanh" bắt đầu phiên với đúng cây ưu tiên (héo nhất trước)', () => {
    wrap(<Harness />);

    const quickBtn = screen.getByRole('button', { name: /Tưới nhanh/ });
    fireEvent.click(quickBtn);

    const dialog = screen.getByRole('dialog');
    expect(dialog.getAttribute('aria-label')).toBe('Tưới cây');
    expect(dialog.textContent).toContain('Câu 1/2');
    // Cây héo nhất là plant0
    expect(within(dialog).getByTestId('gd-question-meaning').textContent).toBe('nghĩa plant0');
  });

  it('tưới đúng: đảo good ("Cây lớn lên!", "Hộp 3 → 4"), stats cập nhật (hộp tăng), widget avgbox và session tăng', () => {
    wrap(<Harness />);
    advance(2000); // Đảo thu về

    fireEvent.click(screen.getByRole('button', { name: /plant0: Đã héo/ }));

    const dialog = screen.getByRole('dialog');
    // Chọn đáp án đúng
    fireEvent.click(within(dialog).getByRole('button', { name: 'plant0' }));

    // Phản hồi trong dialog
    expect(within(dialog).getByRole('status').textContent).toContain('lớn lên');

    // Đảo nở ra sự kiện good
    const ev = screen.getByTestId('gd-island-event');
    expect(ev.getAttribute('data-kind')).toBe('good');
    expect(ev.textContent).toContain('Cây lớn lên!');
    expect(ev.textContent).toContain('Hộp 3 → 4');

    // Widget phiên này cập nhật
    expect(screen.getByTestId('gd-stat-session').textContent).toContain('1 / 0');
    // Độ lớn trung bình cập nhật: (4 + 2 + 4 + 1)/4 = 2.8
    expect(screen.getByTestId('gd-stat-avgbox').textContent).toContain('2.8');

    expect(soundService.playVictorySound).toHaveBeenCalled();
  });

  it('tưới sai: đảo bad ("Chưa đúng", hiện đáp án), cây về lại bước đầu, widget session ghi nhận lỗi', () => {
    wrap(<Harness />);
    advance(2000);

    fireEvent.click(screen.getByRole('button', { name: /plant1: Đang khát/ }));

    const dialog = screen.getByRole('dialog');
    // Chọn đáp án sai
    const wrongOpt = within(dialog)
      .getAllByRole('button')
      .find((b) => /^plant\d$/.test(b.textContent ?? '') && b.textContent !== 'plant1')!;
    fireEvent.click(wrongOpt);

    // Đảo nở sự kiện bad
    const ev = screen.getByTestId('gd-island-event');
    expect(ev.getAttribute('data-kind')).toBe('bad');
    expect(ev.textContent).toContain('Chưa đúng');
    expect(ev.textContent).toContain('Đáp án: plant1');

    // Widget phiên này cập nhật 0 / 1
    expect(screen.getByTestId('gd-stat-session').textContent).toContain('0 / 1');
    expect(soundService.playErrorSound).toHaveBeenCalled();
  });

  it('xong phiên tưới: đảo nở sự kiện finish ("Đã tưới 1 cây!"), đóng dialog và hiện ghi chú', () => {
    wrap(<Harness />);
    advance(2000);

    fireEvent.click(screen.getByRole('button', { name: /plant0: Đã héo/ }));
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'plant0' }));

    // Tự động đóng sau timer khi tưới đúng
    advance(AUTO_ADVANCE_MS + 50);

    expect(screen.queryByRole('dialog')).toBeNull();

    // Đảo báo finish
    const ev = screen.getByTestId('gd-island-event');
    expect(ev.getAttribute('data-kind')).toBe('finish');
    expect(ev.textContent).toContain('Đã tưới 1 cây!');

    // Ghi chú ngoài màn hình
    expect(screen.getByRole('status').textContent).toBe('Đã tưới 1 cây.');
  });

  it('chuỗi đúng liên tiếp 3 cây trong phiên: đảo phát sự kiện streak ("Chuỗi đúng 3 cây!")', () => {
    const threeWords = [
      makeWord('t1', 'tword1', { vietnamese: 'nghĩa tword1' }),
      makeWord('t2', 'tword2', { vietnamese: 'nghĩa tword2' }),
      makeWord('t3', 'tword3', { vietnamese: 'nghĩa tword3' }),
    ];
    const threeStats = emptyStats({
      srs: {
        t1: { box: 1, due: TODAY, wrong: 0, seen: 1 },
        t2: { box: 1, due: TODAY, wrong: 0, seen: 1 },
        t3: { box: 1, due: TODAY, wrong: 0, seen: 1 },
      },
    });

    wrap(<Harness words={threeWords} initialStats={threeStats} />);
    fireEvent.click(screen.getByRole('button', { name: /Tưới nhanh/ }));

    // Câu 1
    let dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'tword1' }));
    advance(AUTO_ADVANCE_MS + 50);

    // Câu 2
    dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'tword2' }));
    advance(AUTO_ADVANCE_MS + 50);

    // Câu 3: Chuỗi đạt mốc 3
    dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'tword3' }));

    const ev = screen.getByTestId('gd-island-event');
    expect(ev.getAttribute('data-kind')).toBe('streak');
    expect(ev.textContent).toContain('Chuỗi đúng 3 cây!');
  });

  it('đúng → không có nút tiếp và sau timer sang câu kế; sai → có nút tiếp và KHÔNG tự chuyển', () => {
    wrap(<Harness />);
    advance(2000);

    // Bấm Tưới nhanh để có 2 cây trong phiên (plant0, plant1)
    fireEvent.click(screen.getByRole('button', { name: /Tưới nhanh/ }));
    let dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain('Câu 1/2');

    // Tưới đúng câu 1
    fireEvent.click(within(dialog).getByRole('button', { name: 'plant0' }));
    expect(within(dialog).getByRole('status').textContent).toContain('lớn lên');

    // Nút "Câu tiếp" KHÔNG render khi đúng
    expect(within(dialog).queryByRole('button', { name: 'Câu tiếp' })).toBeNull();

    // Trước timer: vẫn ở câu 1/2
    advance(AUTO_ADVANCE_MS - 200);
    expect(screen.getByRole('dialog').textContent).toContain('Câu 1/2');

    // Sau timer: tự chuyển sang câu 2/2
    advance(250);
    dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain('Câu 2/2');

    // Tưới sai câu 2
    const wrongOpt = within(dialog)
      .getAllByRole('button')
      .find((b) => /^plant\d$/.test(b.textContent ?? '') && b.textContent !== 'plant1')!;
    fireEvent.click(wrongOpt);

    expect(within(dialog).getByRole('status').textContent).toContain('Chưa đúng');

    // Nút "Xong" (vì là câu cuối của phiên) CÓ render khi sai
    const nextBtn = within(dialog).getByRole('button', { name: 'Xong' });
    expect(nextBtn).toBeTruthy();

    // Sau timer: KHÔNG tự chuyển, dialog vẫn mở
    advance(AUTO_ADVANCE_MS + 200);
    expect(screen.getByRole('dialog')).toBeTruthy();

    // Bấm nút Xong mới đóng dialog
    fireEvent.click(nextBtn);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('bộ lọc nhanh theo trạng thái (Tất cả / Cần chăm / Khoẻ mạnh) chỉ lọc hiển thị, không làm đổi số liệu widget', () => {
    wrap(<Harness />);

    // Mặc định "Tất cả" hiện 4 cây
    expect(screen.getByRole('button', { name: /plant0: Đã héo/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /plant1: Đang khát/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /plant2: Khoẻ mạnh/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /plant3: Khoẻ mạnh/ })).toBeTruthy();

    // Chọn "Cần chăm"
    fireEvent.click(screen.getByRole('button', { name: /Cần chăm/ }));
    expect(screen.getByRole('button', { name: /plant0: Đã héo/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /plant1: Đang khát/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /plant2: Khoẻ mạnh/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /plant3: Khoẻ mạnh/ })).toBeNull();

    // Widget vẫn giữ nguyên số liệu toàn vườn
    expect(screen.getByTestId('gd-stat-total').textContent).toContain('4');
    expect(screen.getByTestId('gd-stat-healthy').textContent).toContain('2');

    // Chọn "Khoẻ mạnh"
    fireEvent.click(screen.getByRole('button', { name: /Khoẻ mạnh/ }));
    expect(screen.queryByRole('button', { name: /plant0: Đã héo/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /plant1: Đang khát/ })).toBeNull();
    expect(screen.getByRole('button', { name: /plant2: Khoẻ mạnh/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /plant3: Khoẻ mạnh/ })).toBeTruthy();
  });

  it('trong hộp thoại tưới: phím L phát âm và không bị phạt hay chọn nhầm đáp án', () => {
    wrap(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: /plant0: Đã héo/ }));

    press('l');
    expect(soundService.speakWord).toHaveBeenCalledWith('plant0');

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).queryByRole('status')).toBeNull();
  });

  it('Harness với Flapping callback: onStatsUpdate đổi định danh mỗi render không làm dialog hay cây bị dựng lại giữa chừng', () => {
    wrap(<FlappingHarness />);

    fireEvent.click(screen.getByRole('button', { name: /Tưới nhanh/ }));

    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain('Câu 1/2');

    // Trả lời câu 1: trigger onStatsUpdate làm cha re-render với callback mới
    fireEvent.click(within(dialog).getByRole('button', { name: 'plant0' }));

    // Trả lời đúng: không có nút "Câu tiếp" và dialog vẫn ở câu 1
    expect(within(dialog).queryByText('Câu tiếp')).toBeNull();
    expect(dialog.textContent).toContain('Câu 1/2');

    // Tự động sang câu 2 sau AUTO_ADVANCE_MS, hộp thoại không bị dựng lại
    advance(AUTO_ADVANCE_MS + 50);
    expect(screen.getByRole('dialog')).toBe(dialog);
    expect(dialog.textContent).toContain('Câu 2/2');
    expect(within(dialog).getByTestId('gd-question-meaning').textContent).toBe('nghĩa plant1');
  });

  it('chạm cây khoẻ chỉ hiện thông báo ghi chú ngày đến hạn, không mở hộp thoại', () => {
    wrap(<Harness />);
    advance(2000);

    fireEvent.click(screen.getByRole('button', { name: /plant2: Khoẻ mạnh/ }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('status').textContent).toContain('plant2');
  });

  it('nút Thoát gọi callback onExit', () => {
    const onExit = vi.fn();
    wrap(<Harness onExit={onExit} />);

    fireEvent.click(screen.getByRole('button', { name: 'Thoát' }));
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('vườn trống: hiển thị khu vườn trống đẹp và hướng dẫn gieo hạt', () => {
    wrap(<Harness words={[]} initialStats={emptyStats()} />);
    expect(screen.getByText('Vườn còn trống')).toBeTruthy();
    expect(screen.getByText('Học vài từ để gieo hạt')).toBeTruthy();
  });

  it('hiển thị chú thích màu sắc trạng thái cây (Héo / Đang lớn / Khoẻ)', () => {
    wrap(<Harness />);
    expect(screen.getByText('Héo')).toBeTruthy();
    expect(screen.getByText('Đang lớn')).toBeTruthy();
    expect(screen.getByText('Khoẻ')).toBeTruthy();
  });
});
