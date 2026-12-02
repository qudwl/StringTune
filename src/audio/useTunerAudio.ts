import { useCallback, useEffect, useRef, useState } from 'react';
import {
  computeRms,
  detectPitchYin,
  PitchSmoother,
} from './pitchDetector';

export type MicStatus = 'idle' | 'starting' | 'listening' | 'error';

export interface TunerAudioSample {
  frequency: number;
  probability: number;
  rms: number;
  timestamp: number;
}

interface UseTunerAudioOptions {
  minFreq: number;
  maxFreq: number;
}

export interface UseTunerAudioReturn {
  status: MicStatus;
  errorMessage: string | null;
  sample: TunerAudioSample | null;
  rmsLevel: number;
  start: () => Promise<void>;
  stop: () => void;
  toggle: () => void;
  resetSmoother: () => void;
}

function describeMicError(err: unknown): string {
  if (typeof window !== 'undefined' && !window.isSecureContext) {
    return 'Microphone access requires HTTPS (or localhost). Open this app over HTTPS to tune with your microphone.';
  }
  if (err instanceof DOMException) {
    switch (err.name) {
      case 'NotAllowedError':
      case 'PermissionDeniedError':
        return 'Microphone permission was denied. Please allow microphone access in your browser settings and try again.';
      case 'NotFoundError':
      case 'DevicesNotFoundError':
        return 'No microphone was found on this device. You can still tap any string peg to hear its reference tone.';
      case 'NotReadableError':
      case 'TrackStartError':
        return 'Your microphone is currently in use by another application.';
      default:
        return err.message || 'Unable to start microphone input.';
    }
  }
  if (err instanceof Error) {
    return err.message;
  }
  return 'Unable to start microphone input.';
}

export function useTunerAudio({
  minFreq,
  maxFreq,
}: UseTunerAudioOptions): UseTunerAudioReturn {
  const [status, setStatus] = useState<MicStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [sample, setSample] = useState<TunerAudioSample | null>(null);
  const [rmsLevel, setRmsLevel] = useState(0);

  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const bufferRef = useRef<Float32Array<ArrayBuffer> | null>(null);
  const rafRef = useRef<number | null>(null);
  const smootherRef = useRef<PitchSmoother>(new PitchSmoother(5, 0.35));
  const statusRef = useRef<MicStatus>('idle');
  const rangeRef = useRef({ minFreq, maxFreq });

  rangeRef.current = { minFreq, maxFreq };

  const cleanupResources = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (sourceRef.current) {
      try {
        sourceRef.current.disconnect();
      } catch {
        // Ignore disconnect errors on torn-down nodes
      }
      sourceRef.current = null;
    }
    if (analyserRef.current) {
      try {
        analyserRef.current.disconnect();
      } catch {
        // Ignore
      }
      analyserRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (audioContextRef.current) {
      const ctx = audioContextRef.current;
      audioContextRef.current = null;
      if (ctx.state !== 'closed') {
        void ctx.close();
      }
    }
    bufferRef.current = null;
    smootherRef.current.reset();
  }, []);

  const stop = useCallback(() => {
    cleanupResources();
    statusRef.current = 'idle';
    setStatus('idle');
    setSample(null);
    setRmsLevel(0);
  }, [cleanupResources]);

  const resetSmoother = useCallback(() => {
    smootherRef.current.reset();
    setSample(null);
  }, []);

  const start = useCallback(async () => {
    if (statusRef.current === 'listening' || statusRef.current === 'starting') {
      return;
    }

    if (typeof window !== 'undefined' && !window.isSecureContext) {
      statusRef.current = 'error';
      setStatus('error');
      setErrorMessage(
        'Microphone access requires HTTPS (or localhost). You can still tap any string peg to hear reference tones.'
      );
      return;
    }

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      statusRef.current = 'error';
      setStatus('error');
      setErrorMessage(
        'Your browser does not support microphone capture. Try Safari on iOS, Chrome on Android, or a modern desktop browser.'
      );
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;

    if (!AudioCtx) {
      statusRef.current = 'error';
      setStatus('error');
      setErrorMessage('Web Audio API is not supported in this browser.');
      return;
    }

    statusRef.current = 'starting';
    setStatus('starting');
    setErrorMessage(null);

    try {
      // Create and resume AudioContext synchronously inside user tap gesture for iOS Safari
      const ctx = new AudioCtx();
      audioContextRef.current = ctx;
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });

      // If stopped while waiting for permission, clean up immediately
      if (statusRef.current !== 'starting') {
        stream.getTracks().forEach((t) => t.stop());
        if (ctx.state !== 'closed') {
          void ctx.close();
        }
        return;
      }

      streamRef.current = stream;

      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 4096;
      analyser.smoothingTimeConstant = 0;

      source.connect(analyser);
      sourceRef.current = source;
      analyserRef.current = analyser;
      bufferRef.current = new Float32Array(analyser.fftSize);
      smootherRef.current.reset();

      statusRef.current = 'listening';
      setStatus('listening');

      const tick = (timestamp: number) => {
        if (
          statusRef.current !== 'listening' ||
          !analyserRef.current ||
          !bufferRef.current ||
          !audioContextRef.current
        ) {
          return;
        }

        const buf = bufferRef.current;
        analyserRef.current.getFloatTimeDomainData(buf);
        const rms = computeRms(buf);
        setRmsLevel(Math.min(1, rms * 6));

        const { minFreq: minF, maxFreq: maxF } = rangeRef.current;
        const detected = detectPitchYin(buf, audioContextRef.current.sampleRate, {
          minFreq: minF,
          maxFreq: maxF,
          threshold: 0.15,
          rmsThreshold: 0.012,
        });

        const smoothed = smootherRef.current.update(
          detected ? detected.frequency : null,
          timestamp
        );

        if (smoothed !== null) {
          setSample({
            frequency: smoothed,
            probability: detected ? detected.probability : 0.8,
            rms,
            timestamp,
          });
        } else {
          setSample(null);
        }

        rafRef.current = requestAnimationFrame(tick);
      };

      rafRef.current = requestAnimationFrame(tick);
    } catch (err) {
      cleanupResources();
      statusRef.current = 'error';
      setStatus('error');
      setErrorMessage(describeMicError(err));
    }
  }, [cleanupResources]);

  const toggle = useCallback(() => {
    if (statusRef.current === 'listening' || statusRef.current === 'starting') {
      stop();
    } else {
      void start();
    }
  }, [start, stop]);

  // Stop mic cleanly when app moves to background on mobile or unmounts
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden && statusRef.current === 'listening') {
        stop();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      cleanupResources();
    };
  }, [cleanupResources, stop]);

  return {
    status,
    errorMessage,
    sample,
    rmsLevel,
    start,
    stop,
    toggle,
    resetSmoother,
  };
}
