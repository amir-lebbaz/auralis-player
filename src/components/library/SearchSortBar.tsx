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
  const { searchQuery, setSearchQuery, sortBy, setSortBy } = useApp();

  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-5">
      {/* Search */}
      <div className="relative flex-1 min-w-0">
        <Search
          size={15}
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5C5C66]"
        />
        <input
          type="text"
          dir="auto"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search title, artist, album (English / العربية)..."
          aria-label="Search local library"
          className="w-full h-10 pl-10 pr-9 rounded-xl bg-[#0E0E12] border border-white/10 text-sm text-[#F5F5F7] placeholder:text-[#5C5C66] focus:outline-none focus:border-[var(--accent)]/60 transition bidi-text"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            aria-label="Clear search"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-[#8E8E98] hover:text-white cursor-pointer"
          >
            <X size={14} />
          </button>
        )}
      </div>

      {/* Sort + Quick Import */}
      <div className="flex items-center gap-2 shrink-0">
        <div className="relative flex items-center flex-1 sm:flex-initial">
          <ArrowUpDown
            size={13}
            className="pointer-events-none absolute left-3 text-[#8E8E98]"
          />
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            aria-label="Sort tracks"
            className="w-full sm:w-auto h-10 pl-8 pr-3 rounded-xl bg-[#0E0E12] border border-white/10 text-xs font-medium text-[#F5F5F7] focus:outline-none focus:border-[var(--accent)]/60 cursor-pointer"
          >
            <option value="dateAdded">Recently Added</option>
            <option value="title">Title (A–Z)</option>
            <option value="artist">Artist (A–Z)</option>
            <option value="duration">Duration</option>
          </select>
        </div>

        <button
          type="button"
          onClick={onPickFiles}
          aria-label="Import files"
          title="Import audio files"
          className="h-10 px-3 rounded-xl bg-white/8 hover:bg-white/14 border border-white/10 text-white text-xs font-medium flex items-center gap-1.5 transition cursor-pointer lg:hidden"
        >
          <Upload size={14} />
          <span>Import</span>
        </button>

        <button
          type="button"
          onClick={onPickFolder}
          aria-label="Import folder"
          title="Import folder"
          className="h-10 px-2.5 rounded-xl bg-white/6 hover:bg-white/12 border border-white/10 text-[#F5F5F7] flex items-center justify-center transition cursor-pointer lg:hidden"
        >
          <FolderPlus size={15} />
        </button>
      </div>
    </div>
  );
};
