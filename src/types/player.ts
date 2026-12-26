import type { RepeatMode } from './library';

export interface ABLoopState {
  pointA: number | null;
  pointB: number | null;
  enabled: boolean;
}

export interface PlayerSnapshot {
  currentTrackId: string | null;
  isPlaying: boolean;
  isLoading: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  playbackRate: number;
  repeatMode: RepeatMode;
  shuffle: boolean;
  abLoop: ABLoopState;
  error: string | null;
}

export interface ToastMessage {
  id: string;
  message: string;
  tone: 'info' | 'success' | 'error';
  actionLabel?: string;
  onAction?: () => void;
}
