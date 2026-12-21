import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { audioEngine } from '../audio/AudioEngine';
import {
  createPlaylist as repoCreatePlaylist,
  deletePlaylist as repoDeletePlaylist,
  deleteTrack as repoDeleteTrack,
  getAllCoverBlobs,
  getAllPlaylists,
  getAllTracks,
  getAudioBlob,
  isSupportedAudioFile,
  loadSettings,
  parseAudioFile,
  saveSettings,
  saveTrackWithMedia,
  updatePlaylist as repoUpdatePlaylist,
} from '../storage';
import {
  DEFAULT_SETTINGS,
  type AppSettings,
  type NavTab,
  type Playlist,
  type RepeatMode,
  type SortOption,
  type Track,
} from '../types/library';
import type { PlayerSnapshot, ToastMessage } from '../types/player';
import { generateId, hexToRgbString } from '../utils/format';
import { objectUrlManager } from '../utils/objectUrlManager';

const COVERS_SCOPE = 'covers';
const DEFAULT_ACCENT = '#00E5FF';

interface AppContextValue {
  // Data
  isReady: boolean;
  isImporting: boolean;
  importProgress: { done: number; total: number } | null;
  tracks: Track[];
  filteredTracks: Track[];
  playlists: Playlist[];
  coverUrls: Record<string, string>;
  queueIds: string[];
  queueTracks: Track[];
  currentTrack: Track | null;
  player: PlayerSnapshot;
  toasts: ToastMessage[];

  // UI state
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  selectedPlaylistId: string | null;
  setSelectedPlaylistId: (id: string | null) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  sortBy: SortOption;
  setSortBy: (s: SortOption) => void;
  sidebarCollapsed: boolean;
  toggleSidebar: () => void;
  nowPlayingOpen: boolean;
  setNowPlayingOpen: (open: boolean) => void;
  queueDrawerOpen: boolean;
  setQueueDrawerOpen: (open: boolean) => void;
  playlistModalTrackId: string | null;
  setPlaylistModalTrackId: (trackId: string | null) => void;

  // Library actions
  importFiles: (files: FileList | File[]) => Promise<void>;
  removeTrack: (track: Track) => Promise<void>;

  // Playlist actions
  createPlaylist: (name: string, description?: string, initialTrackIds?: string[]) => Promise<Playlist>;
  renamePlaylist: (id: string, name: string, description?: string) => Promise<void>;
  deletePlaylist: (id: string) => Promise<void>;
  addTrackToPlaylist: (playlistId: string, trackId: string) => Promise<void>;
  removeTrackFromPlaylist: (playlistId: string, trackId: string) => Promise<void>;
  reorderPlaylistTracks: (playlistId: string, fromIndex: number, toIndex: number) => Promise<void>;

  // Playback & Queue actions
  playTrack: (trackId: string, newQueueIds?: string[]) => Promise<void>;
  playNext: () => Promise<void>;
  playPrevious: () => Promise<void>;
  togglePlay: () => Promise<void>;
  seek: (seconds: number) => void;
  setVolume: (volume: number) => void;
  toggleMute: () => void;
  setPlaybackRate: (rate: number) => void;
  cycleRepeatMode: () => void;
  toggleShuffle: () => void;
  setPointA: () => void;
  setPointB: () => void;
  toggleABLoop: () => void;
  clearABLoop: () => void;

