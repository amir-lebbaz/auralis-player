import React, { useMemo, useRef, useState } from 'react';
import {
  Car,
  Check,
  Database,
  Download,
  FolderX,
  Globe,
  HardDrive,
  Headphones,
  Lock,
  Palette,
  Plus,
  RefreshCw,
  Settings,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useApp } from '../../state/AppContext';
import type { AccentThemeId, AppLocale, ThemeMode } from '../../types/library';
import { exportBackupJson, importBackupJson } from '../../storage/backup';
import { exportPlaylistToM3U, parseM3U } from '../../storage/m3u';

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const ACCENT_OPTIONS: Array<{
  id: AccentThemeId;
  color: string;
  labelKey:
    | 'settings.accent.aqua'
    | 'settings.accent.emerald'
    | 'settings.accent.amber'
    | 'settings.accent.neonPink'
    | 'settings.accent.monochrome';
}> = [
  { id: 'aqua', color: '#00E5FF', labelKey: 'settings.accent.aqua' },
  { id: 'emerald', color: '#10B981', labelKey: 'settings.accent.emerald' },
  { id: 'amber', color: '#F59E0B', labelKey: 'settings.accent.amber' },
  { id: 'neon-pink', color: '#EC4899', labelKey: 'settings.accent.neonPink' },
  { id: 'monochrome', color: '#E2E8F0', labelKey: 'settings.accent.monochrome' },
];

