import { getDatabase } from './db';
import type { CoverBlobRecord, Track } from '../types/library';
import { objectUrlManager } from '../utils/objectUrlManager';

export async function getAllTracks(): Promise<Track[]> {
  const db = await getDatabase();
  const tracks = await db.getAll('tracks');
  return tracks.sort((a, b) => b.dateAdded - a.dateAdded);
}

export async function getTrackById(id: string): Promise<Track | undefined> {
  const db = await getDatabase();
  return db.get('tracks', id);
}

export async function saveTrackWithMedia(
  track: Track,
  audioBlob: Blob,
  coverRecord: CoverBlobRecord | null
): Promise<void> {
  const db = await getDatabase();
  const stores: ('tracks' | 'audioBlobs' | 'coverBlobs')[] = coverRecord
    ? ['tracks', 'audioBlobs', 'coverBlobs']
    : ['tracks', 'audioBlobs'];

  const tx = db.transaction(stores, 'readwrite');
  await tx.objectStore('tracks').put(track);
  await tx.objectStore('audioBlobs').put({ trackId: track.id, blob: audioBlob });
  if (coverRecord) {
    await tx.objectStore('coverBlobs').put(coverRecord);
  }
  await tx.done;
}

export async function getAudioBlob(trackId: string): Promise<Blob | undefined> {
  const db = await getDatabase();
  const record = await db.get('audioBlobs', trackId);
  return record?.blob;
}

export async function getCoverBlob(coverId: string): Promise<CoverBlobRecord | undefined> {
  const db = await getDatabase();
  return db.get('coverBlobs', coverId);
}

export async function getAllCoverBlobs(): Promise<CoverBlobRecord[]> {
  const db = await getDatabase();
  return db.getAll('coverBlobs');
}

export async function deleteTrack(track: Track): Promise<void> {
  const db = await getDatabase();
  const stores: ('tracks' | 'audioBlobs' | 'coverBlobs' | 'playlists')[] = [
    'tracks',
    'audioBlobs',
    'playlists',
  ];
  if (track.coverId) stores.push('coverBlobs');

  const tx = db.transaction(stores, 'readwrite');
  await tx.objectStore('tracks').delete(track.id);
  await tx.objectStore('audioBlobs').delete(track.id);
  if (track.coverId) {
    await tx.objectStore('coverBlobs').delete(track.coverId);
    objectUrlManager.revokeKey('covers', track.coverId);
  }

  // Clean deleted trackId from every playlist
  const playlistStore = tx.objectStore('playlists');
  const playlists = await playlistStore.getAll();
  for (const pl of playlists) {
    if (pl.trackIds.includes(track.id)) {
      await playlistStore.put({
        ...pl,
        trackIds: pl.trackIds.filter((id) => id !== track.id),
        updatedAt: Date.now(),
      });
    }
  }
  await tx.done;
}

export async function cleanupOrphanCoverBlobs(): Promise<number> {
  const db = await getDatabase();
  const tx = db.transaction(['tracks', 'coverBlobs'], 'readwrite');
  const tracks = await tx.objectStore('tracks').getAll();
  const referenced = new Set<string>();
  for (const track of tracks) {
    if (track.coverId) referenced.add(track.coverId);
  }

  const coverStore = tx.objectStore('coverBlobs');
  const coverKeys = await coverStore.getAllKeys();
  let removedCount = 0;

  for (const coverId of coverKeys) {
    if (!referenced.has(coverId)) {
      await coverStore.delete(coverId);
      objectUrlManager.revokeKey('covers', coverId);
      removedCount += 1;
    }
  }

  await tx.done;
  return removedCount;
}
