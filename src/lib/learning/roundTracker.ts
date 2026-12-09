import { RoundResult, VocabWord } from '@/types/vocab';
import { StorageService } from '@/services/storageService';

/** Tích lũy kết quả một vòng chơi (thuần logic, không đụng giao diện hay localStorage). */
export class RoundTracker {
  correct = 0;
  xp = 0;
  score = 0;
  combo = 0;
  maxCombo = 0;
  keys = 0;
  correctKeys = 0;
  missed: VocabWord[] = [];
  private startedAt = 0;

  /** Gọi khi vòng chơi thực sự bắt đầu (đo thời gian chơi) */
  begin(now: number) {
    this.startedAt = now;
  }

  /** Một từ trả lời đúng; trả về combo mới */
  hit(points = 0, keys = 1): number {
    this.combo += 1;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.correct += 1;
    this.keys += keys;
    this.correctKeys += keys;
    this.xp += StorageService.getWordXp(this.combo);
    this.score += points;
    return this.combo;
  }

  /** Một từ trả lời sai / trượt */
  miss(word: VocabWord, keys = 1) {
    this.combo = 0;
    this.keys += keys;
    if (!this.missed.some((m) => m.id === word.id)) this.missed.push(word);
  }

  /** Một lần thử sai không gắn với từ cụ thể (ví dụ nối nhầm chữ): chỉ ảnh hưởng độ chính xác và chuỗi */
  slip(keys = 1) {
    this.combo = 0;
    this.keys += keys;
  }

  result(now: number, extra: Partial<RoundResult> = {}): RoundResult {
    return {
      wordsLearned: this.correct,
      totalXp: this.xp,
      highestCombo: this.maxCombo,
      accuracy: this.keys > 0 ? Math.round((this.correctKeys / this.keys) * 100) : 100,
      missedWords: this.missed,
      score: this.score,
      keys: this.keys,
      correctKeys: this.correctKeys,
      durationMs: Math.max(0, Math.round(now - this.startedAt)),
      ...extra,
    };
  }
}
