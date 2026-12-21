import type { DSPInsertBus } from '../DSPInsertBus';
import type { DSPSettings } from '../../types/studio';
import { VocalReducerModule } from './VocalReducerModule';
import { EqualizerModule } from './EqualizerModule';
import { StereoWidenerModule } from './StereoWidenerModule';
import { Spatial8DModule } from './Spatial8DModule';
import { ReverbModule } from './ReverbModule';

/**
 * Coordinates the Phase 2 serial DSP chain registered into AudioEngine's DSPInsertBus:
 *   VocalReducer -> 10-Band EQ + Bass Boost -> StereoWidener -> 8D Spatial -> Reverb
 */
export class StudioDSPController {
  readonly vocalReducer = new VocalReducerModule();
  readonly equalizer = new EqualizerModule();
  readonly widener = new StereoWidenerModule();
  readonly spatial8D = new Spatial8DModule();
  readonly reverb = new ReverbModule();

  private attachedBus: DSPInsertBus | null = null;

  attach(bus: DSPInsertBus): void {
    if (this.attachedBus === bus) return;
    this.attachedBus = bus;

    bus.registerModule(this.vocalReducer);
    bus.registerModule(this.equalizer);
    bus.registerModule(this.widener);
    bus.registerModule(this.spatial8D);
    bus.registerModule(this.reverb);
  }

  applySettings(settings: DSPSettings): void {
    const bypass = settings.masterBypass;

    this.vocalReducer.setBypass(bypass);
    this.vocalReducer.setState(settings.vocalReducerEnabled, settings.vocalReducerIntensity);

    this.equalizer.setBypass(bypass);
    this.equalizer.setState(settings.eqEnabled, settings.eqGains, settings.bassBoostDb);

    this.widener.setBypass(bypass);
    this.widener.setWidth(settings.stereoWidth);

    this.spatial8D.setBypass(bypass);
    this.spatial8D.setState(
      settings.spatial8DEnabled,
      settings.spatial8DSpeed,
      settings.spatial8DDepth
    );

    this.reverb.setBypass(bypass);
    this.reverb.setState(
      settings.reverbEnabled,
      settings.reverbPreset,
      settings.reverbMix,
      settings.reverbDecay
    );
  }

  dispose(): void {
    this.attachedBus = null;
  }
}

export const studioDSPController = new StudioDSPController();
