// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup } from '@testing-library/react';
import { StorageService } from '@/services/storageService';
import { applyAccent } from '@/lib/core/accent';
import { rankFeatured } from '@/lib/games/gameRank';
import { emptyStats } from './helpers';

vi.mock('@/services/soundService', () => ({ soundService: { setSoundEnabled: vi.fn(), speakWord: vi.fn() } }));

const seed = (over: Record<string, unknown>) => localStorage.setItem('study_voca_stats_v1', JSON.stringify(emptyStats(over)));

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  applyAccent(undefined);
});

describe('cửa hàng (StorageService)', () => {
  it('mua đồ trừ XP khả dụng, giữ nguyên tổng XP, không mua trùng hoặc khi thiếu XP', () => {
    seed({ xp: 500 });
    expect(StorageService.buyItem('accent-violet')).toMatchObject({ xp: 500, spent: 200, owned: ['accent-violet'] });
    expect(StorageService.buyItem('accent-violet')).toBeNull();
    expect(StorageService.buyItem('card-sunset')).toMatchObject({ spent: 450 });
    expect(StorageService.buyItem('avatar-lion')).toBeNull(); // còn 50 XP
    expect(StorageService.buyItem('khong-co')).toBeNull();
    expect(StorageService.buyItem('accent-ocean')).toBeNull(); // đồ có sẵn không bán
  });

  it('chỉ dùng được đồ đã sở hữu hoặc có sẵn', () => {
    seed({ xp: 500 });
    expect(StorageService.equipItem('accent-rose')).toBeNull();
    StorageService.buyItem('accent-rose');
    expect(StorageService.equipItem('accent-rose')?.equipped?.accent).toBe('accent-rose');
    expect(StorageService.equipItem('accent-ocean')?.equipped?.accent).toBe('accent-ocean');
    expect(StorageService.equipItem('avatar-lion')).toBeNull(); // ảnh đại diện do hồ sơ quản lý
  });

  it('khôi phục dữ liệu bỏ vật phẩm lạ và đồ đang dùng khi chưa sở hữu', () => {
    const json = JSON.stringify({ ...emptyStats({ xp: 100 }), spent: 9999, owned: ['accent-mint', 'hack', 5], equipped: { accent: 'accent-rose', card: 'card-default' }, gamePlays: { wordle: 4, 'x y': 9 } });
    expect(StorageService.importJSON(json)).toBe(true);
    const s = StorageService.getStats();
    expect(s.owned).toEqual(['accent-mint']);
    expect(s.spent).toBe(100); // không vượt tổng XP
    expect(s.equipped).toEqual({ accent: undefined, card: 'card-default' });
    expect(s.gamePlays).toEqual({ wordle: 4 });
  });

  it('ghi nhận lượt chơi từng trò', () => {
    seed({});
    StorageService.recordGamePlay('wordle');
    expect(StorageService.recordGamePlay('wordle').gamePlays).toEqual({ wordle: 2 });
  });
});

describe('màu nhấn', () => {
  it('áp màu đã mua, màu mặc định thì gỡ ghi đè', () => {
    applyAccent('accent-violet');
    expect(document.getElementById('mv-accent')?.textContent).toContain('#7c4dff');
    applyAccent('accent-ocean');
    expect(document.getElementById('mv-accent')).toBeNull();
  });
});

describe('rankFeatured (D4)', () => {
  const all = ['a', 'b', 'c', 'd', 'e'];
  const defaults = ['a', 'b', 'c'];
  it('không có lượt chơi thì theo mặc định', () => {
    expect(rankFeatured(undefined, [], defaults, all, 3)).toEqual(['a', 'b', 'c']);
  });
  it('trò chơi nhiều nhất lên ô đầu, yêu thích ghim trước cả', () => {
    expect(rankFeatured({ e: 9, c: 3 }, [], defaults, all, 3)).toEqual(['e', 'c', 'a']);
    expect(rankFeatured({ e: 9 }, ['d'], defaults, all, 3)).toEqual(['d', 'e', 'a']);
  });
  it('bỏ id lạ, không trùng, đúng giới hạn', () => {
    expect(rankFeatured({ zzz: 50, a: 1 }, ['a', 'a'], defaults, all, 2)).toEqual(['a', 'b']);
  });
});

