import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  INSTRUMENTS,
  centsBetween,
  findClosestString,
  frequencyToNoteInfo,
  getInstrument,
  getTuningPreset,
  midiToFrequency,
  type InstrumentId,
  type StringSpec,
} from './data/instruments';
import { playInTuneChime, playPluckedNote } from './audio/toneGenerator';
import { useTunerAudio } from './audio/useTunerAudio';
import { usePwaStatus } from './hooks/usePwaStatus';
import { TunerGauge } from './components/TunerGauge';
import { Headstock } from './components/Headstock';
import { SettingsModal } from './components/SettingsModal';

const STORAGE_KEY = 'stringtune.settings.v1';
const IN_TUNE_TOLERANCE_CENTS = 5;
const IN_TUNE_HOLD_MS = 600;

interface PersistedSettings {
  instrumentId: InstrumentId;
  tuningByInstrument: Record<string, string>;
  referenceA4: number;
  chromaticMode: boolean;
  chimeEnabled: boolean;
}

const DEFAULT_SETTINGS: PersistedSettings = {
  instrumentId: 'acoustic-guitar',
  tuningByInstrument: {
    'acoustic-guitar': 'guitar-standard',
    ukulele: 'uke-high-g',
  },
  referenceA4: 440,
  chromaticMode: false,
  chimeEnabled: true,
};

