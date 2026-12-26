import type { AmbientSettings } from '../../types/studio';
import {
  createBrownNoiseBuffer,
  createCafeBuffer,
  createFireplaceBuffer,
  createLibraryBuffer,
  createNightBuffer,
  createPinkNoiseBuffer,
  createTrainBuffer,
} from './noiseBuffers';

type LayerKey =
  | 'rain'
  | 'brownNoise'
  | 'pinkNoise'
  | 'fireplace'
  | 'wind'
  | 'cafe'
  | 'ocean'
  | 'train'
  | 'library'
  | 'night';

/**
 * 100% offline procedural Ambient Soundscape Mixer (10 layers).
 *
 * PERFORMANCE (Android WebView):
 * Every buffer, AudioBufferSourceNode, filter, and LFO is allocated LAZILY
 * only when the user raises that specific layer above 0 — ZERO startup freeze
 * and ZERO idle CPU overhead when Ambient Mixer is unused.
 */
export class AmbientEngine {
  private ctx: AudioContext | null = null;
  private busGain: GainNode | null = null;
  private layerGains: Partial<Record<LayerKey, GainNode>> = {};
  private buffers: Partial<Record<'pink' | 'brown' | 'fire' | 'cafe' | 'train' | 'library' | 'night', AudioBuffer>> = {};
  private sources: AudioBufferSourceNode[] = [];
  private lfos: OscillatorNode[] = [];
  private lastSettings: AmbientSettings | null = null;

  attach(ctx: AudioContext, destination: AudioNode): void {
    if (this.busGain) return;
    this.ctx = ctx;

    const busGain = ctx.createGain();
    busGain.gain.value = 0;
    busGain.connect(destination);
    this.busGain = busGain;

    if (this.lastSettings) {
      this.applySettings(this.lastSettings);
    }
  }

  private getOrCreateBuffer(
    kind: 'pink' | 'brown' | 'fire' | 'cafe' | 'train' | 'library' | 'night'
  ): AudioBuffer {
    const existing = this.buffers[kind];
    if (existing) return existing;
    const ctx = this.ctx!;
    let buf: AudioBuffer;
    switch (kind) {
      case 'pink':
        buf = createPinkNoiseBuffer(ctx, 4);
        break;
      case 'brown':
        buf = createBrownNoiseBuffer(ctx, 4);
        break;
      case 'fire':
        buf = createFireplaceBuffer(ctx, 4);
        break;
      case 'cafe':
        buf = createCafeBuffer(ctx, 4);
        break;
      case 'train':
        buf = createTrainBuffer(ctx, 4);
        break;
      case 'library':
        buf = createLibraryBuffer(ctx, 4);
        break;
      case 'night':
        buf = createNightBuffer(ctx, 4);
        break;
    }
    this.buffers[kind] = buf;
    return buf;
  }

  private ensureLayer(key: LayerKey): GainNode | null {
    if (!this.ctx || !this.busGain) return null;
    const existing = this.layerGains[key];
    if (existing) return existing;

    const ctx = this.ctx;
    const busGain = this.busGain;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(busGain);

    const spawnLoop = (buf: AudioBuffer): AudioBufferSourceNode => {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.start();
      this.sources.push(src);
      return src;
    };

    const spawnLfo = (freq: number): OscillatorNode => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      osc.start();
      this.lfos.push(osc);
      return osc;
    };

