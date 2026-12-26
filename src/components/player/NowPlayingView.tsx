import React, { useRef, useState } from 'react';
import {
  Car,
  ChevronDown,
  Download,
  FileText,
  ListMusic,
  ListPlus,
  Lock,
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

const SWIPE_CLOSE_THRESHOLD = 90;
const SWIPE_TRACK_THRESHOLD = 65;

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
    playNext,
    playPrevious,
    setCarModeOpen,
    setTouchLockActive,
    t,
  } = useApp();
  const { sleepState, setExportModalOpen, setSleepModalOpen, activeFxCount } = useStudio();
  const [showLyrics, setShowLyrics] = useState(false);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [isDraggingSheet, setIsDraggingSheet] = useState(false);

  const touchStartRef = useRef<{ x: number; y: number; zone: 'header' | 'cover' } | null>(null);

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

  const handleTouchStart = (e: React.TouchEvent, zone: 'header' | 'cover') => {
    const touch = e.touches[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY, zone };
    if (zone === 'header') {
      setIsDraggingSheet(true);
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    const start = touchStartRef.current;
    const touch = e.touches[0];
    if (!start || !touch) return;

    const dy = touch.clientY - start.y;
    const dx = touch.clientX - start.x;

    // Only animate downward pull when vertical gesture dominates
    if (dy > 0 && Math.abs(dy) > Math.abs(dx)) {
      setIsDraggingSheet(true);
      setDragOffsetY(Math.min(dy * 0.85, 220));
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const start = touchStartRef.current;
    const touch = e.changedTouches[0];
    touchStartRef.current = null;
    setIsDraggingSheet(false);

    if (!start || !touch) {
      setDragOffsetY(0);
      return;
    }

    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;

    // Swipe down >= 90px closes Now Playing cleanly
    if (dy >= SWIPE_CLOSE_THRESHOLD && Math.abs(dy) > Math.abs(dx)) {
      setDragOffsetY(0);
      setNowPlayingOpen(false);
      return;
    }

    setDragOffsetY(0);

    // Swipe left / right skips track (RTL-aware)
    if (Math.abs(dx) >= SWIPE_TRACK_THRESHOLD && Math.abs(dx) > Math.abs(dy) * 1.25) {
      const isRtl = document.documentElement.dir === 'rtl';
      const swipedLeft = dx < 0;
      if (isRtl) {
        if (swipedLeft) {
          void playPrevious();
        } else {
          void playNext();
        }
      } else if (swipedLeft) {
        void playNext();
      } else {
        void playPrevious();
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[var(--bg-oled)] text-[var(--text-primary)] overflow-y-auto oled-scroll safe-top safe-bottom"
      role="dialog"
      aria-modal="true"
      aria-label="Now Playing"
      style={{
        transform: dragOffsetY > 0 ? `translateY(${dragOffsetY}px)` : undefined,
        opacity: dragOffsetY > 0 ? Math.max(0.55, 1 - dragOffsetY / 380) : undefined,
        transition: isDraggingSheet ? 'none' : 'transform 220ms ease-out, opacity 220ms ease-out',
      }}
    >
      {/* Dynamic Ambient Glow Backdrop */}
      <div
        className="pointer-events-none fixed inset-0 opacity-45 transition-all duration-700"
        style={{
          background:
            'radial-gradient(circle at 25% 22%, rgba(var(--accent-rgb), 0.36) 0%, transparent 48%), radial-gradient(circle at 80% 78%, rgba(var(--accent-rgb), 0.18) 0%, transparent 52%)',
        }}
      />

      {/* Top Header (supports swipe-down to close & swipe left/right to skip) */}
      <header
        className="relative z-10 flex items-center justify-between gap-2 px-4 sm:px-8 py-4 shrink-0"
        onTouchStart={(e) => handleTouchStart(e, 'header')}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
      >
        <button
          type="button"
          onClick={() => setNowPlayingOpen(false)}
          aria-label={t('common.close')}
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-[var(--bg-obsidian)] hover:bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] transition cursor-pointer shrink-0"
        >
          <ChevronDown size={20} />
        </button>

        {/* Action Pills */}
        <div className="flex items-center gap-1.5 flex-wrap justify-center">
          <button
            type="button"
            onClick={() => setShowLyrics((v) => !v)}
            className={`min-h-[36px] px-2.5 py-1.5 rounded-full text-[11px] font-semibold border flex items-center gap-1 cursor-pointer transition ${
              showLyrics
                ? 'bg-[var(--accent)]/25 border-[var(--accent)]/60 text-[var(--text-primary)]'
                : 'bg-[var(--bg-obsidian)] border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
            }`}
          >
            <FileText size={12} />
            <span className="hidden sm:inline">{t('lyrics.title')}</span>
          </button>

          <button
            type="button"
            onClick={openStudio}
            className="min-h-[36px] px-2.5 py-1.5 rounded-full bg-[var(--bg-obsidian)] hover:bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[11px] font-semibold text-[var(--text-primary)] flex items-center gap-1 cursor-pointer"
          >
            <Sliders size={12} className="text-[var(--accent)]" />
            <span>FX{activeFxCount > 0 ? ` (${activeFxCount})` : ''}</span>
          </button>

          <button
            type="button"
            onClick={() => setSleepModalOpen(true)}
            aria-label={t('sleep.title')}
            title={t('sleep.title')}
            className={`min-w-[36px] min-h-[36px] flex items-center justify-center rounded-full border cursor-pointer ${
              sleepState.active
                ? 'bg-[var(--accent)]/25 border-[var(--accent)]/60 text-[var(--text-primary)]'
                : 'bg-[var(--bg-obsidian)] border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
            }`}
          >
            <Moon size={14} />
          </button>

          <button
            type="button"
            onClick={() => setExportModalOpen(true)}
            aria-label={t('export.button')}
            title={t('export.title')}
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-full bg-[var(--bg-obsidian)] hover:bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] cursor-pointer"
          >
            <Download size={14} />
          </button>

          <button
            type="button"
            onClick={() => setCarModeOpen(true)}
            aria-label={t('player.carMode')}
            title={t('player.carMode')}
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-full bg-[var(--bg-obsidian)] hover:bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] cursor-pointer"
          >
            <Car size={14} />
          </button>

          <button
            type="button"
            onClick={() => setTouchLockActive(true)}
            aria-label={t('player.touchLock')}
            title={t('player.touchLock')}
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-full bg-[var(--bg-obsidian)] hover:bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] cursor-pointer"
          >
            <Lock size={14} />
          </button>
        </div>

        <button
          type="button"
          onClick={openQueue}
          aria-label={t('nav.queue')}
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-[var(--bg-obsidian)] hover:bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] transition cursor-pointer shrink-0"
        >
          <ListMusic size={18} />
        </button>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-5 sm:px-10 pb-10 pt-2">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-14 items-center">
          {/* Left: Cover Art (swipe left/right to skip, swipe down to close) OR Synced LRC Lyrics */}
          <div
            className="flex flex-col items-center w-full"
            onTouchStart={showLyrics ? undefined : (e) => handleTouchStart(e, 'cover')}
            onTouchMove={showLyrics ? undefined : handleTouchMove}
            onTouchEnd={showLyrics ? undefined : handleTouchEnd}
            onTouchCancel={showLyrics ? undefined : handleTouchEnd}
          >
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
                  <div className="w-full h-full rounded-[23px] bg-[var(--bg-obsidian)] flex flex-col items-center justify-center gap-3 text-[var(--text-muted)]">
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
                      className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)] truncate"
                    >
                      {currentTrack.title}
                    </BidiText>
                    <BidiText
                      as="p"
                      className="text-base text-[var(--text-secondary)] truncate mt-1"
                    >
                      {currentTrack.artist}
                    </BidiText>
                    <div className="mt-2 inline-flex items-center gap-2 text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
                      <span className="px-2 py-0.5 rounded bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)]">
                        {currentTrack.format}
                      </span>
                      <span>Local Offline</span>
                    </div>
                  </>
                ) : (
                  <>
                    <h2 className="text-2xl font-bold text-[var(--text-primary)]/80">
                      Auralis Studio
                    </h2>
                    <p className="text-sm text-[var(--text-secondary)] mt-1">
                      Import local audio files to start playback.
                    </p>
                  </>
                )}
              </div>

              {currentTrack && (
                <button
                  type="button"
                  onClick={() => setPlaylistModalTrackId(currentTrack.id)}
                  aria-label={t('library.addToPlaylist')}
                  title={t('library.addToPlaylist')}
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-[var(--bg-obsidian)] hover:bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] transition cursor-pointer shrink-0"
                >
                  <ListPlus size={18} />
                </button>
              )}
            </div>

            <div className="h-20 sm:h-24 w-full rounded-2xl bg-[var(--bg-obsidian)]/80 border border-[var(--border-subtle)] px-3 py-2.5 backdrop-blur">
              <VisualizerCanvas variant="full" />
            </div>

            {player.error && (
              <div className="px-3.5 py-2.5 rounded-xl bg-rose-500/15 border border-rose-400/35 text-xs text-rose-200">
                {player.error}
              </div>
            )}

            <SeekBar showTimes />
            <TransportControls size="large" />

            <div className="rounded-2xl bg-[var(--bg-obsidian)]/85 border border-[var(--border-subtle)] p-4 space-y-4">
              <ABLoopControls />
              <div className="border-t border-[var(--border-subtle)] pt-3.5">
                <SpeedSelector />
              </div>
              <div className="border-t border-[var(--border-subtle)] pt-3 flex items-center justify-between gap-4">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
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
