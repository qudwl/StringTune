import React from 'react';
import type { MicStatus } from '../audio/useTunerAudio';

interface TunerGaugeProps {
  noteLabel: string | null;
  targetFreq: number | null;
  detectedFreq: number | null;
  cents: number | null;
  micStatus: MicStatus;
  rmsLevel: number;
  inTuneTolerance?: number;
  isStringLocked: boolean;
  chromaticMode: boolean;
  lockedStringNumber: number | null;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function polarToCartesian(
  cx: number,
  cy: number,
  radius: number,
  angleDeg: number
): { x: number; y: number } {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(rad),
    y: cy + radius * Math.sin(rad),
  };
}

function describeArc(
  cx: number,
  cy: number,
  radius: number,
  startAngle: number,
  endAngle: number
): string {
  const start = polarToCartesian(cx, cy, radius, endAngle);
  const end = polarToCartesian(cx, cy, radius, startAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? '0' : '1';
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${radius} ${radius} 0 ${largeArcFlag} 0 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

export const TunerGauge: React.FC<TunerGaugeProps> = ({
  noteLabel,
  targetFreq,
  detectedFreq,
  cents,
  micStatus,
  rmsLevel,
  inTuneTolerance = 5,
  isStringLocked,
  chromaticMode,
  lockedStringNumber,
}) => {
  const hasReading =
    micStatus === 'listening' && cents !== null && noteLabel !== null;
  const clampedCents = hasReading ? clamp(cents, -50, 50) : 0;
  // Map -50..+50 cents to -66..+66 degrees
  const needleAngle = (clampedCents / 50) * 66;
  const isInTune = hasReading && Math.abs(cents) <= inTuneTolerance;
  const isClose = hasReading && Math.abs(cents) <= 15 && !isInTune;

  const toneState = !hasReading
    ? 'idle'
    : isInTune
      ? 'in-tune'
      : isClose
        ? 'close'
        : 'off';

  const roundedCents = hasReading ? Math.round(cents) : 0;
  const centsText = !hasReading
    ? micStatus === 'listening'
      ? 'Play a string...'
      : 'Mic paused'
    : isInTune
      ? 'IN TUNE'
      : `${roundedCents > 0 ? '+' : ''}${roundedCents}¢`;

  const directionHint = !hasReading
    ? micStatus === 'listening'
      ? 'Listening for steady tone'
      : 'Tap Start Tuning or pluck a reference peg'
    : isInTune
      ? 'Hold steady — locked in tune'
      : cents < 0
        ? 'Flat — Tune Up ↑'
        : 'Sharp — Tune Down ↓';

  const cx = 160;
  const cy = 152;
  const arcRadius = 114;

  // Tick positions from -50 to +50 in steps of 10 cents
  const ticks = [-50, -40, -30, -20, -10, 0, 10, 20, 30, 40, 50];

  const needleTip = polarToCartesian(cx, cy, 98, needleAngle);

  return (
    <section
      className={`tuner-gauge-card state-${toneState}`}
      aria-label="Pitch meter"
    >
      <div className="gauge-top-badges">
        <span className="mode-pill">
          {chromaticMode
            ? 'Chromatic'
            : isStringLocked && lockedStringNumber !== null
              ? `Locked · String ${lockedStringNumber}`
              : 'Auto-Detect'}
        </span>
        <div
          className="signal-meter"
          aria-label="Input signal level"
          title="Microphone input level"
        >
          <span className="signal-label">MIC</span>
          <div className="signal-track">
            <div
              className={`signal-fill ${micStatus === 'listening' ? 'active' : ''}`}
              style={{
                width: `${micStatus === 'listening' ? Math.round(rmsLevel * 100) : 0}%`,
              }}
            />
          </div>
        </div>
      </div>

      <div className="gauge-svg-wrap">
        <svg
          viewBox="0 0 320 176"
          className="gauge-svg"
          role="img"
          aria-label={
            hasReading
              ? `Detected ${noteLabel}, ${centsText}`
              : 'Tuner needle waiting for note'
          }
        >
          <defs>
            <linearGradient id="needleGrad" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop
                offset="0%"
                stopColor={
                  toneState === 'in-tune'
                    ? '#34d399'
                    : toneState === 'close'
                      ? '#fbbf24'
                      : '#fb7185'
                }
              />
              <stop
                offset="100%"
                stopColor={
                  toneState === 'in-tune'
                    ? '#059669'
                    : toneState === 'close'
                      ? '#d97706'
                      : '#e11d48'
                }
              />
            </linearGradient>
          </defs>

          {/* Outer scale track */}
          <path
            d={describeArc(cx, cy, arcRadius, -66, 66)}
            fill="none"
            stroke="#27303d"
            strokeWidth="12"
            strokeLinecap="round"
          />

          {/* In-tune green target zone (±5 cents -> ±6.6 deg) */}
          <path
            d={describeArc(cx, cy, arcRadius, -7.2, 7.2)}
            fill="none"
            stroke="#10b981"
            strokeOpacity={isInTune ? 1 : 0.45}
            strokeWidth="12"
            strokeLinecap="round"
          />

          {/* Tick marks */}
          {ticks.map((c) => {
            const angle = (c / 50) * 66;
            const isMajor = c === 0 || Math.abs(c) === 20 || Math.abs(c) === 50;
            const inner = polarToCartesian(
              cx,
              cy,
              isMajor ? arcRadius - 22 : arcRadius - 16,
              angle
            );
            const outer = polarToCartesian(cx, cy, arcRadius - 9, angle);
            return (
              <g key={c}>
                <line
                  x1={inner.x}
                  y1={inner.y}
                  x2={outer.x}
                  y2={outer.y}
                  stroke={c === 0 ? '#10b981' : '#566275'}
                  strokeWidth={c === 0 ? 2.5 : isMajor ? 1.8 : 1.2}
                  strokeLinecap="round"
                />
              </g>
            );
          })}

          {/* Scale labels */}
          <text x="44" y="128" className="gauge-scale-label" textAnchor="middle">
            -50¢
          </text>
          <text
            x={cx}
            y="24"
            className="gauge-scale-label center"
            textAnchor="middle"
          >
            0
          </text>
          <text x="276" y="128" className="gauge-scale-label" textAnchor="middle">
            +50¢
          </text>

          {/* Animated Needle */}
          <g className={`gauge-needle ${hasReading ? 'live' : 'resting'}`}>
            <line
              x1={cx}
              y1={cy}
              x2={needleTip.x}
              y2={needleTip.y}
              stroke={hasReading ? 'url(#needleGrad)' : '#475569'}
              strokeWidth="4.5"
              strokeLinecap="round"
            />
            <circle
              cx={cx}
              cy={cy}
              r="11"
              fill={
                !hasReading
                  ? '#334155'
                  : isInTune
                    ? '#10b981'
                    : isClose
                      ? '#f59e0b'
                      : '#f43f5e'
              }
            />
            <circle cx={cx} cy={cy} r="4.5" fill="#0e1116" />
          </g>
        </svg>
      </div>

      <div className="gauge-readout">
        <div className="note-display" aria-live="polite">
          <span className="note-main">{noteLabel ?? '—'}</span>
          {targetFreq !== null && (
            <span className="note-target-freq">
              Target {targetFreq.toFixed(1)} Hz
            </span>
          )}
        </div>

        <div className={`cents-badge state-${toneState}`}>
          <span>{centsText}</span>
        </div>

        <p className="direction-hint">{directionHint}</p>

        <div className="freq-subrow">
          <span>
            Detected:{' '}
            <strong>
              {hasReading && detectedFreq !== null
                ? `${detectedFreq.toFixed(1)} Hz`
                : '— Hz'}
            </strong>
          </span>
        </div>
      </div>
    </section>
  );
};
