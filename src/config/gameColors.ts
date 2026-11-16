import type { GameId } from '@/games/types';

/** Màu đặc riêng của từng chế độ chơi (nền) và màu chữ/icon đạt tương phản trên nền đó */
export const GAME_COLOR: Record<GameId, { bg: string; ink: string }> = {
  falling: { bg: '#2B5CFF', ink: '#FFFFFF' },
  adventure: { bg: '#30D158', ink: '#0B0B0F' },
  'weekly-boss': { bg: '#FF453A', ink: '#0B0B0F' },
  'listen-shoot': { bg: '#AF52DE', ink: '#0B0B0F' },
  endless: { bg: '#FF9F0A', ink: '#0B0B0F' },
  wordle: { bg: '#FFD60A', ink: '#0B0B0F' },
  bridge: { bg: '#5AC8FA', ink: '#0B0B0F' },
  'flip-match': { bg: '#FF375F', ink: '#0B0B0F' },
  classic: { bg: '#0A84FF', ink: '#0B0B0F' },
  quiz: { bg: '#5E5CE6', ink: '#FFFFFF' },
  'true-false': { bg: '#63E6BE', ink: '#0B0B0F' },
  garden: { bg: '#A2845E', ink: '#0B0B0F' },
  cloze: { bg: '#FF6482', ink: '#0B0B0F' },
  'balloon-rescue': { bg: '#FF8A5B', ink: '#0B0B0F' },
  whack: { bg: '#BF8F4B', ink: '#0B0B0F' },
  'lane-runner': { bg: '#64D2FF', ink: '#0B0B0F' },
  slice: { bg: '#E5484D', ink: '#0B0B0F' },
  'letter-stack': { bg: '#8E8E93', ink: '#0B0B0F' },
  'word-grid': { bg: '#32ADE6', ink: '#0B0B0F' },
};

/** 8 chế độ nổi bật ở hàng trên của trang Chơi, theo thứ tự và kích thước ô (lưới 4 cột) */
export const FEATURED: { id: GameId; size: 'big' | 'wide' | 'small' }[] = [
  { id: 'falling', size: 'big' }, // 2×2
  { id: 'adventure', size: 'small' }, // 1×1
  { id: 'weekly-boss', size: 'small' },
  { id: 'listen-shoot', size: 'wide' }, // 2×1
  { id: 'endless', size: 'wide' },
  { id: 'wordle', size: 'small' },
  { id: 'bridge', size: 'small' },
  { id: 'flip-match', size: 'wide' },
];
