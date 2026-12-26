import { describe, expect, it } from 'vitest';
import { encodeAudioBufferToWav } from '../audio/exporter/wavEncoder';

function readAscii(view: DataView, offset: number, length: number): string {
  let out = '';
  for (let i = 0; i < length; i++) {
    out += String.fromCharCode(view.getUint8(offset + i));
  }
  return out;
}

function createMockAudioBuffer(
  sampleRate: number,
  left: Float32Array,
  right: Float32Array
): AudioBuffer {
  return {
    sampleRate,
    length: left.length,
    duration: left.length / sampleRate,
    numberOfChannels: 2,
    getChannelData(channel: number) {
      return channel === 0 ? left : right;
    },
    copyFromChannel() {
      throw new Error('Not implemented in mock');
    },
    copyToChannel() {
      throw new Error('Not implemented in mock');
    },
  } as unknown as AudioBuffer;
}

describe('encodeAudioBufferToWav', () => {
  it('produces a valid 16-bit stereo PCM WAV header and exact byte length', async () => {
    const sampleRate = 44100;
    const numFrames = 8;
    const left = new Float32Array([0, 0.5, 1.0, 1.5, -0.5, -1.0, -1.5, 0.25]);
    const right = new Float32Array([0, -0.25, 0.25, 0.75, -0.75, 0.5, -0.5, 0]);
    const mockBuffer = createMockAudioBuffer(sampleRate, left, right);

    const blob = encodeAudioBufferToWav(mockBuffer);
    expect(blob.type).toBe('audio/wav');

    const expectedByteLength = 44 + numFrames * 4;
    expect(blob.size).toBe(expectedByteLength);

    const arrayBuffer = await blob.arrayBuffer();
    const view = new DataView(arrayBuffer);

    expect(arrayBuffer.byteLength).toBe(expectedByteLength);
    expect(readAscii(view, 0, 4)).toBe('RIFF');
    expect(view.getUint32(4, true)).toBe(36 + numFrames * 4);
    expect(readAscii(view, 8, 4)).toBe('WAVE');

    // fmt sub-chunk
    expect(readAscii(view, 12, 4)).toBe('fmt ');
    expect(view.getUint32(16, true)).toBe(16); // PCM chunk size
    expect(view.getUint16(20, true)).toBe(1); // PCM format
    expect(view.getUint16(22, true)).toBe(2); // channels = 2
    expect(view.getUint32(24, true)).toBe(sampleRate);
    expect(view.getUint32(28, true)).toBe(sampleRate * 4); // byteRate
    expect(view.getUint16(32, true)).toBe(4); // blockAlign
    expect(view.getUint16(34, true)).toBe(16); // bitsPerSample = 16

    // data sub-chunk
    expect(readAscii(view, 36, 4)).toBe('data');
    expect(view.getUint32(40, true)).toBe(numFrames * 4);

    // Sample interleaving and clamping verification
    expect(view.getInt16(44, true)).toBe(0); // frame 0 L
    expect(view.getInt16(46, true)).toBe(0); // frame 0 R
    expect(view.getInt16(52, true)).toBe(0x7fff); // frame 2 L (1.0)
    expect(view.getInt16(56, true)).toBe(0x7fff); // frame 3 L (1.5 clamped to 1.0)
    expect(view.getInt16(64, true)).toBe(-0x8000); // frame 5 L (-1.0)
    expect(view.getInt16(68, true)).toBe(-0x8000); // frame 6 L (-1.5 clamped to -1.0)
  });

  it('caps output channels to 2 even if input has more channels', async () => {
    const numFrames = 4;
    const ch = new Float32Array([0, 0.2, -0.2, 0]);
    const multiChannelBuffer = {
      sampleRate: 48000,
      length: numFrames,
      duration: numFrames / 48000,
      numberOfChannels: 4,
      getChannelData: () => ch,
    } as unknown as AudioBuffer;

    const blob = encodeAudioBufferToWav(multiChannelBuffer);
    const view = new DataView(await blob.arrayBuffer());

    expect(blob.size).toBe(44 + numFrames * 4);
    expect(view.getUint16(22, true)).toBe(2);
    expect(view.getUint32(24, true)).toBe(48000);
  });
});
