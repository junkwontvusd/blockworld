import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MOOD_PALETTES,
  computeTargetMusicGain,
  midiToFreq,
  resolveMusicMood,
} from './musicTheory';

test('resolveMusicMood adapts to creative mode and survival day/night', () => {
  assert.equal(resolveMusicMood('creative', false), 'creative');
  assert.equal(resolveMusicMood('creative', true), 'creative');
  assert.equal(resolveMusicMood('survival', false), 'survival_day');
  assert.equal(resolveMusicMood('survival', true), 'survival_night');
});

test('computeTargetMusicGain enforces enabled, muted, paused, and soft cap', () => {
  assert.equal(computeTargetMusicGain(false, false, false, 0.8), 0);
  assert.equal(computeTargetMusicGain(true, true, false, 0.8), 0);
  assert.equal(computeTargetMusicGain(true, false, true, 0.8), 0);
  assert.equal(computeTargetMusicGain(true, false, false, 0), 0);

  const mid = computeTargetMusicGain(true, false, false, 0.5);
  const full = computeTargetMusicGain(true, false, false, 1.0);
  assert.ok(mid > 0 && mid < full);
  assert.ok(full <= 0.28 + 1e-9);
});

test('midiToFreq maps concert A4 accurately', () => {
  assert.ok(Math.abs(midiToFreq(69) - 440) < 1e-6);
  assert.ok(Math.abs(midiToFreq(60) - 261.625565) < 1e-3);
});

test('all mood palettes contain valid chords, melody notes, and peaceful timing', () => {
  for (const mood of ['creative', 'survival_day', 'survival_night'] as const) {
    const palette = MOOD_PALETTES[mood];
    assert.ok(palette.chords.length >= 4);
    assert.ok(palette.melodyPool.length >= 5);
    assert.ok(palette.padDurationSec >= 10);
    assert.ok(palette.noteIntervalRangeMs[0] < palette.noteIntervalRangeMs[1]);
    assert.ok(palette.filterCutoffHz >= 1000 && palette.filterCutoffHz <= 3000);
  }
  assert.ok(
    MOOD_PALETTES.survival_night.filterCutoffHz < MOOD_PALETTES.creative.filterCutoffHz,
  );
});
