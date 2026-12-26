import { getDatabase } from './db';
import {
  DEFAULT_SCAN_SETTINGS,
  type QueueState,
  type ScanSettings,
} from '../types/library';

const SCAN_SETTINGS_KEY = 'scan_settings_v1';
const QUEUE_STATE_KEY = 'queue_state_v1';

const EMPTY_QUEUE_STATE: QueueState = {
  trackIds: [],
  currentTrackId: null,
  currentIndex: -1,
};

export async function loadScanSettings(): Promise<ScanSettings> {
  try {
    const db = await getDatabase();
    const record = await db.get('scanSettings', SCAN_SETTINGS_KEY);
    if (!record || typeof record.value !== 'object' || !record.value) {
      return {
        ...DEFAULT_SCAN_SETTINGS,
        excludedFolders: [...DEFAULT_SCAN_SETTINGS.excludedFolders],
      };
    }
    const val = record.value;
    return {
      minDurationSec:
        typeof val.minDurationSec === 'number' && Number.isFinite(val.minDurationSec)
          ? Math.max(0, val.minDurationSec)
          : DEFAULT_SCAN_SETTINGS.minDurationSec,
      excludedFolders: Array.isArray(val.excludedFolders)
        ? val.excludedFolders.filter((f): f is string => typeof f === 'string')
        : [...DEFAULT_SCAN_SETTINGS.excludedFolders],
      autoPlayOnConnect:
        typeof val.autoPlayOnConnect === 'boolean'
          ? val.autoPlayOnConnect
          : DEFAULT_SCAN_SETTINGS.autoPlayOnConnect,
    };
  } catch {
    return {
      ...DEFAULT_SCAN_SETTINGS,
      excludedFolders: [...DEFAULT_SCAN_SETTINGS.excludedFolders],
    };
  }
}

export async function saveScanSettings(settings: ScanSettings): Promise<void> {
  const db = await getDatabase();
  const sanitized: ScanSettings = {
    minDurationSec: Math.max(0, Number.isFinite(settings.minDurationSec) ? settings.minDurationSec : 0),
    excludedFolders: settings.excludedFolders.map((f) => f.trim()).filter(Boolean),
    autoPlayOnConnect: Boolean(settings.autoPlayOnConnect),
  };
  await db.put('scanSettings', { key: SCAN_SETTINGS_KEY, value: sanitized });
}

export async function loadQueueState(): Promise<QueueState> {
  try {
    const db = await getDatabase();
    const record = await db.get('queueState', QUEUE_STATE_KEY);
    if (!record || typeof record.value !== 'object' || !record.value) {
      return { ...EMPTY_QUEUE_STATE };
    }
    const val = record.value;
    const trackIds = Array.isArray(val.trackIds)
      ? val.trackIds.filter((id): id is string => typeof id === 'string')
      : [];
    const currentTrackId = typeof val.currentTrackId === 'string' ? val.currentTrackId : null;
    const currentIndex =
      typeof val.currentIndex === 'number' && Number.isInteger(val.currentIndex)
        ? val.currentIndex
        : -1;
    return { trackIds, currentTrackId, currentIndex };
  } catch {
    return { ...EMPTY_QUEUE_STATE };
  }
}

export async function saveQueueState(state: QueueState): Promise<void> {
  const db = await getDatabase();
  await db.put('queueState', {
    key: QUEUE_STATE_KEY,
    value: {
      trackIds: [...state.trackIds],
      currentTrackId: state.currentTrackId,
      currentIndex: state.currentIndex,
    },
  });
}

export async function saveResumePosition(trackId: string, positionSec: number): Promise<void> {
  if (!trackId) return;
  const safePos = Number.isFinite(positionSec) ? Math.max(0, positionSec) : 0;
  const db = await getDatabase();
  await db.put('resumePositions', {
    trackId,
    positionSec: safePos,
    updatedAt: Date.now(),
  });
}

export async function loadAllResumePositions(): Promise<Record<string, number>> {
  try {
    const db = await getDatabase();
    const records = await db.getAll('resumePositions');
    const result: Record<string, number> = {};
    for (const rec of records) {
      if (rec.trackId && Number.isFinite(rec.positionSec) && rec.positionSec >= 0) {
        result[rec.trackId] = rec.positionSec;
      }
    }
    return result;
  } catch {
    return {};
  }
}

export async function clearResumePosition(trackId: string): Promise<void> {
  if (!trackId) return;
  const db = await getDatabase();
  await db.delete('resumePositions', trackId);
}
