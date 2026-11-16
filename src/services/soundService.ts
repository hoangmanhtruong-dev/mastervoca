// Web Audio API Synthesizer & Web Speech API Engine with Dynamic Musical Progression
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

      window.speechSynthesis.speak(utterance);
    } catch (e) {
      console.warn('Speech synthesis error', e);
    }
  }
}

export const soundService = new SoundService();
