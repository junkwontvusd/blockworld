import {
  MOOD_PALETTES,
  computeTargetMusicGain,
  midiToFreq,
  type MusicMood,
} from '../game/musicTheory';

export interface MusicConfigState {
  enabled: boolean;
  volume: number;
  muted: boolean;
}

export interface MusicEngineSnapshot {
  unlocked: boolean;
  playing: boolean;
  mood: MusicMood;
  targetGain: number;
}

export class AmbientMusicPlayer {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private masterFilter: BiquadFilterNode | null = null;
  private dryGain: GainNode | null = null;
  private delaySend: GainNode | null = null;

  private unlocked = false;
  private disposed = false;
  private mood: MusicMood = 'creative';
  private config: MusicConfigState = {
    enabled: true,
    volume: 0.45,
    muted: false,
  };
  private pausedByUser = false;

  private padTimer: number | null = null;
  private noteTimer: number | null = null;
  private sleepStopTimer: number | null = null;
  private chordIndex = 0;
  private lastMidi: number | null = null;
  private schedulerRunning = false;
  private firstFadeDone = false;

  constructor(initialConfig?: Partial<MusicConfigState>) {
    if (initialConfig) {
      this.config = {
        enabled: initialConfig.enabled ?? true,
        volume: initialConfig.volume ?? 0.45,
        muted: initialConfig.muted ?? false,
      };
    }
  }

  unlock(): boolean {
    if (this.disposed || typeof window === 'undefined') return false;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return false;
      this.ctx = new AudioCtx();
      this.buildGraph(this.ctx);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    const wasUnlocked = this.unlocked;
    this.unlocked = true;

    if (!wasUnlocked) {
      this.syncGainAndScheduling(2.4);
    } else if (this.ctx.state === 'running' && this.getTargetGain() > 0 && !this.schedulerRunning) {
      this.syncGainAndScheduling(1.2);
    }

    return true;
  }

  applySettings(next: MusicConfigState) {
    this.config = {
      enabled: next.enabled,
      volume: next.volume,
      muted: next.muted,
    };
    const target = this.getTargetGain();
    this.syncGainAndScheduling(target <= 0 ? 0.7 : 1.0);
  }

  setUserPaused(paused: boolean) {
    if (this.pausedByUser === paused) return;
    this.pausedByUser = paused;
    this.syncGainAndScheduling(paused ? 0.75 : 1.15);
  }

  setMood(nextMood: MusicMood) {
    if (this.mood === nextMood) return;
    this.mood = nextMood;
    this.chordIndex = 0;
    this.lastMidi = null;

    if (this.ctx && this.masterFilter) {
      const now = this.ctx.currentTime;
      const cutoff = MOOD_PALETTES[nextMood].filterCutoffHz;
      this.masterFilter.frequency.cancelScheduledValues(now);
      this.masterFilter.frequency.setValueAtTime(this.masterFilter.frequency.value, now);
      this.masterFilter.frequency.exponentialRampToValueAtTime(
        Math.max(400, cutoff),
        now + 2.4,
      );
    }
  }

  getState(): MusicEngineSnapshot {
    const targetGain = this.getTargetGain();
    return {
      unlocked: this.unlocked,
      playing: this.unlocked && targetGain > 0 && !this.disposed,
      mood: this.mood,
      targetGain,
    };
  }

  dispose() {
    this.disposed = true;
    this.clearTimers();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.masterGain = null;
    this.masterFilter = null;
    this.dryGain = null;
    this.delaySend = null;
  }

  private getTargetGain(): number {
    return computeTargetMusicGain(
      this.config.enabled,
      this.config.muted,
      this.pausedByUser,
      this.config.volume,
    );
  }

  private buildGraph(ctx: AudioContext) {
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);

    const masterFilter = ctx.createBiquadFilter();
    masterFilter.type = 'lowpass';
    masterFilter.frequency.setValueAtTime(
      MOOD_PALETTES[this.mood].filterCutoffHz,
      ctx.currentTime,
    );
    masterFilter.Q.setValueAtTime(0.6, ctx.currentTime);

    const dryGain = ctx.createGain();
    dryGain.gain.setValueAtTime(0.76, ctx.currentTime);

    // Gentle ambient echo/reverb network for warm spatial tail
    const delaySend = ctx.createGain();
    delaySend.gain.setValueAtTime(0.36, ctx.currentTime);

    const delayLeft = ctx.createDelay(2.0);
    delayLeft.delayTime.setValueAtTime(0.41, ctx.currentTime);

    const delayRight = ctx.createDelay(2.0);
    delayRight.delayTime.setValueAtTime(0.63, ctx.currentTime);

