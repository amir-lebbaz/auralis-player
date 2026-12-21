import type { AmbientSettings, DSPSettings } from '../../types/studio';
import { EQ_FREQUENCIES } from '../../types/studio';
import { generateImpulseResponse } from '../dsp/impulseResponse';
import {
  createBrownNoiseBuffer,
  createFireplaceBuffer,
  createPinkNoiseBuffer,
} from '../ambient/noiseBuffers';
import { encodeAudioBufferToWav } from './wavEncoder';

export interface ExportFXOptions {
  audioBlob: Blob;
  trackTitle: string;
  startSec: number;
  endSec: number;
  dsp: DSPSettings;
  ambient: AmbientSettings;
  includeAmbient: boolean;
  onProgress?: (pct: number, label: string) => void;
}

export interface ExportFXResult {
  blob: Blob;
  fileName: string;
  durationSec: number;
}

function sanitizeFileName(name: string): string {
  return name.replace(/[<>:"/\\|?*]+/g, '').replace(/\s+/g, '_').slice(0, 64) || 'Track';
}

/**
 * Offline FX Clip Exporter using OfflineAudioContext.
 * Mirrors active Phase 2 DSP chain (Playback Rate, Vocal Reducer, 10-Band EQ + Bass Boost,
 * Procedural Convolution Reverb, Master Limiter, and optional Ambient Mixer layers)
 * and releases decoded AudioBuffer references immediately after encoding.
 */
export async function exportTrackWithFX(opts: ExportFXOptions): Promise<ExportFXResult> {
  const { audioBlob, trackTitle, dsp, ambient, includeAmbient, onProgress } = opts;

  onProgress?.(10, 'Decoding local audio buffer...');
  const arrayBuffer = await audioBlob.arrayBuffer();
  const decodeCtx = new AudioContext();
  let sourceBuffer: AudioBuffer | null = await decodeCtx.decodeAudioData(arrayBuffer);
  await decodeCtx.close();

  const sampleRate = sourceBuffer.sampleRate;
  const safeStart = Math.max(0, Math.min(opts.startSec, sourceBuffer.duration - 0.1));
  const safeEnd = Math.max(safeStart + 0.1, Math.min(opts.endSec, sourceBuffer.duration));
  const sliceDuration = safeEnd - safeStart;

  const rate = dsp.masterBypass ? 1.0 : Math.max(0.5, Math.min(2.0, dsp.playbackRate));
  const reverbTail =
    !dsp.masterBypass && dsp.reverbEnabled && dsp.reverbMix > 0.01
      ? Math.min(dsp.reverbDecay, 4.0) * 0.65
      : 0;
  const outDuration = sliceDuration / rate + reverbTail;
  const totalFrames = Math.ceil(outDuration * sampleRate);

  onProgress?.(35, 'Building offline DSP graph...');
  const offline = new OfflineAudioContext(2, totalFrames, sampleRate);

  // Slice source audio into a temporary AudioBuffer for clean offset playback
  const startFrame = Math.floor(safeStart * sampleRate);
  const sliceFrames = Math.max(1, Math.floor(sliceDuration * sampleRate));
  const sliced = offline.createBuffer(2, sliceFrames, sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const srcCh = sourceBuffer.getChannelData(Math.min(ch, sourceBuffer.numberOfChannels - 1));
    const dstCh = sliced.getChannelData(ch);
    dstCh.set(srcCh.subarray(startFrame, Math.min(srcCh.length, startFrame + sliceFrames)));
  }

  // Release full decoded sourceBuffer reference right away
  sourceBuffer = null;

  const src = offline.createBufferSource();
  src.buffer = sliced;
  src.playbackRate.value = rate;

  let cursor: AudioNode = src;

  if (!dsp.masterBypass) {
    // 1. Vocal Reducer
    if (dsp.vocalReducerEnabled && dsp.vocalReducerIntensity > 0.01) {
      const vrOut = offline.createGain();
      const dry = offline.createGain();
      const wet = offline.createGain();
      dry.gain.value = 1 - dsp.vocalReducerIntensity;
      wet.gain.value = dsp.vocalReducerIntensity;

      const bassLP = offline.createBiquadFilter();
      bassLP.type = 'lowpass';
      bassLP.frequency.value = 180;

      const highHP = offline.createBiquadFilter();
      highHP.type = 'highpass';
      highHP.frequency.value = 180;

      const splitter = offline.createChannelSplitter(2);
      const merger = offline.createChannelMerger(2);
      const invR = offline.createGain();
      invR.gain.value = -1;
      const invL = offline.createGain();
      invL.gain.value = -1;

      cursor.connect(dry).connect(vrOut);
      cursor.connect(bassLP).connect(wet);
      cursor.connect(highHP).connect(splitter);

      splitter.connect(merger, 0, 0);
      splitter.connect(invR, 1).connect(merger, 0, 0);
      splitter.connect(invL, 0).connect(merger, 0, 1);
      splitter.connect(merger, 1, 1);

      const trim = offline.createGain();
      trim.gain.value = 0.72;
      merger.connect(trim).connect(wet).connect(vrOut);
      cursor = vrOut;
    }

    // 2. Bass Boost + 10-Band EQ
    if (dsp.bassBoostDb > 0.01) {
      const shelf = offline.createBiquadFilter();
      shelf.type = 'lowshelf';
      shelf.frequency.value = 95;
      shelf.gain.value = dsp.bassBoostDb;
      cursor.connect(shelf);
      cursor = shelf;
    }

    if (dsp.eqEnabled) {
      EQ_FREQUENCIES.forEach((freq, idx) => {
        const gainDb = dsp.eqGains[idx] ?? 0;
        if (Math.abs(gainDb) < 0.05) return;
        const f = offline.createBiquadFilter();
        f.type = idx === 0 ? 'lowshelf' : idx === EQ_FREQUENCIES.length - 1 ? 'highshelf' : 'peaking';
        f.frequency.value = freq;
        f.Q.value = idx === 0 || idx === EQ_FREQUENCIES.length - 1 ? 0.707 : 1.41;
        f.gain.value = gainDb;
        cursor.connect(f);
        cursor = f;
      });
    }

    // 3. Convolution Reverb
    if (dsp.reverbEnabled && dsp.reverbMix > 0.01) {
      const revOut = offline.createGain();
      const dry = offline.createGain();
      const wet = offline.createGain();
      dry.gain.value = 1 - dsp.reverbMix * 0.45;
      wet.gain.value = dsp.reverbMix;

      const conv = offline.createConvolver();
      conv.buffer = generateImpulseResponse(offline, dsp.reverbPreset, dsp.reverbDecay);

      cursor.connect(dry).connect(revOut);
      cursor.connect(conv).connect(wet).connect(revOut);
      cursor = revOut;
    }
  }

  // Master Limiter
  const limiter = offline.createDynamicsCompressor();
  limiter.threshold.value = -2.0;
  limiter.knee.value = 6;
  limiter.ratio.value = 12;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.15;

  cursor.connect(limiter).connect(offline.destination);

  // Optional Ambient Mixer Layers
  if (includeAmbient && !ambient.muted && ambient.masterVolume > 0.01) {
    const ambGain = offline.createGain();
    ambGain.gain.value = ambient.masterVolume;
    ambGain.connect(offline.destination);

    const addLoopLayer = (buf: AudioBuffer, level: number, filterHz?: number, type: BiquadFilterType = 'bandpass') => {
      if (level <= 0.01) return;
      const s = offline.createBufferSource();
      s.buffer = buf;
      s.loop = true;
      const g = offline.createGain();
      g.gain.value = level * 0.85;
      if (filterHz) {
        const f = offline.createBiquadFilter();
        f.type = type;
        f.frequency.value = filterHz;
        s.connect(f).connect(g).connect(ambGain);
      } else {
        s.connect(g).connect(ambGain);
      }
      s.start(0);
    };

    const pink = createPinkNoiseBuffer(offline, 4);
    const brown = createBrownNoiseBuffer(offline, 4);
    addLoopLayer(pink, ambient.rain, 1650, 'bandpass');
    addLoopLayer(brown, ambient.brownNoise, 540, 'lowpass');
    addLoopLayer(pink, ambient.pinkNoise);
    if (ambient.fireplace > 0.01) {
      addLoopLayer(createFireplaceBuffer(offline, 5), ambient.fireplace, 140, 'highpass');
    }
    addLoopLayer(pink, ambient.wind, 420, 'bandpass');
  }

  src.start(0);

  onProgress?.(65, 'Rendering audio offline...');
  let rendered: AudioBuffer | null = await offline.startRendering();

  onProgress?.(90, 'Encoding 16-bit PCM .wav...');
  const wavBlob = encodeAudioBufferToWav(rendered);
  rendered = null; // Release RAM immediately

  onProgress?.(100, 'Complete');
  const presetLabel = dsp.masterBypass ? 'Raw' : dsp.activePresetId;
  const fileName = `${sanitizeFileName(trackTitle)}_[${sanitizeFileName(presetLabel)}].wav`;

  return {
    blob: wavBlob,
    fileName,
    durationSec: outDuration,
  };
}
