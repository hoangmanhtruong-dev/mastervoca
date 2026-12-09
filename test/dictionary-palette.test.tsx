// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import { DictionaryPalette } from '@/components/modals/DictionaryPalette';
import { soundService } from '@/services/soundService';
import { StorageService } from '@/services/storageService';
import { emptyStats, makeWord } from './helpers';
import type { UserStats } from '@/types/vocab';

vi.mock('@/services/soundService', () => ({
  soundService: { setSoundEnabled: vi.fn(), speakWord: vi.fn() },
}));

const mockWords = [
  makeWord('w1', 'airport', {
    vietnamese: 'sân bay',
    partOfSpeech: 'noun',
    example: 'We arrived at the airport.',
  }),
  makeWord('w2', 'airplane', {
    vietnamese: 'máy bay',
    partOfSpeech: 'noun',
    example: 'The airplane took off on time.',
  }),
  makeWord('w3', 'train', {
    vietnamese: 'tàu hoả',
    partOfSpeech: 'noun',
    example: 'The train is coming.',
  }),
];

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
});

describe('DictionaryPalette (Hộp tra từ nhanh)', () => {
  it('query rỗng hiện gợi ý, gõ "air" ra từ airport, gõ theo nghĩa tiếng Việt không dấu cũng ra ("san bay" ra từ có nghĩa "sân bay")', () => {
    const stats = emptyStats();
    const onStatsUpdate = vi.fn();
    const onClose = vi.fn();

    render(
      <LocaleProvider>
        <DictionaryPalette
          words={mockWords}
          stats={stats}
          onStatsUpdate={onStatsUpdate}
          onClose={onClose}
        />
      </LocaleProvider>
    );

    // Query rỗng: hiện gợi ý với số lượng từ
    expect(screen.getByText('Gõ để tìm trong 3 từ.')).toBeTruthy();
    expect(screen.queryAllByTestId('dict-result')).toHaveLength(0);

    const input = screen.getByTestId('dict-input');

    // Gõ "air" ra từ airport và airplane, không ra train
    fireEvent.change(input, { target: { value: 'air' } });
    expect(screen.getByText('airport')).toBeTruthy();
    expect(screen.getByText('airplane')).toBeTruthy();
    expect(screen.queryByText('train')).toBeNull();

    // Gõ theo nghĩa tiếng Việt không dấu "san bay" ra airport
    fireEvent.change(input, { target: { value: 'san bay' } });
    expect(screen.getByText('airport')).toBeTruthy();
    expect(screen.queryByText('airplane')).toBeNull();
    expect(screen.queryByText('train')).toBeNull();
  });

  it('gõ chuỗi không có từ nào: hiện "Không tìm thấy từ nào."', () => {
    const stats = emptyStats();
    const onStatsUpdate = vi.fn();
    const onClose = vi.fn();

    render(
      <LocaleProvider>
        <DictionaryPalette
          words={mockWords}
          stats={stats}
          onStatsUpdate={onStatsUpdate}
          onClose={onClose}
        />
      </LocaleProvider>
    );

    const input = screen.getByTestId('dict-input');
    fireEvent.change(input, { target: { value: 'xyznotfound' } });

    const status = screen.getByRole('status');
    expect(status.textContent).toContain('Không tìm thấy từ nào.');
    expect(screen.queryAllByTestId('dict-result')).toHaveLength(0);
  });

  it('↓ rồi Enter phát âm đúng từ thứ hai (soundService.speakWord gọi với từ đó)', () => {
    const stats = emptyStats();
    const onStatsUpdate = vi.fn();
    const onClose = vi.fn();

    render(
      <LocaleProvider>
        <DictionaryPalette
          words={mockWords}
          stats={stats}
          onStatsUpdate={onStatsUpdate}
          onClose={onClose}
        />
      </LocaleProvider>
    );

    const input = screen.getByTestId('dict-input');
    // Gõ "air" để có 2 kết quả: airport (thứ nhất, độ dài 7) và airplane (thứ hai, độ dài 8)
    fireEvent.change(input, { target: { value: 'air' } });

    const results = screen.getAllByTestId('dict-result');
    expect(results).toHaveLength(2);

    // Mặc định chọn dòng đầu (airport)
    expect(results[0].getAttribute('aria-selected')).toBe('true');
    expect(results[0].getAttribute('data-active')).toBe('true');
    expect(results[1].getAttribute('aria-selected')).toBe('false');

    // Bấm phím mũi tên xuống ↓
    fireEvent.keyDown(input, { key: 'ArrowDown' });

    // Dòng thứ hai (airplane) được chọn
    expect(results[0].getAttribute('aria-selected')).toBe('false');
    expect(results[1].getAttribute('aria-selected')).toBe('true');
    expect(results[1].getAttribute('data-active')).toBe('true');

    // Bấm Enter để phát âm dòng đang chọn
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(soundService.speakWord).toHaveBeenCalledTimes(1);
    expect(soundService.speakWord).toHaveBeenCalledWith('airplane');
  });

  it('bấm nút Sổ tay thêm từ vào mistypedWordIds (kiểm tra onStatsUpdate được gọi và localStorage đã lưu), bấm lần nữa thì bỏ; aria-pressed đổi theo', () => {
    const onStatsUpdateSpy = vi.fn();

    const TestWrapper = () => {
      const [stats, setStats] = useState<UserStats>(() => {
        const initial = emptyStats({ mistypedWordIds: [] });
        StorageService.saveStats(initial);
        return initial;
      });

      return (
        <LocaleProvider>
          <DictionaryPalette
            words={mockWords}
            stats={stats}
            onStatsUpdate={(newStats) => {
              setStats(newStats);
              onStatsUpdateSpy(newStats);
            }}
            onClose={vi.fn()}
          />
        </LocaleProvider>
      );
    };

    render(<TestWrapper />);

    const input = screen.getByTestId('dict-input');
    fireEvent.change(input, { target: { value: 'airport' } });

    // Ban đầu chưa có trong sổ tay
    const saveBtn = screen.getByRole('button', { name: 'Lưu vào Sổ tay từ khó' });
    expect(saveBtn.getAttribute('aria-pressed')).toBe('false');

    // Bấm nút thêm vào Sổ tay
    fireEvent.click(saveBtn);

    expect(onStatsUpdateSpy).toHaveBeenCalledTimes(1);
    expect(onStatsUpdateSpy.mock.calls[0][0].mistypedWordIds).toContain('w1');
    expect(StorageService.getStats().mistypedWordIds).toContain('w1');

    // Sau khi thêm, nút đổi sang "Bỏ khỏi Sổ tay từ khó" và aria-pressed="true"
    const removeBtn = screen.getByRole('button', { name: 'Bỏ khỏi Sổ tay từ khó' });
    expect(removeBtn.getAttribute('aria-pressed')).toBe('true');

    // Bấm lần nữa để bỏ khỏi Sổ tay
    fireEvent.click(removeBtn);

    expect(onStatsUpdateSpy).toHaveBeenCalledTimes(2);
    expect(onStatsUpdateSpy.mock.calls[1][0].mistypedWordIds).not.toContain('w1');
    expect(StorageService.getStats().mistypedWordIds).not.toContain('w1');

    // Nút đổi lại về "Lưu vào Sổ tay từ khó" và aria-pressed="false"
    const saveBtnAgain = screen.getByRole('button', { name: 'Lưu vào Sổ tay từ khó' });
    expect(saveBtnAgain.getAttribute('aria-pressed')).toBe('false');
  });

  it('Esc gọi onClose', () => {
    const stats = emptyStats();
    const onStatsUpdate = vi.fn();
    const onClose = vi.fn();

    render(
      <LocaleProvider>
        <DictionaryPalette
          words={mockWords}
          stats={stats}
          onStatsUpdate={onStatsUpdate}
          onClose={onClose}
        />
      </LocaleProvider>
    );

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
