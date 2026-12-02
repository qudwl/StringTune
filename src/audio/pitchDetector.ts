export interface PitchDetectionOptions {
  minFreq?: number;
  maxFreq?: number;
  threshold?: number;
  rmsThreshold?: number;
}

export interface PitchDetectionResult {
  frequency: number;
  probability: number;
  rms: number;
}

/**
 * Compute root-mean-square amplitude of an audio sample buffer.
 */
export function computeRms(buffer: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < buffer.length; i++) {
    const sample = buffer[i];
    sum += sample * sample;
  }
  return Math.sqrt(sum / buffer.length);
}

/**
 * Detect fundamental frequency using the YIN algorithm with
 * Cumulative Mean Normalized Difference Function (CMNDF) and parabolic interpolation.
 */
export function detectPitchYin(
  buffer: Float32Array,
  sampleRate: number,
  options: PitchDetectionOptions = {}
): PitchDetectionResult | null {
  const {
    minFreq = 55,
    maxFreq = 900,
    threshold = 0.15,
    rmsThreshold = 0.012,
  } = options;

  const rms = computeRms(buffer);
  if (rms < rmsThreshold) {
    return null;
  }

  const halfLen = Math.floor(buffer.length / 2);
  const minTau = Math.max(2, Math.floor(sampleRate / maxFreq));
  const maxTau = Math.min(halfLen - 1, Math.ceil(sampleRate / minFreq));

  if (maxTau <= minTau + 2) {
    return null;
  }

  // 1. Difference function d(tau)
  const diff = new Float32Array(maxTau + 1);
  for (let tau = 1; tau <= maxTau; tau++) {
    let sum = 0;
    const limit = halfLen;
    for (let j = 0; j < limit; j++) {
      const delta = buffer[j] - buffer[j + tau];
      sum += delta * delta;
    }
    diff[tau] = sum;
  }

  // 2. Cumulative mean normalized difference function d'(tau)
  const cmndf = new Float32Array(maxTau + 1);
  cmndf[0] = 1;
  let runningSum = 0;
  for (let tau = 1; tau <= maxTau; tau++) {
    runningSum += diff[tau];
    cmndf[tau] = runningSum > 0 ? (diff[tau] * tau) / runningSum : 1;
  }

  // 3. Absolute threshold search starting at minTau
  let tauEstimate = -1;
  for (let tau = minTau; tau <= maxTau; tau++) {
    if (cmndf[tau] < threshold) {
      while (tau + 1 <= maxTau && cmndf[tau + 1] < cmndf[tau]) {
        tau++;
      }
      tauEstimate = tau;
      break;
    }
  }

  // Fallback to global minimum in range if fairly periodic
  if (tauEstimate === -1) {
    let bestTau = minTau;
    let bestVal = cmndf[minTau];
    for (let tau = minTau + 1; tau <= maxTau; tau++) {
      if (cmndf[tau] < bestVal) {
        bestVal = cmndf[tau];
        bestTau = tau;
      }
    }
    if (bestVal >= 0.25) {
      return null;
    }
    tauEstimate = bestTau;
  }

  // 4. Parabolic interpolation for sub-sample precision
  let refinedTau = tauEstimate;
  if (tauEstimate > 1 && tauEstimate < maxTau) {
    const s0 = cmndf[tauEstimate - 1];
    const s1 = cmndf[tauEstimate];
    const s2 = cmndf[tauEstimate + 1];
    const denom = 2 * (2 * s1 - s2 - s0);
    if (Math.abs(denom) > 1e-12) {
      const shift = (s2 - s0) / denom;
      if (Math.abs(shift) < 1) {
        refinedTau = tauEstimate + shift;
      }
    }
  }

  const frequency = sampleRate / refinedTau;
  if (!Number.isFinite(frequency) || frequency < minFreq || frequency > maxFreq) {
    return null;
  }

  const probability = Math.max(0, Math.min(1, 1 - cmndf[tauEstimate]));
  return {
    frequency,
    probability,
    rms,
  };
}

/**
 * Smooths detected pitch frames using a rolling median filter (with octave-jump rejection)
 * followed by an exponential moving average for stable gauge rendering.
 */
export class PitchSmoother {
  private readonly windowSize: number;
  private readonly emaAlpha: number;
  private history: number[] = [];
  private smoothedFreq: number | null = null;
  private lastValidTimestamp = 0;

  constructor(windowSize = 5, emaAlpha = 0.35) {
    this.windowSize = windowSize;
    this.emaAlpha = emaAlpha;
  }

  reset(): void {
    this.history = [];
    this.smoothedFreq = null;
    this.lastValidTimestamp = 0;
  }

  update(frequency: number | null, timestampMs: number): number | null {
    if (frequency === null) {
      if (
        this.lastValidTimestamp > 0 &&
        timestampMs - this.lastValidTimestamp > 350
      ) {
        this.reset();
      }
      return this.smoothedFreq;
    }

    this.lastValidTimestamp = timestampMs;

    // Reject single-frame octave jumps when we already have a steady history
    if (this.smoothedFreq !== null && this.history.length >= 3) {
      const ratio = frequency / this.smoothedFreq;
      const isOctaveUp = Math.abs(ratio - 2) < 0.08;
      const isOctaveDown = Math.abs(ratio - 0.5) < 0.04;
      if (isOctaveUp || isOctaveDown) {
        // Keep a trail in history in case the player actually switched to another string an octave away
        this.history.push(frequency);
        if (this.history.length > this.windowSize) {
          this.history.shift();
        }
        const median = this.getMedian();
        const medianRatio = median / this.smoothedFreq;
        if (Math.abs(medianRatio - 2) < 0.08 || Math.abs(medianRatio - 0.5) < 0.04) {
          this.smoothedFreq = median;
        }
        return this.smoothedFreq;
      }
    }

    this.history.push(frequency);
    if (this.history.length > this.windowSize) {
      this.history.shift();
    }

    const median = this.getMedian();
    if (this.smoothedFreq === null) {
      this.smoothedFreq = median;
    } else {
      // Snap quickly if player jumped to a distinct new note (> ~45 cents)
      const centsDiff = Math.abs(1200 * Math.log2(median / this.smoothedFreq));
      if (centsDiff > 45) {
        this.smoothedFreq = median;
      } else {
        this.smoothedFreq =
          this.emaAlpha * median + (1 - this.emaAlpha) * this.smoothedFreq;
      }
    }

    return this.smoothedFreq;
  }

  private getMedian(): number {
    const sorted = [...this.history].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    if (sorted.length % 2 === 0) {
      return (sorted[mid - 1] + sorted[mid]) / 2;
    }
    return sorted[mid];
  }
}
