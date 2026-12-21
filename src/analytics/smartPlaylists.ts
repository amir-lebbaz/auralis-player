import type { PlayHistoryRecord } from '../storage/db';
import type { Track } from '../types/library';

export interface SmartPlaylist {
  id: 'most-played' | 'recently-played' | 'heavy-rotation' | 'forgotten-gems';
  name: string;
  description: string;
  trackIds: string[];
}

export interface AnalyticsSummary {
  totalPlays: number;
  totalListeningSec: number;
  topTracks: Array<{ track: Track; plays: number; listeningSec: number }>;
  topArtists: Array<{ artist: string; plays: number; listeningSec: number }>;
  peakHours: number[]; // length 24
  mostUsedPreset: { preset: string; count: number } | null;
}

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const FOURTEEN_DAYS_MS = 14 * 24 * 60 * 60 * 1000;

export function buildSmartPlaylists(
  tracks: Track[],
  history: PlayHistoryRecord[]
): SmartPlaylist[] {
  const now = Date.now();
  const trackIdsSet = new Set(tracks.map((t) => t.id));

  const playCount = new Map<string, number>();
  const recent7Count = new Map<string, number>();
  const lastPlayed = new Map<string, number>();

  for (const h of history) {
    if (!trackIdsSet.has(h.trackId)) continue;
    playCount.set(h.trackId, (playCount.get(h.trackId) ?? 0) + 1);
    if (now - h.startedAt <= SEVEN_DAYS_MS) {
      recent7Count.set(h.trackId, (recent7Count.get(h.trackId) ?? 0) + 1);
    }
    const prevLast = lastPlayed.get(h.trackId) ?? 0;
    if (h.startedAt > prevLast) lastPlayed.set(h.trackId, h.startedAt);
  }

  const mostPlayed = [...playCount.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 50)
    .map(([id]) => id);

  const recentlyPlayed = [...lastPlayed.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 50)
    .map(([id]) => id);

  const heavyRotation = [...recent7Count.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 50)
    .map(([id]) => id);

  const forgottenGems = tracks
    .filter((t) => {
      const last = lastPlayed.get(t.id);
      if (last === undefined) return now - t.dateAdded > FOURTEEN_DAYS_MS;
      return now - last > FOURTEEN_DAYS_MS;
    })
    .map((t) => t.id)
    .slice(0, 50);

  return [
    {
      id: 'most-played',
      name: 'Most Played',
      description: 'Your all-time favorites stored offline',
      trackIds: mostPlayed,
    },
    {
      id: 'recently-played',
      name: 'Recently Played',
      description: 'Latest tracks you listened to',
      trackIds: recentlyPlayed,
    },
    {
      id: 'heavy-rotation',
      name: 'Heavy Rotation (7d)',
      description: 'Played most in the last 7 days',
      trackIds: heavyRotation,
    },
    {
      id: 'forgotten-gems',
      name: 'Forgotten Gems',
      description: 'Unplayed for more than 14 days',
      trackIds: forgottenGems,
    },
  ];
}

export function computeAnalyticsSummary(
  tracks: Track[],
  history: PlayHistoryRecord[]
): AnalyticsSummary {
  const trackMap = new Map(tracks.map((t) => [t.id, t]));
  const peakHours = new Array(24).fill(0);
  const trackStats = new Map<string, { plays: number; listeningSec: number }>();
  const artistStats = new Map<string, { plays: number; listeningSec: number }>();
  const presetStats = new Map<string, number>();

  let totalListeningSec = 0;

  for (const h of history) {
    totalListeningSec += h.durationListenedSec;
    const hour = new Date(h.startedAt).getHours();
    if (hour >= 0 && hour < 24) peakHours[hour] += 1;

    presetStats.set(h.activePreset, (presetStats.get(h.activePreset) ?? 0) + 1);

    const ts = trackStats.get(h.trackId) ?? { plays: 0, listeningSec: 0 };
    ts.plays += 1;
    ts.listeningSec += h.durationListenedSec;
    trackStats.set(h.trackId, ts);

    const tr = trackMap.get(h.trackId);
    if (tr) {
      const as = artistStats.get(tr.artist) ?? { plays: 0, listeningSec: 0 };
      as.plays += 1;
      as.listeningSec += h.durationListenedSec;
      artistStats.set(tr.artist, as);
    }
  }

  const topTracks = [...trackStats.entries()]
    .map(([id, stat]) => {
      const track = trackMap.get(id);
      return track ? { track, ...stat } : null;
    })
    .filter((v): v is NonNullable<typeof v> => v !== null)
    .sort((a, b) => b.plays - a.plays || b.listeningSec - a.listeningSec)
    .slice(0, 10);

  const topArtists = [...artistStats.entries()]
    .map(([artist, stat]) => ({ artist, ...stat }))
    .sort((a, b) => b.plays - a.plays || b.listeningSec - a.listeningSec)
    .slice(0, 8);

  const sortedPresets = [...presetStats.entries()].sort((a, b) => b[1] - a[1]);
  const mostUsedPreset =
    sortedPresets.length > 0 ? { preset: sortedPresets[0][0], count: sortedPresets[0][1] } : null;

  return {
    totalPlays: history.length,
    totalListeningSec,
    topTracks,
    topArtists,
    peakHours,
    mostUsedPreset,
  };
}
