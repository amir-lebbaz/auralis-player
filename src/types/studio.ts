export type ReverbPreset = 'room' | 'hall' | 'cathedral' | 'deep-space';

export type QuickMoodPresetId = 'raw' | 'slowed-reverb' | 'nightcore' | 'lofi-study';

export type EQBandFrequency = 32 | 64 | 125 | 250 | 500 | 1000 | 2000 | 4000 | 8000 | 16000;

export const EQ_FREQUENCIES: readonly EQBandFrequency[] = [
  32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000,
] as const;

export const EQ_LABELS: readonly string[] = [
  '32', '64', '125', '250', '500', '1k', '2k', '4k', '8k', '16k',
] as const;

export interface EQPreset {
  id: string;
  name: string;
  gains: number[]; // length 10, -12 to +12 dB
  isCustom?: boolean;
}

export const BUILTIN_EQ_PRESETS: EQPreset[] = [
  { id: 'flat', name: 'Flat', gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { id: 'bass-boost', name: 'Bass Boost', gains: [7, 6, 4.5, 2.5, 0, -0.5, 0, 1, 1.5, 1.5] },
  { id: 'warm-study', name: 'Warm Study', gains: [2.5, 3, 2, 1.5, 0, -1, -1.5, -2.5, -3.5, -4] },
  { id: 'vocal-clarity', name: 'Vocal Clarity', gains: [-2, -1.5, -0.5, 1, 2.5, 4, 4.5, 2.5, 0.5, 0] },
  { id: 'deep-night', name: 'Deep Night', gains: [4.5, 3.5, 2, 0.5, -1, -1.5, -1, 0, 1.5, 2] },
  { id: 'electronic', name: 'Electronic', gains: [5.5, 4.5, 2, -1, -1.5, 0.5, 2, 3.5, 5, 5] },
];

export interface DSPSettings {
  masterBypass: boolean;
  activePresetId: QuickMoodPresetId | 'custom';
  playbackRate: number;
  preservePitch: boolean;
  reverbEnabled: boolean;
  reverbPreset: ReverbPreset;
  reverbMix: number; // 0 to 1
  reverbDecay: number; // 0.4 to 6.0 seconds
  eqEnabled: boolean;
  eqGains: number[]; // 10 bands, -12 to +12 dB
  eqPresetId: string;
  bassBoostDb: number; // 0 to 12 dB
  stereoWidth: number; // 0 (mono) to 2 (ultra-wide), 1 = normal
  spatial8DEnabled: boolean;
  spatial8DSpeed: number; // 0.05 to 0.8 Hz
  spatial8DDepth: number; // 0 to 1
  vocalReducerEnabled: boolean;
  vocalReducerIntensity: number; // 0 to 1
  crossfadeSec: number; // 0 to 8
  pitchSemitones: number; // -12 to 12
  replayGainEnabled: boolean;
  nightModeEnabled: boolean;
  customIrName: string | null;
}

export const DEFAULT_DSP_SETTINGS: DSPSettings = {
  masterBypass: false,
  activePresetId: 'raw',
  playbackRate: 1.0,
  preservePitch: true,
  reverbEnabled: false,
  reverbPreset: 'hall',
  reverbMix: 0.35,
  reverbDecay: 2.6,
  eqEnabled: true,
  eqGains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  eqPresetId: 'flat',
  bassBoostDb: 0,
  stereoWidth: 1.0,
  spatial8DEnabled: false,
  spatial8DSpeed: 0.18,
  spatial8DDepth: 0.78,
  vocalReducerEnabled: false,
  vocalReducerIntensity: 0.8,
  crossfadeSec: 0,
  pitchSemitones: 0,
  replayGainEnabled: false,
  nightModeEnabled: false,
  customIrName: null,
};

export interface AmbientSettings {
  masterVolume: number; // 0 to 1
  muted: boolean;
  playSolo: boolean;
  rain: number;
  brownNoise: number;
  pinkNoise: number;
  fireplace: number;
  wind: number;
  cafe: number;
  ocean: number;
  train: number;
  library: number;
  night: number;
}

export const DEFAULT_AMBIENT_SETTINGS: AmbientSettings = {
  masterVolume: 0.55,
  muted: false,
  playSolo: false,
  rain: 0,
  brownNoise: 0,
  pinkNoise: 0,
  fireplace: 0,
  wind: 0,
  cafe: 0,
  ocean: 0,
  train: 0,
  library: 0,
  night: 0,
};

export type IsolationMode = 'off' | 'adaptive' | 'manual';

export interface IsolationSettings {
  mode: IsolationMode;
  sensitivity: number; // threshold dB-like scale 0 to 1 (higher = reacts sooner)
  maxCeiling: number; // 0 to 1 max masking noise level
  manualLevel: number; // 0 to 1 used in manual mode
}

export const DEFAULT_ISOLATION_SETTINGS: IsolationSettings = {
  mode: 'off',
  sensitivity: 0.55,
  maxCeiling: 0.65,
  manualLevel: 0.35,
};

export interface IsolationTelemetry {
  mode: IsolationMode;
  ambientDb: number; // -80 to 0 dBFS approx
  maskingLevel: number; // 0 to 1 active masking output
  micActive: boolean;
  error: string | null;
}

export type StudioTab = 'fx' | 'eq' | 'atmosphere' | 'isolation';
