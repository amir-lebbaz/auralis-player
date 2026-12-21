import type { IDSPModule } from '../../types/dsp';
import { EQ_FREQUENCIES } from '../../types/studio';

/**
 * 10-Band Equalizer (32Hz – 16kHz) + Dedicated Low-Shelf Bass Boost.
 */
export class EqualizerModule implements IDSPModule {
  readonly id = 'eq-10band';
  readonly name = '10-Band EQ';
  enabled = true;

  private _input: GainNode | null = null;
  private _output: GainNode | null = null;
  private bands: BiquadFilterNode[] = [];
  private bassShelf: BiquadFilterNode | null = null;
  private ctx: AudioContext | null = null;

  private eqActive = true;
  private gains: number[] = new Array(10).fill(0);
  private bassBoostDb = 0;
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

    const bassShelf = context.createBiquadFilter();
    bassShelf.type = 'lowshelf';
    bassShelf.frequency.value = 95;
    bassShelf.gain.value = 0;

    const bands = EQ_FREQUENCIES.map((freq, idx) => {
      const f = context.createBiquadFilter();
      f.type = idx === 0 ? 'lowshelf' : idx === EQ_FREQUENCIES.length - 1 ? 'highshelf' : 'peaking';
      f.frequency.value = freq;
      f.Q.value = idx === 0 || idx === EQ_FREQUENCIES.length - 1 ? 0.707 : 1.41;
      f.gain.value = 0;
      return f;
    });

    let cursor: AudioNode = input;
    cursor.connect(bassShelf);
    cursor = bassShelf;
    for (const band of bands) {
      cursor.connect(band);
      cursor = band;
    }
    cursor.connect(output);

    this._input = input;
    this._output = output;
    this.bassShelf = bassShelf;
    this.bands = bands;
    this.applyParams();
  }

  setState(eqActive: boolean, gains: number[], bassBoostDb: number): void {
    this.eqActive = eqActive;
    this.gains = gains.slice(0, 10);
    this.bassBoostDb = Math.max(0, Math.min(12, bassBoostDb));
    this.applyParams();
  }

  setBypass(bypass: boolean): void {
    this.bypassed = bypass;
    this.applyParams();
  }

  private applyParams(): void {
    if (!this.ctx || !this.bassShelf || this.bands.length === 0) return;
    const now = this.ctx.currentTime;
    const apply = !this.bypassed && this.eqActive;
    this.bassShelf.gain.setTargetAtTime(this.bypassed ? 0 : this.bassBoostDb, now, 0.025);
    this.bands.forEach((band, idx) => {
      const target = apply ? Math.max(-12, Math.min(12, this.gains[idx] ?? 0)) : 0;
      band.gain.setTargetAtTime(target, now, 0.025);
    });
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
    this.bands = [];
    this.bassShelf = null;
    this._input = null;
    this._output = null;
    this.ctx = null;
  }
}
