// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import BridgeGame from '@/components/games/bridge/BridgeGame';
import { AUTO_ADVANCE_MS } from '@/lib/core/autoAdvance';
import { soundService } from '@/services/soundService';
import type { RoundResult, UserStats, VocabWord } from '@/types/vocab';
import { emptyStats, makeWord } from './helpers';

vi.mock('@/services/soundService', () => ({
  soundService: {
    speakWord: vi.fn(),
    playVictorySound: vi.fn(),
    playErrorSound: vi.fn(),
    playShootSound: vi.fn(),
    playHitSound: vi.fn(),
  },
}));

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-03-10T12:00:00'));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const wrap = (ui: React.ReactElement) => render(<LocaleProvider>{ui}</LocaleProvider>);
const advance = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const press = (key: string) => act(() => void fireEvent.keyDown(window, { key }));

/** Harness có state thật: mỗi lần render tạo onFinishRound và onExit mới để kiểm tra tính ổn định */
const Harness: React.FC<{
  words: VocabWord[];
  paused?: boolean;
  onFinish?: (r: RoundResult) => void;
  onExit?: () => void;
}> = ({ words: wList, paused = false, onFinish = () => {}, onExit = () => {} }) => {
  const [stats, setStats] = useState<UserStats>(() => emptyStats());
  return (
    <BridgeGame
      words={wList}
      stats={stats}
      paused={paused}
      onStatsUpdate={setStats}
      onFinishRound={(r) => onFinish(r)}
      onExit={() => onExit()}
    />
  );
};

const NAMES = [
  'river',
  'stone',
  'cloud',
  'bridge',
  'garden',
  'window',
  'planet',
  'forest',
  'castle',
  'island',
  'market',
  'silver',
];

