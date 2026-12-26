import type { DSPInsertBus } from '../DSPInsertBus';
import type { DSPSettings } from '../../types/studio';
import type { IDSPModule } from '../../types/dsp';
import { VocalReducerModule } from './VocalReducerModule';
import { PitchShifterModule } from './PitchShifterModule';
import { EqualizerModule } from './EqualizerModule';
import { StereoWidenerModule } from './StereoWidenerModule';
import { Spatial8DModule } from './Spatial8DModule';
import { ReverbModule } from './ReverbModule';
import { LoudnessNormalizer } from './LoudnessNormalizer';

/**
 * Coordinates the serial DSP chain registered into AudioEngine's DSPInsertBus:
 *   VocalReducer -> PitchShifter -> 10-Band EQ + Bass Boost -> StereoWidener -> 8D Spatial -> Reverb -> LoudnessNormalizer
 *
 * PERFORMANCE (Android WebView):
 * Inactive modules are physically unlinked from the audio graph via `module.enabled = false`
 * + `bus.rebuildChain()` so ConvolverNode, PitchShifter, etc. consume ZERO CPU when OFF.
 */
export class StudioDSPController {
  readonly vocalReducer = new VocalReducerModule();
  readonly pitchShifter = new PitchShifterModule();
  readonly equalizer = new EqualizerModule();
  readonly widener = new StereoWidenerModule();
  readonly spatial8D = new Spatial8DModule();
  readonly reverb = new ReverbModule();
  readonly loudnessNormalizer = new LoudnessNormalizer();

  private attachedBus: DSPInsertBus | null = null;
  private initializedModules = false;
  private lastSettings: DSPSettings | null = null;
  private lastChainSignature = '';
  private hasActiveDSP = false;

  isAnyDSPActive(): boolean {
    return this.hasActiveDSP;
  }

  attach(bus: DSPInsertBus): void {
    if (this.attachedBus === bus) return;
    this.attachedBus = bus;

    if (!this.initializedModules) {
      this.initializedModules = true;
      const all: IDSPModule[] = [
        this.vocalReducer,
        this.pitchShifter,
        this.equalizer,
        this.widener,
        this.spatial8D,
        this.reverb,
        this.loudnessNormalizer,
      ];
      for (const mod of all) {
        mod.enabled = false;
        bus.registerModule(mod);
      }
    }

    if (this.lastSettings) {
      this.applySettings(this.lastSettings);
    }
  }

  applySettings(settings: DSPSettings): void {
    this.lastSettings = settings;
    const bypass = settings.masterBypass;

    const eqActive =
      !bypass &&
      ((settings.eqEnabled && settings.eqGains.some((g) => Math.abs(g) > 0.05)) ||
        settings.bassBoostDb > 0.05);
    const vocalActive = !bypass && settings.vocalReducerEnabled && settings.vocalReducerIntensity > 0.01;
    const pitchActive = !bypass && Math.abs(settings.pitchSemitones ?? 0) >= 0.05;
    const widenerActive = !bypass && Math.abs(settings.stereoWidth - 1.0) > 0.02;
    const spatialActive = !bypass && settings.spatial8DEnabled && settings.spatial8DDepth > 0.01;
    const reverbActive = !bypass && settings.reverbEnabled && settings.reverbMix > 0.01;
    const loudnessActive =
      !bypass && (Boolean(settings.replayGainEnabled) || Boolean(settings.nightModeEnabled));

    this.vocalReducer.enabled = vocalActive;
    this.vocalReducer.setBypass(bypass);
    this.vocalReducer.setState(settings.vocalReducerEnabled, settings.vocalReducerIntensity);

    this.pitchShifter.enabled = pitchActive;
    this.pitchShifter.setBypass(bypass);
    this.pitchShifter.setSemitones(settings.pitchSemitones ?? 0);

    this.equalizer.enabled = eqActive;
    this.equalizer.setBypass(bypass);
    this.equalizer.setState(settings.eqEnabled, settings.eqGains, settings.bassBoostDb);

    this.widener.enabled = widenerActive;
    this.widener.setBypass(bypass);
    this.widener.setWidth(settings.stereoWidth);

    this.spatial8D.enabled = spatialActive;
    this.spatial8D.setBypass(bypass);
    this.spatial8D.setState(
      settings.spatial8DEnabled,
      settings.spatial8DSpeed,
      settings.spatial8DDepth
    );

    this.reverb.enabled = reverbActive;
    this.reverb.setBypass(bypass);
    this.reverb.setState(
      settings.reverbEnabled,
      settings.reverbPreset,
      settings.reverbMix,
      settings.reverbDecay
    );

    this.loudnessNormalizer.enabled = loudnessActive;
    this.loudnessNormalizer.setBypass(bypass);
    this.loudnessNormalizer.setState(
      Boolean(settings.replayGainEnabled),
      Boolean(settings.nightModeEnabled)
    );

    const anyActive =
      vocalActive ||
      pitchActive ||
      eqActive ||
      widenerActive ||
      spatialActive ||
      reverbActive ||
      loudnessActive;
    this.hasActiveDSP = anyActive;

    const signature = [
      vocalActive ? 1 : 0,
      pitchActive ? 1 : 0,
      eqActive ? 1 : 0,
      widenerActive ? 1 : 0,
      spatialActive ? 1 : 0,
      reverbActive ? 1 : 0,
      loudnessActive ? 1 : 0,
    ].join('');

    if (this.attachedBus && signature !== this.lastChainSignature) {
      this.lastChainSignature = signature;
      this.attachedBus.rebuildChain();
    }
  }

  async loadCustomReverbIR(arrayBuffer: ArrayBuffer, name: string): Promise<boolean> {
    return this.reverb.loadCustomIR(arrayBuffer, name);
  }

  clearCustomReverbIR(): void {
    this.reverb.clearCustomIR();
  }

  dispose(): void {
    this.attachedBus = null;
    this.initializedModules = false;
    this.lastChainSignature = '';
  }
}

export const studioDSPController = new StudioDSPController();
