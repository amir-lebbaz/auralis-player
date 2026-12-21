import { getDatabase, type PlayHistoryRecord } from '../storage/db';
import { generateId } from '../utils/format';

/**
 * Valid play threshold: at least 30 seconds OR >= 50% of the track length.
 */
export function isValidPlay(durationListenedSec: number, trackDurationSec: number): boolean {
  if (durationListenedSec <= 0) return false;
  if (durationListenedSec >= 30) return true;
  if (trackDurationSec > 0 && durationListenedSec >= trackDurationSec * 0.5) return true;
  return false;
}

export async function recordPlayEvent(
  trackId: string,
  startedAt: number,
  durationListenedSec: number,
  trackDurationSec: number,
  activePreset: string
): Promise<boolean> {
  if (!isValidPlay(durationListenedSec, trackDurationSec)) return false;

  const db = await getDatabase();
  const record: PlayHistoryRecord = {
    id: generateId(),
    trackId,
    startedAt,
    durationListenedSec: Math.round(durationListenedSec),
    trackDurationSec: Math.round(trackDurationSec),
    activePreset: activePreset || 'raw',
  };
  await db.put('playHistory', record);
  return true;
}

export async function getAllPlayHistory(): Promise<PlayHistoryRecord[]> {
  const db = await getDatabase();
  const all = await db.getAll('playHistory');
  return all.sort((a, b) => b.startedAt - a.startedAt);
}

/** Clears ONLY playHistory — never touches tracks, covers, playlists, or lyrics. */
export async function resetPlayHistory(): Promise<void> {
  const db = await getDatabase();
  await db.clear('playHistory');
}
