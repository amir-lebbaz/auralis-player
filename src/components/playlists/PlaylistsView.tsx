import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Clock,
  Disc3,
  Flame,
  Play,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useApp } from '../../state/AppContext';
import { buildSmartPlaylists, getAllPlayHistory, type SmartPlaylist } from '../../analytics';
import type { PlayHistoryRecord } from '../../storage/db';
import { CoverArt } from '../common/CoverArt';
import { BidiText } from '../common/BidiText';
import { formatTime } from '../../utils/format';

export const PlaylistsView: React.FC = () => {
  const {
    playlists,
    tracks,
    coverUrls,
    selectedPlaylistId,
    setSelectedPlaylistId,
    createPlaylist,
    deletePlaylist,
    playTrack,
    removeTrackFromPlaylist,
    reorderPlaylistTracks,
  } = useApp();

  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [creating, setCreating] = useState(false);
  const [history, setHistory] = useState<PlayHistoryRecord[]>([]);
  const [activeSmartId, setActiveSmartId] = useState<SmartPlaylist['id'] | null>(null);

  useEffect(() => {
    void getAllPlayHistory().then(setHistory);
  }, [tracks.length]);

  const trackMap = useMemo(() => new Map(tracks.map((t) => [t.id, t])), [tracks]);
  const smartPlaylists = useMemo(() => buildSmartPlaylists(tracks, history), [tracks, history]);

  const activeSmart = smartPlaylists.find((s) => s.id === activeSmartId) ?? null;
  const activePlaylist = playlists.find((p) => p.id === selectedPlaylistId) ?? null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    await createPlaylist(newName, newDesc);
    setNewName('');
    setNewDesc('');
    setCreating(false);
  };

  if (activeSmart) {
    const plTracks = activeSmart.trackIds
      .map((id) => trackMap.get(id))
      .filter((t): t is NonNullable<typeof t> => Boolean(t));

    return (
      <div className="px-4 sm:px-6 lg:px-8 py-5 max-w-5xl mx-auto w-full">
        <button
          type="button"
          onClick={() => setActiveSmartId(null)}
          className="flex items-center gap-1.5 text-xs font-medium text-[#8E8E98] hover:text-white mb-4 cursor-pointer"
        >
          <ArrowLeft size={14} />
          <span>Back to Playlists</span>
        </button>

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-white/8">
          <div>
            <span className="text-[10px] uppercase tracking-widest text-[var(--accent)] font-semibold">
              Smart Playlist
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold text-white mt-1">{activeSmart.name}</h1>
            <p className="text-xs text-[#8E8E98] mt-1">{activeSmart.description}</p>
          </div>
          {plTracks.length > 0 && (
            <button
              type="button"
              onClick={() =>
                void playTrack(
                  plTracks[0].id,
                  plTracks.map((t) => t.id)
                )
              }
              className="self-start sm:self-auto flex items-center gap-2 px-4 py-2 rounded-full bg-white text-[#050507] text-xs font-semibold cursor-pointer"
            >
              <Play size={14} fill="currentColor" />
              <span>Play All</span>
            </button>
          )}
        </div>

        {plTracks.length === 0 ? (
          <div className="mt-6 rounded-2xl bg-[#0E0E12] border border-white/8 p-10 text-center text-xs text-[#8E8E98]">
            No tracks qualify yet. Listen offline to auto-populate this smart playlist.
          </div>
        ) : (
          <div className="mt-4 rounded-2xl bg-[#0E0E12]/80 border border-white/8 divide-y divide-white/[0.06]">
            {plTracks.map((track) => (
              <button
                key={track.id}
                type="button"
                onClick={() =>
                  void playTrack(
                    track.id,
                    plTracks.map((t) => t.id)
                  )
                }
                className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-white/[0.04] text-left cursor-pointer"
              >
                <CoverArt
                  coverUrl={track.coverId ? coverUrls[track.coverId] : undefined}
                  seed={track.gradientSeed}
                  alt={track.title}
                  className="w-10 h-10 rounded-lg"
                  iconSize={15}
                />
                <div className="min-w-0 flex-1">
                  <BidiText as="div" className="text-sm font-semibold text-white truncate">
                    {track.title}
                  </BidiText>
                  <BidiText as="div" className="text-xs text-[#8E8E98] truncate">
                    {track.artist}
                  </BidiText>
                </div>
                <span className="text-xs tabular-nums text-[#5C5C66] shrink-0">
                  {formatTime(track.duration)}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (activePlaylist) {
    const plTracks = activePlaylist.trackIds
      .map((id) => trackMap.get(id))
      .filter((t): t is NonNullable<typeof t> => Boolean(t));

    return (
      <div className="px-4 sm:px-6 lg:px-8 py-5 max-w-5xl mx-auto w-full">
        <button
          type="button"
          onClick={() => setSelectedPlaylistId(null)}
          className="flex items-center gap-1.5 text-xs font-medium text-[#8E8E98] hover:text-white mb-4 cursor-pointer"
        >
          <ArrowLeft size={14} />
          <span>Back to Playlists</span>
        </button>

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-white/8">
          <div className="min-w-0">
            <BidiText as="h1" className="text-2xl sm:text-3xl font-bold text-white truncate">
              {activePlaylist.name}
            </BidiText>
            {activePlaylist.description && (
              <BidiText as="p" className="text-sm text-[#8E8E98] mt-1">
                {activePlaylist.description}
              </BidiText>
            )}
            <p className="text-xs text-[#5C5C66] mt-2">
              {plTracks.length} {plTracks.length === 1 ? 'track' : 'tracks'}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {plTracks.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  void playTrack(
                    plTracks[0].id,
                    plTracks.map((t) => t.id)
                  )
                }
                className="flex items-center gap-2 px-4 py-2 rounded-full bg-white text-[#050507] text-xs font-semibold hover:bg-white/90 transition cursor-pointer"
              >
                <Play size={14} fill="currentColor" />
                <span>Play All</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void deletePlaylist(activePlaylist.id)}
              className="p-2 rounded-full bg-white/6 hover:bg-rose-500/15 border border-white/10 text-[#8E8E98] hover:text-rose-300 transition cursor-pointer"
              aria-label="Delete playlist"
            >
              <Trash2 size={15} />
            </button>
          </div>
        </div>

        {plTracks.length === 0 ? (
          <div className="mt-6 rounded-2xl bg-[#0E0E12] border border-white/8 p-10 text-center">
            <p className="text-sm text-[#8E8E98]">This playlist has no tracks yet.</p>
          </div>
        ) : (
          <div className="mt-4 rounded-2xl bg-[#0E0E12]/80 border border-white/8 divide-y divide-white/[0.06]">
            {plTracks.map((track, idx) => (
              <div
                key={`${track.id}-${idx}`}
                className="flex items-center gap-3 px-3 sm:px-4 py-2.5 hover:bg-white/[0.04] transition"
              >
                <button
                  type="button"
                  onClick={() =>
                    void playTrack(
                      track.id,
                      plTracks.map((t) => t.id)
                    )
                  }
                  className="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer"
                >
                  <CoverArt
                    coverUrl={track.coverId ? coverUrls[track.coverId] : undefined}
                    seed={track.gradientSeed}
                    alt={track.title}
                    className="w-10 h-10 rounded-lg"
                    iconSize={15}
                  />
                  <div className="min-w-0 flex-1">
                    <BidiText as="div" className="text-sm font-semibold text-white truncate">
                      {track.title}
                    </BidiText>
                    <BidiText as="div" className="text-xs text-[#8E8E98] truncate">
                      {track.artist}
                    </BidiText>
                  </div>
                  <span className="text-xs tabular-nums text-[#5C5C66] shrink-0 hidden sm:inline">
                    {formatTime(track.duration)}
                  </span>
                </button>

                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => void reorderPlaylistTracks(activePlaylist.id, idx, idx - 1)}
                    aria-label="Move up"
                    className="p-1.5 rounded text-[#8E8E98] hover:text-white disabled:opacity-25 cursor-pointer"
                  >
                    <ArrowUp size={13} />
                  </button>
                  <button
                    type="button"
                    disabled={idx === plTracks.length - 1}
                    onClick={() => void reorderPlaylistTracks(activePlaylist.id, idx, idx + 1)}
                    aria-label="Move down"
                    className="p-1.5 rounded text-[#8E8E98] hover:text-white disabled:opacity-25 cursor-pointer"
                  >
                    <ArrowDown size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => void removeTrackFromPlaylist(activePlaylist.id, track.id)}
                    aria-label="Remove from playlist"
                    className="p-1.5 rounded text-[#8E8E98] hover:text-rose-300 cursor-pointer"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  const smartIcons = {
    'most-played': Flame,
    'recently-played': Clock,
    'heavy-rotation': Sparkles,
    'forgotten-gems': Disc3,
  };

  return (
    <div className="px-4 sm:px-6 lg:px-8 py-5 max-w-6xl mx-auto w-full space-y-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">Playlists</h1>
          <p className="text-xs sm:text-sm text-[#8E8E98] mt-1">
            Smart & custom collections stored offline in IndexedDB
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCreating((v) => !v)}
          className="shrink-0 flex items-center gap-1.5 px-4 py-2 rounded-full bg-white text-[#050507] text-xs font-semibold hover:bg-white/90 transition cursor-pointer"
        >
          <Plus size={15} />
          <span>New Playlist</span>
        </button>
      </div>

      {/* Auto-Updating Smart Playlists */}
      <section className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-widest text-[#8E8E98]">
          Smart Playlists
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {smartPlaylists.map((sp) => {
            const Icon = smartIcons[sp.id];
            return (
              <button
                key={sp.id}
                type="button"
                onClick={() => setActiveSmartId(sp.id)}
                className="flex flex-col items-start gap-2.5 p-4 rounded-2xl bg-[#0E0E12] border border-white/8 hover:border-[var(--accent)]/40 text-left transition cursor-pointer"
              >
                <div className="p-2 rounded-xl bg-[var(--accent)]/15 text-[var(--accent)]">
                  <Icon size={16} />
                </div>
                <div className="min-w-0 w-full">
                  <div className="text-sm font-semibold text-white truncate">{sp.name}</div>
                  <div className="text-[11px] text-[#8E8E98] mt-0.5 tabular-nums">
                    {sp.trackIds.length} {sp.trackIds.length === 1 ? 'track' : 'tracks'}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {creating && (
        <form
          onSubmit={(e) => void handleCreate(e)}
          className="rounded-2xl bg-[#0E0E12] border border-white/12 p-4 space-y-3"
        >
          <input
            type="text"
            dir="auto"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Playlist name (English / العربية)"
            autoFocus
            className="w-full h-10 px-3.5 rounded-xl bg-[#050507] border border-white/10 text-sm text-white placeholder:text-[#5C5C66] focus:outline-none focus:border-[var(--accent)]/60 bidi-text"
          />
          <input
            type="text"
            dir="auto"
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            placeholder="Optional description"
            className="w-full h-9 px-3.5 rounded-xl bg-[#050507] border border-white/10 text-xs text-white placeholder:text-[#5C5C66] focus:outline-none focus:border-[var(--accent)]/60 bidi-text"
          />
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreating(false)}
              className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-[#8E8E98] hover:text-white cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!newName.trim()}
              className="px-4 py-1.5 rounded-lg bg-[var(--accent)] text-[#050507] text-xs font-semibold disabled:opacity-40 cursor-pointer"
            >
              Create
            </button>
          </div>
        </form>
      )}

      {/* Custom Playlists */}
      <section className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-widest text-[#8E8E98]">
          Your Playlists
        </h2>
        {playlists.length === 0 ? (
          <div className="rounded-3xl bg-[#0E0E12] border border-white/8 p-10 text-center">
            <Disc3 size={34} className="mx-auto text-[#5C5C66] mb-3" />
            <p className="text-sm font-medium text-[#F5F5F7]">No playlists yet</p>
            <p className="text-xs text-[#8E8E98] mt-1">
              Create your first custom playlist to organize local tracks.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {playlists.map((pl) => {
              const firstTrack = pl.trackIds.map((id) => trackMap.get(id)).find(Boolean);
              return (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => setSelectedPlaylistId(pl.id)}
                  className="group flex items-center gap-4 p-4 rounded-2xl bg-[#0E0E12] border border-white/8 hover:border-[var(--accent)]/40 hover:bg-[#14141A] text-left transition cursor-pointer"
                >
                  <CoverArt
                    coverUrl={firstTrack?.coverId ? coverUrls[firstTrack.coverId] : undefined}
                    seed={firstTrack?.gradientSeed || pl.name}
                    alt={pl.name}
                    className="w-14 h-14 rounded-xl"
                    iconSize={20}
                  />
                  <div className="min-w-0 flex-1">
                    <BidiText as="div" className="text-sm font-semibold text-white truncate">
                      {pl.name}
                    </BidiText>
                    <div className="text-xs text-[#8E8E98] mt-0.5">
                      {pl.trackIds.length} {pl.trackIds.length === 1 ? 'track' : 'tracks'}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
