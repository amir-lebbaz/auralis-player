import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export type NativeMediaActionType =
  | 'play'
  | 'pause'
  | 'next'
  | 'prev'
  | 'seekto'
  | 'seekforward'
  | 'seekbackward'
  | 'becomingNoisy'
  | 'headsetConnected';

export interface NativeMediaActionEvent {
  action: NativeMediaActionType;
  positionSec?: number;
}

export interface NativePlaybackState {
  title: string;
  artist: string;
  album: string;
  coverPath?: string | null;
  isPlaying: boolean;
  positionSec: number;
  durationSec: number;
}

export interface PlaybackBridgePlugin {
  updateState(state: NativePlaybackState): Promise<void>;
  stopService(): Promise<void>;
  addListener(
    eventName: 'mediaAction',
    listenerFunc: (event: NativeMediaActionEvent) => void,
  ): Promise<PluginListenerHandle>;
}

const playbackBridgeWebFallback: PlaybackBridgePlugin = {
  async updateState() {
    // no-op on web
  },
  async stopService() {
    // no-op on web
  },
  async addListener() {
    return {
      remove: async () => {
        // no-op on web
      },
    };
  },
};

export const PlaybackBridge = registerPlugin<PlaybackBridgePlugin>('PlaybackBridge', {
  web: async () => playbackBridgeWebFallback,
});
