import React, { Suspense, useEffect, useRef, useState } from 'react';
import { Disc3, Settings, Upload } from 'lucide-react';
import { useApp } from '../../state/AppContext';
import { useStudio } from '../../state/StudioContext';
import { SUPPORTED_AUDIO_ACCEPT } from '../../types/library';
import { audioEngine } from '../../audio/AudioEngine';
import { sleepTimer } from '../../audio/sleepTimer';
import {
  bindMediaSessionHandlers,
  updateMediaSessionMetadata,
  updateMediaSessionState,
} from '../../audio/mediaSession';
import { recordPlayEvent } from '../../analytics';
import { Sidebar } from './Sidebar';
import { BottomTabBar } from './BottomTabBar';
import { LibraryView } from '../library/LibraryView';
import { PlaylistsView } from '../playlists/PlaylistsView';
import { PlaylistModal } from '../playlists/PlaylistModal';
import { QueueDrawer } from '../queue/QueueDrawer';
import { ExportModal } from '../modals/ExportModal';
import { SleepTimerModal } from '../modals/SleepTimerModal';
import { CarModeOverlay } from '../modals/CarModeOverlay';
import { TouchLockOverlay } from '../modals/TouchLockOverlay';
import { MiniPlayer } from '../player/MiniPlayer';
import { NowPlayingView } from '../player/NowPlayingView';
import { ToastContainer } from '../common/Toast';

const StudioView = React.lazy(() =>
  import('../studio/StudioView').then((m) => ({ default: m.StudioView }))
);
const AnalyticsView = React.lazy(() =>
  import('../analytics/AnalyticsView').then((m) => ({ default: m.AnalyticsView }))
);
const SettingsView = React.lazy(() =>
  import('../settings/SettingsView').then((m) => ({ default: m.SettingsView }))
);

