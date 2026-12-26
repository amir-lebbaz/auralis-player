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
 * Routed directly into AudioEngine's MasterGain (bypassing DSPInsertBus)
 * so ambient textures stay natural even with 8D/Vocal Reducer/Pitch Shift ON.
 */
export class AmbientEngine {
  private ctx: AudioContext | null = null;
  private busGain: GainNode | null = null;
  private layerGains: Partial<Record<LayerKey, GainNode>> = {};
  private sources: AudioBufferSourceNode[] = [];
  private lfos: OscillatorNode[] = [];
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
    const cafeBuf = createCafeBuffer(ctx, 6);
    const trainBuf = createTrainBuffer(ctx, 6);
    const libraryBuf = createLibraryBuffer(ctx, 6);
    const nightBuf = createNightBuffer(ctx, 6);

    const spawnLoop = (buffer: AudioBuffer): AudioBufferSourceNode => {
      const src = ctx.createBufferSource();
      src.buffer = buffer;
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

    // 1. Rain: bandpass filtered pink noise for crisp droplet bed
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
    const windLfo = spawnLfo(0.11);
    const windLfoDepth = ctx.createGain();
    windLfoDepth.gain.value = 210;
    windLfo.connect(windLfoDepth).connect(windBP.frequency);

    const windGain = ctx.createGain();
    windGain.gain.value = 0;
    windSrc.connect(windBP).connect(windGain).connect(busGain);
    this.layerGains.wind = windGain;

    // 6. Cafe: warm low murmur + soft ceramic cup/dish chimes
    const cafeSrc = spawnLoop(cafeBuf);
    const cafeFilter = ctx.createBiquadFilter();
    cafeFilter.type = 'lowpass';
    cafeFilter.frequency.value = 4200;
    const cafeGain = ctx.createGain();
    cafeGain.gain.value = 0;
    cafeSrc.connect(cafeFilter).connect(cafeGain).connect(busGain);
    this.layerGains.cafe = cafeGain;

    // 7. Ocean: slow rolling pink-noise waves modulated by dual LFOs (0.07 Hz + 0.11 Hz)
    const oceanSrc = spawnLoop(pinkBuf);
    const oceanLP = ctx.createBiquadFilter();
    oceanLP.type = 'lowpass';
    oceanLP.frequency.value = 680;
    oceanLP.Q.value = 0.6;

    const oceanWaveGain = ctx.createGain();
    oceanWaveGain.gain.value = 0.55;

    const oceanLfoA = spawnLfo(0.07);
    const oceanLfoADepth = ctx.createGain();
    oceanLfoADepth.gain.value = 0.32;
    oceanLfoA.connect(oceanLfoADepth).connect(oceanWaveGain.gain);

    const oceanLfoB = spawnLfo(0.11);
    const oceanLfoBDepth = ctx.createGain();
    oceanLfoBDepth.gain.value = 0.18;
    oceanLfoB.connect(oceanLfoBDepth).connect(oceanWaveGain.gain);

    const oceanFilterDepth = ctx.createGain();
    oceanFilterDepth.gain.value = 340;
    oceanLfoA.connect(oceanFilterDepth).connect(oceanLP.frequency);

    const oceanGain = ctx.createGain();
    oceanGain.gain.value = 0;
    oceanSrc.connect(oceanLP).connect(oceanWaveGain).connect(oceanGain).connect(busGain);
    this.layerGains.ocean = oceanGain;

    // 8. Train: deep rhythmic rail clack pulses over warm low-pass rumble
    const trainSrc = spawnLoop(trainBuf);
    const trainLP = ctx.createBiquadFilter();
    trainLP.type = 'lowpass';
    trainLP.frequency.value = 820;
    const trainGain = ctx.createGain();
    trainGain.gain.value = 0;
    trainSrc.connect(trainLP).connect(trainGain).connect(busGain);
    this.layerGains.train = trainGain;

    // 9. Library: ultra-soft hushed room tone + whisper-level paper rustle
    const librarySrc = spawnLoop(libraryBuf);
    const libraryLP = ctx.createBiquadFilter();
    libraryLP.type = 'lowpass';
    libraryLP.frequency.value = 3200;
    const libraryGain = ctx.createGain();
    libraryGain.gain.value = 0;
    librarySrc.connect(libraryLP).connect(libraryGain).connect(busGain);
    this.layerGains.library = libraryGain;

    // 10. Night: gentle dark ambient cricket shimmer + soft evening breeze
    const nightSrc = spawnLoop(nightBuf);
    const nightLP = ctx.createBiquadFilter();
    nightLP.type = 'lowpass';
    nightLP.frequency.value = 5200;
    const nightGain = ctx.createGain();
    nightGain.gain.value = 0;
    nightSrc.connect(nightLP).connect(nightGain).connect(busGain);
    this.layerGains.night = nightGain;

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
      cafe: settings.cafe ?? 0,
      ocean: settings.ocean ?? 0,
      train: settings.train ?? 0,
      library: settings.library ?? 0,
      night: settings.night ?? 0,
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
    this.initialized = false;
    this.ctx = null;
    this.busGain = null;
    this.layerGains = {};
  }
}

export const ambientEngine = new AmbientEngine();
