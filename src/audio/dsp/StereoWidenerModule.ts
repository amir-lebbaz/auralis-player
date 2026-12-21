import type { IDSPModule } from '../../types/dsp';

/**
 * Real-time Mid-Side Stereo Widener.
 * width = 0 -> Mono, width = 1 -> Normal Stereo, width = 2 -> Ultra Wide.
 */
export class StereoWidenerModule implements IDSPModule {
  readonly id = 'stereo-widener';
  readonly name = 'Stereo Widener';
  enabled = true;

  private _input: GainNode | null = null;
  private _output: GainNode | null = null;
  private midGain: GainNode | null = null;
  private sideGain: GainNode | null = null;
  private ctx: AudioContext | null = null;

  private width = 1.0;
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

    const splitter = context.createChannelSplitter(2);
    const merger = context.createChannelMerger(2);

    // Mid = (L + R) * 0.5
    const midSum = context.createGain();
    midSum.gain.value = 0.5;
    const midGain = context.createGain();
    midGain.gain.value = 1.0;

    // Side = (L - R) * 0.5
    const sideSum = context.createGain();
    sideSum.gain.value = 0.5;
    const invertR = context.createGain();
    invertR.gain.value = -1;
    const sideGain = context.createGain();
    sideGain.gain.value = 1.0;
    const invertSideForR = context.createGain();
    invertSideForR.gain.value = -1;

    input.connect(splitter);

    splitter.connect(midSum, 0);
    splitter.connect(midSum, 1);
    midSum.connect(midGain);

    splitter.connect(sideSum, 0);
    splitter.connect(invertR, 1);
    invertR.connect(sideSum);
    sideSum.connect(sideGain);
    sideGain.connect(invertSideForR);

    // L = M + S, R = M - S
    midGain.connect(merger, 0, 0);
    sideGain.connect(merger, 0, 0);
    midGain.connect(merger, 0, 1);
    invertSideForR.connect(merger, 0, 1);

    merger.connect(output);

    this._input = input;
    this._output = output;
    this.midGain = midGain;
    this.sideGain = sideGain;
    this.applyParams();
  }

  setWidth(width: number): void {
    this.width = Math.max(0, Math.min(2, width));
    this.applyParams();
  }

  setBypass(bypass: boolean): void {
    this.bypassed = bypass;
    this.applyParams();
  }

  private applyParams(): void {
    if (!this.ctx || !this.midGain || !this.sideGain) return;
    const now = this.ctx.currentTime;
    const effective = this.bypassed ? 1.0 : this.width;
    this.midGain.gain.setTargetAtTime(1.0, now, 0.025);
    this.sideGain.gain.setTargetAtTime(effective, now, 0.025);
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
    this.midGain = null;
    this.sideGain = null;
    this.ctx = null;
  }
}