  addToQueue: (trackId: string) => void;
  removeFromQueue: (index: number) => void;
  clearQueue: () => void;
  reorderQueue: (fromIndex: number, toIndex: number) => void;
  dismissToast: (id: string) => void;
  notify: (message: string, tone?: ToastMessage['tone']) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isReady, setIsReady] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [importProgress, setImportProgress] = useState<{ done: number; total: number } | null>(null);

  const [tracks, setTracks] = useState<Track[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [coverUrls, setCoverUrls] = useState<Record<string, string>>({});
  const [queueIds, setQueueIds] = useState<string[]>([]);
  const [player, setPlayer] = useState<PlayerSnapshot>(() => audioEngine.getSnapshot());
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const [activeTab, setActiveTab] = useState<NavTab>('library');
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('dateAdded');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [nowPlayingOpen, setNowPlayingOpen] = useState(false);
  const [queueDrawerOpen, setQueueDrawerOpen] = useState(false);
  const [playlistModalTrackId, setPlaylistModalTrackId] = useState<string | null>(null);

  const tracksRef = useRef<Track[]>(tracks);
  const queueIdsRef = useRef<string[]>(queueIds);
  const playerRef = useRef<PlayerSnapshot>(player);
  const settingsRef = useRef<AppSettings>({ ...DEFAULT_SETTINGS });

  tracksRef.current = tracks;
  queueIdsRef.current = queueIds;
  playerRef.current = player;

  const notify = useCallback((message: string, tone: ToastMessage['tone'] = 'info') => {
    const id = generateId();
    setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const persistSettings = useCallback((patch: Partial<AppSettings>) => {
    settingsRef.current = { ...settingsRef.current, ...patch };
    void saveSettings(settingsRef.current);
  }, []);

  const trackMap = useMemo(() => {
    const map = new Map<string, Track>();
    for (const t of tracks) map.set(t.id, t);
    return map;
  }, [tracks]);

  const currentTrack = useMemo(
    () => (player.currentTrackId ? trackMap.get(player.currentTrackId) ?? null : null),
    [player.currentTrackId, trackMap]
  );

  // Sync dynamic ambient accent CSS custom properties with active track cover art
  useEffect(() => {
    const accent = currentTrack?.accentColor || DEFAULT_ACCENT;
    document.documentElement.style.setProperty('--accent', accent);
    document.documentElement.style.setProperty('--accent-rgb', hexToRgbString(accent));
  }, [currentTrack]);

  // Initial load from IndexedDB
  useEffect(() => {
    let active = true;
    const unsubPlayer = audioEngine.subscribe((snap) => {
      setPlayer(snap);
    });

    (async () => {
      try {
        const [loadedTracks, loadedPlaylists, loadedCovers, loadedSettings] = await Promise.all([
          getAllTracks(),
          getAllPlaylists(),
          getAllCoverBlobs(),
          loadSettings(),
        ]);

        if (!active) return;

        const urls: Record<string, string> = {};
        for (const cover of loadedCovers) {
          urls[cover.id] = objectUrlManager.getOrCreate(COVERS_SCOPE, cover.id, cover.blob);
        }

        settingsRef.current = loadedSettings;
        setTracks(loadedTracks);
        setPlaylists(loadedPlaylists);
        setCoverUrls(urls);
        setSidebarCollapsed(loadedSettings.sidebarCollapsed);

        audioEngine.setVolume(loadedSettings.volume);
        if (loadedSettings.muted !== audioEngine.getSnapshot().muted) {
          audioEngine.toggleMute();
        }
        audioEngine.setPlaybackRate(loadedSettings.playbackRate);
        audioEngine.setRepeatMode(loadedSettings.repeatMode);
        audioEngine.setShuffle(loadedSettings.shuffle);

        if (loadedTracks.length > 0) {
          setQueueIds(loadedTracks.map((t) => t.id));
          if (loadedSettings.lastTrackId) {
            const match = loadedTracks.find((t) => t.id === loadedSettings.lastTrackId);
            if (match) {
              const blob = await getAudioBlob(match.id);
              if (blob && active) {
                await audioEngine.loadTrack(match.id, blob, false, match.duration);
              }
            }
          }
        }
      } catch (err) {
        console.error('Failed to initialize IndexedDB library:', err);
        notify('Could not open local IndexedDB storage.', 'error');
      } finally {
        if (active) setIsReady(true);
      }
    })();

    return () => {
      active = false;
      unsubPlayer();
      objectUrlManager.revokeAll();
    };
  }, [notify]);

  const loadAndPlayById = useCallback(
    async (trackId: string, autoplay = true) => {
      const meta = tracksRef.current.find((t) => t.id === trackId);
      if (!meta) return;
      const blob = await getAudioBlob(trackId);
      if (!blob) {
        notify('Audio file is missing from local storage.', 'error');
        return;
      }
      persistSettings({ lastTrackId: trackId });
      await audioEngine.loadTrack(trackId, blob, autoplay, meta.duration);
    },
    [notify, persistSettings]
  );

  const playNext = useCallback(async () => {
    const queue = queueIdsRef.current;
    const snap = playerRef.current;
    if (queue.length === 0) return;

    const currentIdx = snap.currentTrackId ? queue.indexOf(snap.currentTrackId) : -1;

    if (snap.shuffle && queue.length > 1) {
      let nextIdx = currentIdx;
      while (nextIdx === currentIdx) {
        nextIdx = Math.floor(Math.random() * queue.length);
      }
      await loadAndPlayById(queue[nextIdx], true);
      return;
    }

    const nextIdx = currentIdx + 1;
    if (nextIdx < queue.length) {
      await loadAndPlayById(queue[nextIdx], true);
    } else if (snap.repeatMode === 'all') {
      await loadAndPlayById(queue[0], true);
    }
  }, [loadAndPlayById]);

  const playPrevious = useCallback(async () => {
    const snap = playerRef.current;
    if (snap.currentTime > 3) {
      audioEngine.seek(0);
      return;
    }
    const queue = queueIdsRef.current;
    if (queue.length === 0) return;

    const currentIdx = snap.currentTrackId ? queue.indexOf(snap.currentTrackId) : -1;
    const prevIdx = currentIdx > 0 ? currentIdx - 1 : snap.repeatMode === 'all' ? queue.length - 1 : 0;
    await loadAndPlayById(queue[prevIdx], true);
  }, [loadAndPlayById]);

  // Hook track ended event
  useEffect(() => {
    return audioEngine.onEnded(() => {
      void playNext();
    });
  }, [playNext]);

  const playTrack = useCallback(
    async (trackId: string, newQueueIds?: string[]) => {
      if (newQueueIds && newQueueIds.length > 0) {
        setQueueIds(newQueueIds);
      } else if (!queueIdsRef.current.includes(trackId)) {
        setQueueIds((prev) => [...prev, trackId]);
      }
      await loadAndPlayById(trackId, true);
    },
    [loadAndPlayById]
  );

  const importFiles = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files).filter(isSupportedAudioFile);
      if (list.length === 0) {
        notify('No supported audio files found (MP3, WAV, FLAC, OGG, M4A).', 'error');
        return;
      }

      setIsImporting(true);
      setImportProgress({ done: 0, total: list.length });

      const addedTracks: Track[] = [];
      const newCoverUrls: Record<string, string> = {};

      for (let i = 0; i < list.length; i++) {
        const file = list[i];
        try {
          const parsed = await parseAudioFile(file);
          await saveTrackWithMedia(parsed.track, parsed.audioBlob, parsed.coverRecord);
          addedTracks.push(parsed.track);
          if (parsed.coverRecord) {
            newCoverUrls[parsed.coverRecord.id] = objectUrlManager.getOrCreate(
              COVERS_SCOPE,
              parsed.coverRecord.id,
              parsed.coverRecord.blob
            );
          }
        } catch (err) {
          console.error('Import error for file:', file.name, err);
        }
        setImportProgress({ done: i + 1, total: list.length });
      }

      if (addedTracks.length > 0) {
        setTracks((prev) => [...addedTracks.reverse(), ...prev]);
        if (Object.keys(newCoverUrls).length > 0) {
          setCoverUrls((prev) => ({ ...prev, ...newCoverUrls }));
        }
        setQueueIds((prev) => {
          const existing = new Set(prev);
          const toAdd = addedTracks.map((t) => t.id).filter((id) => !existing.has(id));
          return [...prev, ...toAdd];
        });
        notify(
          addedTracks.length === 1
            ? `Imported "${addedTracks[0].title}"`
            : `Imported ${addedTracks.length} tracks to offline library`,
          'success'
        );
      } else {
        notify('Failed to import selected audio files.', 'error');
      }

      setIsImporting(false);
      setImportProgress(null);
    },
    [notify]
  );

  const removeTrack = useCallback(
    async (track: Track) => {
      try {
        await repoDeleteTrack(track);
        if (playerRef.current.currentTrackId === track.id) {
          audioEngine.clearTrack();
        }
        setTracks((prev) => prev.filter((t) => t.id !== track.id));
        setQueueIds((prev) => prev.filter((id) => id !== track.id));
        setPlaylists((prev) =>
          prev.map((pl) => ({
            ...pl,
            trackIds: pl.trackIds.filter((id) => id !== track.id),
          }))
        );
        if (track.coverId) {
          setCoverUrls((prev) => {
            const copy = { ...prev };
            delete copy[track.coverId!];
            return copy;
          });
        }
        notify(`Removed "${track.title}"`, 'info');
      } catch {
        notify('Failed to delete track.', 'error');
      }
    },
    [notify]
  );

  // --- Playlists ---

  const createPlaylist = useCallback(
    async (name: string, description = '', initialTrackIds: string[] = []) => {
      const pl = await repoCreatePlaylist(name, description, initialTrackIds);
      setPlaylists((prev) => [pl, ...prev]);
      notify(`Created playlist "${pl.name}"`, 'success');
      return pl;
    },
    [notify]
  );

  const renamePlaylist = useCallback(async (id: string, name: string, description?: string) => {
    setPlaylists((prev) => {
      const target = prev.find((p) => p.id === id);
      if (!target) return prev;
      const updated = { ...target, name, description, updatedAt: Date.now() };
      void repoUpdatePlaylist(updated);
      return prev.map((p) => (p.id === id ? updated : p));
    });
  }, []);

  const deletePlaylist = useCallback(
    async (id: string) => {
      await repoDeletePlaylist(id);
      setPlaylists((prev) => prev.filter((p) => p.id !== id));
      setSelectedPlaylistId((cur) => (cur === id ? null : cur));
      notify('Playlist deleted', 'info');
    },
    [notify]
  );

  const addTrackToPlaylist = useCallback(
    async (playlistId: string, trackId: string) => {
      const target = playlists.find((p) => p.id === playlistId);
      if (!target) return;
      if (target.trackIds.includes(trackId)) {
        notify(`Already in "${target.name}"`, 'info');
        return;
      }
      const updated = await repoUpdatePlaylist({
        ...target,
        trackIds: [...target.trackIds, trackId],
      });
      setPlaylists((prev) => prev.map((p) => (p.id === playlistId ? updated : p)));
      notify(`Added to "${target.name}"`, 'success');
    },
    [notify, playlists]
  );

  const removeTrackFromPlaylist = useCallback(
    async (playlistId: string, trackId: string) => {
      const target = playlists.find((p) => p.id === playlistId);
      if (!target) return;
      const updated = await repoUpdatePlaylist({
        ...target,
        trackIds: target.trackIds.filter((id) => id !== trackId),
      });
      setPlaylists((prev) => prev.map((p) => (p.id === playlistId ? updated : p)));
    },
    [playlists]
  );

  const reorderPlaylistTracks = useCallback(
    async (playlistId: string, fromIndex: number, toIndex: number) => {
      const target = playlists.find((p) => p.id === playlistId);
      if (!target) return;
      if (toIndex < 0 || toIndex >= target.trackIds.length || fromIndex === toIndex) return;
      const next = [...target.trackIds];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      const updated = await repoUpdatePlaylist({ ...target, trackIds: next });
      setPlaylists((prev) => prev.map((p) => (p.id === playlistId ? updated : p)));
    },
    [playlists]
  );

  // --- Controls ---

  const togglePlay = useCallback(async () => {
    if (!playerRef.current.currentTrackId && queueIdsRef.current.length > 0) {
      await loadAndPlayById(queueIdsRef.current[0], true);
      return;
    }
    await audioEngine.togglePlay();
  }, [loadAndPlayById]);

  const seek = useCallback((seconds: number) => audioEngine.seek(seconds), []);

  const setVolume = useCallback(
    (volume: number) => {
      audioEngine.setVolume(volume);
      persistSettings({ volume, muted: volume === 0 });
    },
    [persistSettings]
  );

  const toggleMute = useCallback(() => {
    audioEngine.toggleMute();
    persistSettings({ muted: audioEngine.getSnapshot().muted });
  }, [persistSettings]);

  const setPlaybackRate = useCallback(
    (rate: number) => {
      audioEngine.setPlaybackRate(rate);
      persistSettings({ playbackRate: rate });
    },
    [persistSettings]
  );

  const cycleRepeatMode = useCallback(() => {
    const order: RepeatMode[] = ['off', 'all', 'one'];
    const current = playerRef.current.repeatMode;
    const next = order[(order.indexOf(current) + 1) % order.length];
    audioEngine.setRepeatMode(next);
    persistSettings({ repeatMode: next });
  }, [persistSettings]);

  const toggleShuffle = useCallback(() => {
    const next = !playerRef.current.shuffle;
    audioEngine.setShuffle(next);
    persistSettings({ shuffle: next });
  }, [persistSettings]);

  const toggleSidebar = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      persistSettings({ sidebarCollapsed: next });
      return next;
    });
  }, [persistSettings]);

  // --- Queue ---

  const addToQueue = useCallback(
    (trackId: string) => {
      setQueueIds((prev) => [...prev, trackId]);
      const t = trackMap.get(trackId);
      if (t) notify(`Queued "${t.title}"`, 'info');
    },
    [notify, trackMap]
  );

  const removeFromQueue = useCallback((index: number) => {
    setQueueIds((prev) => prev.filter((_, idx) => idx !== index));
  }, []);

  const clearQueue = useCallback(() => {
    setQueueIds([]);
  }, []);

  const reorderQueue = useCallback((fromIndex: number, toIndex: number) => {
    setQueueIds((prev) => {
      if (toIndex < 0 || toIndex >= prev.length || fromIndex === toIndex) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
  }, []);

  // --- Filtered & Sorted Library ---

  const filteredTracks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = q
      ? tracks.filter(
          (t) =>
            t.title.toLowerCase().includes(q) ||
            t.artist.toLowerCase().includes(q) ||
            t.album.toLowerCase().includes(q) ||
            t.fileName.toLowerCase().includes(q)
        )
      : [...tracks];

    list.sort((a, b) => {
      switch (sortBy) {
        case 'title':
          return a.title.localeCompare(b.title, undefined, { sensitivity: 'base' });
        case 'artist':
          return a.artist.localeCompare(b.artist, undefined, { sensitivity: 'base' });
        case 'duration':
          return b.duration - a.duration;
        case 'dateAdded':
        default:
          return b.dateAdded - a.dateAdded;
      }
    });

    return list;
  }, [tracks, searchQuery, sortBy]);

  const queueTracks = useMemo(() => {
    const out: Track[] = [];
    for (const id of queueIds) {
      const t = trackMap.get(id);
      if (t) out.push(t);
    }
    return out;
  }, [queueIds, trackMap]);

  const value: AppContextValue = {
    isReady,
    isImporting,
    importProgress,
    tracks,
    filteredTracks,
    playlists,
    coverUrls,
    queueIds,
    queueTracks,
    currentTrack,
    player,
    toasts,

    activeTab,
    setActiveTab,
    selectedPlaylistId,
    setSelectedPlaylistId,
    searchQuery,
    setSearchQuery,
    sortBy,
    setSortBy,
    sidebarCollapsed,
    toggleSidebar,
    nowPlayingOpen,
    setNowPlayingOpen,
    queueDrawerOpen,
    setQueueDrawerOpen,
    playlistModalTrackId,
    setPlaylistModalTrackId,

    importFiles,
    removeTrack,
    createPlaylist,
    renamePlaylist,
    deletePlaylist,
    addTrackToPlaylist,
    removeTrackFromPlaylist,
    reorderPlaylistTracks,

    playTrack,
    playNext,
    playPrevious,
    togglePlay,
    seek,
    setVolume,
    toggleMute,
    setPlaybackRate,
    cycleRepeatMode,
    toggleShuffle,
    setPointA: () => audioEngine.setPointA(),
    setPointB: () => audioEngine.setPointB(),
    toggleABLoop: () => audioEngine.toggleABLoop(),
    clearABLoop: () => audioEngine.clearABLoop(),

    addToQueue,
    removeFromQueue,
    clearQueue,
    reorderQueue,
    dismissToast,
    notify,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}
