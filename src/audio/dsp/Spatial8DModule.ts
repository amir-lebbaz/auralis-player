import type { IDSPModule } from '../../types/dsp';

/**
 * 8D Spatial Audio processor using a smooth sine LFO driving StereoPannerNode.
 *
 * STRICTLY LAZY:
 * Does NOT create or start the LFO OscillatorNode until explicitly enabled.
 * Stops, disconnects, and nulls out the oscillator when disabled/bypassed.
 * Always creates a fresh OscillatorNode on re-enable (avoiding InvalidStateError).
 */
export class Spatial8DModule implements IDSPModule {
  readonly id = 'spatial-8d';
  readonly name = '8D Spatial Audio';
  enabled = false;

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
    this.panner = panner;
    this.applyParams();
  }

  private startLfo(): void {
    if (this.lfo || !this.ctx || !this.panner) return;
    const lfo = this.ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = this.speedHz;

    const lfoDepth = this.ctx.createGain();
    lfoDepth.gain.value = 0;

    lfo.connect(lfoDepth);
    lfoDepth.connect(this.panner.pan);
    lfo.start();

    this.lfo = lfo;
    this.lfoDepth = lfoDepth;
  }

  private stopLfo(): void {
    if (this.lfo) {
      try { this.lfo.stop(); } catch { /* already stopped */ }
      try { this.lfo.disconnect(); } catch { /* no-op */ }
      this.lfo = null;
    }
    if (this.lfoDepth) {
      try { this.lfoDepth.disconnect(); } catch { /* no-op */ }
      this.lfoDepth = null;
    }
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
    if (!this.ctx || !this.panner) return;
    const now = this.ctx.currentTime;
    const engaged = this.enabled && this.active && !this.bypassed && this.depth > 0.01;

    if (!engaged) {
      this.stopLfo();
      this.panner.pan.setTargetAtTime(0, now, 0.06);
      return;
    }

    this.startLfo();
    if (this.lfo && this.lfoDepth) {
      this.lfo.frequency.setTargetAtTime(this.speedHz, now, 0.04);
      this.lfoDepth.gain.setTargetAtTime(this.depth, now, 0.06);
    }
  }

  disconnect(): void {
    try { this.panner?.disconnect(); } catch { /* safe no-op */ }
  }

  dispose(): void {
    this.stopLfo();
    this.disconnect();
    this.panner = null;
    this.ctx = null;
  }
}
