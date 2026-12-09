// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
  AnagramRound,
  FeedDragonRound,
  GroupSortRound,
  MysteryBoxRound,
  OddOneOutRound,
  PairMatchRound,
  PhonicsMissingRound,
} from '@/components/games/weeklyboss/BossSpecialRounds';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('BossSpecialRounds — 7 mini-games Trùm cuối tuần', () => {
  it('1. MysteryBoxRound: mở hộp gọi onSpeak rồi hé lộ 2 thẻ chọn và gọi onSubmit', () => {
    const onSpeak = vi.fn();
    const onSubmit = vi.fn();

    render(
      <MysteryBoxRound
        targetWord="apple"
        targetMeaning="quả táo"
        options={[
          { wordId: 'w-apple', word: 'apple', meaning: 'quả táo', emoji: '🍎' },
          { wordId: 'w-cat', word: 'cat', meaning: 'con mèo', emoji: '🐱' },
        ]}
        onSpeak={onSpeak}
        onSubmit={onSubmit}
      />,
    );

    // Bước 1: chưa mở hộp, chưa hiện nút chọn
    expect(screen.queryByTestId('wb-opt-w-apple')).toBeNull();
    const openBtn = screen.getByTestId('wb-mystery-open');
    fireEvent.click(openBtn);

    expect(onSpeak).toHaveBeenCalledTimes(1);
    expect(onSpeak).toHaveBeenCalledWith('apple');

    // Bước 2: đã mở hộp, hiện 2 thẻ lớn
    const appleOpt = screen.getByTestId('wb-opt-w-apple');
    expect(screen.getByTestId('wb-opt-w-cat')).toBeTruthy();

    fireEvent.click(appleOpt);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith('w-apple');
  });

  it('2. FeedDragonRound: hiện Rồng con gọi món, nghe lại và chạm cho Rồng ăn', () => {
    const onSpeak = vi.fn();
    const onSubmit = vi.fn();

    render(
      <FeedDragonRound
        dragonName="Rồng Lửa Nhỏ"
        targetWord="banana"
        targetMeaning="quả chuối"
        options={[
          { wordId: 'w-banana', word: 'banana', meaning: 'quả chuối', emoji: '🍌' },
          { wordId: 'w-cake', word: 'cake', meaning: 'bánh ngọt', emoji: '🍰' },
        ]}
        onSpeak={onSpeak}
        onSubmit={onSubmit}
      />,
    );

    expect(screen.getByText(/Rồng Lửa Nhỏ/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Nghe lại/i }));
    expect(onSpeak).toHaveBeenCalledWith('banana');

    fireEvent.click(screen.getByTestId('wb-opt-w-banana'));
    expect(onSubmit).toHaveBeenCalledWith('w-banana');
  });

  it('3. PhonicsMissingRound: hiện từ khuyết chữ, nghe phát âm và chọn chữ cái thiếu', () => {
    const onSpeak = vi.fn();
    const onSubmit = vi.fn();

    render(
      <PhonicsMissingRound
        word="cat"
        meaning="con mèo"
        emoji="🐱"
        maskedWord="c_t"
        letterChoices={['a', 'e', 'o', 'u']}
        onSpeak={onSpeak}
        onSubmit={onSubmit}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Nghe phát âm/i }));
    expect(onSpeak).toHaveBeenCalledWith('cat');

    fireEvent.click(screen.getByTestId('wb-letter-a'));
    expect(onSubmit).toHaveBeenCalledWith('a');
  });

  it('4a. PairMatchRound: dọn sạch 3 cặp không lỗi gọi onSubmit("mistakes:0")', () => {
    const onSubmit = vi.fn();
    const pairs = [
      { id: 'p1', leftLabel: 'dog', leftEmoji: '🐶', rightLabel: 'con chó' },
      { id: 'p2', leftLabel: 'sun', leftEmoji: '☀️', rightLabel: 'mặt trời' },
      { id: 'p3', leftLabel: 'book', leftEmoji: '📘', rightLabel: 'quyển sách' },
    ];

    render(<PairMatchRound pairs={pairs} onSubmit={onSubmit} />);

    expect(screen.getByTestId('wb-pair-counter').textContent).toBe('Đã ghép 0/3 · Lỗi: 0');

    for (const pair of pairs) {
      fireEvent.click(screen.getByTestId(`wb-pair-left-${pair.id}`));
      fireEvent.click(screen.getByTestId(`wb-pair-right-${pair.id}`));
    }

    expect(screen.getByTestId('wb-pair-counter').textContent).toBe('Đã ghép 3/3 · Lỗi: 0');
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith('mistakes:0');
  });

  it('4b. PairMatchRound: ghép lệch 1 lần rồi dọn sạch gọi onSubmit("mistakes:1")', () => {
    const onSubmit = vi.fn();
    const pairs = [
      { id: 'p1', leftLabel: 'red', rightLabel: 'màu đỏ' },
      { id: 'p2', leftLabel: 'blue', rightLabel: 'màu xanh dương' },
    ];

    render(<PairMatchRound pairs={pairs} onSubmit={onSubmit} />);

    // Ghép sai 1 lần
    fireEvent.click(screen.getByTestId('wb-pair-left-p1'));
    fireEvent.click(screen.getByTestId('wb-pair-right-p2'));
    expect(screen.getByTestId('wb-pair-counter').textContent).toBe('Đã ghép 0/2 · Lỗi: 1');

    // Ghép đúng cả 2 cặp
    fireEvent.click(screen.getByTestId('wb-pair-left-p1'));
    fireEvent.click(screen.getByTestId('wb-pair-right-p1'));
    fireEvent.click(screen.getByTestId('wb-pair-left-p2'));
    fireEvent.click(screen.getByTestId('wb-pair-right-p2'));

    expect(screen.getByTestId('wb-pair-counter').textContent).toBe('Đã ghép 2/2 · Lỗi: 1');
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith('mistakes:1');
  });

  it('5. GroupSortRound: phân loại 4 thẻ vào 2 rổ, ghi nhận lỗi khi chọn nhầm rổ', () => {
    const onSubmit = vi.fn();

    render(
      <GroupSortRound
        buckets={[
          { id: 'animal', label: 'Động vật' },
          { id: 'fruit', label: 'Trái cây' },
        ]}
        cards={[
          { id: 'c1', label: 'cat', emoji: '🐱', bucketId: 'animal' },
          { id: 'c2', label: 'apple', emoji: '🍎', bucketId: 'fruit' },
          { id: 'c3', label: 'dog', emoji: '🐶', bucketId: 'animal' },
          { id: 'c4', label: 'grape', emoji: '🍇', bucketId: 'fruit' },
        ]}
        onSubmit={onSubmit}
      />,
    );

    expect(screen.getByText('Thẻ 1 / 4')).toBeTruthy();

    // Thẻ 1 chọn nhầm rổ 1 (fruit) -> tăng lỗi, vẫn ở thẻ 1
    fireEvent.click(screen.getByTestId('wb-bucket-1'));
    expect(screen.getByText('Lỗi: 1')).toBeTruthy();
    expect(screen.getByText('Thẻ 1 / 4')).toBeTruthy();

    // Chọn đúng rổ 0 cho thẻ 1
    fireEvent.click(screen.getByTestId('wb-bucket-0'));
    expect(screen.getByText('Thẻ 2 / 4')).toBeTruthy();

    // Thẻ 2 -> rổ 1, thẻ 3 -> rổ 0, thẻ 4 -> rổ 1
    fireEvent.click(screen.getByTestId('wb-bucket-1'));
    fireEvent.click(screen.getByTestId('wb-bucket-0'));
    fireEvent.click(screen.getByTestId('wb-bucket-1'));

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith('mistakes:1');
  });

  it('6. OddOneOutRound: hiện lưới 4 thẻ và gửi optionId khi chạm món khác nhóm', () => {
    const onSubmit = vi.fn();

    render(
      <OddOneOutRound
        groupLabel="Động vật"
        options={[
          { id: 'o1', label: 'cat', emoji: '🐱', isOdd: false },
          { id: 'o2', label: 'dog', emoji: '🐶', isOdd: false },
          { id: 'o3', label: 'chair', emoji: '🪑', isOdd: true },
          { id: 'o4', label: 'duck', emoji: '🦆', isOdd: false },
        ]}
        onSubmit={onSubmit}
      />,
    );

    expect(screen.getByText('Động vật')).toBeTruthy();
    fireEvent.click(screen.getByTestId('wb-odd-o3'));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith('o3');
  });

  it('7. AnagramRound: xếp chữ từ các ô, trả lại chữ, xóa chọn và gửi đáp án', () => {
    const onSubmit = vi.fn();

    render(
      <AnagramRound
        meaning="ngôi sao"
        emoji="⭐"
        letters={['r', 'a', 's', 't']}
        onSubmit={onSubmit}
      />,
    );

    const submitBtn = screen.getByTestId('wb-anagram-submit') as HTMLButtonElement;
    expect(submitBtn.disabled).toBe(true);

    // Chọn nhầm rồi bấm trả lại từ khay
    fireEvent.click(screen.getByTestId('wb-anagram-tile-0')); // r
    fireEvent.click(screen.getByTestId('wb-anagram-slot-0')); // trả r về
    expect(submitBtn.disabled).toBe(true);

    // Chọn 2 chữ rồi bấm Xóa chọn
    fireEvent.click(screen.getByTestId('wb-anagram-tile-2')); // s
    fireEvent.click(screen.getByTestId('wb-anagram-tile-3')); // t
    fireEvent.click(screen.getByRole('button', { name: /Xóa chọn/i }));
    expect(submitBtn.disabled).toBe(true);

    // Xếp đúng "star" (s=2, t=3, a=1, r=0)
    fireEvent.click(screen.getByTestId('wb-anagram-tile-2'));
    fireEvent.click(screen.getByTestId('wb-anagram-tile-3'));
    fireEvent.click(screen.getByTestId('wb-anagram-tile-1'));
    fireEvent.click(screen.getByTestId('wb-anagram-tile-0'));

    expect(submitBtn.disabled).toBe(false);
    fireEvent.click(submitBtn);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith('star');
  });
});
