import type { IDSPModule } from '../../types/dsp';

/**
 * 8D Spatial Audio processor using a smooth sine LFO driving StereoPannerNode.
 * Cleanly resets pan back to 0 (dead center) when disabled or bypassed.
 */
export class Spatial8DModule implements IDSPModule {
  readonly id = 'spatial-8d';
  readonly name = '8D Spatial Audio';
  enabled = true;

  private panner: StereoPannerNode | null = null;
  private lfo: OscillatorNode | null = null;
  private lfoDepth: GainNode | null = null;
  private ctx: AudioContext | null = null;

  private active = false;
  private speedHz = 0.18;
  private depth = 0.78;
  private bypassed = false;

  get input(): AudioNode {
    return this.panner!;
  }

  get output(): AudioNode {
    return this.panner!;
  }

  connect(context: AudioContext): void {
    this.ctx = context;
    const panner = context.createStereoPanner();
    panner.pan.value = 0;

    const lfo = context.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = this.speedHz;

    const lfoDepth = context.createGain();
    lfoDepth.gain.value = 0;

    lfo.connect(lfoDepth);
    lfoDepth.connect(panner.pan);
    lfo.start();

    this.panner = panner;
    this.lfo = lfo;
    this.lfoDepth = lfoDepth;
    this.applyParams();
  }

  setState(active: boolean, speedHz: number, depth: number): void {
    this.active = active;
    this.speedHz = Math.max(0.05, Math.min(0.8, speedHz));
    this.depth = Math.max(0, Math.min(1, depth));
    this.applyParams();
  }

  setBypass(bypass: boolean): void {
    this.bypassed = bypass;
    this.applyParams();
  }

  private applyParams(): void {
    if (!this.ctx || !this.panner || !this.lfo || !this.lfoDepth) return;
    const now = this.ctx.currentTime;
    const engaged = this.active && !this.bypassed;
    this.lfo.frequency.setTargetAtTime(this.speedHz, now, 0.04);
    this.lfoDepth.gain.setTargetAtTime(engaged ? this.depth : 0, now, 0.06);
    if (!engaged) {
      this.panner.pan.setTargetAtTime(0, now, 0.06);
    }
  }

  disconnect(): void {
    try {
      this.panner?.disconnect();
    } catch {
      // Safe no-op
    }
  }

  dispose(): void {
    try {
      this.lfo?.stop();
      this.lfo?.disconnect();
      this.lfoDepth?.disconnect();
    } catch {
      // Safe no-op
    }
    this.disconnect();
    this.panner = null;
    this.lfo = null;
    this.lfoDepth = null;
    this.ctx = null;
  }
}
