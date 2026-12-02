export type InstrumentId = 'acoustic-guitar' | 'ukulele';

export interface StringSpec {
  /** Standard string number (1 = highest/thinnest string on guitar/uke) */
  stringNumber: number;
  note: string;
  octave: number;
  midi: number;
  label: string;
}

export interface TuningPreset {
  id: string;
  name: string;
  shortName: string;
  strings: StringSpec[];
}

export interface InstrumentConfig {
  id: InstrumentId;
  name: string;
  shortName: string;
  headstockStyle: '3x3' | '2x2';
  minFreq: number;
  maxFreq: number;
  tunings: TuningPreset[];
}

export interface NoteInfo {
  note: string;
  octave: number;
  midi: number;
  cents: number;
  targetFreq: number;
  label: string;
}

export interface ClosestStringMatch {
  string: StringSpec;
  targetFreq: number;
  cents: number;
  index: number;
}

const NOTE_NAMES = [
  'C',
  'C#',
  'D',
  'Eb',
  'E',
  'F',
  'F#',
  'G',
  'Ab',
  'A',
  'Bb',
  'B',
] as const;

function makeString(
  stringNumber: number,
  note: string,
  octave: number,
  midi: number
): StringSpec {
  return {
    stringNumber,
    note,
    octave,
    midi,
    label: `${note}${octave}`,
  };
}

export const INSTRUMENTS: InstrumentConfig[] = [
  {
    id: 'acoustic-guitar',
    name: 'Acoustic Guitar',
    shortName: 'Guitar',
    headstockStyle: '3x3',
    minFreq: 60,
    maxFreq: 520,
    tunings: [
      {
        id: 'guitar-standard',
        name: 'Standard (E A D G B E)',
        shortName: 'Standard',
        strings: [
          makeString(6, 'E', 2, 40),
          makeString(5, 'A', 2, 45),
          makeString(4, 'D', 3, 50),
          makeString(3, 'G', 3, 55),
          makeString(2, 'B', 3, 59),
          makeString(1, 'E', 4, 64),
        ],
      },
      {
        id: 'guitar-drop-d',
        name: 'Drop D (D A D G B E)',
        shortName: 'Drop D',
        strings: [
          makeString(6, 'D', 2, 38),
          makeString(5, 'A', 2, 45),
          makeString(4, 'D', 3, 50),
          makeString(3, 'G', 3, 55),
          makeString(2, 'B', 3, 59),
          makeString(1, 'E', 4, 64),
        ],
      },
      {
        id: 'guitar-half-step-down',
        name: 'Half-Step Down (Eb Ab Db Gb Bb Eb)',
        shortName: 'Eb Standard',
        strings: [
          makeString(6, 'Eb', 2, 39),
          makeString(5, 'Ab', 2, 44),
          makeString(4, 'Db', 3, 49),
          makeString(3, 'Gb', 3, 54),
          makeString(2, 'Bb', 3, 58),
          makeString(1, 'Eb', 4, 63),
        ],
      },
      {
        id: 'guitar-dadgad',
        name: 'DADGAD (D A D G A D)',
        shortName: 'DADGAD',
        strings: [
          makeString(6, 'D', 2, 38),
          makeString(5, 'A', 2, 45),
          makeString(4, 'D', 3, 50),
          makeString(3, 'G', 3, 55),
          makeString(2, 'A', 3, 57),
          makeString(1, 'D', 4, 62),
        ],
      },
      {
        id: 'guitar-open-g',
        name: 'Open G (D G D G B D)',
        shortName: 'Open G',
        strings: [
          makeString(6, 'D', 2, 38),
          makeString(5, 'G', 2, 43),
          makeString(4, 'D', 3, 50),
          makeString(3, 'G', 3, 55),
          makeString(2, 'B', 3, 59),
          makeString(1, 'D', 4, 62),
        ],
      },
    ],
  },
  {
    id: 'ukulele',
    name: 'Ukulele',
    shortName: 'Ukulele',
    headstockStyle: '2x2',
    minFreq: 170,
    maxFreq: 750,
    tunings: [
      {
        id: 'uke-high-g',
        name: 'Standard High-G (G C E A)',
        shortName: 'High-G',
        strings: [
          makeString(4, 'G', 4, 67),
          makeString(3, 'C', 4, 60),
          makeString(2, 'E', 4, 64),
          makeString(1, 'A', 4, 69),
        ],
      },
      {
        id: 'uke-low-g',
        name: 'Low-G (G3 C4 E4 A4)',
        shortName: 'Low-G',
        strings: [
          makeString(4, 'G', 3, 55),
          makeString(3, 'C', 4, 60),
          makeString(2, 'E', 4, 64),
          makeString(1, 'A', 4, 69),
        ],
      },
      {
        id: 'uke-baritone',
        name: 'Baritone (D3 G3 B3 E4)',
        shortName: 'Baritone',
        strings: [
          makeString(4, 'D', 3, 50),
          makeString(3, 'G', 3, 55),
          makeString(2, 'B', 3, 59),
          makeString(1, 'E', 4, 64),
        ],
      },
      {
        id: 'uke-d-tuning',
        name: 'D Tuning (A4 D4 F#4 B4)',
        shortName: 'D Tuning',
        strings: [
          makeString(4, 'A', 4, 69),
          makeString(3, 'D', 4, 62),
          makeString(2, 'F#', 4, 66),
          makeString(1, 'B', 4, 71),
        ],
      },
    ],
  },
];

