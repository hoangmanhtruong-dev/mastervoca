import type { GameId } from '@/games/types';
import type { VocabWord } from '@/types/vocab';
import { buildCloze } from '@/lib/games/cloze';
import { buildBridgeQuestions } from '@/lib/games/bridge';
import { isStackable } from '@/lib/games/letterStack';
import { generateGrid, isGridWord } from '@/lib/games/wordGrid';
import { mulberry32 } from '@/lib/core/rng';

/**
 * Mỗi chủ đề hỗ trợ những trò khác nhau tuỳ dữ liệu của chính nó: trò cần câu ví dụ che từ, cụm từ đi kèm,
 * từ chỉ gồm chữ cái, hay đủ từ để dựng lưới thì chủ đề phải có đủ dữ liệu đó.
 */

/** Loại dữ liệu mà trò đòi hỏi (để hiện lý do bằng ngôn ngữ giao diện) */
export type SupportKind = 'words' | 'phrases' | 'sentences' | 'spellable' | 'gridable';

export interface TopicGameSupport {
  ok: boolean;
  kind: SupportKind;
  /** Số mục dùng được trong chủ đề này */
  have: number;
  /** Số mục tối thiểu để chơi */
  need: number;
  /** Tổng số từ của chủ đề (để hiện tỉ lệ phủ) */
  total: number;
}

const WORDS_MIN = 4;

/** Số tối thiểu từ cho các trò dùng từ nói chung */
const minWords = (id: GameId): number => (id === 'balloon-rescue' ? 3 : id === 'whack' ? 6 : WORDS_MIN);

export function topicGameSupport(id: GameId, words: readonly VocabWord[]): TopicGameSupport {
  const total = words.length;
  const make = (kind: SupportKind, have: number, need: number): TopicGameSupport => ({ ok: have >= need, kind, have, need, total });

  switch (id) {
    case 'cloze':
      return make('sentences', words.filter((w) => buildCloze(w.word, w.example) !== null).length, WORDS_MIN);
    case 'bridge':
      return make('phrases', buildBridgeQuestions(words, { max: words.length || 1, rng: mulberry32(1) }).length, WORDS_MIN);
    case 'letter-stack':
      return make('spellable', words.filter((w) => isStackable(w.word)).length, WORDS_MIN);
    case 'word-grid': {
      const gridable = words.filter((w) => isGridWord(w.word)).length;
      // Dựa trên kết quả sinh lưới thật để không hứa một lưới không dựng được
      const buildable = gridable >= 4 && generateGrid(words, { rng: mulberry32(1) }) !== null;
      return { ok: buildable, kind: 'gridable', have: gridable, need: 4, total };
    }
    default:
      return make('words', total, minWords(id));
  }
}

/** Tỉ lệ từ của chủ đề dùng được cho trò (0-1), để xếp hạng "phù hợp nhất" */
export const coverage = (s: TopicGameSupport): number => (s.total > 0 ? Math.min(1, s.have / s.total) : 0);