function loadSettings(): PersistedSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<PersistedSettings>;
    return {
      instrumentId:
        parsed.instrumentId === 'ukulele' ||
        parsed.instrumentId === 'acoustic-guitar'
          ? parsed.instrumentId
          : DEFAULT_SETTINGS.instrumentId,
      tuningByInstrument: {
        ...DEFAULT_SETTINGS.tuningByInstrument,
        ...(parsed.tuningByInstrument ?? {}),
      },
      referenceA4:
        typeof parsed.referenceA4 === 'number' &&
        parsed.referenceA4 >= 430 &&
        parsed.referenceA4 <= 450
          ? parsed.referenceA4
          : 440,
      chromaticMode: Boolean(parsed.chromaticMode),
      chimeEnabled:
        typeof parsed.chimeEnabled === 'boolean' ? parsed.chimeEnabled : true,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function App(): React.ReactElement {
  const [settings, setSettings] = useState<PersistedSettings>(loadSettings);
  const [lockedStringNumber, setLockedStringNumber] = useState<number | null>(
    null
  );
  const [tunedByPreset, setTunedByPreset] = useState<
    Record<string, Record<number, boolean>>
  >({});
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  const pwaStatus = usePwaStatus();

  const instrument = useMemo(
    () => getInstrument(settings.instrumentId),
    [settings.instrumentId]
  );

  const tuningPreset = useMemo(
    () =>
      getTuningPreset(
        settings.instrumentId,
        settings.tuningByInstrument[settings.instrumentId] ?? ''
      ),
    [settings.instrumentId, settings.tuningByInstrument]
  );

  // Persist settings
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors
    }
  }, [settings]);

  // Chromatic mode allows full guitar+ukulele frequency span
  const minFreq = settings.chromaticMode ? 55 : instrument.minFreq;
  const maxFreq = settings.chromaticMode ? 900 : instrument.maxFreq;

  const {
    status: micStatus,
    errorMessage,
    sample,
    rmsLevel,
    toggle: toggleMic,
    resetSmoother,
  } = useTunerAudio({ minFreq, maxFreq });

  // Compute current target note, cents, and active string
  const tuningReading = useMemo(() => {
    const lockedStr =
      lockedStringNumber !== null
        ? tuningPreset.strings.find(
            (s) => s.stringNumber === lockedStringNumber
          ) ?? null
        : null;

    if (!sample) {
      if (lockedStr && !settings.chromaticMode) {
        return {
          noteLabel: lockedStr.label,
          targetFreq: midiToFrequency(lockedStr.midi, settings.referenceA4),
          detectedFreq: null,
          cents: null,
          activeStringNumber: lockedStr.stringNumber,
        };
      }
      return {
        noteLabel: null,
        targetFreq: null,
        detectedFreq: null,
        cents: null,
        activeStringNumber: null,
      };
    }

    if (settings.chromaticMode) {
      const info = frequencyToNoteInfo(sample.frequency, settings.referenceA4);
      return {
        noteLabel: info.label,
        targetFreq: info.targetFreq,
        detectedFreq: sample.frequency,
        cents: info.cents,
        activeStringNumber: null,
      };
    }

    if (lockedStr) {
      const targetFreq = midiToFrequency(lockedStr.midi, settings.referenceA4);
      const cents = centsBetween(sample.frequency, targetFreq);
      return {
        noteLabel: lockedStr.label,
        targetFreq,
        detectedFreq: sample.frequency,
        cents,
        activeStringNumber: lockedStr.stringNumber,
      };
    }

    const match = findClosestString(
      sample.frequency,
      tuningPreset.strings,
      settings.referenceA4
    );
    return {
      noteLabel: match.string.label,
      targetFreq: match.targetFreq,
      detectedFreq: sample.frequency,
      cents: match.cents,
      activeStringNumber: match.string.stringNumber,
    };
  }, [
    sample,
    lockedStringNumber,
    tuningPreset.strings,
    settings.chromaticMode,
    settings.referenceA4,
  ]);

  // Track continuous in-tune hold for checkmark & optional chime
  const holdRef = useRef<{
    stringNumber: number | null;
    sinceMs: number | null;
  }>({ stringNumber: null, sinceMs: null });

  const tunedStrings = tunedByPreset[tuningPreset.id] ?? {};

  useEffect(() => {
    if (
      micStatus !== 'listening' ||
      settings.chromaticMode ||
      tuningReading.cents === null ||
      tuningReading.activeStringNumber === null
    ) {
      holdRef.current = { stringNumber: null, sinceMs: null };
      return;
    }

    const activeNum = tuningReading.activeStringNumber;
    const inRange = Math.abs(tuningReading.cents) <= IN_TUNE_TOLERANCE_CENTS;

    if (!inRange) {
      holdRef.current = { stringNumber: null, sinceMs: null };
      return;
    }

    const now = performance.now();
    if (holdRef.current.stringNumber !== activeNum || holdRef.current.sinceMs === null) {
      holdRef.current = { stringNumber: activeNum, sinceMs: now };
      return;
    }

    if (now - holdRef.current.sinceMs >= IN_TUNE_HOLD_MS) {
      setTunedByPreset((prev) => {
        const currentPresetMap = prev[tuningPreset.id] ?? {};
        if (currentPresetMap[activeNum]) {
          return prev;
        }
        if (settings.chimeEnabled) {
          playInTuneChime();
        }
        return {
          ...prev,
          [tuningPreset.id]: {
            ...currentPresetMap,
            [activeNum]: true,
          },
        };
      });
    }
  }, [
    micStatus,
    settings.chromaticMode,
    settings.chimeEnabled,
    tuningReading.cents,
    tuningReading.activeStringNumber,
    tuningPreset.id,
  ]);

  const handleSelectInstrument = useCallback(
    (id: InstrumentId) => {
      if (id === settings.instrumentId) return;
      setSettings((prev) => ({ ...prev, instrumentId: id }));
      setLockedStringNumber(null);
      resetSmoother();
    },
    [settings.instrumentId, resetSmoother]
  );

  const handleSelectTuning = useCallback(
    (tuningId: string) => {
      setSettings((prev) => ({
        ...prev,
        tuningByInstrument: {
          ...prev.tuningByInstrument,
          [prev.instrumentId]: tuningId,
        },
      }));
      setLockedStringNumber(null);
      resetSmoother();
    },
    [resetSmoother]
  );

  const handleSelectString = useCallback(
    (str: StringSpec) => {
      const freq = midiToFrequency(str.midi, settings.referenceA4);
      playPluckedNote(freq);

      setSettings((prev) =>
        prev.chromaticMode ? { ...prev, chromaticMode: false } : prev
      );
      setLockedStringNumber((prev) =>
        prev === str.stringNumber ? null : str.stringNumber
      );
      resetSmoother();
    },
    [settings.referenceA4, resetSmoother]
  );

  const handlePlayTone = useCallback(
    (str: StringSpec) => {
      const freq = midiToFrequency(str.midi, settings.referenceA4);
      playPluckedNote(freq);
    },
    [settings.referenceA4]
  );

  const handleEnableAuto = useCallback(() => {
    setLockedStringNumber(null);
    resetSmoother();
  }, [resetSmoother]);

  const handleResetTuned = useCallback(() => {
    setTunedByPreset((prev) => ({
      ...prev,
      [tuningPreset.id]: {},
    }));
  }, [tuningPreset.id]);

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            ◎
          </span>
          <div>
            <h1 className="brand-name">StringTune</h1>
            <span className="brand-meta">A4 = {settings.referenceA4} Hz</span>
          </div>
        </div>

        <div className="top-actions">
          <span
            className={`status-pill ${pwaStatus.isOnline ? 'online' : 'offline'}`}
            title={
              pwaStatus.isOnline
                ? 'Online — also cached for offline use'
                : 'Offline mode — running 100% locally'
            }
          >
            <span className="status-dot" />
            {pwaStatus.isOnline ? 'Ready' : 'Offline'}
          </span>

          {pwaStatus.canInstall && (
            <button
              type="button"
              className="install-pill"
              onClick={() => void pwaStatus.promptInstall()}
            >
              Install
            </button>
          )}

          <button
            type="button"
            className="icon-btn"
            onClick={() => setIsSettingsOpen(true)}
            aria-label="Open tuner settings"
            title="Settings"
          >
            ⚙
          </button>
        </div>
      </header>

      {pwaStatus.needRefresh && (
        <div className="update-banner" role="status">
          <span>A new version of StringTune is available.</span>
          <button type="button" onClick={pwaStatus.updateApp}>
            Refresh
          </button>
        </div>
      )}

      {/* Instrument & Tuning Bar */}
      <section className="controls-bar" aria-label="Instrument and tuning">
        <div className="instrument-tabs" role="tablist" aria-label="Instrument">
          {INSTRUMENTS.map((inst) => {
            const selected = inst.id === settings.instrumentId;
            return (
              <button
                key={inst.id}
                type="button"
                role="tab"
                aria-selected={selected}
                className={`instrument-tab ${selected ? 'active' : ''}`}
                onClick={() => handleSelectInstrument(inst.id)}
              >
                {inst.name}
              </button>
            );
          })}
        </div>

        <div className="tuning-chips" aria-label="Tuning presets">
          {instrument.tunings.map((preset) => {
            const selected = preset.id === tuningPreset.id;
            return (
              <button
                key={preset.id}
                type="button"
                className={`tuning-chip ${selected ? 'active' : ''}`}
                onClick={() => handleSelectTuning(preset.id)}
                aria-pressed={selected}
              >
                {preset.shortName}
              </button>
            );
          })}
        </div>
      </section>

      {errorMessage && (
        <div className="error-banner" role="alert">
          <span>{errorMessage}</span>
        </div>
      )}

      <main className="studio-grid">
        <div className="studio-left">
          <TunerGauge
            noteLabel={tuningReading.noteLabel}
            targetFreq={tuningReading.targetFreq}
            detectedFreq={tuningReading.detectedFreq}
            cents={tuningReading.cents}
            micStatus={micStatus}
            rmsLevel={rmsLevel}
            inTuneTolerance={IN_TUNE_TOLERANCE_CENTS}
            isStringLocked={lockedStringNumber !== null}
            chromaticMode={settings.chromaticMode}
            lockedStringNumber={lockedStringNumber}
          />

          <div className="mic-cta-wrap">
            <button
              type="button"
              className={`mic-cta ${
                micStatus === 'listening'
                  ? 'listening'
                  : micStatus === 'starting'
                    ? 'starting'
                    : ''
              }`}
              onClick={toggleMic}
            >
              <span className="mic-cta-dot" aria-hidden="true" />
              {micStatus === 'listening'
                ? 'Stop Microphone'
                : micStatus === 'starting'
                  ? 'Requesting Microphone...'
                  : 'Start Tuning'}
            </button>
          </div>
        </div>

        <div className="studio-right">
          <Headstock
            instrument={instrument}
            strings={tuningPreset.strings}
            referenceA4={settings.referenceA4}
            activeStringNumber={tuningReading.activeStringNumber}
            lockedStringNumber={lockedStringNumber}
            tunedStrings={tunedStrings}
            chromaticMode={settings.chromaticMode}
            onSelectString={handleSelectString}
            onPlayTone={handlePlayTone}
            onEnableAuto={handleEnableAuto}
          />
        </div>
      </main>

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        referenceA4={settings.referenceA4}
        onChangeReferenceA4={(hz) =>
          setSettings((prev) => ({ ...prev, referenceA4: hz }))
        }
        chromaticMode={settings.chromaticMode}
        onToggleChromaticMode={() => {
          setSettings((prev) => ({
            ...prev,
            chromaticMode: !prev.chromaticMode,
          }));
          setLockedStringNumber(null);
          resetSmoother();
        }}
        chimeEnabled={settings.chimeEnabled}
        onToggleChime={() =>
          setSettings((prev) => ({
            ...prev,
            chimeEnabled: !prev.chimeEnabled,
          }))
        }
        onResetTuned={handleResetTuned}
        pwaStatus={pwaStatus}
      />
    </div>
  );
}

export default App;
