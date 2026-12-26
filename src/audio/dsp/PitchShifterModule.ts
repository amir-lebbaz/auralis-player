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
 * STRICTLY LAZY:
 * ConstantSourceNode and AudioBufferSourceNode LFOs are NOT created or started
 * until the module is explicitly enabled (|semitones| >= 0.05 && !bypassed).
 * When disabled, sources are stopped, disconnected, and nulled out. Re-enabling
 * always creates fresh node instances (avoiding InvalidStateError).
 */
export class PitchShifterModule implements IDSPModule {
  readonly id = 'pitch-shifter';
  readonly name = 'Pitch Shifter';
  enabled = false;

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
  private splitterA: ChannelSplitterNode | null = null;
  private splitterB: ChannelSplitterNode | null = null;
  private delayOffsetSource: ConstantSourceNode | null = null;
  private lfoSourceA: AudioBufferSourceNode | null = null;
  private lfoSourceB: AudioBufferSourceNode | null = null;
  private tapBufA: AudioBuffer | null = null;
  private tapBufB: AudioBuffer | null = null;

  private baseLfoFreq = 1;
  private semitones = 0;
  private bypassed = false;
  private modRunning = false;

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

    dryGain.gain.value = 1;
    wetGain.gain.value = 0;

    input.connect(dryGain);
    dryGain.connect(output);
    wetGain.connect(output);

    this._input = input;
    this._output = output;
    this.dryGain = dryGain;
    this.wetGain = wetGain;

    this.applyParams();
  }

  private startModulators(): void {
    if (this.modRunning || !this.ctx || !this._input || !this.wetGain) return;
    const context = this.ctx;

    const delayA = context.createDelay(MAX_DELAY_SEC);
    const delayB = context.createDelay(MAX_DELAY_SEC);
    delayA.delayTime.value = 0;
    delayB.delayTime.value = 0;

    const winGainA = context.createGain();
    const winGainB = context.createGain();
    winGainA.gain.value = 0;
    winGainB.gain.value = 0;

    this._input.connect(delayA);
    delayA.connect(winGainA);
    winGainA.connect(this.wetGain);

    this._input.connect(delayB);
    delayB.connect(winGainB);
    winGainB.connect(this.wetGain);

    // Always instantiate fresh ConstantSourceNode & AudioBufferSourceNodes
    const offsetSource = context.createConstantSource();
    offsetSource.offset.value = BASE_OFFSET_SEC;
    offsetSource.connect(delayA.delayTime);
    offsetSource.connect(delayB.delayTime);
    offsetSource.start();

    if (!this.tapBufA) this.tapBufA = this.createTapBuffer(context, 0);
    if (!this.tapBufB) this.tapBufB = this.createTapBuffer(context, 0.5);

    const modGainA = context.createGain();
    modGainA.gain.value = WINDOW_SEC;
    const splitterA = context.createChannelSplitter(2);
    const lfoA = context.createBufferSource();
    lfoA.buffer = this.tapBufA;
    lfoA.loop = true;
    lfoA.playbackRate.value = 0;
    lfoA.connect(splitterA);
    splitterA.connect(modGainA, 0);
    modGainA.connect(delayA.delayTime);
    splitterA.connect(winGainA.gain, 1);
    lfoA.start();

    const modGainB = context.createGain();
    modGainB.gain.value = WINDOW_SEC;
    const splitterB = context.createChannelSplitter(2);
    const lfoB = context.createBufferSource();
    lfoB.buffer = this.tapBufB;
    lfoB.loop = true;
    lfoB.playbackRate.value = 0;
    lfoB.connect(splitterB);
    splitterB.connect(modGainB, 0);
    modGainB.connect(delayB.delayTime);
    splitterB.connect(winGainB.gain, 1);
    lfoB.start();

    this.delayA = delayA;
    this.delayB = delayB;
    this.winGainA = winGainA;
    this.winGainB = winGainB;
    this.delayModGainA = modGainA;
    this.delayModGainB = modGainB;
    this.splitterA = splitterA;
    this.splitterB = splitterB;
    this.delayOffsetSource = offsetSource;
    this.lfoSourceA = lfoA;
    this.lfoSourceB = lfoB;
    this.modRunning = true;
  }

  private stopModulators(): void {
    if (!this.modRunning) return;
    try {
      if (this._input && this.delayA) this._input.disconnect(this.delayA);
    } catch { /* no-op */ }
    try {
      if (this._input && this.delayB) this._input.disconnect(this.delayB);
    } catch { /* no-op */ }

    const stopAndDisconnect = (node: AudioScheduledSourceNode | null) => {
      if (!node) return;
      try { node.stop(); } catch { /* already stopped */ }
      try { node.disconnect(); } catch { /* no-op */ }
    };
    stopAndDisconnect(this.lfoSourceA);
    stopAndDisconnect(this.lfoSourceB);
    stopAndDisconnect(this.delayOffsetSource);

    const safeDisconnect = (node: AudioNode | null) => {
      if (!node) return;
      try { node.disconnect(); } catch { /* no-op */ }
    };
    safeDisconnect(this.delayA);
    safeDisconnect(this.delayB);
    safeDisconnect(this.winGainA);
    safeDisconnect(this.winGainB);
    safeDisconnect(this.delayModGainA);
    safeDisconnect(this.delayModGainB);
    safeDisconnect(this.splitterA);
    safeDisconnect(this.splitterB);

    this.delayA = null;
    this.delayB = null;
    this.winGainA = null;
    this.winGainB = null;
    this.delayModGainA = null;
    this.delayModGainB = null;
    this.splitterA = null;
    this.splitterB = null;
    this.delayOffsetSource = null;
    this.lfoSourceA = null;
    this.lfoSourceB = null;
    this.modRunning = false;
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
    if (!this.ctx || !this.dryGain || !this.wetGain) return;

    const now = this.ctx.currentTime;
    const isActive = this.enabled && !this.bypassed && Math.abs(this.semitones) >= 0.05;

    if (!isActive) {
      this.dryGain.gain.setTargetAtTime(1, now, 0.025);
      this.wetGain.gain.setTargetAtTime(0, now, 0.025);
      this.stopModulators();
      return;
    }

    this.startModulators();
    if (
      !this.delayModGainA ||
      !this.delayModGainB ||
      !this.delayOffsetSource ||
      !this.lfoSourceA ||
      !this.lfoSourceB
    ) {
      return;
    }

    const pitchRatio = Math.pow(2, this.semitones / 12);
    const slope = 1 - pitchRatio;
    const modFreq = Math.abs(slope) / WINDOW_SEC;
    const rate = modFreq / this.baseLfoFreq;

    if (pitchRatio > 1) {
      this.delayOffsetSource.offset.setTargetAtTime(BASE_OFFSET_SEC + WINDOW_SEC, now, 0.02);
      this.delayModGainA.gain.setTargetAtTime(-WINDOW_SEC, now, 0.02);
      this.delayModGainB.gain.setTargetAtTime(-WINDOW_SEC, now, 0.02);
    } else {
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
    try { this._input?.disconnect(); } catch { /* safe no-op */ }
    try { this._output?.disconnect(); } catch { /* safe no-op */ }
  }

  dispose(): void {
    this.stopModulators();
    this.disconnect();
    this._input = null;
    this._output = null;
    this.dryGain = null;
    this.wetGain = null;
    this.tapBufA = null;
    this.tapBufB = null;
    this.ctx = null;
  }
}
