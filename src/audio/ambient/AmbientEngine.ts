import type { AmbientSettings } from '../../types/studio';
import {
  createBrownNoiseBuffer,
  createFireplaceBuffer,
  createPinkNoiseBuffer,
} from './noiseBuffers';

type LayerKey = 'rain' | 'brownNoise' | 'pinkNoise' | 'fireplace' | 'wind';

/**
 * 100% offline procedural Ambient Soundscape Mixer.
 * Routed directly into AudioEngine's MasterGain (bypassing DSPInsertBus)
 * so rain, wind, and noise textures stay natural even with 8D/Vocal Reducer ON.
 */
export class AmbientEngine {
  private ctx: AudioContext | null = null;
  private busGain: GainNode | null = null;
  private layerGains: Partial<Record<LayerKey, GainNode>> = {};
  private sources: AudioBufferSourceNode[] = [];
  private windLfo: OscillatorNode | null = null;
  private initialized = false;
  private lastSettings: AmbientSettings | null = null;

  attach(ctx: AudioContext, destination: AudioNode): void {
    if (this.initialized) return;
    this.initialized = true;
    this.ctx = ctx;

    const busGain = ctx.createGain();
    busGain.gain.value = 0;
    busGain.connect(destination);
    this.busGain = busGain;

    const pinkBuf = createPinkNoiseBuffer(ctx, 4);
    const brownBuf = createBrownNoiseBuffer(ctx, 4);
    const fireBuf = createFireplaceBuffer(ctx, 5);

    const spawnLoop = (buffer: AudioBuffer): AudioBufferSourceNode => {
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      src.start();
      this.sources.push(src);
      return src;
    };

    // 1. Rain: dual bandpass filtered pink noise for crisp droplet bed
    const rainSrc = spawnLoop(pinkBuf);
    const rainBP = ctx.createBiquadFilter();
    rainBP.type = 'bandpass';
    rainBP.frequency.value = 1650;
    rainBP.Q.value = 0.55;
    const rainGain = ctx.createGain();
    rainGain.gain.value = 0;
    rainSrc.connect(rainBP).connect(rainGain).connect(busGain);
    this.layerGains.rain = rainGain;

    // 2. Brown Noise: warm deep rumble
    const brownSrc = spawnLoop(brownBuf);
    const brownLP = ctx.createBiquadFilter();
    brownLP.type = 'lowpass';
    brownLP.frequency.value = 540;
    const brownGain = ctx.createGain();
    brownGain.gain.value = 0;
    brownSrc.connect(brownLP).connect(brownGain).connect(busGain);
    this.layerGains.brownNoise = brownGain;

    // 3. Pink Noise: balanced studio mask
    const pinkSrc = spawnLoop(pinkBuf);
    const pinkGain = ctx.createGain();
    pinkGain.gain.value = 0;
    pinkSrc.connect(pinkGain).connect(busGain);
    this.layerGains.pinkNoise = pinkGain;

    // 4. Fireplace Crackle: hearth warmth + pops
    const fireSrc = spawnLoop(fireBuf);
    const fireFilter = ctx.createBiquadFilter();
    fireFilter.type = 'highpass';
    fireFilter.frequency.value = 140;
    const fireGain = ctx.createGain();
    fireGain.gain.value = 0;
    fireSrc.connect(fireFilter).connect(fireGain).connect(busGain);
    this.layerGains.fireplace = fireGain;

    // 5. Soft Wind: slow LFO sweeping resonant bandpass over pink noise
    const windSrc = spawnLoop(pinkBuf);
    const windBP = ctx.createBiquadFilter();
    windBP.type = 'bandpass';
    windBP.frequency.value = 420;
    windBP.Q.value = 1.4;
    const windLfo = ctx.createOscillator();
    windLfo.type = 'sine';
    windLfo.frequency.value = 0.11;
    const windLfoDepth = ctx.createGain();
    windLfoDepth.gain.value = 210;
    windLfo.connect(windLfoDepth).connect(windBP.frequency);
    windLfo.start();
    this.windLfo = windLfo;

    const windGain = ctx.createGain();
    windGain.gain.value = 0;
    windSrc.connect(windBP).connect(windGain).connect(busGain);
    this.layerGains.wind = windGain;

    if (this.lastSettings) {
      this.applySettings(this.lastSettings);
    }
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
    };

    (Object.keys(map) as LayerKey[]).forEach((key) => {
      const node = this.layerGains[key];
      if (node) {
        node.gain.setTargetAtTime(Math.max(0, Math.min(1, map[key])) * 0.9, now, 0.06);
      }
    });
  }

  hasActiveLayers(settings: AmbientSettings): boolean {
    return (
      settings.rain > 0.01 ||
      settings.brownNoise > 0.01 ||
      settings.pinkNoise > 0.01 ||
      settings.fireplace > 0.01 ||
      settings.wind > 0.01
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
    try {
      this.windLfo?.stop();
      this.windLfo?.disconnect();
      this.busGain?.disconnect();
    } catch {
      // Safe no-op
    }
    this.initialized = false;
    this.ctx = null;
    this.busGain = null;
    this.layerGains = {};
    this.windLfo = null;
  }
}

export const ambientEngine = new AmbientEngine();
