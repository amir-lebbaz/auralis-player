import React, { useState } from 'react';
import { ArrowDown, ArrowUp, GripVertical, ListMusic, Trash2, X } from 'lucide-react';
import { useApp } from '../../state/AppContext';
import { CoverArt } from '../common/CoverArt';
import { BidiText } from '../common/BidiText';
import { formatTime } from '../../utils/format';

interface QueueDrawerProps {
  mode: 'panel' | 'page';
  onClose?: () => void;
}

export const QueueDrawer: React.FC<QueueDrawerProps> = ({ mode, onClose }) => {
  const {
    queueTracks,
    currentTrack,
    coverUrls,
    player,
    playTrack,
    removeFromQueue,
    clearQueue,
    reorderQueue,
  } = useApp();

  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [overIdx, setOverIdx] = useState<number | null>(null);

  return (
    <div
      className={`flex flex-col h-full min-h-0 ${
        mode === 'panel'
          ? 'bg-[#0E0E12] border-l border-white/8 w-full'
          : 'bg-transparent w-full'
      }`}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-4 border-b border-white/8 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <ListMusic size={18} className="text-[var(--accent)] shrink-0" />
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-white truncate">Up Next Queue</h2>
            <p className="text-[11px] text-[#8E8E98]">
              {queueTracks.length} {queueTracks.length === 1 ? 'track' : 'tracks'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {queueTracks.length > 0 && (
            <button
              type="button"
              onClick={clearQueue}
              className="px-2.5 py-1 rounded-lg text-[11px] font-medium text-[#8E8E98] hover:text-rose-300 hover:bg-rose-500/10 border border-transparent hover:border-rose-400/25 transition cursor-pointer"
            >
              Clear
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close queue"
              className="p-1.5 rounded-lg text-[#8E8E98] hover:text-white hover:bg-white/8 transition cursor-pointer"
            >
              <X size={16} />
            </button>
          )}
        </div>
      </div>

      {/* Queue Items */}
      <div className="flex-1 overflow-y-auto oled-scroll p-3 space-y-1">
        {queueTracks.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full min-h-[220px] text-center px-6 text-[#5C5C66]">
            <ListMusic size={34} className="mb-3 opacity-60" />
            <p className="text-sm font-medium text-[#8E8E98]">Queue is empty</p>
            <p className="text-xs mt-1">Play a track or click + Queue from your library.</p>
          </div>
        ) : (
          queueTracks.map((track, index) => {
            const isActive = currentTrack?.id === track.id;
            const coverUrl = track.coverId ? coverUrls[track.coverId] : undefined;
            const isDropTarget = overIdx === index && dragIdx !== null && dragIdx !== index;

            return (
              <div
                key={`${track.id}-${index}`}
                draggable
                onDragStart={() => setDragIdx(index)}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (overIdx !== index) setOverIdx(index);
                }}
                onDragLeave={() => {
                  if (overIdx === index) setOverIdx(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragIdx !== null && dragIdx !== index) {
                    reorderQueue(dragIdx, index);
                  }
                  setDragIdx(null);
                  setOverIdx(null);
                }}
                onDragEnd={() => {
                  setDragIdx(null);
                  setOverIdx(null);
                }}
                className={`group flex items-center gap-2.5 p-2 rounded-xl border transition ${
                  isActive
                    ? 'bg-[var(--accent)]/12 border-[var(--accent)]/35'
                    : 'bg-transparent border-transparent hover:bg-white/5'
                } ${isDropTarget ? 'border-t-2 border-t-[var(--accent)]' : ''}`}
              >
                <span
                  className="text-[#5C5C66] hover:text-[#8E8E98] cursor-grab active:cursor-grabbing shrink-0"
                  title="Drag to reorder"
                >
                  <GripVertical size={14} />
                </span>

                <button
                  type="button"
                  onClick={() => void playTrack(track.id)}
                  className="flex items-center gap-2.5 flex-1 min-w-0 text-left cursor-pointer"
                >
                  <CoverArt
                    coverUrl={coverUrl}
                    seed={track.gradientSeed}
                    alt={track.title}
                    className="w-9 h-9 rounded-lg"
                    iconSize={14}
                  />
                  <div className="min-w-0 flex-1">
                    <BidiText
                      as="div"
                      className={`text-xs font-semibold truncate ${
                        isActive ? 'text-[var(--accent)]' : 'text-[#F5F5F7]'
                      }`}
                    >
                      {track.title}
                    </BidiText>
                    <div className="flex items-center gap-2 text-[11px] text-[#8E8E98] mt-0.5 min-w-0">
                      <BidiText as="span" className="truncate">
                        {track.artist}
                      </BidiText>
                      <span className="shrink-0 tabular-nums text-[#5C5C66]">
                        {formatTime(track.duration)}
                      </span>
                      {isActive && player.isPlaying && (
                        <span className="shrink-0 w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-pulse" />
                      )}
                    </div>
                  </div>
                </button>

                {/* Reorder + Remove Controls */}
                <div className="flex items-center gap-0.5 shrink-0 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 transition">
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => reorderQueue(index, index - 1)}
                    aria-label="Move up"
                    className="p-1 rounded text-[#8E8E98] hover:text-white disabled:opacity-25 cursor-pointer"
                  >
                    <ArrowUp size={13} />
                  </button>
                  <button
                    type="button"
                    disabled={index === queueTracks.length - 1}
                    onClick={() => reorderQueue(index, index + 1)}
                    aria-label="Move down"
                    className="p-1 rounded text-[#8E8E98] hover:text-white disabled:opacity-25 cursor-pointer"
                  >
                    <ArrowDown size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeFromQueue(index)}
                    aria-label="Remove from queue"
                    className="p-1 rounded text-[#8E8E98] hover:text-rose-300 cursor-pointer"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
