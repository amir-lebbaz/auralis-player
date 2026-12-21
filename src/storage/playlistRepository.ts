import { getDatabase } from './db';
import type { Playlist } from '../types/library';
import { generateId } from '../utils/format';

export async function getAllPlaylists(): Promise<Playlist[]> {
  const db = await getDatabase();
  const list = await db.getAll('playlists');
  return list.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function createPlaylist(
  name: string,
  description = '',
  initialTrackIds: string[] = []
): Promise<Playlist> {
  const db = await getDatabase();
  const now = Date.now();
  const playlist: Playlist = {
    id: generateId(),
    name: name.trim(),
    description: description.trim() || undefined,
    trackIds: [...new Set(initialTrackIds)],
    createdAt: now,
    updatedAt: now,
  };
  await db.put('playlists', playlist);
  return playlist;
}

export async function updatePlaylist(playlist: Playlist): Promise<Playlist> {
  const db = await getDatabase();
  const updated: Playlist = {
    ...playlist,
    name: playlist.name.trim(),
    updatedAt: Date.now(),
  };
  await db.put('playlists', updated);
  return updated;
}

export async function deletePlaylist(id: string): Promise<void> {
  const db = await getDatabase();
  await db.delete('playlists', id);
}
