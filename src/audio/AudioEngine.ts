import { DSPInsertBus } from './DSPInsertBus';
import { objectUrlManager } from '../utils/objectUrlManager';
import type { ABLoopState, PlayerSnapshot } from '../types/player';
import type { RepeatMode } from '../types/library';

type SnapshotListener = (snapshot: PlayerSnapshot) => void;
type TimeListener = (currentTime: number) => void;
type TrackEndedListener = () => void;
type TrackErrorListener = (trackId: string, reason: string) => void;
type GraphReadyListener = (ctx: AudioContext, bus: DSPInsertBus, ambientDest: GainNode) => void;

interface AudioDeck {
  id: 'A' | 'B';
  el: HTMLAudioElement;
  source: MediaElementAudioSourceNode | null;
  fadeGain: GainNode | null;
  trackId: string | null;
  urlScope: string;
  fadeOutTimer: number | null;
}

const PLAY_PAUSE_FADE_SEC = 0.12;

/**
 * Dual-Deck, memory-safe Web Audio playback engine with smooth play/pause fades,
 * true simultaneous crossfade, gapless deck swapping, and native URL streaming.
 *
 * Audio Graph:
 *   deckA (HTMLAudioElement) -> sourceA -> fadeGainA ┐
 *                                                    ├-> musicBus (Adaptive Comp)
 *   deckB (HTMLAudioElement) -> sourceB -> fadeGainB ┘
 *     -> DSPInsertBus (VocalReducer -> PitchShifter -> EQ -> Widener -> 8D -> Reverb -> Loudness)
 *     -> MasterLimiter (DynamicsCompressorNode)
 *     -> MasterGainNode (Volume / Mute / Sleep Fade)  <-- AmbientBus connects here (bypassing Music FX)
 *     -> AnalyserNode (60fps Visualizer)
 *     -> AudioContext.destination
 */
export class AudioEngine {
  private deckA: AudioDeck;
  private deckB: AudioDeck;
  private activeDeck: AudioDeck;

  private context: AudioContext | null = null;
  private musicBus: GainNode | null = null;
  private dspBus: DSPInsertBus | null = null;
  private masterLimiter: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private analyserRefCount = 0;
  private processingActive = false;
  private rafId: number | null = null;
  private lastEmitTime = 0;
  private currentTimeValue = 0;
  private visibilityListener: (() => void) | null = null;

  private crossfadeSec = 0;
  private adaptiveCompLinear = 1.0;
  private sleepFadeFactor = 1.0;
  private pauseFadeToken = 0;

  private listeners = new Set<SnapshotListener>();
  private timeListeners = new Set<TimeListener>();
  private onEndedListeners = new Set<TrackEndedListener>();
  private onTrackErrorListeners = new Set<TrackErrorListener>();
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
    this.deckA = this.createDeck('A', 'activeAudioA');
    this.deckB = this.createDeck('B', 'activeAudioB');
    this.activeDeck = this.deckA;

