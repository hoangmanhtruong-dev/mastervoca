import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StorageService, DAILY_BONUS_XP, DAILY_GOAL } from '@/services/storageService';
import { makeTopic, makeWord } from './helpers';

const at = (iso: string) => vi.setSystemTime(new Date(iso));

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
  at('2026-03-10T12:00:00');
});
afterEach(() => vi.useRealTimers());

describe('ôn tập ngắt quãng (Leitner)', () => {
  it('từ mới đúng lần đầu: lên hộp 1, hẹn ôn ngày mai', () => {
    const s = StorageService.recordWordSuccess('w1', 0);
    expect(s.srs!.w1).toMatchObject({ box: 1, due: '2026-03-11', seen: 1, wrong: 0 });
    expect(s.completedWordIds).toContain('w1');
  });

  it('ghi ngày ôn gần nhất: đúng = hôm nay; sai = lùi 3 ngày để từ rơi vào vùng sắp quên', () => {
    expect(StorageService.recordWordSuccess('w1', 0).srs!.w1.last).toBe('2026-03-10');
    expect(StorageService.recordWordError('w1').srs!.w1.last).toBe('2026-03-07');
  });

  it('đếm phiên "Ôn 3 phút" theo ngày, sang ngày mới thì về 0', () => {
    expect(StorageService.getRescueToday(StorageService.getStats())).toBe(0);
    StorageService.recordRescueStart();
    const s = StorageService.recordRescueStart();
    expect(StorageService.getRescueToday(s)).toBe(2);
    at('2026-03-11T09:00:00');
    expect(StorageService.getRescueToday(StorageService.getStats())).toBe(0);
  });

  it('chơi lại cùng ngày không làm tăng hộp', () => {
    StorageService.recordWordSuccess('w1', 0);
    const s = StorageService.recordWordSuccess('w1', 0);
    expect(s.srs!.w1.box).toBe(1);
    expect(s.srs!.w1.seen).toBe(2);
  });

  it('đến hạn rồi đúng thì lên hộp tiếp theo với khoảng ôn dài hơn', () => {
    StorageService.recordWordSuccess('w1', 0);
    at('2026-03-11T09:00:00');
    let s = StorageService.recordWordSuccess('w1', 0);
    expect(s.srs!.w1).toMatchObject({ box: 2, due: '2026-03-14' });
    at('2026-03-14T09:00:00');
    s = StorageService.recordWordSuccess('w1', 0);
    expect(s.srs!.w1).toMatchObject({ box: 3, due: '2026-03-21' });
  });

  it('hộp tối đa là 5 (30 ngày)', () => {
    let day = 10;
    let s = StorageService.getStats();
    for (let i = 0; i < 8; i++) {
      at(`2026-${day < 31 ? '03' : '04'}-${String(((day - 1) % 31) + 1).padStart(2, '0')}T09:00:00`);
      s = StorageService.recordWordSuccess('w1', 0);
      day += 31; // luôn vượt hạn
      at(`2027-0${(i % 9) + 1}-15T09:00:00`);
    }
    expect(s.srs!.w1.box).toBeLessThanOrEqual(5);
  });

  it('sai thì về hộp 1 và đến hạn ngay hôm nay', () => {
    StorageService.recordWordSuccess('w1', 0);
    at('2026-03-11T09:00:00');
    StorageService.recordWordSuccess('w1', 0); // hộp 2
    const s = StorageService.recordWordError('w1');
    expect(s.srs!.w1).toMatchObject({ box: 1, due: '2026-03-11', wrong: 1 });
    expect(s.mistypedWordIds).toContain('w1');
    expect(StorageService.getDueWordIds(s)).toContain('w1');
  });

  it('chỉ từ đã học và đến hạn mới nằm trong danh sách ôn', () => {
    const topics = [makeTopic('t', '0-3.0', [makeWord('w1'), makeWord('w2')])];
    let s = StorageService.recordWordSuccess('w1', 0);
    expect(StorageService.getDueWords(s, topics)).toHaveLength(0); // hẹn ngày mai
    at('2026-03-11T08:00:00');
    s = StorageService.getStats();
    expect(StorageService.getDueWords(s, topics).map((w) => w.id)).toEqual(['w1']);
  });
});

