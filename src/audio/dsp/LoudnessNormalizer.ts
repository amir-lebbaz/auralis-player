import type { IDSPModule } from '../../types/dsp';

/**
 * Loudness Normalizer & Night Mode dynamics processor.
 *
 * - replayGainEnabled: gentle RMS-style loudness leveling via soft-knee compressor + subtle makeup gain.
 * - nightModeEnabled: compresses loud peaks and lifts quiet passages (threshold -24 dB, ratio 6, knee 14)
 *   for comfortable late-night listening.
 *
 * Uses smooth setTargetAtTime crossfading between dry and processed paths so toggles never click.
 */
export class LoudnessNormalizer implements IDSPModule {
  readonly id = 'loudness-normalizer';
  readonly name = 'Loudness Normalizer';
  enabled = true;

  private ctx: AudioContext | null = null;
  private _input: GainNode | null = null;
  private _output: GainNode | null = null;
  private dryGain: GainNode | null = null;
  private wetGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private makeupGain: GainNode | null = null;

  private replayGainEnabled = false;
  private nightModeEnabled = false;
  private bypassed = false;

  get input(): AudioNode {
    return this._input!;
  }

  get output(): AudioNode {
    return this._output!;
  }

  connect(context: AudioContext): void {
    this.ctx = context;

    const input = context.createGain();
    const output = context.createGain();
    const dryGain = context.createGain();
    const wetGain = context.createGain();
    const compressor = context.createDynamicsCompressor();
    const makeupGain = context.createGain();

    // Safe defaults
    compressor.threshold.value = -16;
    compressor.knee.value = 18;
    compressor.ratio.value = 2.5;
    compressor.attack.value = 0.012;
    compressor.release.value = 0.25;
    makeupGain.gain.value = 1.0;

    input.connect(dryGain);
    dryGain.connect(output);

    input.connect(compressor);
    compressor.connect(makeupGain);
    makeupGain.connect(wetGain);
    wetGain.connect(output);

    this._input = input;
    this._output = output;
    this.dryGain = dryGain;
    this.wetGain = wetGain;
    this.compressor = compressor;
    this.makeupGain = makeupGain;

    this.applyParams();
  }

  setState(replayGainEnabled: boolean, nightModeEnabled: boolean): void {
    this.replayGainEnabled = replayGainEnabled;
    this.nightModeEnabled = nightModeEnabled;
    this.applyParams();
  }

  setBypass(bypass: boolean): void {
    this.bypassed = bypass;
    this.applyParams();
  }

  private applyParams(): void {
    if (!this.ctx || !this.dryGain || !this.wetGain || !this.compressor || !this.makeupGain) {
      return;
    }

    const now = this.ctx.currentTime;
    const active = !this.bypassed && (this.replayGainEnabled || this.nightModeEnabled);

    if (!active) {
      this.dryGain.gain.setTargetAtTime(1, now, 0.035);
      this.wetGain.gain.setTargetAtTime(0, now, 0.035);
      return;
    }

    if (this.nightModeEnabled) {
      // Strong peak taming + lifts quiet passages for late-night listening
      this.compressor.threshold.setTargetAtTime(-24, now, 0.04);
      this.compressor.knee.setTargetAtTime(14, now, 0.04);
      this.compressor.ratio.setTargetAtTime(6, now, 0.04);
      this.compressor.attack.setTargetAtTime(0.008, now, 0.04);
      this.compressor.release.setTargetAtTime(0.28, now, 0.04);
      this.makeupGain.gain.setTargetAtTime(this.replayGainEnabled ? 1.48 : 1.38, now, 0.04);
    } else {
      // Gentle ReplayGain-style RMS loudness leveling
      this.compressor.threshold.setTargetAtTime(-16, now, 0.04);
      this.compressor.knee.setTargetAtTime(20, now, 0.04);
      this.compressor.ratio.setTargetAtTime(2.6, now, 0.04);
      this.compressor.attack.setTargetAtTime(0.015, now, 0.04);
      this.compressor.release.setTargetAtTime(0.32, now, 0.04);
      this.makeupGain.gain.setTargetAtTime(1.18, now, 0.04);
    }

    this.dryGain.gain.setTargetAtTime(0, now, 0.035);
    this.wetGain.gain.setTargetAtTime(1, now, 0.035);
  }

  disconnect(): void {
    try {
      this._input?.disconnect();
      this._output?.disconnect();
    } catch {
      // Safe no-op
    }
  }

  dispose(): void {
    try {
      this.compressor?.disconnect();
      this.makeupGain?.disconnect();
    } catch {
      // Ignore teardown errors
    }
    this.disconnect();
    this._input = null;
    this._output = null;
    this.dryGain = null;
    this.wetGain = null;
    this.compressor = null;
    this.makeupGain = null;
    this.ctx = null;
  }
}