export const SettingsView: React.FC = () => {
  const {
    t,
    locale,
    setLocale,
    themeMode,
    setThemeMode,
    accentTheme,
    setAccentTheme,
    scanSettings,
    updateScanSettings,
    rescanLibrary,
    isScanning,
    resumeEnabled,
    setResumeEnabled,
    autoPlayOnConnect,
    setAutoPlayOnConnect,
    cleanupOrphanCovers,
    setCarModeOpen,
    setTouchLockActive,
    tracks,
    playlists,
    createPlaylist,
    notify,
  } = useApp();

  const [newFolder, setNewFolder] = useState('');
  const [selectedExportPlaylistId, setSelectedExportPlaylistId] = useState<string>('__all__');
  const [isCleaningCovers, setIsCleaningCovers] = useState(false);

  const backupInputRef = useRef<HTMLInputElement | null>(null);
  const m3uInputRef = useRef<HTMLInputElement | null>(null);

  const trackMap = useMemo(() => {
    const map = new Map<string, (typeof tracks)[number]>();
    tracks.forEach((tr) => map.set(tr.id, tr));
    return map;
  }, [tracks]);

  const handleAddExcludedFolder = () => {
    const trimmed = newFolder.trim();
    if (!trimmed) return;
    const exists = scanSettings.excludedFolders.some(
      (f) => f.toLowerCase() === trimmed.toLowerCase()
    );
    if (!exists) {
      void updateScanSettings({
        excludedFolders: [...scanSettings.excludedFolders, trimmed],
      });
    }
    setNewFolder('');
  };

  const handleRemoveExcludedFolder = (folder: string) => {
    void updateScanSettings({
      excludedFolders: scanSettings.excludedFolders.filter((f) => f !== folder),
    });
  };

  const handleExportBackup = async () => {
    try {
      const json = await exportBackupJson();
      const stamp = new Date().toISOString().slice(0, 10);
      downloadBlob(
        new Blob([json], { type: 'application/json;charset=utf-8' }),
        `auralis-backup-${stamp}.json`
      );
      notify(t('settings.backupExported'), 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Backup export failed', 'error');
    }
  };

  const handleImportBackup = async (file: File) => {
    try {
      const text = await file.text();
      await importBackupJson(text);
      notify(t('settings.backupImported'), 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Backup import failed', 'error');
    }
  };

  const handleExportM3U = () => {
    try {
      let name = 'Auralis Library';
      let targetTracks = tracks;
      if (selectedExportPlaylistId !== '__all__') {
        const pl = playlists.find((p) => p.id === selectedExportPlaylistId);
        if (pl) {
          name = pl.name;
          targetTracks = pl.trackIds
            .map((id) => trackMap.get(id))
            .filter((tr): tr is NonNullable<typeof tr> => Boolean(tr));
        }
      }
      const m3u = exportPlaylistToM3U(name, targetTracks);
      const safeName = name.toLowerCase().replace(/[^a-z0-9-_]+/gi, '-') || 'playlist';
      downloadBlob(
        new Blob([m3u], { type: 'audio/x-mpegurl;charset=utf-8' }),
        `${safeName}.m3u8`
      );
      notify(t('playlists.exported'), 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'M3U export failed', 'error');
    }
  };

  const handleImportM3U = async (file: File) => {
    try {
      const content = await file.text();
      const entries = parseM3U(content);
      const matchedIds: string[] = [];
      const seen = new Set<string>();

      for (const entry of entries) {
        const norm = entry.replace(/\\/g, '/').toLowerCase();
        const base = norm.split('/').pop() || norm;
        const found = tracks.find((tr) => {
          const fp = (tr.filePath || '').replace(/\\/g, '/').toLowerCase();
          const fn = (tr.fileName || '').toLowerCase();
          return (fp && fp === norm) || (fn && fn === base) || tr.title.toLowerCase() === base;
        });
        if (found && !seen.has(found.id)) {
          seen.add(found.id);
          matchedIds.push(found.id);
        }
      }

      const plName = file.name.replace(/\.m3u8?$/i, '').trim() || 'Imported M3U';
      await createPlaylist(plName, undefined, matchedIds);
      notify(`${t('playlists.imported')} (${matchedIds.length})`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'M3U import failed', 'error');
    }
  };

  const handleCleanupCovers = async () => {
    setIsCleaningCovers(true);
    try {
      const removed = await cleanupOrphanCovers();
      notify(`${t('settings.cleanupCoversDone')} (${removed})`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Cleanup failed', 'error');
    } finally {
      setIsCleaningCovers(false);
    }
  };

  return (
    <div className="px-4 sm:px-6 lg:px-8 py-5 max-w-4xl mx-auto w-full space-y-5 pb-12">
      {/* Hidden File Inputs */}
      <input
        ref={backupInputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleImportBackup(f);
          e.target.value = '';
        }}
      />
      <input
        ref={m3uInputRef}
        type="file"
        accept=".m3u,.m3u8,audio/x-mpegurl,application/vnd.apple.mpegurl"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleImportM3U(f);
          e.target.value = '';
        }}
      />

      {/* Page Header & Quick Launchers */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[var(--bg-obsidian)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--accent)]">
            <Settings size={20} />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-primary)]">
              {t('settings.title')}
            </h1>
            <p className="text-xs text-[var(--text-secondary)]">
              {t('library.subtitle')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCarModeOpen(true)}
            className="min-h-[44px] flex-1 sm:flex-none flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl bg-[var(--bg-obsidian)] hover:bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-xs font-semibold transition cursor-pointer"
          >
            <Car size={16} className="text-[var(--accent)]" />
            <span>{t('player.carMode')}</span>
          </button>
          <button
            type="button"
            onClick={() => setTouchLockActive(true)}
            className="min-h-[44px] flex-1 sm:flex-none flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl bg-[var(--bg-obsidian)] hover:bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-xs font-semibold transition cursor-pointer"
          >
            <Lock size={16} className="text-[var(--accent)]" />
            <span>{t('player.touchLock')}</span>
          </button>
        </div>
      </div>

      {/* Appearance Card */}
      <section className="rounded-2xl bg-[var(--bg-obsidian)] border border-[var(--border-subtle)] p-5 space-y-5">
        <div className="flex items-center gap-2.5 text-[var(--text-primary)]">
          <Palette size={18} className="text-[var(--accent)]" />
          <h2 className="text-sm font-bold uppercase tracking-wider">
            {t('settings.appearance')}
          </h2>
        </div>

        {/* Theme Mode */}
        <div className="space-y-2.5">
          <p className="text-xs font-medium text-[var(--text-secondary)]">
            {t('settings.theme')}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(
              [
                {
                  id: 'dark-slate' as ThemeMode,
                  label: t('settings.theme.darkSlate'),
                  swatch: '#0F172A',
                  card: '#1E293B',
                },
                {
                  id: 'oled-black' as ThemeMode,
                  label: `${t('settings.theme.oledBlack')} (#000000)`,
                  swatch: '#000000',
                  card: '#0A0A0D',
                },
              ]
            ).map((opt) => {
              const active = themeMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setThemeMode(opt.id)}
                  className={`min-h-[56px] flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-start transition cursor-pointer ${
                    active
                      ? 'bg-[var(--bg-elevated)] border-[var(--accent)] text-[var(--text-primary)]'
                      : 'bg-[var(--bg-oled)]/50 border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className="w-8 h-8 rounded-lg border border-white/20 flex items-center justify-center shrink-0"
                      style={{ background: opt.swatch }}
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-sm border border-white/15"
                        style={{ background: opt.card }}
                      />
                    </span>
                    <span className="text-sm font-semibold">{opt.label}</span>
                  </div>
                  {active && <Check size={16} className="text-[var(--accent)] shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Accent Color Swatches */}
        <div className="space-y-2.5">
          <p className="text-xs font-medium text-[var(--text-secondary)]">
            {t('settings.accentColor')}
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {ACCENT_OPTIONS.map((opt) => {
              const active = accentTheme === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAccentTheme(opt.id)}
                  className={`min-h-[44px] flex items-center gap-2.5 px-3 py-2 rounded-xl border transition cursor-pointer ${
                    active
                      ? 'bg-[var(--bg-elevated)] border-[var(--accent)] text-[var(--text-primary)]'
                      : 'bg-[var(--bg-oled)]/40 border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <span
                    className="w-4 h-4 rounded-full shrink-0 ring-2 ring-offset-1 ring-offset-transparent"
                    style={{
                      backgroundColor: opt.color,
                      boxShadow: active ? `0 0 10px ${opt.color}` : undefined,
                    }}
                  />
                  <span className="text-xs font-medium truncate">{t(opt.labelKey)}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Language */}
        <div className="space-y-2.5">
          <p className="text-xs font-medium text-[var(--text-secondary)] flex items-center gap-1.5">
            <Globe size={13} />
            <span>{t('settings.language')}</span>
          </p>
          <div className="grid grid-cols-2 gap-3">
            {(
              [
                { id: 'en' as AppLocale, label: `${t('settings.lang.en')} (LTR)` },
                { id: 'ar' as AppLocale, label: `${t('settings.lang.ar')} (RTL)` },
              ]
            ).map((opt) => {
              const active = locale === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setLocale(opt.id)}
                  className={`min-h-[44px] flex items-center justify-between px-4 py-2.5 rounded-xl border text-sm font-semibold transition cursor-pointer ${
                    active
                      ? 'bg-[var(--bg-elevated)] border-[var(--accent)] text-[var(--text-primary)]'
                      : 'bg-[var(--bg-oled)]/40 border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <span>{opt.label}</span>
                  {active && <Check size={16} className="text-[var(--accent)] shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Library Auto-Scan Card */}
      <section className="rounded-2xl bg-[var(--bg-obsidian)] border border-[var(--border-subtle)] p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-[var(--text-primary)]">
            <HardDrive size={18} className="text-[var(--accent)]" />
            <h2 className="text-sm font-bold uppercase tracking-wider">
              {t('settings.library')}
            </h2>
          </div>

          <button
            type="button"
            onClick={() => void rescanLibrary()}
            disabled={isScanning}
            className="min-h-[44px] flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--accent)] text-[#050507] text-xs font-bold hover:opacity-90 disabled:opacity-60 transition cursor-pointer"
          >
            <RefreshCw size={15} className={isScanning ? 'animate-spin' : ''} />
            <span>{isScanning ? t('library.scanning') : t('library.rescan')}</span>
          </button>
        </div>

        {/* Min Duration Filter */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-3">
            <label
              htmlFor="min-duration-input"
              className="text-xs font-medium text-[var(--text-secondary)]"
            >
              {t('settings.minDuration')}
            </label>
            <div className="flex items-center gap-1.5">
              <input
                id="min-duration-input"
                type="number"
                min={0}
                max={300}
                value={scanSettings.minDurationSec}
                onChange={(e) => {
                  const val = Math.max(0, Math.min(300, Number(e.target.value) || 0));
                  void updateScanSettings({ minDurationSec: val });
                }}
                className="w-16 min-h-[36px] px-2 rounded-lg bg-[var(--bg-oled)] border border-[var(--border-subtle)] text-center text-xs font-semibold tabular-nums text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
              />
              <span className="text-xs text-[var(--text-muted)]">s</span>
            </div>
          </div>
          <input
            type="range"
            min={0}
            max={180}
            step={5}
            value={Math.min(180, scanSettings.minDurationSec)}
            onChange={(e) => void updateScanSettings({ minDurationSec: Number(e.target.value) })}
            className="oled-slider w-full"
          />
        </div>

        {/* Excluded Folders */}
        <div className="space-y-2.5">
          <p className="text-xs font-medium text-[var(--text-secondary)] flex items-center gap-1.5">
            <FolderX size={13} />
            <span>{t('settings.excludedFolders')}</span>
          </p>

          <div className="flex flex-wrap gap-2">
            {scanSettings.excludedFolders.map((folder) => (
              <span
                key={folder}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]"
              >
                <span>{folder}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveExcludedFolder(folder)}
                  aria-label={`${t('common.delete')} ${folder}`}
                  className="p-0.5 rounded-full hover:bg-white/10 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X size={12} />
                </button>
              </span>
            ))}
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={newFolder}
              onChange={(e) => setNewFolder(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddExcludedFolder();
                }
              }}
              placeholder={t('library.addFolder')}
              className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[var(--bg-oled)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
            />
            <button
              type="button"
              onClick={handleAddExcludedFolder}
              className="min-h-[44px] px-4 rounded-xl bg-[var(--bg-elevated)] hover:bg-[var(--bg-elevated)]/80 border border-[var(--border-subtle)] text-[var(--text-primary)] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus size={15} />
              <span>{t('common.create')}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Playback Preferences Card */}
      <section className="rounded-2xl bg-[var(--bg-obsidian)] border border-[var(--border-subtle)] p-5 space-y-4">
        <div className="flex items-center gap-2.5 text-[var(--text-primary)]">
          <Headphones size={18} className="text-[var(--accent)]" />
          <h2 className="text-sm font-bold uppercase tracking-wider">
            {t('settings.playback')}
          </h2>
        </div>

        <ToggleRow
          label={t('settings.autoPlayOnConnect')}
          checked={autoPlayOnConnect}
          onChange={setAutoPlayOnConnect}
        />
        <ToggleRow
          label={t('settings.resumePlayback')}
          checked={resumeEnabled}
          onChange={setResumeEnabled}
        />
      </section>

      {/* Backup & Playlists Card */}
      <section className="rounded-2xl bg-[var(--bg-obsidian)] border border-[var(--border-subtle)] p-5 space-y-5">
        <div className="flex items-center gap-2.5 text-[var(--text-primary)]">
          <Database size={18} className="text-[var(--accent)]" />
          <h2 className="text-sm font-bold uppercase tracking-wider">
            {t('settings.backup')}
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => void handleExportBackup()}
            className="min-h-[48px] flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--bg-elevated)] hover:bg-[var(--bg-elevated)]/80 border border-[var(--border-subtle)] text-[var(--text-primary)] text-xs font-semibold transition cursor-pointer"
          >
            <Download size={16} className="text-[var(--accent)]" />
            <span>{t('settings.exportBackup')}</span>
          </button>

          <button
            type="button"
            onClick={() => backupInputRef.current?.click()}
            className="min-h-[48px] flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--bg-elevated)] hover:bg-[var(--bg-elevated)]/80 border border-[var(--border-subtle)] text-[var(--text-primary)] text-xs font-semibold transition cursor-pointer"
          >
            <Upload size={16} className="text-[var(--accent)]" />
            <span>{t('settings.importBackup')}</span>
          </button>
        </div>

        {/* M3U Export / Import */}
        <div className="pt-2 border-t border-[var(--border-subtle)] space-y-3">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <select
              value={selectedExportPlaylistId}
              onChange={(e) => setSelectedExportPlaylistId(e.target.value)}
              className="flex-1 min-h-[44px] px-3 rounded-xl bg-[var(--bg-oled)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
            >
              <option value="__all__">{t('common.all')} ({tracks.length})</option>
              {playlists.map((pl) => (
                <option key={pl.id} value={pl.id}>
                  {pl.name} ({pl.trackIds.length})
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleExportM3U}
              className="min-h-[44px] px-4 rounded-xl bg-[var(--bg-elevated)] hover:bg-[var(--bg-elevated)]/80 border border-[var(--border-subtle)] text-[var(--text-primary)] text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Download size={15} />
              <span>{t('playlists.exportM3u')}</span>
            </button>

            <button
              type="button"
              onClick={() => m3uInputRef.current?.click()}
              className="min-h-[44px] px-4 rounded-xl bg-[var(--bg-elevated)] hover:bg-[var(--bg-elevated)]/80 border border-[var(--border-subtle)] text-[var(--text-primary)] text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Upload size={15} />
              <span>{t('playlists.importM3u')}</span>
            </button>
          </div>
        </div>

        {/* Cleanup Orphan Covers */}
        <div className="pt-2 border-t border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-[var(--text-secondary)] max-w-md">
            {t('settings.backupNote')}
          </p>
          <button
            type="button"
            onClick={() => void handleCleanupCovers()}
            disabled={isCleaningCovers}
            className="min-h-[44px] shrink-0 flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[var(--bg-oled)]/60 hover:bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-xs font-semibold transition cursor-pointer disabled:opacity-50"
          >
            <Trash2 size={14} />
            <span>{t('settings.cleanupCovers')}</span>
          </button>
        </div>
      </section>
    </div>
  );
};

interface ToggleRowProps {
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}

const ToggleRow: React.FC<ToggleRowProps> = ({ label, checked, onChange }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={() => onChange(!checked)}
    className="w-full min-h-[48px] flex items-center justify-between gap-4 px-4 py-2.5 rounded-xl bg-[var(--bg-oled)]/40 hover:bg-[var(--bg-elevated)]/60 border border-[var(--border-subtle)] transition cursor-pointer text-start"
  >
    <span className="text-sm font-medium text-[var(--text-primary)]">{label}</span>
    <span
      className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border transition-colors ${
        checked
          ? 'bg-[var(--accent)] border-[var(--accent)]'
          : 'bg-[var(--bg-elevated)] border-[var(--border-strong)]'
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow transform transition-transform mt-[1px] ${
          checked ? 'translate-x-5 rtl:-translate-x-5' : 'translate-x-0.5 rtl:-translate-x-0.5'
        }`}
      />
    </span>
  </button>
);
