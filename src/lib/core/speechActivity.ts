/**
 * Trạng thái "app đang đọc" cho sóng âm trên đảo. Web Speech API không đưa luồng âm thanh cho app,
 * nên sóng chỉ là mô phỏng: chạy/dừng theo sự kiện của giọng đọc, nhún theo `onboundary` nếu có.
 */
import { createStore } from '@/lib/core/store';

export interface SpeechActivity {
  speaking: boolean;
  text: string;
  /** Tăng mỗi khi giọng đọc sang từ mới */
  beat: number;
}

export const SPEECH_IDLE: SpeechActivity = { speaking: false, text: '', beat: 0 };
export const SPEECH_WATCH_MS = 400;

export const speechStore = createStore<SpeechActivity>(() => SPEECH_IDLE);

let current = 0;
let watch: ReturnType<typeof setInterval> | null = null;

function stopWatch(): void {
  if (watch) clearInterval(watch);
  watch = null;
}

/** Bắt đầu một lượt đọc; trả mã lượt để sự kiện của lượt cũ không tắt nhầm lượt mới */
export function beginSpeech(text: string, alive?: () => boolean): number {
  const token = ++current;
  speechStore.set({ speaking: true, text, beat: 0 });
  stopWatch();
  // Có nơi gọi thẳng speechSynthesis.cancel() và trình duyệt không phải lúc nào cũng bắn onend: tự kiểm tra
  let quiet = 0;
  watch = setInterval(() => {
    // Phát từ tệp âm thanh thì `alive` cho biết tệp còn đang phát; giọng của máy thì hỏi speechSynthesis
    const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;
    if (alive ? alive() : synth && (synth.speaking || synth.pending)) quiet = 0;
    else if (++quiet >= 2) endSpeech(token);
  }, SPEECH_WATCH_MS);
  return token;
}

export function beatSpeech(token: number): void {
  if (token !== current) return;
  const s = speechStore.get();
  if (s.speaking) speechStore.set({ ...s, beat: s.beat + 1 });
}

export function endSpeech(token: number = current): void {
  if (token !== current) return;
  stopWatch();
  if (speechStore.get().speaking) speechStore.set(SPEECH_IDLE);
}
