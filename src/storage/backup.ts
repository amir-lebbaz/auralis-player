import { getDatabase, type LyricsRecord } from './db';
import { loadSettings, saveSettings } from './settingsRepository';
import { loadScanSettings, saveScanSettings } from './scanRepository';
import { DEFAULT_SETTINGS, type AppSettings, type Playlist, type ScanSettings } from '../types/library';

const BACKUP_FORMAT_VERSION = 1;

const STUDIO_STORAGE_KEYS = {
  dsp: 'auralis_studio_dsp_v1',
  ambient: 'auralis_studio_ambient_v1',
  customEq: 'auralis_studio_eq_custom_v1',
} as const;

export interface BackupPayload {
  version: number;
  exportedAt: string;
  app: string;
  settings: AppSettings;
  scanSettings: ScanSettings;
  studio: {
    dsp: unknown;
    ambient: unknown;
    customEqPresets: unknown;
  };
  playlists: Playlist[];
  lyrics: LyricsRecord[];
}

export interface BackupImportResult {
  playlists: number;
  lyrics: number;
  settingsRestored: boolean;
}

function readLocalJson(key: string): unknown {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as unknown) : null;
  } catch {
    return null;
  }
}

function writeLocalJson(key: string, value: unknown): void {
  if (typeof localStorage === 'undefined' || value === null || value === undefined) return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export async function exportBackupJson(): Promise<string> {
  const db = await getDatabase();
  const [settings, scanSettings, playlists, lyrics] = await Promise.all([
    loadSettings(),
    loadScanSettings(),
    db.getAll('playlists'),
    db.getAll('lyrics'),
  ]);

  const payload: BackupPayload = {
    version: BACKUP_FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    app: 'navsound-studio',
    settings,
    scanSettings,
    studio: {
      dsp: readLocalJson(STUDIO_STORAGE_KEYS.dsp),
      ambient: readLocalJson(STUDIO_STORAGE_KEYS.ambient),
      customEqPresets: readLocalJson(STUDIO_STORAGE_KEYS.customEq),
    },
    playlists,
    lyrics,
  };

  return JSON.stringify(payload, null, 2);
}

export async function importBackupJson(json: string): Promise<BackupImportResult> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new Error('Invalid backup JSON file.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Backup payload must be a JSON object.');
  }

  const data = parsed as Partial<BackupPayload>;
  const db = await getDatabase();
  let settingsRestored = false;

  if (data.settings && typeof data.settings === 'object') {
    await saveSettings({ ...DEFAULT_SETTINGS, ...data.settings });
    settingsRestored = true;
  }

  if (data.scanSettings && typeof data.scanSettings === 'object') {
    await saveScanSettings(data.scanSettings as ScanSettings);
    settingsRestored = true;
  }

  if (data.studio && typeof data.studio === 'object') {
    if (data.studio.dsp !== undefined && data.studio.dsp !== null) {
      writeLocalJson(STUDIO_STORAGE_KEYS.dsp, data.studio.dsp);
      settingsRestored = true;
    }
    if (data.studio.ambient !== undefined && data.studio.ambient !== null) {
      writeLocalJson(STUDIO_STORAGE_KEYS.ambient, data.studio.ambient);
      settingsRestored = true;
    }
    if (data.studio.customEqPresets !== undefined && data.studio.customEqPresets !== null) {
      writeLocalJson(STUDIO_STORAGE_KEYS.customEq, data.studio.customEqPresets);
      settingsRestored = true;
    }
  }

  let playlistsCount = 0;
  if (Array.isArray(data.playlists) && data.playlists.length > 0) {
    const tx = db.transaction('playlists', 'readwrite');
    for (const pl of data.playlists) {
      if (pl && typeof pl.id === 'string' && typeof pl.name === 'string' && Array.isArray(pl.trackIds)) {
        await tx.store.put({
          id: pl.id,
          name: pl.name.trim(),
          description: typeof pl.description === 'string' ? pl.description : undefined,
          trackIds: pl.trackIds.filter((id): id is string => typeof id === 'string'),
          createdAt: typeof pl.createdAt === 'number' ? pl.createdAt : Date.now(),
          updatedAt: typeof pl.updatedAt === 'number' ? pl.updatedAt : Date.now(),
        });
        playlistsCount += 1;
      }
    }
    await tx.done;
  }

  let lyricsCount = 0;
  if (Array.isArray(data.lyrics) && data.lyrics.length > 0) {
    const tx = db.transaction('lyrics', 'readwrite');
    for (const rec of data.lyrics) {
      if (rec && typeof rec.trackId === 'string' && typeof rec.rawText === 'string') {
        await tx.store.put({
          trackId: rec.trackId,
          rawText: rec.rawText,
          isSynced: Boolean(rec.isSynced),
          updatedAt: typeof rec.updatedAt === 'number' ? rec.updatedAt : Date.now(),
        });
        lyricsCount += 1;
      }
    }
    await tx.done;
  }

  return {
    playlists: playlistsCount,
    lyrics: lyricsCount,
    settingsRestored,
  };
}
