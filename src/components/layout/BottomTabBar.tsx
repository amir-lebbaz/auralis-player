import React from 'react';
import { BarChart3, Disc3, Library, ListMusic, Sliders } from 'lucide-react';
import { useApp } from '../../state/AppContext';
import type { NavTab } from '../../types/library';

const TABS: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ size?: number; className?: string }> }> = [
  { id: 'library', label: 'Library', icon: Library },
  { id: 'playlists', label: 'Lists', icon: Disc3 },
  { id: 'queue', label: 'Queue', icon: ListMusic },
  { id: 'studio', label: 'Studio', icon: Sliders },
  { id: 'insights', label: 'Stats', icon: BarChart3 },
];

export const BottomTabBar: React.FC = () => {
  const { activeTab, setActiveTab, setSelectedPlaylistId } = useApp();

  return (
    <nav
      className="lg:hidden grid grid-cols-5 bg-[#0E0E12] border-t border-white/8 shrink-0 z-30 pb-[env(safe-area-inset-bottom)]"
      aria-label="Primary navigation"
    >
      {TABS.map(({ id, label, icon: Icon }) => {
        const active = activeTab === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => {
              setActiveTab(id);
              if (id !== 'playlists') setSelectedPlaylistId(null);
            }}
            className={`relative flex flex-col items-center justify-center gap-0.5 py-2.5 text-[10px] font-medium transition cursor-pointer min-w-0 ${
              active ? 'text-white' : 'text-[#8E8E98]'
            }`}
          >
            {active && (
              <span className="absolute top-0 inset-x-3 h-[2px] rounded-full bg-[var(--accent)]" />
            )}
            <Icon size={18} className={active ? 'text-[var(--accent)]' : ''} />
            <span className="truncate">{label}</span>
          </button>
        );
      })}
    </nav>
  );
};
