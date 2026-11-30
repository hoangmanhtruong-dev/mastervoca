/**
 * Âm thanh trang Kỹ năng: ưu tiên tệp Kokoro tạo sẵn (tools/tts/skills_tts.py), không có tệp thì dùng giọng của máy.
 */
import manifest from '@/data/skillAudio.json';
import { soundService } from '@/services/soundService';
import type { VocabWord } from '@/types/vocab';

const CLIPS = manifest as Record<string, string>;
/** Tốc độ khi bấm Nghe chậm: tệp thu sẵn chỉnh bằng tốc độ phát (trình duyệt giữ nguyên cao độ) */
export const SLOW_CLIP_RATE = 0.75;
const SLOW_VOICE_RATE = 0.65;

export const clipUrl = (text: string): string | null => (Object.hasOwn(CLIPS, text) ? `/audio/skills/${CLIPS[text]}` : null);

export function say(text: string, slow = false): void {
  const fallback = () => soundService.speakWord(text, undefined, slow ? SLOW_VOICE_RATE : undefined);
  const url = clipUrl(text);
  if (url) soundService.playClip(url, text, slow ? SLOW_CLIP_RATE : 1, fallback);
  else fallback();
}

/** Chỉ giữ từ có câu ví dụ đã thu sẵn; còn quá ít thì giữ nguyên danh sách */
export function withClips(words: VocabWord[]): VocabWord[] {
  const ready = words.filter((w) => clipUrl(w.example));
  return ready.length >= 8 ? ready : words;
}
