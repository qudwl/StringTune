import React from 'react';
import type { InstrumentConfig, StringSpec } from '../data/instruments';
import { midiToFrequency } from '../data/instruments';

interface HeadstockProps {
  instrument: InstrumentConfig;
  strings: StringSpec[];
  referenceA4: number;
  activeStringNumber: number | null;
  lockedStringNumber: number | null;
  tunedStrings: Record<number, boolean>;
  chromaticMode: boolean;
  onSelectString: (str: StringSpec) => void;
  onPlayTone: (str: StringSpec) => void;
  onEnableAuto: () => void;
}

interface PegColumnProps {
  items: StringSpec[];
  side: 'left' | 'right';
  referenceA4: number;
  activeStringNumber: number | null;
  lockedStringNumber: number | null;
  tunedStrings: Record<number, boolean>;
  onSelectString: (str: StringSpec) => void;
  onPlayTone: (str: StringSpec) => void;
}

const PegColumn: React.FC<PegColumnProps> = ({
  items,
  side,
  referenceA4,
  activeStringNumber,
  lockedStringNumber,
  tunedStrings,
  onSelectString,
  onPlayTone,
}) => {
  return (
    <div className={`peg-column side-${side}`}>
      {items.map((str) => {
        const isLocked = lockedStringNumber === str.stringNumber;
        const isActive = activeStringNumber === str.stringNumber;
        const isTuned = Boolean(tunedStrings[str.stringNumber]);
        const freq = midiToFrequency(str.midi, referenceA4);

        return (
          <div
            key={str.stringNumber}
            className={`peg-row ${isLocked ? 'locked' : ''} ${
              isActive ? 'active' : ''
            } ${isTuned ? 'tuned' : ''}`}
          >
            <button
              type="button"
              className="peg-button"
              onClick={() => onSelectString(str)}
              aria-pressed={isLocked}
              aria-label={`String ${str.stringNumber}, ${str.label}, ${freq.toFixed(1)} Hz${isLocked ? ', locked' : ''}`}
            >
              <span className="peg-num">{str.stringNumber}</span>
              <span className="peg-note">
                {str.note}
                <sub>{str.octave}</sub>
              </span>
              <span className="peg-freq">{freq.toFixed(0)} Hz</span>
              {isTuned && (
                <span className="peg-check" aria-label="In tune">
                  ✓
                </span>
              )}
            </button>
            <button
              type="button"
              className="peg-tone-btn"
              onClick={() => onPlayTone(str)}
              title={`Play ${str.label} reference tone`}
              aria-label={`Play ${str.label} reference tone`}
            >
              ♪
            </button>
          </div>
        );
      })}
    </div>
  );
};

export const Headstock: React.FC<HeadstockProps> = ({
  instrument,
  strings,
  referenceA4,
  activeStringNumber,
  lockedStringNumber,
  tunedStrings,
  chromaticMode,
  onSelectString,
  onPlayTone,
  onEnableAuto,
}) => {
  // Standard physical headstock layout:
  // Acoustic Guitar (3x3): left top-to-bottom = 4 (D), 5 (A), 6 (E); right top-to-bottom = 3 (G), 2 (B), 1 (E)
  // Ukulele (2x2): left top-to-bottom = 3 (C), 4 (G); right top-to-bottom = 2 (E), 1 (A)
  const byNumber = new Map(strings.map((s) => [s.stringNumber, s]));

  const leftOrder =
    instrument.headstockStyle === '3x3' ? [4, 5, 6] : [3, 4];
  const rightOrder =
    instrument.headstockStyle === '3x3' ? [3, 2, 1] : [2, 1];

  const leftStrings = leftOrder
    .map((n) => byNumber.get(n))
    .filter((s): s is StringSpec => Boolean(s));
  const rightStrings = rightOrder
    .map((n) => byNumber.get(n))
    .filter((s): s is StringSpec => Boolean(s));

  const tunedCount = strings.filter((s) => tunedStrings[s.stringNumber]).length;

  return (
    <section className="headstock-card" aria-label={`${instrument.name} strings`}>
      <div className="headstock-header">
        <div>
          <h2 className="headstock-title">{instrument.name} Headstock</h2>
          <p className="headstock-subtitle">
            Tap a peg to lock &amp; hear tone · {tunedCount}/{strings.length} tuned
          </p>
        </div>
        <button
          type="button"
          className={`auto-chip ${
            lockedStringNumber === null && !chromaticMode ? 'selected' : ''
          }`}
          onClick={onEnableAuto}
          disabled={chromaticMode}
          title={
            chromaticMode
              ? 'Disable Chromatic Mode in Settings to use Auto-Detect'
              : 'Automatically detect whichever string you pluck'
          }
        >
          Auto
        </button>
      </div>

      <div
        className={`headstock-layout style-${instrument.headstockStyle}`}
      >
        <PegColumn
          items={leftStrings}
          side="left"
          referenceA4={referenceA4}
          activeStringNumber={activeStringNumber}
          lockedStringNumber={lockedStringNumber}
          tunedStrings={tunedStrings}
          onSelectString={onSelectString}
          onPlayTone={onPlayTone}
        />

        <div className="headstock-neck" aria-hidden="true">
          <div className="headstock-wood">
            <div className="headstock-nut" />
            <div className="headstock-strings">
              {strings.map((str) => {
                const isActive = activeStringNumber === str.stringNumber;
                const isLocked = lockedStringNumber === str.stringNumber;
                const isTuned = Boolean(tunedStrings[str.stringNumber]);
                return (
                  <span
                    key={str.stringNumber}
                    className={`neck-string ${isActive ? 'active' : ''} ${
                      isLocked ? 'locked' : ''
                    } ${isTuned ? 'tuned' : ''}`}
                    style={{
                      width:
                        instrument.headstockStyle === '3x3'
                          ? `${1.4 + str.stringNumber * 0.35}px`
                          : `${1.5 + (str.stringNumber === 4 ? 0.4 : str.stringNumber * 0.3)}px`,
                    }}
                  />
                );
              })}
            </div>
          </div>
        </div>

        <PegColumn
          items={rightStrings}
          side="right"
          referenceA4={referenceA4}
          activeStringNumber={activeStringNumber}
          lockedStringNumber={lockedStringNumber}
          tunedStrings={tunedStrings}
          onSelectString={onSelectString}
          onPlayTone={onPlayTone}
        />
      </div>
    </section>
  );
};
