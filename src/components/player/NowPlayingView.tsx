import React, { useState } from 'react';
import {
  ChevronDown,
  Download,
  FileText,
  ListMusic,
  ListPlus,
  Moon,
  Music2,
  Sliders,
} from 'lucide-react';
import { useApp } from '../../state/AppContext';
import { useStudio } from '../../state/StudioContext';
import { CoverArt } from '../common/CoverArt';
import { BidiText } from '../common/BidiText';
import { LyricsOverlay } from '../lyrics/LyricsOverlay';
import { VisualizerCanvas } from './VisualizerCanvas';
import { SeekBar } from './SeekBar';
import { TransportControls } from './TransportControls';
import { ABLoopControls } from './ABLoopControls';
import { SpeedSelector } from './SpeedSelector';
import { VolumeControl } from './VolumeControl';

export const NowPlayingView: React.FC = () => {
  const {
    nowPlayingOpen,
    setNowPlayingOpen,
    currentTrack,
    coverUrls,
    player,
    setActiveTab,
    setQueueDrawerOpen,
    setPlaylistModalTrackId,
  } = useApp();
  const { sleepState, setExportModalOpen, setSleepModalOpen, activeFxCount } = useStudio();
  const [showLyrics, setShowLyrics] = useState(false);

  if (!nowPlayingOpen) return null;

  const coverUrl = currentTrack?.coverId ? coverUrls[currentTrack.coverId] : undefined;

  const openQueue = () => {
    setNowPlayingOpen(false);
    setActiveTab('queue');
    setQueueDrawerOpen(true);
  };

  const openStudio = () => {
    setNowPlayingOpen(false);
    setActiveTab('studio');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#050507] text-[#F5F5F7] overflow-y-auto oled-scroll pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
      role="dialog"
      aria-modal="true"
      aria-label="Now Playing"
    >
      {/* Dynamic OLED Ambient Glow Backdrop */}
      <div
        className="pointer-events-none fixed inset-0 opacity-45 transition-all duration-700"
        style={{
          background:
            'radial-gradient(circle at 25% 22%, rgba(var(--accent-rgb), 0.36) 0%, transparent 48%), radial-gradient(circle at 80% 78%, rgba(var(--accent-rgb), 0.18) 0%, transparent 52%)',
        }}
      />

      {/* Top Header */}
      <header className="relative z-10 flex items-center justify-between gap-2 px-4 sm:px-8 py-4 shrink-0">
        <button
          type="button"
          onClick={() => setNowPlayingOpen(false)}
          aria-label="Close Now Playing"
          className="p-2 rounded-full bg-white/6 hover:bg-white/12 border border-white/10 text-white transition cursor-pointer shrink-0"
        >
          <ChevronDown size={20} />
        </button>

        {/* Action Pills */}
        <div className="flex items-center gap-1.5 flex-wrap justify-center">
          <button
            type="button"
            onClick={() => setShowLyrics((v) => !v)}
            className={`px-2.5 py-1.5 rounded-full text-[11px] font-semibold border flex items-center gap-1 cursor-pointer transition ${
              showLyrics
                ? 'bg-[var(--accent)]/25 border-[var(--accent)]/60 text-white'
                : 'bg-white/6 border-white/10 text-[#F5F5F7] hover:bg-white/12'
            }`}
          >
            <FileText size={12} />
            <span>Lyrics</span>
          </button>

          <button
            type="button"
            onClick={openStudio}
            className="px-2.5 py-1.5 rounded-full bg-white/6 hover:bg-white/12 border border-white/10 text-[11px] font-semibold text-white flex items-center gap-1 cursor-pointer"
          >
            <Sliders size={12} className="text-[var(--accent)]" />
            <span>FX{activeFxCount > 0 ? ` (${activeFxCount})` : ''}</span>
          </button>

          <button
            type="button"
            onClick={() => setSleepModalOpen(true)}
            aria-label="Sleep Timer"
            className={`p-1.5 rounded-full border cursor-pointer ${
              sleepState.active
                ? 'bg-[var(--accent)]/25 border-[var(--accent)]/60 text-white'
                : 'bg-white/6 border-white/10 text-[#F5F5F7] hover:bg-white/12'
            }`}
          >
            <Moon size={14} />
          </button>

          <button
            type="button"
            onClick={() => setExportModalOpen(true)}
            aria-label="Export WAV"
            title="Export WAV with active FX"
            className="p-1.5 rounded-full bg-white/6 hover:bg-white/12 border border-white/10 text-[#F5F5F7] cursor-pointer"
          >
            <Download size={14} />
          </button>
        </div>

        <button
          type="button"
          onClick={openQueue}
          aria-label="Open queue"
          className="p-2 rounded-full bg-white/6 hover:bg-white/12 border border-white/10 text-white transition cursor-pointer shrink-0"
        >
          <ListMusic size={18} />
        </button>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-5 sm:px-10 pb-10 pt-2">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-14 items-center">
          {/* Left: Cover Art OR Synced LRC Lyrics */}
          <div className="flex flex-col items-center w-full">
            {showLyrics ? (
              <div className="w-full max-w-[440px]">
                <LyricsOverlay />
              </div>
            ) : (
              <div
                className="w-full max-w-[290px] sm:max-w-[360px] lg:max-w-[420px] aspect-square rounded-3xl p-[1px] shadow-2xl"
                style={{
                  background:
                    'linear-gradient(145deg, rgba(255,255,255,0.22), rgba(var(--accent-rgb),0.28) 55%, rgba(255,255,255,0.05))',
                  boxShadow: '0 24px 80px -12px rgba(var(--accent-rgb), 0.35)',
                }}
              >
                {currentTrack ? (
                  <CoverArt
                    coverUrl={coverUrl}
                    seed={currentTrack.gradientSeed}
                    alt={currentTrack.title}
                    className="w-full h-full rounded-[23px]"
                    iconSize={64}
                  />
                ) : (
                  <div className="w-full h-full rounded-[23px] bg-[#0E0E12] flex flex-col items-center justify-center gap-3 text-[#5C5C66]">
                    <Music2 size={56} />
                    <span className="text-sm">No track loaded</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right: Info, Visualizer, Controls */}
          <div className="flex flex-col gap-5 min-w-0">
            <div className="flex items-start justify-between gap-4 min-w-0">
              <div className="min-w-0 flex-1">
                {currentTrack ? (
                  <>
                    <BidiText
                      as="h2"
                      className="text-2xl sm:text-3xl font-bold tracking-tight text-white truncate"
                    >
                      {currentTrack.title}
                    </BidiText>
                    <BidiText
                      as="p"
                      className="text-base text-[#8E8E98] truncate mt-1"
                    >
                      {currentTrack.artist}
                    </BidiText>
                    <div className="mt-2 inline-flex items-center gap-2 text-[11px] uppercase tracking-wider text-[#8E8E98]">
                      <span className="px-2 py-0.5 rounded bg-white/8 border border-white/10 text-white/85">
                        {currentTrack.format}
                      </span>
                      <span>Local Offline</span>
                    </div>
                  </>
                ) : (
                  <>
                    <h2 className="text-2xl font-bold text-white/70">Auralis Studio</h2>
                    <p className="text-sm text-[#8E8E98] mt-1">
                      Import local audio files to start playback.
                    </p>
                  </>
                )}
              </div>

              {currentTrack && (
                <button
                  type="button"
                  onClick={() => setPlaylistModalTrackId(currentTrack.id)}
                  aria-label="Add to playlist"
                  title="Add to playlist"
                  className="p-2.5 rounded-xl bg-white/6 hover:bg-white/12 border border-white/10 text-[#F5F5F7] transition cursor-pointer shrink-0"
                >
                  <ListPlus size={18} />
                </button>
              )}
            </div>

            <div className="h-20 sm:h-24 w-full rounded-2xl bg-[#0E0E12]/75 border border-white/8 px-3 py-2.5 backdrop-blur">
              <VisualizerCanvas variant="full" />
            </div>

            {player.error && (
              <div className="px-3.5 py-2.5 rounded-xl bg-rose-500/15 border border-rose-400/35 text-xs text-rose-200">
                {player.error}
              </div>
            )}

            <SeekBar showTimes />
            <TransportControls size="large" />

            <div className="rounded-2xl bg-[#0E0E12]/85 border border-white/8 p-4 space-y-4">
              <ABLoopControls />
              <div className="border-t border-white/8 pt-3.5">
                <SpeedSelector />
              </div>
              <div className="border-t border-white/8 pt-3 flex items-center justify-between gap-4">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8E8E98]">
                  Volume
                </span>
                <VolumeControl />
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
