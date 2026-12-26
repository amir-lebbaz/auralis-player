import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import {
  buildSmartPlaylists,
  computeAnalyticsSummary,
} from '../analytics/smartPlaylists';
import type { PlayHistoryRecord } from '../storage/db';
import type { Track } from '../types/library';

const DAY_MS = 24 * 60 * 60 * 1000;
const FIXED_NOW = new Date('2026-06-15T14:00:00.000Z').getTime();

function makeTrack(id: string, artist: string, dateAdded: number): Track {
  return {
    id,
    title: `Track ${id}`,
    artist,
    album: 'Test Album',
    duration: 200,
    mimeType: 'audio/mpeg',
    fileName: `${id}.mp3`,
    fileSize: 5_000_000,
    format: 'mp3',
    dateAdded,
    coverId: null,
    accentColor: '#00d4ff',
    gradientSeed: id,
  };
}

function makeHistory(
  id: string,
  trackId: string,
  startedAt: number,
  durationListenedSec: number,
  activePreset = 'Flat'
): PlayHistoryRecord {
  return {
    id,
    trackId,
    startedAt,
    durationListenedSec,
    trackDurationSec: 200,
    activePreset,
  };
}

describe('buildSmartPlaylists', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(FIXED_NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('builds most-played, recently-played, heavy-rotation, and forgotten-gems accurately', () => {
    const tracks: Track[] = [
      makeTrack('t1', 'Artist A', FIXED_NOW - 30 * DAY_MS), // played 3x recently
      makeTrack('t2', 'Artist B', FIXED_NOW - 30 * DAY_MS), // played 4x, but 20 days ago (forgotten gem!)
      makeTrack('t3', 'Artist A', FIXED_NOW - 20 * DAY_MS), // never played, added > 14d ago (forgotten gem!)
      makeTrack('t4', 'Artist C', FIXED_NOW - 2 * DAY_MS),  // never played, added 2d ago (NOT forgotten)
      makeTrack('t5', 'Artist B', FIXED_NOW - 5 * DAY_MS),  // played 1x 1h ago
    ];

    const history: PlayHistoryRecord[] = [
      // t2: 4 plays 20 days ago
      makeHistory('h1', 't2', FIXED_NOW - 20 * DAY_MS, 180, 'Bass Boost'),
      makeHistory('h2', 't2', FIXED_NOW - 20 * DAY_MS + 1000, 180, 'Bass Boost'),
      makeHistory('h3', 't2', FIXED_NOW - 20 * DAY_MS + 2000, 180, 'Bass Boost'),
      makeHistory('h4', 't2', FIXED_NOW - 20 * DAY_MS + 3000, 180, 'Bass Boost'),
      // t1: 3 plays in last 7 days
      makeHistory('h5', 't1', FIXED_NOW - 2 * DAY_MS, 200, 'Vocal'),
      makeHistory('h6', 't1', FIXED_NOW - 1 * DAY_MS, 200, 'Vocal'),
      makeHistory('h7', 't1', FIXED_NOW - 3 * 60 * 60 * 1000, 200, 'Flat'),
      // t5: 1 play 1 hour ago
      makeHistory('h8', 't5', FIXED_NOW - 1 * 60 * 60 * 1000, 120, 'Studio'),
      // Deleted track should be ignored
      makeHistory('h9', 'deleted-track', FIXED_NOW - 1000, 90, 'Flat'),
    ];

    const playlists = buildSmartPlaylists(tracks, history);
    const byId = Object.fromEntries(playlists.map((p) => [p.id, p]));

    expect(byId['most-played'].trackIds).toEqual(['t2', 't1', 't5']);
    expect(byId['recently-played'].trackIds).toEqual(['t5', 't1', 't2']);
    expect(byId['heavy-rotation'].trackIds).toEqual(['t1', 't5']);
    expect(byId['forgotten-gems'].trackIds).toEqual(['t2', 't3']);
  });
});

describe('computeAnalyticsSummary', () => {
  it('computes totals, topTracks, topArtists, peakHours, and mostUsedPreset', () => {
    const t1 = makeTrack('t1', 'Artist A', FIXED_NOW - 10 * DAY_MS);
    const t2 = makeTrack('t2', 'Artist A', FIXED_NOW - 10 * DAY_MS);
    const t3 = makeTrack('t3', 'Artist B', FIXED_NOW - 10 * DAY_MS);

    const morning = new Date(2026, 5, 10, 9, 15, 0).getTime();
    const evening = new Date(2026, 5, 10, 21, 30, 0).getTime();

    const history: PlayHistoryRecord[] = [
      makeHistory('h1', 't1', morning, 150, 'Night'),
      makeHistory('h2', 't1', evening, 200, 'Night'),
      makeHistory('h3', 't2', evening, 100, 'Studio'),
      makeHistory('h4', 't3', evening, 180, 'Night'),
    ];

    const summary = computeAnalyticsSummary([t1, t2, t3], history);

    expect(summary.totalPlays).toBe(4);
    expect(summary.totalListeningSec).toBe(630);
    expect(summary.topTracks.map((x) => ({ id: x.track.id, plays: x.plays, sec: x.listeningSec }))).toEqual([
      { id: 't1', plays: 2, sec: 350 },
      { id: 't3', plays: 1, sec: 180 },
      { id: 't2', plays: 1, sec: 100 },
    ]);
    expect(summary.topArtists).toEqual([
      { artist: 'Artist A', plays: 3, listeningSec: 450 },
      { artist: 'Artist B', plays: 1, listeningSec: 180 },
    ]);
    expect(summary.peakHours).toHaveLength(24);
    expect(summary.peakHours[9]).toBe(1);
    expect(summary.peakHours[21]).toBe(3);
    expect(summary.peakHours[0]).toBe(0);
    expect(summary.mostUsedPreset).toEqual({ preset: 'Night', count: 3 });
  });

  it('returns null mostUsedPreset and empty lists for empty history', () => {
    const summary = computeAnalyticsSummary([], []);

    expect(summary.totalPlays).toBe(0);
    expect(summary.totalListeningSec).toBe(0);
    expect(summary.topTracks).toEqual([]);
    expect(summary.topArtists).toEqual([]);
    expect(summary.peakHours).toEqual(new Array(24).fill(0));
    expect(summary.mostUsedPreset).toBeNull();
  });
});
