import { describe, expect, it } from 'vitest';
import {
  PitchSmoother,
  computeRms,
  detectPitchYin,
} from './pitchDetector';
import {
  centsBetween,
  findClosestString,
  frequencyToNoteInfo,
  getTuningPreset,
  midiToFrequency,
} from '../data/instruments';

function synthesizeHarmonicSignal(
  frequency: number,
  sampleRate = 44100,
  length = 4096,
  amplitude = 0.45
): Float32Array {
  const buf = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;
    // Fundamental + 2nd and 3rd harmonics to simulate plucked acoustic string
    buf[i] =
      amplitude *
      (0.7 * Math.sin(2 * Math.PI * frequency * t) +
        0.22 * Math.sin(2 * Math.PI * 2 * frequency * t) +
        0.08 * Math.sin(2 * Math.PI * 3 * frequency * t));
  }
  return buf;
}

describe('detectPitchYin', () => {
  const sampleRate = 44100;

  it('detects all 6 Acoustic Guitar standard strings within 1.5 cents', () => {
    const preset = getTuningPreset('acoustic-guitar', 'guitar-standard');
    for (const str of preset.strings) {
      const expectedFreq = midiToFrequency(str.midi, 440);
      const signal = synthesizeHarmonicSignal(expectedFreq, sampleRate, 4096);
      const result = detectPitchYin(signal, sampleRate, {
        minFreq: 60,
        maxFreq: 520,
      });

      expect(result).not.toBeNull();
      const errCents = Math.abs(centsBetween(result!.frequency, expectedFreq));
      expect(errCents).toBeLessThan(1.5);
    }
  });

  it('detects Drop D low D2 (73.42 Hz) within 1.5 cents', () => {
    const d2 = midiToFrequency(38, 440); // ~73.416 Hz
    const signal = synthesizeHarmonicSignal(d2, sampleRate, 4096);
    const result = detectPitchYin(signal, sampleRate, {
      minFreq: 60,
      maxFreq: 520,
    });

    expect(result).not.toBeNull();
    expect(Math.abs(centsBetween(result!.frequency, d2))).toBeLessThan(1.5);
  });

  it('detects all 4 Ukulele standard High-G strings (G4, C4, E4, A4) within 1.5 cents', () => {
    const preset = getTuningPreset('ukulele', 'uke-high-g');
    for (const str of preset.strings) {
      const expectedFreq = midiToFrequency(str.midi, 440);
      const signal = synthesizeHarmonicSignal(expectedFreq, sampleRate, 4096);
      const result = detectPitchYin(signal, sampleRate, {
        minFreq: 170,
        maxFreq: 750,
      });

      expect(result).not.toBeNull();
      const errCents = Math.abs(centsBetween(result!.frequency, expectedFreq));
      expect(errCents).toBeLessThan(1.5);
    }
  });

  it('returns null for silence and low-amplitude background noise', () => {
    const silence = new Float32Array(4096);
    expect(computeRms(silence)).toBe(0);
    expect(detectPitchYin(silence, sampleRate)).toBeNull();

    const lowNoise = new Float32Array(4096);
    for (let i = 0; i < lowNoise.length; i++) {
      // Deterministic pseudo-noise well below rmsThreshold (0.012)
      lowNoise[i] = 0.004 * Math.sin(i * 1.732) * Math.cos(i * 0.417);
    }
    expect(detectPitchYin(lowNoise, sampleRate)).toBeNull();
  });
});

describe('PitchSmoother', () => {
  it('rejects single-frame octave jumps and resets after silence timeout', () => {
    const smoother = new PitchSmoother(5, 0.4);
    expect(smoother.update(110, 0)).toBeCloseTo(110, 2);
    expect(smoother.update(110.2, 20)).toBeCloseTo(110.08, 1);
    expect(smoother.update(109.9, 40)).toBeCloseTo(110.05, 1);

    // Single-frame octave spike should not jump to 220 Hz
    const afterSpike = smoother.update(220, 60);
    expect(afterSpike).not.toBeNull();
    expect(afterSpike!).toBeLessThan(120);

    // Silence > 350ms resets smoother
    expect(smoother.update(null, 500)).toBeNull();
  });
});

describe('music theory helpers', () => {
  it('computes midiToFrequency accurately across A4 calibration presets', () => {
    expect(midiToFrequency(69, 440)).toBeCloseTo(440, 4);
    expect(midiToFrequency(69, 432)).toBeCloseTo(432, 4);
    expect(midiToFrequency(69, 442)).toBeCloseTo(442, 4);
    expect(midiToFrequency(40, 440)).toBeCloseTo(82.4069, 3); // E2
  });

  it('maps frequencyToNoteInfo accurately with cents', () => {
    const info = frequencyToNoteInfo(440, 440);
    expect(info.label).toBe('A4');
    expect(info.cents).toBeCloseTo(0, 4);

    const sharpA4 = 440 * Math.pow(2, 12 / 1200); // +12 cents
    const sharpInfo = frequencyToNoteInfo(sharpA4, 440);
    expect(sharpInfo.label).toBe('A4');
    expect(sharpInfo.cents).toBeCloseTo(12, 2);
  });

  it('matches closest string on re-entrant Ukulele High-G tuning', () => {
    const ukeHighG = getTuningPreset('ukulele', 'uke-high-g').strings;

    const g4Match = findClosestString(392.0, ukeHighG, 440);
    expect(g4Match.string.stringNumber).toBe(4);
    expect(g4Match.string.label).toBe('G4');
    expect(Math.abs(g4Match.cents)).toBeLessThan(0.5);

    const c4Match = findClosestString(261.63, ukeHighG, 440);
    expect(c4Match.string.stringNumber).toBe(3);
    expect(c4Match.string.label).toBe('C4');
  });
});
