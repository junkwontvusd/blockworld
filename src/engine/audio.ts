export class GameAudio {
  private ctx: AudioContext | null = null;
  private volume = 0.65;

  setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
  }

  private ensureContext(): AudioContext | null {
    if (this.volume <= 0.01) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private noiseBurst(duration: number, filterFreq: number, gainAmt: number) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const sampleCount = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;

    const gain = ctx.createGain();
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(gainAmt * this.volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    gainAmt: number,
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
    gain.gain.setValueAtTime(gainAmt * this.volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  playStep() {
    this.noiseBurst(0.055, 380 + Math.random() * 140, 0.14);
  }

  playBreak() {
    this.noiseBurst(0.11, 680 + Math.random() * 260, 0.25);
    this.tone(170, 90, 0.08, 'triangle', 0.14);
  }

  playPlace() {
    this.tone(240 + Math.random() * 40, 140, 0.065, 'square', 0.09);
  }

  playSwing() {
    this.noiseBurst(0.07, 1100, 0.08);
  }

  playHit() {
    this.tone(190, 75, 0.11, 'sawtooth', 0.18);
    this.noiseBurst(0.08, 900, 0.18);
  }

  playHurt() {
    this.tone(220, 85, 0.16, 'sawtooth', 0.22);
  }

  playPickup() {
    this.tone(540 + Math.random() * 80, 920, 0.09, 'sine', 0.14);
  }

  playEat() {
    this.noiseBurst(0.09, 1400, 0.2);
    this.tone(320, 260, 0.06, 'triangle', 0.1);
  }

  playCraft() {
    this.tone(440, 660, 0.1, 'triangle', 0.14);
    setTimeout(() => this.tone(660, 880, 0.12, 'triangle', 0.12), 70);
  }

  playHiss() {
    this.noiseBurst(0.45, 2800, 0.16);
  }

  playExplosion() {
    this.noiseBurst(0.55, 320, 0.45);
    this.tone(120, 38, 0.42, 'sawtooth', 0.28);
  }

  playFlightToggle(flying: boolean) {
    this.tone(flying ? 320 : 480, flying ? 560 : 260, 0.12, 'sine', 0.12);
  }

  playSleepChime() {
    this.tone(392, 523, 0.25, 'sine', 0.12);
    setTimeout(() => this.tone(523, 659, 0.35, 'sine', 0.12), 180);
  }
}
