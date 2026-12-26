import { Capacitor, registerPlugin } from '@capacitor/core';

export interface NativeAudioTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  duration: number; // seconds
  folderName: string;
  filePath: string;
  contentUri: string;
  albumArtPath: string | null; // path to 256px WebP in cacheDir or null
  size: number; // bytes
  dateAdded: number; // epoch ms
  bitrate: number; // kbps
  mimeType: string;
}

export interface ScanOptions {
  minDurationSec: number;
  excludedFolders: string[];
}

export interface PermissionStatus {
  granted: boolean;
  status?: 'granted' | 'denied' | 'prompt';
}

export interface MediaLibraryPlugin {
  checkPermission(): Promise<PermissionStatus>;
  requestPermission(): Promise<PermissionStatus>;
  scanAudio(options: ScanOptions): Promise<{ tracks: NativeAudioTrack[] }>;
}

const mediaLibraryWebFallback: MediaLibraryPlugin = {
  async checkPermission() {
    return { granted: false, status: 'denied' };
  },
  async requestPermission() {
    return { granted: false, status: 'denied' };
  },
  async scanAudio() {
    return { tracks: [] };
  },
};

export const MediaLibrary = registerPlugin<MediaLibraryPlugin>('MediaLibrary', {
  web: async () => mediaLibraryWebFallback,
});

export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export function toWebAudioSrc(path: string): string {
  if (!path) return '';
  return Capacitor.convertFileSrc(path);
}
