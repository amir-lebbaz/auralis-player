import type { IDSPModule } from '../../types/dsp';
import type { ReverbPreset } from '../../types/studio';
import { generateImpulseResponse } from './impulseResponse';

/**
 * Algorithmic Convolution Reverb driven by procedurally generated stereo IRs
 * or optional user-imported custom .wav Impulse Responses.
 *
 * STRICTLY LAZY:
 * Does NOT call generateImpulseResponse() or assign convolver.buffer inside connect().
 * Only generates and attaches the IR buffer when reverb is explicitly enabled for
 * the first time (active && !bypassed && mix > 0.01) or a custom .wav IR is loaded.
 */
export class ReverbModule implements IDSPModule {
  readonly id = 'convolution-reverb';
  readonly name = 'Convolution Reverb';
  enabled = false;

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
  private customIrBuffer: AudioBuffer | null = null;
  private customIrName: string | null = null;

  get input(): AudioNode {
    return this._input!;
  }

  get output(): AudioNode {
    return this._output!;
  }

  getCustomIrName(): string | null {
    return this.customIrName;
  }

  connect(context: AudioContext): void {
    this.ctx = context;
    const input = context.createGain();
    const output = context.createGain();
    const dryGain = context.createGain();
    const wetGain = context.createGain();
    const convolver = context.createConvolver();

    dryGain.gain.value = 1;
    wetGain.gain.value = 0;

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

    // Only allocate IR if already enabled when connecting
    this.applyParams();
  }

  setState(active: boolean, preset: ReverbPreset, mix: number, decay: number): void {
    this.active = active;
    this.preset = preset;
    this.mix = Math.max(0, Math.min(1, mix));
    this.decay = Math.max(0.4, Math.min(6.0, decay));
    this.applyParams();
  }

  setBypass(bypass: boolean): void {
    this.bypassed = bypass;
    this.applyParams();
  }

  async loadCustomIR(arrayBuffer: ArrayBuffer, name: string): Promise<boolean> {
    if (!this.ctx || !this.convolver) return false;
    try {
      const cloned = arrayBuffer.slice(0);
      const decoded = await this.ctx.decodeAudioData(cloned);
      if (decoded.length === 0) return false;

      const now = this.ctx.currentTime;
      if (this.wetGain) {
        this.wetGain.gain.setTargetAtTime(0, now, 0.015);
      }

      this.customIrBuffer = decoded;
      this.customIrName = name;
      this.lastIrKey = `custom:${name}`;
      this.convolver.buffer = decoded;
      this.applyParams();
      return true;
    } catch {
      return false;
    }
  }

  clearCustomIR(): void {
    this.customIrBuffer = null;
    this.customIrName = null;
    this.lastIrKey = '';
    this.applyParams();
  }

  private refreshImpulseIfNeeded(): void {
    if (!this.ctx || !this.convolver) return;
    if (this.customIrBuffer) {
      if (this.convolver.buffer !== this.customIrBuffer) {
        this.convolver.buffer = this.customIrBuffer;
      }
      return;
    }
    const key = `${this.preset}:${this.decay.toFixed(1)}`;
    if (key === this.lastIrKey) return;
    this.lastIrKey = key;
    this.convolver.buffer = generateImpulseResponse(this.ctx, this.preset, this.decay);
  }

  private applyParams(): void {
    if (!this.ctx || !this.dryGain || !this.wetGain) return;
    const now = this.ctx.currentTime;
    const isEngaged = this.enabled && this.active && !this.bypassed && this.mix > 0.01;
    if (isEngaged) {
      this.refreshImpulseIfNeeded();
    }
    const wet = isEngaged ? this.mix : 0;
    const dry = 1 - wet * 0.45;
    this.dryGain.gain.setTargetAtTime(dry, now, 0.035);
    this.wetGain.gain.setTargetAtTime(wet, now, 0.035);
  }

  disconnect(): void {
    try { this._input?.disconnect(); } catch { /* safe no-op */ }
    try { this._output?.disconnect(); } catch { /* safe no-op */ }
  }

  dispose(): void {
    this.disconnect();
    this._input = null;
    this._output = null;
    this.dryGain = null;
    this.wetGain = null;
    this.convolver = null;
    this.customIrBuffer = null;
    this.ctx = null;
    this.lastIrKey = '';
  }
}
