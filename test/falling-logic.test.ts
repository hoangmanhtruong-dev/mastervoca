import { describe, expect, it } from 'vitest';
import {
  accuracyPct,
  comboMilestone,
  DEFAULT_AUDIO_REPEAT_INTERVAL_MS,
  killDelta,
  livesLevel,
  pickAudioFocus,
  shouldRepeatAudio,
  wpm,
} from '@/lib/games/falling';

describe('falling-logic (src/lib/falling.ts)', () => {
  describe('wpm', () => {
    it('trả về 0 khi thời gian < 5 giây', () => {
      expect(wpm(10, 0)).toBe(0);
      expect(wpm(25, 4.9)).toBe(0);
      expect(wpm(0, 3)).toBe(0);
    });

    it('trả về 0 khi không có phím đúng hoặc phím đúng âm', () => {
      expect(wpm(0, 10)).toBe(0);
      expect(wpm(-5, 10)).toBe(0);
    });

    it('tính đúng WPM theo chuẩn 5 phím = 1 từ và làm tròn', () => {
      // 50 phím đúng trong 60s -> (50 / 5) * (60 / 60) = 10 từ/phút
      expect(wpm(50, 60)).toBe(10);

      // 25 phím đúng trong 10s -> (25 / 5) * (60 / 10) = 5 * 6 = 30 WPM
      expect(wpm(25, 10)).toBe(30);

      // 12 phím đúng trong 10s -> 2.4 * 6 = 14.4 -> làm tròn 14 WPM
      expect(wpm(12, 10)).toBe(14);

      // 13 phím đúng trong 10s -> 2.6 * 6 = 15.6 -> làm tròn 16 WPM
      expect(wpm(13, 10)).toBe(16);

      // Đúng ngay ngưỡng 5 giây
      expect(wpm(5, 5)).toBe(12);
    });
  });

  describe('accuracyPct', () => {
    it('trả về 100% khi chưa gõ phím nào (keys <= 0)', () => {
      expect(accuracyPct(0, 0)).toBe(100);
      expect(accuracyPct(0, -1)).toBe(100);
    });

    it('tính đúng phần trăm làm tròn', () => {
      expect(accuracyPct(10, 10)).toBe(100);
      expect(accuracyPct(0, 10)).toBe(0);
      expect(accuracyPct(9, 10)).toBe(90);
      expect(accuracyPct(1, 3)).toBe(33);
      expect(accuracyPct(2, 3)).toBe(67);
      expect(accuracyPct(19, 20)).toBe(95);
    });

    it('xử lý phím correct âm an toàn', () => {
      expect(accuracyPct(-2, 10)).toBe(0);
    });
  });

  describe('comboMilestone', () => {
    it('trả về true ở các mốc 3, 5, 8, 10, 15, 20, 30, 50', () => {
      const milestones = [3, 5, 8, 10, 15, 20, 30, 50];
      for (const m of milestones) {
        expect(comboMilestone(m)).toBe(true);
      }
    });

    it('trả về false ở các mốc khác', () => {
      const nonMilestones = [0, 1, 2, 4, 6, 7, 9, 11, 14, 16, 25, 29, 31, 49, 51, 100];
      for (const val of nonMilestones) {
        expect(comboMilestone(val)).toBe(false);
      }
    });
  });

  describe('livesLevel', () => {
    it('trả về "ok" khi lives >= 2', () => {
      expect(livesLevel(3)).toBe('ok');
      expect(livesLevel(2)).toBe('ok');
    });

    it('trả về "warn" khi lives <= 1', () => {
      expect(livesLevel(1)).toBe('warn');
      expect(livesLevel(0)).toBe('warn');
      expect(livesLevel(-1)).toBe('warn');
    });
  });

  describe('killDelta', () => {
    it('tính đúng số điểm tăng thêm', () => {
      expect(killDelta(0, 50)).toBe(50);
      expect(killDelta(120, 185)).toBe(65);
      expect(killDelta(200, 200)).toBe(0);
      expect(killDelta(300, 250)).toBe(0);
    });
  });

  describe('pickAudioFocus', () => {
    it('trả về null khi mảng rỗng', () => {
      expect(pickAudioFocus([])).toBeNull();
    });

    it('trả về phần tử duy nhất nếu mảng có 1 phần tử', () => {
      const item = { id: 'w1', y: 150 };
      expect(pickAudioFocus([item])).toBe(item);
    });

    it('chọn từ thấp nhất (toạ độ y lớn nhất - gần vạch thua nhất)', () => {
      const topWord = { id: 'top', y: 50 };
      const midWord = { id: 'mid', y: 200 };
      const bottomWord = { id: 'bottom', y: 480 };

      expect(pickAudioFocus([topWord, midWord, bottomWord])).toBe(bottomWord);
      expect(pickAudioFocus([bottomWord, topWord, midWord])).toBe(bottomWord);
    });

    it('giữ phần tử đầu tiên nếu 2 từ có cùng toạ độ y lớn nhất', () => {
      const wordA = { id: 'a', y: 300 };
      const wordB = { id: 'b', y: 300 };
      expect(pickAudioFocus([wordA, wordB])).toBe(wordA);
    });
  });

  describe('shouldRepeatAudio', () => {
    it('hằng số mặc định là 3500ms (~3.5 giây)', () => {
      expect(DEFAULT_AUDIO_REPEAT_INTERVAL_MS).toBe(3500);
    });

    it('trả về false khi đang phát âm (isSpeaking = true)', () => {
      expect(shouldRepeatAudio(10000, 5000, 3500, true)).toBe(false);
      expect(shouldRepeatAudio(10000, 5000, true)).toBe(false);
      expect(shouldRepeatAudio(10000, 5000, { intervalMs: 3500, isSpeaking: true })).toBe(false);
    });

    it('trả về false khi chưa đủ thời gian lặp lại (~3.5 giây)', () => {
      // 3499ms trôi qua (< 3500ms)
      expect(shouldRepeatAudio(3499, 0)).toBe(false);
      expect(shouldRepeatAudio(7499, 4000)).toBe(false);
    });

    it('trả về true khi vừa đủ hoặc vượt quá thời gian lặp lại', () => {
      // Đúng 3500ms
      expect(shouldRepeatAudio(3500, 0)).toBe(true);
      // Hơn 3500ms
      expect(shouldRepeatAudio(8000, 4000)).toBe(true);
    });

    it('hỗ trợ cấu hình khoảng thời gian tuỳ chỉnh', () => {
      // interval 2000ms
      expect(shouldRepeatAudio(5000, 3500, 2000)).toBe(false);
      expect(shouldRepeatAudio(5500, 3500, 2000)).toBe(true);

      // dạng options object
      expect(shouldRepeatAudio(5500, 3500, { intervalMs: 2000, isSpeaking: false })).toBe(true);
      expect(shouldRepeatAudio(5500, 3500, { intervalMs: 2000, isSpeaking: true })).toBe(false);
    });
  });
});
