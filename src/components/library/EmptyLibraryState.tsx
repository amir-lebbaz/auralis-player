import React from 'react';
import { Disc3, FolderPlus, HardDrive, Upload } from 'lucide-react';

interface EmptyLibraryStateProps {
  onPickFiles: () => void;
  onPickFolder: () => void;
}

export const EmptyLibraryState: React.FC<EmptyLibraryStateProps> = ({
  onPickFiles,
  onPickFolder,
}) => {
  return (
    <div className="flex items-center justify-center min-h-[58vh] px-4 py-8">
      <div className="w-full max-w-lg rounded-3xl bg-[#0E0E12] border border-white/8 p-7 sm:p-9 text-center relative overflow-hidden">
        <div
          className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-64 h-64 rounded-full opacity-30 blur-3xl"
          style={{ background: 'var(--accent)' }}
        />

        <div className="relative z-10 flex flex-col items-center">
          <div
            className="w-16 h-16 rounded-2xl flex items-center justify-center border border-white/15 mb-5 shadow-2xl"
            style={{
              background:
                'radial-gradient(circle at 30% 25%, rgba(var(--accent-rgb), 0.75), #13131A 78%)',
            }}
          >
            <Disc3 size={30} className="text-white" />
          </div>

          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
            Your offline library is empty
          </h2>
          <p className="text-sm text-[#8E8E98] mt-2 max-w-sm leading-relaxed">
            Import MP3, WAV, FLAC, OGG, or M4A files directly from your device. Everything is
            stored locally in IndexedDB with zero uploads or internet needed.
          </p>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 mt-7 w-full sm:w-auto">
            <button
              type="button"
              onClick={onPickFiles}
              className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-white text-[#050507] text-sm font-semibold hover:bg-white/90 active:scale-[0.98] transition cursor-pointer"
            >
              <Upload size={16} />
              <span>Import Files</span>
            </button>

            <button
              type="button"
              onClick={onPickFolder}
              className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-white/6 hover:bg-white/12 border border-white/12 text-[#F5F5F7] text-sm font-medium transition cursor-pointer"
            >
              <FolderPlus size={16} />
              <span>Import Folder</span>
            </button>
          </div>

          <div className="mt-6 flex items-center gap-2 text-[11px] text-[#5C5C66]">
            <HardDrive size={13} />
            <span>Drag & drop files anywhere · Supports Arabic & English ID3 tags</span>
          </div>
        </div>
      </div>
    </div>
  );
};
