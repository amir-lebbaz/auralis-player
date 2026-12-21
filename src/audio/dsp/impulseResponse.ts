import type { ReverbPreset } from '../../types/studio';

const irCache = new Map<string, AudioBuffer>();

interface PresetProfile {
  defaultDecay: number;
  preDelaySec: number;
  dampingHz: number;
  stereoDecorrelation: number;
}

export const REVERB_PROFILES: Record<ReverbPreset, PresetProfile> = {
  room: {
    defaultDecay: 1.1,
    preDelaySec: 0.008,
    dampingHz: 6500,
    stereoDecorrelation: 0.35,
  },
  hall: {
    defaultDecay: 2.6,
    preDelaySec: 0.022,
    dampingHz: 4600,
    stereoDecorrelation: 0.72,
  },
  cathedral: {
    defaultDecay: 4.2,
    preDelaySec: 0.036,
    dampingHz: 3700,
    stereoDecorrelation: 0.92,
  },
  'deep-space': {
    defaultDecay: 5.8,
    preDelaySec: 0.055,
    dampingHz: 2600,
    stereoDecorrelation: 1.0,
  },
};

/**
 * Procedurally synthesize a stereo Convolution Reverb Impulse Response buffer
 * 100% offline with zero external audio files. Works identically on live
 * AudioContext and OfflineAudioContext.
 */
export function generateImpulseResponse(
  context: BaseAudioContext,
  preset: ReverbPreset,
  decaySec: number
): AudioBuffer {
  const safeDecay = Math.max(0.4, Math.min(6.0, Number(decaySec.toFixed(1))));
  const key = `${context.sampleRate}:${preset}:${safeDecay}`;
  const cached = irCache.get(key);
  if (cached) return cached;

  const profile = REVERB_PROFILES[preset];
  const sampleRate = context.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * safeDecay));
  const buffer = context.createBuffer(2, length, sampleRate);
  const preDelaySamples = Math.floor(profile.preDelaySec * sampleRate);

  // Simple one-pole low-pass damping coefficient for warm natural tails
  const rc = 1 / (2 * Math.PI * profile.dampingHz);
  const dt = 1 / sampleRate;
  const alpha = dt / (rc + dt);

  for (let ch = 0; ch < 2; ch++) {
    const channelData = buffer.getChannelData(ch);
    // Deterministic-ish seeded variation per channel for lush stereo width
    let seed = ch === 0 ? 133791 : 842173;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return (seed / 0xffffffff) * 2 - 1;
    };

    let lpPrev = 0;
    for (let i = 0; i < length; i++) {
      if (i < preDelaySamples) {
        channelData[i] = 0;
        continue;
      }
      const t = (i - preDelaySamples) / Math.max(1, length - preDelaySamples);
      // Smooth onset envelope avoids harsh transient click on convolution start
      const onset = Math.min(1, (i - preDelaySamples) / (sampleRate * 0.018));
      const envelope = onset * Math.pow(1 - t, preset === 'room' ? 2.4 : 2.9);

      const white = rand();
      // Subtle early reflections burst in first 90ms
      const earlyBoost =
        i - preDelaySamples < sampleRate * 0.09 && (i - preDelaySamples) % 733 === 0
          ? 0.45 * (1 - profile.stereoDecorrelation * 0.3)
          : 0;

      const raw = (white + earlyBoost) * envelope;
      lpPrev = lpPrev + alpha * (raw - lpPrev);
      channelData[i] = lpPrev * (ch === 1 ? 0.96 : 1.0);
    }
  }

  // Cap cache size to keep RAM small
  if (irCache.size > 16) {
    const oldestKey = irCache.keys().next().value;
    if (oldestKey) irCache.delete(oldestKey);
  }
  irCache.set(key, buffer);
  return buffer;
}
