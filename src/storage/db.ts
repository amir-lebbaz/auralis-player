import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  AudioBlobRecord,
  CoverBlobRecord,
  Playlist,
  Track,
} from '../types/library';

export const DB_NAME = 'pulse_oled_audio_db';
export const DB_VERSION = 2;

interface SettingRecord {
  key: string;
  value: unknown;
}

export interface LyricsRecord {
  trackId: string;
  rawText: string;
  isSynced: boolean;
  updatedAt: number;
}

export interface PlayHistoryRecord {
  id: string;
  trackId: string;
  startedAt: number;
  durationListenedSec: number;
  trackDurationSec: number;
  activePreset: string;
}

export interface AuralisDBSchema extends DBSchema {
  tracks: {
    key: string;
    value: Track;
    indexes: {
      by_dateAdded: number;
      by_title: string;
      by_artist: string;
      by_duration: number;
    };
  };
  audioBlobs: {
    key: string;
    value: AudioBlobRecord;
  };
  coverBlobs: {
    key: string;
    value: CoverBlobRecord;
  };
  playlists: {
    key: string;
    value: Playlist;
    indexes: {
      by_updatedAt: number;
    };
  };
  settings: {
    key: string;
    value: SettingRecord;
  };
  lyrics: {
    key: string;
    value: LyricsRecord;
  };
  playHistory: {
    key: string;
    value: PlayHistoryRecord;
    indexes: {
      by_trackId: string;
      by_startedAt: number;
    };
  };
}

let dbPromise: Promise<IDBPDatabase<AuralisDBSchema>> | null = null;

export function getDatabase(): Promise<IDBPDatabase<AuralisDBSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<AuralisDBSchema>(DB_NAME, DB_VERSION, {
      upgrade(db, oldVersion) {
        // v1 stores — strictly preserved with zero data loss on upgrade
        if (!db.objectStoreNames.contains('tracks')) {
          const trackStore = db.createObjectStore('tracks', { keyPath: 'id' });
          trackStore.createIndex('by_dateAdded', 'dateAdded');
          trackStore.createIndex('by_title', 'title');
          trackStore.createIndex('by_artist', 'artist');
          trackStore.createIndex('by_duration', 'duration');
        }

        if (!db.objectStoreNames.contains('audioBlobs')) {
          db.createObjectStore('audioBlobs', { keyPath: 'trackId' });
        }

        if (!db.objectStoreNames.contains('coverBlobs')) {
          db.createObjectStore('coverBlobs', { keyPath: 'id' });
        }

        if (!db.objectStoreNames.contains('playlists')) {
          const playlistStore = db.createObjectStore('playlists', { keyPath: 'id' });
          playlistStore.createIndex('by_updatedAt', 'updatedAt');
        }

        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings', { keyPath: 'key' });
        }

        // v2 stores (Phase 3): Lyrics + Offline Play History
        if (oldVersion < 2) {
          if (!db.objectStoreNames.contains('lyrics')) {
            db.createObjectStore('lyrics', { keyPath: 'trackId' });
          }

          if (!db.objectStoreNames.contains('playHistory')) {
            const historyStore = db.createObjectStore('playHistory', { keyPath: 'id' });
            historyStore.createIndex('by_trackId', 'trackId');
            historyStore.createIndex('by_startedAt', 'startedAt');
          }
        }
      },
    });
  }
  return dbPromise;
}
