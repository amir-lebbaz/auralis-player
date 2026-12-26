import React from 'react';
import { ListMusic, Maximize2, Music2, Pause, Play, SkipForward } from 'lucide-react';
import { useApp } from '../../state/AppContext';
import { CoverArt } from '../common/CoverArt';
import { BidiText } from '../common/BidiText';
import { SeekBar } from './SeekBar';
import { TransportControls } from './TransportControls';
import { VolumeControl } from './VolumeControl';
import { SpeedSelector } from './SpeedSelector';
import { VisualizerCanvas } from './VisualizerCanvas';

export const MiniPlayer: React.FC = () => {
  const {
    currentTrack,
    coverUrls,
    player,
    togglePlay,
    playNext,
    setNowPlayingOpen,
    queueDrawerOpen,
    setQueueDrawerOpen,
  } = useApp();

  const coverUrl = currentTrack?.coverId ? coverUrls[currentTrack.coverId] : undefined;
  const hasTrack = Boolean(currentTrack);

  return (
    <div className="relative bg-[var(--bg-obsidian)]/98 border-t border-[var(--border-subtle)] select-none shrink-0 z-30">
      {/* Subtle thin progress bar along top edge on mobile */}
      <div className="lg:hidden px-0 -mt-[5px]">
        <SeekBar compact showTimes={false} />
      </div>

      {/* Mobile Mini-Player (< lg) */}
      <div className="lg:hidden flex items-center gap-3 px-3 py-2.5">
        <button
          type="button"
          onClick={() => setNowPlayingOpen(true)}
          className="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer"
          aria-label="Open Now Playing"
        >
          {currentTrack ? (
            <CoverArt
              coverUrl={coverUrl}
              seed={currentTrack.gradientSeed}
              alt={currentTrack.title}
              className="w-10 h-10 rounded-lg"
              iconSize={16}
            />
          ) : (
            <div className="w-10 h-10 rounded-lg bg-[#15151B] border border-white/8 flex items-center justify-center shrink-0">
              <Music2 size={16} className="text-[#5C5C66]" />
            </div>
          )}

          <div className="flex-1 min-w-0">
            {currentTrack ? (
              <>
                <BidiText
                  as="div"
                  className="text-sm font-semibold text-[#F5F5F7] truncate leading-tight"
                >
                  {currentTrack.title}
                </BidiText>
                <BidiText
                  as="div"
                  className="text-xs text-[#8E8E98] truncate leading-tight mt-0.5"
                >
                  {currentTrack.artist}
                </BidiText>
              </>
            ) : (
              <>
                <div className="text-sm font-medium text-[#8E8E98] truncate">No track selected</div>
                <div className="text-[11px] text-[#5C5C66] truncate">Tap to open player</div>
              </>
            )}
          </div>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={!hasTrack}
            onClick={() => void togglePlay()}
            aria-label={player.isPlaying ? 'Pause' : 'Play'}
            className="w-9 h-9 rounded-full bg-white text-[#050507] flex items-center justify-center disabled:opacity-35 cursor-pointer"
          >
            {player.isPlaying ? (
              <Pause size={16} fill="currentColor" />
            ) : (
              <Play size={16} fill="currentColor" className="translate-x-[1px]" />
            )}
          </button>
          <button
            type="button"
            disabled={!hasTrack}
            onClick={() => void playNext()}
            aria-label="Next track"
            className="p-2 rounded-full text-[#F5F5F7] hover:bg-white/8 disabled:opacity-35 cursor-pointer"
          >
            <SkipForward size={18} fill="currentColor" />
          </button>
        </div>
      </div>

      {/* Desktop Bottom Player Bar (>= lg) */}
      <div className="hidden lg:grid grid-cols-[minmax(220px,1fr)_minmax(340px,1.5fr)_minmax(260px,1fr)] items-center gap-6 px-5 py-3">
        {/* Left: Cover + Track Info */}
        <button
          type="button"
          onClick={() => setNowPlayingOpen(true)}
          className="flex items-center gap-3.5 min-w-0 text-left group cursor-pointer"
          aria-label="Expand Now Playing"
        >
          {currentTrack ? (
            <CoverArt
              coverUrl={coverUrl}
              seed={currentTrack.gradientSeed}
              alt={currentTrack.title}
              className="w-12 h-12 rounded-xl ring-1 ring-white/10 group-hover:ring-[var(--accent)]/60 transition"
              iconSize={18}
            />
          ) : (
            <div className="w-12 h-12 rounded-xl bg-[#15151B] border border-white/8 flex items-center justify-center shrink-0">
              <Music2 size={18} className="text-[#5C5C66]" />
            </div>
          )}

          <div className="min-w-0 flex-1">
            {currentTrack ? (
              <>
                <BidiText
                  as="div"
                  className="text-sm font-semibold text-[#F5F5F7] truncate group-hover:text-white"
                >
                  {currentTrack.title}
                </BidiText>
                <div className="flex items-center gap-2 mt-0.5 min-w-0">
                  <BidiText as="span" className="text-xs text-[#8E8E98] truncate">
                    {currentTrack.artist}
                  </BidiText>
                  {player.abLoop.enabled && (
                    <span className="shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[var(--accent)]/20 text-[var(--accent)] border border-[var(--accent)]/40">
                      A-B
                    </span>
                  )}
                </div>
              </>
            ) : (
              <>
                <div className="text-sm font-medium text-[#8E8E98] truncate">Ready to play</div>
                <div className="text-xs text-[#5C5C66] truncate">Import audio files locally</div>
              </>
            )}
          </div>
        </button>

        {/* Center: Transport + Precision Seek */}
        <div className="flex flex-col items-center gap-1.5 max-w-xl w-full mx-auto">
          <TransportControls size="compact" />
          <SeekBar showTimes />
        </div>

        {/* Right: Mini Visualizer + Speed + Volume + Queue + Expand */}
        <div className="flex items-center justify-end gap-3">
          <div className="w-20 h-7 hidden xl:block opacity-90">
            <VisualizerCanvas variant="mini" />
          </div>
          <SpeedSelector compact />
          <VolumeControl />
          <button
            type="button"
            onClick={() => setQueueDrawerOpen(!queueDrawerOpen)}
            aria-label="Toggle queue drawer"
            title="Up Next Queue"
            className={`p-2 rounded-lg transition cursor-pointer ${
              queueDrawerOpen
                ? 'bg-[var(--accent)]/20 text-[var(--accent)]'
                : 'text-[#8E8E98] hover:text-white hover:bg-white/6'
            }`}
          >
            <ListMusic size={17} />
          </button>
          <button
            type="button"
            onClick={() => setNowPlayingOpen(true)}
            aria-label="Open full-screen Now Playing"
            title="Full-screen Now Playing"
            className="p-2 rounded-lg text-[#8E8E98] hover:text-white hover:bg-white/6 transition cursor-pointer"
          >
            <Maximize2 size={16} />
          </button>
        </div>
      </div>
    </div>
  );
};
