import type { IDSPModule } from '../../types/dsp';

const WINDOW_SEC = 0.095;
const BASE_OFFSET_SEC = 0.008;
const MAX_DELAY_SEC = 0.25;
const LUT_LENGTH = 4096;

/**
 * Independent real-time Pitch Shifter (-12 to +12 semitones)
 * implemented with a pure Web Audio dual-tap modulated delay line
 * (never touches HTMLAudioElement.playbackRate).
 *
 * Tap A and Tap B are 180° out of phase, each driven by a sample-locked
 * stereo lookup buffer (Ch0 = linear ramp, Ch1 = Hann window sin²(πt)).
 * Because sin²(πt) + cos²(πt) ≡ 1, crossfading between taps produces
 * smooth pitch shifting without amplitude ripple.
 *
 * When semitones === 0 or bypassed, dry = 1 and wet = 0 (zero coloration).
 */
export class PitchShifterModule implements IDSPModule {
  readonly id = 'pitch-shifter';
  readonly name = 'Pitch Shifter';
  enabled = true;

  private ctx: AudioContext | null = null;
  private _input: GainNode | null = null;
  private _output: GainNode | null = null;
  private dryGain: GainNode | null = null;
  private wetGain: GainNode | null = null;

  private delayA: DelayNode | null = null;
  private delayB: DelayNode | null = null;
  private winGainA: GainNode | null = null;
  private winGainB: GainNode | null = null;
  private delayModGainA: GainNode | null = null;
  private delayModGainB: GainNode | null = null;
  private delayOffsetSource: ConstantSourceNode | null = null;
  private lfoSourceA: AudioBufferSourceNode | null = null;
  private lfoSourceB: AudioBufferSourceNode | null = null;

  private baseLfoFreq = 1;
  private semitones = 0;
  private bypassed = false;

  get input(): AudioNode {
    return this._input!;
  }

  get output(): AudioNode {
    return this._output!;
  }

  private createTapBuffer(ctx: AudioContext, phaseOffset: number): AudioBuffer {
    const buffer = ctx.createBuffer(2, LUT_LENGTH, ctx.sampleRate);
    const ramp = buffer.getChannelData(0);
    const win = buffer.getChannelData(1);

    for (let i = 0; i < LUT_LENGTH; i++) {
      const t = (i / LUT_LENGTH + phaseOffset) % 1;
      ramp[i] = t;
      // Hann window: sin²(πt) = 0.5 * (1 - cos(2πt))
      const s = Math.sin(Math.PI * t);
      win[i] = s * s;
    }
    return buffer;
  }

  connect(context: AudioContext): void {
    this.ctx = context;
    this.baseLfoFreq = context.sampleRate / LUT_LENGTH;

    const input = context.createGain();
    const output = context.createGain();
    const dryGain = context.createGain();
    const wetGain = context.createGain();

    // Dry bypass path
    input.connect(dryGain);
    dryGain.connect(output);

    // Wet dual-tap pitch-shifted path
    const delayA = context.createDelay(MAX_DELAY_SEC);
    const delayB = context.createDelay(MAX_DELAY_SEC);
    delayA.delayTime.value = 0;
    delayB.delayTime.value = 0;

    const winGainA = context.createGain();
    const winGainB = context.createGain();
    winGainA.gain.value = 0;
    winGainB.gain.value = 0;

    input.connect(delayA);
    delayA.connect(winGainA);
    winGainA.connect(wetGain);

    input.connect(delayB);
    delayB.connect(winGainB);
    winGainB.connect(wetGain);

    wetGain.connect(output);

    // Shared DC base delay offset
    const offsetSource = context.createConstantSource();
    offsetSource.offset.value = BASE_OFFSET_SEC;
    offsetSource.connect(delayA.delayTime);
    offsetSource.connect(delayB.delayTime);
    offsetSource.start();

    // Tap A modulation (phase 0)
    const modGainA = context.createGain();
    modGainA.gain.value = WINDOW_SEC;
    const splitterA = context.createChannelSplitter(2);
    const lfoA = context.createBufferSource();
    lfoA.buffer = this.createTapBuffer(context, 0);
    lfoA.loop = true;
    lfoA.playbackRate.value = 0;
    lfoA.connect(splitterA);
    splitterA.connect(modGainA, 0);
    modGainA.connect(delayA.delayTime);
    splitterA.connect(winGainA.gain, 1);
    lfoA.start();

    // Tap B modulation (phase 0.5 — exact 180° offset)
    const modGainB = context.createGain();
    modGainB.gain.value = WINDOW_SEC;
    const splitterB = context.createChannelSplitter(2);
    const lfoB = context.createBufferSource();
    lfoB.buffer = this.createTapBuffer(context, 0.5);
    lfoB.loop = true;
    lfoB.playbackRate.value = 0;
    lfoB.connect(splitterB);
    splitterB.connect(modGainB, 0);
    modGainB.connect(delayB.delayTime);
    splitterB.connect(winGainB.gain, 1);
    lfoB.start();

    this._input = input;
    this._output = output;
    this.dryGain = dryGain;
    this.wetGain = wetGain;
    this.delayA = delayA;
    this.delayB = delayB;
    this.winGainA = winGainA;
    this.winGainB = winGainB;
    this.delayModGainA = modGainA;
    this.delayModGainB = modGainB;
    this.delayOffsetSource = offsetSource;
    this.lfoSourceA = lfoA;
    this.lfoSourceB = lfoB;

    this.applyParams();
  }

