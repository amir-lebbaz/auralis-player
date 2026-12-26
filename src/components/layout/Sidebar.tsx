import React from 'react';
import {
  BarChart3,
  Disc3,
  FolderPlus,
  Library,
  ListMusic,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Sliders,
  Upload,
} from 'lucide-react';
import { useApp } from '../../state/AppContext';
import { useStudio } from '../../state/StudioContext';
import type { NavTab } from '../../types/library';
import type { TranslationKey } from '../../i18n';

interface SidebarProps {
  onPickFiles: () => void;
  onPickFolder: () => void;
}

const NAV_ITEMS: Array<{
  id: NavTab;
  labelKey: TranslationKey;
  icon: React.ComponentType<{ size?: number; className?: string }>;
}> = [
  { id: 'library', labelKey: 'nav.library', icon: Library },
  { id: 'playlists', labelKey: 'nav.playlists', icon: Disc3 },
  { id: 'queue', labelKey: 'nav.queue', icon: ListMusic },
  { id: 'studio', labelKey: 'nav.studio', icon: Sliders },
  { id: 'insights', labelKey: 'nav.insights', icon: BarChart3 },
  { id: 'settings', labelKey: 'nav.settings', icon: Settings },
];

export const Sidebar: React.FC<SidebarProps> = ({ onPickFiles, onPickFolder }) => {
  const {
    activeTab,
    setActiveTab,
    setSelectedPlaylistId,
    sidebarCollapsed,
    toggleSidebar,
    tracks,
    playlists,
    queueTracks,
    t,
  } = useApp();
  const { activeFxCount, dsp } = useStudio();

  const badgeForTab = (id: NavTab): string | number | null => {
    if (id === 'library') return tracks.length;
    if (id === 'playlists') return playlists.length;
    if (id === 'queue') return queueTracks.length;
    if (id === 'studio') return dsp.masterBypass ? t('common.off') : activeFxCount > 0 ? activeFxCount : null;
    return null;
  };

  return (
    <aside
      className={`hidden lg:flex flex-col bg-[var(--bg-obsidian)] border-e border-[var(--border-subtle)] shrink-0 transition-[width] duration-200 select-none ${
        sidebarCollapsed ? 'w-[72px]' : 'w-[244px]'
      }`}
    >
      {/* Brand + Collapse */}
      <div
        className={`flex items-center ${
          sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-4'
        } h-16 border-b border-[var(--border-subtle)]`}
      >
        {!sidebarCollapsed && (
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-8 h-8 rounded-xl flex items-center justify-center border border-[var(--border-strong)] shrink-0"
              style={{
                background:
                  'radial-gradient(circle at 30% 25%, rgba(var(--accent-rgb), 0.9), #13131A 78%)',
              }}
            >
              <Disc3 size={17} className="text-white" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold tracking-tight text-[var(--text-primary)] truncate">
                Auralis
              </div>
              <div className="text-[10px] uppercase tracking-[0.16em] text-[var(--text-muted)]">
                Studio Offline
              </div>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={toggleSidebar}
          aria-label={sidebarCollapsed ? t('nav.expand') : t('nav.collapse')}
          title={sidebarCollapsed ? t('nav.expand') : t('nav.collapse')}
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/6 transition cursor-pointer"
        >
          {sidebarCollapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 p-3 space-y-1">
        {NAV_ITEMS.map(({ id, labelKey, icon: Icon }) => {
          const active = activeTab === id;
          const badge = badgeForTab(id);
          const label = t(labelKey);
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setActiveTab(id);
                if (id !== 'playlists') setSelectedPlaylistId(null);
              }}
              title={label}
              className={`w-full min-h-[44px] flex items-center ${
                sidebarCollapsed ? 'justify-center px-0' : 'justify-between px-3'
              } py-2.5 rounded-xl text-sm font-medium transition cursor-pointer ${
                active
                  ? 'bg-[var(--accent)]/15 text-[var(--text-primary)] border border-[var(--accent)]/30'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/5 border border-transparent'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon
                  size={18}
                  className={active ? 'text-[var(--accent)] shrink-0' : 'shrink-0'}
                />
                {!sidebarCollapsed && <span className="truncate">{label}</span>}
              </span>
              {!sidebarCollapsed && badge !== null && (
                <span
                  className={`text-[11px] tabular-nums ${
                    id === 'studio' && activeFxCount > 0 && !dsp.masterBypass
                      ? 'px-1.5 py-0.5 rounded bg-[var(--accent)]/25 text-[var(--text-primary)] font-semibold'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Import Controls */}
      <div className="p-3 border-t border-[var(--border-subtle)] space-y-2">
        <button
          type="button"
          onClick={onPickFiles}
          title={t('library.importFiles')}
          className={`w-full min-h-[44px] flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[var(--text-primary)] text-[var(--bg-oled)] text-xs font-semibold hover:opacity-90 active:scale-[0.99] transition cursor-pointer ${
            sidebarCollapsed ? 'px-0' : 'px-3'
          }`}
        >
          <Upload size={15} />
          {!sidebarCollapsed && <span>{t('library.importFiles')}</span>}
        </button>

        {!sidebarCollapsed && (
          <button
            type="button"
            onClick={onPickFolder}
            className="w-full min-h-[44px] flex items-center justify-center gap-2 py-2 rounded-xl bg-[var(--bg-elevated)] hover:bg-[var(--bg-elevated)]/80 border border-[var(--border-subtle)] text-[var(--text-primary)] text-xs font-medium transition cursor-pointer"
          >
            <FolderPlus size={14} />
            <span>Import Folder</span>
          </button>
        )}
      </div>
    </aside>
  );
};
