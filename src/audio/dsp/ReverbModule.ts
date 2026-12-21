import type { IDSPModule } from '../../types/dsp';
import type { ReverbPreset } from '../../types/studio';
import { generateImpulseResponse } from './impulseResponse';

/**
 * Algorithmic Convolution Reverb driven by procedurally generated stereo IRs.
 */
export class ReverbModule implements IDSPModule {
  readonly id = 'convolution-reverb';
  readonly name = 'Convolution Reverb';
  enabled = true;

  private _input: GainNode | null = null;
  private _output: GainNode | null = null;
  private dryGain: GainNode | null = null;
  private wetGain: GainNode | null = null;
  private convolver: ConvolverNode | null = null;
  private ctx: AudioContext | null = null;

  private active = false;
  private preset: ReverbPreset = 'hall';
  private mix = 0.35;
  private decay = 2.6;
  private bypassed = false;
  private lastIrKey = '';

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
    const convolver = context.createConvolver();

    input.connect(dryGain);
    dryGain.connect(output);

    input.connect(convolver);
    convolver.connect(wetGain);
    wetGain.connect(output);

    this._input = input;
    this._output = output;
    this.dryGain = dryGain;
    this.wetGain = wetGain;
    this.convolver = convolver;

    this.refreshImpulse();
    this.applyParams();
  }

  setState(active: boolean, preset: ReverbPreset, mix: number, decay: number): void {
    this.active = active;
    this.preset = preset;
    this.mix = Math.max(0, Math.min(1, mix));
    this.decay = Math.max(0.4, Math.min(6.0, decay));
    this.refreshImpulse();
    this.applyParams();
  }

  setBypass(bypass: boolean): void {
    this.bypassed = bypass;
    this.applyParams();
  }

  private refreshImpulse(): void {
    if (!this.ctx || !this.convolver) return;
    const key = `${this.preset}:${this.decay.toFixed(1)}`;
    if (key === this.lastIrKey) return;
    this.lastIrKey = key;
    this.convolver.buffer = generateImpulseResponse(this.ctx, this.preset, this.decay);
  }

  private applyParams(): void {
    if (!this.ctx || !this.dryGain || !this.wetGain) return;
    const now = this.ctx.currentTime;
    const wet = this.active && !this.bypassed ? this.mix : 0;
    const dry = 1 - wet * 0.45;
    this.dryGain.gain.setTargetAtTime(dry, now, 0.03);
    this.wetGain.gain.setTargetAtTime(wet, now, 0.03);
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
    this.convolver = null;
    this.ctx = null;
    this.lastIrKey = '';
  }
}
