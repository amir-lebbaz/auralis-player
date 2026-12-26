import type { IDSPModule } from '../../types/dsp';

/**
 * Real-time Vocal Reducer (Instrumental Mode).
 * Uses Mid-Side phase cancellation on the high band (> ~180Hz) while preserving
 * low-end bass via a parallel low-pass bypass so the kick and bass stay full.
 */
export class VocalReducerModule implements IDSPModule {
  readonly id = 'vocal-reducer';
  readonly name = 'Vocal Reducer';
  enabled = true;

  private _input: GainNode | null = null;
  private _output: GainNode | null = null;
  private dryGain: GainNode | null = null;
  private wetGain: GainNode | null = null;
  private ctx: AudioContext | null = null;

  private active = false;
  private intensity = 0.8;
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
    dryGain.gain.value = 1;
    wetGain.gain.value = 0;

    // Bass preservation path (< 180 Hz stays untouched and centered)
    const bassFilter = context.createBiquadFilter();
    bassFilter.type = 'lowpass';
    bassFilter.frequency.value = 180;
    bassFilter.Q.value = 0.707;

    // High-pass path feeds Mid-Side center cancellation
    const highFilter = context.createBiquadFilter();
    highFilter.type = 'highpass';
    highFilter.frequency.value = 180;
    highFilter.Q.value = 0.707;

    const splitter = context.createChannelSplitter(2);
    const merger = context.createChannelMerger(2);
    const invertR = context.createGain();
    invertR.gain.value = -1;
    const invertL = context.createGain();
    invertL.gain.value = -1;
    const diffGain = context.createGain();
    diffGain.gain.value = 0.85;

    // L - R -> Left, R - L -> Right (removes centered vocals)
    input.connect(dryGain);
    dryGain.connect(output);

    input.connect(bassFilter);
    bassFilter.connect(wetGain);

    input.connect(highFilter);
    highFilter.connect(splitter);

    // Side L = L - R
    splitter.connect(diffGain, 0);
    splitter.connect(invertR, 1);
    invertR.connect(merger, 0, 0);
    splitter.connect(merger, 0, 0);

    // Side R = R - L
    splitter.connect(invertL, 0);
    invertL.connect(merger, 0, 1);
    splitter.connect(merger, 1, 1);

    // Sum side difference softly into wet bus
    const sideTrim = context.createGain();
    sideTrim.gain.value = 0.75;
    merger.connect(sideTrim);
    sideTrim.connect(wetGain);

    wetGain.connect(output);

    this._input = input;
    this._output = output;
    this.dryGain = dryGain;
    this.wetGain = wetGain;
    this.applyParams();
  }

  setState(active: boolean, intensity: number): void {
    this.active = active;
    this.intensity = Math.max(0, Math.min(1, intensity));
    this.applyParams();
  }

  setBypass(bypass: boolean): void {
    this.bypassed = bypass;
    this.applyParams();
  }

  private applyParams(): void {
    if (!this.ctx || !this.dryGain || !this.wetGain) return;
    const now = this.ctx.currentTime;
    const wetAmount = this.active && !this.bypassed ? this.intensity : 0;
    const dryAmount = 1 - wetAmount;
    this.dryGain.gain.setTargetAtTime(dryAmount, now, 0.035);
    this.wetGain.gain.setTargetAtTime(wetAmount, now, 0.035);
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
    this.disconnect();
    this._input = null;
    this._output = null;
    this.dryGain = null;
    this.wetGain = null;
    this.ctx = null;
  }
}
