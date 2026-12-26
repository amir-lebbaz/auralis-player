import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { audioEngine } from '../audio/AudioEngine';
import {
  MediaLibrary,
  PlaybackBridge,
  isNativeAndroid,
  toWebAudioSrc,
  type NativeAudioTrack,
} from '../native';
import {
  cleanupOrphanCoverBlobs,
  clearResumePosition,
  createPlaylist as repoCreatePlaylist,
  deletePlaylist as repoDeletePlaylist,
  deleteTrack as repoDeleteTrack,
  getAllCoverBlobs,
  getAllPlaylists,
  getAllTracks,
  getAudioBlob,
  isSupportedAudioFile,
  loadAllResumePositions,
  loadQueueState,
  loadScanSettings,
  loadSettings,
  parseAudioFile,
  saveQueueState,
  saveResumePosition,
  saveScanSettings,
  saveSettings,
  saveTrackWithMedia,
  updatePlaylist as repoUpdatePlaylist,
} from '../storage';
import {
  DEFAULT_SCAN_SETTINGS,
  DEFAULT_SETTINGS,
  type AccentThemeId,
  type AppLocale,
  type AppSettings,
  type AudioFormat,
  type NavTab,
  type Playlist,
  type RepeatMode,
  type ScanSettings,
  type SortOption,
  type ThemeMode,
  type Track,
} from '../types/library';
import type { PlayerSnapshot, ToastMessage } from '../types/player';
import { applyLocaleDirection, useI18n, type TranslationKey } from '../i18n';
import { fuzzyFilterTracks } from '../utils/fuzzySearch';
import { generateId } from '../utils/format';
import { objectUrlManager } from '../utils/objectUrlManager';
import type {
  SearchWorkerRequest,
  SearchWorkerResponse,
  SearchWorkerTrack,
} from '../workers/searchWorker';

const COVERS_SCOPE = 'covers';
const UNDO_TIMEOUT_MS = 5200;
const RESUME_SAVE_INTERVAL_MS = 15000;

const ACCENT_PALETTE = [
  '#00E5FF',
  '#10B981',
  '#F59E0B',
  '#EC4899',
  '#8B5CF6',
  '#38BDF8',
];

function inferFormat(filePath: string, mimeType: string): AudioFormat {
  const lowerPath = filePath.toLowerCase();
  if (lowerPath.endsWith('.mp3')) return 'mp3';
  if (lowerPath.endsWith('.wav')) return 'wav';
  if (lowerPath.endsWith('.flac')) return 'flac';
  if (lowerPath.endsWith('.ogg')) return 'ogg';
  if (lowerPath.endsWith('.m4a') || lowerPath.endsWith('.mp4')) return 'm4a';

  const lowerMime = mimeType.toLowerCase();
  if (lowerMime.includes('mpeg') || lowerMime.includes('mp3')) return 'mp3';
  if (lowerMime.includes('wav')) return 'wav';
  if (lowerMime.includes('flac')) return 'flac';
  if (lowerMime.includes('ogg')) return 'ogg';
  if (lowerMime.includes('mp4') || lowerMime.includes('m4a') || lowerMime.includes('aac')) {
    return 'm4a';
  }
  return 'unknown';
}

function stableAccentForId(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) | 0;
  }
  return ACCENT_PALETTE[Math.abs(hash) % ACCENT_PALETTE.length];
}

function mapNativeTrackToTrack(native: NativeAudioTrack): Track {
  const filePath = native.filePath || '';
  const parts = filePath.split(/[/\\]/);
  const fileName = parts[parts.length - 1] || native.title || native.id;
  return {
    id: native.id,
    title: native.title || fileName,
    artist: native.artist || 'Unknown Artist',
    album: native.album || 'Unknown Album',
    duration: Number.isFinite(native.duration) ? Math.max(0, native.duration) : 0,
    mimeType: native.mimeType || 'audio/mpeg',
    fileName,
    fileSize: native.size || 0,
    format: inferFormat(filePath, native.mimeType || ''),
    dateAdded: native.dateAdded || Date.now(),
    coverId: null,
    accentColor: stableAccentForId(native.id),
    gradientSeed: native.id,
    source: 'native',
    folderName: native.folderName || 'Music',
    filePath,
    contentUri: native.contentUri,
    albumArtUri: native.albumArtPath || undefined,
    bitrate: native.bitrate || undefined,
  };
}

interface ToastOptions {
  actionLabel?: string;
  onAction?: () => void;
  durationMs?: number;
}

interface AppContextValue {
  // Data
  isReady: boolean;
  isImporting: boolean;
  isScanning: boolean;
  importProgress: { done: number; total: number } | null;
  tracks: Track[];
  filteredTracks: Track[];
  availableFolders: string[];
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
  folderFilter: string | null;
  setFolderFilter: (folder: string | null) => void;
  formatFilter: AudioFormat | 'all';
  setFormatFilter: (format: AudioFormat | 'all') => void;
  minDurationFilter: number;
  setMinDurationFilter: (seconds: number) => void;
  minBitrateFilter: number;
  setMinBitrateFilter: (kbps: number) => void;
  sidebarCollapsed: boolean;
  toggleSidebar: () => void;
  nowPlayingOpen: boolean;
  setNowPlayingOpen: (open: boolean) => void;
  queueDrawerOpen: boolean;
  setQueueDrawerOpen: (open: boolean) => void;
  playlistModalTrackId: string | null;
  setPlaylistModalTrackId: (trackId: string | null) => void;
  carModeOpen: boolean;
  setCarModeOpen: (open: boolean) => void;
  touchLockActive: boolean;
  setTouchLockActive: (active: boolean) => void;

