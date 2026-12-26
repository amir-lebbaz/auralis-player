import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Filter,
  ListPlus,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useApp } from '../../state/AppContext';
import type { AudioFormat } from '../../types/library';
import { CoverArt } from '../common/CoverArt';
import { BidiText } from '../common/BidiText';
import { EmptyLibraryState } from './EmptyLibraryState';
import { SearchSortBar } from './SearchSortBar';
import { formatFileSize, formatTime } from '../../utils/format';

interface LibraryViewProps {
  onPickFiles: () => void;
  onPickFolder: () => void;
}

const ROW_HEIGHT = 68;
const OVERSCAN = 6;

const FORMAT_OPTIONS: ReadonlyArray<{ value: AudioFormat | 'all'; label: string }> = [
  { value: 'all', label: 'All Formats' },
  { value: 'mp3', label: 'MP3' },
  { value: 'flac', label: 'FLAC' },
  { value: 'wav', label: 'WAV' },
  { value: 'm4a', label: 'M4A' },
  { value: 'ogg', label: 'OGG' },
];

const DURATION_OPTIONS = [
  { value: 0, label: 'Any length' },
  { value: 30, label: '>= 30s' },
  { value: 60, label: '>= 1m' },
  { value: 180, label: '>= 3m' },
  { value: 300, label: '>= 5m' },
] as const;

const BITRATE_OPTIONS = [
  { value: 0, label: 'Any bitrate' },
  { value: 128, label: '>= 128 kbps' },
  { value: 192, label: '>= 192 kbps' },
  { value: 320, label: '>= 320 kbps' },
] as const;

