import React from 'react';
import { BarChart3, Disc3, Library, ListMusic, Sliders } from 'lucide-react';
import { useApp } from '../../state/AppContext';
import type { NavTab } from '../../types/library';
import type { TranslationKey } from '../../i18n';

const TABS: Array<{
  id: NavTab;
  labelKey: TranslationKey;
  icon: React.ComponentType<{ size?: number; className?: string }>;
}> = [
  { id: 'library', labelKey: 'nav.library', icon: Library },
  { id: 'playlists', labelKey: 'nav.playlists', icon: Disc3 },
  { id: 'queue', labelKey: 'nav.queue', icon: ListMusic },
  { id: 'studio', labelKey: 'nav.studio', icon: Sliders },
  { id: 'insights', labelKey: 'nav.insights', icon: BarChart3 },
];

export const BottomTabBar: React.FC = () => {
  const { activeTab, setActiveTab, setSelectedPlaylistId, t } = useApp();

  return (
    <nav
      className="lg:hidden grid grid-cols-5 bg-[var(--bg-obsidian)] border-t border-[var(--border-subtle)] shrink-0 z-30 safe-bottom"
      aria-label="Primary navigation"
    >
      {TABS.map(({ id, labelKey, icon: Icon }) => {
        const active = activeTab === id;
        const label = t(labelKey);
        return (
          <button
            key={id}
            type="button"
            onClick={() => {
              setActiveTab(id);
              if (id !== 'playlists') setSelectedPlaylistId(null);
            }}
            className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-medium transition cursor-pointer min-w-0 ${
              active ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'
            }`}
          >
            {active && (
              <span className="absolute top-0 inset-x-3 h-[2px] rounded-full bg-[var(--accent)]" />
            )}
            <Icon size={18} className={active ? 'text-[var(--accent)]' : ''} />
            <span className="truncate max-w-full px-0.5">{label}</span>
          </button>
        );
      })}
    </nav>
  );
};
