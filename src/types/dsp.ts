/**
 * Phase 2 DSP Module Contract.
 *
 * All real-time audio studio processors (10-Band EQ, Slowed+Reverb,
 * 8D Spatial Audio, Vocal Reducer, etc.) implement this interface and
 * register into AudioEngine.dspBus without modifying AudioEngine.ts.
 */
export interface IDSPModule {
  readonly id: string;
  readonly name: string;
  readonly input: AudioNode;
  readonly output: AudioNode;
  enabled: boolean;

  /** Allocate or bind AudioNodes against the active AudioContext. */
  connect(context: AudioContext): void;

  /** Disconnect internal input/output links cleanly. */
  disconnect(): void;

  /** Smoothly bypass or engage processing without tearing down the chain. */
  setBypass(bypass: boolean): void;

  /** Release any allocated buffers, oscillators, or resources. */
  dispose(): void;
}
