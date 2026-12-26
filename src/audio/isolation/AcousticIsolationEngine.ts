import type { IsolationSettings, IsolationTelemetry } from '../../types/studio';
import { createBrownNoiseBuffer } from '../ambient/noiseBuffers';
import { audioEngine } from '../AudioEngine';

type TelemetryListener = (telemetry: IsolationTelemetry) => void;

/**
 * Adaptive Acoustic Masking (Smart Isolation).
 *
 * HARD SAFETY GUARANTEE — ZERO FEEDBACK LOOP:
 *   MediaStreamAudioSourceNode connects EXCLUSIVELY to a private silent AnalyserNode
 *   for RMS dB measurement. It is NEVER connected to AudioContext.destination or any
 *   audible output node. All mic tracks are immediately stopped via track.stop() when
 *   toggled OFF, switched to Manual, or disposed.
 */
export class AcousticIsolationEngine {
  private ctx: AudioContext | null = null;
  private maskingSrc: AudioBufferSourceNode | null = null;
  private maskingGain: GainNode | null = null;

  private micStream: MediaStream | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;
  private micAnalyser: AnalyserNode | null = null;
  private pollTimer: number | null = null;

  private settings: IsolationSettings = {
    mode: 'off',
    sensitivity: 0.55,
    maxCeiling: 0.65,
    manualLevel: 0.35,
  };

  private telemetry: IsolationTelemetry = {
    mode: 'off',
    ambientDb: -70,
    maskingLevel: 0,
    micActive: false,
    error: null,
  };

  private listeners = new Set<TelemetryListener>();

  subscribe(cb: TelemetryListener): () => void {
    this.listeners.add(cb);
    cb(this.telemetry);
    return () => {
      this.listeners.delete(cb);
    };
  }

  private emit(patch: Partial<IsolationTelemetry>): void {
    this.telemetry = { ...this.telemetry, ...patch };
    for (const cb of this.listeners) cb(this.telemetry);
  }

  private destination: AudioNode | null = null;

  attach(ctx: AudioContext, destination: AudioNode): void {
    this.ctx = ctx;
    this.destination = destination;
    if (this.settings.mode !== 'off') {
      this.ensureMaskingBed();
    }
    this.applyCurrentMode();
  }

  private ensureMaskingBed(): void {
    if (this.maskingGain || !this.ctx || !this.destination) return;
    const buffer = createBrownNoiseBuffer(this.ctx, 4);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    lp.Q.value = 0.6;

    const gain = this.ctx.createGain();
    gain.gain.value = 0;

    src.connect(lp).connect(gain).connect(this.destination);
    src.start();

    this.maskingSrc = src;
    this.maskingGain = gain;
  }

  async applySettings(next: IsolationSettings): Promise<void> {
    const prevMode = this.settings.mode;
    this.settings = next;

    if (next.mode !== 'off') {
      this.ensureMaskingBed();
    }

    if (next.mode !== 'adaptive' && prevMode === 'adaptive') {
      this.stopMicMonitoring();
    }

    if (next.mode === 'adaptive' && !this.micStream) {
      await audioEngine.resumeContext();
      await this.startMicMonitoring();
    }

    this.applyCurrentMode();
  }

  private applyCurrentMode(): void {
    const { mode, manualLevel, maxCeiling } = this.settings;
    if (mode === 'off') {
      this.setMaskingOutput(0);
      audioEngine.setAdaptiveMusicComp(1.0);
      this.emit({ mode: 'off', maskingLevel: 0, micActive: false, error: null });
      return;
    }

    if (mode === 'manual') {
      const target = Math.min(maxCeiling, Math.max(0, manualLevel));
      this.setMaskingOutput(target);
      audioEngine.setAdaptiveMusicComp(1.0 + target * 0.14);
      this.emit({ mode: 'manual', maskingLevel: target, micActive: false });
      return;
    }

    this.emit({ mode: 'adaptive' });
  }

  private setMaskingOutput(level: number): void {
    if (!this.ctx || !this.maskingGain) return;
    const clamped = Math.max(0, Math.min(1, level));
    this.maskingGain.gain.setTargetAtTime(clamped * 0.85, this.ctx.currentTime, 0.25);
  }

  private async startMicMonitoring(): Promise<void> {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.emit({
        micActive: false,
        error: 'Microphone API unavailable. Switch to Manual Masking mode.',
      });
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });

      // Ensure live AudioContext exists
      audioEngine.ensureGraph();
      const ctx = audioEngine.getAudioContext();
      if (!ctx) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      const micSource = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.8;

      // HARD SAFETY: Connect ONLY to silent analyser — NEVER to destination!
      micSource.connect(analyser);

      this.micStream = stream;
      this.micSource = micSource;
      this.micAnalyser = analyser;
      this.emit({ micActive: true, error: null });

      const sampleBuffer = new Float32Array(analyser.fftSize);
      this.pollTimer = window.setInterval(() => {
        if (!this.micAnalyser || this.settings.mode !== 'adaptive') return;
        this.micAnalyser.getFloatTimeDomainData(sampleBuffer);

        let sumSq = 0;
        for (let i = 0; i < sampleBuffer.length; i++) {
          sumSq += sampleBuffer[i] * sampleBuffer[i];
        }
        const rms = Math.sqrt(sumSq / sampleBuffer.length);
        const db = rms > 1e-5 ? Math.max(-80, Math.min(0, 20 * Math.log10(rms))) : -80;

        // Higher sensitivity lowers threshold so masking reacts earlier
        const thresholdDb = -20 - this.settings.sensitivity * 38;
        const normalized = Math.max(0, Math.min(1, (db - thresholdDb) / 26));
        const targetMask = normalized * this.settings.maxCeiling;

        this.setMaskingOutput(targetMask);
        audioEngine.setAdaptiveMusicComp(1.0 + normalized * 0.2);

        this.emit({
          ambientDb: Math.round(db),
          maskingLevel: targetMask,
          micActive: true,
        });
      }, 120);
    } catch {
      this.stopMicMonitoring();
      this.emit({
        micActive: false,
        error: 'Microphone access denied. You can use Manual Masking instead.',
      });
    }
  }

  stopMicMonitoring(): void {
    if (this.pollTimer !== null) {
      window.clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    try {
      this.micSource?.disconnect();
    } catch {
      // Safe no-op
    }
    this.micSource = null;
    this.micAnalyser = null;

    if (this.micStream) {
      for (const track of this.micStream.getTracks()) {
        track.stop();
      }
      this.micStream = null;
    }
    this.emit({ micActive: false, ambientDb: -70 });
  }

  dispose(): void {
    this.stopMicMonitoring();
    try {
      this.maskingSrc?.stop();
      this.maskingSrc?.disconnect();
      this.maskingGain?.disconnect();
    } catch {
      // Safe no-op
    }
    this.maskingSrc = null;
    this.maskingGain = null;
    this.ctx = null;
    this.listeners.clear();
  }
}

export const isolationEngine = new AcousticIsolationEngine();
