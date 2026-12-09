import type { ComponentType } from 'react';
import type { LucideIcon } from 'lucide-react';
import type { LevelBand, RoundResult, UserStats, VocabWord } from '@/types/vocab';

/** Thêm id mới vào đây khi bổ sung game (xem docs/PLAN.md mục 5) */
export type GameId =
  | 'falling'
  | 'classic'
  | 'quiz'
  | 'endless'
  | 'true-false'
  | 'flip-match'
  | 'garden'
  | 'wordle'
  | 'listen-shoot'
  | 'cloze'
  | 'balloon-rescue'
  | 'whack'
  | 'lane-runner'
  | 'slice'
  | 'weekly-boss'
  | 'bridge'
  | 'letter-stack'
  | 'word-grid'
  | 'adventure';

export type GameCategory = 'meaning' | 'spelling' | 'listening' | 'context' | 'retention';
export type GameTier = 'flagship' | 'quick';
export type GameAgeGroup = 0 | 1 | 2;

/** Hợp đồng chung: mọi game nhận cùng props và báo kết quả bằng RoundResult */
export interface GameProps {
  words: VocabWord[];
  /** Cấp độ đang chọn ở màn Học (dùng cho game độc lập như Wordle) */
  band?: LevelBand;
  stats: UserStats;
  /** true khi có modal đang mở */
  paused?: boolean;
  onStatsUpdate: (stats: UserStats) => void;
  onFinishRound: (result: RoundResult) => void;
  onExit: () => void;
}

export interface GameDefinition {
  id: GameId;
  /** Khoá i18n (câu tiếng Việt gốc) */
  nameKey: string;
  descKey: string;
  category: GameCategory;
  /** Tầng hiển thị ở GameLauncher: 4 Flagship Pixel Arenas hoặc 15 Quick Games */
  tier: GameTier;
  /** Nhóm tuổi phù hợp: 0 = 0–3 tuổi, 1 = 4–6 tuổi, 2 = 7–10 tuổi */
  ageGroups: readonly GameAgeGroup[];
  access: 'free' | 'pro';
  /**
   * 'topic': người chơi chọn chủ đề; 'learned': tự lấy từ các từ đã học;
   * 'standalone': màn riêng nhận toàn bộ từ, tự lo tiến trình (Wordle, Vườn), không bị giới hạn theo trần từ mỗi ngày
   */
  source: 'topic' | 'learned' | 'standalone';
  icon: LucideIcon;
  Component: ComponentType<GameProps>;
}
