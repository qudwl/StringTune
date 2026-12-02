# StringTune

An offline-ready Progressive Web App (PWA) instrument tuner for **Acoustic Guitar** and **Ukulele**, built with React, TypeScript, Vite, and the Web Audio API.

All DSP pitch detection and reference tone synthesis run 100% locally in your browser—no backend or external audio assets required.

## Features

- **Real-time YIN pitch detection**: Uses the YIN algorithm with Cumulative Mean Normalized Difference Function (CMNDF) and parabolic interpolation, paired with a rolling-median and exponential moving average smoother (`PitchSmoother`) that rejects single-frame octave jumps.
- **Interactive headstock & tuning modes**:
  - **Auto-Detect**: Automatically identifies and snaps to the closest string in the active tuning preset.
  - **String Lock**: Tap any tuning peg on the headstock to lock onto that string and play its reference tone.
  - **Chromatic Mode**: Detects any 12-TET note across `55–900 Hz`.
- **Visual pitch gauge**: Animated `-50¢` to `+50¢` needle, live `MIC` input level meter, target vs. detected frequency readout, flat/sharp tuning hints, `±5¢` in-tune zone, and per-string tuned checkmarks (after holding in tune for `600 ms`) with an optional harmonic chime.
- **Synthesized reference tones**: Plucked acoustic reference tones synthesized via the Web Audio API—usable even without microphone access.
- **Calibration & persisted settings**: Adjustable `A4` reference pitch (`430–450 Hz`, with `432`, `440`, and `442 Hz` quick presets), chromatic mode, and chime preferences saved in `localStorage`.
- **Offline-first PWA**: Installable on iOS (Safari *Add to Home Screen*), Android, and desktop via Workbox service worker caching, with update notifications and automatic microphone release when backgrounded.

## Supported Instruments & Tunings

| Instrument | Headstock | Frequency Range | Presets & Open Strings |
| --- | --- | --- | --- |
| **Acoustic Guitar** | 3×3 | `60–520 Hz` | **Standard**: `E2 A2 D3 G3 B3 E4`<br>**Drop D**: `D2 A2 D3 G3 B3 E4`<br>**Eb Standard** (*Half-Step Down*): `Eb2 Ab2 Db3 Gb3 Bb3 Eb4`<br>**DADGAD**: `D2 A2 D3 G3 A3 D4`<br>**Open G**: `D2 G2 D3 G3 B3 D4` |
| **Ukulele** | 2×2 | `170–750 Hz` | **High-G** (*Standard*): `G4 C4 E4 A4`<br>**Low-G**: `G3 C4 E4 A4`<br>**Baritone**: `D3 G3 B3 E4`<br>**D Tuning**: `A4 D4 F#4 B4` |

## Getting Started

### Prerequisites

- **Node.js** (CI runs Node 22) and **npm**

### Installation & Commands

```bash
npm install
```

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite development server |
| `npm test` | Run Vitest unit tests (`vitest run`) |
| `npm run build` | Run TypeScript type-checking (`tsc --noEmit`) and build production + PWA assets into `dist/` |
| `npm run preview` | Serve the production build locally |

> **Microphone Access:** Browser `getUserMedia` requires a secure context (`https://` or `http://localhost`). Reference tone playback works without microphone permissions.

## Project Structure

```text
.
├── .github/workflows/deploy.yml   # CI tests, build, and GitHub Pages deployment
├── index.html                     # App entry HTML & PWA/iOS meta tags
├── vite.config.ts                 # Vite + vite-plugin-pwa (Workbox) configuration
└── src/
    ├── App.tsx                    # Main app state, settings persistence, tuning flow
    ├── audio/
    │   ├── pitchDetector.ts       # YIN pitch detector & PitchSmoother
    │   ├── pitchDetector.test.ts  # Unit tests for YIN, smoothing, and music theory helpers
    │   ├── toneGenerator.ts       # Web Audio synthesized plucked tones & in-tune chime
    │   └── useTunerAudio.ts       # Microphone capture & requestAnimationFrame analysis loop
    ├── components/
    │   ├── Headstock.tsx          # 3×3 guitar / 2×2 ukulele interactive peg layout
    │   ├── SettingsModal.tsx      # A4 calibration, chromatic/chime toggles, PWA install status
    │   └── TunerGauge.tsx         # SVG pitch meter & status readout
    ├── data/
    │   └── instruments.ts         # Instrument configs, tuning presets, MIDI/cents helpers
    └── hooks/
        └── usePwaStatus.ts        # Online/offline state, install prompt, SW update handling
```

## Deployment

Pushing to `main` (or triggering `workflow_dispatch`) runs `.github/workflows/deploy.yml`, which:

1. Installs dependencies (`npm ci`)
2. Runs unit tests (`npm test`)
3. Builds the app with the configured GitHub Pages base path (`npm run build -- --base="$BASE_PATH"`)
4. Uploads and deploys `./dist` to GitHub Pages

## Tech Stack

- React 18
- TypeScript 5
- Vite 6
- `vite-plugin-pwa`
- Vitest
- Web Audio API
