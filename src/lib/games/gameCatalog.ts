import type { GameCategory, GameDefinition, GameId } from '@/games/types';
import { fold } from '@/lib/core/search';

/** Nhóm hiển thị ở sảnh trò chơi: các chế độ không gắn chủ đề gom thành "Đặc biệt", còn lại theo kỹ năng */
export type GameGroup = 'special' | Exclude<GameCategory, 'retention'>;

export const GROUP_ORDER: GameGroup[] = ['special', 'meaning', 'spelling', 'listening', 'context'];

/** Khoá i18n: nhãn ngắn (thẻ nhỏ trên card) và nhãn tab */
export const GROUP_TAG_KEY: Record<GameGroup, string> = {
  special: 'Đặc biệt',
  meaning: 'Nhớ nghĩa',
  spelling: 'Chính tả',
  listening: 'Nghe',
  context: 'Ngữ cảnh',
};
export const GROUP_TAB_KEY: Record<GameGroup, string> = {
  special: 'Chế độ Đặc biệt',
  meaning: 'Nhớ nghĩa',
  spelling: 'Chính tả',
  listening: 'Nghe & Phản xạ',
  context: 'Ngữ cảnh',
};

/** Tông màu theo nhóm (chuỗi class viết đủ để Tailwind nhận diện) */
export const GROUP_STYLE: Record<GameGroup, { box: string; text: string; glow: string }> = {
  special: { box: 'bg-amber-500/15', text: 'text-amber-600 dark:text-amber-400', glow: 'text-amber-500' },
  meaning: { box: 'bg-blue-500/15', text: 'text-blue-600 dark:text-blue-400', glow: 'text-blue-500' },
  spelling: { box: 'bg-cyan-500/15', text: 'text-cyan-600 dark:text-cyan-400', glow: 'text-cyan-500' },
  listening: { box: 'bg-purple-500/15', text: 'text-purple-600 dark:text-purple-400', glow: 'text-purple-500' },
  context: { box: 'bg-emerald-500/15', text: 'text-emerald-600 dark:text-emerald-400', glow: 'text-emerald-500' },
};

export const gameGroup = (g: Pick<GameDefinition, 'source' | 'category'>): GameGroup => (g.source !== 'topic' ? 'special' : g.category === 'retention' ? 'special' : g.category);

/** Chế độ cần chọn nguồn từ (chủ đề hoặc từ khó) trước khi chơi */
export const needsSource = (g: Pick<GameDefinition, 'source'>): boolean => g.source === 'topic';

/** Các ý luật chơi ngắn hiện ở bảng khởi hành (khoá i18n) */
export const RULE_PILLS: Record<GameId, string[]> = {
  falling: ['Phản xạ gõ phím', 'Combo thưởng XP'],
  classic: ['Gõ để bắn', 'Đấu trường 3D'],
  quiz: ['Tối đa 20 câu', 'Có câu nghe'],
  endless: ['3 mạng', 'Ngày càng nhanh', 'Có bảng xếp hạng'],
  'true-false': ['60 giây', 'Chuỗi đúng nhân điểm'],
  'flip-match': ['Ghép từ với nghĩa', 'Tính thời gian và lượt'],
  garden: ['Ôn tập ngắt quãng', 'Không tính vào trần từ ngày'],
  wordle: ['Mỗi ngày một từ', '6 lượt đoán'],
  'listen-shoot': ['Chỉ nghe, không thấy chữ', 'Gõ lại từ đã nghe'],
  cloze: ['Điền chỗ trống', 'Kéo hoặc chọn từ'],
  'balloon-rescue': ['6 quả bóng', 'Đoán từng chữ'],
  whack: ['3 mạng', '45 giây'],
  'lane-runner': ['3 mạng', '3 làn đường'],
  slice: ['3 mạng', 'Vuốt chuột hoặc phím 1-4'],
  'weekly-boss': ['3 tim', 'Có bảng xếp hạng', 'Từ bạn hay sai trong tuần'],
  bridge: ['3 ván gãy là thua', '8 ván để sang bờ'],
  'letter-stack': ['3 mạng', 'Có giới hạn thời gian'],
  'word-grid': ['Nối ô liền kề', '4-7 từ mỗi lưới'],
  adventure: ['5 chặng mỗi đảo', 'Thưởng 1-3 sao'],
};

export interface CatalogFilter {
  group: GameGroup | 'all';
  query: string;
  proOnly: boolean;
  favOnly: boolean;
  favs: readonly string[];
}

/** Lọc danh mục theo nhóm, ô tìm (theo tên đã dịch và mô tả, không phân biệt dấu), chỉ Pro, chỉ yêu thích */
export function filterCatalog(games: readonly GameDefinition[], f: CatalogFilter, tr: (key: string) => string): GameDefinition[] {
  const q = fold(f.query);
  return games.filter((g) => {
    if (f.group !== 'all' && gameGroup(g) !== f.group) return false;
    if (f.proOnly && g.access !== 'pro') return false;
    if (f.favOnly && !f.favs.includes(g.id)) return false;
    if (!q) return true;
    return fold(`${tr(g.nameKey)} ${tr(g.descKey)} ${g.nameKey}`).includes(q);
  });
}

export function groupCounts(games: readonly GameDefinition[]): Record<GameGroup | 'all', number> {
  const c: Record<GameGroup | 'all', number> = { all: games.length, special: 0, meaning: 0, spelling: 0, listening: 0, context: 0 };
  for (const g of games) c[gameGroup(g)]++;
  return c;
}
