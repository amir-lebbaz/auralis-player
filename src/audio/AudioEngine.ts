import { DSPInsertBus } from './DSPInsertBus';
import { objectUrlManager } from '../utils/objectUrlManager';
import type { ABLoopState, PlayerSnapshot } from '../types/player';
import type { RepeatMode } from '../types/library';

type SnapshotListener = (snapshot: PlayerSnapshot) => void;
type TrackEndedListener = () => void;
type GraphReadyListener = (ctx: AudioContext, bus: DSPInsertBus, ambientDest: GainNode) => void;

const AUDIO_SCOPE = 'activeAudio';

/**
 * Modular, memory-safe Web Audio playback engine (Phase 1 + Phase 2 DSP/Ambient hooks).
 *
 * Audio Graph:
 *   HTMLAudioElement
 *     -> MediaElementAudioSourceNode
 *     -> MusicFadeGain (Crossfade + Adaptive Comp)
 *     -> DSPInsertBus (VocalReducer -> EQ -> Widener -> 8D -> Reverb)
 *     -> MasterLimiter (DynamicsCompressorNode)
 *     -> MasterGainNode (Volume / Mute / Sleep Fade)  <-- AmbientBus connects here (bypassing Music FX)
 *     -> AnalyserNode (60fps Visualizer)
 *     -> AudioContext.destination
 */
export class AudioEngine {
  private audioEl: HTMLAudioElement;
  private context: AudioContext | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private musicFadeGain: GainNode | null = null;
  private dspBus: DSPInsertBus | null = null;
  private masterLimiter: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private rafId: number | null = null;
  private lastEmitTime = 0;

  private crossfadeSec = 0;
  private adaptiveCompLinear = 1.0;
  private sleepFadeFactor = 1.0;

  private listeners = new Set<SnapshotListener>();
  private onEndedListeners = new Set<TrackEndedListener>();
  private onGraphReadyListeners = new Set<GraphReadyListener>();

  private state: PlayerSnapshot = {
    currentTrackId: null,
    isPlaying: false,
    isLoading: false,
    currentTime: 0,
    duration: 0,
    volume: 0.85,
    muted: false,
    playbackRate: 1.0,
    repeatMode: 'off',
    shuffle: false,
    abLoop: { pointA: null, pointB: null, enabled: false },
    error: null,
  };

  constructor() {
    this.audioEl = new Audio();
    this.audioEl.preload = 'metadata';
    this.audioEl.crossOrigin = 'anonymous';
    this.audioEl.preservesPitch = true;

    this.bindAudioEvents();
  }

  /** Lazily initialize AudioContext on first user gesture to comply with autoplay rules. */
  ensureGraph(): void {
    if (this.context) return;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const source = ctx.createMediaElementSource(this.audioEl);
    const fadeGain = ctx.createGain();
    const bus = new DSPInsertBus(ctx);
    const limiter = ctx.createDynamicsCompressor();
    const gain = ctx.createGain();
    const analyser = ctx.createAnalyser();

    fadeGain.gain.value = this.adaptiveCompLinear;

    // Gentle peak limiter prevents clipping when stacking Bass Boost + EQ + Reverb + Ambient
    limiter.threshold.value = -2.0;
    limiter.knee.value = 6;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.15;

    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.78;
    gain.gain.value = this.computeMasterGain();

    // Signal chain
    source.connect(fadeGain);
    fadeGain.connect(bus.input);
    bus.output.connect(limiter);
    limiter.connect(gain);
    gain.connect(analyser);
    analyser.connect(ctx.destination);

    this.context = ctx;
    this.sourceNode = source;
    this.musicFadeGain = fadeGain;
    this.dspBus = bus;
    this.masterLimiter = limiter;
    this.masterGain = gain;
    this.analyser = analyser;

    for (const cb of this.onGraphReadyListeners) {
      cb(ctx, bus, gain);
    }
  }

  private computeMasterGain(): number {
    if (this.state.muted) return 0;
    return Math.max(0, Math.min(1.5, this.state.volume * this.sleepFadeFactor));
  }

  private applyMasterGain(timeConstant = 0.015): void {
    if (this.masterGain && this.context) {
      this.masterGain.gain.setTargetAtTime(
        this.computeMasterGain(),
        this.context.currentTime,
        timeConstant
      );
    } else {
      this.audioEl.muted = this.state.muted;
      this.audioEl.volume = Math.max(0, Math.min(1, this.state.volume * this.sleepFadeFactor));
    }
  }