export function getInstrument(id: InstrumentId): InstrumentConfig {
  return INSTRUMENTS.find((inst) => inst.id === id) ?? INSTRUMENTS[0];
}

export function getTuningPreset(
  instrumentId: InstrumentId,
  tuningId: string
): TuningPreset {
  const instrument = getInstrument(instrumentId);
  return (
    instrument.tunings.find((t) => t.id === tuningId) ?? instrument.tunings[0]
  );
}

/**
 * Convert a MIDI note number (69 = A4) to frequency in Hz.
 */
export function midiToFrequency(midi: number, referenceA4 = 440): number {
  return referenceA4 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Convert a frequency in Hz to fractional MIDI note number.
 */
export function frequencyToMidi(freq: number, referenceA4 = 440): number {
  return 69 + 12 * Math.log2(freq / referenceA4);
}

/**
 * Compute cents offset between a measured frequency and a target frequency.
 * Positive = sharp, negative = flat.
 */
export function centsBetween(freq: number, targetFreq: number): number {
  return 1200 * Math.log2(freq / targetFreq);
}

/**
 * Map a frequency to the nearest 12-TET chromatic note.
 */
export function frequencyToNoteInfo(
  freq: number,
  referenceA4 = 440
): NoteInfo {
  const exactMidi = frequencyToMidi(freq, referenceA4);
  const nearestMidi = Math.round(exactMidi);
  const targetFreq = midiToFrequency(nearestMidi, referenceA4);
  const cents = centsBetween(freq, targetFreq);
  const noteIndex = ((nearestMidi % 12) + 12) % 12;
  const note = NOTE_NAMES[noteIndex];
  const octave = Math.floor(nearestMidi / 12) - 1;

  return {
    note,
    octave,
    midi: nearestMidi,
    cents,
    targetFreq,
    label: `${note}${octave}`,
  };
}

/**
 * Find the closest target string in the given tuning preset by cent distance.
 */
export function findClosestString(
  freq: number,
  strings: StringSpec[],
  referenceA4 = 440
): ClosestStringMatch {
  let bestIndex = 0;
  let bestTargetFreq = midiToFrequency(strings[0].midi, referenceA4);
  let bestCents = centsBetween(freq, bestTargetFreq);
  let bestAbsCents = Math.abs(bestCents);

  for (let i = 1; i < strings.length; i++) {
    const targetFreq = midiToFrequency(strings[i].midi, referenceA4);
    const cents = centsBetween(freq, targetFreq);
    const absCents = Math.abs(cents);
    if (absCents < bestAbsCents) {
      bestAbsCents = absCents;
      bestIndex = i;
      bestTargetFreq = targetFreq;
      bestCents = cents;
    }
  }

  return {
    string: strings[bestIndex],
    targetFreq: bestTargetFreq,
    cents: bestCents,
    index: bestIndex,
  };
}