    switch (key) {
      case 'rain': {
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1650;
        bp.Q.value = 0.55;
        spawnLoop(this.getOrCreateBuffer('pink')).connect(bp).connect(gain);
        break;
      }
      case 'brownNoise': {
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 540;
        spawnLoop(this.getOrCreateBuffer('brown')).connect(lp).connect(gain);
        break;
      }
      case 'pinkNoise': {
        spawnLoop(this.getOrCreateBuffer('pink')).connect(gain);
        break;
      }
      case 'fireplace': {
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 140;
        spawnLoop(this.getOrCreateBuffer('fire')).connect(hp).connect(gain);
        break;
      }
      case 'wind': {
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 420;
        bp.Q.value = 1.4;
        const lfo = spawnLfo(0.11);
        const depth = ctx.createGain();
        depth.gain.value = 210;
        lfo.connect(depth).connect(bp.frequency);
        spawnLoop(this.getOrCreateBuffer('pink')).connect(bp).connect(gain);
        break;
      }
      case 'cafe': {
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 4200;
        spawnLoop(this.getOrCreateBuffer('cafe')).connect(lp).connect(gain);
        break;
      }
      case 'ocean': {
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 680;
        lp.Q.value = 0.6;
        const waveGain = ctx.createGain();
        waveGain.gain.value = 0.55;
        const lfoA = spawnLfo(0.07);
        const dA = ctx.createGain();
        dA.gain.value = 0.32;
        lfoA.connect(dA).connect(waveGain.gain);
        const lfoB = spawnLfo(0.11);
        const dB = ctx.createGain();
        dB.gain.value = 0.18;
        lfoB.connect(dB).connect(waveGain.gain);
        const fDepth = ctx.createGain();
        fDepth.gain.value = 340;
        lfoA.connect(fDepth).connect(lp.frequency);
        spawnLoop(this.getOrCreateBuffer('pink')).connect(lp).connect(waveGain).connect(gain);
        break;
      }
      case 'train': {
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 820;
        spawnLoop(this.getOrCreateBuffer('train')).connect(lp).connect(gain);
        break;
      }
      case 'library': {
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 3200;
        spawnLoop(this.getOrCreateBuffer('library')).connect(lp).connect(gain);
        break;
      }
      case 'night': {
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 5200;
        spawnLoop(this.getOrCreateBuffer('night')).connect(lp).connect(gain);
        break;
      }
    }

    this.layerGains[key] = gain;
    return gain;
  }

  applySettings(settings: AmbientSettings): void {
    this.lastSettings = settings;
    if (!this.ctx || !this.busGain) return;
    const now = this.ctx.currentTime;
    const master = settings.muted ? 0 : Math.max(0, Math.min(1, settings.masterVolume));
    this.busGain.gain.setTargetAtTime(master, now, 0.05);

    const map: Record<LayerKey, number> = {
      rain: settings.rain,
      brownNoise: settings.brownNoise,
      pinkNoise: settings.pinkNoise,
      fireplace: settings.fireplace,
      wind: settings.wind,
      cafe: settings.cafe ?? 0,
      ocean: settings.ocean ?? 0,
      train: settings.train ?? 0,
      library: settings.library ?? 0,
      night: settings.night ?? 0,
    };

    (Object.keys(map) as LayerKey[]).forEach((key) => {
      const level = Math.max(0, Math.min(1, map[key]));
      // Only allocate layer nodes lazily if level > 0.01 (or update already-created layer)
      const node = level > 0.01 ? this.ensureLayer(key) : this.layerGains[key];
      if (node) {
        node.gain.setTargetAtTime(level * 0.9, now, 0.06);
      }
    });
  }

  hasActiveLayers(settings: AmbientSettings): boolean {
    return (
      settings.rain > 0.01 ||
      settings.brownNoise > 0.01 ||
      settings.pinkNoise > 0.01 ||
      settings.fireplace > 0.01 ||
      settings.wind > 0.01 ||
      (settings.cafe ?? 0) > 0.01 ||
      (settings.ocean ?? 0) > 0.01 ||
      (settings.train ?? 0) > 0.01 ||
      (settings.library ?? 0) > 0.01 ||
      (settings.night ?? 0) > 0.01
    );
  }

  dispose(): void {
    for (const s of this.sources) {
      try {
        s.stop();
        s.disconnect();
      } catch {
        // Safe no-op
      }
    }
    this.sources = [];
    for (const lfo of this.lfos) {
      try {
        lfo.stop();
        lfo.disconnect();
      } catch {
        // Safe no-op
      }
    }
    this.lfos = [];
    try {
      this.busGain?.disconnect();
    } catch {
      // Safe no-op
    }
    this.ctx = null;
    this.busGain = null;
    this.layerGains = {};
    this.buffers = {};
  }
}

export const ambientEngine = new AmbientEngine();