  private bindAudioEvents(): void {
    this.audioEl.addEventListener('loadedmetadata', () => {
      const duration = Number.isFinite(this.audioEl.duration) ? this.audioEl.duration : 0;
      this.patchState({ duration, isLoading: false, error: null });
    });

    this.audioEl.addEventListener('timeupdate', () => {
      this.checkABLoop();
      this.patchState({ currentTime: this.audioEl.currentTime });
    });

    this.audioEl.addEventListener('play', () => {
      this.patchState({ isPlaying: true, isLoading: false, error: null });
      this.startFrameLoop();
    });

    this.audioEl.addEventListener('pause', () => {
      this.patchState({ isPlaying: false });
      this.stopFrameLoop();
    });

    this.audioEl.addEventListener('ended', () => {
      this.stopFrameLoop();
      if (this.state.repeatMode === 'one') {
        this.audioEl.currentTime = 0;
        void this.play();
        return;
      }
      this.patchState({ isPlaying: false });
      for (const cb of this.onEndedListeners) {
        cb();
      }
    });

    this.audioEl.addEventListener('error', () => {
      this.stopFrameLoop();
      this.patchState({
        isPlaying: false,
        isLoading: false,
        error: 'Unable to decode or play this audio file.',
      });
    });
  }

  private checkABLoop(): void {
    const { pointA, pointB, enabled } = this.state.abLoop;
    if (!enabled || pointA === null || pointB === null || pointB <= pointA) return;
    if (this.audioEl.currentTime >= pointB) {
      this.audioEl.currentTime = pointA;
    }
  }

