let sharedAudioContext: AudioContext | null = null;

function getSharedAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) {
    return null;
  }
  if (!sharedAudioContext || sharedAudioContext.state === 'closed') {
    sharedAudioContext = new AudioCtx();
  }
  if (sharedAudioContext.state === 'suspended') {
    void sharedAudioContext.resume();
  }
  return sharedAudioContext;
}

/**
 * Synthesize a warm plucked acoustic string reference tone using Web Audio API.
 * Works 100% offline with zero external audio assets.
 */
export function playPluckedNote(frequency: number, duration = 1.6): void {
  const ctx = getSharedAudioContext();
  if (!ctx || !Number.isFinite(frequency) || frequency <= 0) {
    return;
  }

  const now = ctx.currentTime;
  const masterGain = ctx.createGain();
  const filter = ctx.createBiquadFilter();

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(Math.min(4800, frequency * 6), now);
  filter.frequency.exponentialRampToValueAtTime(
    Math.max(240, frequency * 1.6),
    now + duration * 0.85
  );
  filter.Q.value = 1.2;

  // Natural pluck envelope
  masterGain.gain.setValueAtTime(0.0001, now);
  masterGain.gain.linearRampToValueAtTime(0.32, now + 0.012);
  masterGain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

  filter.connect(masterGain);
  masterGain.connect(ctx.destination);

  const partials: Array<{
    type: OscillatorType;
    mult: number;
    gain: number;
  }> = [
    { type: 'triangle', mult: 1, gain: 0.72 },
    { type: 'sine', mult: 2, gain: 0.28 },
    { type: 'sine', mult: 3, gain: 0.12 },
  ];

  for (const part of partials) {
    const osc = ctx.createOscillator();
    const partGain = ctx.createGain();
    osc.type = part.type;
    osc.frequency.setValueAtTime(frequency * part.mult, now);
    partGain.gain.setValueAtTime(part.gain, now);
    osc.connect(partGain);
    partGain.connect(filter);
    osc.start(now);
    osc.stop(now + duration + 0.05);
  }
}

/**
 * Play a soft, brief harmonic chime when a string locks in tune.
 */
export function playInTuneChime(): void {
  const ctx = getSharedAudioContext();
  if (!ctx) {
    return;
  }

  const now = ctx.currentTime;
  const notes = [880, 1318.51]; // A5 + E6 gentle fifth
  notes.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const start = now + idx * 0.055;

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(0.09, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0005, start + 0.45);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(start);
    osc.stop(start + 0.5);
  });
}