describe('nhiệm vụ ngày và lịch sử', () => {
  it('đủ mục tiêu thì nhận thưởng đúng một lần', () => {
    let xpExpected = 0;
    let s = StorageService.getStats();
    for (let i = 0; i < DAILY_GOAL + 5; i++) {
      s = StorageService.recordWordSuccess(`w${i}`, 0);
      xpExpected += StorageService.getWordXp(0);
    }
    expect(s.daily).toMatchObject({ kills: DAILY_GOAL + 5, claimed: true });
    expect(s.xp).toBe(xpExpected + DAILY_BONUS_XP);
    expect(s.history!['2026-03-10'].words).toBe(DAILY_GOAL + 5);
  });

  it('sang ngày mới thì nhiệm vụ được reset', () => {
    StorageService.recordWordSuccess('w1', 0);
    at('2026-03-11T08:00:00');
    const s = StorageService.getStats();
    expect(s.daily).toMatchObject({ date: '2026-03-11', kills: 0, claimed: false });
  });

  it('recordSession cộng dồn trong ngày', () => {
    StorageService.recordSession({ keys: 10, correct: 8, ms: 5000 });
    const s = StorageService.recordSession({ keys: 5, correct: 5, ms: 2000 });
    expect(s.history!['2026-03-10']).toMatchObject({ keys: 15, correct: 13, ms: 7000 });
  });
});

describe('streak theo ngày địa phương', () => {
  it('ngày liên tiếp tăng, bỏ ngày thì reset', () => {
    expect(StorageService.getStats().streak).toBe(1);
    at('2026-03-11T08:00:00');
    expect(StorageService.getStats().streak).toBe(2);
    at('2026-03-12T23:59:00');
    expect(StorageService.getStats().streak).toBe(3);
    at('2026-03-15T08:00:00');
    expect(StorageService.getStats().streak).toBe(1);
  });
});

describe('kỷ lục sinh tồn', () => {
  it('chỉ phá kỷ lục khi điểm cao hơn', () => {
    expect(StorageService.submitEndlessScore(100)).toBe(true);
    expect(StorageService.submitEndlessScore(50)).toBe(false);
    expect(StorageService.submitEndlessScore(100)).toBe(false);
    expect(StorageService.getStats().bestEndless).toBe(100);
  });
});

describe('XP mỗi từ', () => {
  it('tăng theo combo và có trần', () => {
    expect(StorageService.getWordXp(0)).toBe(15);
    expect(StorageService.getWordXp(5)).toBe(25);
    expect(StorageService.getWordXp(500)).toBe(35);
    expect(StorageService.getWordXp(-3)).toBe(15);
  });
});

describe('sao lưu / khôi phục', () => {
  it('xuất rồi nhập lại giữ nguyên tiến độ và bộ từ tùy chỉnh', () => {
    StorageService.recordWordSuccess('w1', 0);
    StorageService.saveCustomTopics([makeTopic('custom-1', '3.5-5.0', [makeWord('cw-1')])]);
    const json = StorageService.exportJSON();

    localStorage.clear();
    expect(StorageService.importJSON(json)).toBe(true);
    const s = StorageService.getStats();
    expect(s.completedWordIds).toContain('w1');
    expect(s.srs!.w1).toBeDefined();
    expect(StorageService.getCustomTopics().map((t) => t.id)).toEqual(['custom-1']);
  });

  it('từ chối dữ liệu sai định dạng', () => {
    expect(StorageService.importJSON('không phải json')).toBe(false);
    expect(StorageService.importJSON('{}')).toBe(false);
    expect(StorageService.importJSON('{"xp":"1","completedWordIds":[]}')).toBe(false);
    expect(StorageService.importJSON('{"xp":1,"completedWordIds":[1,2]}')).toBe(false);
  });

  it('dữ liệu cũ thiếu trường mới vẫn đọc được và được bổ sung', () => {
    localStorage.setItem(
      'study_voca_stats_v1',
      JSON.stringify({ xp: 10, streak: 3, lastActiveDate: '2026-03-10', completedWordIds: ['a'], mistypedWordIds: [], highestCombo: 2, soundEnabled: true })
    );
    const s = StorageService.getStats();
    expect(s.srs).toEqual({});
    expect(s.history).toEqual({});
    expect(s.daily).toMatchObject({ kills: 0 });
    expect(s.xp).toBe(10);
  });
});