  private startFrameLoop(): void {
    if (this.rafId !== null) return;
    const tick = (now: number) => {
      if (this.audioEl.paused) {
        this.rafId = null;
        return;
      }
      this.checkABLoop();
      if (now - this.lastEmitTime >= 65) {
        this.lastEmitTime = now;
        this.patchState({ currentTime: this.audioEl.currentTime });
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private stopFrameLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private patchState(partial: Partial<PlayerSnapshot>): void {
    this.state = { ...this.state, ...partial };
    for (const listener of this.listeners) {
      listener(this.state);
    }
  }

  getSnapshot(): PlayerSnapshot {
    return this.state;
  }

  subscribe(listener: SnapshotListener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  onEnded(listener: TrackEndedListener): () => void {
    this.onEndedListeners.add(listener);
    return () => {
      this.onEndedListeners.delete(listener);
    };
  }

  onGraphReady(listener: GraphReadyListener): () => void {
    this.onGraphReadyListeners.add(listener);
    if (this.context && this.dspBus && this.masterGain) {
      listener(this.context, this.dspBus, this.masterGain);
    }
    return () => {
      this.onGraphReadyListeners.delete(listener);
    };
  }

  getAudioContext(): AudioContext | null {
    return this.context;
  }

  getDSPBus(): DSPInsertBus | null {
    this.ensureGraph();
    return this.dspBus;
  }

  getAmbientDestination(): GainNode | null {
    this.ensureGraph();
    return this.masterGain;
  }

  getAnalyserNode(): AnalyserNode | null {
    return this.analyser;
  }

  async resumeContext(): Promise<void> {
    this.ensureGraph();
    if (this.context && this.context.state === 'suspended') {
      try {
        await this.context.resume();
      } catch {
        // Ignore resume failure
      }
    }
  }

  async loadTrack(trackId: string, blob: Blob, autoplay = true, fallbackDuration = 0): Promise<void> {
    this.ensureGraph();

    const fadeSec = this.crossfadeSec;
    if (autoplay && fadeSec > 0 && !this.audioEl.paused && this.musicFadeGain && this.context) {
      const fadeOutMs = Math.min(450, Math.max(120, fadeSec * 90));
      this.musicFadeGain.gain.setTargetAtTime(0, this.context.currentTime, fadeOutMs / 3000);
      await new Promise((r) => window.setTimeout(r, fadeOutMs));
    }

    this.audioEl.pause();
    this.stopFrameLoop();

    const url = objectUrlManager.setSingle(AUDIO_SCOPE, blob);

    this.patchState({
      currentTrackId: trackId,
      isLoading: true,
      currentTime: 0,
      duration: fallbackDuration,
      error: null,
      abLoop: { pointA: null, pointB: null, enabled: false },
    });

    this.audioEl.src = url;
    this.audioEl.playbackRate = this.state.playbackRate;
    this.audioEl.load();

    if (autoplay) {
      if (fadeSec > 0 && this.musicFadeGain && this.context) {
        this.musicFadeGain.gain.setValueAtTime(0.001, this.context.currentTime);
        this.musicFadeGain.gain.linearRampToValueAtTime(
          this.adaptiveCompLinear,
          this.context.currentTime + Math.min(fadeSec, 4.0)
        );
      } else if (this.musicFadeGain && this.context) {
        this.musicFadeGain.gain.setTargetAtTime(
          this.adaptiveCompLinear,
          this.context.currentTime,
          0.02
        );
      }
      await this.play();
    } else {
      this.patchState({ isLoading: false });
    }
  }

  clearTrack(): void {
    this.audioEl.pause();
    this.stopFrameLoop();
    this.audioEl.removeAttribute('src');
    this.audioEl.load();
    objectUrlManager.revokeSingle(AUDIO_SCOPE);
    this.patchState({
      currentTrackId: null,
      isPlaying: false,
      isLoading: false,
      currentTime: 0,
      duration: 0,
      abLoop: { pointA: null, pointB: null, enabled: false },
      error: null,
    });
  }

  async play(): Promise<void> {
    await this.resumeContext();
    try {
      await this.audioEl.play();
    } catch {
      this.patchState({ isPlaying: false, isLoading: false });
    }
  }

  pause(): void {
    this.audioEl.pause();
  }

  async togglePlay(): Promise<void> {
    if (!this.state.currentTrackId) return;
    if (this.audioEl.paused) {
      await this.play();
    } else {
      this.pause();
    }
  }

  seek(seconds: number): void {
    if (!this.state.currentTrackId) return;
    const duration = this.state.duration || this.audioEl.duration || 0;
    const clamped = Math.max(0, Math.min(seconds, duration > 0 ? duration : seconds));
    this.audioEl.currentTime = clamped;
    this.patchState({ currentTime: clamped });
  }

  setVolume(volume: number): void {
    const clamped = Math.max(0, Math.min(1, volume));
    this.state = { ...this.state, volume: clamped, muted: clamped === 0 };
    this.applyMasterGain();
    this.patchState({});
  }

  toggleMute(): void {
    const nextMuted = !this.state.muted;
    this.state = { ...this.state, muted: nextMuted };
    this.applyMasterGain();
    this.patchState({});
  }

  setSleepFadeFactor(factor: number): void {
    this.sleepFadeFactor = Math.max(0, Math.min(1, factor));
    this.applyMasterGain(0.08);
  }

  setPlaybackRate(rate: number): void {
    const clamped = Math.max(0.5, Math.min(2.0, Number(rate.toFixed(2))));
    this.audioEl.playbackRate = clamped;
    this.patchState({ playbackRate: clamped });
  }

  setPreservesPitch(preserve: boolean): void {
    this.audioEl.preservesPitch = preserve;
  }

  setCrossfadeDuration(seconds: number): void {
    this.crossfadeSec = Math.max(0, Math.min(8, seconds));
  }

  setAdaptiveMusicComp(gainLinear: number): void {
    this.adaptiveCompLinear = Math.max(0.85, Math.min(1.45, gainLinear));
    if (this.musicFadeGain && this.context) {
      this.musicFadeGain.gain.setTargetAtTime(
        this.adaptiveCompLinear,
        this.context.currentTime,
        0.18
      );
    }
  }

  setRepeatMode(mode: RepeatMode): void {
    this.patchState({ repeatMode: mode });
  }

  setShuffle(shuffle: boolean): void {
    this.patchState({ shuffle });
  }

  setPointA(time?: number): void {
    const pointA = time !== undefined ? time : this.audioEl.currentTime;
    const prev = this.state.abLoop;
    const pointB = prev.pointB !== null && prev.pointB > pointA ? prev.pointB : null;
    const enabled = pointB !== null ? prev.enabled : false;
    this.patchState({ abLoop: { pointA, pointB, enabled } });
  }

  setPointB(time?: number): void {
    const pointB = time !== undefined ? time : this.audioEl.currentTime;
    const prev = this.state.abLoop;
    if (prev.pointA === null || pointB <= prev.pointA + 0.05) return;
    const abLoop: ABLoopState = { pointA: prev.pointA, pointB, enabled: true };
    this.patchState({ abLoop });
  }

  toggleABLoop(): void {
    const prev = this.state.abLoop;
    if (prev.pointA === null || prev.pointB === null || prev.pointB <= prev.pointA) return;
    const nextEnabled = !prev.enabled;
    if (nextEnabled && this.audioEl.currentTime >= prev.pointB) {
      this.audioEl.currentTime = prev.pointA;
    }
    this.patchState({ abLoop: { ...prev, enabled: nextEnabled } });
  }

  clearABLoop(): void {
    this.patchState({ abLoop: { pointA: null, pointB: null, enabled: false } });
  }

  dispose(): void {
    this.clearTrack();
    this.dspBus?.dispose();
    this.sourceNode?.disconnect();
    this.musicFadeGain?.disconnect();
    this.masterLimiter?.disconnect();
    this.masterGain?.disconnect();
    this.analyser?.disconnect();
    if (this.context) {
      void this.context.close();
      this.context = null;
    }
    this.listeners.clear();
    this.onEndedListeners.clear();
    this.onGraphReadyListeners.clear();
  }
}

export const audioEngine = new AudioEngine();
