// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import { FlashcardScreen } from '@/components/study/FlashcardScreen';
import { soundService } from '@/services/soundService';
import { StorageService } from '@/services/storageService';
import { emptyStats, makeTopic, makeWord } from './helpers';
import type { UserStats, VocabWord } from '@/types/vocab';

vi.mock('@/services/soundService', () => ({
  soundService: {
    setSoundEnabled: vi.fn(),
    setVoicePrefs: vi.fn(),
    speakWord: vi.fn(),
    stopSpeaking: vi.fn(),
    playHitSound: vi.fn(),
    playErrorSound: vi.fn(),
  },
}));

const speak = soundService.speakWord as Mock;
const stopSpeaking = soundService.stopSpeaking as Mock;

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
});
afterEach(() => {
  vi.restoreAllMocks();
  cleanup();
});

const words = [
  makeWord('1', 'airport', {
    vietnamese: 'sân bay hàng không',
    ipa: '/ˈeə.pɔːt/',
    collocation: 'international airport',
    example: 'We arrived at the airport early because the airport was busy.',
    exampleVi: 'Chúng tôi đến sân bay sớm vì sân bay rất đông.',
  }),
  makeWord('2', 'station', {
    vietnamese: 'nhà ga',
    ipa: '/ˈsteɪ.ʃən/',
    example: 'The station is near.',
    exampleVi: 'Nhà ga ở gần.',
  }),
  makeWord('3', 'harbor', {
    vietnamese: 'bến cảng',
    ipa: '/ˈhɑː.bər/',
    example: 'Nothing matches here.',
    exampleVi: '',
  }),
];
const topic = {
  ...makeTopic('t-places', '0-3.0', words),
  title: 'Places & City Life',
  titleVi: 'Địa điểm & Đời sống thành phố',
};

const mount = (
  over: {
    topic?: typeof topic;
    stats?: UserStats;
    locale?: 'en';
    pool?: VocabWord[];
    onPractice?: (w: VocabWord[]) => void;
    onOpenNotebook?: () => void;
  } = {}
) => {
  if (over.locale) localStorage.setItem('study_voca_locale', over.locale);
  const h = {
    onStartShooting: vi.fn(),
    onClose: vi.fn(),
    onStatsUpdate: vi.fn(),
    onPractice: over.onPractice,
    onOpenNotebook: over.onOpenNotebook,
  };
  render(
    <LocaleProvider>
      <FlashcardScreen
        topic={over.topic ?? topic}
        stats={over.stats ?? emptyStats()}
        familyPool={over.pool}
        {...h}
      />
    </LocaleProvider>
  );
  return h;
};

const key = (k: string) => fireEvent.keyDown(window, { key: k });

describe('Màn Học Từ Vựng: chế độ Khám phá từ', () => {
  it('hiển thị cột giữa tập trung với từ, IPA, loại từ, nghĩa, ví dụ; không hiện nhãn 0-3.0 và thanh tiến độ bắt đầu từ 0%', () => {
    mount();
    expect(screen.getByRole('main', { name: 'Học trước từ vựng' })).toBeTruthy();
    expect(screen.getByTestId('fc-word').textContent).toBe('airport');
    expect(screen.getByText('/ˈeə.pɔːt/')).toBeTruthy();
    expect(screen.getByTestId('fc-meaning').textContent).toBe('sân bay hàng không');
    expect(screen.getByTestId('study-counter').textContent).toBe('Từ 1/3');
    expect(screen.queryByText('0-3.0')).toBeNull();
    expect(screen.getByRole('progressbar', { name: 'Tiến độ phiên học' }).getAttribute('aria-valuenow')).toBe('0');
  });

  it('ví dụ có nút Xem bản dịch tại chỗ; mục Cách dùng & mẹo nhớ mặc định thu gọn và mở popover từ liên quan mà không rời từ', () => {
    mount();
    expect(screen.queryByTestId('study-example-trans')).toBeNull();
    fireEvent.click(screen.getByTestId('study-toggle-trans'));
    expect(screen.getByTestId('study-example-trans').textContent).toBe(
      'Chúng tôi đến sân bay sớm vì sân bay rất đông.'
    );

    // Mặc định thu gọn
    expect(screen.queryByTestId('study-tips-body')).toBeNull();
    fireEvent.click(screen.getByTestId('study-tips-toggle'));
    expect(screen.getByTestId('study-tips-body')).toBeTruthy();
    expect(screen.getByTestId('fc-collocation').textContent).toBe('international airport');
    expect(screen.getByTestId('fc-mnemonic').textContent).toContain('air (không khí) + port (cảng)');

    // Bấm từ liên quan mở popover xem nhanh, vẫn giữ nguyên từ đang học
    const pills = screen.getAllByTestId('study-related-pill');
    fireEvent.click(pills[0]);
    expect(screen.getByTestId('study-related-popover').textContent).toContain('station');
    expect(screen.getByTestId('fc-word').textContent).toBe('airport');
  });

  it('lưu Sổ tay trực tiếp kèm toast Hoàn tác', () => {
    const h = mount();
    fireEvent.click(screen.getByTestId('fc-save'));
    expect(StorageService.getStats().mistypedWordIds).toContain('1');
    expect(h.onStatsUpdate).toHaveBeenCalledTimes(1);
    const toast = screen.getByTestId('study-bookmark-toast');
    expect(toast.textContent).toContain('Đã lưu vào Sổ tay từ khó');
    fireEvent.click(within(toast).getByRole('button', { name: 'Hoàn tác' }));
    expect(StorageService.getStats().mistypedWordIds).not.toContain('1');
  });

  it('bấm loa phát âm lỗi hiển thị thông báo tại chỗ; bấm lại khi đang phát sẽ dừng', () => {
    speak.mockImplementationOnce((_text, _accent, _rate, cb) => {
      cb?.onStart?.();
      return 1;
    });
    mount({ stats: emptyStats({ autoSpeak: false }) });
    const btn = screen.getByTestId('study-word-speak');
    fireEvent.click(btn);
    expect(btn.getAttribute('aria-label')).toBe('Dừng phát âm');
    fireEvent.click(btn);
    expect(stopSpeaking).toHaveBeenCalled();

    speak.mockImplementationOnce((_text, _accent, _rate, cb) => {
      cb?.onError?.('synthesis-failed');
      return null;
    });
    fireEvent.click(btn);
    expect(screen.getByTestId('audio-error-word').textContent).toContain('Chưa phát được âm thanh · Thử lại');
  });
});