    const feedbackLeft = ctx.createGain();
    feedbackLeft.gain.setValueAtTime(0.34, ctx.currentTime);

    const feedbackRight = ctx.createGain();
    feedbackRight.gain.setValueAtTime(0.28, ctx.currentTime);

    const echoDamping = ctx.createBiquadFilter();
    echoDamping.type = 'lowpass';
    echoDamping.frequency.setValueAtTime(1150, ctx.currentTime);

    const wetReturn = ctx.createGain();
    wetReturn.gain.setValueAtTime(0.48, ctx.currentTime);

    // Connect dry + wet paths -> masterFilter -> masterGain -> destination
    dryGain.connect(masterFilter);

    delaySend.connect(delayLeft);
    delaySend.connect(delayRight);

    delayLeft.connect(echoDamping);
    delayRight.connect(echoDamping);

    echoDamping.connect(wetReturn);
    echoDamping.connect(feedbackLeft);
    echoDamping.connect(feedbackRight);

    feedbackLeft.connect(delayRight);
    feedbackRight.connect(delayLeft);

    wetReturn.connect(masterFilter);
    masterFilter.connect(masterGain);
    masterGain.connect(ctx.destination);

    this.masterGain = masterGain;
    this.masterFilter = masterFilter;
    this.dryGain = dryGain;
    this.delaySend = delaySend;
  }

  private syncGainAndScheduling(rampSec: number) {
    if (this.disposed || !this.unlocked || !this.ctx || !this.masterGain) return;

    if (this.sleepStopTimer !== null) {
      window.clearTimeout(this.sleepStopTimer);
      this.sleepStopTimer = null;
    }

    const target = this.getTargetGain();
    const now = this.ctx.currentTime;
    const currentVal = Math.max(0.0001, this.masterGain.gain.value);

    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(currentVal, now);

    if (target <= 0) {
      this.masterGain.gain.linearRampToValueAtTime(0.0001, now + Math.max(0.15, rampSec));
      this.sleepStopTimer = window.setTimeout(() => {
        if (this.getTargetGain() <= 0) {
          this.stopScheduler();
        }
      }, Math.ceil(rampSec * 1000) + 80);
    } else {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      const duration = this.firstFadeDone ? Math.max(0.25, rampSec) : 2.4;
      this.firstFadeDone = true;
      this.masterGain.gain.linearRampToValueAtTime(target, now + duration);
      if (!this.schedulerRunning) {
        this.startScheduler();
      }
    }
  }

  private startScheduler() {
    if (this.disposed || this.schedulerRunning) return;
    this.schedulerRunning = true;
    this.scheduleNextPad(0);
    this.scheduleNextNote(900);
  }

  private stopScheduler() {
    this.schedulerRunning = false;
    this.clearTimers();
  }

  private clearTimers() {
    if (this.padTimer !== null) {
      window.clearTimeout(this.padTimer);
      this.padTimer = null;
    }
    if (this.noteTimer !== null) {
      window.clearTimeout(this.noteTimer);
      this.noteTimer = null;
    }
    if (this.sleepStopTimer !== null) {
      window.clearTimeout(this.sleepStopTimer);
      this.sleepStopTimer = null;
    }
  }

  private scheduleNextPad(delayMs: number) {
    if (this.disposed || !this.schedulerRunning) return;
    this.padTimer = window.setTimeout(() => {
      if (this.disposed || !this.schedulerRunning) return;
      const palette = MOOD_PALETTES[this.mood];
      const chord = palette.chords[this.chordIndex % palette.chords.length];
      this.chordIndex = (this.chordIndex + 1) % palette.chords.length;

      this.playPadChord(chord, palette.padDurationSec);
      const overlapAdvanceMs = Math.max(4000, (palette.padDurationSec - 2.6) * 1000);
      this.scheduleNextPad(overlapAdvanceMs);
    }, delayMs);
  }

  private scheduleNextNote(delayMs: number) {
    if (this.disposed || !this.schedulerRunning) return;
    this.noteTimer = window.setTimeout(() => {
      if (this.disposed || !this.schedulerRunning) return;
      const palette = MOOD_PALETTES[this.mood];
      if (Math.random() > palette.restProbability) {
        const note = this.pickMelodicNote(palette.melodyPool);
        const velocity = 0.62 + Math.random() * 0.32;
        this.playFeltPianoNote(note, velocity, palette.pianoReleaseSec);

        // Occasional delicate harmonic dyad for peaceful depth
        if (Math.random() < 0.24) {
          const companion = note - 5;
          window.setTimeout(() => {
            if (!this.disposed && this.schedulerRunning) {
              this.playFeltPianoNote(companion, velocity * 0.68, palette.pianoReleaseSec * 0.9);
            }
          }, 180 + Math.floor(Math.random() * 220));
        }
      }

      const [minMs, maxMs] = palette.noteIntervalRangeMs;
      const nextDelay = minMs + Math.random() * (maxMs - minMs);
      this.scheduleNextNote(nextDelay);
    }, delayMs);
  }

  private pickMelodicNote(pool: number[]): number {
    if (this.lastMidi === null) {
      this.lastMidi = pool[Math.floor(Math.random() * pool.length)];
      return this.lastMidi;
    }
    // Bias toward gentle stepwise or fifth intervals to keep phrasing calm
    const nearby = pool.filter((n) => n !== this.lastMidi && Math.abs(n - this.lastMidi!) <= 7);
    const candidates = nearby.length > 0 ? nearby : pool;
    const chosen = candidates[Math.floor(Math.random() * candidates.length)];
    this.lastMidi = chosen;
    return chosen;
  }

  private playPadChord(midiNotes: number[], durationSec: number) {
    if (!this.ctx || !this.dryGain || !this.delaySend || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const attack = 2.6;
    const release = 3.8;
    const total = Math.max(attack + release + 1, durationSec + 1.4);

    const chordFilter = ctx.createBiquadFilter();
    chordFilter.type = 'lowpass';
    chordFilter.frequency.setValueAtTime(this.mood === 'survival_night' ? 680 : 940, now);

    const chordGain = ctx.createGain();
    const peak = (0.14 / Math.max(1, midiNotes.length)) * (this.mood === 'survival_night' ? 0.85 : 1);
    chordGain.gain.setValueAtTime(0.0001, now);
    chordGain.gain.linearRampToValueAtTime(peak, now + attack);
    chordGain.gain.setValueAtTime(peak, now + total - release);
    chordGain.gain.exponentialRampToValueAtTime(0.0001, now + total);

    chordFilter.connect(chordGain);
    chordGain.connect(this.dryGain);
    chordGain.connect(this.delaySend);

    for (let i = 0; i < midiNotes.length; i++) {
      const freq = midiToFreq(midiNotes[i]);
      const oscA = ctx.createOscillator();
      const oscB = ctx.createOscillator();
      oscA.type = 'sine';
      oscB.type = 'triangle';
      oscA.frequency.setValueAtTime(freq, now);
      oscB.frequency.setValueAtTime(freq, now);
      oscA.detune.setValueAtTime(-4 + (i % 2) * 2, now);
      oscB.detune.setValueAtTime(4 - (i % 2) * 2, now);

      const subMix = ctx.createGain();
      subMix.gain.setValueAtTime(0.28, now);

      oscA.connect(chordFilter);
      oscB.connect(subMix);
      subMix.connect(chordFilter);

      oscA.start(now);
      oscB.start(now);
      oscA.stop(now + total + 0.05);
      oscB.stop(now + total + 0.05);
    }
  }

  private playFeltPianoNote(midi: number, velocity: number, releaseSec: number) {
    if (!this.ctx || !this.dryGain || !this.delaySend || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const freq = midiToFreq(midi);

    const oscBody = ctx.createOscillator();
    const oscWarmth = ctx.createOscillator();
    oscBody.type = 'sine';
    oscWarmth.type = 'triangle';
    oscBody.frequency.setValueAtTime(freq, now);
    oscWarmth.frequency.setValueAtTime(freq, now);
    oscWarmth.detune.setValueAtTime(3.2, now);

    const warmthGain = ctx.createGain();
    warmthGain.gain.setValueAtTime(0.24, now);

    // Felt-hammer lowpass sweep from soft brightness down to warm body
    const voiceFilter = ctx.createBiquadFilter();
    voiceFilter.type = 'lowpass';
    const startCut = this.mood === 'survival_night' ? 1150 : 1950;
    voiceFilter.frequency.setValueAtTime(startCut, now);
    voiceFilter.frequency.exponentialRampToValueAtTime(480, now + Math.min(2.6, releaseSec * 0.6));

    const env = ctx.createGain();
    const peak = 0.22 * velocity;
    const attack = 0.028;
    const total = releaseSec;
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(peak, now + attack);
    env.gain.exponentialRampToValueAtTime(peak * 0.42, now + 0.55);
    env.gain.exponentialRampToValueAtTime(0.0001, now + total);

    oscBody.connect(voiceFilter);
    oscWarmth.connect(warmthGain);
    warmthGain.connect(voiceFilter);
    voiceFilter.connect(env);

    env.connect(this.dryGain);
    env.connect(this.delaySend);

    oscBody.start(now);
    oscWarmth.start(now);
    oscBody.stop(now + total + 0.05);
    oscWarmth.stop(now + total + 0.05);
  }
}