  setSemitones(semitones: number): void {
    this.semitones = Math.max(-12, Math.min(12, Math.round(semitones * 2) / 2));
    this.applyParams();
  }

  setBypass(bypass: boolean): void {
    this.bypassed = bypass;
    this.applyParams();
  }

  private applyParams(): void {
    if (
      !this.ctx ||
      !this.dryGain ||
      !this.wetGain ||
      !this.delayModGainA ||
      !this.delayModGainB ||
      !this.delayOffsetSource ||
      !this.lfoSourceA ||
      !this.lfoSourceB
    ) {
      return;
    }

    const now = this.ctx.currentTime;
    const isActive = !this.bypassed && Math.abs(this.semitones) >= 0.05;

    if (!isActive) {
      this.dryGain.gain.setTargetAtTime(1, now, 0.025);
      this.wetGain.gain.setTargetAtTime(0, now, 0.025);
      this.lfoSourceA.playbackRate.setTargetAtTime(0, now, 0.04);
      this.lfoSourceB.playbackRate.setTargetAtTime(0, now, 0.04);
      return;
    }

    const pitchRatio = Math.pow(2, this.semitones / 12);
    const slope = 1 - pitchRatio;
    const modFreq = Math.abs(slope) / WINDOW_SEC;
    const rate = modFreq / this.baseLfoFreq;

    if (pitchRatio > 1) {
      // Shift UP: delay ramps DOWN from (BASE_OFFSET + WINDOW) to BASE_OFFSET
      this.delayOffsetSource.offset.setTargetAtTime(BASE_OFFSET_SEC + WINDOW_SEC, now, 0.02);
      this.delayModGainA.gain.setTargetAtTime(-WINDOW_SEC, now, 0.02);
      this.delayModGainB.gain.setTargetAtTime(-WINDOW_SEC, now, 0.02);
    } else {
      // Shift DOWN: delay ramps UP from BASE_OFFSET to (BASE_OFFSET + WINDOW)
      this.delayOffsetSource.offset.setTargetAtTime(BASE_OFFSET_SEC, now, 0.02);
      this.delayModGainA.gain.setTargetAtTime(WINDOW_SEC, now, 0.02);
      this.delayModGainB.gain.setTargetAtTime(WINDOW_SEC, now, 0.02);
    }

    this.lfoSourceA.playbackRate.setTargetAtTime(rate, now, 0.02);
    this.lfoSourceB.playbackRate.setTargetAtTime(rate, now, 0.02);

    this.dryGain.gain.setTargetAtTime(0, now, 0.03);
    this.wetGain.gain.setTargetAtTime(1, now, 0.03);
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
      this.lfoSourceA?.stop();
      this.lfoSourceB?.stop();
      this.delayOffsetSource?.stop();
      this.lfoSourceA?.disconnect();
      this.lfoSourceB?.disconnect();
      this.delayOffsetSource?.disconnect();
      this.delayA?.disconnect();
      this.delayB?.disconnect();
      this.winGainA?.disconnect();
      this.winGainB?.disconnect();
      this.delayModGainA?.disconnect();
      this.delayModGainB?.disconnect();
    } catch {
      // Ignore teardown errors
    }
    this.disconnect();
    this._input = null;
    this._output = null;
    this.dryGain = null;
    this.wetGain = null;
    this.delayA = null;
    this.delayB = null;
    this.winGainA = null;
    this.winGainB = null;
    this.delayModGainA = null;
    this.delayModGainB = null;
    this.delayOffsetSource = null;
    this.lfoSourceA = null;
    this.lfoSourceB = null;
    this.ctx = null;
  }
}
