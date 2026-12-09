export type PronunciationResult = {
  score: number;
  stars: 1 | 2 | 3;
  heard: string;
  matched: boolean;
  feedback: string;
};

export function isSpeechRecognitionSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as Record<string, unknown>;
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

function normalize(s: string): string {
  return (s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s'-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(
        prev[j] + 1,
        cur[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    prev = cur;
  }
  return prev[b.length];
}

function similarity(a: string, b: string): number {
  const max = Math.max(a.length, b.length);
  if (max === 0) return 0;
  return 1 - levenshtein(a, b) / max;
}

export function scorePronunciation(targetWord: string, transcript: string): PronunciationResult {
  const target = normalize(targetWord);
  const heardNorm = normalize(transcript);
  let best = 0;
  if (target && heardNorm) {
    const candidates = [heardNorm, ...heardNorm.split(' ')];
    for (const c of candidates) {
      best = Math.max(best, similarity(target, c));
    }
  }
  const score = Math.round(best * 100);
  const heard = (transcript || '').trim();
  if (score >= 88) {
    return { score, stars: 3, heard, matched: true, feedback: 'Phát âm chuẩn lắm!' };
  }
  if (score >= 65) {
    return {
      score,
      stars: 2,
      heard,
      matched: true,
      feedback: 'Gần chuẩn rồi, thử đọc rõ thêm chút nhé!',
    };
  }
  return {
    score,
    stars: 1,
    heard,
    matched: false,
    feedback: 'Chưa khớp — nghe lại giọng chậm rồi đọc lại nhé!',
  };
}
