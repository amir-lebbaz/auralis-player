import React from 'react';
import { ListPlus, Pause, Play, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../../state/AppContext';
import { CoverArt } from '../common/CoverArt';
import { BidiText } from '../common/BidiText';
import { EmptyLibraryState } from './EmptyLibraryState';
import { SearchSortBar } from './SearchSortBar';
import { formatFileSize, formatTime } from '../../utils/format';

interface LibraryViewProps {
  onPickFiles: () => void;
  onPickFolder: () => void;
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  onPickFiles,
  onPickFolder,
}) => {
  const {
    tracks,
    filteredTracks,
    coverUrls,
    currentTrack,
    player,
    searchQuery,
    playTrack,
    togglePlay,
    addToQueue,
    removeTrack,
    setPlaylistModalTrackId,
  } = useApp();

  return (
    <div className="px-4 sm:px-6 lg:px-8 py-5 max-w-6xl mx-auto w-full">
      {/* Header */}
      <div className="flex items-end justify-between gap-4 mb-5">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">Library</h1>
          <p className="text-xs sm:text-sm text-[#8E8E98] mt-1">
            {tracks.length === 0
              ? '100% offline local storage'
              : `${tracks.length} ${tracks.length === 1 ? 'track' : 'tracks'} stored offline`}
          </p>
        </div>

        {tracks.length > 0 && (
          <button
            type="button"
            onClick={() => void playTrack(filteredTracks[0]?.id ?? tracks[0].id, (filteredTracks.length ? filteredTracks : tracks).map((t) => t.id))}
            className="shrink-0 flex items-center gap-2 px-4 py-2 rounded-full bg-white text-[#050507] text-xs font-semibold hover:bg-white/90 active:scale-95 transition cursor-pointer"
          >
            <Play size={14} fill="currentColor" />
            <span>Play All</span>
          </button>
        )}
      </div>

      {tracks.length === 0 ? (
        <EmptyLibraryState onPickFiles={onPickFiles} onPickFolder={onPickFolder} />
      ) : (
        <>
          <SearchSortBar onPickFiles={onPickFiles} onPickFolder={onPickFolder} />

          {filteredTracks.length === 0 ? (
            <div className="rounded-2xl bg-[#0E0E12] border border-white/8 p-10 text-center">
              <p className="text-sm font-medium text-[#F5F5F7]">
                No matches for &ldquo;{searchQuery}&rdquo;
              </p>
              <p className="text-xs text-[#8E8E98] mt-1">
                Try another title, artist, album, or filename.
              </p>
            </div>
          ) : (
            <div className="rounded-2xl bg-[#0E0E12]/80 border border-white/8 overflow-hidden">
              {/* Table Header (Desktop) */}
              <div className="hidden md:grid grid-cols-[minmax(0,2.2fr)_minmax(0,1.4fr)_80px_70px_112px] items-center gap-4 px-4 py-2.5 border-b border-white/8 text-[11px] font-semibold uppercase tracking-wider text-[#5C5C66]">
                <span>Title</span>
                <span>Album</span>
                <span>Format</span>
                <span className="text-right">Time</span>
                <span className="text-right">Actions</span>
              </div>

              <div className="divide-y divide-white/[0.06]">
                {filteredTracks.map((track) => {
                  const isActive = currentTrack?.id === track.id;
                  const isPlayingNow = isActive && player.isPlaying;
                  const coverUrl = track.coverId ? coverUrls[track.coverId] : undefined;

                  return (
                    <div
                      key={track.id}
                      className={`group grid grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,2.2fr)_minmax(0,1.4fr)_80px_70px_112px] items-center gap-3 md:gap-4 px-3 sm:px-4 py-2.5 transition ${
                        isActive ? 'bg-[var(--accent)]/10' : 'hover:bg-white/[0.04]'
                      }`}
                    >
                      {/* Cover + Title / Artist */}
                      <button
                        type="button"
                        onClick={() => {
                          if (isActive) {
                            void togglePlay();
                          } else {
                            void playTrack(
                              track.id,
                              filteredTracks.map((t) => t.id)
                            );
                          }
                        }}
                        className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
                      >
                        <div className="relative shrink-0">
                          <CoverArt
                            coverUrl={coverUrl}
                            seed={track.gradientSeed}
                            alt={track.title}
                            className="w-11 h-11 rounded-lg"
                            iconSize={16}
                          />
                          <span
                            className={`absolute inset-0 rounded-lg bg-black/55 flex items-center justify-center transition ${
                              isActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                            }`}
                          >
                            {isPlayingNow ? (
                              <Pause size={16} className="text-white" fill="currentColor" />
                            ) : (
                              <Play size={16} className="text-white translate-x-[1px]" fill="currentColor" />
                            )}
                          </span>
                        </div>

                        <div className="min-w-0 flex-1">
                          <BidiText
                            as="div"
                            className={`text-sm font-semibold truncate ${
                              isActive ? 'text-[var(--accent)]' : 'text-[#F5F5F7]'
                            }`}
                          >
                            {track.title}
                          </BidiText>
                          <div className="flex items-center gap-2 mt-0.5 min-w-0">
                            <BidiText as="span" className="text-xs text-[#8E8E98] truncate">
                              {track.artist}
                            </BidiText>
                            <span className="md:hidden text-[11px] tabular-nums text-[#5C5C66] shrink-0">
                              · {formatTime(track.duration)}
                            </span>
                          </div>
                        </div>
                      </button>

                      {/* Album (Desktop) */}
                      <div className="hidden md:block min-w-0">
                        <BidiText as="div" className="text-xs text-[#8E8E98] truncate">
                          {track.album}
                        </BidiText>
                        <div className="text-[11px] text-[#5C5C66] mt-0.5 tabular-nums">
                          {formatFileSize(track.fileSize)}
                        </div>
                      </div>

                      {/* Format (Desktop) */}
                      <div className="hidden md:block">
                        <span className="inline-block text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-white/6 border border-white/8 text-[#8E8E98]">
                          {track.format}
                        </span>
                      </div>

                      {/* Time (Desktop) */}
                      <div className="hidden md:block text-right text-xs tabular-nums text-[#8E8E98]">
                        {formatTime(track.duration)}
                      </div>

                      {/* Actions */}
                      <div className="flex items-center justify-end gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => addToQueue(track.id)}
                          aria-label={`Add ${track.title} to queue`}
                          title="Add to queue"
                          className="p-2 rounded-lg text-[#8E8E98] hover:text-white hover:bg-white/8 transition cursor-pointer"
                        >
                          <Plus size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPlaylistModalTrackId(track.id)}
                          aria-label={`Add ${track.title} to playlist`}
                          title="Add to playlist"
                          className="p-2 rounded-lg text-[#8E8E98] hover:text-white hover:bg-white/8 transition cursor-pointer"
                        >
                          <ListPlus size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => void removeTrack(track)}
                          aria-label={`Delete ${track.title}`}
                          title="Delete from library"
                          className="p-2 rounded-lg text-[#8E8E98] hover:text-rose-300 hover:bg-rose-500/10 transition cursor-pointer"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