describe('Màn Học Từ Vựng: chế độ Tự kiểm tra (không lộ đáp án)', () => {
  it('tuyệt đối không lộ từ tiếng Anh, IPA hay tên từ trong danh sách từ khi đang Tự kiểm tra', () => {
    mount({ stats: emptyStats({ autoSpeak: false }) });
    fireEvent.click(screen.getByTestId('study-mode-test'));

    const card = screen.getByTestId('study-test-card');
    expect(card.textContent?.toLowerCase()).not.toContain('airport');
    expect(card.textContent).not.toContain('/ˈeə.pɔːt/');
    expect(screen.getByTestId('test-prompt-meaning').textContent).toBe('sân bay hàng không');
    // Chưa chấm -> chưa hiện thanh tự đánh giá
    expect(screen.queryByTestId('study-rating-bar')).toBeNull();

    // Mở Danh sách từ trong Tự kiểm tra -> chỉ hiện Câu 1, Câu 2, Câu 3, không lộ đáp án
    fireEvent.click(screen.getByTestId('study-wordlist-btn'));
    const list = screen.getByTestId('study-word-list');
    expect(list.textContent?.toLowerCase()).not.toContain('airport');
    expect(list.textContent?.toLowerCase()).not.toContain('sân bay');
    expect(list.textContent).toContain('Câu 1');
    expect(list.textContent).toContain('Câu 2');
  });

  it('dạng Điền câu che hết mọi lần xuất hiện của từ và tự chuyển dạng khi câu không có từ', () => {
    mount({ stats: emptyStats({ autoSpeak: false }) });
    fireEvent.click(screen.getByTestId('study-mode-test'));
    fireEvent.click(screen.getByTestId('test-format-cloze'));

    const clozeText = screen.getByTestId('test-prompt-cloze').textContent ?? '';
    expect(clozeText.toLowerCase()).not.toContain('airport');
    expect(clozeText.match(/\[ ___ \]/g)?.length).toBe(2);

    // Chuyển tới từ thứ 3 (harbor) không có từ trong ví dụ -> tự fallback về Nghĩa -> Từ
    fireEvent.click(screen.getByTestId('study-next'));
    fireEvent.click(screen.getByTestId('study-next'));
    expect(screen.getByTestId('test-fallback-note')).toBeTruthy();
    expect(screen.getByTestId('test-prompt-meaning').textContent).toBe('bến cảng');
  });

  it('nhập đúng lần đầu gọi recordWordSuccess (chống cộng trùng XP), Enter chấm câu không nhảy từ; phím tắt bị chặn khi đang gõ', () => {
    const h = mount({ stats: emptyStats({ autoSpeak: false }) });
    fireEvent.click(screen.getByTestId('study-mode-test'));

    const input = screen.getByTestId('study-answer-input') as HTMLInputElement;
    const checkBtn = screen.getByTestId('study-check-btn') as HTMLButtonElement;
    expect(checkBtn.disabled).toBe(true);

    // Phím tắt không kích hoạt khi focus ở ô nhập
    input.focus();
    fireEvent.keyDown(input, { key: 'b' });
    fireEvent.keyDown(input, { key: 'ArrowRight' });
    fireEvent.keyDown(input, { key: '?' });
    expect(screen.getByTestId('study-counter').textContent).toBe('Từ 1/3');
    expect(screen.queryByTestId('study-help-dialog')).toBeNull();

    fireEvent.change(input, { target: { value: 'airport' } });
    expect(checkBtn.disabled).toBe(false);
    fireEvent.submit(input.closest('form')!);

    // Chấm đúng, vẫn ở Từ 1/3 (không tự nhảy từ)
    expect(screen.getByTestId('study-counter').textContent).toBe('Từ 1/3');
    expect(screen.getByTestId('study-feedback').textContent).toContain('Đúng rồi · airport');
    expect(screen.getByTestId('study-rating-bar')).toBeTruthy();
    expect(StorageService.getStats().completedWordIds).toContain('1');
    expect(h.onStatsUpdate).toHaveBeenCalled();

    const xpAfterFirst = StorageService.getStats().xp;
    expect(xpAfterFirst).toBeGreaterThan(0);

    // Xem tổng kết: mở lại không cộng trùng XP
    fireEvent.click(screen.getByTestId('study-next'));
    fireEvent.click(screen.getByTestId('study-next'));
    fireEvent.click(screen.getByTestId('study-next')); // Xem tổng kết
    expect(screen.getByTestId('study-summary')).toBeTruthy();
    expect(screen.getByTestId('summary-first-try').textContent).toBe('1');
    expect(screen.getByTestId('summary-xp').textContent).toBe(`+${xpAfterFirst} XP`);
    expect(StorageService.getStats().xp).toBe(xpAfterFirst);
  });

  it('nhập sai hiển thị diff ký tự thiếu/sai, gọi recordWordError và hiện nút Ôn lại ở màn Tổng kết', () => {
    mount({ stats: emptyStats({ autoSpeak: false }) });
    fireEvent.click(screen.getByTestId('study-mode-test'));

    const input = screen.getByTestId('study-answer-input') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'airprt' } });
    fireEvent.click(screen.getByTestId('study-check-btn'));

    expect(screen.getByTestId('study-feedback').textContent).toContain('Bạn nhập:');
    expect(screen.getByTestId('diff-expected').textContent).toBe('airport');
    expect(StorageService.getStats().mistypedWordIds).toContain('1');

    // Đi tới tổng kết -> có nút chính Ôn lại 1 từ cần chú ý
    fireEvent.click(screen.getByTestId('study-next'));
    fireEvent.click(screen.getByTestId('study-next'));
    fireEvent.click(screen.getByTestId('study-next'));
    const reviewBtn = screen.getByTestId('summary-review-missed');
    expect(reviewBtn.textContent).toContain('Ôn lại 1 từ cần chú ý');
    fireEvent.click(reviewBtn);
    expect(screen.getByTestId('study-counter').textContent).toBe('Từ 1/1');
  });
});

