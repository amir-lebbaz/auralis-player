export type AudioFormat = 'mp3' | 'wav' | 'flac' | 'ogg' | 'm4a' | 'unknown';

export type SortOption = 'dateAdded' | 'title' | 'artist' | 'duration';

export type NavTab = 'library' | 'playlists' | 'queue' | 'studio' | 'insights';

export interface Track {
  id: string;
  title: string;
  artist: string;
  album: string;
  duration: number;
  mimeType: string;
  fileName: string;
  fileSize: number;
  format: AudioFormat;
  dateAdded: number;
  coverId: string | null;
  accentColor: string;
  gradientSeed: string;
}

export interface AudioBlobRecord {
  trackId: string;
  blob: Blob;
}

export interface CoverBlobRecord {
  id: string;
  blob: Blob;
  mimeType: string;
  accentColor: string;
}

export interface Playlist {
  id: string;
  name: string;
  description?: string;
  trackIds: string[];
  createdAt: number;
  updatedAt: number;
}

export type RepeatMode = 'off' | 'one' | 'all';

export interface AppSettings {
  volume: number;
  muted: boolean;
  playbackRate: number;
  repeatMode: RepeatMode;
  shuffle: boolean;
  sidebarCollapsed: boolean;
  lastTrackId: string | null;
}

export const DEFAULT_SETTINGS: AppSettings = {
  volume: 0.85,
  muted: false,
  playbackRate: 1.0,
  repeatMode: 'off',
  shuffle: false,
  sidebarCollapsed: false,
  lastTrackId: null,
};

export const SUPPORTED_EXTENSIONS = ['mp3', 'wav', 'flac', 'ogg', 'm4a'] as const;
export const SUPPORTED_AUDIO_ACCEPT =
  '.mp3,.wav,.flac,.ogg,.m4a,audio/mpeg,audio/wav,audio/x-wav,audio/flac,audio/ogg,audio/mp4,audio/x-m4a';