  // Theme, Accent, Locale, Settings
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
  accentTheme: AccentThemeId;
  setAccentTheme: (accent: AccentThemeId) => void;
  locale: AppLocale;
  setLocale: (locale: AppLocale) => void;
  t: (key: TranslationKey) => string;
  scanSettings: ScanSettings;
  updateScanSettings: (patch: Partial<ScanSettings>) => Promise<void>;
  resumeEnabled: boolean;
  setResumeEnabled: (enabled: boolean) => void;
  autoPlayOnConnect: boolean;
  setAutoPlayOnConnect: (enabled: boolean) => void;

  // Library actions
  importFiles: (files: FileList | File[]) => Promise<void>;
  rescanLibrary: () => Promise<void>;
  removeTrack: (track: Track) => Promise<void>;
  cleanupOrphanCovers: () => Promise<number>;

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
  notify: (message: string, tone?: ToastMessage['tone'], options?: ToastOptions) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isReady, setIsReady] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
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
  const [workerSearchIds, setWorkerSearchIds] = useState<string[] | null>(null);
  const [sortBy, setSortBy] = useState<SortOption>('dateAdded');
  const [folderFilter, setFolderFilter] = useState<string | null>(null);
  const [formatFilter, setFormatFilter] = useState<AudioFormat | 'all'>('all');
  const [minDurationFilter, setMinDurationFilter] = useState(0);
  const [minBitrateFilter, setMinBitrateFilter] = useState(0);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [nowPlayingOpen, setNowPlayingOpen] = useState(false);
  const [queueDrawerOpen, setQueueDrawerOpen] = useState(false);
  const [playlistModalTrackId, setPlaylistModalTrackId] = useState<string | null>(null);
  const [carModeOpen, setCarModeOpen] = useState(false);
  const [touchLockActive, setTouchLockActive] = useState(false);

  const [themeMode, setThemeModeState] = useState<ThemeMode>(
    DEFAULT_SETTINGS.themeMode ?? 'dark-slate'
  );
  const [accentTheme, setAccentThemeState] = useState<AccentThemeId>(
    DEFAULT_SETTINGS.accentTheme ?? 'aqua'
  );
  const [locale, setLocaleState] = useState<AppLocale>(DEFAULT_SETTINGS.locale ?? 'en');
  const [scanSettings, setScanSettings] = useState<ScanSettings>({
    ...DEFAULT_SCAN_SETTINGS,
    excludedFolders: [...DEFAULT_SCAN_SETTINGS.excludedFolders],
  });
  const [resumeEnabled, setResumeEnabledState] = useState<boolean>(
    DEFAULT_SETTINGS.resumeEnabled ?? true
  );
  const [autoPlayOnConnect, setAutoPlayOnConnectState] = useState<boolean>(
    DEFAULT_SETTINGS.autoPlayOnConnect ?? false
  );

  const { t } = useI18n(locale);

  const tracksRef = useRef<Track[]>(tracks);
  const queueIdsRef = useRef<string[]>(queueIds);
  const playerRef = useRef<PlayerSnapshot>(player);
  const settingsRef = useRef<AppSettings>({ ...DEFAULT_SETTINGS });
  const scanSettingsRef = useRef<ScanSettings>(scanSettings);
  const resumePositionsRef = useRef<Record<string, number>>({});
  const resumeEnabledRef = useRef<boolean>(resumeEnabled);
  const autoPlayOnConnectRef = useRef<boolean>(autoPlayOnConnect);
  const coverUrlsRef = useRef<Record<string, string>>(coverUrls);
  const pendingDeletesRef = useRef<Map<string, number>>(new Map());
  const toastTimersRef = useRef<Map<string, number>>(new Map());
  const consecutiveErrorsRef = useRef(0);
  const lastResumeSaveAtRef = useRef(0);
  const lastSyncedBridgeRef = useRef<{
    trackId: string | null;
    isPlaying: boolean;
    duration: number;
    playbackRate: number;
    lastPos: number;
    lastSyncMs: number;
  }>({
    trackId: null,
    isPlaying: false,
    duration: 0,
    playbackRate: 1.0,
    lastPos: 0,
    lastSyncMs: 0,
  });
  const preloadedForTrackRef = useRef<string | null>(null);
  const currentTrackRef = useRef<Track | null>(null);
  const searchWorkerRef = useRef<Worker | null>(null);
  const searchReqIdRef = useRef(0);

  tracksRef.current = tracks;
  queueIdsRef.current = queueIds;
  playerRef.current = player;
  scanSettingsRef.current = scanSettings;
  resumeEnabledRef.current = resumeEnabled;
  autoPlayOnConnectRef.current = autoPlayOnConnect;
  coverUrlsRef.current = coverUrls;

  const dismissToast = useCallback((id: string) => {
    const timer = toastTimersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      toastTimersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  }, []);

  const notify = useCallback(
    (message: string, tone: ToastMessage['tone'] = 'info', options?: ToastOptions) => {
      const id = generateId();
      const timeoutMs = options?.durationMs ?? (options?.onAction ? UNDO_TIMEOUT_MS : 3400);
      const toast: ToastMessage = {
        id,
        message,
        tone,
        actionLabel: options?.actionLabel,
        onAction: options?.onAction,
      };
      setToasts((prev) => [...prev.slice(-3), toast]);
      const timer = window.setTimeout(() => {
        toastTimersRef.current.delete(id);
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, timeoutMs);
      toastTimersRef.current.set(id, timer);
    },
    []
  );

  const persistSettings = useCallback((patch: Partial<AppSettings>) => {
    settingsRef.current = { ...settingsRef.current, ...patch };
    void saveSettings(settingsRef.current);
  }, []);

  // Apply theme, accent, and locale direction to document root
  useEffect(() => {
    const root = document.documentElement;
    if (themeMode === 'oled-black') {
      root.setAttribute('data-theme', 'oled-black');
    } else {
      root.removeAttribute('data-theme');
    }
  }, [themeMode]);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-accent', accentTheme);
    root.style.removeProperty('--accent');
    root.style.removeProperty('--accent-rgb');
  }, [accentTheme]);

  useEffect(() => {
    applyLocaleDirection(locale);
  }, [locale]);

  const setThemeMode = useCallback(
    (mode: ThemeMode) => {
      setThemeModeState(mode);
      persistSettings({ themeMode: mode });
    },
    [persistSettings]
  );

  const setAccentTheme = useCallback(
    (accent: AccentThemeId) => {
      setAccentThemeState(accent);
      persistSettings({ accentTheme: accent });
    },
    [persistSettings]
  );

  const setLocale = useCallback(
    (next: AppLocale) => {
      setLocaleState(next);
      persistSettings({ locale: next });
    },
    [persistSettings]
  );

  const setResumeEnabled = useCallback(
    (enabled: boolean) => {
      setResumeEnabledState(enabled);
      persistSettings({ resumeEnabled: enabled });
    },
    [persistSettings]
  );

  const setAutoPlayOnConnect = useCallback(
    (enabled: boolean) => {
      setAutoPlayOnConnectState(enabled);
      persistSettings({ autoPlayOnConnect: enabled });
      setScanSettings((prev) => {
        const updated = { ...prev, autoPlayOnConnect: enabled };
        void saveScanSettings(updated);
        return updated;
      });
    },
    [persistSettings]
  );

  const updateScanSettings = useCallback(
    async (patch: Partial<ScanSettings>) => {
      const next: ScanSettings = {
        ...scanSettingsRef.current,
        ...patch,
      };
      scanSettingsRef.current = next;
      setScanSettings(next);
      if (typeof patch.autoPlayOnConnect === 'boolean') {
        setAutoPlayOnConnectState(patch.autoPlayOnConnect);
        persistSettings({ autoPlayOnConnect: patch.autoPlayOnConnect });
      }
      await saveScanSettings(next);
    },
    [persistSettings]
  );

  // Web Worker fuzzy search initialization
  useEffect(() => {
    if (typeof Worker === 'undefined') return;
    try {
      const worker = new Worker(new URL('../workers/searchWorker.ts', import.meta.url), {
        type: 'module',
      });
      worker.onmessage = (event: MessageEvent<SearchWorkerResponse>) => {
        const msg = event.data;
        if (!msg || msg.type !== 'RESULTS') return;
        if (msg.requestId !== searchReqIdRef.current) return;
        setWorkerSearchIds(msg.trackIds);
      };
      worker.onerror = () => {
        worker.terminate();
        searchWorkerRef.current = null;
        setWorkerSearchIds(null);
      };
      searchWorkerRef.current = worker;
      return () => {
        worker.terminate();
        searchWorkerRef.current = null;
      };
    } catch {
      searchWorkerRef.current = null;
    }
  }, []);

  // Keep search worker index synced with tracks
  useEffect(() => {
    const worker = searchWorkerRef.current;
    if (!worker) return;
    const payload: SearchWorkerTrack[] = tracks.map((track) => ({
      id: track.id,
      title: track.title,
      artist: track.artist,
      album: track.album,
      fileName: track.fileName,
      folderName: track.folderName,
    }));
    const msg: SearchWorkerRequest = { type: 'INDEX', tracks: payload };
    worker.postMessage(msg);
  }, [tracks]);

  // Execute fuzzy search via Web Worker when query changes
  useEffect(() => {
    const q = searchQuery.trim();
    const reqId = ++searchReqIdRef.current;
    if (!q) {
      setWorkerSearchIds(null);
      return;
    }
    const worker = searchWorkerRef.current;
    if (!worker) {
      setWorkerSearchIds(null);
      return;
    }
    const msg: SearchWorkerRequest = { type: 'SEARCH', requestId: reqId, query: q };
    worker.postMessage(msg);
  }, [searchQuery, tracks]);

  const trackMap = useMemo(() => {
    const map = new Map<string, Track>();
    for (const track of tracks) map.set(track.id, track);
    return map;
  }, [tracks]);

  const currentTrack = useMemo(
    () => (player.currentTrackId ? trackMap.get(player.currentTrackId) ?? null : null),
    [player.currentTrackId, trackMap]
  );

  // Native Android library scan (never copies audio bytes into IndexedDB)
  const runNativeScan = useCallback(
    async (opts?: ScanSettings, requestIfNeeded = true): Promise<Track[]> => {
      if (!isNativeAndroid()) return [];
      const options = opts ?? scanSettingsRef.current;
      setIsScanning(true);
      try {
        let perm = await MediaLibrary.checkPermission();
        if (!perm.granted && requestIfNeeded) {
          perm = await MediaLibrary.requestPermission();
        }
        if (!perm.granted) {
          notify('Storage audio permission is required to scan your library.', 'error');
          return [];
        }

        const result = await MediaLibrary.scanAudio({
          minDurationSec: options.minDurationSec,
          excludedFolders: options.excludedFolders,
        });

        const nativeTracks: Track[] = [];
        const nativeCovers: Record<string, string> = {};

        for (const item of result.tracks) {
          const mapped = mapNativeTrackToTrack(item);
          nativeTracks.push(mapped);
          if (item.albumArtPath) {
            nativeCovers[mapped.id] = toWebAudioSrc(item.albumArtPath);
          }
        }

        setTracks((prev) => {
          const indexedDbTracks = prev.filter((track) => track.source !== 'native');
          return [...nativeTracks, ...indexedDbTracks];
        });

        if (Object.keys(nativeCovers).length > 0) {
          setCoverUrls((prev) => ({ ...prev, ...nativeCovers }));
        }

        setQueueIds((prev) => {
          if (prev.length > 0) return prev;
          return nativeTracks.map((track) => track.id);
        });

        return nativeTracks;
      } catch (err) {
        console.error('Native library scan failed:', err);
        notify('Failed to scan device audio library.', 'error');
        return [];
      } finally {
        setIsScanning(false);
      }
    },
    [notify]
  );

  const rescanLibrary = useCallback(async () => {
    if (!isNativeAndroid()) {
      notify('Device auto-scan is available on Android. Use Import on web.', 'info');
      return;
    }
    const found = await runNativeScan(scanSettingsRef.current, true);
    if (found.length > 0) {
      notify(`Scanned ${found.length} audio tracks from device`, 'success');
    } else {
      notify('No matching audio tracks found with current filters.', 'info');
    }
  }, [notify, runNativeScan]);

  // Helper to load track audio from native URL or IndexedDB Blob without copying native files
  const loadTrackSource = useCallback(
    async (meta: Track, autoplay: boolean, restoreResume = true): Promise<boolean> => {
      if (meta.source === 'native' && meta.filePath) {
        const src = toWebAudioSrc(meta.filePath);
        if (!src) return false;
        await audioEngine.loadTrackUrl(meta.id, src, autoplay, meta.duration);
      } else {
        const blob = await getAudioBlob(meta.id);
        if (!blob) return false;
        await audioEngine.loadTrack(meta.id, blob, autoplay, meta.duration);
      }

      if (restoreResume && resumeEnabledRef.current) {
        const savedPos = resumePositionsRef.current[meta.id] ?? 0;
        const limit = meta.duration > 0 ? Math.max(0, meta.duration - 5) : Infinity;
        if (savedPos > 5 && savedPos < limit) {
          audioEngine.seek(savedPos);
        }
      }
      return true;
    },
    []
  );

  const saveCurrentResumePosition = useCallback((force = false) => {
    if (!resumeEnabledRef.current) return;
    const snap = playerRef.current;
    if (!snap.currentTrackId) return;
    const now = Date.now();
    if (!force && now - lastResumeSaveAtRef.current < RESUME_SAVE_INTERVAL_MS) return;
    lastResumeSaveAtRef.current = now;

    const pos = audioEngine.getCurrentTime();
    if (snap.duration > 0 && pos >= snap.duration - 3) {
      delete resumePositionsRef.current[snap.currentTrackId];
      void clearResumePosition(snap.currentTrackId);
      return;
    }
    if (pos > 1) {
      resumePositionsRef.current[snap.currentTrackId] = pos;
      void saveResumePosition(snap.currentTrackId, pos);
    }
  }, []);

  // Initial load from IndexedDB + native scan on Android
  useEffect(() => {
    let active = true;
    const unsubPlayer = audioEngine.subscribe((snap) => {
      setPlayer(snap);
    });

    (async () => {
      try {
        const [
          loadedTracks,
          loadedPlaylists,
          loadedCovers,
          loadedSettings,
          loadedScanSettings,
          loadedQueueState,
          loadedResumePositions,
        ] = await Promise.all([
          getAllTracks(),
          getAllPlaylists(),
          getAllCoverBlobs(),
          loadSettings(),
          loadScanSettings(),
          loadQueueState(),
          loadAllResumePositions(),
        ]);

        if (!active) return;

        const urls: Record<string, string> = {};
        for (const cover of loadedCovers) {
          urls[cover.id] = objectUrlManager.getOrCreate(COVERS_SCOPE, cover.id, cover.blob);
        }

        const taggedTracks = loadedTracks.map((track) => ({
          ...track,
          source: track.source ?? ('indexeddb' as const),
        }));

        settingsRef.current = loadedSettings;
        scanSettingsRef.current = loadedScanSettings;
        resumePositionsRef.current = loadedResumePositions;

        const initialTheme = loadedSettings.themeMode ?? 'dark-slate';
        const initialAccent = loadedSettings.accentTheme ?? 'aqua';
        const initialLocale = loadedSettings.locale ?? 'en';
        const initialResume = loadedSettings.resumeEnabled ?? true;
        const initialAutoPlay =
          loadedSettings.autoPlayOnConnect ?? loadedScanSettings.autoPlayOnConnect;

        setThemeModeState(initialTheme);
        setAccentThemeState(initialAccent);
        setLocaleState(initialLocale);
        setResumeEnabledState(initialResume);
        setAutoPlayOnConnectState(initialAutoPlay);
        setScanSettings(loadedScanSettings);

        setTracks(taggedTracks);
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

        let allTracks: Track[] = taggedTracks;
        if (isNativeAndroid()) {
          const scanned = await runNativeScan(loadedScanSettings, true);
          if (!active) return;
          if (scanned.length > 0) {
            allTracks = [...scanned, ...taggedTracks];
          }
        }

        // Restore queue state if valid
        const validIds = new Set(allTracks.map((track) => track.id));
        const restoredQueue = loadedQueueState.trackIds.filter((id) => validIds.has(id));
        if (restoredQueue.length > 0) {
          setQueueIds(restoredQueue);
        } else if (allTracks.length > 0) {
          setQueueIds(allTracks.map((track) => track.id));
        }

        // Restore last track without autoplay
        const restoreTrackId =
          (loadedQueueState.currentTrackId && validIds.has(loadedQueueState.currentTrackId)
            ? loadedQueueState.currentTrackId
            : null) ??
          (loadedSettings.lastTrackId && validIds.has(loadedSettings.lastTrackId)
            ? loadedSettings.lastTrackId
            : null);

        if (restoreTrackId) {
          const match = allTracks.find((track) => track.id === restoreTrackId);
          if (match && active) {
            await loadTrackSource(match, false, initialResume);
          }
        }
      } catch (err) {
        console.error('Failed to initialize library:', err);
        notify('Could not open local storage.', 'error');
      } finally {
        if (active) setIsReady(true);
      }
    })();

    return () => {
      active = false;
      unsubPlayer();
      objectUrlManager.revokeAll();
      for (const timer of pendingDeletesRef.current.values()) {
        window.clearTimeout(timer);
      }
      pendingDeletesRef.current.clear();
      for (const timer of toastTimersRef.current.values()) {
        window.clearTimeout(timer);
      }
      toastTimersRef.current.clear();
    };
  }, [loadTrackSource, notify, runNativeScan]);

  // Persist queue state when ready
  useEffect(() => {
    if (!isReady) return;
    const currentId = player.currentTrackId;
    const currentIndex = currentId ? queueIds.indexOf(currentId) : -1;
    void saveQueueState({
      trackIds: queueIds,
      currentTrackId: currentId,
      currentIndex,
    });
  }, [isReady, queueIds, player.currentTrackId]);

  // Keep currentTrackRef in sync for non-rendering time subscribers
  currentTrackRef.current = currentTrack;

  // Persist resume position at most once every 15s while playing (via subscribeTime, zero re-renders)
  // plus immediately on visibilitychange (hidden)
  useEffect(() => {
    const unsub = audioEngine.subscribeTime((time) => {
      if (!playerRef.current.isPlaying) return;
      if (time > 1) {
        consecutiveErrorsRef.current = 0;
      }
      saveCurrentResumePosition(false);
    });
    const onVisibility = () => {
      if (document.hidden && playerRef.current.isPlaying) {
        saveCurrentResumePosition(true);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      unsub();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [saveCurrentResumePosition]);

  // Save resume position immediately when pausing
  const wasPlayingRef = useRef(false);
  useEffect(() => {
    if (wasPlayingRef.current && !player.isPlaying) {
      saveCurrentResumePosition(true);
    }
    wasPlayingRef.current = player.isPlaying;
  }, [player.isPlaying, saveCurrentResumePosition]);

  // Sync PlaybackBridge state on Android with PAUSE-SAFE real seek/drift detection
  const syncBridge = useCallback((time: number, force = false) => {
    if (!isNativeAndroid()) return;
    const snap = playerRef.current;
    const track = currentTrackRef.current;
    const nowMs = Date.now();
    const last = lastSyncedBridgeRef.current;
    const trackChanged = last.trackId !== snap.currentTrackId;
    const playChanged = last.isPlaying !== snap.isPlaying;
    const metaChanged =
      last.duration !== snap.duration || last.playbackRate !== snap.playbackRate;

    let seeked = false;
    if (!trackChanged && !playChanged) {
      if (snap.isPlaying) {
        const expected =
          last.lastPos + ((nowMs - last.lastSyncMs) / 1000) * Math.max(0.5, snap.playbackRate);
        seeked = Math.abs(time - expected) >= 1.5;
      } else {
        // Still sync immediately if user seeks while paused
        seeked = Math.abs(time - last.lastPos) >= 1.5;
      }
    }

    if (!force && !trackChanged && !playChanged && !metaChanged && !seeked) return;

    lastSyncedBridgeRef.current = {
      trackId: snap.currentTrackId,
      isPlaying: snap.isPlaying,
      duration: snap.duration,
      playbackRate: snap.playbackRate,
      lastPos: time,
      lastSyncMs: nowMs,
    };

    if (!track) {
      void PlaybackBridge.stopService();
      return;
    }

    void PlaybackBridge.updateState({
      title: track.title,
      artist: track.artist,
      album: track.album,
      coverPath: track.albumArtUri ?? null,
      isPlaying: snap.isPlaying,
      positionSec: time,
      durationSec: snap.duration || track.duration,
    });
  }, []);

  // Discrete state transitions (track, play/pause, duration, playbackRate)
  useEffect(() => {
    syncBridge(audioEngine.getCurrentTime(), false);
  }, [currentTrack, player.currentTrackId, player.isPlaying, player.duration, player.playbackRate, syncBridge]);

  // Continuous time subscription for true seek detection ONLY (zero re-renders)
  useEffect(() => {
    if (!isNativeAndroid()) return;
    return audioEngine.subscribeTime((time) => {
      syncBridge(time, false);
    });
  }, [syncBridge]);

  const loadAndPlayById = useCallback(
    async (trackId: string, autoplay = true) => {
      const meta = tracksRef.current.find((track) => track.id === trackId);
      if (!meta) return;

      // Save previous track's position before switching
      if (playerRef.current.currentTrackId && playerRef.current.currentTrackId !== trackId) {
        saveCurrentResumePosition(true);
      }

      persistSettings({ lastTrackId: trackId });
      const ok = await loadTrackSource(meta, autoplay, true);
      if (!ok) {
        notify('Audio file is missing from local storage.', 'error');
      }
    },
    [loadTrackSource, notify, persistSettings, saveCurrentResumePosition]
  );

  // DEFERRED preloadNext: only trigger when active track enters the last 15s (or crossfade + 10s)
  // to prevent Android Capacitor HTTPS I/O and decoder thread contention on track start.
  useEffect(() => {
    preloadedForTrackRef.current = null;
    const currentId = player.currentTrackId;
    if (!currentId || queueIds.length < 2 || player.shuffle) return;

    const idx = queueIds.indexOf(currentId);
    if (idx === -1) return;

    const nextIdx = idx + 1 < queueIds.length ? idx + 1 : player.repeatMode === 'all' ? 0 : -1;
    if (nextIdx === -1) return;

    const nextId = queueIds[nextIdx];
    const nextMeta = trackMap.get(nextId);
    if (!nextMeta) return;

    let cancelled = false;
    const unsub = audioEngine.subscribeTime((time) => {
      if (cancelled || preloadedForTrackRef.current === nextMeta.id) return;
      const snap = playerRef.current;
      if (!snap.isPlaying || snap.duration <= 0) return;

      const leadSec = Math.max(15, 10 + 8); // safe headroom covering max 8s crossfade
      if (snap.duration - time > leadSec) return;

      preloadedForTrackRef.current = nextMeta.id;
      if (nextMeta.source === 'native' && nextMeta.filePath) {
        const src = toWebAudioSrc(nextMeta.filePath);
        if (src) audioEngine.preloadNext(src, nextMeta.id);
      } else {
        void getAudioBlob(nextMeta.id).then((blob) => {
          if (!cancelled && blob) {
            audioEngine.preloadNext(blob, nextMeta.id);
          }
        });
      }
    });

    return () => {
      cancelled = true;
      unsub();
    };
  }, [player.currentTrackId, player.repeatMode, player.shuffle, queueIds, trackMap]);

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
    if (audioEngine.getCurrentTime() > 3) {
      audioEngine.seek(0);
      return;
    }
    const queue = queueIdsRef.current;
    if (queue.length === 0) return;

    const currentIdx = snap.currentTrackId ? queue.indexOf(snap.currentTrackId) : -1;
    const prevIdx =
      currentIdx > 0 ? currentIdx - 1 : snap.repeatMode === 'all' ? queue.length - 1 : 0;
    await loadAndPlayById(queue[prevIdx], true);
  }, [loadAndPlayById]);

  // Hook track ended event
  useEffect(() => {
    return audioEngine.onEnded(() => {
      const endedId = playerRef.current.currentTrackId;
      if (endedId) {
        delete resumePositionsRef.current[endedId];
        void clearResumePosition(endedId);
      }
      void playNext();
    });
  }, [playNext]);

  // Hook track error event with loop guard
  useEffect(() => {
    return audioEngine.onTrackError((failedTrackId, reason) => {
      const meta = tracksRef.current.find((track) => track.id === failedTrackId);
      const label = meta ? `"${meta.title}"` : 'track';
      notify(`Could not play ${label}: ${reason}`, 'error');

      const queue = queueIdsRef.current;
      consecutiveErrorsRef.current += 1;
      if (queue.length > 1 && consecutiveErrorsRef.current < queue.length) {
        void playNext();
      } else {
        consecutiveErrorsRef.current = 0;
      }
    });
  }, [notify, playNext]);

  // Hook Android PlaybackBridge mediaAction events
  useEffect(() => {
    let removed = false;
    let removeFn: (() => Promise<void>) | null = null;

    void PlaybackBridge.addListener('mediaAction', (event) => {
      if (removed) return;
      switch (event.action) {
        case 'play':
          void audioEngine.play();
          break;
        case 'pause':
        case 'becomingNoisy':
          audioEngine.pause();
          break;
        case 'headsetConnected':
          if (autoPlayOnConnectRef.current) {
            void audioEngine.play();
          }
          break;
        case 'next':
          void playNext();
          break;
        case 'prev':
          void playPrevious();
          break;
        case 'seekto':
          if (typeof event.positionSec === 'number') {
            audioEngine.seek(event.positionSec);
          }
          break;
        case 'seekforward':
          audioEngine.seek(audioEngine.getCurrentTime() + 10);
          break;
        case 'seekbackward':
          audioEngine.seek(Math.max(0, audioEngine.getCurrentTime() - 10));
          break;
      }
    }).then((handle) => {
      if (removed) {
        void handle.remove();
      } else {
        removeFn = handle.remove;
      }
    });

    return () => {
      removed = true;
      if (removeFn) void removeFn();
    };
  }, [playNext, playPrevious]);

  const playTrack = useCallback(
    async (trackId: string, newQueueIds?: string[]) => {
      consecutiveErrorsRef.current = 0;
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
          const trackWithSource: Track = { ...parsed.track, source: 'indexeddb' };
          await saveTrackWithMedia(trackWithSource, parsed.audioBlob, parsed.coverRecord);
          addedTracks.push(trackWithSource);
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
          const toAdd = addedTracks.map((track) => track.id).filter((id) => !existing.has(id));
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
      const prevTrackIndex = tracksRef.current.findIndex((item) => item.id === track.id);
      const prevQueue = [...queueIdsRef.current];
      const prevCoverUrl =
        track.coverId ? coverUrlsRef.current[track.coverId] : coverUrlsRef.current[track.id];
      const wasCurrent = playerRef.current.currentTrackId === track.id;

      if (wasCurrent) {
        audioEngine.clearTrack();
      }

      setTracks((prev) => prev.filter((item) => item.id !== track.id));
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

      const deleteTimer = window.setTimeout(() => {
        pendingDeletesRef.current.delete(track.id);
        if (track.source !== 'native') {
          void repoDeleteTrack(track).catch(() => {
            notify('Failed to delete track from storage.', 'error');
          });
        }
      }, UNDO_TIMEOUT_MS);

      pendingDeletesRef.current.set(track.id, deleteTimer);

      notify(`Removed "${track.title}"`, 'info', {
        actionLabel: t('common.undo'),
        durationMs: UNDO_TIMEOUT_MS,
        onAction: () => {
          const timer = pendingDeletesRef.current.get(track.id);
          if (timer !== undefined) {
            window.clearTimeout(timer);
            pendingDeletesRef.current.delete(track.id);
          }
          setTracks((prev) => {
            if (prev.some((item) => item.id === track.id)) return prev;
            const next = [...prev];
            const idx = prevTrackIndex >= 0 && prevTrackIndex <= next.length ? prevTrackIndex : 0;
            next.splice(idx, 0, track);
            return next;
          });
          setQueueIds(prevQueue);
          if (prevCoverUrl) {
            const key = track.coverId ?? track.id;
            setCoverUrls((prev) => ({ ...prev, [key]: prevCoverUrl }));
          }
        },
      });
    },
    [notify, t]
  );

  const cleanupOrphanCovers = useCallback(async () => {
    try {
      const removed = await cleanupOrphanCoverBlobs();
      notify(
        removed > 0
          ? `Cleaned up ${removed} orphan cover art item(s)`
          : 'No orphan cover art found',
        removed > 0 ? 'success' : 'info'
      );
      return removed;
    } catch (err) {
      console.error('Failed to cleanup orphan covers:', err);
      notify('Failed to clean up cover art cache.', 'error');
      return 0;
    }
  }, [notify]);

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
      const item = trackMap.get(trackId);
      if (item) notify(`Queued "${item.title}"`, 'info');
    },
    [notify, trackMap]
  );

  const removeFromQueue = useCallback(
    (index: number) => {
      const removedId = queueIdsRef.current[index];
      if (!removedId) return;
      setQueueIds((prev) => prev.filter((_, idx) => idx !== index));
      const item = trackMap.get(removedId);
      notify(item ? `Removed "${item.title}" from queue` : 'Removed from queue', 'info', {
        actionLabel: t('common.undo'),
        onAction: () => {
          setQueueIds((prev) => {
            const next = [...prev];
            const targetIdx = Math.min(Math.max(0, index), next.length);
            next.splice(targetIdx, 0, removedId);
            return next;
          });
        },
      });
    },
    [notify, t, trackMap]
  );

  const clearQueue = useCallback(() => {
    const previous = [...queueIdsRef.current];
    if (previous.length === 0) return;
    setQueueIds([]);
    notify('Cleared queue', 'info', {
      actionLabel: t('common.undo'),
      onAction: () => {
        setQueueIds(previous);
      },
    });
  }, [notify, t]);

  const reorderQueue = useCallback((fromIndex: number, toIndex: number) => {
    setQueueIds((prev) => {
      if (toIndex < 0 || toIndex >= prev.length || fromIndex === toIndex) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
  }, []);

  // --- Folders & Filtered/Sorted Library ---

  const availableFolders = useMemo(() => {
    const set = new Set<string>();
    for (const track of tracks) {
      if (track.folderName) set.add(track.folderName);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
  }, [tracks]);

  const filteredTracks = useMemo(() => {
    const q = searchQuery.trim();
    let list: Track[];

    if (q) {
      if (workerSearchIds !== null) {
        const order = new Map<string, number>();
        workerSearchIds.forEach((id, idx) => order.set(id, idx));
        list = tracks.filter((track) => order.has(track.id));
        list.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
      } else {
        list = fuzzyFilterTracks(tracks, q);
      }
    } else {
      list = [...tracks];
    }

    if (folderFilter) {
      list = list.filter((track) => track.folderName === folderFilter);
    }
    if (formatFilter !== 'all') {
      list = list.filter((track) => track.format === formatFilter);
    }
    if (minDurationFilter > 0) {
      list = list.filter((track) => track.duration >= minDurationFilter);
    }
    if (minBitrateFilter > 0) {
      list = list.filter((track) => (track.bitrate ?? 0) >= minBitrateFilter);
    }

    if (!q) {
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
    }

    return list;
  }, [
    tracks,
    searchQuery,
    workerSearchIds,
    folderFilter,
    formatFilter,
    minDurationFilter,
    minBitrateFilter,
    sortBy,
  ]);

  const queueTracks = useMemo(() => {
    const out: Track[] = [];
    for (const id of queueIds) {
      const item = trackMap.get(id);
      if (item) out.push(item);
    }
    return out;
  }, [queueIds, trackMap]);

  const setPointA = useCallback(() => audioEngine.setPointA(), []);
  const setPointB = useCallback(() => audioEngine.setPointB(), []);
  const toggleABLoop = useCallback(() => audioEngine.toggleABLoop(), []);
  const clearABLoop = useCallback(() => audioEngine.clearABLoop(), []);

  const value: AppContextValue = useMemo(
    () => ({
      isReady,
      isImporting,
      isScanning,
      importProgress,
      tracks,
      filteredTracks,
      availableFolders,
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
      folderFilter,
      setFolderFilter,
      formatFilter,
      setFormatFilter,
      minDurationFilter,
      setMinDurationFilter,
      minBitrateFilter,
      setMinBitrateFilter,
      sidebarCollapsed,
      toggleSidebar,
      nowPlayingOpen,
      setNowPlayingOpen,
      queueDrawerOpen,
      setQueueDrawerOpen,
      playlistModalTrackId,
      setPlaylistModalTrackId,
      carModeOpen,
      setCarModeOpen,
      touchLockActive,
      setTouchLockActive,

      themeMode,
      setThemeMode,
      accentTheme,
      setAccentTheme,
      locale,
      setLocale,
      t,
      scanSettings,
      updateScanSettings,
      resumeEnabled,
      setResumeEnabled,
      autoPlayOnConnect,
      setAutoPlayOnConnect,

      importFiles,
      rescanLibrary,
      removeTrack,
      cleanupOrphanCovers,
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
      setPointA,
      setPointB,
      toggleABLoop,
      clearABLoop,

      addToQueue,
      removeFromQueue,
      clearQueue,
      reorderQueue,
      dismissToast,
      notify,
    }),
    [
      isReady,
      isImporting,
      isScanning,
      importProgress,
      tracks,
      filteredTracks,
      availableFolders,
      playlists,
      coverUrls,
      queueIds,
      queueTracks,
      currentTrack,
      player,
      toasts,
      activeTab,
      selectedPlaylistId,
      searchQuery,
      sortBy,
      folderFilter,
      formatFilter,
      minDurationFilter,
      minBitrateFilter,
      sidebarCollapsed,
      toggleSidebar,
      nowPlayingOpen,
      queueDrawerOpen,
      playlistModalTrackId,
      carModeOpen,
      touchLockActive,
      themeMode,
      setThemeMode,
      accentTheme,
      setAccentTheme,
      locale,
      setLocale,
      t,
      scanSettings,
      updateScanSettings,
      resumeEnabled,
      setResumeEnabled,
      autoPlayOnConnect,
      setAutoPlayOnConnect,
      importFiles,
      rescanLibrary,
      removeTrack,
      cleanupOrphanCovers,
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
      setPointA,
      setPointB,
      toggleABLoop,
      clearABLoop,
      addToQueue,
      removeFromQueue,
      clearQueue,
      reorderQueue,
      dismissToast,
      notify,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}

/**
 * Isolated high-frequency playback time hook backed by useSyncExternalStore.
 * Consumed ONLY by live progress displays (SeekBar, LyricsOverlay, CarModeOverlay)
 * so AppProvider and heavy views never re-render on currentTime ticks.
 */
export function usePlaybackTime(): number {
  return useSyncExternalStore(
    audioEngine.subscribeTime,
    audioEngine.getCurrentTime,
    audioEngine.getCurrentTime
  );
}
