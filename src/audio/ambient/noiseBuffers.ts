/**
 * Offline procedural stereo noise buffer generators (zero external MP3 assets).
 * All buffers are 4-6 seconds long with smooth edge crossfading for seamless looping.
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

/**
 * Cafe ambience: warm low conversational murmur + sparse soft ceramic cup/dish chime pulses.
 */
export function createCafeBuffer(ctx: BaseAudioContext, seconds = 6): AudioBuffer {
  const sr = ctx.sampleRate;
  const length = Math.floor(sr * seconds);
  const buffer = ctx.createBuffer(2, length, sr);

  for (let ch = 0; ch < 2; ch++) {
    const out = buffer.getChannelData(ch);
    let lp1 = 0;
    let lp2 = 0;
    let chimePhase = 0;
    let chimeEnv = 0;
    let chimeFreq = 2600;
    const modPhaseOffset = ch === 0 ? 0 : 1.7;

    for (let i = 0; i < length; i++) {
      const t = i / sr;
      const white = Math.random() * 2 - 1;

      // Layered warm murmur (soft low-mid chatter texture)
      lp1 = lp1 + 0.075 * (white - lp1);
      lp2 = lp2 + 0.018 * (lp1 - lp2);
      const chatterMod =
        0.55 +
        0.25 * Math.sin(2 * Math.PI * 0.42 * t + modPhaseOffset) +
        0.2 * Math.sin(2 * Math.PI * 1.15 * t + ch * 0.9);
      const murmur = (lp1 - lp2 * 0.65) * 1.45 * chatterMod;

      // Sparse soft porcelain/spoon chime pulses
      if (Math.random() < 0.000045 && chimeEnv < 0.01) {
        chimeEnv = 0.055 + Math.random() * 0.045;
        chimeFreq = 2100 + Math.random() * 1400;
        chimePhase = 0;
      }
      let chime = 0;
      if (chimeEnv > 0.0005) {
        chimePhase += (2 * Math.PI * chimeFreq) / sr;
        chime =
          (Math.sin(chimePhase) * 0.7 + Math.sin(chimePhase * 2.41) * 0.3) * chimeEnv;
        chimeEnv *= 0.9987;
      }

      out[i] = murmur + chime;
    }
  }
  applyLoopCrossfade(buffer, 0.16);
  return buffer;
}

/**
 * Train cabin: deep rhythmic rail clack pulses ("ba-dum ... ba-dum") over warm low-pass rumble.
 */
export function createTrainBuffer(ctx: BaseAudioContext, seconds = 6): AudioBuffer {
  const sr = ctx.sampleRate;
  const length = Math.floor(sr * seconds);
  const buffer = ctx.createBuffer(2, length, sr);
  const cycleSec = 1.5; // 4 rhythmic rail joints per 6s loop

  for (let ch = 0; ch < 2; ch++) {
    const out = buffer.getChannelData(ch);
    let brown = 0;
    let clackLp = 0;
    const chDelay = ch === 0 ? 0 : 0.012;

    for (let i = 0; i < length; i++) {
      const t = i / sr;
      const white = Math.random() * 2 - 1;
      brown = (brown + 0.025 * white) / 1.025;
      const rumble = brown * 1.75;

      // Rhythmic double rail-joint thud
      const pos = (t + chDelay) % cycleSec;
      const hit1 = Math.exp(-Math.pow((pos - 0.12) / 0.022, 2));
      const hit2 = Math.exp(-Math.pow((pos - 0.28) / 0.024, 2));
      const hit3 = Math.exp(-Math.pow((pos - 0.87) / 0.025, 2));
      const hit4 = Math.exp(-Math.pow((pos - 1.02) / 0.022, 2));
      const clackEnv = (hit1 + hit2 * 0.82 + hit3 * 0.95 + hit4 * 0.72) * 0.42;

      clackLp = clackLp + 0.18 * (white - clackLp);
      const clack = clackLp * clackEnv * 1.4;

      out[i] = rumble + clack;
    }
  }
  applyLoopCrossfade(buffer, 0.14);
  return buffer;
}

/**
 * Library room tone: ultra-soft hushed air + whisper-level paper rustle bursts.
 */
export function createLibraryBuffer(ctx: BaseAudioContext, seconds = 6): AudioBuffer {
  const sr = ctx.sampleRate;
  const length = Math.floor(sr * seconds);
  const buffer = ctx.createBuffer(2, length, sr);

  for (let ch = 0; ch < 2; ch++) {
    const out = buffer.getChannelData(ch);
    let tone = 0;
    let prev = 0;
    let rustleEnv = 0;

    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      // Very gentle warm room air
      tone = (tone + 0.015 * white) / 1.015;
      const roomTone = tone * 0.42;

      // Sparse whisper-level page turn / paper rustle
      if (Math.random() < 0.00008 && rustleEnv < 0.01) {
        rustleEnv = 0.045 + Math.random() * 0.055;
      }
      rustleEnv *= 0.9991;
      const hp = white - prev;
      prev = white;
      const rustle = rustleEnv > 0.001 ? hp * rustleEnv * 0.45 : 0;

      out[i] = roomTone + rustle;
    }
  }
  applyLoopCrossfade(buffer, 0.18);
  return buffer;
}

/**
 * Night ambience: gentle dark ambient cricket shimmer + soft evening breeze.
 */
export function createNightBuffer(ctx: BaseAudioContext, seconds = 6): AudioBuffer {
  const sr = ctx.sampleRate;
  const length = Math.floor(sr * seconds);
  const buffer = ctx.createBuffer(2, length, sr);

  for (let ch = 0; ch < 2; ch++) {
    const out = buffer.getChannelData(ch);
    let breeze = 0;
    const carrierFreqA = ch === 0 ? 4120 : 4290;
    const carrierFreqB = ch === 0 ? 3780 : 3910;
    const chirpRateA = ch === 0 ? 2.1 : 1.95;
    const chirpRateB = ch === 0 ? 1.35 : 1.5;

    for (let i = 0; i < length; i++) {
      const t = i / sr;
      const white = Math.random() * 2 - 1;

      // Soft warm evening breeze
      breeze = (breeze + 0.012 * white) / 1.012;
      const breezeSwell = 0.65 + 0.35 * Math.sin(2 * Math.PI * 0.18 * t + ch * 1.4);
      const eveningAir = breeze * 0.68 * breezeSwell;

      // Subtle rhythmic cricket shimmer (soft, never piercing)
      const pulseA = Math.pow(Math.max(0, Math.sin(2 * Math.PI * chirpRateA * t)), 8);
      const gateA = 0.5 + 0.5 * Math.sin(2 * Math.PI * 0.33 * t + ch);
      const cricketA = Math.sin(2 * Math.PI * carrierFreqA * t) * pulseA * gateA * 0.022;

      const pulseB = Math.pow(Math.max(0, Math.sin(2 * Math.PI * chirpRateB * t + 1.1)), 10);
      const gateB = 0.5 + 0.5 * Math.sin(2 * Math.PI * 0.21 * t + 2.2 - ch);
      const cricketB = Math.sin(2 * Math.PI * carrierFreqB * t) * pulseB * gateB * 0.014;

      out[i] = eveningAir + cricketA + cricketB;
    }
  }
  applyLoopCrossfade(buffer, 0.2);
  return buffer;
}
