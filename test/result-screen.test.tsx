// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import { ResultScreen } from '@/components/study/ResultScreen';
import { emptyStats, makeWord } from './helpers';
import type { RoundResult } from '@/types/vocab';

vi.mock('canvas-confetti', () => ({ default: vi.fn() }));

beforeEach(() => localStorage.clear());
afterEach(() => cleanup());

const base: RoundResult = { wordsLearned: 10, totalXp: 260, highestCombo: 10, accuracy: 94, score: 855 };
const mount = (result: Partial<RoundResult> = {}, over: Partial<React.ComponentProps<typeof ResultScreen>> = {}) => {
  const h = { onNextRound: vi.fn(), onReplay: vi.fn(), onGoHome: vi.fn(), onOtherGame: vi.fn(), onUpgrade: vi.fn(), onOpenLeaderboard: vi.fn(), onSignIn: vi.fn() };
  render(
    <LocaleProvider>
      <ResultScreen result={{ ...base, ...result }} stats={emptyStats({ xp: 1569 })} gameName="Chữ rơi" totalWords={10} {...h} {...over} />
    </LocaleProvider>
  );
  return h;
};
const w = (id: string) => within(screen.getByTestId(id));

describe('Màn kết quả (trang lưới widget)', () => {
  it('là một trang, không phải hộp thoại: có tiêu đề lớn, nhãn chế độ và nút Trang chủ', () => {
    const h = mount();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('main', { name: 'Kết quả vòng chơi' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Hạ đủ 10 từ, không sót từ nào.');
    expect(screen.getByText(/Chữ rơi · Kết quả/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Trang chủ' }));
    expect(h.onGoHome).toHaveBeenCalledTimes(1);
  });

  it('thắng sạch: ô chính xanh có 3 sao, nhãn xuất sắc, "Chiến thắng vòng ôn tập!" và nút Bài tiếp theo kèm gợi ý Enter', () => {
    const h = mount();
    const hero = w('r-hero');
    expect(hero.getByRole('img', { name: '3 trên 3 sao' })).toBeTruthy();
    expect(hero.getByText('HOÀN THÀNH XUẤT SẮC')).toBeTruthy();
    expect(hero.getByRole('heading', { name: 'Chiến thắng vòng ôn tập!' })).toBeTruthy();
    expect(hero.getByText('Bạn nhớ và phản xạ đúng cả 10 từ của bài, chính xác 94%.')).toBeTruthy();
    expect(hero.getByText('Enter')).toBeTruthy();
    fireEvent.click(hero.getByRole('button', { name: /Bài tiếp theo/ }));
    expect(h.onNextRound).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('r-hero').className).toContain('widget--blue');
    expect(screen.getByTestId('r-hero').className).toContain('c2 r2');
  });

  it('các widget số: điểm, XP kèm cấp độ, combo, độ chính xác kèm lời nhận xét', () => {
    mount();
    expect(w('r-score').getByText('855')).toBeTruthy();
    expect(w('r-xp').getByText('260')).toBeTruthy();
    expect(w('r-xp').getByText('Cộng vào Lv.6')).toBeTruthy(); // 1569 XP là cấp 6
    expect(screen.getByTestId('r-xp').className).toContain('widget--yellow');
    expect(w('r-combo').getByText('10')).toBeTruthy();
    expect(w('r-combo').getByText('10 từ đúng liên tiếp')).toBeTruthy();
    expect(w('r-accuracy').getByText('94%')).toBeTruthy();
    expect(w('r-accuracy').getByText('Gõ gần như không trượt')).toBeTruthy();
  });

  it('nhận xét độ chính xác theo mức', () => {
    mount({ accuracy: 75 });
    expect(w('r-accuracy').getByText('Khá chắc tay')).toBeTruthy();
    cleanup();
    mount({ accuracy: 40 });
    expect(w('r-accuracy').getByText('Cần luyện thêm')).toBeTruthy();
  });

  it('thanh "Từ đã hạ": 10 ô, ô đã hạ màu xanh, huy hiệu Không sót từ nào', () => {
    mount();
    const segs = screen.getAllByTestId('r-seg');
    expect(segs).toHaveLength(10);
    expect(segs.every((s) => s.getAttribute('data-done') === 'true')).toBe(true);
    expect(w('r-words').getByText('/10')).toBeTruthy();
    expect(screen.getByTestId('r-clean').textContent).toBe('Không sót từ nào');
  });

  it('còn từ trượt: tiêu đề nêu số từ cần ôn, ô chưa hạ xám, huy hiệu Sót, danh sách từ trượt kèm nghĩa', () => {
    mount({ wordsLearned: 7, accuracy: 78, missedWords: [makeWord('1', 'sibling', { vietnamese: 'anh chị em ruột' }), makeWord('2', 'relative', { vietnamese: 'họ hàng' })] });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Hạ 7 từ, còn 2 từ cần ôn lại.');
    const segs = screen.getAllByTestId('r-seg');
    expect(segs.filter((s) => s.getAttribute('data-done') === 'true')).toHaveLength(7);
    expect(screen.getByTestId('r-clean').textContent).toBe('Sót 2 từ');
    const missed = w('r-missed');
    expect(missed.getByText('sibling')).toBeTruthy();
    expect(missed.getByText('anh chị em ruột')).toBeTruthy();
    expect(w('r-hero').getByText('HOÀN THÀNH')).toBeTruthy();
  });

  it('hết mạng: nút chính là Chơi lại (không còn Bài tiếp theo), ô hành động chỉ còn Chơi game khác', () => {
    const h = mount({ gameOver: true, wordsLearned: 4, accuracy: 50, score: 300 });
    expect(w('r-hero').getByText('HẾT MẠNG')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Hạ được 4 từ, thử lại để vượt qua nhé.');
    expect(screen.queryByRole('button', { name: /Bài tiếp theo/ })).toBeNull();
    fireEvent.click(w('r-hero').getByRole('button', { name: /Chơi lại/ }));
    expect(h.onReplay).toHaveBeenCalledTimes(1);
    expect(w('r-actions').queryByRole('button', { name: 'Chơi lại' })).toBeNull();
    expect(w('r-actions').getByRole('button', { name: 'Chơi game khác' })).toBeTruthy();
  });

  it('thắng thường: ô hành động có Chơi lại và Chơi game khác, gọi đúng hàm', () => {
    const h = mount();
    fireEvent.click(w('r-actions').getByRole('button', { name: 'Chơi lại' }));
    expect(h.onReplay).toHaveBeenCalledTimes(1);
    fireEvent.click(w('r-actions').getByRole('button', { name: 'Chơi game khác' }));
    expect(h.onOtherGame).toHaveBeenCalledTimes(1);
  });

  it('sinh tồn vô tận: kỷ lục, tiêu đề theo điểm, nút chính Chơi lại, không có thanh từ đã hạ theo vòng', () => {
    mount({ endless: true, rankedGame: 'endless', gameOver: true, score: 4321, bestScore: 4321, newRecord: true, wordsLearned: 31 });
    expect(w('r-hero').getByText('KỶ LỤC MỚI')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Bạn sống sót với 4321 điểm.');
    expect(w('r-score').getByText('Kỷ lục: 4321')).toBeTruthy();
    expect(screen.queryAllByTestId('r-seg')).toHaveLength(0);
    expect(w('r-hero').getByRole('button', { name: /Chơi lại/ })).toBeTruthy();
  });

  it('trùm cuối tuần: tiêu đề theo kết quả hạ trùm', () => {
    mount({ rankedGame: 'weekly-boss', bossDefeated: true, score: 900 });
    expect(w('r-hero').getByRole('heading', { name: 'Bạn đã hạ gục trùm!' })).toBeTruthy();
    expect(w('r-hero').getByText('HẠ GỤC TRÙM')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Điểm trùm tuần này: 900.');
  });

  it('không có điểm thì hiện thời gian; không có cả thời gian thì hiện số từ đã hạ', () => {
    mount({ score: undefined, durationMs: 125000 });
    expect(w('r-score').getByText('2:05')).toBeTruthy();
    cleanup();
    mount({ score: undefined, durationMs: undefined });
    expect(w('r-score').getByText('10')).toBeTruthy();
  });

  it('đảo động hiện XP của ván ở bên phải', () => {
    mount();
    expect(screen.getByTestId('island').textContent).toContain('+260 XP');
  });

  it('phím tắt: Enter kích hoạt nút chính, Esc về trang chủ; Enter trên một nút khác không kích hoạt thêm nút chính', () => {
    const h = mount();
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(h.onNextRound).toHaveBeenCalledTimes(1);
    const btn = screen.getByRole('button', { name: 'Chơi game khác' });
    fireEvent.keyDown(btn, { key: 'Enter' });
    expect(h.onNextRound).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(h.onGoHome).toHaveBeenCalledTimes(1);
  });

  it('hết lượt miễn phí: hiện lời mời mở khoá Pro; game xếp hạng hiện liên kết bảng xếp hạng và đăng nhập cho khách', () => {
    const h = mount({ endless: true, score: 100 }, { limitReached: true, signInHint: true });
    expect(w('r-limit').getByText('Bạn đã dùng hết lượt miễn phí hôm nay.')).toBeTruthy();
    fireEvent.click(w('r-limit').getByRole('button', { name: 'Mở khoá Pro' }));
    expect(h.onUpgrade).toHaveBeenCalledTimes(1);
    fireEvent.click(w('r-actions').getByRole('button', { name: 'Xem bảng xếp hạng' }));
    expect(h.onOpenLeaderboard).toHaveBeenCalledTimes(1);
    fireEvent.click(w('r-actions').getByRole('button', { name: 'Đăng nhập để lên bảng xếp hạng' }));
    expect(h.onSignIn).toHaveBeenCalledTimes(1);
  });

  it('không hiện lời mời Pro hay liên kết xếp hạng khi không cần', () => {
    mount();
    expect(screen.queryByTestId('r-limit')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Xem bảng xếp hạng' })).toBeNull();
  });
});
