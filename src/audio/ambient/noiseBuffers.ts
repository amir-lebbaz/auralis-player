/**
 * Offline procedural stereo noise buffer generators (zero external MP3 assets).
 * All buffers are 4 seconds long with smooth edge crossfading for seamless looping.
 */

function applyLoopCrossfade(buffer: AudioBuffer, fadeSeconds = 0.08): void {
  const fadeSamples = Math.min(Math.floor(buffer.sampleRate * fadeSeconds), Math.floor(buffer.length / 4));
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < fadeSamples; i++) {
      const t = i / fadeSamples;
      const tailIdx = data.length - fadeSamples + i;
      data[i] = data[i] * t + data[tailIdx] * (1 - t);
    }
  }
}

export function createPinkNoiseBuffer(ctx: BaseAudioContext, seconds = 4): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);

  for (let ch = 0; ch < 2; ch++) {
    const out = buffer.getChannelData(ch);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.06;
      b6 = white * 0.115926;
    }
  }
  applyLoopCrossfade(buffer);
  return buffer;
}

export function createBrownNoiseBuffer(ctx: BaseAudioContext, seconds = 4): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);

  for (let ch = 0; ch < 2; ch++) {
    const out = buffer.getChannelData(ch);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      out[i] = last * 2.1;
    }
  }
  applyLoopCrossfade(buffer);
  return buffer;
}

export function createFireplaceBuffer(ctx: BaseAudioContext, seconds = 5): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);

  for (let ch = 0; ch < 2; ch++) {
    const out = buffer.getChannelData(ch);
    let last = 0;
    let crackleEnv = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      // Soft low hearth rumble
      last = (last + 0.03 * white) / 1.03;
      const rumble = last * 0.55;

      // Sparse stochastic crackle pops
      if (Math.random() < 0.0018) {
        crackleEnv = 0.55 + Math.random() * 0.45;
      }
      crackleEnv *= 0.965;
      const pop = crackleEnv > 0.02 ? (Math.random() * 2 - 1) * crackleEnv * 0.9 : 0;

      out[i] = rumble + pop;
    }
  }
  applyLoopCrossfade(buffer, 0.12);
  return buffer;
}