describe('Xây cầu (BridgeGame UI)', () => {
  const words = NAMES.map((w, i) =>
    makeWord(`b${i}`, w, { collocation: `adj${i} ${w}` })
  );

  /** Xác định từ đúng của câu hỏi hiện tại từ cụm từ trên thẻ chính */
  const answer = () => {
    const phrase = document.querySelector('p.text-3xl')!.textContent!;
    const match = /adj(\d+)/.exec(phrase);
    if (!match) throw new Error(`Cannot match collocation index from "${phrase}"`);
    return words[Number(match[1])].word;
  };

  /** Chọn đáp án có chữ w */
  const pick = (w: string) => {
    const btn = screen.getByText(w, { selector: 'button' });
    act(() => void fireEvent.click(btn));
  };

  /** Tìm một đáp án sai */
  const wrongOf = (w: string) => {
    const btn = [...document.querySelectorAll('button')].find(
      (b) => /^[1-4]/.test(b.textContent!) && b.textContent!.replace(/^\d/, '') !== w
    )!;
    return btn.textContent!.replace(/^\d/, '');
  };

  it('đảo thu gọn hiện đúng mạng (3), chip ván 0/8, điểm 0, đủ 6 widget và không có button trong đảo', () => {
    wrap(<Harness words={words} />);

    const island = screen.getByTestId('br-island');
    expect(island.getAttribute('data-state')).toBe('collapsed');
    expect(island.getAttribute('data-level')).toBe('ok');

    // Không có thẻ <button> nào nằm trong đảo (quy tắc spec)
    expect(island.querySelectorAll('button')).toHaveLength(0);

    // Kiểm tra điểm ban đầu trên đảo
    const scoreEl = screen.getByTestId('br-score');
    expect(scoreEl.textContent).toBe('0');

    // 6 widget thông số bento
    expect(screen.getByTestId('br-stat-placed')).toBeTruthy();
    expect(screen.getByTestId('br-stat-lives')).toBeTruthy();
    expect(screen.getByTestId('br-stat-accuracy')).toBeTruthy();
    expect(screen.getByTestId('br-stat-streak')).toBeTruthy();
    expect(screen.getByTestId('br-stat-xp')).toBeTruthy();
    expect(screen.getByTestId('br-stat-hints')).toBeTruthy();

    expect(screen.getByTestId('br-stat-placed').textContent).toContain('0 / 8');
    expect(screen.getByTestId('br-stat-hints').textContent).toContain('2 / 2');
  });

  it('chọn đúng: br-island-event good, ván tăng, widget cập nhật, cộng điểm và âm thanh', () => {
    wrap(<Harness words={words} />);
    const correctWord = answer();

    pick(correctWord);

    // Sự kiện đảo nở ra với good
    const event = screen.getByTestId('br-island-event');
    expect(event.getAttribute('data-kind')).toBe('good');
    expect(within(event).getByText('Ván chắc!')).toBeTruthy();
    expect(screen.getByTestId('br-delta')).toBeTruthy();

    // Ván tăng
    expect(
      document.querySelectorAll('[data-testid="plank"][data-placed="true"]')
    ).toHaveLength(1);

    // Widget cập nhật
    expect(screen.getByTestId('br-stat-placed').textContent).toContain('1 / 8');
    expect(screen.getByTestId('br-stat-accuracy').textContent).toContain('100%');
    expect(screen.getByTestId('br-stat-streak').textContent).toContain('1');

    // Âm thanh chiến thắng được gọi
    expect(soundService.playVictorySound).toHaveBeenCalledTimes(1);

    // Sang câu tiếp
    press('Enter');
    expect(screen.getByText('Câu 2/11')).toBeTruthy();
  });

  it('chọn sai: br-island-event life, mạng giảm, hiện Ván gãy: 1/3, widget cập nhật', () => {
    wrap(<Harness words={words} />);
    const correctWord = answer();
    const wrongWord = wrongOf(correctWord);

    pick(wrongWord);

    // Sự kiện đảo nở ra với life
    const event = screen.getByTestId('br-island-event');
    expect(event.getAttribute('data-kind')).toBe('life');
    expect(within(event).getByText('Ván gãy!')).toBeTruthy();

    // Mạng giảm, xuất hiện dòng Ván gãy: 1/3
    expect(screen.getByText('Ván gãy: 1/3')).toBeTruthy();
    expect(screen.getByTestId('br-stat-lives').textContent).toContain('2 / 3');

    // Âm thanh báo lỗi được gọi
    expect(soundService.playErrorSound).toHaveBeenCalledTimes(1);

    // Sang câu tiếp
    press('Enter');
    expect(screen.getByText('Câu 2/11')).toBeTruthy();
  });

  it('còn 1 mạng: đảo phát warn và data-level="warn" sau khi thu gọn', () => {
    wrap(<Harness words={words} />);

    // Sai lần 1 (còn 2 mạng)
    pick(wrongOf(answer()));
    advance(2000); // chờ đảo thu gọn
    press('Enter');

    // Sai lần 2 (còn 1 mạng)
    pick(wrongOf(answer()));

    // Sự kiện nở ra là warn
    const event = screen.getByTestId('br-island-event');
    expect(event.getAttribute('data-kind')).toBe('warn');
    expect(within(event).getByText('Chỉ còn 1 ván dự phòng!')).toBeTruthy();

    // Sau khi sự kiện kết thúc thu về collapsed, data-level="warn"
    advance(2000);
    const island = screen.getByTestId('br-island');
    expect(island.getAttribute('data-state')).toBe('collapsed');
    expect(island.getAttribute('data-level')).toBe('warn');
    expect(screen.getByText('Ván gãy: 2/3')).toBeTruthy();
  });

  it('50:50: loại đúng 2 lựa chọn sai, giảm lượt 2 -> 1, ô bị loại không bấm được, hết lượt thì khoá', () => {
    wrap(<Harness words={words} />);
    const correctWord = answer();

    // Bấm phím H để kích hoạt 50:50
    press('h');

    // Đảo báo info
    const event = screen.getByTestId('br-island-event');
    expect(event.getAttribute('data-kind')).toBe('info');
    expect(within(event).getByText('Đã loại 2 lựa chọn sai')).toBeTruthy();

    // Widget trợ giúp giảm từ 2 xuống 1
    expect(screen.getByTestId('br-stat-hints').textContent).toContain('1 / 2');

    // Kiểm tra 2 nút bị loại
    const optionBtns = [...document.querySelectorAll('button')].filter((b) =>
      /^[1-4]/.test(b.textContent!)
    );
    const disabledOptions = optionBtns.filter((b) => b.hasAttribute('disabled'));
    expect(disabledOptions).toHaveLength(2);
    for (const b of disabledOptions) {
      expect(b.textContent).not.toContain(correctWord);
      expect(b.className).toContain('line-through');
    }

    // Nút đáp án đúng vẫn mở
    const correctBtn = screen.getByText(correctWord, { selector: 'button' });
    expect(correctBtn.hasAttribute('disabled')).toBe(false);

    // Bấm chọn đáp án đúng sau khi dùng 50:50 -> ván đó chỉ được 100 điểm cơ bản
    fireEvent.click(correctBtn);
    expect(screen.getByTestId('br-delta').textContent).toBe('+100');

    // Chuyển sang câu 2
    advance(2000);
    press('Enter');

    // Dùng nốt 50:50 lần 2 bằng click chuột
    const fiftyBtn = screen.getByLabelText('Trợ giúp 50:50 (phím H)');
    expect(fiftyBtn.hasAttribute('disabled')).toBe(false);
    fireEvent.click(fiftyBtn);
    expect(screen.getByTestId('br-stat-hints').textContent).toContain('0 / 2');

    // Bây giờ nút 50:50 đã hết lượt và bị khoá
    expect(fiftyBtn.hasAttribute('disabled')).toBe(true);

    // Bấm H lại không có tác dụng
    press('h');
    expect(screen.getByTestId('br-stat-hints').textContent).toContain('0 / 2');
  });

  it('nghe cụm từ (phím L hoặc nút): phát âm cả cụm collocation và báo info', () => {
    wrap(<Harness words={words} />);

    press('l');
    expect(soundService.speakWord).toHaveBeenCalledWith(expect.stringContaining('adj'));

    const event = screen.getByTestId('br-island-event');
    expect(event.getAttribute('data-kind')).toBe('info');
    expect(within(event).getByText('Phát âm cụm từ')).toBeTruthy();
  });

  it('chuỗi 3 đúng liên tiếp: br-island-event có data-kind="streak", widget chuỗi đổi nền vàng', () => {
    wrap(<Harness words={words} />);

    // Đúng câu 1
    pick(answer());
    advance(2000);
    press('Enter');

    // Đúng câu 2
    pick(answer());
    advance(2000);
    press('Enter');

    // Đúng câu 3 -> đạt chuỗi 3
    pick(answer());
    const event = screen.getByTestId('br-island-event');
    expect(event.getAttribute('data-kind')).toBe('streak');
    expect(within(event).getByText('Chuỗi ×3!')).toBeTruthy();

    // Widget streak có class nền vàng #FFD60A
    const streakWidget = screen.getByTestId('br-stat-streak');
    expect(streakWidget.className).toContain('bg-[#FFD60A]');
  });

  it('đặt đủ 8 ván: đảo báo finish ("Sang bờ an toàn!"), Enter gọi onFinishRound với gameOver: false', () => {
    const finishSpy = vi.fn();
    wrap(<Harness words={words} onFinish={finishSpy} />);

    for (let i = 0; i < 7; i++) {
      pick(answer());
      advance(1500);
      press('Enter');
    }

    // Câu thứ 8 (đặt ván thứ 8 để sang bờ)
    pick(answer());
    const event = screen.getByTestId('br-island-event');
    expect(event.getAttribute('data-kind')).toBe('finish');
    expect(within(event).getByText('Sang bờ an toàn!')).toBeTruthy();

    expect(
      document.querySelectorAll('[data-testid="plank"][data-placed="true"]')
    ).toHaveLength(8);

    // Bấm Enter kết thúc vòng
    press('Enter');
    expect(finishSpy).toHaveBeenCalledTimes(1);
    const result = finishSpy.mock.calls[0][0];
    expect(result.gameOver).toBe(false);
    expect(result.wordsLearned).toBe(8);
  });

  it('gãy 3 ván: cầu sập (bad), Enter gọi onFinishRound với gameOver: true đúng 1 lần', () => {
    const finishSpy = vi.fn();
    wrap(<Harness words={words} onFinish={finishSpy} />);

    for (let i = 0; i < 2; i++) {
      pick(wrongOf(answer()));
      advance(2000);
      press('Enter');
    }

    // Sai lần thứ 3 (gãy hết 3 ván)
    pick(wrongOf(answer()));
    const event = screen.getByTestId('br-island-event');
    expect(event.getAttribute('data-kind')).toBe('bad');
    expect(within(event).getByText('Cầu sập!')).toBeTruthy();

    press('Enter');
    expect(finishSpy).toHaveBeenCalledTimes(1);
    const result = finishSpy.mock.calls[0][0];
    expect(result.gameOver).toBe(true);

    // Bấm Enter lần nữa không gọi thêm
    press('Enter');
    expect(finishSpy).toHaveBeenCalledTimes(1);
  });

  it('Harness với state thật: đúng → không có nút tiếp và sau timer sang câu kế; stats đổi không làm xáo trộn câu', () => {
    wrap(<Harness words={words} />);
    const firstQEl = document.querySelector('p.text-3xl')!;
    const firstQid = firstQEl.getAttribute('data-qid');
    const firstPrefix = /adj\d+/.exec(firstQEl.textContent!)?.[0];
    expect(firstQid).toBeTruthy();
    expect(firstPrefix).toBeTruthy();
    expect(screen.getByTestId('br-stat-placed').textContent).toContain('0 / 8');

    // Trả lời đúng, onStatsUpdate được gọi làm Harness re-render với stats mới
    pick(answer());

    // Câu hỏi hiện tại không bị sinh lại / đổi sang câu khác chỉ vì stats đổi
    const afterQEl = document.querySelector('p.text-3xl')!;
    expect(afterQEl.getAttribute('data-qid')).toBe(firstQid);
    const afterPrefix = /adj\d+/.exec(afterQEl.textContent!)?.[0];
    expect(afterPrefix).toBe(firstPrefix);

    // Chỉ số ván tăng đúng 1 chứ không bị reset về 0
    expect(screen.getByTestId('br-stat-placed').textContent).toContain('1 / 8');

    // Nút "Câu tiếp (Enter)" KHÔNG render khi trả lời đúng
    expect(screen.queryByRole('button', { name: /Câu tiếp \(Enter\)/ })).toBeNull();

    // Trước timer: vẫn ở câu 1
    advance(AUTO_ADVANCE_MS - 200);
    expect(document.querySelector('p.text-3xl')!.getAttribute('data-qid')).toBe(firstQid);
    expect(screen.getByText('Câu 1/11')).toBeTruthy();

    // Sau timer: tự động sang câu 2
    advance(250);
    const nextQEl = document.querySelector('p.text-3xl')!;
    expect(nextQEl.getAttribute('data-qid')).not.toBe(firstQid);
    const nextPrefix = /adj\d+/.exec(nextQEl.textContent!)?.[0];
    expect(nextPrefix).not.toBe(firstPrefix);
    expect(screen.getByText('Câu 2/11')).toBeTruthy();
  });

  it('Harness: trả lời sai → có nút tiếp và KHÔNG tự chuyển', () => {
    wrap(<Harness words={words} />);
    const firstQEl = document.querySelector('p.text-3xl')!;
    const firstQid = firstQEl.getAttribute('data-qid');
    expect(screen.getByText('Câu 1/11')).toBeTruthy();

    // Trả lời sai
    pick(wrongOf(answer()));

    // Hộp phản hồi hiển thị ván gãy
    expect(screen.getByRole('status').textContent).toContain('Ván gãy rồi');

    // Nút "Câu tiếp (Enter)" CÓ render
    const nextBtn = screen.getByRole('button', { name: /Câu tiếp \(Enter\)/ });
    expect(nextBtn).toBeTruthy();

    // Sau timer: KHÔNG tự chuyển, vẫn ở câu 1
    advance(AUTO_ADVANCE_MS + 200);
    expect(document.querySelector('p.text-3xl')!.getAttribute('data-qid')).toBe(firstQid);
    expect(screen.getByText('Câu 1/11')).toBeTruthy();

    // Bấm nút tiếp mới sang câu 2
    fireEvent.click(nextBtn);
    expect(document.querySelector('p.text-3xl')!.getAttribute('data-qid')).not.toBe(firstQid);
    expect(screen.getByText('Câu 2/11')).toBeTruthy();
  });

  it('không có đủ cụm từ thì báo rõ thay vì treo', () => {
    wrap(<Harness words={[makeWord('solo', 'solo')]} />);
    expect(
      screen.getByText('Không có đủ cụm từ phù hợp trong chủ đề này.')
    ).toBeTruthy();
  });
});