    if (typeof document !== 'undefined') {
      this.visibilityListener = () => {
        if (document.visibilityState === 'hidden') {
          this.stopFrameLoop();
        } else if (!this.activeDeck.el.paused) {
          this.emitTime(this.activeDeck.el.currentTime);
          this.startFrameLoop();
        }
      };
      document.addEventListener('visibilitychange', this.visibilityListener);
    }
  }

  private createDeck(id: 'A' | 'B', urlScope: string): AudioDeck {
    const el = new Audio();
    el.preload = 'metadata';
    el.crossOrigin = 'anonymous';
    el.preservesPitch = true;

    const deck: AudioDeck = {
      id,
      el,
      source: null,
      fadeGain: null,
      trackId: null,
      urlScope,
      fadeOutTimer: null,
    };

    this.bindDeckEvents(deck);
    return deck;
  }

  private get inactiveDeck(): AudioDeck {
    return this.activeDeck === this.deckA ? this.deckB : this.deckA;
  }

  private clearDeckTimer(deck: AudioDeck): void {
    if (deck.fadeOutTimer !== null) {
      window.clearTimeout(deck.fadeOutTimer);
      deck.fadeOutTimer = null;
    }
  }

  /** Lazily initialize AudioContext on first user gesture to comply with autoplay rules. */
  ensureGraph(): void {
    if (this.context) return;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    let ctx: AudioContext;
    try {
      ctx = new AudioCtx({ latencyHint: 'playback' });
    } catch {
      ctx = new AudioCtx();
    }
    const musicBus = ctx.createGain();
    const bus = new DSPInsertBus(ctx);
    const limiter = ctx.createDynamicsCompressor();
    const gain = ctx.createGain();
    const analyser = ctx.createAnalyser();

    musicBus.gain.value = this.adaptiveCompLinear;

    // Gentle peak limiter prevents clipping when stacking Bass Boost + EQ + Reverb + Ambient
    limiter.threshold.value = -2.0;
    limiter.knee.value = 6;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.15;

    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.78;
    gain.gain.value = this.computeMasterGain();

    // Wire both decks into shared musicBus
    for (const deck of [this.deckA, this.deckB]) {
      const source = ctx.createMediaElementSource(deck.el);
      const fadeGain = ctx.createGain();
      fadeGain.gain.value = deck === this.activeDeck ? 1 : 0;
      source.connect(fadeGain);
      fadeGain.connect(musicBus);
      deck.source = source;
      deck.fadeGain = fadeGain;
    }

    // Internal wet chain stays pre-wired between DSPInsertBus -> limiter -> masterGain
    bus.output.connect(limiter);
    limiter.connect(gain);

    // Master output always goes straight to destination (analyser is a lazy PARALLEL tap!)
    gain.connect(ctx.destination);

    // Default DRY path bypasses DSPInsertBus and masterLimiter for minimal mobile CPU/buffer pressure
    if (this.processingActive) {
      musicBus.connect(bus.input);
    } else {
      musicBus.connect(gain);
    }

    // Attach parallel analyser tap only if a visible VisualizerCanvas already acquired it
    if (this.analyserRefCount > 0) {
      gain.connect(analyser);
    }

    this.context = ctx;
    this.musicBus = musicBus;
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
      const fallbackVol = Math.max(0, Math.min(1, this.state.volume * this.sleepFadeFactor));
      this.deckA.el.muted = this.state.muted;
      this.deckB.el.muted = this.state.muted;
      this.deckA.el.volume = fallbackVol;
      this.deckB.el.volume = fallbackVol;
    }
  }

  private bindDeckEvents(deck: AudioDeck): void {
    deck.el.addEventListener('loadedmetadata', () => {
      if (deck !== this.activeDeck) return;
      const duration = Number.isFinite(deck.el.duration) ? deck.el.duration : 0;
      this.patchState({ duration, isLoading: false, error: null });
    });

    deck.el.addEventListener('timeupdate', () => {
      if (deck !== this.activeDeck) return;
      if (this.state.abLoop.enabled) {
        this.checkABLoop();
      }
      // When visible and playing, rAF drives the single throttled ~250ms emitter.
      // When hidden or paused, native timeupdate drives background updates cleanly.
      if (typeof document !== 'undefined' && document.hidden) {
        this.emitTime(deck.el.currentTime);
      } else if (deck.el.paused || this.rafId === null) {
        this.emitTime(deck.el.currentTime);
      }
    });

    deck.el.addEventListener('play', () => {
      if (deck !== this.activeDeck) return;
      this.patchState({ isPlaying: true, isLoading: false, error: null });
      this.startFrameLoop();
    });

    deck.el.addEventListener('pause', () => {
      if (deck !== this.activeDeck) return;
      this.patchState({ isPlaying: false });
      this.stopFrameLoop();
    });

    deck.el.addEventListener('ended', () => {
      if (deck !== this.activeDeck) return;
      this.stopFrameLoop();
      if (this.state.repeatMode === 'one') {
        deck.el.currentTime = 0;
        void this.play();
        return;
      }
      this.patchState({ isPlaying: false });
      for (const cb of this.onEndedListeners) {
        cb();
      }
    });

    deck.el.addEventListener('error', () => {
      if (deck !== this.activeDeck) return;
      // Ignore error fired when clearing src
      if (!deck.el.getAttribute('src')) return;
      this.stopFrameLoop();
      const reason = 'Unable to decode or play this audio file.';
      const failedTrackId = deck.trackId ?? this.state.currentTrackId;
      this.patchState({
        isPlaying: false,
        isLoading: false,
        error: reason,
      });
      if (failedTrackId) {
        for (const cb of this.onTrackErrorListeners) {
          cb(failedTrackId, reason);
        }
      }
    });
  }

  private checkABLoop(): void {
    const { pointA, pointB, enabled } = this.state.abLoop;
    if (!enabled || pointA === null || pointB === null || pointB <= pointA) return;
    if (this.activeDeck.el.currentTime >= pointB) {
      this.activeDeck.el.currentTime = pointA;
    }
  }

  private startFrameLoop(): void {
    if (this.rafId !== null) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    const tick = (now: number) => {
      if (this.activeDeck.el.paused || (typeof document !== 'undefined' && document.hidden)) {
        this.rafId = null;
        return;
      }
      if (this.state.abLoop.enabled) {
        this.checkABLoop();
      }
      if (now - this.lastEmitTime >= 250) {
        this.lastEmitTime = now;
        this.emitTime(this.activeDeck.el.currentTime);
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

  private emitTime(time: number): void {
    const safeTime = Number.isFinite(time) && time >= 0 ? time : 0;
    this.currentTimeValue = safeTime;
    this.state = { ...this.state, currentTime: safeTime };
    for (const listener of this.timeListeners) {
      listener(safeTime);
    }
  }

  getCurrentTime = (): number => {
    return this.currentTimeValue;
  };

  subscribeTime = (listener: TimeListener): (() => void) => {
    this.timeListeners.add(listener);
    return () => {
      this.timeListeners.delete(listener);
    };
  };

  /**
   * Toggle between pure DRY path (musicBus -> masterGain -> destination) and
   * WET processing path (musicBus -> DSPInsertBus -> masterLimiter -> masterGain).
   * Always connects the target destination BEFORE targeted disconnect(oldNode)
   * so audio never drops or clicks.
   */
  setProcessingActive(active: boolean): void {
    if (this.processingActive === active) return;
    this.processingActive = active;

    if (!this.musicBus || !this.dspBus || !this.masterGain) return;
    if (active) {
      try { this.musicBus.connect(this.dspBus.input); } catch { /* already connected */ }
      try { this.musicBus.disconnect(this.masterGain); } catch { /* not connected */ }
    } else {
      try { this.musicBus.connect(this.masterGain); } catch { /* already connected */ }
      try { this.musicBus.disconnect(this.dspBus.input); } catch { /* not connected */ }
    }
  }

  /** Ref-counted parallel AnalyserNode tap (masterGain -> analyser, never in series). */
  acquireAnalyser(): AnalyserNode | null {
    this.analyserRefCount++;
    if (this.analyserRefCount === 1 && this.masterGain && this.analyser) {
      try { this.masterGain.connect(this.analyser); } catch { /* already connected */ }
    }
    return this.analyser;
  }

  releaseAnalyser(): void {
    if (this.analyserRefCount <= 0) return;
    this.analyserRefCount--;
    if (this.analyserRefCount === 0 && this.masterGain && this.analyser) {
      try { this.masterGain.disconnect(this.analyser); } catch { /* not connected */ }
    }
  }

  private patchState(partial: Partial<PlayerSnapshot>): void {
    if (partial.currentTime !== undefined) {
      this.currentTimeValue = partial.currentTime;
    }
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

  onTrackError(listener: TrackErrorListener): () => void {
    this.onTrackErrorListeners.add(listener);
    return () => {
      this.onTrackErrorListeners.delete(listener);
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

  /**
   * Preload the next track onto the inactive deck for gapless or instant crossfade swaps.
   */
  preloadNext(urlOrBlob: string | Blob, trackId: string): void {
    if (!trackId || this.activeDeck.trackId === trackId) return;
    const deck = this.inactiveDeck;
    if (deck.trackId === trackId && deck.el.getAttribute('src')) return;

    this.clearDeckTimer(deck);
    deck.el.pause();
    deck.trackId = trackId;
    deck.el.preload = 'auto';

    if (typeof urlOrBlob === 'string') {
      objectUrlManager.revokeSingle(deck.urlScope);
      deck.el.src = urlOrBlob;
    } else {
      const url = objectUrlManager.setSingle(deck.urlScope, urlOrBlob);
      deck.el.src = url;
    }

    deck.el.playbackRate = this.state.playbackRate;
    deck.el.load();

    if (deck.fadeGain && this.context) {
      deck.fadeGain.gain.cancelScheduledValues(this.context.currentTime);
      deck.fadeGain.gain.setValueAtTime(0, this.context.currentTime);
    }
  }

  /**
   * Load and optionally play a track from a direct URL (e.g. Capacitor.convertFileSrc on Android)
   * without copying file bytes into IndexedDB.
   */
  async loadTrackUrl(
    trackId: string,
    url: string,
    autoplay = true,
    fallbackDuration = 0
  ): Promise<void> {
    await this.loadInternal(trackId, url, false, autoplay, fallbackDuration);
  }

  /**
   * Load and optionally play a track from a Blob (web IndexedDB fallback).
   */
  async loadTrack(
    trackId: string,
    blob: Blob,
    autoplay = true,
    fallbackDuration = 0
  ): Promise<void> {
    await this.loadInternal(trackId, blob, true, autoplay, fallbackDuration);
  }

  private async loadInternal(
    trackId: string,
    source: string | Blob,
    isBlob: boolean,
    autoplay: boolean,
    fallbackDuration: number
  ): Promise<void> {
    this.ensureGraph();
    this.pauseFadeToken++;

    const outgoing = this.activeDeck;
    const incoming = this.inactiveDeck;
    const wasPlaying = !outgoing.el.paused && Boolean(outgoing.el.getAttribute('src'));
    const preloadedHit = incoming.trackId === trackId && Boolean(incoming.el.getAttribute('src'));
    const useCrossfade =
      autoplay && this.crossfadeSec > 0 && wasPlaying && outgoing.trackId !== trackId;

    if (useCrossfade) {
      // Swap decks for true simultaneous crossfade
      this.clearDeckTimer(outgoing);
      this.clearDeckTimer(incoming);

      const fadeDur = Math.max(0.15, Math.min(8.0, this.crossfadeSec));
      const now = this.context?.currentTime ?? 0;

      // Fade OUT outgoing deck simultaneously
      if (outgoing.fadeGain && this.context) {
        const g = outgoing.fadeGain.gain;
        g.cancelScheduledValues(now);
        g.setValueAtTime(Math.max(0.001, g.value), now);
        g.linearRampToValueAtTime(0, now + fadeDur);
      }

      outgoing.fadeOutTimer = window.setTimeout(() => {
        outgoing.el.pause();
        outgoing.fadeOutTimer = null;
      }, Math.ceil(fadeDur * 1000) + 40);

      // Prepare incoming deck
      this.activeDeck = incoming;
      if (!preloadedHit) {
        incoming.trackId = trackId;
        if (isBlob) {
          incoming.el.src = objectUrlManager.setSingle(incoming.urlScope, source as Blob);
        } else {
          objectUrlManager.revokeSingle(incoming.urlScope);
          incoming.el.src = source as string;
        }
        incoming.el.load();
      } else if (!isBlob) {
        // Keep preloaded URL ready; ensure playback starts cleanly from 0
        incoming.el.currentTime = 0;
      } else {
        incoming.el.currentTime = 0;
      }

      incoming.el.playbackRate = this.state.playbackRate;
      const duration =
        preloadedHit && Number.isFinite(incoming.el.duration) && incoming.el.duration > 0
          ? incoming.el.duration
          : fallbackDuration;

      this.patchState({
        currentTrackId: trackId,
        isLoading: !preloadedHit,
        currentTime: 0,
        duration,
        error: null,
        abLoop: { pointA: null, pointB: null, enabled: false },
      });

      if (incoming.fadeGain && this.context) {
        const g = incoming.fadeGain.gain;
        g.cancelScheduledValues(now);
        g.setValueAtTime(0.001, now);
        g.linearRampToValueAtTime(1.0, now + fadeDur);
      }

      await this.resumeContext();
      try {
        await incoming.el.play();
      } catch (err) {
        this.handlePlayError(trackId, err);
      }
      return;
    }

    // Gapless preload hit when crossfade is disabled
    if (preloadedHit && outgoing.trackId !== trackId) {
      this.clearDeckTimer(outgoing);
      this.clearDeckTimer(incoming);

      if (outgoing.fadeGain && this.context && wasPlaying) {
        const now = this.context.currentTime;
        outgoing.fadeGain.gain.cancelScheduledValues(now);
        outgoing.fadeGain.gain.setTargetAtTime(0, now, 0.01);
        outgoing.fadeOutTimer = window.setTimeout(() => {
          outgoing.el.pause();
          outgoing.fadeOutTimer = null;
        }, 35);
      } else {
        outgoing.el.pause();
      }

      this.activeDeck = incoming;
      incoming.el.currentTime = 0;
      incoming.el.playbackRate = this.state.playbackRate;
      const duration =
        Number.isFinite(incoming.el.duration) && incoming.el.duration > 0
          ? incoming.el.duration
          : fallbackDuration;

      this.patchState({
        currentTrackId: trackId,
        isLoading: false,
        currentTime: 0,
        duration,
        error: null,
        abLoop: { pointA: null, pointB: null, enabled: false },
      });

      if (autoplay) {
        if (incoming.fadeGain && this.context) {
          const now = this.context.currentTime;
          incoming.fadeGain.gain.cancelScheduledValues(now);
          incoming.fadeGain.gain.setValueAtTime(0.001, now);
          incoming.fadeGain.gain.linearRampToValueAtTime(1.0, now + 0.04);
        }
        await this.resumeContext();
        try {
          await incoming.el.play();
        } catch (err) {
          this.handlePlayError(trackId, err);
        }
      }
      return;
    }

    // Standard single-deck load
    this.clearDeckTimer(outgoing);
    outgoing.el.pause();
    this.stopFrameLoop();

    outgoing.trackId = trackId;
    if (isBlob) {
      outgoing.el.src = objectUrlManager.setSingle(outgoing.urlScope, source as Blob);
    } else {
      objectUrlManager.revokeSingle(outgoing.urlScope);
      outgoing.el.src = source as string;
    }
    outgoing.el.playbackRate = this.state.playbackRate;
    outgoing.el.load();

    this.patchState({
      currentTrackId: trackId,
      isLoading: true,
      currentTime: 0,
      duration: fallbackDuration,
      error: null,
      abLoop: { pointA: null, pointB: null, enabled: false },
    });

    if (autoplay) {
      await this.play();
    } else {
      this.patchState({ isLoading: false });
    }
  }

  private handlePlayError(trackId: string, _err: unknown): void {
    this.patchState({ isPlaying: false, isLoading: false });
    // Only emit track error when element itself reports an error (autoplay blocks shouldn't skip)
    if (this.activeDeck.el.error && trackId) {
      const reason = 'Unable to decode or play this audio file.';
      this.patchState({ error: reason });
      for (const cb of this.onTrackErrorListeners) {
        cb(trackId, reason);
      }
    }
  }

  clearTrack(): void {
    this.pauseFadeToken++;
    this.stopFrameLoop();
    for (const deck of [this.deckA, this.deckB]) {
      this.clearDeckTimer(deck);
      deck.el.pause();
      deck.el.removeAttribute('src');
      deck.el.load();
      deck.trackId = null;
      objectUrlManager.revokeSingle(deck.urlScope);
    }
    this.patchState({
      currentTrackId: null,
      isPlaying: false,
      isLoading: false,
      currentTime: 0,
      duration: 0,
      abLoop: { pointA: null, pointB: null, enabled: false },
      error: null,
    });
    this.emitTime(0);
  }

  async play(): Promise<void> {
    this.pauseFadeToken++;
    await this.resumeContext();
    const deck = this.activeDeck;
    this.clearDeckTimer(deck);

    if (deck.fadeGain && this.context) {
      const now = this.context.currentTime;
      deck.fadeGain.gain.cancelScheduledValues(now);
      deck.fadeGain.gain.setValueAtTime(0.001, now);
      deck.fadeGain.gain.linearRampToValueAtTime(1.0, now + PLAY_PAUSE_FADE_SEC);
    }

    try {
      await deck.el.play();
    } catch (err) {
      this.handlePlayError(deck.trackId ?? this.state.currentTrackId ?? '', err);
    }
  }

  pause(): void {
    const deck = this.activeDeck;
    if (deck.el.paused) return;

    const token = ++this.pauseFadeToken;
    if (deck.fadeGain && this.context) {
      const now = this.context.currentTime;
      const g = deck.fadeGain.gain;
      g.cancelScheduledValues(now);
      g.setValueAtTime(Math.max(0.001, g.value), now);
      g.linearRampToValueAtTime(0.001, now + PLAY_PAUSE_FADE_SEC);

      this.clearDeckTimer(deck);
      deck.fadeOutTimer = window.setTimeout(() => {
        deck.fadeOutTimer = null;
        if (this.pauseFadeToken === token && deck === this.activeDeck) {
          deck.el.pause();
        }
      }, Math.ceil(PLAY_PAUSE_FADE_SEC * 1000) + 10);
    } else {
      deck.el.pause();
    }
  }

  async togglePlay(): Promise<void> {
    if (!this.state.currentTrackId) return;
    if (this.activeDeck.el.paused) {
      await this.play();
    } else {
      this.pause();
    }
  }

  seek(seconds: number): void {
    if (!this.state.currentTrackId) return;
    const duration = this.state.duration || this.activeDeck.el.duration || 0;
    const clamped = Math.max(0, Math.min(seconds, duration > 0 ? duration : seconds));
    this.activeDeck.el.currentTime = clamped;
    this.emitTime(clamped);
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
    this.deckA.el.playbackRate = clamped;
    this.deckB.el.playbackRate = clamped;
    this.patchState({ playbackRate: clamped });
  }

  setPreservesPitch(preserve: boolean): void {
    this.deckA.el.preservesPitch = preserve;
    this.deckB.el.preservesPitch = preserve;
  }

  setCrossfadeDuration(seconds: number): void {
    this.crossfadeSec = Math.max(0, Math.min(8, seconds));
  }

  setAdaptiveMusicComp(gainLinear: number): void {
    this.adaptiveCompLinear = Math.max(0.85, Math.min(1.45, gainLinear));
    if (this.musicBus && this.context) {
      this.musicBus.gain.setTargetAtTime(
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
    const pointA = time !== undefined ? time : this.activeDeck.el.currentTime;
    const prev = this.state.abLoop;
    const pointB = prev.pointB !== null && prev.pointB > pointA ? prev.pointB : null;
    const enabled = pointB !== null ? prev.enabled : false;
    this.patchState({ abLoop: { pointA, pointB, enabled } });
  }

  setPointB(time?: number): void {
    const pointB = time !== undefined ? time : this.activeDeck.el.currentTime;
    const prev = this.state.abLoop;
    if (prev.pointA === null || pointB <= prev.pointA + 0.05) return;
    const abLoop: ABLoopState = { pointA: prev.pointA, pointB, enabled: true };
    this.patchState({ abLoop });
  }

  toggleABLoop(): void {
    const prev = this.state.abLoop;
    if (prev.pointA === null || prev.pointB === null || prev.pointB <= prev.pointA) return;
    const nextEnabled = !prev.enabled;
    if (nextEnabled && this.activeDeck.el.currentTime >= prev.pointB) {
      this.activeDeck.el.currentTime = prev.pointA;
    }
    this.patchState({ abLoop: { ...prev, enabled: nextEnabled } });
  }

  clearABLoop(): void {
    this.patchState({ abLoop: { pointA: null, pointB: null, enabled: false } });
  }

  dispose(): void {
    if (this.visibilityListener && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.visibilityListener);
      this.visibilityListener = null;
    }
    this.clearTrack();
    this.dspBus?.dispose();
    for (const deck of [this.deckA, this.deckB]) {
      deck.source?.disconnect();
      deck.fadeGain?.disconnect();
      deck.source = null;
      deck.fadeGain = null;
    }
    this.musicBus?.disconnect();
    this.masterLimiter?.disconnect();
    this.masterGain?.disconnect();
    this.analyser?.disconnect();
    if (this.context) {
      void this.context.close();
      this.context = null;
    }
    this.listeners.clear();
    this.timeListeners.clear();
    this.onEndedListeners.clear();
    this.onTrackErrorListeners.clear();
    this.onGraphReadyListeners.clear();
  }
}

export const audioEngine = new AudioEngine();