describe('Hộp thoại bàn phím, xác nhận rời màn, khôi phục phiên & lỗi lưu', () => {
  it('phím ? mở Trợ giúp bàn phím; rời màn khi đang nhập dở hiện hộp thoại xác nhận', () => {
    const h = mount({ stats: emptyStats({ autoSpeak: false }) });
    key('?');
    expect(screen.getByTestId('study-help-dialog')).toBeTruthy();
    key('Escape');
    expect(screen.queryByTestId('study-help-dialog')).toBeNull();

    fireEvent.click(screen.getByTestId('study-mode-test'));
    fireEvent.change(screen.getByTestId('study-answer-input'), { target: { value: 'air' } });
    fireEvent.click(screen.getByTestId('study-back'));
    expect(screen.getByTestId('study-leave-dialog')).toBeTruthy();
    expect(h.onClose).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('study-confirm-leave'));
    expect(h.onClose).toHaveBeenCalledTimes(1);
  });

  it('khôi phục đúng vị trí dừng trước đó và hiện thông báo 1 lần', () => {
    mount({ stats: emptyStats({ autoSpeak: false }) });
    fireEvent.click(screen.getByTestId('study-next')); // sang từ 2 (station)
    expect(screen.getByTestId('fc-word').textContent).toBe('station');
    cleanup();

    mount({ stats: emptyStats({ autoSpeak: false }) });
    expect(screen.getByTestId('fc-word').textContent).toBe('station');
    expect(screen.getByTestId('study-restored-notice').textContent).toContain(
      'Đã tiếp tục từ vị trí bạn dừng'
    );
  });

  it('hiện banner Chưa lưu được tiến độ khi localStorage.setItem ném lỗi', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    mount({ stats: emptyStats({ autoSpeak: false }) });
    expect(screen.getByTestId('study-save-error').textContent).toContain('Chưa lưu được tiến độ');
  });

  it('phím Escape khi đang mở Danh sách từ chỉ đóng panel, không thoát màn học', () => {
    const h = mount({ stats: emptyStats({ autoSpeak: false }) });
    fireEvent.click(screen.getByTestId('study-wordlist-btn'));
    expect(screen.getByTestId('study-word-list')).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByTestId('study-word-list')).toBeNull();
    expect(h.onClose).not.toHaveBeenCalled();
  });

  it('chủ đề rỗng báo rõ và cho quay lại', () => {
    const h = mount({ topic: { ...topic, words: [] } });
    expect(screen.getByText('Chủ đề này chưa có từ nào.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Quay lại' }));
    expect(h.onClose).toHaveBeenCalledTimes(1);
  });
});
