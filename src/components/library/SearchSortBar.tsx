import React from 'react';
import { ArrowUpDown, FolderPlus, Search, Upload, X } from 'lucide-react';
import { useApp } from '../../state/AppContext';
import type { SortOption } from '../../types/library';

interface SearchSortBarProps {
  onPickFiles: () => void;
  onPickFolder: () => void;
}

export const SearchSortBar: React.FC<SearchSortBarProps> = ({
  onPickFiles,
  onPickFolder,
}) => {
  const { searchQuery, setSearchQuery, sortBy, setSortBy, t } = useApp();

  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-4">
      {/* Search */}
      <div className="relative flex-1 min-w-0">
        <Search
          size={15}
          className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
        />
        <input
          type="text"
          dir="auto"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={t('library.searchPlaceholder')}
          aria-label={t('common.search')}
          className="w-full min-h-[44px] h-11 ps-10 pe-10 rounded-xl bg-[var(--bg-obsidian)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]/60 transition bidi-text"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            aria-label={t('common.clear')}
            className="absolute end-1 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X size={15} />
          </button>
        )}
      </div>

      {/* Sort + Quick Import */}
      <div className="flex items-center gap-2 shrink-0">
        <div className="relative flex items-center flex-1 sm:flex-initial">
          <ArrowUpDown
            size={13}
            className="pointer-events-none absolute start-3 text-[var(--text-secondary)]"
          />
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            aria-label={t('library.sort.title')}
            className="w-full sm:w-auto min-h-[44px] h-11 ps-8 pe-3 rounded-xl bg-[var(--bg-obsidian)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]/60 cursor-pointer"
          >
            <option value="dateAdded">{t('library.sort.dateAdded')}</option>
            <option value="title">{t('library.sort.title')} (A–Z)</option>
            <option value="artist">{t('library.sort.artist')} (A–Z)</option>
            <option value="duration">{t('library.sort.duration')}</option>
          </select>
        </div>

        <button
          type="button"
          onClick={onPickFiles}
          aria-label={t('library.importFiles')}
          title={t('library.importFiles')}
          className="min-h-[44px] h-11 px-3 rounded-xl bg-[var(--bg-elevated)] hover:brightness-110 border border-[var(--border-subtle)] text-[var(--text-primary)] text-xs font-medium flex items-center gap-1.5 transition cursor-pointer lg:hidden"
        >
          <Upload size={14} />
          <span>{t('common.import')}</span>
        </button>

        <button
          type="button"
          onClick={onPickFolder}
          aria-label={t('library.folders')}
          title={t('library.folders')}
          className="min-h-[44px] min-w-[44px] h-11 px-2.5 rounded-xl bg-[var(--bg-obsidian)] hover:bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] flex items-center justify-center transition cursor-pointer lg:hidden"
        >
          <FolderPlus size={15} />
        </button>
      </div>
    </div>
  );
};
