import type { IDSPModule } from '../types/dsp';

/**
 * Extensible DSP insertion bus sitting inside the Web Audio graph:
 *
 *   AudioSource -> DSPInsertBus.input -> [IDSPModule chain] -> DSPInsertBus.output -> MasterGain
 *
 * In Phase 1, the module list is intentionally empty and audio flows straight
 * through unity-gain input/output nodes (zero DSP overhead).
 * Phase 2 modules register into this bus without modifying AudioEngine.ts.
 */
export class DSPInsertBus {
  readonly input: GainNode;
  readonly output: GainNode;
  private readonly context: AudioContext;
  private modules: IDSPModule[] = [];

  constructor(context: AudioContext) {
    this.context = context;
    this.input = context.createGain();
    this.output = context.createGain();
    this.input.gain.value = 1;
    this.output.gain.value = 1;

    // Phase 1 default: clean unity-gain pass-through
    this.input.connect(this.output);
  }

  /** Register a Phase 2 DSP module and rewire the internal serial chain. */
  registerModule(module: IDSPModule): void {
    if (this.modules.some((m) => m.id === module.id)) return;
    module.connect(this.context);
    this.modules.push(module);
    this.rebuildChain();
  }

  /** Unregister and dispose a DSP module cleanly. */
  unregisterModule(id: string): void {
    const idx = this.modules.findIndex((m) => m.id === id);
    if (idx === -1) return;
    const [removed] = this.modules.splice(idx, 1);
    removed.disconnect();
    removed.dispose();
    this.rebuildChain();
  }

  /** Reorder registered modules without dropping audio graph continuity. */
  reorderModules(orderedIds: string[]): void {
    const lookup = new Map(this.modules.map((m) => [m.id, m]));
    const next: IDSPModule[] = [];
    for (const id of orderedIds) {
      const mod = lookup.get(id);
      if (mod) {
        next.push(mod);
        lookup.delete(id);
      }
    }
    for (const remaining of lookup.values()) {
      next.push(remaining);
    }
    this.modules = next;
    this.rebuildChain();
  }

  /** Return a readonly snapshot of currently registered modules. */
  getModules(): readonly IDSPModule[] {
    return this.modules;
  }

  /** Rewire the internal serial chain using only currently enabled modules. */
  rebuildChain(): void {
    try {
      this.input.disconnect();
    } catch {
      // Safe no-op if already disconnected
    }

    for (const mod of this.modules) {
      try {
        mod.output.disconnect();
      } catch {
        // Safe no-op
      }
    }

    const active = this.modules.filter((m) => m.enabled);
    if (active.length === 0) {
      this.input.connect(this.output);
      return;
    }

    let cursor: AudioNode = this.input;
    for (const mod of active) {
      cursor.connect(mod.input);
      cursor = mod.output;
    }
    cursor.connect(this.output);
  }

  dispose(): void {
    for (const mod of this.modules) {
      try {
        mod.disconnect();
        mod.dispose();
      } catch {
        // Ignore teardown errors
      }
    }
    this.modules = [];
    try {
      this.input.disconnect();
      this.output.disconnect();
    } catch {
      // Ignore teardown errors
    }
  }
}