export const AppShell: React.FC = () => {
  const {
    isReady,
    isImporting,
    importProgress,
    activeTab,
    setActiveTab,
    setSelectedPlaylistId,
    queueDrawerOpen,
    setQueueDrawerOpen,
    importFiles,
    currentTrack,
    coverUrls,
    player,
    togglePlay,
    playNext,
    playPrevious,
    t,
  } = useApp();
  const { dsp } = useStudio();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Track play session for Offline Analytics
  const sessionRef = useRef<{
    trackId: string;
    startedAt: number;
    listenedSec: number;
    durationSec: number;
    preset: string;
    flushed: boolean;
  } | null>(null);

  useEffect(() => {
    bindMediaSessionHandlers({
      onPlay: () => void togglePlay(),
      onPause: () => audioEngine.pause(),
      onNext: () => void playNext(),
      onPrevious: () => void playPrevious(),
    });
  }, [togglePlay, playNext, playPrevious]);

  useEffect(() => {
    const coverUrl = currentTrack?.coverId ? coverUrls[currentTrack.coverId] : undefined;
    updateMediaSessionMetadata(currentTrack, coverUrl);
  }, [currentTrack, coverUrls]);

  // Pause-safe MediaSession state sync: only updates on discrete state changes or real seek/drift (>= 1.5s)
  const lastMediaSyncRef = useRef<{
    isPlaying: boolean;
    duration: number;
    playbackRate: number;
    lastPos: number;
    lastSyncMs: number;
  }>({
    isPlaying: false,
    duration: 0,
    playbackRate: 1.0,
    lastPos: 0,
    lastSyncMs: 0,
  });

  useEffect(() => {
    const pos = audioEngine.getCurrentTime();
    lastMediaSyncRef.current = {
      isPlaying: player.isPlaying,
      duration: player.duration,
      playbackRate: player.playbackRate,
      lastPos: pos,
      lastSyncMs: Date.now(),
    };
    updateMediaSessionState(player.isPlaying, pos, player.duration, player.playbackRate);
  }, [player.isPlaying, player.duration, player.playbackRate, player.currentTrackId]);

  useEffect(() => {
    return audioEngine.subscribeTime((time) => {
      const last = lastMediaSyncRef.current;
      const nowMs = Date.now();
      let seeked = false;
      if (last.isPlaying) {
        const expected =
          last.lastPos + ((nowMs - last.lastSyncMs) / 1000) * Math.max(0.5, last.playbackRate);
        seeked = Math.abs(time - expected) >= 1.5;
      } else {
        seeked = Math.abs(time - last.lastPos) >= 1.5;
      }
      if (!seeked) return;
      lastMediaSyncRef.current = { ...last, lastPos: time, lastSyncMs: nowMs };
      updateMediaSessionState(last.isPlaying, time, last.duration, last.playbackRate);
    });
  }, []);

  // Sleep timer End-of-Track hook
  useEffect(() => {
    return audioEngine.onEnded(() => {
      sleepTimer.consumeEndOfTrack();
    });
  }, []);

  // Offline Play History Tracking (records once >= 30s or >= 50%)
  useEffect(() => {
    const flush = () => {
      const s = sessionRef.current;
      if (s && !s.flushed) {
        s.flushed = true;
        void recordPlayEvent(s.trackId, s.startedAt, s.listenedSec, s.durationSec, s.preset);
      }
    };

    if (!currentTrack) {
      flush();
      sessionRef.current = null;
      return;
    }

    if (!sessionRef.current || sessionRef.current.trackId !== currentTrack.id) {
      flush();
      sessionRef.current = {
        trackId: currentTrack.id,
        startedAt: Date.now(),
        listenedSec: 0,
        durationSec: currentTrack.duration || player.duration,
        preset: dsp.masterBypass ? 'raw' : dsp.activePresetId,
        flushed: false,
      };
    }

    const interval = window.setInterval(() => {
      const s = sessionRef.current;
      if (!s || !audioEngine.getSnapshot().isPlaying) return;
      s.listenedSec += 1;
      if (s.durationSec <= 0) s.durationSec = audioEngine.getSnapshot().duration;
      if (!s.flushed && (s.listenedSec >= 30 || (s.durationSec > 0 && s.listenedSec >= s.durationSec * 0.5))) {
        s.flushed = true;
        void recordPlayEvent(s.trackId, s.startedAt, s.listenedSec, s.durationSec, s.preset);
      }
    }, 1000);

    return () => {
      window.clearInterval(interval);
    };
  }, [currentTrack, dsp.activePresetId, dsp.masterBypass, player.duration]);

  const openFilePicker = () => fileInputRef.current?.click();
  const openFolderPicker = () => folderInputRef.current?.click();

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    if (e.currentTarget === e.target) setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void importFiles(e.dataTransfer.files);
    }
  };

  return (
    <div
      className="relative h-dvh w-full flex flex-col bg-[var(--bg-oled)] text-[var(--text-primary)] overflow-hidden"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Hidden File & Folder Inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept={SUPPORTED_AUDIO_ACCEPT}
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) void importFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={folderInputRef}
        type="file"
        accept={SUPPORTED_AUDIO_ACCEPT}
        multiple
        webkitdirectory=""
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) void importFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Ambient corner tint */}
      <div
        className="pointer-events-none fixed inset-0 opacity-25 transition-all duration-700"
        style={{
          background:
            'radial-gradient(circle at 12% 0%, rgba(var(--accent-rgb), 0.25) 0%, transparent 42%)',
        }}
      />

      {/* Mobile Compact Header with Android safe-area top inset */}
      <header className="lg:hidden relative z-20 flex items-center justify-between px-4 min-h-14 safe-top bg-[var(--bg-obsidian)]/90 backdrop-blur-md border-b border-[var(--border-subtle)] shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-7 h-7 rounded-lg flex items-center justify-center border border-[var(--border-strong)] shrink-0"
            style={{
              background:
                'radial-gradient(circle at 30% 25%, rgba(var(--accent-rgb), 0.9), #13131A 78%)',
            }}
          >
            <Disc3 size={15} className="text-white" />
          </div>
          <span className="text-sm font-bold tracking-tight text-[var(--text-primary)] truncate">
            Auralis
          </span>
          <span className="text-[10px] uppercase tracking-widest px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--text-secondary)]">
            Offline
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setActiveTab('settings');
              setSelectedPlaylistId(null);
            }}
            aria-label={t('nav.settings')}
            title={t('nav.settings')}
            className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl transition cursor-pointer ${
              activeTab === 'settings'
                ? 'bg-[var(--accent)]/15 text-[var(--accent)] border border-[var(--accent)]/30'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] border border-transparent'
            }`}
          >
            <Settings size={18} />
          </button>

          <button
            type="button"
            onClick={openFilePicker}
            aria-label={t('library.importFiles')}
            className="min-h-[38px] flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--text-primary)] text-[var(--bg-oled)] text-xs font-semibold cursor-pointer"
          >
            <Upload size={13} />
            <span>{t('common.import')}</span>
          </button>
        </div>
      </header>

      {/* Main Workspace Row */}
      <div className="relative z-10 flex-1 flex min-h-0 overflow-hidden">
        <Sidebar onPickFiles={openFilePicker} onPickFolder={openFolderPicker} />

        <main className="flex-1 min-w-0 overflow-y-auto oled-scroll">
          {!isReady ? (
            <div className="flex items-center justify-center h-full text-sm text-[var(--text-secondary)]">
              {t('common.loading')}
            </div>
          ) : (
            <Suspense
              fallback={
                <div className="flex items-center justify-center h-full text-sm text-[var(--text-secondary)]">
                  {t('common.loading')}
                </div>
              }
            >
              {activeTab === 'library' && (
                <LibraryView onPickFiles={openFilePicker} onPickFolder={openFolderPicker} />
              )}
              {activeTab === 'playlists' && <PlaylistsView />}
              {activeTab === 'queue' && (
                <div className="max-w-3xl mx-auto w-full h-full px-2 sm:px-6 py-2">
                  <QueueDrawer mode="page" />
                </div>
              )}
              {activeTab === 'studio' && <StudioView />}
              {activeTab === 'insights' && <AnalyticsView />}
              {activeTab === 'settings' && <SettingsView />}
            </Suspense>
          )}
        </main>

        {/* Desktop Toggleable Queue Drawer */}
        {queueDrawerOpen && (
          <div className="hidden lg:flex w-[320px] xl:w-[340px] shrink-0 min-h-0">
            <QueueDrawer mode="panel" onClose={() => setQueueDrawerOpen(false)} />
          </div>
        )}
      </div>

      {/* Persistent Mini-Player / Bottom Bar */}
      <MiniPlayer />

      {/* Mobile Bottom Tab Bar */}
      <BottomTabBar />

      {/* Full-Screen Now Playing */}
      <NowPlayingView />

      {/* Modals & Overlays */}
      <PlaylistModal />
      <ExportModal />
      <SleepTimerModal />
      <CarModeOverlay />
      <TouchLockOverlay />

      {/* Import Progress Pill */}
      {isImporting && importProgress && (
        <div className="fixed bottom-28 lg:bottom-24 left-1/2 -translate-x-1/2 z-[65] flex items-center gap-3 px-4 py-2.5 rounded-full bg-[var(--bg-elevated)]/95 backdrop-blur-md border border-[var(--accent)]/40 shadow-2xl text-xs text-[var(--text-primary)]">
          <span className="w-2 h-2 rounded-full bg-[var(--accent)] animate-pulse" />
          <span>
            Importing {importProgress.done} / {importProgress.total} local tracks...
          </span>
        </div>
      )}

      {/* Drag & Drop Full-Viewport Overlay */}
      {isDragging && (
        <div className="pointer-events-none fixed inset-0 z-[75] flex items-center justify-center bg-[var(--bg-oled)]/85 backdrop-blur-sm p-6">
          <div className="w-full max-w-md rounded-3xl border-2 border-dashed border-[var(--accent)] bg-[var(--bg-obsidian)]/90 p-10 text-center shadow-2xl">
            <Upload size={34} className="mx-auto text-[var(--accent)] mb-3" />
            <p className="text-lg font-bold text-[var(--text-primary)]">Drop audio files to import</p>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              MP3, WAV, FLAC, OGG, M4A · Saved offline in IndexedDB
            </p>
          </div>
        </div>
      )}

      <ToastContainer />
    </div>
  );
};
