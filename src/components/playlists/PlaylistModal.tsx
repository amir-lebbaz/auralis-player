import React, { useState } from 'react';
import { Check, Plus, X } from 'lucide-react';
import { useApp } from '../../state/AppContext';
import { BidiText } from '../common/BidiText';

export const PlaylistModal: React.FC = () => {
  const {
    playlistModalTrackId,
    setPlaylistModalTrackId,
    playlists,
    tracks,
    createPlaylist,
    addTrackToPlaylist,
  } = useApp();

  const [newName, setNewName] = useState('');

  if (!playlistModalTrackId) return null;

  const track = tracks.find((t) => t.id === playlistModalTrackId);

  const handleCreateAndAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    await createPlaylist(newName, '', [playlistModalTrackId]);
    setNewName('');
    setPlaylistModalTrackId(null);
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={() => setPlaylistModalTrackId(null)}
    >
      <div
        className="w-full max-w-sm rounded-2xl bg-[#0E0E12] border border-white/12 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Add to playlist"
      >
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-white/8">
          <div className="min-w-0 pr-3">
            <h3 className="text-sm font-semibold text-white">Add to Playlist</h3>
            {track && (
              <BidiText as="p" className="text-xs text-[#8E8E98] truncate mt-0.5">
                {track.title}
              </BidiText>
            )}
          </div>
          <button
            type="button"
            onClick={() => setPlaylistModalTrackId(null)}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-[#8E8E98] hover:text-white hover:bg-white/8 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <form onSubmit={(e) => void handleCreateAndAdd(e)} className="flex gap-2">
            <input
              type="text"
              dir="auto"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="New playlist name..."
              className="flex-1 min-w-0 h-9 px-3 rounded-xl bg-[#050507] border border-white/10 text-xs text-white placeholder:text-[#5C5C66] focus:outline-none focus:border-[var(--accent)]/60 bidi-text"
            />
            <button
              type="submit"
              disabled={!newName.trim()}
              className="px-3 h-9 rounded-xl bg-[var(--accent)] text-[#050507] text-xs font-semibold flex items-center gap-1 disabled:opacity-40 cursor-pointer shrink-0"
            >
              <Plus size={14} />
              <span>Add</span>
            </button>
          </form>

          <div className="max-h-56 overflow-y-auto oled-scroll space-y-1">
            {playlists.length === 0 ? (
              <p className="text-xs text-[#5C5C66] text-center py-4">
                No playlists yet. Create one above.
              </p>
            ) : (
              playlists.map((pl) => {
                const included = pl.trackIds.includes(playlistModalTrackId);
                return (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={async () => {
                      if (!included) {
                        await addTrackToPlaylist(pl.id, playlistModalTrackId);
                      }
                      setPlaylistModalTrackId(null);
                    }}
                    className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/6 text-left transition cursor-pointer"
                  >
                    <BidiText as="span" className="text-xs font-medium text-white truncate pr-2">
                      {pl.name}
                    </BidiText>
                    {included ? (
                      <Check size={14} className="text-emerald-400 shrink-0" />
                    ) : (
                      <span className="text-[11px] text-[#5C5C66] shrink-0">
                        {pl.trackIds.length}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
