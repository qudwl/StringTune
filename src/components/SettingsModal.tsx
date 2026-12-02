import React from 'react';
import type { PwaStatus } from '../hooks/usePwaStatus';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  referenceA4: number;
  onChangeReferenceA4: (hz: number) => void;
  chromaticMode: boolean;
  onToggleChromaticMode: () => void;
  chimeEnabled: boolean;
  onToggleChime: () => void;
  onResetTuned: () => void;
  pwaStatus: PwaStatus;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  referenceA4,
  onChangeReferenceA4,
  chromaticMode,
  onToggleChromaticMode,
  chimeEnabled,
  onToggleChime,
  onResetTuned,
  pwaStatus,
}) => {
  if (!isOpen) {
    return null;
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="modal-panel">
        <div className="modal-header">
          <h2 id="settings-title">Tuner Settings</h2>
          <button
            type="button"
            className="modal-close"
            onClick={onClose}
            aria-label="Close settings"
          >
            ✕
          </button>
        </div>

        <div className="settings-list">
          {/* A4 Calibration */}
          <div className="setting-card">
            <div className="setting-info">
              <div className="setting-label">Reference Pitch (A4)</div>
              <div className="setting-desc">
                Standard concert pitch is 440 Hz.
              </div>
            </div>
            <div className="a4-controls">
              <button
                type="button"
                className="stepper-btn"
                onClick={() =>
                  onChangeReferenceA4(Math.max(430, referenceA4 - 1))
                }
                aria-label="Decrease A4 reference frequency"
              >
                −
              </button>
              <span className="a4-value">{referenceA4} Hz</span>
              <button
                type="button"
                className="stepper-btn"
                onClick={() =>
                  onChangeReferenceA4(Math.min(450, referenceA4 + 1))
                }
                aria-label="Increase A4 reference frequency"
              >
                +
              </button>
            </div>
            <div className="a4-presets">
              {[432, 440, 442].map((hz) => (
                <button
                  key={hz}
                  type="button"
                  className={`preset-pill ${referenceA4 === hz ? 'active' : ''}`}
                  onClick={() => onChangeReferenceA4(hz)}
                >
                  {hz} Hz
                </button>
              ))}
            </div>
          </div>

          {/* Chromatic Mode */}
          <div className="setting-card row">
            <div className="setting-info">
              <div className="setting-label">Chromatic Mode</div>
              <div className="setting-desc">
                Detect any 12-tone note instead of snapping to instrument strings.
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={chromaticMode}
              className={`toggle-switch ${chromaticMode ? 'on' : ''}`}
              onClick={onToggleChromaticMode}
            >
              <span className="toggle-thumb" />
            </button>
          </div>

          {/* In-Tune Chime */}
          <div className="setting-card row">
            <div className="setting-info">
              <div className="setting-label">In-Tune Chime</div>
              <div className="setting-desc">
                Play a gentle chime when a string locks in tune.
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={chimeEnabled}
              className={`toggle-switch ${chimeEnabled ? 'on' : ''}`}
              onClick={onToggleChime}
            >
              <span className="toggle-thumb" />
            </button>
          </div>

          {/* Reset checkmarks */}
          <div className="setting-card row">
            <div className="setting-info">
              <div className="setting-label">String Checkmarks</div>
              <div className="setting-desc">
                Clear tuned checkmarks for the current instrument.
              </div>
            </div>
            <button
              type="button"
              className="secondary-btn"
              onClick={onResetTuned}
            >
              Reset
            </button>
          </div>

          {/* Offline & Install PWA status */}
          <div className="setting-card">
            <div className="setting-info">
              <div className="setting-label">Offline &amp; App Install</div>
              <div className="setting-desc">
                {pwaStatus.isStandalone
                  ? 'Running as an installed standalone app.'
                  : pwaStatus.offlineReady
                    ? 'Cached for full offline use — no internet needed.'
                    : 'All DSP pitch detection & tones run locally on your device.'}
              </div>
            </div>

            {pwaStatus.canInstall && (
              <button
                type="button"
                className="install-btn"
                onClick={() => void pwaStatus.promptInstall()}
              >
                Install App
              </button>
            )}

            {!pwaStatus.isStandalone && pwaStatus.isIos && (
              <p className="ios-hint">
                <strong>iOS Install:</strong> Tap the Safari{' '}
                <span>Share</span> button and choose{' '}
                <span>Add to Home Screen</span> for full-screen offline use.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
