import { getDatabase, type LyricsRecord } from '../storage/db';
import { parseLrc } from './lrcParser';

export async function getLyrics(trackId: string): Promise<LyricsRecord | undefined> {
  const db = await getDatabase();
  return db.get('lyrics', trackId);
}

export async function saveLyrics(trackId: string, rawText: string): Promise<LyricsRecord> {
  const db = await getDatabase();
  const parsed = parseLrc(rawText);
  const record: LyricsRecord = {
    trackId,
    rawText,
    isSynced: parsed.isSynced,
    updatedAt: Date.now(),
  };
  await db.put('lyrics', record);
  return record;
}

export async function deleteLyrics(trackId: string): Promise<void> {
  const db = await getDatabase();
  await db.delete('lyrics', trackId);
}