export const LibraryView: React.FC<LibraryViewProps> = ({
  onPickFiles,
  onPickFolder,
}) => {
  const {
    isReady,
    isScanning,
    tracks,
    filteredTracks,
    availableFolders,
    folderFilter,
    setFolderFilter,
    formatFilter,
    setFormatFilter,
    minDurationFilter,
    setMinDurationFilter,
    minBitrateFilter,
    setMinBitrateFilter,
    coverUrls,
    currentTrack,
    player,
    searchQuery,
    playTrack,
    togglePlay,
    addToQueue,
    removeTrack,
    rescanLibrary,
    setPlaylistModalTrackId,
    t,
  } = useApp();

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(520);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    const updateHeight = () => {
      if (el.clientHeight > 0) {
        setViewportHeight(el.clientHeight);
      }
    };

    updateHeight();
    const ro = new ResizeObserver(updateHeight);
    ro.observe(el);
    return () => ro.disconnect();
  }, [filteredTracks.length, isReady]);

  // Reset scroll position when filter/search narrows results past current scrollTop
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, filteredTracks.length * ROW_HEIGHT - viewportHeight);
    if (el.scrollTop > maxScroll) {
      el.scrollTop = 0;
      setScrollTop(0);
    }
  }, [filteredTracks.length, viewportHeight]);

  const hasActiveFilters =
    folderFilter !== null ||
    formatFilter !== 'all' ||
    minDurationFilter > 0 ||
    minBitrateFilter > 0;

  const resetFilters = () => {
    setFolderFilter(null);
    setFormatFilter('all');
    setMinDurationFilter(0);
    setMinBitrateFilter(0);
  };

  const { startIndex, endIndex, topSpacer, bottomSpacer } = useMemo(() => {
    const total = filteredTracks.length;
    if (total === 0) {
      return { startIndex: 0, endIndex: 0, topSpacer: 0, bottomSpacer: 0 };
    }
    const start = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN);
    const visibleCount = Math.ceil(viewportHeight / ROW_HEIGHT) + OVERSCAN * 2;
    const end = Math.min(total, start + visibleCount);
    return {
      startIndex: start,
      endIndex: end,
      topSpacer: start * ROW_HEIGHT,
      bottomSpacer: Math.max(0, (total - end) * ROW_HEIGHT),
    };
  }, [filteredTracks.length, scrollTop, viewportHeight]);

  const visibleTracks = useMemo(
    () => filteredTracks.slice(startIndex, endIndex),
    [filteredTracks, startIndex, endIndex]
  );

  // Skeleton placeholder for zero layout shift during initial hydration
  if (!isReady) {
    return (
      <div className="px-4 sm:px-6 lg:px-8 py-5 max-w-6xl mx-auto w-full">
        <div className="flex items-end justify-between gap-4 mb-5">
          <div>
            <div className="h-8 w-36 rounded-lg bg-[var(--bg-elevated)] animate-pulse" />
            <div className="h-4 w-52 rounded bg-[var(--bg-obsidian)] animate-pulse mt-2" />
          </div>
          <div className="h-11 w-28 rounded-full bg-[var(--bg-elevated)] animate-pulse" />
        </div>
        <div className="h-11 w-full rounded-xl bg-[var(--bg-obsidian)] animate-pulse mb-4" />
        <div className="rounded-2xl bg-[var(--bg-obsidian)] border border-[var(--border-subtle)] overflow-hidden divide-y divide-[var(--border-subtle)]">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="flex items-center gap-3 px-4" style={{ height: `${ROW_HEIGHT}px` }}>
              <div className="w-11 h-11 rounded-lg bg-[var(--bg-elevated)] animate-pulse shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 w-2/5 rounded bg-[var(--bg-elevated)] animate-pulse" />
                <div className="h-3 w-1/4 rounded bg-[var(--bg-elevated)]/60 animate-pulse" />
              </div>
              <div className="hidden md:block h-3 w-12 rounded bg-[var(--bg-elevated)]/60 animate-pulse" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="px-4 sm:px-6 lg:px-8 py-5 max-w-6xl mx-auto w-full">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
            {t('library.title')}
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1">
            {tracks.length === 0
              ? t('library.subtitle')
              : `${filteredTracks.length} / ${tracks.length} ${
                  tracks.length === 1 ? t('common.track') : t('common.tracks')
                }`}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={isScanning}
            onClick={() => void rescanLibrary()}
            aria-label={isScanning ? t('library.scanning') : t('library.rescan')}
            title={isScanning ? t('library.scanning') : t('library.rescan')}
            className="min-h-[44px] flex items-center gap-2 px-3.5 py-2 rounded-full bg-[var(--bg-obsidian)] hover:bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-xs font-semibold disabled:opacity-60 active:scale-95 transition cursor-pointer"
          >
            <RefreshCw size={14} className={isScanning ? 'animate-spin text-[var(--accent)]' : ''} />
            <span>{isScanning ? t('library.scanning') : t('library.rescan')}</span>
          </button>

          {tracks.length > 0 && (
            <button
              type="button"
              onClick={() =>
                void playTrack(
                  filteredTracks[0]?.id ?? tracks[0].id,
                  (filteredTracks.length ? filteredTracks : tracks).map((tr) => tr.id)
                )
              }
              className="min-h-[44px] flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--text-primary)] text-[var(--bg-oled)] text-xs font-semibold hover:opacity-90 active:scale-95 transition cursor-pointer"
            >
              <Play size={14} fill="currentColor" />
              <span>{t('library.playAll')}</span>
            </button>
          )}
        </div>
      </div>

      {tracks.length === 0 ? (
        <EmptyLibraryState onPickFiles={onPickFiles} onPickFolder={onPickFolder} />
      ) : (
        <>
          <SearchSortBar onPickFiles={onPickFiles} onPickFolder={onPickFolder} />

          {/* Advanced Filter Bar */}
          <div className="flex flex-wrap items-center gap-2 mb-4">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] me-1">
              <Filter size={12} />
              <span className="hidden sm:inline">Filters</span>
            </span>

            {/* Folder Filter */}
            <select
              value={folderFilter ?? ''}
              onChange={(e) => setFolderFilter(e.target.value || null)}
              aria-label={t('library.folders')}
              className="min-h-[38px] px-3 rounded-xl bg-[var(--bg-obsidian)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]/60 cursor-pointer max-w-[180px]"
            >
              <option value="">{t('library.allFolders')}</option>
              {availableFolders.map((folder) => (
                <option key={folder} value={folder}>
                  {folder}
                </option>
              ))}
            </select>

            {/* Format Filter */}
            <select
              value={formatFilter}
              onChange={(e) => setFormatFilter(e.target.value as AudioFormat | 'all')}
              aria-label="Filter by format"
              className="min-h-[38px] px-3 rounded-xl bg-[var(--bg-obsidian)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]/60 cursor-pointer"
            >
              {FORMAT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            {/* Min Duration Filter */}
            <select
              value={minDurationFilter}
              onChange={(e) => setMinDurationFilter(Number(e.target.value))}
              aria-label="Filter by minimum duration"
              className="min-h-[38px] px-3 rounded-xl bg-[var(--bg-obsidian)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]/60 cursor-pointer"
            >
              {DURATION_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            {/* Min Bitrate Filter */}
            <select
              value={minBitrateFilter}
              onChange={(e) => setMinBitrateFilter(Number(e.target.value))}
              aria-label="Filter by minimum bitrate"
              className="min-h-[38px] px-3 rounded-xl bg-[var(--bg-obsidian)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]/60 cursor-pointer"
            >
              {BITRATE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-xl bg-[var(--accent)]/15 border border-[var(--accent)]/35 text-xs font-medium text-[var(--accent)] hover:bg-[var(--accent)]/25 transition cursor-pointer"
              >
                <RotateCcw size={12} />
                <span>{t('common.reset')}</span>
              </button>
            )}
          </div>

          {filteredTracks.length === 0 ? (
            <div className="rounded-2xl bg-[var(--bg-obsidian)] border border-[var(--border-subtle)] p-10 text-center">
              <p className="text-sm font-medium text-[var(--text-primary)]">
                {searchQuery
                  ? `${t('library.noResults')}: "${searchQuery}"`
                  : t('library.noResults')}
              </p>
              <p className="text-xs text-[var(--text-secondary)] mt-1">
                Try another title, artist, album, or reset your active filters.
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-4 min-h-[44px] px-4 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)] hover:brightness-110 transition cursor-pointer"
                >
                  {t('common.reset')}
                </button>
              )}
            </div>
          ) : (
            <div className="rounded-2xl bg-[var(--bg-obsidian)]/90 border border-[var(--border-subtle)] overflow-hidden">
              {/* Table Header (Desktop) */}
              <div className="hidden md:grid grid-cols-[minmax(0,2.2fr)_minmax(0,1.4fr)_80px_70px_136px] items-center gap-4 px-4 py-2.5 border-b border-[var(--border-subtle)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <span>Title</span>
                <span>Album</span>
                <span>Format</span>
                <span className="text-end">Time</span>
                <span className="text-end">Actions</span>
              </div>

              {/* Windowed Virtualized Track List */}
              <div
                ref={scrollContainerRef}
                onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
                className="overflow-y-auto oled-scroll"
                style={{ maxHeight: 'calc(100vh - 300px)', minHeight: '280px' }}
              >
                {topSpacer > 0 && <div style={{ height: `${topSpacer}px` }} aria-hidden="true" />}

                <div>
                  {visibleTracks.map((track) => {
                    const isActive = currentTrack?.id === track.id;
                    const isPlayingNow = isActive && player.isPlaying;
                    const coverUrl = track.coverId ? coverUrls[track.coverId] : undefined;

                    return (
                      <div
                        key={track.id}
                        style={{ height: `${ROW_HEIGHT}px` }}
                        className={`group grid grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,2.2fr)_minmax(0,1.4fr)_80px_70px_136px] items-center gap-3 md:gap-4 px-3 sm:px-4 border-b border-[var(--border-subtle)]/60 transition ${
                          isActive ? 'bg-[var(--accent)]/12' : 'hover:bg-[var(--bg-elevated)]/55'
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
                                filteredTracks.map((tr) => tr.id)
                              );
                            }
                          }}
                          className="flex items-center gap-3 min-w-0 text-start cursor-pointer h-full"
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
                                <Play
                                  size={16}
                                  className="text-white translate-x-[1px]"
                                  fill="currentColor"
                                />
                              )}
                            </span>
                          </div>

                          <div className="min-w-0 flex-1">
                            <BidiText
                              as="div"
                              className={`text-sm font-semibold truncate ${
                                isActive ? 'text-[var(--accent)]' : 'text-[var(--text-primary)]'
                              }`}
                            >
                              {track.title}
                            </BidiText>
                            <div className="flex items-center gap-2 mt-0.5 min-w-0">
                              <BidiText
                                as="span"
                                className="text-xs text-[var(--text-secondary)] truncate"
                              >
                                {track.artist}
                              </BidiText>
                              <span className="md:hidden text-[11px] tabular-nums text-[var(--text-muted)] shrink-0">
                                · {formatTime(track.duration)}
                              </span>
                            </div>
                          </div>
                        </button>

                        {/* Album (Desktop) */}
                        <div className="hidden md:block min-w-0">
                          <BidiText
                            as="div"
                            className="text-xs text-[var(--text-secondary)] truncate"
                          >
                            {track.album}
                          </BidiText>
                          <div className="text-[11px] text-[var(--text-muted)] mt-0.5 tabular-nums">
                            {formatFileSize(track.fileSize)}
                          </div>
                        </div>

                        {/* Format (Desktop) */}
                        <div className="hidden md:block">
                          <span className="inline-block text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                            {track.format}
                          </span>
                        </div>

                        {/* Time (Desktop) */}
                        <div className="hidden md:block text-end text-xs tabular-nums text-[var(--text-secondary)]">
                          {formatTime(track.duration)}
                        </div>

                        {/* Actions */}
                        <div className="flex items-center justify-end gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => addToQueue(track.id)}
                            aria-label={`${t('library.addToQueue')}: ${track.title}`}
                            title={t('library.addToQueue')}
                            className="min-w-[40px] min-h-[44px] flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition cursor-pointer"
                          >
                            <Plus size={16} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPlaylistModalTrackId(track.id)}
                            aria-label={`${t('library.addToPlaylist')}: ${track.title}`}
                            title={t('library.addToPlaylist')}
                            className="min-w-[40px] min-h-[44px] flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition cursor-pointer"
                          >
                            <ListPlus size={16} />
                          </button>
                          <button
                            type="button"
                            onClick={() => void removeTrack(track)}
                            aria-label={`${t('common.delete')}: ${track.title}`}
                            title={t('common.delete')}
                            className="min-w-[40px] min-h-[44px] flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-rose-300 hover:bg-rose-500/10 transition cursor-pointer"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {bottomSpacer > 0 && (
                  <div style={{ height: `${bottomSpacer}px` }} aria-hidden="true" />
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
