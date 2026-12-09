// Web Audio API Synthesizer & Web Speech API Engine with Dynamic Musical Progression
import { beatSpeech, beginSpeech, endSpeech } from '@/lib/core/speechActivity';
import { emitAppNotice } from '@/lib/core/appEvents';

export type KeySoundKind = 'off' | 'soft' | 'clicky';
export type AmbientKind = 'rain' | 'lofi';

export interface SpeakCallbacks {
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (reason: string) => void;
}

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

  /** Âm thanh trả lời đúng kiểu RPG Đấu trường: hợp âm 2 nốt ấm leo tông theo chuỗi + tiếng chạm giáp nhẹ */
  public playBossCorrectSound(streak: number = 1) {
    if (!this.soundEnabled) return;
    const ctx = this.initAudioContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const idx = Math.max(0, Math.min(streak - 1, this.musicalScale.length - 3));
      const root = this.musicalScale[idx];
      const third = this.musicalScale[Math.min(idx + 2, this.musicalScale.length - 1)];

      // 1. Tiếng chạm giáp rồng ấm (low-mid thump)
      const thump = ctx.createOscillator();
      const thumpGain = ctx.createGain();
      thump.type = 'triangle';
      thump.frequency.setValueAtTime(165, now);
      thump.frequency.exponentialRampToValueAtTime(72, now + 0.09);
      thumpGain.gain.setValueAtTime(0.22, now);
      thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      thump.connect(thumpGain);
      thumpGain.connect(ctx.destination);
      thump.start(now);
      thump.stop(now + 0.12);

      // 2. Hợp âm 2 nốt ấm (root + third)
      [
        { freq: root, delay: 0.02, dur: 0.26, vol: 0.2 },
        { freq: third, delay: 0.075, dur: 0.3, vol: 0.18 },
      ].forEach(({ freq, delay, dur, vol }) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + delay);
        gain.gain.setValueAtTime(0.001, now + delay);
        gain.gain.linearRampToValueAtTime(vol, now + delay + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + delay);
        osc.stop(now + delay + dur + 0.02);
      });
    } catch (e) {
      console.warn('Boss correct sound error', e);
    }
  }

  /** Fanfare ngắn khi chạm mốc chuỗi đúng x3, x5, x8 trong Trùm cuối tuần */
  public playBossStreakFanfare(streak: number = 3) {
    if (!this.soundEnabled) return;
    const ctx = this.initAudioContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const notes =
        streak >= 8
          ? [523.25, 659.25, 783.99, 1046.5, 1318.51] // C5 E5 G5 C6 E6
          : streak >= 5
          ? [587.33, 739.99, 880.0, 1174.66] // D5 F#5 A5 D6
          : [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6

      notes.forEach((freq, i) => {
        const t = now + 0.06 + i * 0.065;
        const osc = ctx.createOscillator();
        const overtone = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        overtone.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        overtone.frequency.setValueAtTime(freq * 2, t);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.16, t + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
        osc.connect(gain);
        overtone.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        overtone.start(t);
        osc.stop(t + 0.36);
        overtone.stop(t + 0.36);
      });
    } catch (e) {
      console.warn('Boss streak fanfare error', e);
    }
  }

  /** Âm thanh trả lời sai êm tai (tiếng gõ khiên/gỗ trầm + nhịp rồng phản đòn nhẹ, không chói) */
  public playBossWrongSound(isArenaMode: boolean = true) {
    if (!this.soundEnabled) return;
    const ctx = this.initAudioContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      // Double low muted thud (gõ khiên trầm xuống 2 bậc, không dùng sawtooth chói)
      [
        { startFreq: 196, endFreq: 146.83, delay: 0, dur: 0.14, vol: 0.18 },
        { startFreq: 146.83, endFreq: 110, delay: 0.11, dur: 0.2, vol: 0.16 },
      ].forEach(({ startFreq, endFreq, delay, dur, vol }) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(startFreq, now + delay);
        osc.frequency.exponentialRampToValueAtTime(endFreq, now + delay + dur);
        gain.gain.setValueAtTime(vol, now + delay);
        gain.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + delay);
        osc.stop(now + delay + dur + 0.02);
      });

      // Nhịp rồng phản đòn trầm nhẹ ở chế độ Đấu trường
      if (isArenaMode) {
        const sub = ctx.createOscillator();
        const subGain = ctx.createGain();
        sub.type = 'sine';
        sub.frequency.setValueAtTime(92, now + 0.04);
        sub.frequency.exponentialRampToValueAtTime(58, now + 0.28);
        subGain.gain.setValueAtTime(0.14, now + 0.04);
        subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
        sub.connect(subGain);
        subGain.connect(ctx.destination);
        sub.start(now + 0.04);
        sub.stop(now + 0.32);
      }
    } catch (e) {
      console.warn('Boss wrong sound error', e);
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

  // Lượt phát Web Speech hiện tại để UI nhận biết đang phát / bị dừng bởi lượt khác
  private activeSpeakToken: number | null = null;
  private activeSpeakCallbacks: SpeakCallbacks | null = null;

  private finishActiveSpeak(notifyEnd = true) {
    const cb = this.activeSpeakCallbacks;
    this.activeSpeakToken = null;
    this.activeSpeakCallbacks = null;
    if (notifyEnd) cb?.onEnd?.();
  }

  // Phát âm từ vựng tiếng Anh qua Web Speech API
  public speakWord(
    text: string,
    accentArg?: 'en-US' | 'en-GB',
    rateArg?: number,
    callbacks?: SpeakCallbacks
  ): void {
    const accent = accentArg ?? this.voiceAccent;
    const rate = rateArg ?? this.speechRate;

    // Dừng lượt phát cũ (chỉ 1 luồng âm thanh tại một thời điểm)
    this.stopClip();
    this.finishActiveSpeak(true);

    if (typeof window === 'undefined' || !('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
      emitAppNotice({
        id: 'tts-error',
        kind: 'warn',
        message: 'Không phát được âm thanh tiếng Anh trên trình duyệt này.',
      });
      callbacks?.onError?.('unsupported');
      return;
    }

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
      this.activeSpeakToken = token;
      this.activeSpeakCallbacks = callbacks ?? null;

      let started = false;
      const fireStart = () => {
        if (started || this.activeSpeakToken !== token) return;
        started = true;
        callbacks?.onStart?.();
      };

      utterance.onstart = fireStart;
      utterance.onboundary = () => beatSpeech(token);
      utterance.onend = () => {
        endSpeech(token);
        if (this.activeSpeakToken === token) {
          this.finishActiveSpeak(true);
        }
      };
      utterance.onerror = (ev) => {
        endSpeech(token);
        if (this.activeSpeakToken !== token) return;
        const reason = (ev as SpeechSynthesisErrorEvent | undefined)?.error ?? 'speech-error';
        this.activeSpeakToken = null;
        this.activeSpeakCallbacks = null;
        if (reason === 'canceled' || reason === 'interrupted') {
          callbacks?.onEnd?.();
        } else {
          emitAppNotice({
            id: 'tts-error',
            kind: 'warn',
            message: 'Không phát được âm thanh tiếng Anh trên trình duyệt này.',
          });
          callbacks?.onError?.(reason);
        }
      };

      fireStart();
      window.speechSynthesis.speak(utterance);
    } catch (e) {
      endSpeech();
      this.activeSpeakToken = null;
      this.activeSpeakCallbacks = null;
      emitAppNotice({
        id: 'tts-error',
        kind: 'warn',
        message: 'Không phát được âm thanh tiếng Anh trên trình duyệt này.',
      });
      callbacks?.onError?.(e instanceof Error ? e.message : 'speech-error');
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
    this.finishActiveSpeak(true);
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

  /** Bộ SFX Game Kit — tổng hợp hoàn toàn bằng WebAudio (0 KB tài nguyên) */
  public playCountdownTick(step: 3 | 2 | 1 | 0) {
    if (!this.soundEnabled) return;
    const ctx = this.initAudioContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const freqs = step === 0 ? [523.25, 659.25, 783.99, 1046.5] : [step === 3 ? 440 : step === 2 ? 523.25 : 659.25];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = step === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(f, now + idx * 0.03);
        const dur = step === 0 ? 0.28 : 0.14;
        gain.gain.setValueAtTime(step === 0 ? 0.16 : 0.2, now + idx * 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.03 + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.03);
        osc.stop(now + idx * 0.03 + dur + 0.01);
      });
    } catch {
      // ignore
    }
  }

  public playMeteorExplode() {
    if (!this.soundEnabled) return;
    const ctx = this.initAudioContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.18);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.21);
    } catch {
      // ignore
    }
  }

  public playCardFlip() {
    if (!this.soundEnabled) return;
    const ctx = this.initAudioContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(640, now + 0.06);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.09);
    } catch {
      // ignore
    }
  }

  public playSliceWhoosh() {
    if (!this.soundEnabled) return;
    const ctx = this.initAudioContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const len = Math.floor(ctx.sampleRate * 0.12);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1800, now);
      filter.frequency.exponentialRampToValueAtTime(600, now + 0.12);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(now);
    } catch {
      // ignore
    }
  }

  public playPopSound() {
    if (!this.soundEnabled) return;
    const ctx = this.initAudioContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.07);
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.09);
    } catch {
      // ignore
    }
  }

  public playStarReveal(index: number = 0) {
    if (!this.soundEnabled) return;
    const ctx = this.initAudioContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const notes = [587.33, 739.99, 880.0];
      const f = notes[Math.min(2, Math.max(0, index))];
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 1.5, now + 0.16);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.25);
    } catch {
      // ignore
    }
  }

  /** Dừng đọc ngay (nút trên đảo hoặc bấm lại nút loa) */
  public stopSpeaking() {
    this.stopClip();
    if (typeof window !== 'undefined') window.speechSynthesis?.cancel();
    this.finishActiveSpeak(true);
    endSpeech();
  }
}

export const soundService = new SoundService();
