// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { StorageService } from '@/services/storageService';

describe('khôi phục sao lưu: chặn dữ liệu bị sửa tay', () => {
  beforeEach(() => localStorage.clear());

  it('số âm / vô hạn / quá lớn bị kẹp về khoảng hợp lệ', () => {
    const ok = StorageService.importJSON(JSON.stringify({ xp: 1e12, streak: -5, highestCombo: -1, bestEndless: 'x', completedWordIds: [], mistypedWordIds: [] }));
    expect(ok).toBe(true);
    const s = StorageService.getStats();
    expect(s.xp).toBe(100_000_000);
    expect(s.streak).toBe(1);
    expect(s.highestCombo).toBe(0);
    expect(s.bestEndless).toBe(0);
  });

  it('bộ từ sai cấu trúc bị bỏ, chỉ giữ bộ hợp lệ', () => {
    const good = { id: 'custom-1', title: 'A', titleVi: 'A', description: '', icon: '', words: [] };
    StorageService.importJSON(JSON.stringify({ xp: 1, completedWordIds: [], customTopics: [good, { id: 5 }, null, { id: 'x', title: 'y' }] }));
    expect(StorageService.getCustomTopics().map((t) => t.id)).toEqual(['custom-1']);
  });
});
