import type { Track } from '../types/library';

export function exportPlaylistToM3U(playlistName: string, tracks: Track[]): string {
  const lines: string[] = ['#EXTM3U'];
  const cleanName = playlistName.trim();
  if (cleanName) {
    lines.push(`#PLAYLIST:${cleanName}`);
  }

  for (const track of tracks) {
    const duration = Number.isFinite(track.duration) ? Math.max(-1, Math.round(track.duration)) : -1;
    const artist = track.artist?.trim() || 'Unknown Artist';
    const title = track.title?.trim() || track.fileName || 'Untitled';
    lines.push(`#EXTINF:${duration},${artist} - ${title}`);
    lines.push(track.filePath || track.fileName);
  }

  return lines.join('\n') + '\n';
}

export function parseM3U(content: string): string[] {
  const entries: string[] = [];
  const rawLines = content.split(/\r?\n/);

  for (const raw of rawLines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) {
      continue;
    }
    entries.push(line);
  }

  return entries;
}
