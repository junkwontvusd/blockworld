import type { GameMode } from './types';

export type MusicMood = 'creative' | 'survival_day' | 'survival_night';

export interface MoodPalette {
  id: MusicMood;
  chords: number[][];
  melodyPool: number[];
  padDurationSec: number;
  noteIntervalRangeMs: [number, number];
  restProbability: number;
  filterCutoffHz: number;
  pianoReleaseSec: number;
}

export function resolveMusicMood(mode: GameMode, isNight: boolean): MusicMood {
  if (mode === 'creative') return 'creative';
  return isNight ? 'survival_night' : 'survival_day';
}

export function computeTargetMusicGain(
  enabled: boolean,
  muted: boolean,
  pausedByUser: boolean,
  volume: number,
): number {
  if (!enabled || muted || pausedByUser) return 0;
  const clamped = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0));
  if (clamped <= 0.005) return 0;
  // Gentle exponential perceptual curve, capped at 0.28 so music stays calm under SFX
  return Math.pow(clamped, 1.35) * 0.28;
}

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// 100% original peaceful ambient harmonic palettes inspired by calm sandbox exploration
export const MOOD_PALETTES: Record<MusicMood, MoodPalette> = {
  creative: {
    id: 'creative',
    // Airy F Lydian / C Major 9 open voicings (Fmaj9 -> G6 -> Em7 -> Cmaj9 -> Am9)
    chords: [
      [53, 60, 64, 67], // F3 C4 E4 G4
      [55, 62, 64, 71], // G3 D4 E4 B4
      [52, 59, 62, 67], // E3 B3 D4 G4
      [48, 55, 62, 64], // C3 G3 D4 E4
      [57, 64, 67, 71], // A3 E4 G4 B4
    ],
    melodyPool: [67, 69, 71, 72, 74, 76, 79, 81, 83],
    padDurationSec: 11.5,
    noteIntervalRangeMs: [2300, 4800],
    restProbability: 0.28,
    filterCutoffHz: 2450,
    pianoReleaseSec: 4.8,
  },
  survival_day: {
    id: 'survival_day',
    // Grounded, warm D major pentatonic / Gmaj9 exploration voicings
    chords: [
      [50, 57, 61, 66], // D3 A3 C#4 F#4
      [55, 62, 66, 69], // G3 D4 F#4 A4
      [57, 64, 69, 73], // A3 E4 A4 C#5
      [47, 54, 61, 62], // B2 F#3 C#4 D4
      [55, 59, 66, 69], // G3 B3 F#4 A4
    ],
    melodyPool: [66, 69, 71, 73, 74, 78, 81],
    padDurationSec: 12.5,
    noteIntervalRangeMs: [2600, 5400],
    restProbability: 0.34,
    filterCutoffHz: 2050,
    pianoReleaseSec: 4.5,
  },
  survival_night: {
    id: 'survival_night',
    // Soft, contemplative nocturnal A minor 9 / Fmaj7 voicings in gentle lower register
    chords: [
      [45, 52, 59, 60], // A2 E3 B3 C4
      [41, 48, 55, 57], // F2 C3 G3 A3
      [50, 57, 60, 64], // D3 A3 C4 E4
      [48, 55, 59, 62], // C3 G3 B3 D4
    ],
    melodyPool: [60, 62, 64, 67, 69, 72, 74],
    padDurationSec: 14.0,
    noteIntervalRangeMs: [3600, 6800],
    restProbability: 0.42,
    filterCutoffHz: 1320,
    pianoReleaseSec: 5.4,
  },
};
