// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import manifest from '@/data/skillAudio.json';
import { VOCABULARY_TOPICS } from '@/data/vocabData';
import { LESSONS } from '@/lib/skills/content';
import { clipUrl, say, SLOW_CLIP_RATE, withClips } from '@/lib/skills/audio';
import { gapOf, pickSentences } from '@/lib/skills/dictation';
import { soundService } from '@/services/soundService';
import { speechStore, SPEECH_WATCH_MS, endSpeech } from '@/lib/speechActivity';
import { makeWord } from './helpers';

const DIR = path.resolve(__dirname, '../public/audio/skills');
const CLIPS = manifest as Record<string, string>;

afterEach(() => {
  soundService.stopSpeaking();
  endSpeech();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('âm thanh trang Kỹ năng', () => {
  it('mọi tệp trong bảng tra đều có trên ổ đĩa và không có tệp thừa', () => {
    const files = fs.readdirSync(DIR).sort();
    expect([...new Set(Object.values(CLIPS))].sort()).toEqual(files);
  });

  it('mọi thứ bài phát âm đọc đều đã thu sẵn (sửa nội dung bài thì phải chạy lại tools/tts/skills_tts.py)', () => {
    const need = new Set<string>();
    for (const l of LESSONS) {
      for (const ex of l.examples ?? []) ex.words.forEach((w) => need.add(w));
      if (l.quiz?.kind === 'pairs') l.quiz.pairs.flat().forEach((w) => need.add(w));
      if (l.quiz?.kind === 'classify') l.quiz.words.forEach(([w]) => need.add(w));
    }
    expect([...need].filter((w) => !clipUrl(w))).toEqual([]);
  });

  it('kho câu nghe chép, điền từ, shadowing đủ lớn và câu nào cũng có âm thanh', () => {
    const words = VOCABULARY_TOPICS.flatMap((t) => t.words);
    const pool = withClips(words);
    expect(pool.length).toBeGreaterThanOrEqual(190);
    const picked = pickSentences(pool, 24, 'x', '3.5-5.0');
    expect(picked).toHaveLength(24);
    expect(picked.every((p) => clipUrl(p.sentence) && gapOf(p))).toBe(true);
  });

  it('không đủ từ đã thu (ví dụ chỉ có từ tự thêm) thì giữ nguyên danh sách', () => {
    const custom = [makeWord('c1', 'zzz', { example: 'A brand new sentence.' })];
    expect(withClips(custom)).toBe(custom);
    expect(clipUrl('constructor')).toBeNull();
  });

  it('có tệp thì phát tệp (nghe chậm chỉnh tốc độ phát), sóng âm giữ đến khi tệp dừng; không có tệp thì dùng giọng máy', () => {
    vi.useFakeTimers();
    const made: { src: string; rate: number; el: HTMLAudioElement }[] = [];
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (this: HTMLAudioElement) {
      Object.defineProperty(this, 'paused', { value: false, configurable: true });
      made.push({ src: this.src, rate: this.playbackRate, el: this });
      return Promise.resolve();
    });
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    const voice = vi.spyOn(soundService, 'speakWord').mockImplementation(() => {});

    say('sheep', true);
    expect(made[0].src).toContain('/audio/skills/');
    expect(made[0].rate).toBe(SLOW_CLIP_RATE);
    vi.advanceTimersByTime(SPEECH_WATCH_MS * 5);
    expect(speechStore.get().speaking).toBe(true);
    made[0].el.onended?.(new Event('ended'));
    expect(speechStore.get().speaking).toBe(false);
    expect(voice).not.toHaveBeenCalled();

    say('a sentence that was never recorded');
    expect(voice).toHaveBeenCalledTimes(1);
  });

  it('tệp hỏng thì đọc bằng giọng máy; bị lượt khác thay thế thì không', async () => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.reject(new Error('x')));
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    const voice = vi.spyOn(soundService, 'speakWord').mockImplementation(() => {});
    say('sheep');
    say('ship');
    await new Promise((r) => setTimeout(r, 0));
    expect(voice).toHaveBeenCalledTimes(1);
    expect(voice.mock.calls[0][0]).toBe('ship');
  });
});
