import type { Track } from '../types/library';
import { audioEngine } from './AudioEngine';

interface MediaSessionCallbacks {
  onPlay: () => void;
  onPause: () => void;
  onNext: () => void;
  onPrevious: () => void;
}

export function bindMediaSessionHandlers(cbs: MediaSessionCallbacks): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;

  const ms = navigator.mediaSession;
  try {
    ms.setActionHandler('play', cbs.onPlay);
    ms.setActionHandler('pause', cbs.onPause);
    ms.setActionHandler('nexttrack', cbs.onNext);
    ms.setActionHandler('previoustrack', cbs.onPrevious);
    ms.setActionHandler('seekto', (details) => {
      if (typeof details.seekTime === 'number') {
        audioEngine.seek(details.seekTime);
      }
    });
    ms.setActionHandler('seekforward', (details) => {
      const offset = typeof details.seekOffset === 'number' ? details.seekOffset : 10;
      const snap = audioEngine.getSnapshot();
      audioEngine.seek(snap.currentTime + offset);
    });
    ms.setActionHandler('seekbackward', (details) => {
      const offset = typeof details.seekOffset === 'number' ? details.seekOffset : 10;
      const snap = audioEngine.getSnapshot();
      audioEngine.seek(Math.max(0, snap.currentTime - offset));
    });
  } catch {
    // Some browsers/WebViews ignore unsupported action handlers
  }
}

export function updateMediaSessionMetadata(
  track: Track | null,
  coverUrl?: string
): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  try {
    if (!track) {
      navigator.mediaSession.metadata = null;
      return;
    }
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title,
      artist: track.artist,
      album: track.album,
      artwork: coverUrl ? [{ src: coverUrl, sizes: '512x512' }] : [],
    });
  } catch {
    // Ignore unsupported metadata errors
  }
}

export function updateMediaSessionState(
  isPlaying: boolean,
  currentTime: number,
  duration: number,
  playbackRate: number
): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  try {
    navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
    if (duration > 0 && Number.isFinite(duration) && Number.isFinite(currentTime)) {
      navigator.mediaSession.setPositionState({
        duration,
        playbackRate: Math.max(0.5, Math.min(2.0, playbackRate)),
        position: Math.max(0, Math.min(currentTime, duration)),
      });
    }
  } catch {
    // Ignore browsers without full setPositionState support
  }
}
