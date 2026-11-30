// Web Audio API Synthesizer & Web Speech API Engine with Dynamic Musical Progression
import { beatSpeech, beginSpeech, endSpeech } from '@/lib/speechActivity';

export type KeySoundKind = 'off' | 'soft' | 'clicky';
export type AmbientKind = 'rain' | 'lofi';

class SoundService {
  private audioCtx: AudioContext | null = null;
  private soundEnabled: boolean = true;

  // Âm giai nhạc trưởng C Major scale tăng dần cao độ theo combo:
  // C5, D5, E5, F5, G5, A5, B5, C6, D6, E6, G6
  private musicalScale = [
    523.25, // C5
    587.33, // D5
    659.25, // E5
    698.46, // F5
    783.99, // G5
    880.0,  // A5
    987.77, // B5
    1046.5, // C6
    1174.66,// D6
    1318.51,// E6
    1567.98 // G6
  ];

  public setSoundEnabled(enabled: boolean) {
    this.soundEnabled = enabled;
  }

  public isSoundEnabled(): boolean {
    return this.soundEnabled;
  }

  private initAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.audioCtx) {
      const AudioContextClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioContextClass) {
        this.audioCtx = new AudioContextClass();
      }
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume();
    }
    return this.audioCtx;
  }

  // Tiếng bắn nòng pháo laser (Pew / Whoosh có độ nén âm sắc)
  public playShootSound() {
    if (!this.soundEnabled) return;
    const ctx = this.initAudioContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(450, now);
      osc.frequency.exponentialRampToValueAtTime(950, now + 0.08);

      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.12);
    } catch (e) {
      console.warn('Shoot sound error', e);
    }
  }

  // Tiếng găm trúng slot: Âm chuông pha lê leo thang cao độ theo streak
  public playHitSound(comboIndex: number = 0) {
    if (!this.soundEnabled) return;
    const ctx = this.initAudioContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      // Chọn nốt nhạc theo comboIndex
      const noteFreq = this.musicalScale[comboIndex % this.musicalScale.length];

      // Oscillator 1: Nốt nhạc chính (Sine trong trẻo)
      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(noteFreq, now);

      gain1.gain.setValueAtTime(0.25, now);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc1.start(now);
      osc1.stop(now + 0.3);

      // Oscillator 2: Hài âm pha lê lấp lánh (Sparkle overtone)
      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(noteFreq * 2, now);

      gain2.gain.setValueAtTime(0.12, now);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.start(now);
      osc2.stop(now + 0.2);
    } catch (e) {
      console.warn('Hit sound error', e);
    }
  }

  // Tiếng thăng hoa khi đạt chuỗi Combo cao (Fever Chime)
  public playFeverSound() {
    if (!this.soundEnabled) return;
    const ctx = this.initAudioContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const notes = [659.25, 783.99, 987.77, 1318.51]; // E5, G5, B5, E6
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.05);

        gain.gain.setValueAtTime(0.18, now + i * 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.05 + 0.25);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(now + i * 0.05);
        osc.stop(now + i * 0.05 + 0.28);
      });
    } catch (e) {
      console.warn('Fever sound error', e);
    }
  }

  // Nhạc nền tổng hợp (cửa hàng): 'rain' là tiếng mưa, 'lofi' là chuỗi hợp âm chậm. Âm lượng nhỏ, dừng bằng stopAmbient
  private ambientNodes: AudioNode[] = [];
  private ambientTimer: ReturnType<typeof setInterval> | null = null;
  private ambientKind: AmbientKind | null = null;

  public getAmbient(): AmbientKind | null {
    return this.ambientKind;
  }

  public stopAmbient() {
    if (this.ambientTimer) clearInterval(this.ambientTimer);
    this.ambientTimer = null;
    this.ambientKind = null;
    for (const n of this.ambientNodes) {
      try {
        (n as AudioScheduledSourceNode).stop?.();
      } catch {
        // đã dừng
      }
      try {
        n.disconnect();
      } catch {
        // đã ngắt
      }
    }
    this.ambientNodes = [];
  }

  public startAmbient(kind: AmbientKind) {
    this.stopAmbient();
    if (!this.soundEnabled) return;
    const ctx = this.initAudioContext();
    if (!ctx) return;
    this.ambientKind = kind;
    try {
      const master = ctx.createGain();
      master.gain.value = 0.0001;
      master.gain.exponentialRampToValueAtTime(kind === 'rain' ? 0.1 : 0.07, ctx.currentTime + 1.5);
      master.connect(ctx.destination);
      this.ambientNodes.push(master);

      // Tiếng nền: nhiễu lọc mềm (mưa) hoặc nhiễu rất nhỏ như đĩa than (lofi)
      const len = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.02 * white) / 1.02;
        d[i] = kind === 'rain' ? white * 0.5 : last * 3.5;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      noise.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = kind === 'rain' ? 2600 : 700;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = kind === 'rain' ? 500 : 80;
      const ng = ctx.createGain();
      ng.gain.value = kind === 'rain' ? 1 : 0.35;
      noise.connect(lp);
      lp.connect(hp);
      hp.connect(ng);
      ng.connect(master);
      noise.start();
      this.ambientNodes.push(noise, lp, hp, ng);

      if (kind === 'lofi') {
        // Am7 - Dm7 - G7 - Cmaj7, mỗi hợp âm 4 giây
        const chords = [
          [220.0, 261.63, 329.63, 392.0],
          [146.83, 174.61, 220.0, 261.63],
          [196.0, 246.94, 293.66, 349.23],
          [130.81, 164.81, 196.0, 246.94],
        ];
        let step = 0;
        const play = () => {
          const t0 = ctx.currentTime;
          const chord = chords[step++ % chords.length];
          const tone = ctx.createBiquadFilter();
          tone.type = 'lowpass';
          tone.frequency.value = 900;
          tone.connect(master);
          this.ambientNodes.push(tone);
          for (const f of chord) {
            const o = ctx.createOscillator();
            const g = ctx.createGain();
            o.type = 'triangle';
            o.frequency.value = f * (1 + (Math.random() - 0.5) * 0.004);
            g.gain.setValueAtTime(0.0001, t0);
            g.gain.exponentialRampToValueAtTime(0.16, t0 + 0.6);
            g.gain.exponentialRampToValueAtTime(0.0001, t0 + 4.2);
            o.connect(g);
            g.connect(tone);
            o.start(t0);
            o.stop(t0 + 4.3);
            this.ambientNodes.push(o, g);
          }
          // Dọn bớt nút đã hết dùng để không phình bộ nhớ
          if (this.ambientNodes.length > 80) this.ambientNodes.splice(2, 40);
        };
        play();
        this.ambientTimer = setInterval(play, 4000);
      }
    } catch {
      this.stopAmbient();
    }
  }

  // Tiếng gõ phím: 'clicky' sắc như bàn phím cơ (tiếng tách + thân gõ trầm), 'soft' êm hơn
  public playKeyClick(kind: KeySoundKind) {
    if (!this.soundEnabled || kind === 'off') return;
    const ctx = this.initAudioContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const clicky = kind === 'clicky';
      const len = Math.floor(ctx.sampleRate * 0.03);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = clicky ? 'bandpass' : 'lowpass';
      filter.frequency.value = (clicky ? 3200 : 1400) * (0.92 + Math.random() * 0.16);
      const gain = ctx.createGain();
      gain.gain.value = clicky ? 0.5 : 0.22;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(now);

      // Thân gõ trầm
      const osc = ctx.createOscillator();
      const g2 = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(clicky ? 190 : 140, now);
      g2.gain.setValueAtTime(clicky ? 0.14 : 0.08, now);
      g2.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      osc.connect(g2);
      g2.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.055);
    } catch {
      // bỏ qua
    }
  }

  // Tiếng khi gõ sai chữ (Error buzz & spring rebound)
  public playErrorSound() {
    if (!this.soundEnabled) return;
    const ctx = this.initAudioContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.linearRampToValueAtTime(90, now + 0.22);

      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.25);
    } catch (e) {
      console.warn('Error sound error', e);
    }
  }

  // Tiếng chiến thắng khi hoàn thành 1 từ
  public playVictorySound() {
    if (!this.soundEnabled) return;
    const ctx = this.initAudioContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const chord = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6
      chord.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.07);

        gain.gain.setValueAtTime(0, now + idx * 0.07);
        gain.gain.linearRampToValueAtTime(0.2, now + idx * 0.07 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.07 + 0.35);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(now + idx * 0.07);
        osc.stop(now + idx * 0.07 + 0.38);
      });
    } catch (e) {
      console.warn('Victory sound error', e);
    }
  }

  // Giọng và tốc độ đọc mặc định (theo Cài đặt)
  private voiceAccent: 'en-US' | 'en-GB' = 'en-US';
  private speechRate = 0.9;

  public setVoicePrefs(accent: 'en-US' | 'en-GB', rate: number) {
    this.voiceAccent = accent;
    this.speechRate = rate;
  }

  // Phát âm từ vựng tiếng Anh qua Web Speech API
  public speakWord(text: string, accentArg?: 'en-US' | 'en-GB', rateArg?: number) {
    const accent = accentArg ?? this.voiceAccent;
    const rate = rateArg ?? this.speechRate;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }

    this.stopClip();

    try {
      window.speechSynthesis.cancel();

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = accent;
      utterance.rate = rate;
      utterance.pitch = 1.0;

      const voices = window.speechSynthesis.getVoices();
      const preferredVoice =
        voices.find(
          (v) =>
            v.lang.startsWith(accent) &&
            (v.name.includes('Natural') ||
              v.name.includes('Mark') ||
              v.name.includes('Zira') ||
              v.name.includes('David') ||
              v.name.includes('George') ||
              v.name.includes('Google') ||
              v.name.includes('Premium'))
        ) || voices.find((v) => v.lang.startsWith('en'));

      if (preferredVoice) {
        utterance.voice = preferredVoice;
      }

      // Báo cho sóng âm trên đảo
      const token = beginSpeech(text);
      utterance.onboundary = () => beatSpeech(token);
      utterance.onend = () => endSpeech(token);
      utterance.onerror = () => endSpeech(token);

      window.speechSynthesis.speak(utterance);
    } catch (e) {
      endSpeech();
      console.warn('Speech synthesis error', e);
    }
  }

  // Tệp giọng đọc tạo sẵn đang phát
  private clip: HTMLAudioElement | null = null;

  private stopClip() {
    const a = this.clip;
    this.clip = null;
    a?.pause();
  }

  /** Phát một tệp giọng đọc tạo sẵn; không phát được thì gọi `onFail` (thường là đọc bằng giọng của máy) */
  public playClip(url: string, text: string, rate = 1, onFail?: () => void) {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return onFail?.();
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    this.stopClip();
    const a = new Audio(url);
    a.playbackRate = rate;
    this.clip = a;
    const token = beginSpeech(text, () => this.clip === a && !a.paused && !a.ended);
    const done = () => endSpeech(token);
    const fail = () => {
      // Đã bị lượt phát khác thay thế thì không phải lỗi
      if (this.clip !== a) return;
      this.clip = null;
      done();
      onFail?.();
    };
    a.onended = done;
    a.onerror = fail;
    try {
      Promise.resolve(a.play()).catch(fail);
    } catch {
      fail();
    }
  }

  /** Dừng đọc ngay (nút trên đảo) */
  public stopSpeaking() {
    this.stopClip();
    if (typeof window !== 'undefined') window.speechSynthesis?.cancel();
    endSpeech();
  }
}

export const soundService = new SoundService();
